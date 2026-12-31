/**
 * Superadmin Tenants API
 * GET/POST /api/superadmin/tenants - List/create tenants
 * GET/PATCH/DELETE /api/superadmin/tenants/:id - Get/update/delete tenant
 */

import { json, dbError, validateUUID } from '../../../lib/supabase.js';
import { withGuard, requireSuperadmin, getUserContext, createClient } from '../../../lib/rbac.js';

/**
 * GET /api/superadmin/tenants
 * List tenants with pagination, filtering
 */
async function handleGet({ request, env }) {
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    const status = url.searchParams.get('status');
    const search = url.searchParams.get('search');

    const supabase = createClient(env);

    let query = supabase
        .from('tenants')
        .select(`
            id, business_name, slug, status, created_at, updated_at,
            plan_id, plan_start_date, plan_end_date, plan_status,
            payment_status, payment_received_date, payment_method, payment_reference, payment_notes,
            max_properties, max_rooms, max_bookings_monthly,
            subscription_plans!inner(name, price, currency, billing_period)
        `, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

    if (status) query = query.eq('status', status);
    if (search) query = query.ilike('business_name', `%${search}%`);

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    return json({
        data: data || [],
        pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    });
}

/**
 * POST /api/superadmin/tenants
 * Create new tenant with owner
 */
async function handlePost({ request, env }) {
    const supabase = createClient(env);
    const body = await request.json();

    const { business_name, slug, owner_email, owner_password, owner_name, plan_id } = body;

    if (!business_name || !slug || !owner_email || !owner_password || !owner_name) {
        throw dbError('business_name, slug, owner_email, owner_password, owner_name required', 400);
    }

    if (owner_password.length < 8) {
        throw dbError('Password must be at least 8 characters', 400);
    }

    // Validate slug format
    if (!/^[a-z0-9-]+$/.test(slug)) {
        throw dbError('Slug must be lowercase alphanumeric with hyphens only', 400);
    }

    // Check slug uniqueness
    const { data: existing } = await supabase
        .from('tenants')
        .select('id')
        .eq('slug', slug)
        .single();
    if (existing) throw dbError('Slug already taken', 400);

    // Validate plan
    let finalPlanId = plan_id || '00000000-0000-0000-0000-000000000001';
    const { data: plan } = await supabase
        .from('subscription_plans')
        .select('id')
        .eq('id', finalPlanId)
        .eq('is_active', true)
        .single();
    if (!plan) throw dbError('Invalid or inactive plan', 400);

    const me = await getUserContext(env, (await loadSessionRequest(request, env)).userId);

    // Create tenant
    const { data: tenant, error: tenantError } = await supabase
        .from('tenants')
        .insert({
            business_name,
            slug,
            status: 'active',
            created_by: me.userId,
            plan_id: finalPlanId,
            plan_start_date: new Date().toISOString().split('T')[0],
            plan_status: 'active',
            payment_status: 'unpaid'
        })
        .select()
        .single();

    if (tenantError) throw dbError(tenantError.message);

    try {
        // Create owner user
        const authResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
            method: 'POST',
            headers: {
                apikey: env.SUPABASE_SERVICE_ROLE_KEY,
                Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email: owner_email,
                password: owner_password,
                email_confirm: true,
                user_metadata: { full_name: owner_name }
            })
        });

        const authData = await authResponse.json();
        if (!authResponse.ok) throw new Error(authData.msg || authData.message || 'User creation failed');

        // Create profile
        await supabase
            .from('profiles')
            .insert({ id: authData.user.id, full_name: owner_name });

        // Add as owner member
        await supabase
            .from('tenant_members')
            .insert({ tenant_id: tenant.id, user_id: authData.user.id, role: 'owner', is_active: true });

        // Create default business_settings
        await supabase
            .from('business_settings')
            .insert({ tenant_id: tenant.id, legal_name: business_name });

        // Log audit
        await supabase.from('audit_logs').insert({
            tenant_id: tenant.id,
            user_id: me.userId,
            action: 'tenant.create',
            entity_type: 'tenant',
            entity_id: tenant.id,
            new_data: { business_name, slug, plan_id: finalPlanId }
        });

        return json({ ok: true, tenant_id: tenant.id, owner_user_id: authData.user.id });
    } catch (e) {
        // Rollback tenant on failure
        await supabase.from('tenants').delete().eq('id', tenant.id);
        throw dbError(e.message, 400);
    }
}

/**
 * GET /api/superadmin/tenants/:id
 * Get tenant details with related data
 */
async function handleGetById({ request, env, params }) {
    const id = validateUUID(params.id);
    const supabase = createClient(env);

    const { data: tenant, error } = await supabase
        .from('tenants')
        .select(`
            *,
            subscription_plans!inner(name, price, currency, billing_period, max_properties, max_rooms, max_bookings_monthly),
            tenant_members(user_id, role, is_active, profiles(full_name), auth_users!inner(email)),
            properties(id, name, slug, status),
            audit_logs!tenant_id(action, entity_type, created_at, user_id, profiles(full_name))
        `)
        .eq('id', id)
        .single();

    if (error || !tenant) throw dbError('Tenant not found', 404);

    return json({ tenant });
}

/**
 * PATCH /api/superadmin/tenants/:id
 * Update tenant (status, limits, plan, payment info)
 */
async function handlePatch({ request, env, params }) {
    const id = validateUUID(params.id);
    const supabase = createClient(env);
    const body = await request.json();

    const me = await getUserContext(env, (await loadSessionRequest(request, env)).userId);

    // Allowed fields
    const allowed = [
        'status', 'max_properties', 'max_rooms', 'max_bookings_monthly',
        'feat_advanced_pricing', 'feat_multiple_properties', 'feat_custom_domain',
        'feat_reporting', 'feat_api_access',
        'plan_id', 'plan_start_date', 'plan_end_date', 'plan_status',
        'payment_status', 'payment_received_date', 'payment_method',
        'payment_reference', 'payment_notes', 'plan_note'
    ];

    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) {
        throw dbError('No valid fields to update', 400);
    }

    // Validate status
    if (patch.status && !['active', 'suspended', 'cancelled', 'trial'].includes(patch.status)) {
        throw dbError('Invalid status', 400);
    }

    // Validate plan
    if (patch.plan_id) {
        const { data: plan } = await supabase
            .from('subscription_plans')
            .select('id')
            .eq('id', patch.plan_id)
            .eq('is_active', true)
            .single();
        if (!plan) throw dbError('Invalid or inactive plan', 400);
    }

    patch.updated_at = new Date().toISOString();

    // Get old data for audit
    const { data: oldData } = await supabase
        .from('tenants')
        .select('status, plan_id, plan_status, payment_status, max_properties, max_rooms')
        .eq('id', params.id)
        .single();

    const { data: tenant, error } = await supabase
        .from('tenants')
        .update(patch)
        .eq('id', id)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Log audit
    await supabase.from('audit_logs').insert({
        tenant_id: id,
        user_id: me.userId,
        action: 'tenant.update',
        entity_type: 'tenant',
        entity_id: id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, tenant });
}

/**
 * DELETE /api/superadmin/tenants/:id
 * Delete tenant (cascades to all related data)
 */
async function handleDelete({ request, env, params }) {
    const id = validateUUID(params.id);
    const supabase = createClient(env);
    const me = await getUserContext(env, (await loadSessionRequest(request, env)).userId);

    const { data: tenant } = await supabase.from('tenants').select('business_name').eq('id', id).single();
    if (!tenant) throw dbError('Tenant not found', 404);

    const { error } = await supabase.from('tenants').delete().eq('id', id);
    if (error) throw dbError(error.message);

    await supabase.from('audit_logs').insert({
        tenant_id: null,
        user_id: me.userId,
        action: 'tenant.delete',
        entity_type: 'tenant',
        entity_id: id,
        old_data: { business_name: tenant.business_name }
    });

    return json({ ok: true });
}

// Route handler
export async function onRequest({ request, env, params }) {
    const method = request.method;

    try {
        if (method === 'GET' && !params.id) {
            return withGuard(requireSuperadmin)(request, env, () => handleGet({ request, env }));
        }
        if (method === 'POST') {
            return withGuard(requireSuperadmin)(request, env, () => handlePost({ request, env }));
        }
        if (method === 'GET' && params.id) {
            return withGuard(requireSuperadmin)(request, env, () => handleGetById({ request, env, params }));
        }
        if (method === 'PATCH') {
            return withGuard(requireSuperadmin)(request, env, () => handlePatch({ request, env, params }));
        }
        if (method === 'DELETE') {
            return withGuard(requireSuperadmin)(request, env, () => handleDelete({ request, env, params }));
        }
        return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

// Import helpers at top level
import { loadSession } from '../../../lib/session.js';
import { loadSessionRequest } from '../../../lib/session.js';
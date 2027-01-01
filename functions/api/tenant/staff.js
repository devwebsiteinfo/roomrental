/**
 * Tenant Staff API
 * GET/POST /api/tenant/staff - List/create staff members
 * GET/PATCH/DELETE /api/tenant/staff/:id - Get/update/deactivate staff member
 * Requires tenant admin role
 */

import { dbError, validateUUID, createClient } from '../../lib/supabase.js';
import { withGuard, requireTenantAdmin, getUserContext, getTenantId } from '../../lib/rbac.js';
import { validateEmail, sanitizeString, validateEnum } from '../../lib/validation.js';
import { checkTenantCanWrite } from '../../lib/entitlements.js';
import { loadSessionRequest, json } from '../../lib/session.js';

const STAFF_ROLES = ['owner', 'admin', 'clerk'];
const STAFF_ROLE_HIERARCHY = { owner: 3, admin: 2, clerk: 1 };

/**
 * GET /api/tenant/staff
 * List staff members for current tenant
 */
async function handleGet({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    const role = url.searchParams.get('role');
    const status = url.searchParams.get('status');
    const search = url.searchParams.get('search');

    let query = supabase
        .from('tenant_members')
        .select(`
            *,
            profiles(full_name),
            auth_users!inner(email)
        `, { count: 'exact' })
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

    if (role) query = query.eq('role', role);
    if (status === 'active') query = query.eq('is_active', true);
    else if (status === 'inactive') query = query.eq('is_active', false);
    if (search) {
        query = query.or(`profiles.full_name.ilike.%${search}%,auth_users.email.ilike.%${search}%`);
    }

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    return json({
        staff: data || [],
        pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    });
}

/**
 * POST /api/tenant/staff
 * Invite/create a staff member
 * Creates Supabase Auth user via Admin API, then adds to tenant_members
 */
async function handlePost({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    const { email, password, role, full_name, send_invite } = body;

    if (!email || !role) {
        throw dbError('email and role are required', 400);
    }

    if (!STAFF_ROLES.includes(role)) {
        throw dbError(`Invalid role. Must be one of: ${STAFF_ROLES.join(', ')}`, 400);
    }

    if (!email.includes('@')) {
        throw dbError('Invalid email format', 400);
    }

    // Only owners can create other owners
    if (role === 'owner' && userContext.role !== 'owner') {
        throw dbError('Only owners can create other owners', 403);
    }

    // Check if user already exists in this tenant
    const { data: existingMember } = await supabase
        .from('tenant_members')
        .select('id, user_id')
        .eq('tenant_id', tenantId)
        .eq('auth_users.email', email)
        .single();

    if (existingMember) {
        throw dbError('User with this email is already a member of this tenant', 409, 'MEMBER_EXISTS');
    }

    // Check if user exists in Supabase Auth
    let userId;
    const authResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
        method: 'GET',
        headers: {
            apikey: env.SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            'Content-Type': 'application/json'
        }
    });

    // We'll try to find the user by email
    const usersListResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?per_page=1000`, {
        headers: {
            apikey: env.SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
        }
    });

    if (!usersListResponse.ok) {
        throw new Error('Failed to fetch users list');
    }

    const usersList = await usersListResponse.json();
    const existingUser = usersList.users?.find(u => u.email === email);

    if (existingUser) {
        userId = existingUser.id;
    } else {
        // Create new user
        const defaultPassword = password || Math.random().toString(36).slice(-12);
        const createUserResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
            method: 'POST',
            headers: {
                apikey: env.SUPABASE_SERVICE_ROLE_KEY,
                Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email,
                password: defaultPassword,
                email_confirm: true,
                user_metadata: { full_name: full_name || email.split('@')[0] }
            })
        });

        const authData = await createUserResponse.json();
        if (!createUserResponse.ok) {
            throw new Error(authData.msg || authData.message || 'User creation failed');
        }
        userId = authData.user.id;
    }

    // Create profile if not exists
    await supabase
        .from('profiles')
        .upsert({ id: userId, full_name: full_name || email.split('@')[0] }, { onConflict: 'id' });

    // Check if already a member (in case of race condition)
    const { data: existingMembership } = await supabase
        .from('tenant_members')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .single();

    if (existingMembership) {
        throw dbError('User is already a member of this tenant', 409, 'MEMBER_EXISTS');
    }

    // Check tenant member limit
    const { count: currentMembers } = await supabase
        .from('tenant_members')
        .select('*', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('is_active', true);

    const { data: tenant } = await supabase
        .from('tenants')
        .select('max_members')
        .eq('id', tenantId)
        .single();

    const maxMembers = tenant?.max_members || 10;
    if (currentMembers >= maxMembers) {
        throw dbError('Member limit reached for this tenant', 402, 'LIMIT_REACHED');
    }

    // Add as tenant member
    const { data: member, error } = await supabase
        .from('tenant_members')
        .insert({
            tenant_id: tenantId,
            user_id: userId,
            role,
            is_active: true
        })
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'staff.create',
        entity_type: 'staff',
        entity_id: member.id,
        new_data: { email, role, full_name }
    });

    // TODO: Send invitation email if send_invite is true

    return json({ ok: true, staff: member, temporary_password: password || null });
}

/**
 * GET /api/tenant/staff/:id
 * Get staff member by ID
 */
async function handleGetById({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const { data, error } = await supabase
        .from('tenant_members')
        .select(`
            *,
            profiles(full_name),
            auth_users!inner(email)
        `)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (error || !data) throw dbError('Staff member not found', 404);

    return json({ staff: data });
}

/**
 * PATCH /api/tenant/staff/:id
 * Update staff member (role, is_active)
 */
async function handlePatch({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify staff member belongs to tenant
    const { data: existing } = await supabase
        .from('tenant_members')
        .select('id, role, user_id')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Staff member not found', 404);

    // Only owners can change roles to/from owner
    if (body.role && (body.role === 'owner' || existing.role === 'owner')) {
        if (userContext.role !== 'owner') {
            throw dbError('Only owners can assign or change owner role', 403);
        }
    }

    // Cannot demote yourself from owner if you're the only owner
    if (body.role && existing.role === 'owner' && body.role !== 'owner') {
        const { count: ownerCount } = await supabase
            .from('tenant_members')
            .select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('role', 'owner')
            .eq('is_active', true);

        if (ownerCount <= 1) {
            throw dbError('Cannot demote the only owner', 409, 'LAST_OWNER');
        }
    }

    // Cannot deactivate yourself
    if (body.is_active === false) {
        const session = await loadSessionRequest(request, env);
        if (session?.userId === existing.user_id) {
            throw dbError('Cannot deactivate yourself', 409, 'SELF_DEACTIVATE');
        }
    }

    const allowed = ['role', 'is_active'];
    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (patch.role && !STAFF_ROLES.includes(patch.role)) {
        throw dbError(`Invalid role. Must be one of: ${STAFF_ROLES.join(', ')}`, 400);
    }

    if (Object.keys(patch).length === 0) throw dbError('No valid fields to update', 400);

    patch.updated_at = new Date().toISOString();

    // Get old data for audit
    const { data: oldData } = await supabase
        .from('tenant_members')
        .select('role, is_active')
        .eq('id', id)
        .single();

    const { data, error } = await supabase
        .from('tenant_members')
        .update(patch)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select(`
            *,
            profiles(full_name),
            auth_users!inner(email)
        `)
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'staff.update',
        entity_type: 'staff',
        entity_id: id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, staff: data });
}

/**
 * DELETE /api/tenant/staff/:id
 * Deactivate staff member (soft delete - set is_active=false)
 */
async function handleDelete({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify staff member belongs to tenant
    const { data: existing } = await supabase
        .from('tenant_members')
        .select('id, role, user_id')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Staff member not found', 404);

    // Cannot delete the only owner
    if (existing.role === 'owner') {
        const { count: ownerCount } = await supabase
            .from('tenant_members')
            .select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('role', 'owner')
            .eq('is_active', true);

        if (ownerCount <= 1) {
            throw dbError('Cannot remove the only owner', 409, 'LAST_OWNER');
        }
    }

    // Cannot delete yourself
    const session = await loadSessionRequest(request, env);
    if (session?.userId === existing.user_id) {
        throw dbError('Cannot remove yourself', 409, 'SELF_REMOVE');
    }

    // Soft delete - set is_active to false
    const { error } = await supabase
        .from('tenant_members')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('tenant_id', tenantId);

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'staff.delete',
        entity_type: 'staff',
        entity_id: id,
        old_data: { role: existing.role, is_active: true },
        new_data: { is_active: false }
    });

    return json({ ok: true, message: 'Staff member deactivated' });
}

// Route handler
export async function onRequest({ request, env, params }) {
    const method = request.method;

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        if (method === 'GET' && !params.id) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGet({ request, env, userContext }));
        }
        if (method === 'POST') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePost({ request, env, userContext }));
        }
        if (method === 'GET' && params.id) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGetById({ request, env, params, userContext }));
        }
        if (method === 'PATCH') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePatch({ request, env, params, userContext }));
        }
        if (method === 'DELETE') {
            return withGuard(requireTenantAdmin)(request, env, () => handleDelete({ request, env, params, userContext }));
        }
        return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}
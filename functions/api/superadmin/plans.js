/**
 * Superadmin Subscription Plans API
 * GET/POST /api/superadmin/plans - List/create plans
 * GET/PATCH/DELETE /api/superadmin/plans/:id - Get/update/delete plan
 */

import { json, dbError, validateUUID } from '../../../lib/supabase.js';
import { withGuard, requireSuperadmin, createClient } from '../../../lib/rbac.js';
import { loadSessionRequest } from '../../../lib/session.js';

async function handleGet({ request, env }) {
    const supabase = createClient(env);

    const { data, error } = await supabase
        .from('subscription_plans')
        .select(`
            *,
            plan_features(
                is_enabled,
                limit_value,
                features(id, key, name, description, category)
            )
        `)
        .order('price', { ascending: true });

    if (error) throw dbError(error.message);

    return json({ plans: data || [] });
}

async function handlePost({ request, env }) {
    const supabase = createClient(env);
    const body = await request.json();

    const { name, description, price, currency, billing_period,
            max_properties, max_rooms, max_bookings_monthly,
            feat_advanced_pricing, feat_multiple_properties, feat_custom_domain,
            feat_reporting, feat_api_access, is_active } = body;

    if (!name || !price || !currency || !billing_period) {
        throw dbError('name, price, currency, billing_period required', 400);
    }

    const plan = {
        name,
        description: body.description || '',
        price: parseFloat(price),
        currency: currency || 'INR',
        billing_period,
        max_properties: parseInt(max_properties) || 1,
        max_rooms: parseInt(max_rooms) || 20,
        max_bookings_monthly: parseInt(max_bookings_monthly) || 100,
        feat_advanced_pricing: !!feat_advanced_pricing,
        feat_multiple_properties: !!feat_multiple_properties,
        feat_custom_domain: !!feat_custom_domain,
        feat_reporting: !!feat_reporting,
        feat_api_access: !!feat_api_access,
        is_active: is_active !== false,
        validity_start_date: body.validity_start_date || null,
        validity_end_date: body.validity_end_date || null
    };

    const { data: planData, error } = await createClient(env)
        .from('subscription_plans')
        .insert(plan)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Handle feature assignments if provided
    if (body.feature_ids && Array.isArray(body.feature_ids)) {
        const pf = body.feature_ids.map(fid => ({
            plan_id: planData.id,
            feature_id: fid,
            is_enabled: true,
            limit_value: null
        }));
        await createClient(env).from('plan_features').insert(pf);
    }

    return json({ ok: true, plan: planData });
}

async function handleGetById({ request, env, params }) {
    const supabase = createClient(env);

    const { data, error } = await supabase
        .from('subscription_plans')
        .select(`
            *,
            plan_features(
                is_enabled,
                limit_value,
                features(id, key, name, description, category)
            )
        `)
        .eq('id', params.id)
        .single();

    if (error || !data) throw dbError('Plan not found', 404);
    return json({ plan: data });
}

async function handlePatch({ request, env, params }) {
    const supabase = createClient(env);
    const body = await request.json();

    const allowed = [
        'name', 'description', 'price', 'currency', 'billing_period',
        'max_properties', 'max_rooms', 'max_bookings_monthly',
        'feat_advanced_pricing', 'feat_multiple_properties', 'feat_custom_domain',
        'feat_reporting', 'feat_api_access', 'is_active',
        'validity_start_date', 'validity_end_date'
    ];

    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (patch.price) patch.price = parseFloat(patch.price);
    if (patch.max_properties) patch.max_properties = parseInt(patch.max_properties);
    if (patch.max_rooms) patch.max_rooms = parseInt(patch.max_rooms);
    if (patch.max_bookings_monthly) patch.max_bookings_monthly = parseInt(patch.max_bookings_monthly);

    if (Object.keys(patch).length === 0) throw dbError('No valid fields to update', 400);

    patch.updated_at = new Date().toISOString();

    const { data, error } = await createClient(env)
        .from('subscription_plans')
        .update(patch)
        .eq('id', params.id)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Handle feature updates if provided
    if (body.feature_ids && Array.isArray(body.feature_ids)) {
        await createClient(env).from('plan_features').delete().eq('plan_id', params.id);
        const pf = body.feature_ids.map(fid => ({
            plan_id: params.id,
            feature_id: fid,
            is_enabled: true,
            limit_value: null
        }));
        await createClient(env).from('plan_features').insert(pf);
    }

    return json({ ok: true, plan: data });
}

async function handleDelete({ request, env, params }) {
    const supabase = createClient(env);

    // Check if any tenant uses this plan
    const { data: tenants } = await createClient(env)
        .from('tenants')
        .select('id')
        .eq('plan_id', params.id)
        .limit(1);

    if (tenants && tenants.length > 0) {
        throw dbError('Cannot delete plan: tenants are using it', 400);
    }

    const { error } = await supabase.from('subscription_plans').delete().eq('id', params.id);
    if (error) throw dbError(error.message);

    return json({ ok: true });
}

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

import { loadSessionRequest } from '../../../lib/session.js';
import { withGuard, requireSuperadmin, createClient } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
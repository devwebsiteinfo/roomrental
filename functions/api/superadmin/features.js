/**
 * Superadmin Features API
 * GET/POST /api/superadmin/features - List/create features
 * GET/PATCH/DELETE /api/superadmin/features/:id - Get/update/delete feature
 * POST /api/superadmin/features/assign - Assign feature to plan
 * POST /api/superadmin/features/override - Set tenant feature override
 */

import { json, dbError, validateUUID } from '../../../lib/supabase.js';
import { withGuard, requireSuperadmin, createClient } from '../../../lib/rbac.js';
import { loadSessionRequest } from '../../../lib/session.js';

async function handleGet({ request, env }) {
    const supabase = createClient(env);

    const { data, error } = await supabase
        .from('features')
        .select(`
            *,
            plan_features(plan_id, is_enabled, limit_value, subscription_plans(name))
        `)
        .order('category')
        .order('name');

    if (error) throw dbError(error.message);

    return json({ features: data || [] });
}

async function handlePost({ request, env }) {
    const supabase = createClient(env);
    const body = await request.json();

    const { key, name, description, category } = body;

    if (!key || !name) throw dbError('key and name required', 400);
    if (!/^[a-z_]+$/.test(key)) throw dbError('key must be lowercase with underscores only', 400);

    const feature = {
        key,
        name,
        description: body.description || '',
        category: body.category || 'general',
        is_active: body.is_active !== false
    };

    const { data, error } = await createClient(env)
        .from('features')
        .insert(feature)
        .select()
        .single();

    if (error) throw dbError(error.message);

    return json({ ok: true, feature: data });
}

async function handleGetById({ request, env, params }) {
    const supabase = createClient(env);

    const { data, error } = await supabase
        .from('features')
        .select(`
            *,
            plan_features(plan_id, is_enabled, limit_value, subscription_plans(name))
        `)
        .eq('id', params.id)
        .single();

    if (error || !data) throw dbError('Feature not found', 404);
    return json({ feature: data });
}

async function handlePatch({ request, env, params }) {
    const supabase = createClient(env);
    const body = await request.json();

    const allowed = ['name', 'description', 'category', 'is_active'];
    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) throw dbError('No valid fields to update', 400);

    const { data, error } = await createClient(env)
        .from('features')
        .update(patch)
        .eq('id', params.id)
        .select()
        .single();

    if (error) throw dbError(error.message);

    return json({ ok: true, feature: data });
}

async function handleDelete({ request, env, params }) {
    const supabase = createClient(env);

    // Check if feature is assigned to any plan
    const { data: assignments } = await createClient(env)
        .from('plan_features')
        .select('plan_id')
        .eq('feature_id', params.id)
        .limit(1);

    if (assignments && assignments.length > 0) {
        throw dbError('Cannot delete feature: assigned to plans', 400);
    }

    const { error } = await supabase.from('features').delete().eq('id', params.id);
    if (error) throw dbError(error.message);

    return json({ ok: true });
}

// POST /api/superadmin/features/assign - Assign feature to plan
async function handleAssign({ request, env }) {
    const body = await request.json();
    const { plan_id, feature_id, is_enabled, limit_value } = body;

    if (!plan_id || !feature_id) throw dbError('plan_id and feature_id required', 400);

    const payload = {
        plan_id,
        feature_id,
        is_enabled: is_enabled !== false,
        limit_value: limit_value || null
    };

    const { data, error } = await createClient(env)
        .from('plan_features')
        .upsert(payload, { onConflict: 'plan_id,feature_id' })
        .select()
        .single();

    if (error) throw dbError(error.message);

    return json({ ok: true, plan_feature: data });
}

// POST /api/superadmin/features/override - Set tenant feature override
async function handleOverride({ request, env }) {
    const supabase = createClient(env);
    const body = await request.json();

    const { tenant_id, feature_id, is_enabled, limit_value, expires_at } = body;

    if (!tenant_id || !feature_id) throw dbError('tenant_id and feature_id required', 400);

    const me = await getUserContext(env, (await loadSessionRequest(request, env)).userId);
    if (!me.isSuperadmin) throw dbError('Superadmin required', 403);

    const payload = {
        tenant_id,
        feature_id,
        is_enabled: is_enabled !== undefined ? is_enabled : true,
        limit_value: limit_value || null,
        expires_at: body.expires_at || null,
        overridden_by: me.userId,
        overridden_at: new Date().toISOString()
    };

    const { data, error } = await createClient(env)
        .from('tenant_feature_overrides')
        .upsert(payload, { onConflict: 'tenant_id,feature_id' })
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Log audit
    await createClient(env).from('audit_logs').insert({
        tenant_id,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'feature.override',
        entity_type: 'tenant_feature_override',
        entity_id: feature_id,
        new_data: payload
    });

    return json({ ok: true, override: data });
}

// DELETE /api/superadmin/features/override - Remove tenant feature override
async function handleDeleteOverride({ request, env, params }) {
    const { tenant_id, feature_id } = params; // params contains both from query

    const { error } = await createClient(env)
        .from('tenant_feature_overrides')
        .delete()
        .eq('tenant_id', params.tenant_id)
        .eq('feature_id', params.feature_id);

    if (error) throw dbError(error.message);

    return json({ ok: true });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);

    try {
        if (method === 'GET' && !params.id && !url.searchParams.get('assign') && !url.searchParams.get('override')) {
            return withGuard(requireSuperadmin)(request, env, () => handleGet({ request, env }));
        }
        if (method === 'POST' && !params.id) {
            const url = new URL(request.url);
            if (url.searchParams.get('assign')) {
                return withGuard(requireSuperadmin)(request, env, () => handleAssign({ request, env }));
            }
            if (url.searchParams.get('override')) {
                return withGuard(requireSuperadmin)(request, env, () => handleOverride({ request, env }));
            }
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
import { withGuard, requireSuperadmin, createClient, getUserContext } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
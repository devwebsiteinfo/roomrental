/**
 * Tenant Settings API
 * GET/PATCH /api/tenant/settings - Get/update tenant-level settings
 */

import { dbError, createClient } from '../../lib/supabase.js';
import { withGuard, requireTenantAdmin, getUserContext, getTenantId } from '../../lib/rbac.js';
import { validatePositiveInt } from '../../lib/validation.js';
import { checkTenantCanWrite } from '../../lib/entitlements.js';
import { loadSessionRequest, json } from '../../lib/session.js';

/**
 * GET /api/tenant/settings
 * Get current tenant settings
 */
async function handleGet({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);

    const { data, error } = await supabase
        .from('tenants')
        .select('hold_minutes')
        .eq('id', tenantId)
        .single();

    if (error) throw dbError(error.message);

    return json({
        settings: {
            hold_minutes: data?.hold_minutes || 10
        }
    });
}

/**
 * PATCH /api/tenant/settings
 * Update tenant settings
 */
async function handlePatch({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const allowed = ['hold_minutes'];
    const patch = {};

    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) {
        throw dbError('No valid fields to update', 400);
    }

    // Validate hold_minutes
    if (patch.hold_minutes !== undefined) {
        const minutes = validatePositiveInt(patch.hold_minutes, 5, 60, 'hold_minutes');
        if (minutes === null) {
            throw dbError('hold_minutes must be an integer between 5 and 60', 400);
        }
        patch.hold_minutes = minutes;
    }

    const { data, error } = await supabase
        .from('tenants')
        .update(patch)
        .eq('id', tenantId)
        .select('hold_minutes')
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'settings.update',
        entity_type: 'settings',
        entity_id: tenantId,
        new_data: patch
    });

    return json({ ok: true, settings: data });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        if (method === 'GET') {
            return withGuard(requireTenantAdmin)(request, env, () => handleGet({ request, env, userContext }));
        }
        if (method === 'PATCH') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePatch({ request, env, userContext }));
        }
        return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}
/**
 * Superadmin Tenant Feature Overrides API
 * GET /api/superadmin/tenants/:id/features - Get feature overrides for a tenant
 */
import { dbError } from '../../../../lib/supabase.js';
import { withGuard, requireSuperadmin } from '../../../../lib/rbac.js';
import { createClient } from '../../../../lib/supabase.js';
import { json } from '../../../../lib/session.js';

async function handleGet({ request, env, params }) {
    const supabase = createClient(env);

    const { data, error } = await supabase
        .from('tenant_feature_overrides')
        .select(`
            tenant_id,
            feature_id,
            is_enabled,
            limit_value,
            expires_at,
            overridden_by,
            overridden_at,
            features(id, key, name, description, category),
            profiles!overridden_by(full_name)
        `)
        .eq('tenant_id', params.id);

    if (error) throw dbError(error.message);

    return json({ tenant_feature_overrides: data || [] });
}

export async function onRequest({ request, env, params }) {
    if (request.method === 'GET') {
        return withGuard(requireSuperadmin)(request, env, () => handleGet({ request, env, params }));
    }
    return json({ error: 'Method not allowed' }, 405);
}
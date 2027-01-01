/**
 * Superadmin Tenant Feature Overrides API (all tenants)
 * GET /api/superadmin/tenant-feature-overrides - Get all feature overrides across all tenants
 */
import { dbError } from '../../lib/supabase.js';
import { withGuard, requireSuperadmin } from '../../lib/rbac.js';
import { createClient } from '../../lib/supabase.js';
import { json } from '../../lib/session.js';

async function handleGet({ request, env }) {
    const supabase = createClient(env);

    // Query tenant_feature_overrides with features and tenants joins
    // Note: overridden_by references auth.users(id), not profiles(id) directly.
    // profiles is a sibling table (both reference auth.users), so PostgREST cannot join them.
    // We fetch overrides with features and tenants first, then fetch profiles separately.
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
            features!inner(id, key, name, description, category),
            tenants!inner(business_name, slug)
        `)
        .order('overridden_at', { ascending: false });

    if (error) throw dbError(error.message);

    // Fetch profile names for overridden_by user IDs
    const overrides = data || [];
    const userIds = [...new Set(overrides.map(o => o.overridden_by).filter(Boolean))];

    if (userIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', userIds);

        if (profilesError) {
            console.error('Profiles fetch error:', profilesError);
        } else {
            const profileMap = new Map((profiles || []).map(p => [p.id, p.full_name]));
            for (const o of overrides) {
                o.profiles = o.overridden_by ? { full_name: profileMap.get(o.overridden_by) } : null;
            }
        }
    }

    return json({ tenant_feature_overrides: overrides });
}

export async function onRequest({ request, env }) {
    if (request.method === 'GET') {
        return withGuard(requireSuperadmin)(request, env, () => handleGet({ request, env }));
    }
    return json({ error: 'Method not allowed' }, 405);
}
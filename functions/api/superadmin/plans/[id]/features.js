/**
 * Superadmin Plan Features API
 * GET /api/superadmin/plans/:id/features - Get features for a plan
 */
import { dbError } from '../../../../lib/supabase.js';
import { withGuard, requireSuperadmin } from '../../../../lib/rbac.js';
import { createClient } from '../../../../lib/supabase.js';
import { json } from '../../../../lib/session.js';

async function handleGet({ request, env, params }) {
    const supabase = createClient(env);

    const { data, error } = await supabase
        .from('plan_features')
        .select(`
            plan_id,
            feature_id,
            is_enabled,
            limit_value,
            features(id, key, name, description, category)
        `)
        .eq('plan_id', params.id);

    if (error) throw dbError(error.message);

    return json({ plan_features: data || [] });
}

export async function onRequest({ request, env, params }) {
    if (request.method === 'GET') {
        return withGuard(requireSuperadmin)(request, env, () => handleGet({ request, env, params }));
    }
    return json({ error: 'Method not allowed' }, 405);
}
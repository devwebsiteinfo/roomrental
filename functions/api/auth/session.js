/**
 * GET /api/auth/session
 * Get current session/user context
 */

import { configured, loadSession, json } from '../../lib/session.js';
import { createClient } from '../../lib/supabase.js';
import { getUserContext } from '../../lib/rbac.js';

export async function onRequestGet({ request, env }) {
    if (!configured(env)) return json({ error: 'Server not configured' }, 500);

    try {
        const session = await loadSession(request, env);

        if (!session?.access) {
            return json({ authenticated: false });
        }

        // Verify token with Supabase and get user context
        const userContext = await getUserContext(env, session.uid);
        userContext.accessToken = session.access;
        userContext.email = session.email;

        return json({
            authenticated: true,
            user: {
                id: userContext.userId,
                email: userContext.email,
                name: userContext.name
            },
            tenant: userContext.tenant,
            role: userContext.role,
            isSuperadmin: userContext.isSuperadmin,
            permissions: userContext.permissions
        });
    } catch (error) {
        console.error('Session check error:', error);
        return json({ authenticated: false });
    }
}
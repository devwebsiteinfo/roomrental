/**
 * POST /api/auth/logout
 * Clear session cookie
 */

import { configured, clearCookie, json } from '../../lib/session.js';
import { loadSession } from '../../lib/session.js';
import { createClient } from '../../lib/supabase.js';

/**
 * POST /api/auth/logout
 * Clear session cookie
 */
async function handlePost({ request, env }) {
    if (!configured(env)) return json({ error: 'Server not configured' }, 500);

    try {
        // Get session to extract access token for server-side logout
        const session = await loadSession(request, env);

        if (session?.access) {
            // Revoke token on Supabase (best effort)
            try {
                const supabase = createClient(env);
                await supabase.auth.admin.signOut(session.access);
            } catch {
                // Ignore errors
            }
        }

        const response = json({ success: true, message: 'Logged out successfully' });
        response.headers.set('Set-Cookie', clearCookie());
        return response;
    } catch (error) {
        console.error('Logout error:', error);
        return json({ error: 'Logout failed' }, 500);
    }
}

/**
 * Generic onRequest handler - single export to avoid bundler bug with method-specific exports
 */
export async function onRequest({ request, env, params }) {
    if (request.method === 'POST') {
        return handlePost({ request, env, params });
    }
    return json({ error: 'Method not allowed' }, 405);
}
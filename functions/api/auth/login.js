/**
 * POST /api/auth/login
 * Login with email/password, set AES-GCM encrypted HttpOnly session cookie
 */

import { configured, makeCookie, clearCookie, authCall, json } from '../../lib/session.js';
import { createClient } from '../../lib/supabase.js';
import { getUserContext } from '../../lib/rbac.js';

/**
 * POST /api/auth/login
 * Login with email/password, set AES-GCM encrypted HttpOnly session cookie
 */
async function handlePost({ request, env }) {
    if (!configured(env)) return json({ error: 'Server not configured' }, 500);

    try {
        const body = await request.json();
        const { email, password, remember } = body;

        if (!email || !password) {
            return json({ error: 'Email and password are required' }, 400);
        }

        // Authenticate with Supabase
        const authResponse = await authCall(env, 'token?grant_type=password', { email, password });
        const authData = await authResponse.json();

        if (!authResponse.ok) {
            const error = authData.msg || authData.message || 'Authentication failed';
            return json({ error }, authResponse.status);
        }

        // Create session cookie
        const sessionCookie = await makeCookie(env, {
            access_token: authData.access_token,
            refresh_token: authData.refresh_token
        });

        // Get full user context (role, tenant, etc.)
        const userContext = await getUserContext(env, authData.user.id);

        // Build response
        const responseData = {
            success: true,
            user: {
                id: authData.user.id,
                email: authData.user.email,
                name: userContext.name
            },
            tenant: userContext.tenant,
            role: userContext.role,
            isSuperadmin: userContext.isSuperadmin,
            permissions: userContext.permissions
        };

        const response = json(responseData);
        response.headers.set('Set-Cookie', sessionCookie);
        return response;
    } catch (error) {
        console.error('Login error:', error);
        return json({ error: 'Login failed' }, 500);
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
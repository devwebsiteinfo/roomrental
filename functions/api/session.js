/**
 * RoomRental - Session API Endpoints
 * POST /api/session - Login
 * GET /api/session - Get current session
 * DELETE /api/session - Logout
 */

import { configured, loadSession, makeCookie, clearCookie, authCall, json } from '../lib/session.js';
import { createClient } from '../lib/supabase.js';
import { validateUUID, dbError } from '../lib/supabase.js';

/**
 * POST /api/session - Login with email and password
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

        // Get user profile and membership
        const supabase = createClient(env);
        const { data: profile } = await supabase
            .from('profiles')
            .select('full_name')
            .eq('id', authData.user.id)
            .single();

        // Check superadmin
        const { data: saData } = await supabase
            .from('super_admins')
            .select('user_id')
            .eq('user_id', authData.user.id)
            .single();

        const isSuperadmin = !!saData;

        // Get tenant membership (first active membership)
        let membership = null;
        let tenant = null;
        let role = 'superadmin';

        if (!isSuperadmin) {
            const { data: memData } = await supabase
                .from('tenant_members')
                .select('tenant_id, role, is_active, tenants!inner(id, business_name, slug, status)')
                .eq('user_id', authData.user.id)
                .eq('is_active', true)
                .eq('tenants.status', 'active')
                .order('created_at', { ascending: true })
                .limit(1)
                .single();

            if (memData) {
                membership = memData;
                tenant = {
                    id: memData.tenants.id,
                    name: memData.tenants.business_name,
                    slug: memData.tenants.slug,
                    status: memData.tenants.status
                };
                role = memData.role;
            }
        } else {
            tenant = { id: 'platform', name: 'Platform Admin', slug: 'platform', status: 'active' };
        }

        // Build response
        const responseData = {
            success: true,
            user: {
                id: authData.user.id,
                email: authData.user.email,
                name: profile?.full_name || authData.user.email
            },
            tenant,
            role,
            isSuperadmin,
            permissions: [] // TODO: compute from role + features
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
 * GET /api/session - Get current session
 */
async function handleGet({ request, env }) {
    if (!configured(env)) return json({ error: 'Server not configured' }, 500);

    try {
        const session = await loadSession(request, env);

        if (!session?.access) {
            return json({ authenticated: false });
        }

        // Verify token with Supabase
        const supabase = createClient(env);
        const { data: { user }, error } = await supabase.auth.getUser(session.access);

        if (error || !user) {
            return json({ authenticated: false });
        }

        // Get profile and membership
        const { data: profile } = await supabase
            .from('profiles')
            .select('full_name')
            .eq('id', user.id)
            .single();

        const { data: saData } = await supabase
            .from('super_admins')
            .select('user_id')
            .eq('user_id', user.id)
            .single();

        const isSuperadmin = !!saData;

        let tenant = null;
        let role = 'superadmin';

        if (!isSuperadmin) {
            const { data: memData } = await supabase
                .from('tenant_members')
                .select('tenant_id, role, is_active, tenants!inner(id, business_name, slug, status)')
                .eq('user_id', user.id)
                .eq('is_active', true)
                .eq('tenants.status', 'active')
                .order('created_at', { ascending: true })
                .limit(1)
                .single();

            if (memData) {
                tenant = {
                    id: memData.tenants.id,
                    name: memData.tenants.business_name,
                    slug: memData.tenants.slug,
                    status: memData.tenants.status
                };
                role = memData.role;
            }
        } else {
            tenant = { id: 'platform', name: 'Platform Admin', slug: 'platform', status: 'active' };
        }

        return json({
            authenticated: true,
            user: {
                id: user.id,
                email: user.email,
                name: profile?.full_name || user.email
            },
            tenant,
            role,
            isSuperadmin
        });
    } catch (error) {
        console.error('Session check error:', error);
        return json({ authenticated: false });
    }
}

/**
 * DELETE /api/session - Logout
 */
async function handleDelete({ request, env }) {
    if (!configured(env)) return json({ error: 'Server not configured' }, 500);

    try {
        // Get session to extract access token for server-side logout
        const session = await loadSession(request, env);

        if (session?.access) {
            // Revoke token on Supabase (optional but good practice)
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
    if (request.method === 'GET') {
        return handleGet({ request, env, params });
    }
    if (request.method === 'DELETE') {
        return handleDelete({ request, env, params });
    }
    return json({ error: 'Method not allowed' }, 405);
}
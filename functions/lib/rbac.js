/**
 * RoomRental - RBAC Helper Library
 * Server-side role/permission checks for Cloudflare Pages Functions
 * All checks derive tenant/role from session — never trust request body
 */

import { createClient } from './supabase.js';
import { dbError } from './supabase.js';

/**
 * Extract and validate session from request
 * @param {Request} request - Cloudflare Pages Functions request
 * @param {Object} env - Cloudflare environment bindings
 * @returns {Promise<Object|null>} Session context or null
 */
export async function getSessionContext(request, env) {
    const cookieHeader = request.headers.get('Cookie') || '';
    const match = cookieHeader.match(/roomrental_session=([^;]+)/);
    if (!match) return null;

    try {
        const combined = atob(match[1].replace(/-/g, '+').replace(/_/g, '/'));
        const iv = new Uint8Array(12);
        const encrypted = new Uint8Array(combined.length - 12);
        for (let i = 0; i < iv.length; i++) iv[i] = combined.charCodeAt(i);
        for (let i = 0; i < encrypted.length; i++) encrypted[i] = combined.charCodeAt(i + 12);

        const key = await crypto.subtle.importKey(
            'raw',
            await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.SESSION_SECRET)),
            'AES-GCM',
            false,
            ['decrypt']
        );
        const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encrypted);
        const tokens = JSON.parse(new TextDecoder().decode(decrypted));

        // Verify access token with Supabase
        const supabase = createClient(env);
        const { data: { user }, error } = await supabase.auth.getUser(tokens.a);
        if (error || !user) return null;

        return { accessToken: tokens.a, userId: user.id, email: user.email };
    } catch {
        return null;
    }
}

/**
 * Get full user context including role, tenant, superadmin status
 * @param {Object} env - Cloudflare environment bindings
 * @param {string} userId - User ID from session
 * @returns {Promise<Object>} User context
 */
export async function getUserContext(env, userId) {
    const supabase = createClient(env);

    // Check superadmin
    const { data: saData } = await supabase
        .from('super_admins')
        .select('user_id')
        .eq('user_id', userId)
        .single();
    const isSuperadmin = !!saData;

    // Get tenant membership (first active membership of active tenant)
    const { data: memData } = await supabase
        .from('tenant_members')
        .select('tenant_id, role, is_active, tenants!inner(id, business_name, slug, status)')
        .eq('user_id', userId)
        .eq('is_active', true)
        .eq('tenants.status', 'active')
        .order('created_at', { ascending: true })
        .limit(1)
        .single();

    let tenant = null;
    let role = isSuperadmin ? 'superadmin' : null;

    if (memData && memData.is_active && memData.tenants?.status === 'active') {
        tenant = {
            id: memData.tenant_id,
            name: memData.tenants.business_name,
            slug: memData.tenants.slug,
            status: memData.tenants.status
        };
        role = memData.role; // 'owner', 'admin', 'clerk'
    }

    // Get profile
    const { data: profile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', userId)
        .single();

    return {
        userId,
        email: null, // Will be filled from session
        name: profile?.full_name || userId,
        isSuperadmin,
        tenant,
        role,
        permissions: computePermissions(role, isSuperadmin)
    };
}

/**
 * Compute permissions array from role
 * @param {string} role - User role
 * @param {boolean} isSuperadmin - Superadmin flag
 * @returns {string[]} Permission strings
 */
function computePermissions(role, isSuperadmin) {
    if (isSuperadmin) return ['*']; // All permissions

    const base = ['tenant:read'];
    switch (role) {
        case 'owner':
            return [...base, 'tenant:write', 'property:*', 'room:*', 'booking:*', 'amenity:*', 'content:*', 'branding:*', 'staff:*', 'reports:*', 'settings:*'];
        case 'admin':
            return [...base, 'property:*', 'room:*', 'booking:*', 'amenity:*', 'content:*', 'branding:*', 'staff:read', 'reports:*'];
        case 'clerk':
            return [...base, 'room:read', 'booking:read', 'availability:read'];
        default:
            return base;
    }
}

/**
 * Check if user has specific permission
 * @param {Object} context - User context from getUserContext
 * @param {string} permission - Permission string (e.g., 'booking:*', 'tenant:write')
 * @returns {boolean}
 */
export function hasPermission(context, permission) {
    if (!context?.permissions) return false;
    if (context.permissions.includes('*')) return true;
    if (context.permissions.includes(permission)) return true;

    // Wildcard match (e.g., 'booking:*' matches 'booking:create')
    const prefix = permission.split(':')[0] + ':';
    return context.permissions.some(p => p.startsWith(prefix) && p.endsWith('*'));
}

/**
 * RBAC Guards - throw if unauthorized
 */

export function requireSuperadmin(context) {
    if (!context?.isSuperadmin) {
        throw dbError('Superadmin access required', 403);
    }
}

export function requireTenantAdmin(context) {
    if (!context?.isSuperadmin && !['owner', 'admin'].includes(context?.role)) {
        throw dbError('Tenant admin access required', 403);
    }
}

export function requireTenantMember(context) {
    if (!context?.tenant) {
        throw dbError('Active tenant membership required', 403);
    }
}

export function requireTenantActive(context) {
    if (!context?.tenant || context.tenant.status !== 'active') {
        throw dbError('Tenant is not active', 403);
    }
}

export function requireClerkReadOnly(context) {
    if (!context?.tenant) {
        throw dbError('Active tenant membership required', 403);
    }
    // Clerk can only read
}

/**
 * Extract tenant_id from context - NEVER use request-provided tenant_id
 * @param {Object} context - User context
 * @returns {string} Tenant ID
 */
export function getTenantId(context) {
    if (!context?.tenant?.id) {
        throw dbError('No active tenant context', 403);
    }
    return context.tenant.id;
}

/**
 * Create standardized auth error response
 * @param {string} message - Error message
 * @param {number} status - HTTP status
 * @returns {Response}
 */
export function authError(message, status = 401) {
    return new Response(JSON.stringify({ error: message }), {
        status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
}

/**
 * Middleware factory for protected routes
 * @param {Function} guard - Guard function (requireSuperadmin, requireTenantAdmin, etc.)
 * @returns {Function} Middleware
 */
export function withGuard(guard) {
    return async (request, env, next) => {
        const session = await getSessionContext(request, env);
        if (!session) return authError('Unauthorized: Please log in', 401);

        const context = await getUserContext(env, session.userId);
        context.accessToken = session.accessToken;
        context.email = session.email;

        try {
            guard(context);
        } catch (e) {
            return authError(e.message, e.status || 403);
        }

        // Attach context to request for downstream use
        request.userContext = context;
        return next(request);
    };
}
/**
 * RoomRental - API Middleware
 * Runs before every /api/* function
 * - Blocks cross-site writes
 * - Validates session cookie
 * - Attaches user context to request
 * - Detects tenant from subdomain
 */

import { configured, loadSession, json } from '../lib/session.js';
import { createClient } from '../lib/supabase.js';

// Cache for tenant lookups
const tenantCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Extract tenant slug from hostname
 * @param {string} hostname - Request hostname
 * @returns {string|null} Tenant slug
 */
function extractTenantSlug(hostname) {
    // Remove port if present
    const host = hostname.split(':')[0];

    // Subdomain: {slug}.roomrental.com or {slug}.localhost
    const parts = host.split('.');
    if (parts.length >= 3) {
        // Check if it's a subdomain of our domain
        const domainParts = parts.slice(-2).join('.');
        if (domainParts === 'roomrental.com' || domainParts === 'localhost') {
            return parts[0];
        }
    }

    // Local development: localhost:8080/{slug}/
    return null;
}

/**
 * Get tenant by slug with caching
 * @param {Object} supabase - Supabase client
 * @param {string} slug - Tenant slug
 * @returns {Object|null} Tenant data
 */
async function getTenantBySlug(supabase, slug) {
    const cacheKey = `tenant:${slug}`;
    const cached = tenantCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        return cached.data;
    }

    const { data, error } = await supabase
        .from('tenants')
        .select('id, business_name, slug, status, plan_id, plan_status, plan_end_date, max_properties, max_rooms, max_bookings_monthly, feat_advanced_pricing, feat_multiple_properties, feat_custom_domain, feat_reporting, feat_api_access')
        .eq('slug', slug)
        .single();

    if (error || !data) return null;

    tenantCache.set(cacheKey, { data, timestamp: Date.now() });
    return data;
}

export async function onRequest({ request, env, next }) {
    const url = new URL(request.url);

    // Declare session at function scope so it's available after next()
    let session = null;

    // 1. Block cross-site writes (CSRF protection)
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
        const origin = request.headers.get('Origin');
        if (origin && origin !== url.origin) {
            return json({ error: 'Forbidden: Cross-origin request blocked' }, 403);
        }
    }

    // 2. Handle CORS preflight
    if (request.method === 'OPTIONS') {
        return new Response(null, {
            status: 204,
            headers: {
                'Access-Control-Allow-Origin': url.origin,
                'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type, Authorization',
                'Access-Control-Allow-Credentials': 'true',
                'Access-Control-Max-Age': '86400'
            }
        });
    }

    // 3. Create Supabase client with service role for middleware operations
    const supabase = createClient(env);

    // 4. Detect tenant from subdomain (for public APIs)
    const hostname = request.headers.get('Host') || '';
    const tenantSlug = extractTenantSlug(hostname);
    let tenantContext = null;

    if (tenantSlug && !url.pathname.startsWith('/api/admin') && !url.pathname.startsWith('/api/superadmin')) {
        tenantContext = await getTenantBySlug(supabase, tenantSlug);
        // Attach to request for downstream use
        request.tenantContext = tenantContext;
    }

    // 5. Validate session for protected routes
    const protectedPaths = [
        '/api/tenant',
        '/api/clerk',
        '/api/superadmin',
        '/api/session' // for GET /api/session
    ];

    const isProtected = protectedPaths.some(path => url.pathname.startsWith(path));
    const isAuthEndpoint = url.pathname === '/api/session' && request.method === 'POST';
    const isPublicEndpoint = url.pathname.startsWith('/api/public');

    if (isProtected || isAuthEndpoint) {
        if (!configured(env)) {
            return json({ error: 'Server configuration error' }, 500);
        }

        session = await loadSession(request, env);

        if (session?.unavailable) {
            return json({ error: 'Authentication service temporarily unavailable' }, 503);
        }

        if (!session?.access) {
            // For public endpoints, allow unauthenticated access
            if (isPublicEndpoint) {
                return next();
            }
            return json({ error: 'Unauthorized: Please log in' }, 401, {
                'Set-Cookie': session?.setCookie || ''
            });
        }

        // Verify user exists and get role/tenant membership
        try {
            const { data: { user }, error: userError } = await supabase.auth.getUser(session.access);

            if (userError || !user) {
                return json({ error: 'Invalid session' }, 401, {
                    'Set-Cookie': session?.setCookie || ''
                });
            }

            // Get user profile and membership
            const { data: profile } = await supabase
                .from('profiles')
                .select('full_name')
                .eq('id', user.id)
                .single();

            // Check superadmin
            const { data: saData } = await supabase
                .from('super_admins')
                .select('user_id')
                .eq('user_id', user.id)
                .single();

            const isSuperadmin = !!saData;

            // Get tenant membership (if not superadmin)
            let membership = null;
            let tenant = null;

            if (!isSuperadmin) {
                // For tenant/clerk APIs, get membership for the detected tenant or from session
                const targetTenantId = tenantContext?.id || request.headers.get('X-Tenant-ID');

                if (targetTenantId) {
                    const { data: memData } = await supabase
                        .from('tenant_members')
                        .select('tenant_id, role, is_active, tenants!inner(status)')
                        .eq('tenant_id', targetTenantId)
                        .eq('user_id', user.id)
                        .single();

                    if (memData && memData.is_active && memData.tenants?.status === 'active') {
                        membership = memData;
                        tenant = {
                            id: memData.tenant_id,
                            status: memData.tenants.status
                        };
                    }
                }
            } else {
                // Superadmin has access to all tenants
                tenant = tenantContext || { id: 'platform', status: 'active' };
            }

            // Attach auth context to request
            request.authContext = {
                user: {
                    id: user.id,
                    email: user.email,
                    name: profile?.full_name || user.email
                },
                isSuperadmin,
                membership,
                tenant,
                role: membership?.role || (isSuperadmin ? 'superadmin' : null),
                permissions: [] // TODO: compute from role + feature flags
            };

            // Add tenant context if not already set
            if (!request.tenantContext && tenant?.id && tenant.id !== 'platform') {
                request.tenantContext = tenant;
            }
        } catch (error) {
            console.error('Auth validation error:', error);
            return json({ error: 'Authentication failed' }, 500);
        }
    }

    // 6. Continue to next handler
    const response = await next(request);

    // 7. Add security headers
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('X-XSS-Protection', '1; mode=block');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

    // Add session cookie if refreshed
    if (session?.setCookie) {
        headers.append('Set-Cookie', session.setCookie);
    }

    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
}
/**
 * Public Site API
 * GET /api/public/site - Get public site profile (tenant resolution via hostname/slug)
 * GET /api/public/site/properties - List active properties for tenant
 */

import { dbError, createClient } from '../../lib/supabase.js';

import { sanitizeHtml } from '../../lib/sanitize.js';
import { json } from '../../lib/session.js';

/**
 * Extract tenant slug from hostname
 * @param {string} hostname - Request hostname
 * @returns {string|null} Tenant slug
 */
function extractTenantSlug(hostname) {
    if (!hostname) return null;
    const host = hostname.split(':')[0]; // Remove port

    // Subdomain: {slug}.roomrental.com or {slug}.localhost
    const parts = host.split('.');
    if (parts.length >= 3) {
        const domainParts = parts.slice(-2).join('.');
        if (domainParts === 'roomrental.com' || domainParts === 'localhost') {
            return parts[0];
        }
    }

    // Path-based fallback for local dev: localhost:8080/{slug}/
    return null;
}

/**
 * GET /api/public/site
 * Get public site profile for current tenant
 */
async function handleGetSiteProfile({ request, env }) {
    try {
        const supabase = createClient(env);
        const url = new URL(request.url);

        // Resolve tenant from hostname (subdomain) or query param
        const hostname = request.headers.get('Host') || '';
        let tenantSlug = extractTenantSlug(hostname);

        // Fallback to query param for local dev
        if (!tenantSlug) {
            tenantSlug = url.searchParams.get('slug');
        }

        if (!tenantSlug) {
            return json({ error: 'Tenant not found' }, 404);
        }

        // Get tenant
        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('id, business_name, slug, status, plan_status, plan_end_date, max_properties, max_rooms, max_bookings_monthly')
            .eq('slug', tenantSlug)
            .single();

        if (tenantError || !tenant) {
            return json({ error: 'Tenant not found' }, 404);
        }

        if (tenant.status !== 'active') {
            return json({ error: 'Property temporarily unavailable' }, 404);
        }

        // Get tenant branding
        const { data: branding } = await createClient(env)
            .from('branding')
            .select('*')
            .eq('tenant_id', tenant.id)
            .is('property_id', null)
            .single();

        // Get tenant content blocks
        const { data: contentBlocks } = await createClient(env)
            .from('content_blocks')
            .select('key, title, content, content_type')
            .eq('tenant_id', tenant.id)
            .eq('is_published', true)
            .is('property_id', null);

        // Get tenant amenities
        const { data: amenities } = await createClient(env)
            .from('amenities')
            .select('id, name, icon, description, category:amenity_categories(name)')
            .or(`tenant_id.eq.${tenant.id},tenant_id.is.null`)
            .eq('is_active', true)
            .order('name');

        // Get tenant properties
        const { data: properties } = await createClient(env)
            .from('properties')
            .select('id, name, slug, description, property_type, main_image_url, city, state, country')
            .eq('tenant_id', tenant.id)
            .eq('status', 'active')
            .order('created_at');

        // Format content blocks as key-value object
        const content = {};
        (contentBlocks || []).forEach(block => {
            content[block.key] = {
                title: block.title,
                content: sanitizeHtml(block.content),
                content_type: block.content_type
            };
        });

        return json({
            tenant: {
                id: tenant.id,
                name: tenant.business_name,
                slug: tenant.slug,
                status: tenant.status,
                plan_status: tenant.plan_status,
                plan_end_date: tenant.plan_end_date,
                max_properties: tenant.max_properties,
                max_rooms: tenant.max_rooms,
                max_bookings_monthly: tenant.max_bookings_monthly
            },
            branding: branding || getDefaultBranding(),
            content: content,
            amenities: amenities || [],
            properties: properties || []
        });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * GET /api/public/site/properties
 * List active properties for current tenant
 */
async function handleGetSiteProperties({ request, env, params }) {
    try {
        const supabase = createClient(env);
        const url = new URL(request.url);
        const path = url.pathname.replace('/api/public/site', '');

        if (path === '/properties') {
            const hostname = request.headers.get('Host') || '';
            let tenantSlug = extractTenantSlug(hostname);
            if (!tenantSlug) {
                tenantSlug = url.searchParams.get('slug');
            }

            if (!tenantSlug) {
                return json({ error: 'Tenant not found' }, 404);
            }

            const { data: tenant } = await createClient(env)
                .from('tenants')
                .select('id, status')
                .eq('slug', tenantSlug)
                .single();

            if (!tenant || tenant.status !== 'active') {
                return json({ error: 'Property temporarily unavailable' }, 404);
            }

            const { data, error } = await createClient(env)
                .from('properties')
                .select('id, name, slug, description, property_type, main_image_url, city, state, country')
                .eq('tenant_id', tenant.id)
                .eq('status', 'active')
                .order('created_at');

            if (error) throw new Error(error.message);

            return json({ properties: data || [] });
        }

        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * GET /api/public/site - Get site profile
 * GET /api/public/site/properties - List properties
 */
async function handleRequest({ request, env, params }) {
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/public/site', '');

    if (request.method === 'GET') {
        if (path === '' || path === '/') {
            return handleGetSiteProfile({ request, env });
        }
        if (path === '/properties') {
            return handleGetSiteProperties({ request, env, params });
        }
        return json({ error: 'Not found' }, 404);
    }
    return json({ error: 'Method not allowed' }, 405);
}

export async function onRequestGet({ request, env, params }) {
    return handleRequest({ request, env, params });
}

export async function onRequest({ request, env, params }) {
    return handleRequest({ request, env, params });
}

function getDefaultBranding() {
    return {
        logo_url: null,
        favicon_url: null,
        primary_color: '#2563eb',
        secondary_color: '#1e40af',
        accent_color: '#f59e0b',
        font_family: 'Inter',
        hero_image_url: null,
        footer_text: null,
        contact_info: {},
        social_links: {}
    };
}
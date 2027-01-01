/**
 * Public Site API
 * GET /api/public/site - Get public site profile (tenant resolution via hostname/slug)
 * GET /api/public/site/properties - List active properties for tenant
 */

import { dbError, createClient } from '../../lib/supabase.js';

import { sanitizeHtml } from '../../lib/sanitize.js';
import { json } from '../../lib/session.js';

/**
 * Get branding for tenant (tenant-level or property-level fallback)
 */
async function getBranding(supabase, tenantId, propertyId) {
    // First try tenant-level branding (property_id IS NULL)
    let { data: branding } = await supabase
        .from('branding')
        .select('*')
        .eq('tenant_id', tenantId)
        .is('property_id', null)
        .single();

    // Fall back to property-level branding if tenant-level not found
    if (!branding && propertyId) {
        const { data: propBranding } = await supabase
            .from('branding')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('property_id', propertyId)
            .single();
        branding = propBranding;
    }

    return branding;
}

/**
 * Get content blocks for tenant (tenant-level or property-level fallback)
 */
async function getContentBlocks(supabase, tenantId, propertyId) {
    // First try tenant-level content
    let { data: blocks } = await supabase
        .from('content_blocks')
        .select('key, title, content, content_type')
        .eq('tenant_id', tenantId)
        .eq('is_published', true)
        .is('property_id', null);

    // If no tenant-level content, try property-level
    if ((!blocks || blocks.length === 0) && propertyId) {
        const { data: propBlocks } = await supabase
            .from('content_blocks')
            .select('key, title, content, content_type')
            .eq('tenant_id', tenantId)
            .eq('property_id', propertyId)
            .eq('is_published', true);
        blocks = propBlocks;
    }

    return blocks || [];
}

/**
 * Get amenities for tenant's properties via property_amenities
 */
async function getAmenities(supabase, tenantId) {
    // Get all property IDs for this tenant
    const { data: properties } = await supabase
        .from('properties')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('status', 'active');

    if (!properties || properties.length === 0) return [];

    const propertyIds = properties.map(p => p.id);

    // Get amenities through property_amenities join
    const { data: amenities } = await supabase
        .from('property_amenities')
        .select(`
            is_featured,
            notes,
            amenities!inner(id, name, icon, description, category:amenity_categories(name))
        `)
        .in('property_id', propertyIds)
        .eq('amenities.is_active', true)
        .order('amenities(name)');

    // Deduplicate by amenity ID (same amenity on multiple properties)
    const seen = new Set();
    return (amenities || [])
        .filter(a => a.amenities && !seen.has(a.amenities.id) && (seen.add(a.amenities.id), true))
        .map(a => ({
            id: a.amenities.id,
            name: a.amenities.name,
            icon: a.amenities.icon,
            description: a.amenities.description,
            category: a.amenities.category?.name || 'General',
            is_featured: a.is_featured
        }));
}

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

        // Get tenant properties to determine primary property
        const { data: properties } = await supabase
            .from('properties')
            .select('id, name, slug, description, property_type, main_image_url, city, state, country')
            .eq('tenant_id', tenant.id)
            .eq('status', 'active')
            .order('created_at');

        // Use first property as primary for branding/content fallback
        const primaryProperty = properties?.[0] || null;

        // Get branding (tenant-level or property-level fallback)
        const branding = await getBranding(supabase, tenant.id, primaryProperty?.id);

        // Get content blocks (tenant-level or property-level fallback)
        const contentBlocks = await getContentBlocks(supabase, tenant.id, primaryProperty?.id);

        // Get amenities via property_amenities
        const amenities = await getAmenities(supabase, tenant.id);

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
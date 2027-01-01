/**
 * Public Properties API
 * GET /api/public/properties - List tenant's public properties
 * GET /api/public/properties/:slug - Get property details
 * GET /api/public/properties/:slug/room-types - Get available room types
 * No authentication required - tenant detected from subdomain/slug
 */

import { json, dbError, createClient } from '../../../lib/supabase.js';
import { sanitizeHtml } from '../../../lib/sanitize.js';

/**
 * Extract tenant slug from hostname
 */
function extractTenantSlug(hostname) {
    if (!hostname) return null;
    const host = hostname.split(':')[0];
    const parts = host.split('.');
    if (parts.length >= 3) {
        const domainParts = parts.slice(-2).join('.');
        if (domainParts === 'roomrental.com' || domainParts === 'localhost') {
            return parts[0];
        }
    }
    return null;
}

/**
 * GET /api/public/properties
 * Returns properties for the current tenant (detected from subdomain)
 */
async function handleListProperties({ request, env }) {
    try {
        const supabase = createClient(env);
        const url = new URL(request.url);
        const tenantSlug = extractTenantSlug(request.headers.get('Host') || '') || url.searchParams.get('slug');

        if (!tenantSlug) {
            return json({ error: 'Tenant not found' }, 404);
        }

        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('id, status')
            .eq('slug', tenantSlug)
            .single();

        if (tenantError || !tenant || tenant.status !== 'active') {
            return json({ error: 'Property temporarily unavailable' }, 404);
        }

        const { data, error } = await supabase
            .from('properties')
            .select(`
                id, name, slug, description, property_type,
                main_image_url, gallery_images,
                address_line1, address_line2, city, state, country, pincode,
                latitude, longitude, google_maps_url,
                contact_phone, contact_email, website,
                check_in_time, check_out_time,
                floors, total_rooms, year_established,
                last_renovation_date, license_id,
                policies, status
            `)
            .eq('tenant_id', tenant.id)
            .eq('status', 'active')
            .order('created_at');

        if (error) throw new Error(error.message);

        return json({ properties: data || [] });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * GET /api/public/properties/:slug
 * Get single property details with room types
 */
async function handleGetProperty({ request, env, params }) {
    try {
        const supabase = createClient(env);
        const slug = params.slug;

        // Get property with tenant
        const { data: property, error } = await supabase
            .from('properties')
            .select(`
                *,
                tenant:tenants!inner(id, business_name, slug, status, branding:branding!inner(*))
            `)
            .eq('slug', slug)
            .eq('status', 'active')
            .eq('tenants.status', 'active')
            .single();

        if (error || !property) {
            return json({ error: 'Property not found' }, 404);
        }

        // Get room types
        const { data: roomTypes } = await createClient(env)
            .from('room_types')
            .select('id, name, description, base_price, currency, max_adults, max_children, max_infants, max_occupancy, bed_configuration, room_size_sqft, num_beds, extra_bed_available, extra_bed_charge, child_policy, infant_policy, images, amenities, is_active, sort_order')
            .eq('property_id', property.id)
            .eq('is_active', true)
            .order('sort_order');

        // Get amenities
        const { data: amenities } = await supabase
            .from('amenities')
            .select('id, name, icon, description, category:amenity_categories(name)')
            .or(`tenant_id.eq.${property.tenant_id},tenant_id.is.null`)
            .eq('is_active', true)
            .order('name');

        // Get content blocks
        const { data: contentBlocks } = await createClient(env)
            .from('content_blocks')
            .select('key, title, content, content_type')
            .eq('tenant_id', property.tenant_id)
            .eq('property_id', property.id)
            .eq('is_published', true);

        // Format content blocks
        const content = {};
        (contentBlocks || []).forEach(block => {
            content[block.key] = {
                title: block.title,
                content: block.content,
                content_type: block.content_type
            };
        });

        return json({
            property: {
                ...property,
                tenant: undefined, // Don't expose full tenant object
                branding: property.tenant?.branding || getDefaultBranding()
            },
            room_types: roomTypes || [],
            amenities: amenities || [],
            content: content
        });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * GET /api/public/properties/:propertyId/room-types
 * Get available room types for a property
 */
async function handleGetRoomTypes({ request, env, params }) {
    try {
        const supabase = createClient(env);
        const propertyId = params.propertyId;
        const url = new URL(request.url);

        // Verify property exists and is active
        const { data: property, error: propError } = await createClient(env)
            .from('properties')
            .select('id, tenant_id')
            .eq('id', propertyId)
            .eq('status', 'active')
            .single();

        if (propError || !property) throw new Error('Property not found');

        const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
        const offset = (page - 1) * limit;
        const isActive = url.searchParams.get('is_active');

        let query = createClient(env)
            .from('room_types')
            .select(`
                *,
                rooms(count)
            `, { count: 'exact' })
            .eq('property_id', propertyId)
            .order('sort_order')
            .range(offset, offset + limit - 1);

        if (isActive !== null) query = query.eq('is_active', isActive === 'true');

        const { data, error, count } = await query;
        if (error) throw new Error(error.message);

        const roomTypes = (data || []).map(rt => ({
            ...rt,
            rooms_count: rt.rooms?.[0]?.count || 0
        }));

        return json({
            room_types: roomTypes,
            pagination: {
                page,
                limit,
                total: count || 0,
                totalPages: Math.ceil((count || 0) / limit)
            }
        });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * GET /api/public/properties - List properties
 * GET /api/public/properties/:slug - Get property details
 * GET /api/public/properties/:propertyId/room-types - Get room types
 */
export async function onRequestGet({ request, env, params }) {
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/public/properties', '');

    if (!params.slug && !params.propertyId) {
        return handleListProperties({ request, env });
    }
    if (params.slug) {
        return handleGetProperty({ request, env, params });
    }
    if (params.propertyId && path === '/room-types') {
        return handleGetRoomTypes({ request, env, params });
    }
    return json({ error: 'Not found' }, 404);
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

import { createClient } from '../../../lib/supabase.js';
import { json, dbError } from '../../../lib/supabase.js';
import { sanitizeHtml } from '../../../lib/sanitize.js';
/**
 * Public Website Handler
 * Handles all public hotel website routes dynamically per tenant
 * Routes: /, /rooms, /rooms/:id, /availability, /booking, /booking/confirmation, /about, /dining, /faqs, /policies, /location, /amenities
 */

import { createClient } from '../lib/supabase.js';
import { json } from '../lib/session.js';
import { renderTemplate } from '../lib/template-renderer.js';

// Template mapping for public pages
const PAGE_TEMPLATES = {
    '': 'public/index',
    'rooms': 'public/rooms',
    'room-detail': 'public/room-detail',
    'availability': 'public/availability',
    'booking': 'public/booking',
    'booking-confirmation': 'public/booking-confirmation',
    'about': 'public/about',
    'dining': 'public/dining',
    'faqs': 'public/faqs',
    'policies': 'public/policies',
    'location': 'public/location',
    'amenities': 'public/amenities',
    'contact': 'public/contact'
};

async function getTenantData(supabase, tenantId) {
    // Fetch all tenant data in parallel
    const [
        tenantRes,
        brandingRes,
        contentRes,
        propertiesRes,
        amenitiesRes
    ] = await Promise.all([
        supabase
            .from('tenants')
            .select('id, business_name, slug, status, plan_status, plan_end_date, max_properties, max_rooms, max_bookings_monthly, feat_advanced_pricing, feat_multiple_properties, feat_custom_domain, feat_reporting, feat_api_access')
            .eq('id', tenantId)
            .single(),
        supabase
            .from('branding')
            .select('*')
            .eq('tenant_id', tenantId)
            .is('property_id', null)
            .single(),
        supabase
            .from('content_blocks')
            .select('key, title, content, content_type')
            .eq('tenant_id', tenantId)
            .eq('is_published', true)
            .is('property_id', null),
        supabase
            .from('properties')
            .select('id, name, slug, description, property_type, main_image_url, city, state, country, address_line1, address_line2, pincode, latitude, longitude, google_maps_url, contact_phone, contact_email, check_in_time, check_out_time')
            .eq('tenant_id', tenantId)
            .eq('status', 'active')
            .order('created_at'),
        supabase
            .from('property_amenities')
            .select(`
                is_featured,
                notes,
                amenities!inner(id, name, icon, description, category:amenity_categories(name))
            `)
            .in('property_id', (await supabase.from('properties').select('id').eq('tenant_id', tenantId).eq('status', 'active')).data?.map(p => p.id) || [])
            .eq('amenities.is_active', true)
    ]);

    const tenant = tenantRes.data;
    const branding = brandingRes.data;
    const contentBlocks = contentRes.data || [];
    const properties = propertiesRes.data || [];
    const primaryProperty = properties[0] || null;

    // Format content blocks as key-value object
    const content = {};
    contentBlocks.forEach(block => {
        content[block.key] = {
            title: block.title,
            content: block.content,
            content_type: block.content_type
        };
    });

    // Deduplicate amenities
    const amenities = [];
    const seenAmenityIds = new Set();
    (amenitiesRes.data || []).forEach(a => {
        if (a.amenities && !seenAmenityIds.has(a.amenities.id)) {
            seenAmenityIds.add(a.amenities.id);
            amenities.push({
                id: a.amenities.id,
                name: a.amenities.name,
                icon: a.amenities.icon,
                description: a.amenities.description,
                category: a.amenities.category?.name || 'General',
                is_featured: a.is_featured
            });
        }
    });

    return {
        tenant,
        branding: branding || getDefaultBranding(),
        content,
        amenities,
        properties,
        primaryProperty
    };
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

function extractPageName(pathname) {
    // Remove leading/trailing slashes and split
    const path = pathname.replace(/^\/|\/$/g, '');
    if (!path) return '';

    // Handle /rooms/:id -> room-detail
    if (path.startsWith('rooms/')) {
        return 'room-detail';
    }

    return path;
}

export async function onRequest({ request, env, params }) {
    try {
        const url = new URL(request.url);
        const hostname = request.headers.get('Host') || '';

        // Extract tenant slug from subdomain
        const host = hostname.split(':')[0];
        const parts = host.split('.');
        let tenantSlug = null;

        if (parts.length >= 3) {
            const domainParts = parts.slice(-2).join('.');
            if (domainParts === 'roomrental.com' || domainParts === 'localhost') {
                tenantSlug = parts[0];
            }
        }

        // Fallback to query param for local dev
        if (!tenantSlug) {
            tenantSlug = url.searchParams.get('slug');
        }

        if (!tenantSlug) {
            return new Response('Tenant not found. Please access via subdomain (e.g., demo-hotel-alpha.roomrental.com)', {
                status: 404,
                headers: { 'Content-Type': 'text/html' }
            });
        }

        const supabase = createClient(env);

        // Get tenant by slug
        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('id, business_name, slug, status')
            .eq('slug', tenantSlug)
            .single();

        if (tenantError || !tenant) {
            return new Response('Tenant not found', { status: 404, headers: { 'Content-Type': 'text/html' } });
        }

        if (tenant.status !== 'active') {
            return new Response('Property temporarily unavailable', { status: 404, headers: { 'Content-Type': 'text/html' } });
        }

        // Get all tenant data
        const tenantData = await getTenantData(supabase, tenant.id);

        // Determine which page to render
        const pageName = extractPageName(url.pathname);
        const templateName = PAGE_TEMPLATES[pageName] || PAGE_TEMPLATES[''];

        // Prepare template data
        const templateData = {
            tenant: tenantData.tenant,
            branding: tenantData.branding,
            content: tenantData.content,
            amenities: tenantData.amenities,
            properties: tenantData.properties,
            primaryProperty: tenantData.primaryProperty,
            page: {
                title: tenantData.tenant.business_name,
                description: tenantData.content?.homepage_description?.content || ''
            },
            site: {
                name: tenantData.tenant.business_name
            }
        };

        // Render the template
        console.log(`[PublicHandler] Rendering template: ${templateName}`);
        const html = await renderTemplate(templateName, templateData);
        console.log(`[PublicHandler] Successfully rendered ${templateName}`);

        return new Response(html, {
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'public, max-age=60, stale-while-revalidate=300'
            }
        });

    } catch (error) {
        console.error('Public website error:', error);
        return new Response(`
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Error</title>
                <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.2.3/dist/css/bootstrap.min.css" rel="stylesheet">
            </head>
            <body class="bg-light">
                <div class="container py-5 text-center">
                    <h1 class="text-danger">Error Loading Page</h1>
                    <p class="text-muted">${error.message}</p>
                    <p class="text-muted small">Template: ${templateName}</p>
                    <a href="/" class="btn btn-primary">Go Home</a>
                </div>
            </body>
            </html>
        `, {
            status: 500,
            headers: { 'Content-Type': 'text/html' }
        });
    }
}
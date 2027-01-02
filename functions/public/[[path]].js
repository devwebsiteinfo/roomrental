/**
 * Public Website Handler - Cloudflare Pages Function
 * Uses embedded templates (no external file I/O for Cloudflare compatibility)
 */

import { createClient } from '../lib/supabase.js';
import { json } from '../lib/session.js';

// Simple embedded templates (no Liquid dependency for Cloudflare compatibility)
// These are minimal templates that work with basic string replacement

const BASE_TEMPLATE = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="{{description}}">
    <title>{{title}}</title>

    <link rel="icon" type="image/svg+xml" href="/assets/images/favicon.svg">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.2.3/dist/css/bootstrap.min.css" rel="stylesheet" integrity="sha384-rbsA2VBKQhggwzxH7pPCaAqO46MgnOM80zW1RWuH61DGLwZJEdK2Kadq2F9CUG65" crossorigin="anonymous">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet" integrity="sha384-XGjxtQfXaH2tnPFa9x+ruJTuLE3Aa6LhHSWRr1XeTyhezb4abCG4ccI5AkVDxqC+" crossorigin="anonymous">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">

    <link rel="stylesheet" href="/assets/css/main.css">
    <link rel="stylesheet" href="/assets/css/public.css">

    <style>
        :root {
            --primary: {{primaryColor}};
            --primary-hover: {{secondaryColor}};
            --accent: {{accentColor}};
        }
        .btn-primary { background-color: var(--primary); border-color: var(--primary); }
        .btn-primary:hover { background-color: var(--primary-hover); border-color: var(--primary-hover); }
        .text-primary { color: var(--primary) !important; }
        .bg-primary { background-color: var(--primary) !important; }
        .border-primary { border-color: var(--primary) !important; }
        .btn-outline-primary { color: var(--primary); border-color: var(--primary); }
        .btn-outline-primary:hover { background-color: var(--primary); color: white; }
    </style>
</head>
<body class="public-body">

    {{> navbar}}

    <main class="main-content" role="main">
        {{content}}
    </main>

    {{> footer}}

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.2.3/dist/js/bootstrap.bundle.min.js" integrity="sha384-kenU1KFdBIe4zVF0s0G1M5b4hcpxyD9F7jL+jjXkk+Q2h455rYXK/7HAuoJl+0I4" crossorigin="anonymous"></script>
    <script type="module" src="/assets/js/utils.js"></script>
    {{> extraScripts}}
</body>
</html>
`;

const NAVBAR_PARTIAL = `
<nav class="navbar navbar-expand-lg navbar-light bg-white shadow-sm fixed-top" role="navigation" aria-label="Main navigation">
<div class="container">
    <a class="navbar-brand fw-bold text-primary" href="/">
        {{#if logoUrl}}<img src="{{logoUrl}}" alt="{{hotelName}}" height="40" class="me-2">{{else}}<i class="bi bi-building me-2"></i>{{/if}}
        {{hotelName}}
    </a>
    <button class="navbar-toggler" type="button" data-bs-toggle="offcanvas" data-bs-target="#offcanvasPublicNavbar" aria-controls="offcanvasPublicNavbar" aria-expanded="false" aria-label="Toggle navigation">
        <span class="navbar-toggler-icon"></span>
    </button>

    <div class="collapse navbar-collapse d-none d-lg-flex" id="publicNavbarNav">
        <ul class="navbar-nav me-auto mb-2 mb-lg-0">
            <li class="nav-item"><a class="nav-link" href="/">Home</a></li>
            <li class="nav-item"><a class="nav-link" href="/rooms">Rooms</a></li>
            <li class="nav-item"><a class="nav-link" href="/availability">Availability</a></li>
            <li class="nav-item"><a class="nav-link" href="/booking">Book Now</a></li>
            <li class="nav-item"><a class="nav-link" href="/amenities">Amenities</a></li>
            <li class="nav-item"><a class="nav-link" href="/dining">Dining</a></li>
            <li class="nav-item"><a class="nav-link" href="/about">About Us</a></li>
            <li class="nav-item"><a class="nav-link" href="/policies">Policies</a></li>
            <li class="nav-item"><a class="nav-link" href="/faqs">FAQs</a></li>
            <li class="nav-item"><a class="nav-link" href="/contact">Contact</a></li>
            <li class="nav-item"><a class="nav-link" href="/location">Location</a></li>
        </ul>
        <div class="d-flex gap-2">
            <a class="btn btn-outline-primary" href="/login"><i class="bi bi-box-arrow-in-right me-2"></i>Sign In</a>
            <a class="btn btn-primary" href="/signup"><i class="bi bi-person-plus me-2"></i>Get Started</a>
        </div>
    </div>
</div>
</nav>

<div class="offcanvas offcanvas-end d-lg-none" tabindex="-1" id="offcanvasPublicNavbar" aria-labelledby="offcanvasPublicNavbarLabel">
    <div class="offcanvas-header">
        <h5 class="offcanvas-title" id="offcanvasPublicNavbarLabel">{{hotelName}}</h5>
        <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
    </div>
    <div class="offcanvas-body">
        <ul class="navbar-nav flex-column">
            <li class="nav-item"><a class="nav-link" href="/"><i class="bi bi-house me-2"></i>Home</a></li>
            <li class="nav-item"><a class="nav-link" href="/rooms"><i class="bi bi-door-open me-2"></i>Rooms</a></li>
            <li class="nav-item"><a class="nav-link" href="/availability"><i class="bi bi-calendar-check me-2"></i>Availability</a></li>
            <li class="nav-item"><a class="nav-link" href="/booking"><i class="bi bi-calendar-plus me-2"></i>Book Now</a></li>
            <li class="nav-item"><a class="nav-link" href="/amenities"><i class="bi bi-check-circle me-2"></i>Amenities</a></li>
            <li class="nav-item"><a class="nav-link" href="/dining"><i class="bi bi-cup-hot me-2"></i>Dining</a></li>
            <li class="nav-item"><a class="nav-link" href="/about"><i class="bi bi-info-circle me-2"></i>About Us</a></li>
            <li class="nav-item"><a class="nav-link" href="/policies"><i class="bi bi-shield-check me-2"></i>Policies</a></li>
            <li class="nav-item"><a class="nav-link" href="/faqs"><i class="bi bi-question-circle me-2"></i>FAQs</a></li>
            <li class="nav-item"><a class="nav-link" href="/contact"><i class="bi bi-envelope me-2"></i>Contact</a></li>
            <li class="nav-item"><a class="nav-link" href="/location"><i class="bi bi-geo-alt me-2"></i>Location</a></li>
            <li><hr class="dropdown-divider"></li>
            <li><div class="d-grid gap-2">
                <a class="btn btn-primary" href="/login"><i class="bi bi-box-arrow-in-right me-2"></i>Sign In</a>
                <a class="btn btn-outline-primary" href="/signup"><i class="bi bi-person-plus me-2"></i>Get Started</a>
            </div></li>
        </ul>
    </div>
</div>
`;

const FOOTER_PARTIAL = `
<footer class="footer bg-dark text-white-50 py-5 mt-auto" role="contentinfo">
<div class="container">
    <div class="row">
        <div class="col-lg-4 mb-4 mb-lg-0">
            <h5 class="text-white mb-3">
                {{#if logoUrl}}<img src="{{logoUrl}}" alt="{{hotelName}}" height="40" class="me-2">{{else}}<i class="bi bi-building me-2"></i>{{/if}}
                {{hotelName}}
            </h5>
            <p class="small mb-0">{{footerText}}</p>
        </div>
        <div class="col-lg-2 col-md-4 mb-4 mb-md-0">
            <h6 class="text-white mb-3">Quick Links</h6>
            <ul class="list-unstyled small">
                <li><a href="/rooms" class="text-white-50 text-decoration-none">Rooms</a></li>
                <li><a href="/amenities" class="text-white-50 text-decoration-none">Amenities</a></li>
                <li><a href="/dining" class="text-white-50 text-decoration-none">Dining</a></li>
                <li><a href="/availability" class="text-white-50 text-decoration-none">Book Now</a></li>
            </ul>
        </div>
        <div class="col-lg-2 col-md-4 mb-4 mb-md-0">
            <h6 class="text-white mb-3">Hotel Info</h6>
            <ul class="list-unstyled small">
                <li><a href="/about" class="text-white-50 text-decoration-none">About Us</a></li>
                <li><a href="/policies" class="text-white-50 text-decoration-none">Policies</a></li>
                <li><a href="/faqs" class="text-white-50 text-decoration-none">FAQs</a></li>
                <li><a href="/location" class="text-white-50 text-decoration-none">Location</a></li>
                <li><a href="/contact" class="text-white-50 text-decoration-none">Contact</a></li>
            </ul>
        </div>
        <div class="col-lg-2 col-md-4 mb-4 mb-md-0">
            <h6 class="text-white mb-3">Legal</h6>
            <ul class="list-unstyled small">
                <li><a href="/privacy" class="text-white-50 text-decoration-none">Privacy Policy</a></li>
                <li><a href="/terms" class="text-white-50 text-decoration-none">Terms of Service</a></li>
                <li><a href="/cookie-policy" class="text-white-50 text-decoration-none">Cookie Policy</a></li>
            </ul>
        </div>
        <div class="col-lg-2 col-md-4">
            <h6 class="text-white mb-3">Contact</h6>
            <ul class="list-unstyled small">
                {{#if contactPhone}}<li>{{contactPhone}}</li>{{/if}}
                {{#if contactEmail}}<li><a href="mailto:{{contactEmail}}" class="text-white-50 text-decoration-none">{{contactEmail}}</a></li>{{/if}}
                {{#if contactAddress}}<li>{{contactAddress}}</li>{{/if}}
            </ul>
            <div class="mt-3">
                {{#if socialFacebook}}<a href="{{socialFacebook}}" class="text-white-50 me-3" target="_blank"><i class="bi bi-facebook"></i></a>{{/if}}
            </div>
        </div>
    </div>
    <hr class="border-secondary my-4">
    <div class="row align-items-center">
        <div class="col-md-6"><p class="small mb-0">&copy; {{year}} {{hotelName}}. All rights reserved.</p></div>
        <div class="col-md-6 text-md-end"><p class="small mb-0">Powered by RoomRental</p></div>
    </div>
</div>
</footer>
`;

// Simple template renderer with {{var}} and {{#if}} support
function renderTemplateString(template, data) {
    let result = template;

    // Handle {{#if}} blocks
    result = result.replace(/\{\{#if\s+(\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (match, key, content) => {
        return data[key] ? content : '';
    });

    // Handle {{var}} replacements
    result = result.replace(/\{\{(\w+)\}\}/g, (match, key) => {
        return data[key] !== undefined && data[key] !== null ? data[key] : '';
    });

    // Handle {{> partial}} includes
    result = result.replace(/\{\{>\s*(\w+)\s*\}\}/g, (match, partialName) => {
        const partials = { navbar: NAVBAR_PARTIAL, footer: FOOTER_PARTIAL };
        return partials[partialName] ? renderTemplateString(partials[partialName], data) : '';
    });

    return result;
}

// Template mapping for public pages
const PAGE_TEMPLATES = {
    '': 'index',
    'rooms': 'rooms',
    'room-detail': 'room-detail',
    'availability': 'availability',
    'booking': 'booking',
    'booking-confirmation': 'booking-confirmation',
    'about': 'about',
    'dining': 'dining',
    'faqs': 'faqs',
    'policies': 'policies',
    'location': 'location',
    'amenities': 'amenities',
    'contact': 'contact'
};

async function getTenantData(supabase, tenantId) {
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

    const content = {};
    contentBlocks.forEach(block => {
        content[block.key] = {
            title: block.title,
            content: block.content,
            content_type: block.content_type
        };
    });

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

    return { tenant, branding, content, amenities, properties, primaryProperty };
}

function extractPageName(pathname) {
    const path = pathname.replace(/^\/|\/$/g, '');
    if (!path) return '';
    if (path.startsWith('rooms/')) return 'room-detail';
    return path;
}

function extractQuerySlug(url) {
    return url.searchParams.get('slug');
}

function buildPageData(tenantData, pageName, branding) {
    const tenant = tenantData.tenant;
    const primaryProperty = tenantData.primaryProperty;
    const content = tenantData.content;
    const amenities = tenantData.amenities;
    const properties = tenantData.properties;

    const contactInfo = branding?.contact_info || {};
    const socialLinks = branding?.social_links || {};

    const baseData = {
        hotelName: tenant.business_name,
        description: content?.homepage_description?.content || '',
        title: tenant.business_name,
        year: new Date().getFullYear(),
        primaryColor: branding?.primary_color || '#2563eb',
        secondaryColor: branding?.secondary_color || '#1e40af',
        accentColor: branding?.accent_color || '#f59e0b',
        logoUrl: branding?.logo_url,
        faviconUrl: branding?.favicon_url,
        heroImageUrl: branding?.hero_image_url,
        footerText: branding?.footer_text,
        contactPhone: contactInfo.phone,
        contactEmail: contactInfo.email,
        contactAddress: contactInfo.address,
        socialFacebook: socialLinks.facebook,
        socialTwitter: socialLinks.twitter,
        socialInstagram: socialLinks.instagram,
        socialLinkedin: socialLinks.linkedin
    };

    // Page-specific content
    let pageContent = '';
    switch (pageName) {
        case 'index':
            pageContent = `
                <section class="hero-section position-relative" style="background-image: url('${baseData.heroImageUrl || ''}'); background-size: cover; background-position: center; min-height: 60vh; display: flex; align-items: center;">
                    <div class="container">
                        <div class="row justify-content-center">
                            <div class="col-lg-8 text-center text-white">
                                <h1 class="display-3 fw-bold mb-4">${baseData.hotelName}</h1>
                                <p class="lead mb-4">${baseData.description}</p>
                                <a href="/booking?slug=${tenantData.tenant.slug}" class="btn btn-light btn-lg px-5"><i class="bi bi-calendar-plus me-2"></i>Book Now</a>
                            </div>
                        </div>
                    </div>
                </section>
                <section class="py-5">
                    <div class="container">
                        <div class="row g-4">
                            <div class="col-md-4"><div class="card h-100 border-0 shadow-sm"><div class="card-body text-center p-4"><i class="bi bi-wifi text-primary" style="font-size: 2.5rem;"></i><h5 class="mt-3">Free WiFi</h5><p class="text-muted">High-speed internet throughout the property</p></div></div></div>
                            <div class="col-md-4"><div class="card h-100 border-0 shadow-sm"><div class="card-body text-center p-4"><i class="bi bi-cup-hot text-primary" style="font-size: 2.5rem;"></i><h5 class="mt-3">Complimentary Breakfast</h5><p class="text-muted">Fresh, locally-sourced ingredients daily</p></div></div></div>
                            <div class="col-md-4"><div class="card h-100 border-0 shadow-sm"><div class="card-body text-center p-4"><i class="bi bi-car-front text-primary" style="font-size: 2.5rem;"></i><h5 class="mt-3">Free Parking</h5><p class="text-muted">Secure on-site parking with 24/7 monitoring</p></div></div></div>
                        </div>
                    </div>
                </section>
            `;
            break;
        case 'rooms':
            pageContent = `
                <section class="py-5"><div class="container">
                    <h2 class="mb-4">Our Rooms</h2>
                    <div class="row g-4">
                        ${properties.map(prop => `
                            <div class="col-12 mb-4"><h3 class="text-primary">${prop.name}</h3></div>
                        `).join('')}
                    </div>
                </div></section>
            `;
            break;
        case 'amenities':
            pageContent = `
                <section class="py-5"><div class="container">
                    <h2 class="mb-4">Amenities & Facilities</h2>
                    <div class="row g-4">
                        ${amenities.map(a => `
                            <div class="col-md-6 col-lg-4">
                                <div class="card h-100 border-0 shadow-sm">
                                    <div class="card-body text-center p-4">
                                        <div class="mb-3"><i class="${a.icon} text-primary" style="font-size: 2.5rem;"></i></div>
                                        <h5 class="card-title">${a.name}</h5>
                                        <p class="card-text text-muted">${a.description || ''}</p>
                                        <span class="badge ${a.is_featured ? 'bg-warning text-dark' : 'bg-light text-muted'}">${a.category}</span>
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div></section>
            `;
            break;
        case 'availability':
            pageContent = `
                <section class="py-5"><div class="container">
                    <h2 class="mb-4">Check Availability</h2>
                    <form id="availabilityForm" class="row g-3 justify-content-center">
                        <div class="col-md-3"><label class="form-label">Check-in</label><input type="date" class="form-control" name="check_in" required></div>
                        <div class="col-md-3"><label class="form-label">Check-out</label><input type="date" class="form-control" name="check_out" required></div>
                        <div class="col-md-2"><label class="form-label">Adults</label><select class="form-select" name="adults"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select></div>
                        <div class="col-md-2"><label class="form-label">Rooms</label><select class="form-select" name="rooms"><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></div>
                        <div class="col-md-2 d-flex align-items-end"><button type="submit" class="btn btn-primary w-100"><i class="bi bi-search me-2"></i>Search</button></div>
                    </form>
                    <div id="availabilityResults" class="mt-4"></div>
                    <script>
                        document.getElementById('availabilityForm').addEventListener('submit', async (e) => {
                            e.preventDefault();
                            const formData = new FormData(e.target);
                            const params = new URLSearchParams(formData);
                            params.append('slug', '${tenantData.tenant.slug}');
                            const response = await fetch('/api/public/availability?' + params.toString());
                            const data = await response.json();
                            const container = document.getElementById('availabilityResults');
                            if (data.room_types && data.room_types.length > 0) {
                                container.innerHTML = '<h3 class="mb-3">Available Rooms</h3><div class="row g-3">' + data.room_types.map(rt => '<div class="col-md-6"><div class="card"><div class="card-body"><h5>' + rt.name + '</h5><p class="text-muted">Available: ' + rt.available_count + ' of ' + rt.total_rooms + '</p><p class="fw-bold">' + rt.base_price + ' ' + rt.currency + '/night</p><a href="/booking?slug=' + '${tenantData.tenant.slug}' + '&room_type_id=' + rt.id + '&check_in=' + params.get('check_in') + '&check_out=' + params.get('check_out') + '&adults=' + params.get('adults') + '&rooms=' + params.get('rooms') + '" class="btn btn-primary">Book Now</a></div></div></div>').join('') + '</div>';
                            } else {
                                container.innerHTML = '<div class="alert alert-info">No rooms available for the selected dates.</div>';
                            }
                        });
                    </script>
                </div></section>
            `;
            break;
        case 'booking':
            pageContent = `
                <section class="py-5"><div class="container">
                    <h2 class="mb-4">Book Your Stay</h2>
                    <div class="alert alert-info">Booking form - integrate with your booking API</div>
                </div></section>
            `;
            break;
        case 'about':
        case 'dining':
        case 'faqs':
        case 'policies':
        case 'location':
        case 'contact':
            const block = content[pageName];
            if (block) {
                pageContent = `<section class="py-5"><div class="container"><h2 class="mb-4">${block.title}</h2><div>${block.content}</div></div></section>`;
            } else {
                pageContent = '<section class="py-5"><div class="container"><div class="text-center py-5"><i class="bi bi-exclamation-triangle text-warning" style="font-size: 4rem;"></i><h2 class="mt-3">Page Not Found</h2><p class="text-muted">The requested page could not be found.</p></div></div></section>';
            }
            break;
        default:
            pageContent = '<section class="py-5"><div class="container"><div class="text-center py-5"><i class="bi bi-exclamation-triangle text-warning" style="font-size: 4rem;"></i><h2 class="mt-3">Page Not Found</h2><p class="text-muted">The requested page could not be found.</p></div></div></section>';
    }

    return { ...baseData, content: pageContent };

export async function onRequest({ request, env }) {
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
        const branding = tenantData.branding;

        // Build page data
        const pageData = buildPageData(tenantData, pageName, branding);

        // Render page
        const html = renderTemplateString(BASE_TEMPLATE, pageData);

        return new Response(html, {
            status: 200,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
                'X-RoomRental-Function': 'public-handler',
                'X-Tenant-Slug': tenantSlug,
                'X-Page-Name': pageName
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
                    <a href="/" class="btn btn-primary">Go Home</a>
                </div>
            </body>
            </html>
        `, {
            status: 200, // Return 200 to avoid Cloudflare error page interception
            headers: { 'Content-Type': 'text/html' }
        });
    }
}
/**
 * Tenant Branding API
 * GET/PUT /api/tenant/branding - Get/update tenant branding
 * GET/PUT /api/tenant/properties/:propertyId/branding - Get/update property branding
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { validateUrl, validateJsonObject, sanitizeString, dbError as dbErr } from '../../../lib/validation.js';
import { checkTenantCanWrite } from '../../../lib/entitlements.js';
import { loadSessionRequest } from '../../../lib/session.js';

/**
 * GET /api/tenant/branding
 * Get tenant-level branding
 */
async function handleGetTenantBranding({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);

    const { data, error } = await supabase
        .from('branding')
        .select('*')
        .eq('tenant_id', tenantId)
        .is('property_id', null)
        .single();

    if (error && error.code !== 'PGRST116') throw new Error(error.message);

    return json({ branding: data || getDefaultBranding() });
}

/**
 * PUT /api/tenant/branding
 * Update tenant-level branding
 */
async function handlePutTenantBranding({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw new Error(writeCheck.reason, 403, writeCheck.code);
    }

    const allowed = [
        'logo_url', 'favicon_url', 'primary_color', 'secondary_color',
        'accent_color', 'font_family', 'hero_image_url', 'footer_text',
        'contact_info', 'social_links'
    ];

    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    // Validate URLs
    if (patch.logo_url) validateUrl(patch.logo_url);
    if (patch.favicon_url) validateUrl(patch.favicon_url);
    if (patch.hero_image_url) validateUrl(patch.hero_image_url);

    // Validate colors
    const colorFields = ['primary_color', 'secondary_color', 'accent_color'];
    colorFields.forEach(field => {
        if (patch[field] && !/^#[0-9a-fA-F]{6}$/.test(patch[field])) {
            throw new Error(`${field} must be a valid hex color (e.g., #2563eb)`);
        }
    }

    // Validate font family
    if (patch.font_family && !/^[a-zA-Z0-9\s,\-']+$/.test(patch.font_family)) {
        throw new Error('Invalid font family');
    }

    // Validate JSON objects
    if (patch.contact_info) validateJsonObject(patch.contact_info);
    if (patch.social_links) validateJsonObject(patch.social_links);

    patch.updated_at = new Date().toISOString();

    // Get existing for audit
    const { data: oldData } = await supabase
        .from('branding')
        .select('*')
        .eq('tenant_id', tenantId)
        .is('property_id', null)
        .single();

    const { data, error } = await supabase
        .from('branding')
        .upsert({
            tenant_id: tenantId,
            property_id: null,
            ...patch
        }, { onConflict: 'tenant_id,property_id' })
        .select()
        .single();

    if (error) throw new Error(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'branding.update',
        entity_type: 'branding',
        entity_id: data.id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, branding: data });
}

/**
 * GET /api/tenant/properties/:propertyId/branding
 * Get property-level branding
 */
async function handleGetPropertyBranding({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const propertyId = validateUUID(params.propertyId);

    // Verify property belongs to tenant
    const { data: property } = await supabase
        .from('properties')
        .select('id')
        .eq('id', propertyId)
        .eq('tenant_id', tenantId)
        .single();

    if (!property) throw new Error('Property not found');

    const { data, error } = await supabase
        .from('branding')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('property_id', propertyId)
        .single();

    if (error && error.code !== 'PGRST116') throw new Error(error.message);

    return json({ branding: data || getDefaultBranding() });
}

/**
 * PUT /api/tenant/properties/:propertyId/branding
 * Update property-level branding
 */
async function handlePutPropertyBranding({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const propertyId = validateUUID(params.propertyId);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw new Error(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify property belongs to tenant
    const { data: property } = await supabase
        .from('properties')
        .select('id')
        .eq('id', propertyId)
        .eq('tenant_id', tenantId)
        .single();

    if (!property) throw new Error('Property not found');

    const allowed = [
        'logo_url', 'favicon_url', 'primary_color', 'secondary_color',
        'accent_color', 'font_family', 'hero_image_url', 'footer_text',
        'contact_info', 'social_links'
    ];

    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    // Validate URLs
    if (patch.logo_url) validateUrl(patch.logo_url);
    if (patch.favicon_url) validateUrl(patch.favicon_url);
    if (patch.hero_image_url) validateUrl(patch.hero_image_url);

    // Validate colors
    const colorFields = ['primary_color', 'secondary_color', 'accent_color'];
    colorFields.forEach(field => {
        if (patch[field] && !/^#[0-9a-fA-F]{6}$/.test(patch[field])) {
            throw new Error(`${field} must be a valid hex color (e.g., #2563eb)`);
        }
    }

    // Validate font family
    if (patch.font_family && !/^[a-zA-Z0-9\s,\-']+$/.test(patch.font_family)) {
        throw new Error('Invalid font family');
    }

    // Validate JSON objects
    if (patch.contact_info) validateJsonObject(patch.contact_info);
    if (patch.social_links) validateJsonObject(patch.social_links);

    patch.updated_at = new Date().toISOString();

    // Get old data for audit
    const { data: oldData } = await supabase
        .from('branding')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('property_id', propertyId)
        .single();

    const { data, error } = await supabase
        .from('branding')
        .upsert({
            tenant_id: tenantId,
            property_id: propertyId,
            ...patch
        }, { onConflict: 'tenant_id,property_id' })
        .select()
        .single();

    if (error) throw new Error(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'branding.update',
        entity_type: 'branding',
        entity_id: data.id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, branding: data });
}

/**
 * Get default branding
 */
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

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/tenant/', '');

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        // Tenant branding
        if (path === 'branding' && method === 'GET') {
            return withGuard(requireTenantAdmin)(request, env, () => handleGetTenantBranding({ request, env, userContext }));
        }
        if (path === 'branding' && method === 'PUT') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePutTenantBranding({ request, env, userContext }));
        }

        // Property branding
        if (path.startsWith('properties/') && path.includes('/branding') && method === 'GET') {
            const propertyId = path.split('/')[1];
            return withGuard(requireTenantAdmin)(request, env, () => handleGetPropertyBranding({ request, env, params: { propertyId }, userContext }));
        }
        if (path.startsWith('properties/') && path.includes('/branding') && method === 'PUT') {
            const propertyId = path.split('/')[1];
            return withGuard(requireTenantAdmin)(request, env, () => handlePutPropertyBranding({ request, env, params: { propertyId }, userContext }));
        }

        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

import { loadSessionRequest } from '../../../lib/session.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId, createClient, validateUUID } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
import { sanitizeHtml } from '../../../lib/sanitize.js';
/**
 * Tenant Properties API
 * GET/POST /api/tenant/properties
 * GET/PATCH/DELETE /api/tenant/properties/:id
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { validateSlug, validatePropertyType, validatePropertyStatus, validateUrl, validateJsonObject, validateImageUrls, validatePositiveInt, generateSlug, validatePrice, validateLatitude, validateLongitude, validateTime, validatePolicies, sanitizeString, dbError as dbErr } from '../../../lib/validation.js';
import { checkNumericLimit, checkTenantCanWrite, getEffectiveMaxProperties } from '../../../lib/entitlements.js';
import { loadSessionRequest } from '../../../lib/session.js';

/**
 * GET /api/tenant/properties
 * List properties for current tenant
 */
async function handleGet({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    const status = url.searchParams.get('status');
    const search = url.searchParams.get('search');

    let query = supabase
        .from('properties')
        .select(`
            *,
            room_types(count),
            rooms(count)
        `, { count: 'exact' })
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

    if (status) query = query.eq('status', status);
    if (search) query = query.ilike('name', `%${search}%`);

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    // Add computed counts
    const properties = (data || []).map(p => ({
        ...p,
        room_types_count: p.room_types?.[0]?.count || 0,
        rooms_count: p.rooms?.[0]?.count || 0
    }));

    return json({
        properties,
        pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    });
}

/**
 * POST /api/tenant/properties
 * Create new property
 */
async function handlePost({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    // Check plan limit
    const maxProps = await getEffectiveMaxProperties(supabase, tenantId);
    const limitCheck = await checkNumericLimit(supabase, tenantId, 'multiple_properties',
        (await supabase.from('properties').select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId)).count || 0
    );
    if (!limitCheck.allowed) {
        throw dbError('Property limit reached', 402, 'LIMIT_REACHED');
    }

    // Check tenant can write
    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Validate input
    const { name, slug, description, property_type, main_image_url, gallery_images,
        address_line1, address_line2, city, state, country, pincode,
        latitude, longitude, google_maps_url, contact_phone, contact_email, website,
        check_in_time, check_out_time, floors, total_rooms, year_established,
        last_renovation_date, license_id, policies, status } = body;

    if (!name) throw dbErr('name is required', 400);

    const finalSlug = slug || generateSlug(name);
    validateSlug(finalSlug);

    // Check slug uniqueness within tenant
    const { data: existing } = await supabase
        .from('properties')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('slug', finalSlug)
        .single();
    if (existing) {
        throw dbError('Slug already exists', 409, 'SLUG_EXISTS');
    }

    // Validate fields
    if (property_type) validatePropertyType(property_type);
    if (status) validatePropertyStatus(status);
    if (main_image_url) validateUrl(main_image_url);
    if (gallery_images) validateImageUrls(gallery_images);
    if (latitude !== undefined) validateLatitude(latitude);
    if (longitude !== undefined) validateLongitude(longitude);
    if (google_maps_url) validateUrl(google_maps_url);
    if (check_in_time) validateTime(check_in_time);
    if (check_out_time) validateTime(check_out_time);
    if (floors !== undefined) validatePositiveInt(floors, 0, 200, 'floors');
    if (total_rooms !== undefined) validatePositiveInt(total_rooms, 0, 10000, 'total_rooms');
    if (year_established !== undefined) validatePositiveInt(year_established, 1800, new Date().getFullYear(), 'year_established');
    if (last_renovation_date) validateDate(last_renovation_date);
    if (policies) validatePolicies(policies);
    if (check_in_time && check_out_time) {
        // Additional validation could check check_in < check_out
    }

    const property = {
        tenant_id: tenantId,
        name: sanitizeString(name, 200),
        slug: finalSlug,
        description: sanitizeString(description, 5000),
        property_type: property_type || 'hotel',
        main_image_url: main_image_url || null,
        gallery_images: gallery_images || [],
        address_line1: sanitizeString(address_line1, 200),
        address_line2: sanitizeString(address_line2, 200),
        city: sanitizeString(city, 100),
        state: sanitizeString(state, 100),
        country: sanitizeString(country, 100) || 'India',
        pincode: sanitizeString(pincode, 20),
        latitude: latitude !== undefined ? validateLatitude(latitude) : null,
        longitude: longitude !== undefined ? validateLongitude(longitude) : null,
        google_maps_url: google_maps_url || null,
        contact_phone: sanitizeString(contact_phone, 50),
        contact_email: sanitizeString(contact_email, 200),
        website: sanitizeString(website, 200),
        check_in_time: check_in_time || '14:00',
        check_out_time: check_out_time || '11:00',
        floors: floors || null,
        total_rooms: total_rooms || 0,
        year_established: year_established || null,
        last_renovation_date: last_renovation_date || null,
        license_id: sanitizeString(license_id, 100),
        policies: policies || {},
        status: status || 'active'
    };

    const { data, error } = await supabase
        .from('properties')
        .insert(property)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'property.create',
        entity_type: 'property',
        entity_id: data.id,
        new_data: property
    });

    return json({ ok: true, property: data });
}

/**
 * GET /api/tenant/properties/:id
 * Get property by ID (tenant-scoped)
 */
async function handleGetById({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const { data, error } = await supabase
        .from('properties')
        .select(`
            *,
            room_types(id, name, base_price, is_active),
            rooms(id, room_number, floor, status, room_type_id)
        `)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (error || !data) {
        throw dbError('Property not found', 404);
    }

    return json({ property: data });
}

/**
 * PATCH /api/tenant/properties/:id
 * Update property
 */
async function handlePatch({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify property belongs to tenant
    const { data: existing } = await supabase
        .from('properties')
        .select('slug')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Property not found', 404);

    // Allowed fields
    const allowed = [
        'name', 'slug', 'description', 'property_type', 'main_image_url',
        'gallery_images', 'address_line1', 'address_line2', 'city', 'state',
        'country', 'pincode', 'latitude', 'longitude', 'google_maps_url',
        'contact_phone', 'contact_email', 'website', 'check_in_time',
        'check_out_time', 'floors', 'total_rooms', 'year_established',
        'last_renovation_date', 'license_id', 'policies', 'status'
    ];

    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) throw dbErr('No valid fields to update', 400);

    // Validate slug uniqueness if changed
    if (patch.slug && patch.slug !== existing.slug) {
        validateSlug(patch.slug);
        const { data: slugExists } = await supabase
            .from('properties')
            .select('id')
            .eq('tenant_id', tenantId)
            .eq('slug', patch.slug)
            .single();
        if (slugExists) throw dbErr('Slug already exists', 409, 'SLUG_EXISTS');
    }

    // Validate fields
    if (patch.property_type) validatePropertyType(patch.property_type);
    if (patch.status) validatePropertyStatus(patch.status);
    if (patch.main_image_url) validateUrl(patch.main_image_url);
    if (patch.gallery_images) validateImageUrls(patch.gallery_images);
    if (patch.latitude !== undefined) validateLatitude(patch.latitude);
    if (patch.longitude !== undefined) validateLongitude(patch.longitude);
    if (patch.google_maps_url) validateUrl(patch.google_maps_url);
    if (patch.check_in_time) validateTime(patch.check_in_time);
    if (patch.check_out_time) validateTime(patch.check_out_time);
    if (patch.floors !== undefined) validatePositiveInt(patch.floors, 0, 200, 'floors');
    if (patch.total_rooms !== undefined) validatePositiveInt(patch.total_rooms, 0, 10000, 'total_rooms');
    if (patch.year_established !== undefined) validatePositiveInt(patch.year_established, 1800, new Date().getFullYear(), 'year_established');
    if (patch.last_renovation_date) validateDate(patch.last_renovation_date);
    if (patch.policies) validatePolicies(patch.policies);

    // Sanitize strings
    if (patch.name) patch.name = sanitizeString(patch.name, 200);
    if (patch.description) patch.description = sanitizeString(patch.description, 5000);
    if (patch.address_line1) patch.address_line1 = sanitizeString(patch.address_line1, 200);
    if (patch.address_line2) patch.address_line2 = sanitizeString(patch.address_line2, 200);
    if (patch.city) patch.city = sanitizeString(patch.city, 100);
    if (patch.state) patch.state = sanitizeString(patch.state, 100);
    if (patch.country) patch.country = sanitizeString(patch.country, 100);
    if (patch.pincode) patch.pincode = sanitizeString(patch.pincode, 20);
    if (patch.contact_phone) patch.contact_phone = sanitizeString(patch.contact_phone, 50);
    if (patch.contact_email) patch.contact_email = sanitizeString(patch.contact_email, 200);
    if (patch.website) patch.website = sanitizeString(patch.website, 200);
    if (patch.license_id) patch.license_id = sanitizeString(patch.license_id, 100);
    if (patch.policies) patch.policies = validatePolicies(patch.policies);
    if (patch.gallery_images) patch.gallery_images = validateImageUrls(patch.gallery_images);

    // Get old data for audit
    const { data: oldData } = await supabase
        .from('properties')
        .select('*')
        .eq('id', id)
        .single();

    patch.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('properties')
        .update(patch)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'property.update',
        entity_type: 'property',
        entity_id: id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, property: data });
}

/**
 * DELETE /api/tenant/properties/:id
 * Soft delete (deactivate) property
 */
async function handleDelete({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { data: existing } = await supabase
        .from('properties')
        .select('business_name')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Property not found', 404);

    // Check for active rooms/bookings
    const { data: activeRooms } = await supabase
        .from('rooms')
        .select('id')
        .eq('property_id', id)
        .eq('status', 'available')
        .limit(1);

    if (activeRooms && activeRooms.length > 0) {
        throw dbError('Cannot deactivate property with active rooms. Deactivate rooms first.', 409, 'ACTIVE_ROOMS_EXIST');
    }

    const { error } = await supabase
        .from('properties')
        .update({ status: 'inactive', updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('tenant_id', tenantId);

    if (error) throw dbError(error.message);

    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'property.deactivate',
        entity_type: 'property',
        entity_id: id,
        old_data: { status: existing.status }
    });

    return json({ ok: true, message: 'Property deactivated' });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        if (method === 'GET' && !params.id) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGet({ request, env, userContext }));
        }
        if (method === 'POST') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePost({ request, env, userContext }));
        }
        if (method === 'GET' && params.id) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGetById({ request, env, params, userContext }));
        }
        if (method === 'PATCH') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePatch({ request, env, params, userContext }));
        }
        if (method === 'DELETE') {
            return withGuard(requireTenantAdmin)(request, env, () => handleDelete({ request, env, params, userContext }));
        }
        return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

import { loadSessionRequest } from '../../../lib/session.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId, createClient, getTenantId as getTenantIdAlias } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
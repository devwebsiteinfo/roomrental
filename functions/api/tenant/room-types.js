/**
 * Tenant Room Types API
 * GET/POST /api/tenant/properties/:propertyId/room-types
 * GET/PATCH/DELETE /api/tenant/room-types/:id
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { validateUrl, validateImageUrls, validatePositiveInt, validatePositiveNum, validateEnum, validateBedConfiguration, validateJsonObject, sanitizeString, dbError as dbErr } from '../../../lib/validation.js';
import { checkNumericLimit, checkTenantCanWrite, getEffectiveMaxRooms } from '../../../lib/entitlements.js';
import { loadSessionRequest } from '../../../lib/session.js';

const ALLOWED_BED_CONFIGS = ['1 King', '1 Queen', '2 Twin', '2 Double', '1 King + 1 Sofa Bed', '1 Queen + 1 Sofa Bed', '2 Single', 'Bunk Beds', 'Other'];

/**
 * GET /api/tenant/properties/:propertyId/room-types
 * List room types for a property
 */
async function handleGet({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const propertyId = validateUUID(params.propertyId);
    const url = new URL(request.url);

    // Verify property belongs to tenant
    const { data: property } = await supabase
        .from('properties')
        .select('id')
        .eq('id', propertyId)
        .eq('tenant_id', tenantId)
        .single();

    if (!property) throw dbError('Property not found', 404);

    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    const isActive = url.searchParams.get('is_active');

    let query = supabase
        .from('room_types')
        .select(`
            *,
            rooms(count)
        `, { count: 'exact' })
        .eq('property_id', propertyId)
        .order('sort_order', { ascending: true })
        .range(offset, offset + limit - 1);

    if (isActive !== null) query = query.eq('is_active', isActive === 'true');

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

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
}

/**
 * POST /api/tenant/properties/:propertyId/room-types
 * Create new room type
 */
async function handlePost({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const propertyId = validateUUID(params.propertyId);
    const body = await request.json();

    // Check plan limit
    const maxRooms = await getEffectiveMaxRooms(supabase, tenantId);
    const currentRooms = (await supabase.from('rooms').select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId)).count || 0;
    // Note: Room types themselves don't count as rooms, actual rooms do
    // But we should check if adding this room type would exceed capacity when rooms are created

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify property belongs to tenant
    const { data: property } = await supabase
        .from('properties')
        .select('id')
        .eq('id', params.propertyId)
        .eq('tenant_id', tenantId)
        .single();

    if (!property) throw dbError('Property not found', 404);

    const { name, description, base_price, currency, max_adults, max_children, max_infants,
        max_occupancy, bed_configuration, room_size_sqft, num_beds, extra_bed_available,
        extra_bed_charge, child_policy, infant_policy, images, amenities, is_active, sort_order } = body;

    if (!name) throw dbErr('name is required', 400);
    if (!base_price) throw dbErr('base_price is required', 400);

    const price = parseFloat(base_price);
    if (isNaN(price) || price < 0) throw dbErr('base_price must be a positive number', 400);

    const roomType = {
        property_id: propertyId,
        name: sanitizeString(name, 200),
        description: sanitizeString(description, 5000),
        base_price: price,
        currency: currency || 'INR',
        max_adults: validatePositiveInt(max_adults, 1, 20, 'max_adults') || 2,
        max_children: validatePositiveInt(max_children, 0, 10, 'max_children') || 2,
        max_infants: validatePositiveInt(max_infants, 0, 5, 'max_infants') || 1,
        max_occupancy: validatePositiveInt(max_occupancy, 1, 20, 'max_occupancy') || 4,
        bed_configuration: validateBedConfiguration(bed_configuration),
        room_size_sqft: room_size_sqft ? validatePositiveInt(room_size_sqft, 50, 5000, 'room_size_sqft') : null,
        num_beds: validatePositiveInt(num_beds, 1, 10, 'num_beds') || 1,
        extra_bed_available: extra_bed_available === true,
        extra_bed_charge: extra_bed_charge ? parseFloat(extra_bed_charge) : 0,
        child_policy: sanitizeString(child_policy, 1000),
        infant_policy: sanitizeString(infant_policy, 1000),
        images: images ? validateImageUrls(images) : [],
        amenities: amenities ? validateJsonObject(amenities) : {},
        is_active: is_active !== false,
        sort_order: sort_order || 0
    };

    const { data, error } = await supabase
        .from('room_types')
        .insert(roomType)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Handle amenity associations
    if (body.amenity_ids && Array.isArray(body.amenity_ids)) {
        const amenityLinks = body.amenity_ids.map(aid => ({
            room_type_id: data.id,
            amenity_id: aid
        }));
        await supabase.from('room_type_amenities').insert(amenityLinks);
    }

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'room_type.create',
        entity_type: 'room_type',
        entity_id: data.id,
        new_data: roomType
    });

    return json({ ok: true, room_type: data });
}

/**
 * GET /api/tenant/room-types/:id
 * Get room type by ID
 */
async function handleGetById({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const { data, error } = await supabase
        .from('room_types')
        .select(`
            *,
            property:properties!inner(id, tenant_id, name),
            rooms(id, room_number, floor, status),
            room_type_amenities(amenity_id, amenities(id, name, icon))
        `)
        .eq('id', id)
        .eq('property.tenant_id', tenantId)
        .single();

    if (error || !data) throw dbError('Room type not found', 404);

    return json({ room_type: data });
}

/**
 * PATCH /api/tenant/room-types/:id
 * Update room type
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

    // Verify room type belongs to tenant via property
    const { data: existing } = await supabase
        .from('room_types')
        .select('id, property:properties!inner(tenant_id)')
        .eq('id', id)
        .eq('property.tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Room type not found', 404);

    const allowed = [
        'name', 'description', 'base_price', 'currency', 'max_adults', 'max_children',
        'max_infants', 'max_occupancy', 'bed_configuration', 'room_size_sqft',
        'num_beds', 'extra_bed_available', 'extra_bed_charge', 'child_policy',
        'infant_policy', 'images', 'amenities', 'is_active', 'sort_order'
    ];

    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) throw dbErr('No valid fields to update', 400);

    // Validate fields
    if (patch.base_price !== undefined) {
        const price = parseFloat(patch.base_price);
        if (isNaN(price) || price < 0) throw dbErr('base_price must be a positive number', 400);
        patch.base_price = price;
    }
    if (patch.max_adults !== undefined) patch.max_adults = validatePositiveInt(patch.max_adults, 1, 20, 'max_adults');
    if (patch.max_children !== undefined) patch.max_children = validatePositiveInt(patch.max_children, 0, 10, 'max_children');
    if (patch.max_infants !== undefined) patch.max_infants = validatePositiveInt(patch.max_infants, 0, 5, 'max_infants');
    if (patch.max_occupancy !== undefined) patch.max_occupancy = validatePositiveInt(patch.max_occupancy, 1, 20, 'max_occupancy');
    if (patch.bed_configuration !== undefined) patch.bed_configuration = validateBedConfiguration(patch.bed_configuration);
    if (patch.room_size_sqft !== undefined) patch.room_size_sqft = patch.room_size_sqft ? validatePositiveInt(patch.room_size_sqft, 50, 5000, 'room_size_sqft') : null;
    if (patch.num_beds !== undefined) patch.num_beds = validatePositiveInt(patch.num_beds, 1, 10, 'num_beds');
    if (patch.extra_bed_charge !== undefined) patch.extra_bed_charge = parseFloat(patch.extra_bed_charge) || 0;
    if (patch.extra_bed_available !== undefined) patch.extra_bed_available = patch.extra_bed_available === true;
    if (patch.images !== undefined) validateImageUrls(patch.images);
    if (patch.amenities !== undefined) validateJsonObject(patch.amenities);
    if (patch.is_active !== undefined) patch.is_active = patch.is_active === true;
    if (patch.sort_order !== undefined) patch.sort_order = parseInt(patch.sort_order) || 0;

    // Sanitize strings
    if (patch.name) patch.name = sanitizeString(patch.name, 200);
    if (patch.description) patch.description = sanitizeString(patch.description, 5000);
    if (patch.child_policy) patch.child_policy = sanitizeString(patch.child_policy, 1000);
    if (patch.infant_policy) patch.infant_policy = sanitizeString(patch.infant_policy, 1000);
    if (patch.amenities) patch.amenities = validateJsonObject(patch.amenities);

    // Get old data for audit
    const { data: oldData } = await supabase
        .from('room_types')
        .select('*')
        .eq('id', id)
        .single();

    patch.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('room_types')
        .update(patch)
        .eq('id', id)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Handle amenity associations update
    if (body.amenity_ids && Array.isArray(body.amenity_ids)) {
        await supabase.from('room_type_amenities').delete().eq('room_type_id', id);
        const amenityLinks = body.amenity_ids.map(aid => ({
            room_type_id: id,
            amenity_id: aid
        }));
        await supabase.from('room_type_amenities').insert(amenityLinks);
    }

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'room_type.update',
        entity_type: 'room_type',
        entity_id: id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, room_type: data });
}

/**
 * DELETE /api/tenant/room-types/:id
 * Delete room type (only if no rooms exist)
 */
async function handleDelete({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify room type belongs to tenant
    const { data: existing } = await supabase
        .from('room_types')
        .select('id, property:properties!inner(tenant_id)')
        .eq('id', id)
        .eq('property.tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Room type not found', 404);

    // Check for existing rooms
    const { data: rooms } = await supabase
        .from('rooms')
        .select('id')
        .eq('room_type_id', id)
        .limit(1);

    if (rooms && rooms.length > 0) {
        throw dbError('Cannot delete room type with existing rooms. Delete rooms first.', 409, 'ROOMS_EXIST');
    }

    const { error } = await supabase.from('room_types').delete().eq('id', id);
    if (error) throw dbError(error.message);

    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'room_type.delete',
        entity_type: 'room_type',
        entity_id: id
    });

    return json({ ok: true, message: 'Room type deleted' });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        if (method === 'GET' && !params.id) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGet({ request, env, params, userContext }));
        }
        if (method === 'POST') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePost({ request, env, params, userContext }));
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
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId, createClient } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
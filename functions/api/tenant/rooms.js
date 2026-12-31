/**
 * Tenant Rooms API (Actual Room Inventory)
 * GET/POST /api/tenant/properties/:propertyId/rooms
 * GET/PATCH/DELETE /api/tenant/rooms/:id
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { validateEnum, validatePositiveInt, sanitizeString, dbError as dbErr } from '../../../lib/validation.js';
import { checkNumericLimit, checkTenantCanWrite, getEffectiveMaxRooms } from '../../../lib/entitlements.js';
import { loadSessionRequest } from '../../../lib/session.js';

const ROOM_STATUSES = ['available', 'maintenance', 'blocked', 'unavailable'];

/**
 * GET /api/tenant/properties/:propertyId/rooms
 * List rooms for a property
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
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 50));
    const offset = (page - 1) * limit;
    const status = url.searchParams.get('status');
    const roomTypeId = url.searchParams.get('room_type_id');

    let query = supabase
        .from('rooms')
        .select(`
            *,
            room_type:room_types(id, name, base_price)
        `, { count: 'exact' })
        .eq('property_id', propertyId)
        .order('room_number', { ascending: true })
        .range(offset, offset + limit - 1);

    if (status) query = query.eq('status', status);
    if (roomTypeId) query = query.eq('room_type_id', roomTypeId);

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    return json({
        rooms: data || [],
        pagination: {
            page: Math.max(1, parseInt(url.searchParams.get('page')) || 1),
            limit: Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 50)),
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    });
}

/**
 * POST /api/tenant/properties/:propertyId/rooms
 * Create new room
 */
async function handlePost({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const propertyId = validateUUID(params.propertyId);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Check plan limit for rooms
    const limitCheck = await checkNumericLimit(supabase, tenantId, 'max_rooms',
        (await supabase.from('rooms').select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId)).count || 0
    );
    if (!limitCheck.allowed) {
        throw dbError('Room limit reached', 402, 'LIMIT_REACHED');
    }

    // Verify property belongs to tenant
    const { data: property } = await supabase
        .from('properties')
        .select('id')
        .eq('id', params.propertyId)
        .eq('tenant_id', tenantId)
        .single();

    if (!property) throw dbError('Property not found', 404);

    const { room_number, room_type_id, floor, status, notes } = body;

    if (!room_number) throw dbErr('room_number is required', 400);
    if (!room_type_id) throw dbErr('room_type_id is required', 400);

    // Verify room type belongs to property
    const { data: roomType } = await supabase
        .from('room_types')
        .select('id')
        .eq('id', room_type_id)
        .eq('property_id', params.propertyId)
        .single();

    if (!roomType) throw dbError('Room type not found in this property', 404);

    // Check room number uniqueness within property
    const { data: existing } = await supabase
        .from('rooms')
        .select('id')
        .eq('property_id', propertyId)
        .eq('room_number', room_number)
        .single();

    if (existing) throw dbErr('Room number already exists in this property', 409, 'ROOM_NUMBER_EXISTS');

    const room = {
        property_id: propertyId,
        room_type_id,
        room_number: sanitizeString(room_number, 50),
        floor: floor !== undefined ? parseInt(floor) : null,
        status: status || 'available',
        notes: sanitizeString(notes, 1000)
    };

    if (status) validateEnum(status, ROOM_STATUSES, 'status');

    const { data, error } = await supabase
        .from('rooms')
        .insert(room)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'room.create',
        entity_type: 'room',
        entity_id: data.id,
        new_data: room
    });

    return json({ ok: true, room: data });
}

/**
 * GET /api/tenant/rooms/:id
 * Get room by ID
 */
async function handleGetById({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const { data, error } = await supabase
        .from('rooms')
        .select(`
            *,
            room_type:room_types(id, name, base_price, currency),
            property:properties!inner(id, tenant_id, name)
        `)
        .eq('id', id)
        .eq('property.tenant_id', tenantId)
        .single();

    if (error || !data) throw dbError('Room not found', 404);

    return json({ room: data });
}

/**
 * PATCH /api/tenant/rooms/:id
 * Update room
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

    // Verify room belongs to tenant
    const { data: existing } = await supabase
        .from('rooms')
        .select(`
            *,
            property:properties!inner(tenant_id)
        `)
        .eq('id', id)
        .eq('property.tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Room not found', 404);

    const allowed = ['room_number', 'room_type_id', 'floor', 'status', 'notes'];
    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) throw dbErr('No valid fields to update', 400);

    // Validate room_number uniqueness if changed
    if (patch.room_number && patch.room_number !== existing.room_number) {
        const { data: existingRoom } = await supabase
            .from('rooms')
            .select('id')
            .eq('property_id', existing.property_id)
            .eq('room_number', patch.room_number)
            .single();
        if (existingRoom) throw dbErr('Room number already exists in this property', 409, 'ROOM_NUMBER_EXISTS');
        patch.room_number = sanitizeString(patch.room_number, 50);
    }

    if (patch.room_type_id) {
        const { data: roomType } = await supabase
            .from('room_types')
            .select('id')
            .eq('id', patch.room_type_id)
            .eq('property_id', existing.property_id)
            .single();
        if (!roomType) throw dbError('Room type not found in this property', 404);
    }

    if (patch.floor !== undefined) patch.floor = patch.floor !== null ? parseInt(patch.floor) : null;
    if (patch.status) validateEnum(patch.status, ROOM_STATUSES, 'status');
    if (patch.notes !== undefined) patch.notes = sanitizeString(patch.notes, 1000);

    // Get old data for audit
    const { data: oldData } = await supabase
        .from('rooms')
        .select('*')
        .eq('id', id)
        .single();

    // Check for conflicts with active bookings if changing status
    if (patch.status && patch.status !== existing.status) {
        const { data: activeBookings } = await supabase
            .from('booking_rooms')
            .select(`
                booking:bookings!inner(id, booking_reference, guest_name, check_in_date, check_out_date, booking_status)
            `)
            .eq('room_id', id)
            .eq('booking.booking_status', 'confirmed')
            .gte('booking.check_out_date', new Date().toISOString().split('T')[0])
            .lte('booking.check_in_date', new Date().toISOString().split('T')[0]);

        if (activeBookings && activeBookings.length > 0) {
            const bookingRefs = activeBookings.map(b => b.booking.booking_reference).join(', ');
            throw dbError(`Cannot change status: room has active bookings (${bookingRefs})`, 409, 'ACTIVE_BOOKINGS_CONFLICT');
        }
    }

    const { data, error } = await supabase
        .from('rooms')
        .update(patch)
        .eq('id', id)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'room.update',
        entity_type: 'room',
        entity_id: id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, room: data });
}

/**
 * DELETE /api/tenant/rooms/:id
 * Delete room (only if no active bookings)
 */
async function handleDelete({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify room belongs to tenant
    const { data: existing } = await supabase
        .from('rooms')
        .select('id, property:properties!inner(tenant_id)')
        .eq('id', id)
        .eq('property.tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Room not found', 404);

    // Check for active bookings
    const { data: activeBookings } = await supabase
        .from('booking_rooms')
        .select(`
            booking:bookings!inner(id, booking_reference, booking_status)
        `)
        .eq('room_id', id)
        .in('booking.booking_status', ['confirmed', 'checked_in', 'pending']);

    if (activeBookings && activeBookings.length > 0) {
        const refs = activeBookings.map(b => b.booking.booking_reference).join(', ');
        throw dbError(`Cannot delete room with active bookings: ${refs}`, 409, 'ACTIVE_BOOKINGS_EXIST');
    }

    const { error } = await supabase.from('rooms').delete().eq('id', id);
    if (error) throw dbError(error.message);

    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'room.delete',
        entity_type: 'room',
        entity_id: id
    });

    return json({ ok: true, message: 'Room deleted' });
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
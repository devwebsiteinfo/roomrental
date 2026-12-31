/**
 * Tenant Bookings API
 * GET /api/tenant/bookings - List tenant bookings
 * GET /api/tenant/bookings/:id - Get booking details
 * PATCH /api/tenant/bookings/:id - Update booking (status, room assignment)
 * POST /api/tenant/bookings/:id/check-in - Check in guest
 * POST /api/tenant/bookings/:id/check-out - Check out guest
 * POST /api/tenant/bookings/:id/cancel - Cancel booking
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { validateEnum, validateDate, sanitizeString, dbError as dbErr } from '../../../lib/validation.js';
import { checkTenantCanWrite } from '../../../lib/entitlements.js';
import { loadSessionRequest } from '../../../lib/session.js';

const BOOKING_STATUSES = ['inquiry', 'hold', 'pending', 'confirmed', 'cancelled', 'no_show', 'checked_in', 'checked_out'];
const VALID_TRANSITIONS = {
    inquiry: ['pending', 'cancelled'],
    hold: ['pending', 'cancelled'],
    pending: ['confirmed', 'cancelled'],
    confirmed: ['checked_in', 'cancelled', 'no_show'],
    checked_in: ['checked_out'],
    checked_out: [],
    cancelled: [],
    no_show: []
};

/**
 * GET /api/tenant/bookings
 * List tenant bookings with filters
 */
async function handleGet({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    const status = url.searchParams.get('status');
    const propertyId = url.searchParams.get('property_id');
    const roomTypeId = url.searchParams.get('room_type_id');
    const dateFrom = url.searchParams.get('date_from');
    const dateTo = url.searchParams.get('date_to');
    const search = url.searchParams.get('search');

    let query = supabase
        .from('bookings')
        .select(`
            *,
            property:properties!inner(id, name, slug),
            room_type:room_types!inner(id, name),
            room:rooms!inner(id, room_number, floor)
        `, { count: 'exact' })
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

    if (status) query = query.eq('booking_status', status);
    if (propertyId) query = query.eq('property_id', propertyId);
    if (roomTypeId) query = query.eq('room_type_id', roomTypeId);
    if (dateFrom) query = query.gte('check_in_date', dateFrom);
    if (dateTo) query = query.lte('check_out_date', dateTo);
    if (search) query = query.or(`guest_name.ilike.%${search}%,guest_email.ilike.%${search}%,booking_reference.ilike.%${search}%`);

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    return json({
        bookings: data || [],
        pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    });
}

/**
 * GET /api/tenant/bookings/:id
 * Get booking details
 */
async function handleGetById({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const { data, error } = await supabase
        .from('bookings')
        .select(`
            *,
            property:properties!inner(id, name, slug),
            room_type:room_types!inner(id, name),
            room:rooms!inner(id, room_number, floor),
            booking_rooms(room_id, check_in_date, check_out_date, rooms!inner(id, room_number, floor))
        `)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (error || !data) throw dbError('Booking not found', 404);

    return json({ booking: data });
}

/**
 * PATCH /api/tenant/bookings/:id
 * Update booking (status, room assignment, notes)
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

    // Verify booking belongs to tenant
    const { data: existing } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Booking not found', 404);

    const allowed = ['booking_status', 'payment_status', 'room_id', 'special_requests', 'internal_notes'];
    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) throw dbErr('No valid fields to update', 400);

    // Validate status transition
    if (patch.booking_status) {
        validateEnum(patch.booking_status, BOOKING_STATUSES, 'booking_status');
        const allowedTransitions = VALID_TRANSITIONS[existing.booking_status] || [];
        if (!allowedTransitions.includes(patch.booking_status)) {
            throw dbError(`Invalid status transition from ${existing.booking_status} to ${patch.booking_status}`, 409, 'INVALID_TRANSITION');
        }

        // Special handling for status changes
        if (patch.booking_status === 'confirmed' && existing.booking_status === 'pending') {
            patch.confirmed_at = new Date().toISOString();
        }
        if (patch.booking_status === 'cancelled') {
            patch.cancelled_at = new Date().toISOString();
            if (body.cancellation_reason) patch.cancellation_reason = sanitizeString(body.cancellation_reason, 500);
        }
    }

    if (patch.payment_status) {
        const allowedPayment = ['unpaid', 'pay_at_hotel', 'partial', 'paid', 'refunded', 'partial_refund'];
        validateEnum(patch.payment_status, allowedPayment, 'payment_status');
    }

    if (patch.room_id) {
        // Verify room belongs to same property and room_type, and is available
        const { data: room } = await supabase
            .from('rooms')
            .select('id, property_id, room_type_id, status')
            .eq('id', patch.room_id)
            .single();

        if (!room) throw dbError('Room not found', 404);
        if (room.property_id !== existing.property_id) throw dbError('Room must belong to same property', 400);
        if (room.room_type_id !== existing.room_type_id) throw dbError('Room must match booking room type', 400);
        if (room.status !== 'available' && existing.booking_status === 'confirmed') {
            throw dbError('Room is not available', 409, 'ROOM_NOT_AVAILABLE');
        }
    }

    if (patch.special_requests !== undefined) patch.special_requests = sanitizeString(patch.special_requests, 5000);
    if (patch.internal_notes !== undefined) patch.internal_notes = sanitizeString(patch.internal_notes, 5000);

    // Get old data for audit
    const { data: oldData } = await supabase
        .from('bookings')
        .select('booking_status, payment_status, room_id, special_requests, internal_notes')
        .eq('id', id)
        .single();

    patch.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('bookings')
        .update(patch)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Handle room assignment on confirm
    if (patch.booking_status === 'confirmed' && existing.booking_status !== 'confirmed') {
        if (patch.room_id) {
            // Update room status
            await supabase.from('rooms').update({ status: 'occupied' }).eq('id', patch.room_id);
            // Create booking_rooms entry
            await supabase.from('booking_rooms').upsert({
                booking_id: id,
                room_id: patch.room_id,
                check_in_date: existing.check_in_date,
                check_out_date: existing.check_out_date
            }, { onConflict: 'booking_id,room_id' });
        } else {
            throw dbError('Room must be assigned when confirming booking', 400, 'ROOM_REQUIRED');
        }
    }

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'booking.update',
        entity_type: 'booking',
        entity_id: id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, booking: data });
}

/**
 * POST /api/tenant/bookings/:id/check-in
 * Check in guest
 */
async function handleCheckIn({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { room_id } = body;
    if (!room_id) throw dbErr('room_id is required', 400);

    // Verify booking
    const { data: booking } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!booking) throw dbError('Booking not found', 404);
    if (booking.booking_status !== 'confirmed') {
        throw dbError('Booking must be confirmed to check in', 409, 'INVALID_STATUS');
    }

    // Verify room
    const { data: room } = await supabase
        .from('rooms')
        .select('id, property_id, room_type_id, status')
        .eq('id', room_id)
        .single();

    if (!room) throw dbError('Room not found', 404);
    if (room.property_id !== booking.property_id) throw dbError('Room must belong to same property', 400);
    if (room.room_type_id !== booking.room_type_id) throw dbError('Room must match booking room type', 400);
    if (room.status !== 'available') throw dbError('Room is not available', 409, 'ROOM_NOT_AVAILABLE');

    // Update booking
    const { data: bookingUpdated, error } = await supabase
        .from('bookings')
        .update({
            booking_status: 'checked_in',
            checked_in_at: new Date().toISOString(),
            room_id: room_id,
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Update room status
    await supabase.from('rooms').update({ status: 'occupied' }).eq('id', room_id);

    // Create booking_rooms entry
    await supabase.from('booking_rooms').upsert({
        booking_id: id,
        room_id,
        check_in_date: booking.check_in_date,
        check_out_date: booking.check_out_date
    }, { onConflict: 'booking_id,room_id' });

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'booking.check_in',
        entity_type: 'booking',
        entity_id: id,
        new_data: { room_id, checked_in_at: new Date().toISOString() }
    });

    return json({ ok: true, booking: bookingUpdated });
}

/**
 * POST /api/tenant/bookings/:id/check-out
 * Check out guest
 */
async function handleCheckOut({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify booking
    const { data: booking } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!booking) throw dbError('Booking not found', 404);
    if (booking.booking_status !== 'checked_in') {
        throw dbError('Booking must be checked in to check out', 409, 'INVALID_STATUS');
    }

    // Update booking
    const { data: bookingUpdated, error } = await supabase
        .from('bookings')
        .update({
            booking_status: 'checked_out',
            checked_out_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Update room status
    if (booking.room_id) {
        await supabase.from('rooms').update({ status: 'available' }).eq('id', booking.room_id);
    }

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'booking.check_out',
        entity_type: 'booking',
        entity_id: id,
        new_data: { checked_out_at: new Date().toISOString() }
    });

    return json({ ok: true, booking: bookingUpdated });
}

/**
 * POST /api/tenant/bookings/:id/cancel
 * Cancel booking
 */
async function handleCancel({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify booking
    const { data: booking } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!booking) throw dbError('Booking not found', 404);

    const nonCancellable = ['checked_in', 'checked_out', 'cancelled'];
    if (nonCancellable.includes(booking.booking_status)) {
        throw dbError('Cannot cancel booking in current status', 409, 'NON_CANCELLABLE_STATUS');
    }

    const reason = body.cancellation_reason || 'Cancelled by staff';

    // Update booking
    const { data: bookingUpdated, error } = await supabase
        .from('bookings')
        .update({
            booking_status: 'cancelled',
            cancelled_at: new Date().toISOString(),
            cancellation_reason: sanitizeString(reason, 500),
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Release any holds
    await supabase.from('room_holds').delete()
        .eq('tenant_id', tenantId)
        .eq('room_type_id', booking.room_type_id)
        .eq('check_in_date', booking.check_in_date)
        .eq('check_out_date', booking.check_out_date);

    // Update room status if assigned
    if (booking.room_id) {
        await supabase.from('rooms').update({ status: 'available' }).eq('id', booking.room_id);
    }

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'booking.cancel',
        entity_type: 'booking',
        entity_id: id,
        old_data: { status: booking.booking_status },
        new_data: { status: 'cancelled', reason }
    });

    return json({ ok: true, booking: bookingUpdated });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        if (method === 'GET' && !params.id) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGet({ request, env, userContext }));
        }
        if (method === 'GET' && params.id) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGetById({ request, env, params, userContext }));
        }
        if (method === 'PATCH') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePatch({ request, env, params, userContext }));
        }
        if (method === 'POST' && params.id && new URL(request.url).pathname.endsWith('/check-in')) {
            return withGuard(requireTenantAdmin)(request, env, () => handleCheckIn({ request, env, params, userContext }));
        }
        if (method === 'POST' && params.id && new URL(request.url).pathname.endsWith('/check-out')) {
            return withGuard(requireTenantAdmin)(request, env, () => handleCheckOut({ request, env, params, userContext }));
        }
        if (method === 'POST' && new URL(request.url).pathname.endsWith('/cancel')) {
            return withGuard(requireTenantAdmin)(request, env, () => handleCancel({ request, env, params, userContext }));
        }
        return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

import { loadSessionRequest } from '../../../lib/session.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId, createClient } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
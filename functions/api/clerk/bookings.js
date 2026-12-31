/**
 * Clerk Bookings API (Read-Only)
 * GET /api/clerk/bookings - List tenant bookings (read-only)
 * GET /api/clerk/bookings/:id - Get booking details
 * GET /api/clerk/check-ins - Today's check-ins
 * GET /api/clerk/check-outs - Today's check-outs
 * GET /api/clerk/rooms - List rooms with status
 * GET /api/clerk/availability - Availability for dates
 */

import { json, dbError, createClient, validateUUID } from '../../../lib/supabase.js';
import { withGuard, requireClerkReadOnly, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { loadSessionRequest } from '../../../lib/session.js';

async function handleGetBookings({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    const status = url.searchParams.get('status');
    const propertyId = url.searchParams.get('property_id');
    const dateFrom = url.searchParams.get('date_from');
    const dateTo = url.searchParams.get('date_to');
    const search = url.searchParams.get('search');

    let query = createClient(env)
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
    if (dateFrom) query = query.gte('check_in_date', dateFrom);
    if (dateTo) query = query.lte('check_out_date', dateTo);
    if (search) query = query.or(`guest_name.ilike.%${search}%,guest_email.ilike.%${search}%,booking_reference.ilike.%${search}%`);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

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

async function handleGetBooking({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const { data, error } = await createClient(env)
        .from('bookings')
        .select(`
            *,
            property:properties!inner(id, name, slug),
            room_type:room_types!inner(id, name),
            room:rooms!inner(id, room_number, floor)
        `)
        .eq('id', id)
        .eq('tenant_id', getTenantId(userContext))
        .single();

    if (error || !data) throw new Error('Booking not found', 404);

    return json({ booking: data });
}

async function handleGetCheckIns({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await createClient(env)
        .from('bookings')
        .select(`
            id, booking_reference, guest_name, guest_email, guest_phone,
            check_in_date, check_out_date, nights,
            room:rooms!inner(id, room_number, floor),
            property:properties!inner(id, name, slug)
        `)
        .eq('tenant_id', tenantId)
        .eq('check_in_date', today)
        .in('booking_status', ['confirmed', 'pending'])
        .order('check_in_date');

    if (error) throw new Error(error.message);

    return json({ checkins: data || [] });
}

async function handleGetCheckOuts({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await createClient(env)
        .from('bookings')
        .select(`
            id, booking_reference, guest_name, guest_email, guest_phone,
            check_in_date, check_out_date, nights,
            room:rooms!inner(id, room_number, floor),
            property:properties!inner(id, name, slug)
        `)
        .eq('tenant_id', tenantId)
        .eq('check_out_date', today)
        .in('booking_status', ['checked_in', 'confirmed'])
        .order('check_out_date');

    if (error) throw new Error(error.message);

    return json({ check_outs: data || [] });
}

async function handleGetRooms({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 50));
    const offset = (page - 1) * limit;
    const status = url.searchParams.get('status');
    const propertyId = url.searchParams.get('property_id');
    const roomTypeId = url.searchParams.get('room_type_id');

    // Verify property belongs to tenant if specified
    if (propertyId) {
        const { data: property } = await createClient(env)
            .from('properties')
            .select('id')
            .eq('id', propertyId)
            .eq('tenant_id', getTenantId(userContext))
            .single();

        if (!property) throw new Error('Property not found', 404);
    }

    let query = createClient(env)
        .from('rooms')
        .select(`
            *,
            room_type:room_types!inner(id, name, base_price),
            property:properties!inner(id, name, slug)
        `, { count: 'exact' })
        .eq('property_id', propertyId || supabase.from('properties').select('id').eq('tenant_id', tenantId).eq('status', 'active'))
        .order('room_number')
        .range(offset, offset + limit - 1);

    if (status) query = query.eq('status', status);
    if (roomTypeId) query = query.eq('room_type_id', roomTypeId);

    const { data, error, count } = await query;
    if (error) throw new Error(error.message);

    return json({
        rooms: data || [],
        pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    });
}

async function handleGetAvailability({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    const propertyId = url.searchParams.get('property_id');
    const checkIn = url.searchParams.get('check_in');
    const checkOut = url.searchParams.get('check_out');
    const adults = parseInt(url.searchParams.get('adults')) || 1;
    const children = parseInt(url.searchParams.get('children')) || 0;
    const infants = parseInt(url.searchParams.get('infants')) || 0;
    const rooms = parseInt(url.searchParams.get('rooms')) || 1;

    if (!propertyId || !checkIn || !checkOut) {
        throw new Error('property_id, check_in, check_out required', 400);
    }

    // Verify property belongs to tenant
    const { data: property } = await createClient(env)
        .from('properties')
        .select('id, tenant_id')
        .eq('id', propertyId)
        .eq('tenant_id', getTenantId(userContext))
        .single();

    if (!property) throw new Error('Property not found', 404);

    const { data, error } = await createClient(env)
        .rpc('check_availability', {
            p_property_id: propertyId,
            p_check_in_date: checkIn,
            p_check_out_date: checkOut,
            p_adults: adults,
            p_children: children,
            p_infants: infants,
            p_num_rooms: rooms
        });

    if (error) throw new Error(error.message);

    return json({ room_types: data || [] });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/clerk', '');

    try {
        if (method === 'GET' && !params?.id && path === '/bookings') {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetBookings({ request, env, userContext: await getUserContext(env, (await loadSessionRequest(request, env)).userId) }));
        }
        if (method === 'GET' && params?.id && path === `/bookings/${params.id}`) {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetBooking({ request, env, params, userContext: await getUserContext(env, (await loadSessionRequest(request, env)).userId) }));
        }
        if (method === 'GET' && path === '/check-ins') {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetCheckIns({ request, env, userContext: await getUserContext(env, (await loadSessionRequest(request, env)).userId) }));
        }
        if (method === 'GET' && path === '/check-outs') {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetCheckOuts({ request, env, userContext: await getUserContext(env, (await loadSessionRequest(request, env)).userId) }));
        }
        if (method === 'GET' && (path === '/rooms' || (params?.propertyId && path === `/properties/${params.propertyId}/rooms`))) {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetRooms({ request, env, params, userContext: await getUserContext(env, (await loadSessionRequest(request, env)).userId) }));
        }
        if (method === 'GET' && path === '/availability') {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetAvailability({ request, env, userContext: await getUserContext(env, (await loadSessionRequest(request, env)).userId) }));
        }
        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}


/**
 * Clerk Dashboard API (Read-Only)
 * GET /api/clerk/dashboard - Aggregated stats for clerk read-only dashboard
 */

import { json, dbError, createClient } from '../../../lib/supabase.js';
import { withGuard, requireClerkReadOnly, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { loadSessionRequest } from '../../../lib/session.js';

async function handleGet({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);

    const today = new Date().toISOString().split('T')[0];

    // Parallel queries for clerk dashboard stats
    const [
        { count: totalRooms },
        { count: availableRooms },
        { count: occupiedRooms },
        { count: maintenanceRooms },
        { count: todayCheckins },
        { count: todayCheckouts },
        { count: pendingBookings },
        { count: confirmedBookings },
        { data: roomsData },
        { data: checkinsData },
        { data: checkoutsData }
    ] = await Promise.all([
        supabase.from('rooms').select('*', { count: 'exact', head: true })
            .in('property_id', supabase.from('properties').select('id').eq('tenant_id', tenantId).eq('status', 'active')),
        supabase.from('rooms').select('*', { count: 'exact', head: true })
            .in('property_id', supabase.from('properties').select('id').eq('tenant_id', tenantId).eq('status', 'active'))
            .eq('status', 'available'),
        supabase.from('rooms').select('*', { count: 'exact', head: true })
            .in('property_id', supabase.from('properties').select('id').eq('tenant_id', tenantId).eq('status', 'active'))
            .eq('status', 'occupied'),
        supabase.from('rooms').select('*', { count: 'exact', head: true })
            .in('property_id', supabase.from('properties').select('id').eq('tenant_id', tenantId).eq('status', 'active'))
            .eq('status', 'maintenance'),
        supabase.from('bookings').select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('check_in_date', today)
            .in('booking_status', ['confirmed', 'pending']),
        supabase.from('bookings').select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('check_out_date', today)
            .in('booking_status', ['checked_in', 'confirmed']),
        supabase.from('bookings').select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('booking_status', 'pending'),
        supabase.from('bookings').select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('booking_status', 'confirmed'),
        supabase.from('rooms')
            .select(`
                id, room_number, floor, status,
                room_type:room_types!inner(id, name, base_price),
                property:properties!inner(id, name, slug)
            `)
            .in('property_id', supabase.from('properties').select('id').eq('tenant_id', tenantId).eq('status', 'active'))
            .order('room_number')
            .limit(20),
        supabase.from('bookings')
            .select(`
                id, guest_name, guest_email, guest_phone,
                check_in_date, check_out_date,
                room:rooms!inner(id, room_number),
                room_type:room_types!inner(id, name),
                property:properties!inner(id, name, slug)
            `)
            .eq('tenant_id', tenantId)
            .eq('check_in_date', today)
            .in('booking_status', ['confirmed', 'pending'])
            .order('check_in_date')
            .limit(10),
        supabase.from('bookings')
            .select(`
                id, guest_name, guest_email, guest_phone,
                check_in_date, check_out_date,
                room:rooms!inner(id, room_number),
                room_type:room_types!inner(id, name),
                property:properties!inner(id, name, slug)
            `)
            .eq('tenant_id', tenantId)
            .eq('check_out_date', today)
            .in('booking_status', ['checked_in', 'confirmed'])
            .order('check_out_date')
            .limit(10)
    ]);

    // Calculate occupancy rate
    const occupancyRate = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;

    // Format room status data
    const roomStatus = (roomsData || []).map(r => ({
        id: r.id,
        room_number: r.room_number,
        floor: r.floor,
        status: r.status,
        room_type: r.room_type?.name || '',
        room_type_id: r.room_type?.id || '',
        base_price: r.room_type?.base_price || 0,
        property: r.property?.name || '',
        property_id: r.property?.id || '',
        property_slug: r.property?.slug || ''
    }));

    // Format today's check-ins
    const todayCheckinsList = (checkinsData || []).map(b => ({
        id: b.id,
        guest_name: b.guest_name,
        guest_email: b.guest_email,
        guest_phone: b.guest_phone,
        check_in_date: b.check_in_date,
        check_out_date: b.check_out_date,
        room_number: b.room?.room_number || '',
        room_type: b.room_type?.name || '',
        property: b.property?.name || ''
    }));

    // Format today's check-outs
    const todayCheckoutsList = (checkoutsData || []).map(b => ({
        id: b.id,
        guest_name: b.guest_name,
        guest_email: b.guest_email,
        guest_phone: b.guest_phone,
        check_in_date: b.check_in_date,
        check_out_date: b.check_out_date,
        room_number: b.room?.room_number || '',
        room_type: b.room_type?.name || '',
        property: b.property?.name || ''
    }));

    return json({
        total_rooms: totalRooms || 0,
        rooms_available: availableRooms || 0,
        rooms_occupied: occupiedRooms || 0,
        rooms_maintenance: maintenanceRooms || 0,
        occupancy_rate: occupancyRate,
        today_checkins: todayCheckins || 0,
        today_checkouts: todayCheckouts || 0,
        pending_bookings: pendingBookings || 0,
        confirmed_bookings: confirmedBookings || 0,
        room_status: roomStatus,
        today_checkins_list: todayCheckinsList,
        today_checkouts_list: todayCheckoutsList
    });
}

export async function onRequest({ request, env }) {
    const method = request.method;

    try {
        if (method === 'GET') {
            const session = await loadSessionRequest(request, env);
            const userContext = await getUserContext(env, session.userId);
            return withGuard(requireClerkReadOnly)(request, env, () => handleGet({ request, env, userContext }));
        }
        return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}
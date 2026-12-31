/**
 * Tenant Dashboard API
 * GET /api/tenant/dashboard - Aggregated stats for tenant admin home
 */

import { json, dbError, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { loadSessionRequest } from '../../../lib/session.js';
import { checkTenantCanWrite } from '../../../lib/entitlements.js';

async function handleGet({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);

    // Check tenant can write
    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const today = new Date().toISOString().split('T')[0];
    const weekFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];

    // Parallel queries for dashboard stats
    const [
        { count: totalProperties },
        { count: totalRooms },
        { count: availableRooms },
        { count: occupiedRooms },
        { count: maintenanceRooms },
        { count: upcomingCheckins },
        { count: upcomingCheckouts },
        { count: pendingBookings },
        { count: confirmedBookings },
        { count: cancelledBookings },
        { data: recentBookings },
        { data: upcomingCheckinsData },
        { data: upcomingCheckoutsData }
    ] = await Promise.all([
        supabase.from('properties').select('*', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'active'),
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
            .in('booking_status', ['pending', 'confirmed'])
            .gte('check_in_date', today)
            .lte('check_in_date', weekFromNow),
        supabase.from('bookings').select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .in('booking_status', ['confirmed', 'checked_in'])
            .gte('check_out_date', today)
            .lte('check_out_date', weekFromNow),
        supabase.from('bookings').select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('booking_status', 'pending'),
        supabase.from('bookings').select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('booking_status', 'confirmed'),
        supabase.from('bookings').select('*', { count: 'exact', head: true })
            .eq('tenant_id', tenantId)
            .eq('booking_status', 'cancelled'),
        supabase.from('bookings')
            .select('id, guest_name, room_type_name, check_in_date, check_out_date, booking_status')
            .eq('tenant_id', tenantId)
            .order('created_at', { ascending: false })
            .limit(5),
        supabase.from('bookings')
            .select('id, guest_name, room_type_name, room_number, check_in_date, check_out_date, booking_status')
            .eq('tenant_id', tenantId)
            .in('booking_status', ['pending', 'confirmed'])
            .gte('check_in_date', today)
            .lte('check_in_date', weekFromNow)
            .order('check_in_date')
            .limit(10),
        supabase.from('bookings')
            .select('id, guest_name, room_type_name, room_number, check_in_date, check_out_date, booking_status')
            .eq('tenant_id', tenantId)
            .in('booking_status', ['confirmed', 'checked_in'])
            .gte('check_out_date', today)
            .lte('check_out_date', weekFromNow)
            .order('check_out_date')
            .limit(10)
    ]);

    // Get revenue this month
    const { data: revenueData } = await supabase
        .from('bookings')
        .select('total_amount')
        .eq('tenant_id', tenantId)
        .eq('booking_status', 'confirmed')
        .gte('check_in_date', monthStart);

    const revenueThisMonth = revenueData?.reduce((sum, b) => sum + (parseFloat(b.total_amount) || 0), 0) || 0;

    // Calculate occupancy rate
    const occupancyRate = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;

    // Format recent bookings
    const recentBookingsFormatted = (recentBookings || []).map(b => ({
        id: b.id,
        guest_name: b.guest_name,
        room_type: b.room_type_name,
        check_in: b.check_in_date,
        check_out: b.check_out_date,
        status: b.booking_status
    }));

    // Format upcoming activity (check-ins and check-outs in next 7 days)
    const upcomingActivity = [
        ...((upcomingCheckinsData || []).map(b => ({
            id: b.id,
            guest_name: b.guest_name,
            room_type: b.room_type_name,
            room_number: b.room_number,
            check_in: b.check_in_date,
            check_out: b.check_out_date,
            status: 'check_in',
            booking_status: b.booking_status
        }))),
        ...((upcomingCheckoutsData || []).map(b => ({
            id: b.id,
            guest_name: b.guest_name,
            room_type: b.room_type_name,
            room_number: b.room_number,
            check_in: b.check_in_date,
            check_out: b.check_out_date,
            status: 'check_out',
            booking_status: b.booking_status
        })))
    ].sort((a, b) => new Date(a.check_in) - new Date(b.check_in)).slice(0, 10);

    const totalBookings = (confirmedBookings || 0) + (pendingBookings || 0) + (cancelledBookings || 0);

    return json({
        total_properties: totalProperties || 0,
        total_rooms: totalRooms || 0,
        rooms_total: totalRooms || 0,  // alias for frontend
        rooms_available: availableRooms || 0,
        rooms_occupied: occupiedRooms || 0,
        rooms_maintenance: maintenanceRooms || 0,
        occupancy_rate: occupancyRate,
        revenue_month: revenueThisMonth,
        upcoming_checkins: upcomingCheckins || 0,
        upcoming_checkouts: upcomingCheckouts || 0,
        pending_bookings: pendingBookings || 0,
        confirmed_bookings: confirmedBookings || 0,
        cancelled_bookings: cancelledBookings || 0,
        total_bookings: totalBookings,  // alias for frontend
        recent_bookings: recentBookingsFormatted,
        upcoming_activity: upcomingActivity
    });
}

export async function onRequest({ request, env }) {
    const method = request.method;

    try {
        if (method === 'GET') {
            const session = await loadSessionRequest(request, env);
            const userContext = await getUserContext(env, session.userId);
            return withGuard(requireTenantAdmin)(request, env, () => handleGet({ request, env, userContext }));
        }
        return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}
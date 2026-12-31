/**
 * Tenant Reports API
 * GET /api/tenant/reports/occupancy - Occupancy report
 * GET /api/tenant/reports/revenue - Revenue report
 * GET /api/tenant/reports/bookings - Bookings report
 * Requires feat_reporting entitlement
 */

import { json, dbError, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { resolveEntitlement } from '../../../lib/entitlements.js';
import { validateDate } from '../../../lib/validation.js';

/**
 * Check if tenant has reporting feature enabled
 * @param {Object} supabase - Supabase client
 * @param {string} tenantId - Tenant UUID
 * @returns {Promise<void>} Throws if not entitled
 */
async function requireReportingFeature(supabase, tenantId) {
    const entitlement = await resolveEntitlement(supabase, tenantId, 'reporting');
    if (!entitlement.is_enabled) {
        throw dbError('Reporting feature not available for this plan', 402, 'FEATURE_NOT_AVAILABLE');
    }
}

/**
 * GET /api/tenant/reports/occupancy
 * Occupancy report for date range
 * Query params: property_id, date_from, date_to, group_by (day|week|month)
 */
async function handleGetOccupancyReport({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    await requireReportingFeature(supabase, tenantId);

    const propertyId = url.searchParams.get('property_id');
    const dateFrom = url.searchParams.get('date_from');
    const dateTo = url.searchParams.get('date_to');
    const groupBy = url.searchParams.get('group_by') || 'day';

    if (!dateFrom || !dateTo) {
        throw dbError('date_from and date_to are required', 400);
    }
    validateDate(dateFrom);
    validateDate(dateTo);
    if (dateFrom >= dateTo) throw dbError('date_to must be after date_from', 400);

    // Verify property belongs to tenant if specified
    if (propertyId) {
        const { data: property } = await createClient(env)
            .from('properties')
            .select('id')
            .eq('id', propertyId)
            .eq('tenant_id', tenantId)
            .single();
        if (!property) throw dbError('Property not found', 404);
    }

    // Get all rooms in tenant's properties
    let roomsQuery = createClient(env)
        .from('rooms')
        .select('id, property_id, room_type_id, status, room_number, floor')
        .in('property_id', createClient(env)
            .from('properties')
            .select('id')
            .eq('tenant_id', tenantId)
            .eq('status', 'active'));

    if (propertyId) {
        roomsQuery = roomsQuery.eq('property_id', propertyId);
    }

    const { data: rooms, error: roomsError } = await roomsQuery;
    if (roomsError) throw dbError(roomsError.message);

    const roomIds = (rooms || []).map(r => r.id);
    const totalRooms = roomIds.length;

    // Get bookings in date range
    let bookingsQuery = createClient(env)
        .from('bookings')
        .select('id, room_id, check_in_date, check_out_date, booking_status, total_amount, property_id')
        .eq('tenant_id', tenantId)
        .in('booking_status', ['confirmed', 'checked_in', 'checked_out'])
        .lte('check_in_date', dateTo)
        .gte('check_out_date', dateFrom);

    if (propertyId) {
        bookingsQuery = bookingsQuery.eq('property_id', propertyId);
    }

    const { data: bookings, error: bookingsError } = await bookingsQuery;
    if (bookingsError) throw dbError(bookingsError.message);

    // Calculate occupancy by day
    const occupancyByDay = {};
    const currentDate = new Date(dateFrom);
    const endDate = new Date(dateTo);

    while (currentDate <= endDate) {
        const dateStr = currentDate.toISOString().split('T')[0];
        occupancyByDay[dateStr] = { total: totalRooms, occupied: 0, available: 0, maintenance: 0, revenue: 0 };
        currentDate.setDate(currentDate.getDate() + 1);
    }

    // Process bookings
    for (const booking of (bookings || [])) {
        const checkIn = new Date(booking.check_in_date);
        const checkOut = new Date(booking.check_out_date);

        let current = new Date(Math.max(checkIn, new Date(dateFrom)));
        const end = new Date(Math.min(checkOut, new Date(dateTo)));

        while (current < end) {
            const dateStr = current.toISOString().split('T')[0];
            if (occupancyByDay[dateStr]) {
                occupancyByDay[dateStr].occupied += 1;
                if (booking.booking_status === 'checked_in' || booking.booking_status === 'confirmed') {
                    occupancyByDay[dateStr].revenue += parseFloat(booking.total_amount || 0) / (checkOut - checkIn) * 86400000; // distribute revenue per night
                }
            }
            current.setDate(current.getDate() + 1);
        }
    }

    // Add room status for days without bookings
    for (const room of (rooms || [])) {
        const checkIn = new Date(dateFrom);
        const checkOut = new Date(dateTo);

        let current = new Date(checkIn);
        while (current <= checkOut) {
            const dateStr = current.toISOString().split('T')[0];
            if (occupancyByDay[dateStr] && room.status !== 'occupied') {
                if (room.status === 'available') occupancyByDay[dateStr].available += 1;
                else if (room.status === 'maintenance') occupancyByDay[dateStr].maintenance += 1;
            }
            current.setDate(current.getDate() + 1);
        }
    }

    // Group by week/month if requested
    let result = { daily: Object.entries(occupancyByDay).map(([date, data]) => ({
        date,
        total_rooms: data.total,
        occupied_rooms: data.occupied,
        available_rooms: Math.max(0, data.total - data.occupied),
        maintenance_rooms: data.maintenance,
        occupancy_rate: data.total > 0 ? Math.round((data.occupied / data.total) * 100) : 0,
        revenue: Math.round(data.revenue * 100) / 100
    })) };

    if (groupBy === 'week') {
        result.weekly = groupByWeek(result.daily);
    } else if (groupBy === 'month') {
        result.monthly = groupByMonth(result.daily);
    }

    // Summary
    const totalDays = result.daily.length;
    const avgOccupancy = totalDays > 0
        ? Math.round(result.daily.reduce((sum, d) => sum + d.occupancy_rate, 0) / totalDays)
        : 0;
    const totalRevenue = result.daily.reduce((sum, d) => sum + d.revenue, 0);

    return json({
        report: 'occupancy',
        date_from: dateFrom,
        date_to: dateTo,
        property_id: propertyId || null,
        group_by: groupBy,
        summary: {
            total_rooms: totalRooms,
            total_days: totalDays,
            avg_occupancy_rate: avgOccupancy,
            total_revenue: Math.round(totalRevenue * 100) / 100
        },
        data: result
    });
}

/**
 * GET /api/tenant/reports/revenue
 * Revenue report for date range
 * Query params: property_id, date_from, date_to, group_by (day|week|month)
 */
async function handleGetRevenueReport({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    await requireReportingFeature(supabase, tenantId);

    const propertyId = url.searchParams.get('property_id');
    const dateFrom = url.searchParams.get('date_from');
    const dateTo = url.searchParams.get('date_to');
    const groupBy = url.searchParams.get('group_by') || 'day';

    if (!dateFrom || !dateTo) {
        throw dbError('date_from and date_to are required', 400);
    }
    validateDate(dateFrom);
    validateDate(dateTo);
    if (dateFrom >= dateTo) throw dbError('date_to must be after date_from', 400);

    if (propertyId) {
        const { data: property } = await createClient(env)
            .from('properties')
            .select('id')
            .eq('id', propertyId)
            .eq('tenant_id', tenantId)
            .single();
        if (!property) throw dbError('Property not found', 404);
    }

    let query = createClient(env)
        .from('bookings')
        .select('id, property_id, check_in_date, check_out_date, total_amount, booking_status, payment_status')
        .eq('tenant_id', tenantId)
        .in('booking_status', ['confirmed', 'checked_in', 'checked_out'])
        .lte('check_in_date', dateTo)
        .gte('check_out_date', dateFrom);

    if (propertyId) query = query.eq('property_id', propertyId);

    const { data: bookings, error } = await query;
    if (error) throw dbError(error.message);

    // Calculate revenue by day
    const revenueByDay = {};
    const currentDate = new Date(dateFrom);
    const endDate = new Date(dateTo);

    while (currentDate <= endDate) {
        const dateStr = currentDate.toISOString().split('T')[0];
        revenueByDay[dateStr] = { room_revenue: 0, additional_charges: 0, tax: 0, total: 0, booking_count: 0 };
        currentDate.setDate(currentDate.getDate() + 1);
    }

    for (const booking of (bookings || [])) {
        const checkIn = new Date(booking.check_in_date);
        const checkOut = new Date(booking.check_out_date);

        let current = new Date(Math.max(checkIn, new Date(dateFrom)));
        const end = new Date(Math.min(checkOut, new Date(dateTo)));
        const nights = Math.max(1, Math.ceil((end - current) / 86400000));
        const revenuePerNight = parseFloat(booking.total_amount || 0) / nights;

        while (current < end) {
            const dateStr = current.toISOString().split('T')[0];
            if (revenueByDay[dateStr]) {
                revenueByDay[dateStr].room_revenue += revenuePerNight;
                revenueByDay[dateStr].total += revenuePerNight;
                revenueByDay[dateStr].booking_count += 1;
            }
            current.setDate(current.getDate() + 1);
        }
    }

    let result = { daily: Object.entries(revenueByDay).map(([date, data]) => ({
        date,
        room_revenue: Math.round(data.room_revenue * 100) / 100,
        additional_charges: Math.round(data.additional_charges * 100) / 100,
        tax: Math.round(data.tax * 100) / 100,
        total_revenue: Math.round(data.total * 100) / 100,
        booking_count: data.booking_count
    })) };

    if (groupBy === 'week') {
        result.weekly = groupByWeek(result.daily, ['room_revenue', 'additional_charges', 'tax', 'total_revenue', 'booking_count']);
    } else if (groupBy === 'month') {
        result.monthly = groupByMonth(result.daily, ['room_revenue', 'additional_charges', 'tax', 'total_revenue', 'booking_count']);
    }

    const totalRevenue = result.daily.reduce((sum, d) => sum + d.total_revenue, 0);
    const totalBookings = result.daily.reduce((sum, d) => sum + d.booking_count, 0);
    const avgDailyRevenue = totalDays > 0 ? totalRevenue / totalDays : 0;

    return json({
        report: 'revenue',
        date_from: dateFrom,
        date_to: dateTo,
        property_id: propertyId || null,
        group_by: groupBy,
        summary: {
            total_revenue: Math.round(totalRevenue * 100) / 100,
            total_bookings: totalBookings,
            avg_daily_revenue: Math.round(avgDailyRevenue * 100) / 100,
            date_range_days: result.daily.length
        },
        data: result
    });
}

/**
 * GET /api/tenant/reports/bookings
 * Bookings report for date range
 * Query params: property_id, date_from, date_to, status, group_by (day|week|month)
 */
async function handleGetBookingsReport({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    await requireReportingFeature(supabase, tenantId);

    const propertyId = url.searchParams.get('property_id');
    const dateFrom = url.searchParams.get('date_from');
    const dateTo = url.searchParams.get('date_to');
    const status = url.searchParams.get('status');
    const groupBy = url.searchParams.get('group_by') || 'day';

    if (!dateFrom || !dateTo) {
        throw dbError('date_from and date_to are required', 400);
    }
    validateDate(dateFrom);
    validateDate(dateTo);
    if (dateFrom >= dateTo) throw dbError('date_to must be after date_from', 400);

    if (propertyId) {
        const { data: property } = await createClient(env)
            .from('properties')
            .select('id')
            .eq('id', propertyId)
            .eq('tenant_id', tenantId)
            .single();
        if (!property) throw dbError('Property not found', 404);
    }

    let query = createClient(env)
        .from('bookings')
        .select('id, property_id, room_id, guest_name, check_in_date, check_out_date, nights, total_amount, booking_status, payment_status, created_at')
        .eq('tenant_id', tenantId)
        .lte('check_in_date', dateTo)
        .gte('check_out_date', dateFrom);

    if (propertyId) query = query.eq('property_id', propertyId);
    if (status) query = query.eq('booking_status', status);

    const { data: bookings, error } = await query;
    if (error) throw dbError(error.message);

    // Group by check-in date
    const bookingsByDay = {};
    const currentDate = new Date(dateFrom);
    const endDate = new Date(dateTo);

    while (currentDate <= endDate) {
        const dateStr = currentDate.toISOString().split('T')[0];
        bookingsByDay[dateStr] = { total: 0, confirmed: 0, pending: 0, checked_in: 0, checked_out: 0, cancelled: 0, revenue: 0 };
        currentDate.setDate(currentDate.getDate() + 1);
    }

    for (const booking of (bookings || [])) {
        const dateStr = booking.check_in_date;
        if (bookingsByDay[dateStr]) {
            bookingsByDay[dateStr].total += 1;
            const statusKey = booking.booking_status;
            if (bookingsByDay[dateStr][statusKey] !== undefined) {
                bookingsByDay[dateStr][statusKey] += 1;
            }
            bookingsByDay[dateStr].revenue += parseFloat(booking.total_amount || 0);
        }
    }

    let result = { daily: Object.entries(bookingsByDay).map(([date, data]) => ({
        date,
        total_bookings: data.total,
        confirmed: data.confirmed,
        pending: data.pending,
        checked_in: data.checked_in,
        checked_out: data.checked_out,
        cancelled: data.cancelled,
        revenue: Math.round(data.revenue * 100) / 100
    })) };

    if (groupBy === 'week') {
        result.weekly = groupByWeek(result.daily, ['total_bookings', 'confirmed', 'pending', 'checked_in', 'checked_out', 'cancelled', 'revenue']);
    } else if (groupBy === 'month') {
        result.monthly = groupByMonth(result.daily, ['total_bookings', 'confirmed', 'pending', 'checked_in', 'checked_out', 'cancelled', 'revenue']);
    }

    const totalBookings = result.daily.reduce((sum, d) => sum + d.total_bookings, 0);
    const totalRevenue = result.daily.reduce((sum, d) => sum + d.revenue, 0);

    return json({
        report: 'bookings',
        date_from: dateFrom,
        date_to: dateTo,
        property_id: propertyId || null,
        status: status || null,
        group_by: groupBy,
        summary: {
            total_bookings: totalBookings,
            total_revenue: Math.round(totalRevenue * 100) / 100,
            confirmed_bookings: result.daily.reduce((sum, d) => sum + d.confirmed, 0),
            pending_bookings: result.daily.reduce((sum, d) => sum + d.pending, 0),
            cancelled_bookings: result.daily.reduce((sum, d) => sum + d.cancelled, 0)
        },
        data: result
    });
}

/**
 * Group daily data by week
 */
function groupByWeek(dailyData, numericFields = ['total_rooms', 'occupied_rooms', 'available_rooms', 'maintenance_rooms', 'occupancy_rate', 'revenue']) {
    const weeks = {};
    for (const day of dailyData) {
        const date = new Date(day.date);
        const weekStart = new Date(date);
        weekStart.setDate(date.getDate() - date.getDay()); // Sunday
        const weekKey = weekStart.toISOString().split('T')[0];

        if (!weeks[weekKey]) {
            weeks[weekKey] = { week_start: weekKey, days: 0 };
            for (const field of numericFields) {
                weeks[weekKey][field] = 0;
            }
        }
        weeks[weekKey].days += 1;
        for (const field of numericFields) {
            if (day[field] !== undefined) {
                weeks[weekKey][field] += day[field];
            }
        }
    }

    return Object.entries(weeks).map(([weekStart, data]) => {
        const avgFields = ['occupancy_rate'];
        for (const field of avgFields) {
            if (data[field] !== undefined && data.days > 0) {
                data[field] = Math.round(data[field] / data.days);
            }
        }
        return data;
    }).sort((a, b) => a.week_start.localeCompare(b.week_start));
}

/**
 * Group daily data by month
 */
function groupByMonth(dailyData, numericFields = ['total_rooms', 'occupied_rooms', 'available_rooms', 'maintenance_rooms', 'occupancy_rate', 'revenue']) {
    const months = {};
    for (const day of dailyData) {
        const date = new Date(day.date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

        if (!months[monthKey]) {
            months[monthKey] = { month: monthKey, days: 0 };
            for (const field of numericFields) {
                months[monthKey][field] = 0;
            }
        }
        months[monthKey].days += 1;
        for (const field of numericFields) {
            if (day[field] !== undefined) {
                months[monthKey][field] += day[field];
            }
        }
    }

    return Object.entries(months).map(([month, data]) => {
        const avgFields = ['occupancy_rate'];
        for (const field of avgFields) {
            if (data[field] !== undefined && data.days > 0) {
                data[field] = Math.round(data[field] / data.days);
            }
        }
        return data;
    }).sort((a, b) => a.month.localeCompare(b.month));
}

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/tenant', '');

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        if (method === 'GET') {
            if (path === '/reports/occupancy') {
                return withGuard(requireTenantAdmin)(request, env, () => handleGetOccupancyReport({ request, env, userContext }));
            }
            if (path === '/reports/revenue') {
                return withGuard(requireTenantAdmin)(request, env, () => handleGetRevenueReport({ request, env, userContext }));
            }
            if (path === '/reports/bookings') {
                return withGuard(requireTenantAdmin)(request, env, () => handleGetBookingsReport({ request, env, userContext }));
            }
        }

        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

// Import at the end to avoid circular dependency issues
import { loadSessionRequest } from '../../../lib/session.js';
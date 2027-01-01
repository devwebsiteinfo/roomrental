/**
 * Superadmin Analytics API
 * GET /api/superadmin/analytics - Get platform analytics stats
 */

import { dbError, createClient } from '../../lib/supabase.js';
import { withGuard, requireSuperadmin } from '../../lib/rbac.js';

/**
 * GET /api/superadmin/analytics
 * Get platform analytics overview stats
 */
async function handleGetAnalytics({ request, env }) {
    const supabase = createClient(env);

    // Parallel queries for stats
    const [
        { count: totalTenants },
        { count: activeTenants },
        { count: suspendedTenants },
        { data: planCounts },
        { data: propData },
        { data: roomData },
        { data: bookingData },
        { data: revenueData },
        { data: expiryData }
    ] = await Promise.all([
        createClient(env).from('tenants').select('*', { count: 'exact', head: true }),
        createClient(env).from('tenants').select('*', { count: 'exact', head: true }).eq('status', 'active'),
        createClient(env).from('tenants').select('*', { count: 'exact', head: true }).eq('status', 'suspended'),
        createClient(env).from('tenants').select('plan_id, subscription_plans(name)').eq('status', 'active'),
        createClient(env).from('properties').select('*', { count: 'exact', head: true }).eq('status', 'active'),
        createClient(env).from('rooms').select('*', { count: 'exact', head: true }).eq('status', 'available'),
        createClient(env).from('bookings').select('*', { count: 'exact', head: true }).eq('booking_status', 'confirmed'),
        createClient(env).from('tenants').select('payment_status, plan_status, subscription_plans(price)').eq('status', 'active'),
        createClient(env).from('tenants').select('business_name, plan_end_date, plan_status').eq('plan_status', 'expired').not('plan_end_date', 'is', null)
    ]);

    // Compute plan distribution
    const planDist = {};
    if (planCounts) {
        for (const t of planCounts) {
            const name = t.subscription_plans?.name || 'Unknown';
            planDist[name] = (planDist[name] || 0) + 1;
        }
    }

    // Compute expiry alerts (next 30 days)
    const alerts = [];
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (expiryData) {
        for (const t of expiryData) {
            if (t.plan_end_date && new Date(t.plan_end_date) <= thirtyDays) {
                alerts.push({
                    tenant: t.business_name,
                    plan_end_date: t.plan_end_date,
                    days_remaining: Math.ceil((new Date(t.plan_end_date) - now) / (1000 * 60 * 60 * 24))
                });
            }
        }
    }

    // Calculate revenue
    let totalRevenue = 0;
    let monthlyRevenue = 0;
    if (revenueData) {
        const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
        for (const t of revenueData) {
            const price = t.subscription_plans?.price || 0;
            if (t.payment_status === 'paid') {
                totalRevenue += price;
                if (t.payment_received_date && t.payment_received_date.startsWith(new Date().toISOString().slice(0, 7))) {
                    monthlyRevenue += price;
                }
            }
        }
    }

    // Calculate average occupancy
    let avgOccupancy = 0;
    let totalRooms = roomData?.count || 0;
    let totalBookings = bookingData?.count || 0;

    if (totalRooms > 0 && totalBookings > 0) {
        // Simplified occupancy calculation
        avgOccupancy = Math.min(100, Math.round((totalBookings / totalRooms) * 100));
    }

    return json({
        total_tenants: totalTenants || 0,
        active_tenants: activeTenants || 0,
        suspended_tenants: suspendedTenants || 0,
        expired_subscriptions: planCounts?.filter(t => t.plan_status === 'expired').length || 0,
        plan_distribution: planDist,
        total_properties: propData?.count || 0,
        total_rooms: roomData?.count || 0,
        active_bookings: bookingData?.count || 0,
        monthly_revenue: monthlyRevenue,
        total_revenue: totalRevenue,
        avg_occupancy_rate: avgOccupancy,
        expiry_alerts: alerts.slice(0, 10)
    });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;

    try {
        if (method === 'GET') {
            return withGuard(requireSuperadmin)(request, env, () => handleGetAnalytics({ request, env }));
        }
        return json({ error: 'Method not allowed' }, 405);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}
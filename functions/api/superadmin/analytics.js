/**
 * Superadmin Analytics API
 * GET /api/superadmin/analytics - Get platform analytics stats
 */

import { dbError, createClient } from '../../lib/supabase.js';
import { withGuard, requireSuperadmin } from '../../lib/rbac.js';
import { json } from '../../lib/session.js';

/**
 * GET /api/superadmin/analytics
 * Get platform analytics overview stats
 */
async function handleGetAnalytics({ request, env }) {
    console.log('[Analytics] handleGetAnalytics called');
    const supabase = createClient(env);

    // Execute each query separately with error handling to identify which one fails
    const [totalTenantsRes, activeTenantsRes, suspendedTenantsRes, planCountsRes, totalPropertiesRes, totalRoomsRes, activeBookingsRes, revenueDataRes, expiryDataRes] = await Promise.all([
        supabase.from('tenants').select('*', { count: 'exact', head: true }),
        supabase.from('tenants').select('*', { count: 'exact', head: true }).eq('status', 'active'),
        supabase.from('tenants').select('*', { count: 'exact', head: true }).eq('status', 'suspended'),
        supabase.from('tenants').select('plan_id, plan_status').eq('status', 'active'),
        supabase.from('properties').select('*', { count: 'exact', head: true }).eq('status', 'active'),
        supabase.from('rooms').select('*', { count: 'exact', head: true }).eq('status', 'available'),
        supabase.from('bookings').select('*', { count: 'exact', head: true }).eq('booking_status', 'confirmed'),
        supabase.from('tenants').select('payment_status, payment_received_date, plan_status, plan_id').eq('status', 'active'),
        supabase.from('tenants').select('business_name, plan_end_date, plan_status').eq('plan_status', 'expired').not('plan_end_date', 'is', null)
    ]);

    // Check for errors in each query
    const queries = [
        { name: 'totalTenants', res: totalTenantsRes },
        { name: 'activeTenants', res: activeTenantsRes },
        { name: 'suspendedTenants', res: suspendedTenantsRes },
        { name: 'planCounts', res: planCountsRes },
        { name: 'totalProperties', res: totalPropertiesRes },
        { name: 'totalRooms', res: totalRoomsRes },
        { name: 'activeBookings', res: activeBookingsRes },
        { name: 'revenueData', res: revenueDataRes },
        { name: 'expiryData', res: expiryDataRes }
    ];

    for (const q of queries) {
        if (q.res.error) {
            console.error(`Analytics query error [${q.name}]:`, q.res.error);
            throw new Error(`Query ${q.name} failed: ${q.res.error.message}`);
        }
    }

    const totalTenants = totalTenantsRes.count || 0;
    const activeTenants = activeTenantsRes.count || 0;
    const suspendedTenants = suspendedTenantsRes.count || 0;
    const planCounts = planCountsRes.data || [];
    const totalProperties = totalPropertiesRes.count || 0;
    const totalRooms = totalRoomsRes.count || 0;
    const activeBookings = activeBookingsRes.count || 0;
    const revenueData = revenueDataRes.data || [];
    const expiryData = expiryDataRes.data || [];

    // Fetch subscription plans for plan distribution and revenue calculation
    const { data: plansData } = await supabase
        .from('subscription_plans')
        .select('id, name, price, currency, billing_period');
    const plansMap = new Map((plansData || []).map(p => [p.id, p]));

    // Compute plan distribution
    const planDist = {};
    if (planCounts) {
        for (const t of planCounts) {
            const plan = t.plan_id ? plansMap.get(t.plan_id) : null;
            const name = plan?.name || 'No Plan';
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
    const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
    if (revenueData) {
        for (const t of revenueData) {
            const plan = t.plan_id ? plansMap.get(t.plan_id) : null;
            const price = plan?.price || 0;
            if (t.payment_status === 'paid') {
                totalRevenue += price;
                if (t.payment_received_date && t.payment_received_date.startsWith(currentMonth)) {
                    monthlyRevenue += price;
                }
            }
        }
    }

    // Calculate average occupancy
    let avgOccupancy = 0;
    const rooms = totalRooms || 0;
    const bookings = activeBookings || 0;

    if (rooms > 0 && bookings > 0) {
        // Simplified occupancy calculation
        avgOccupancy = Math.min(100, Math.round((bookings / rooms) * 100));
    }

    return json({
        total_tenants: totalTenants || 0,
        active_tenants: activeTenants || 0,
        suspended_tenants: suspendedTenants || 0,
        expired_subscriptions: planCounts?.filter(t => t.plan_status === 'expired').length || 0,
        plan_distribution: planDist,
        total_properties: totalProperties || 0,
        total_rooms: rooms,
        active_bookings: bookings,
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
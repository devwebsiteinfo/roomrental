/**
 * Superadmin Platform API
 * GET/PATCH /api/superadmin/platform/settings - Platform settings
 * GET/POST /api/superadmin/platform/announcements - System announcements
 * GET /api/superadmin/platform/stats - Platform statistics
 * GET /api/superadmin/platform/expiry-report - Subscription expiry report
 * GET /api/superadmin/platform/audit-logs - Audit logs
 */

import { json, dbError, validateUUID } from '../../../lib/supabase.js';
import { withGuard, requireSuperadmin, createClient } from '../../../lib/rbac.js';
import { loadSessionRequest } from '../../../lib/session.js';

async function handleGetSettings({ request, env }) {
    const supabase = createClient(env);

    const { data, error } = await supabase
        .from('platform_settings')
        .select('*')
        .eq('id', 1)
        .single();

    if (error || !data) throw dbError('Platform settings not found', 404);
    return json({ settings: data });
}

async function handlePatchSettings({ request, env }) {
    const supabase = createClient(env);
    const body = await request.json();

    const me = await getUserContext(env, (await loadSessionRequest(request, env)).userId);

    const allowed = ['brand_text', 'brand_logo_url', 'support_email'];
    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (patch.support_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(patch.support_email)) {
        throw dbError('Invalid support email', 400);
    }
    if (patch.brand_logo_url && !/^https:\/\/[^\s<>"']+$/.test(patch.brand_logo_url)) {
        throw dbError('Logo URL must be a valid https:// link', 400);
    }

    patch.updated_at = new Date().toISOString();

    const { data, error } = await createClient(env)
        .from('platform_settings')
        .update(patch)
        .eq('id', 1)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Log audit
    await createClient(env).from('audit_logs').insert({
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'platform.settings.update',
        entity_type: 'platform_settings',
        entity_id: 1,
        new_data: patch
    });

    return json({ ok: true, settings: data });
}

async function handleGetAnnouncements({ request, env }) {
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    const status = url.searchParams.get('status');

    const supabase = createClient(env);

    let query = supabase
        .from('announcements')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + (parseInt(url.searchParams.get('limit')) || 20) - 1);

    if (status) query = query.eq('status', status);

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    return json({
        announcements: data || [],
        pagination: { page: 1, limit: 20, total: count || 0 }
    });
}

async function handlePostAnnouncement({ request, env }) {
    const body = await request.json();
    const { title, content, status, target_roles, expires_at } = body;

    if (!title || !content) throw dbError('title and content required', 400);

    const me = await getUserContext(env, (await loadSessionRequest(request, env)).userId);

    const { data, error } = await createClient(env)
        .from('announcements')
        .insert({
            title,
            content,
            status: status || 'published',
            target_roles: target_roles || ['owner', 'admin', 'clerk'],
            expires_at: body.expires_at || null,
            created_by: (await loadSessionRequest(request, env)).userId
        })
        .select()
        .single();

    if (error) throw dbError(error.message);

    return json({ ok: true, announcement: data });
}

async function handlePatchAnnouncement({ request, env, params }) {
    const body = await request.json();
    const allowed = ['title', 'content', 'status', 'target_roles', 'expires_at'];
    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    const { data, error } = await createClient(env)
        .from('announcements')
        .update(patch)
        .eq('id', params.id)
        .select()
        .single();

    if (error) throw dbError(error.message);

    return json({ ok: true, announcement: data });
}

async function handleDeleteAnnouncement({ request, env, params }) {
    const { error } = await createClient(env).from('announcements').delete().eq('id', params.id);
    if (error) throw dbError(error.message);
    return json({ ok: true });
}

async function handleGetStats({ request, env }) {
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
    );

    // Compute plan distribution
    const planDist = {};
    if (planData) {
        for (const t of planData) {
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

    return json({
        total_tenants: totalTenants || 0,
        active_tenants: activeTenants || 0,
        suspended_tenants: suspendedTenants || 0,
        expired_subscriptions: planData?.filter(t => t.plan_status === 'expired').length || 0,
        plan_distribution: planDist,
        total_properties: propData?.count || 0,
        total_rooms: roomData?.count || 0,
        active_bookings: bookingData?.count || 0,
        expiry_alerts: alerts.slice(0, 10)
    });
}

async function handleGetExpiryReport({ request, env }) {
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 50));
    const offset = (page - 1) * limit;

    const supabase = createClient(env);

    const { data, error, count } = await createClient(env)
        .from('tenants')
        .select('id, business_name, slug, plan_id, plan_end_date, plan_status, payment_status, subscription_plans(name, price)', { count: 'exact' })
        .not('plan_end_date', 'is', null)
        .order('plan_end_date', { ascending: true })
        .range(offset, offset + (parseInt(url.searchParams.get('limit')) || 50) - 1);

    if (error) throw dbError(error.message);

    return json({
        data: data || [],
        pagination: { page: 1, limit: 50, total: count || 0 }
    });
}

async function handleGetAuditLogs({ request, env }) {
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 50));
    const offset = (page - 1) * limit;
    const action = url.searchParams.get('action');
    const entity_type = url.searchParams.get('entity_type');
    const tenant_id = url.searchParams.get('tenant_id');

    const supabase = createClient(env);

    let query = createClient(env)
        .from('audit_logs')
        .select('*, profiles(full_name)', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + (parseInt(url.searchParams.get('limit')) || 50) - 1);

    if (action) query = query.eq('action', action);
    if (entity_type) query = query.eq('entity_type', entity_type);
    if (tenant_id) query = query.eq('tenant_id', tenant_id);

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    return json({
        data: data || [],
        pagination: { page: 1, limit: 50, total: count || 0 }
    });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/superadmin/platform', '');

    try {
        // Settings
        if (path === '/settings' && method === 'GET') {
            return withGuard(requireSuperadmin)(request, env, () => handleGetSettings({ request, env }));
        }
        if (path === '/settings' && method === 'PATCH') {
            return withGuard(requireSuperadmin)(request, env, () => handlePatchSettings({ request, env }));
        }

        // Announcements
        if (path === '/announcements' && method === 'GET') {
            return withGuard(requireSuperadmin)(request, env, () => handleGetAnnouncements({ request, env }));
        }
        if (path === '/announcements' && method === 'POST') {
            return withGuard(requireSuperadmin)(request, env, () => handlePostAnnouncement({ request, env }));
        }
        if (path.startsWith('/announcements/') && method === 'PATCH') {
            const id = url.pathname.split('/').pop();
            return withGuard(requireSuperadmin)(request, env, () => handlePatchAnnouncement({ request, env, params: { id } }));
        }
        if (path.startsWith('/announcements/') && method === 'DELETE') {
            const id = url.pathname.split('/').pop();
            return withGuard(requireSuperadmin)(request, env, () => handleDeleteAnnouncement({ request, env, params: { id } }));
        }

        // Stats
        if (path === '/stats' && method === 'GET') {
            return withGuard(requireSuperadmin)(request, env, () => handleGetStats({ request, env }));
        }

        // Expiry Report
        if (path === '/expiry-report' && method === 'GET') {
            return withGuard(requireSuperadmin)(request, env, () => handleGetExpiryReport({ request, env }));
        }

        // Audit Logs
        if (path === '/audit-logs' && method === 'GET') {
            return withGuard(requireSuperadmin)(request, env, () => handleGetAuditLogs({ request, env }));
        }

        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

import { loadSessionRequest } from '../../../lib/session.js';
import { withGuard, requireSuperadmin, createClient, getUserContext } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
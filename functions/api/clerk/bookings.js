/**
 * Clerk Bookings API (Read-Only)
 * GET /api/clerk/bookings - List tenant bookings (read-only)
 * GET /api/clerk/bookings/:id - Get booking details
 * GET /api/clerk/check-ins - Today's check-ins
 * GET /api/clerk/check-outs - Today's check-outs
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireClerkReadOnly, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { loadSessionRequest } from '../../../lib/session.js';

/**
 * GET /api/clerk/bookings
 * List tenant bookings (read-only)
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
 * GET /api/clerk/bookings/:id
 * Get booking details (read-only)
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
            room:rooms!inner(id, room_number, floor)
        `)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (error || !data) throw dbError('Booking not found', 404);

    return json({ booking: data });
}

/**
 * GET /api/clerk/check-ins
 * Today's check-ins
 */
async function handleGetCheckIns({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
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

    if (error) throw dbError(error.message);

    return json({ check_ins: data || [] });
}

/**
 * GET /api/clerk/check-outs
 * Today's check-outs
 */
async function handleGetCheckOuts({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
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

    if (error) throw dbError(error.message);

    return json({ check_outs: data || [] });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/clerk/bookings', '');

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        if (method === 'GET' && !params.id && path === '') {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGet({ request, env, userContext }));
        }
        if (method === 'GET' && params.id && path === `/${params.id}`) {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetById({ request, env, params, userContext }));
        }
        if (method === 'GET' && path === '/check-ins') {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetCheckIns({ request, env, userContext }));
        }
        if (method === 'GET' && path === '/check-outs') {
            return withGuard(requireClerkReadOnly)(request, env, () => handleGetCheckOuts({ request, env, userContext }));
        }
        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

import { loadSessionRequest } from '../../../lib/session.js';
import { withGuard, requireClerkReadOnly, getUserContext, getTenantId, createClient } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
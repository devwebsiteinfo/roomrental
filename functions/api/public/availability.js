/**
 * Public Availability API
 * POST /api/public/availability - Search room availability
 * GET /api/public/availability - Get availability for property
 */

import { json } from '../../lib/session.js';
import { dbError } from '../../lib/supabase.js';
import { createClient } from '../../lib/supabase.js';
import { validateDate, validatePositiveInt } from '../../lib/validation.js';

/**
 * POST /api/public/availability
 * Search room availability for a property
 */
async function handlePost({ request, env }) {
    try {
        const body = await request.json();
        const supabase = createClient(env);

        const { property_id, check_in, check_out, adults, children, infants, rooms } = body;

        // Validate required fields
        if (!property_id) throw dbError('property_id is required', 400);
        if (!check_in) throw dbError('check_in is required', 400);
        if (!check_out) throw dbError('check_out is required', 400);

        const checkIn = validateDate(check_in);
        const checkOut = validateDate(check_out);
        const adultsCount = validatePositiveInt(adults || 1, 1, 20, 'adults');
        const childrenCount = validatePositiveInt(children || 0, 0, 10, 'children');
        const infantsCount = validatePositiveInt(infants || 0, 0, 5, 'infants');
        const numRooms = validatePositiveInt(rooms || 1, 1, 10, 'rooms');

        // Validate dates
        const today = new Date().toISOString().split('T')[0];
        if (checkIn < today) throw dbError('Check-in cannot be in the past', 400);
        if (checkOut <= checkIn) throw dbError('Check-out must be after check-in', 400);

        // Verify property exists and is active
        const { data: property, error: propError } = await supabase
            .from('properties')
            .select('id, tenant_id, name, slug, status')
            .eq('id', property_id)
            .eq('status', 'active')
            .single();

        if (propError || !property) throw dbError('Property not found', 404);

        // Verify tenant is active
        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('id, status, plan_status, plan_end_date, hold_minutes')
            .eq('id', property.tenant_id)
            .single();

        if (tenantError || !tenant) throw dbError('Tenant not found', 404);
        if (tenant.status !== 'active') throw dbError('Property not available', 404);

        // Check subscription status for write operations (availability is read, so allow)
        // But we still need to check for suspended
        if (tenant.status === 'suspended') throw dbError('Property temporarily unavailable', 404);

        // Call availability function
        const { data, error } = await supabase.rpc('check_availability', {
            p_property_id: property_id,
            p_check_in_date: checkIn,
            p_check_out_date: checkOut,
            p_adults: adultsCount,
            p_children: childrenCount,
            p_infants: infantsCount,
            p_num_rooms: numRooms
        });

        if (error) throw dbError(error.message);

        // Format response
        const roomTypes = (data || []).map(rt => ({
            id: rt.room_type_id,
            name: rt.room_type_name,
            base_price: rt.base_price,
            currency: rt.currency,
            available_count: rt.available_count,
            total_rooms: rt.total_rooms,
            max_adults: rt.max_adults,
            max_children: rt.max_children,
            max_infants: rt.max_infants,
            max_occupancy: rt.max_occupancy,
            bed_configuration: rt.bed_configuration,
            capacity_fit: rt.capacity_fit,
            capacity_reason: rt.capacity_reason,
            nights: checkOut - checkIn,
            estimated_base_total: rt.base_price * (checkOut - checkIn) * numRooms
        }));

        return json({
            property: {
                id: property.id,
                name: property.name,
                slug: property.slug
            },
            search: {
                check_in: checkIn,
                check_out: checkOut,
                nights: checkOut - checkIn,
                adults: adultsCount,
                children: childrenCount,
                infants: infantsCount,
                rooms: numRooms
            },
            room_types: roomTypes
        });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * GET /api/public/availability
 * Get availability for a property (simplified - redirect to POST)
 */
async function handleGet({ request, env }) {
    return json({ error: 'Use POST for availability search' }, 405);
}

/**
 * Generic onRequest handler - single export to avoid bundler bug with method-specific exports
 */
export async function onRequest({ request, env, params }) {
    if (request.method === 'GET') {
        return handleGet({ request, env, params });
    }
    if (request.method === 'POST') {
        return handlePost({ request, env, params });
    }
    return json({ error: 'Method not allowed' }, 405);
}
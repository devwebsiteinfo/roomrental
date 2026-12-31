/**
 * Public Pricing API
 * POST /api/public/pricing - Calculate pricing for a booking
 */

import { json, dbError } from '../../../lib/session.js';
import { createClient } from '../../../lib/supabase.js';
import { validateDate, validatePositiveInt, validatePositiveNum } from '../../../lib/validation.js';

/**
 * POST /api/public/pricing
 * Calculate detailed pricing breakdown for a booking
 */
export async function onRequestPost({ request, env }) {
    try {
        const body = await request.json();
        const supabase = createClient(env);

        const {
            room_type_id,
            check_in,
            check_out,
            adults,
            children,
            infants,
            rooms,
            early_checkin,
            late_checkout,
            extra_beds,
            breakfast,
            cots
        } = body;

        // Validate required fields
        if (!room_type_id) throw dbError('room_type_id is required', 400);
        if (!check_in) throw dbError('check_in is required', 400);
        if (!check_out) throw dbError('check_out is required', 400);

        const checkIn = validateDate(check_in);
        const checkOut = validateDate(check_out);
        const adults = validatePositiveInt(adults || 1, 1, 20, 'adults');
        const children = validatePositiveInt(children || 0, 0, 10, 'children');
        const infants = validatePositiveInt(infants || 0, 0, 5, 'infants');
        const rooms = validatePositiveInt(rooms || 1, 1, 10, 'rooms');

        // Validate dates
        const today = new Date().toISOString().split('T')[0];
        if (checkIn < today) throw dbError('Check-in cannot be in the past', 400);
        if (checkOut <= checkIn) throw dbError('Check-out must be after check-in', 400);

        // Call pricing function
        const { data, error } = await supabase.rpc('calculate_pricing', {
            p_room_type_id: room_type_id,
            p_check_in_date: checkIn,
            p_check_out_date: checkOut,
            p_adults: adults,
            p_children: children,
            p_infants: infants,
            p_num_rooms: rooms,
            p_early_checkin: early_checkin || false,
            p_late_checkout: late_checkout || false,
            p_extra_beds: 0,
            p_breakfast: 0,
            p_cots: 0
        });

        if (error) throw dbError(error.message);

        // Get room type info for base price
        const { data: roomType } = await supabase
            .from('room_types')
            .select('id, name, base_price, currency, property_id')
            .eq('id', room_type_id)
            .single();

        // Calculate additional charges (simplified for now)
        const additionalCharges = [];
        let chargesTotal = 0;
        let taxesTotal = 0;

        // Calculate totals
        const nights = checkOut - checkIn;
        const perNightPrices = data || [];
        const baseTotal = perNightPrices.reduce((sum, night) => sum + parseFloat(night.final_price), 0) * rooms;

        // For now, return the per-night breakdown
        return json({
            room_type: roomType,
            search: {
                check_in: checkIn,
                check_out: checkOut,
                nights,
                adults,
                children,
                infants,
                rooms
            },
            nights_breakdown: perNightPrices.map(n => ({
                date: n.night_date,
                base_price: n.base_price,
                applied_rules: n.applied_rules,
                final_price: n.final_price
            }),
            summary: {
                base_total: baseTotal,
                additional_charges: additionalCharges,
                charges_total: chargesTotal,
                taxes: taxesTotal,
                total_amount: baseTotal + chargesTotal + taxesTotal,
                currency: roomType?.currency || 'INR'
            }
        });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}
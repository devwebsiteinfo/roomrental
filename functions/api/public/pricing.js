/**
 * Public Pricing API
 * POST /api/public/pricing - Calculate pricing for a booking
 */

import { dbError, createClient } from '../../lib/supabase.js';

import { validateDate, validatePositiveInt } from '../../lib/validation.js';
import { json } from '../../lib/session.js';

/**
 * POST /api/public/pricing
 * Calculate detailed pricing breakdown for a booking
 */
async function handlePost({ request, env }) {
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
        const adultsCount = validatePositiveInt(adults || 1, 1, 20, 'adults');
        const childrenCount = validatePositiveInt(children || 0, 0, 10, 'children');
        const infantsCount = validatePositiveInt(infants || 0, 0, 5, 'infants');
        const roomsCount = validatePositiveInt(rooms || 1, 1, 10, 'rooms');

        // Validate dates
        const today = new Date().toISOString().split('T')[0];
        if (checkIn < today) throw dbError('Check-in cannot be in the past', 400);
        if (checkOut <= checkIn) throw dbError('Check-out must be after check-in', 400);

        // Calculate nights
        const nights = Math.ceil((new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24));

        // Get room type info
        const { data: roomType, error: rtError } = await supabase
            .from('room_types')
            .select('id, name, base_price, currency, property_id')
            .eq('id', room_type_id)
            .single();

        if (rtError || !roomType) throw dbError('Room type not found', 404);

        // Call pricing function
        const { data: pricingData, error } = await supabase.rpc('calculate_pricing', {
            p_room_type_id: room_type_id,
            p_check_in_date: checkIn,
            p_check_out_date: checkOut,
            p_adults: adultsCount,
            p_children: childrenCount,
            p_infants: infantsCount,
            p_num_rooms: roomsCount,
            p_early_checkin: early_checkin || false,
            p_late_checkout: late_checkout || false,
            p_extra_beds: extra_beds || 0,
            p_breakfast: breakfast || 0,
            p_cots: cots || 0
        });

        if (error) throw dbError(error.message);

        // Calculate additional charges (simplified for now)
        const additionalCharges = [];
        let chargesTotal = 0;

        if (early_checkin) {
            const charge = { name: 'Early Check-in', amount: 500, type: 'early_checkin' };
            additionalCharges.push(charge);
            chargesTotal += 500;
        }
        if (late_checkout) {
            const charge = { name: 'Late Checkout', amount: 500, type: 'late_checkout' };
            additionalCharges.push(charge);
            chargesTotal += 500;
        }
        if (extra_beds > 0) {
            const charge = { name: 'Extra Bed', amount: 1000 * extra_beds, type: 'extra_bed' };
            additionalCharges.push(charge);
            chargesTotal += 1000 * extra_beds;
        }
        if (breakfast > 0) {
            const charge = { name: 'Breakfast', amount: 300 * breakfast, type: 'breakfast' };
            additionalCharges.push(charge);
            chargesTotal += 300 * breakfast;
        }
        if (cots > 0) {
            const charge = { name: 'Baby Cot', amount: 200 * cots, type: 'cot' };
            additionalCharges.push(charge);
            chargesTotal += 200 * cots;
        }

        const baseTotal = parseFloat(roomType.base_price) * roomsCount * nights;
        const totalAmount = baseTotal + chargesTotal;

        return json({
            room_type: roomType,
            search: {
                check_in: checkIn,
                check_out: checkOut,
                nights,
                adults: adultsCount,
                children: childrenCount,
                infants: infantsCount,
                rooms: roomsCount
            },
            nights_breakdown: pricingData || [],
            summary: {
                base_total: baseTotal,
                additional_charges: additionalCharges,
                charges_total: chargesTotal,
                taxes: 0, // TODO: calculate taxes
                total_amount: totalAmount
            }
        });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * Generic onRequest handler - single export to avoid bundler bug with method-specific exports
 */
export async function onRequest({ request, env, params }) {
    if (request.method === 'POST') {
        return handlePost({ request, env, params });
    }
    return json({ error: 'Method not allowed' }, 405);
}
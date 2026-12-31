/**
 * Public Pricing API
 * POST /api/public/pricing - Calculate pricing for a booking
 */

import { json, dbError } from '../../../lib/session.js';
import { createClient } from '../../../lib/supabase.js';
import { validateDate, validatePositiveInt } from '../../../lib/validation.js';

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
        if (!room_type_id) throw new Error('room_type_id is required', 400);
        if (!check_in) throw new Error('check_in is required', 400);
        if (!check_out) throw new Error('check_out is required', 400);

        const checkIn = validateDate(check_in);
        const checkOut = validateDate(check_out);
        const adults = validatePositiveInt(adults || 1, 1, 20, 'adults');
        const children = validatePositiveInt(children || 0, 0, 10, 'children');
        const infants = validatePositiveInt(infants || 0, 0, 5, 'infants');
        const rooms = validatePositiveInt(rooms || 1, 1, 10, 'rooms');

        // Validate dates
        const today = new Date().toISOString().split('T')[0];
        if (checkIn < today) throw new Error('Check-in cannot be in the past', 400);
        if (checkOut <= checkIn) throw new Error('Check-out must be after check-in', 400);

        // Get room type info
        const { data: roomType, error: rtError } = await supabase
            .from('room_types')
            .select('id, name, base_price, currency, property_id')
            .eq('id', room_type_id)
            .single();

        if (rtError || !roomType) throw new Error('Room type not found', 404);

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
            p_extra_beds: extra_beds || 0,
            p_breakfast: breakfast || 0,
            p_cots: cots || 0
        });

        if (error) throw new Error(error.message);

        // Get room type info for base price
        const { data: roomType } = await supabase
            .from('room_types')
            .select('base_price, currency')
            .eq('id', room_type_id)
            .single();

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

        const baseTotal = parseFloat(roomType.base_price) * rooms * nights;
        const totalAmount = baseTotal + chargesTotal;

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
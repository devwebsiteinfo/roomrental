/**
 * Public Bookings API
 * POST /api/public/bookings/holds - Create a room hold
 * POST /api/public/bookings - Create booking from hold
 * GET /api/public/bookings/:reference - Get booking by reference (with email verification)
 */

import { json } from '../../lib/session.js';
import { dbError } from '../../lib/supabase.js';
import { createClient } from '../../lib/supabase.js';
import { validateDate, validatePositiveInt, validateEmail, sanitizeString } from '../../lib/validation.js';
import { validateDate as validateDateVal } from '../../lib/validation.js';

/**
 * POST /api/public/bookings/holds
 * Create a temporary room hold
 */
async function handleCreateHold({ request, env, params }) {
    try {
        const body = await request.json();
        const supabase = createClient(env);

        const {
            property_id,
            room_type_id,
            check_in,
            check_out,
            adults,
            children,
            infants,
            rooms,
            guest_name,
            guest_email,
            guest_phone,
            guest_country,
            special_requests
        } = body;

        // Validate required fields
        if (!property_id) throw new Error('property_id is required');
        if (!room_type_id) throw new Error('room_type_id is required');
        if (!check_in) throw new Error('check_in is required');
        if (!check_out) throw new Error('check_out is required');
        if (!guest_name) throw new Error('guest_name is required');
        if (!guest_email) throw new Error('guest_email is required');
        if (!guest_phone) throw new Error('guest_phone is required');

        const checkIn = validateDateVal(check_in);
        const checkOut = validateDateVal(check_out);
        const adultsCount = parseInt(adults) || 1;
        const childrenCount = parseInt(children) || 0;
        const infantsCount = parseInt(infants) || 0;
        const roomsCount = parseInt(rooms) || 1;

        // Validate dates
        const today = new Date().toISOString().split('T')[0];
        if (check_in < today) throw new Error('Check-in cannot be in the past');
        if (check_out <= check_in) throw new Error('Check-out must be after check-in');

        // Validate email/phone
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest_email)) throw new Error('Invalid email');
        if (guest_phone.length < 10) throw new Error('Invalid phone number');

        // Verify property exists and is active
        const { data: property, error: propError } = await supabase
            .from('properties')
            .select('id, tenant_id, name, slug, status')
            .eq('id', property_id)
            .eq('status', 'active')
            .single();

        if (propError || !property) throw new Error('Property not found');

        // Verify room type exists and belongs to property
        const { data: roomType, error: rtError } = await supabase
            .from('room_types')
            .select('id, property_id, name, base_price, currency, max_adults, max_children, max_infants, max_occupancy')
            .eq('id', room_type_id)
            .eq('property_id', property_id)
            .eq('is_active', true)
            .single();

        if (rtError || !roomType) throw new Error('Room type not found');

        // Capacity check
        const totalGuests = adultsCount + childrenCount + infantsCount;
        if (totalGuests > roomsCount * roomType.max_occupancy) {
            throw new Error('Guest count exceeds room capacity');
        }
        if (adultsCount > roomsCount * roomType.max_adults) throw new Error('Adults exceed room capacity');
        if (childrenCount > roomsCount * roomType.max_children) throw new Error('Children exceed room capacity');
        if (infantsCount > roomsCount * roomType.max_infants) throw new Error('Infants exceed room capacity');

        // Get tenant hold duration
        const { data: tenant } = await supabase
            .from('tenants')
            .select('hold_minutes')
            .eq('id', property.tenant_id)
            .single();

        const holdMinutes = tenant?.hold_minutes || 10;
        const holdExpiresAt = new Date(Date.now() + holdMinutes * 60 * 1000).toISOString();

        // Calculate total amount
        const nights = new Date(check_out) - new Date(check_in);
        const baseTotal = parseFloat(roomType.base_price) * roomsCount * (check_out - check_in);

        // Create hold
        const { data: hold, error: holdError } = await supabase
            .from('room_holds')
            .insert({
                tenant_id: property.tenant_id,
                property_id: property_id,
                room_type_id: room_type_id,
                check_in_date: check_in,
                check_out_date: check_out,
                hold_expires_at: holdExpiresAt,
                guest_session_id: crypto.randomUUID(),
                guest_name: sanitizeString(guest_name, 200),
                guest_email: guest_email.toLowerCase(),
                guest_phone: sanitizeString(guest_phone, 50),
                adults: adultsCount,
                children: childrenCount,
                infants: infantsCount,
                num_rooms: roomsCount
            })
            .select()
            .single();

        if (holdError) throw new Error(holdError.message);

        return json({
            success: true,
            hold: {
                id: hold.id,
                hold_expires_at: hold.hold_expires_at,
                property_name: property.name,
                room_type_name: roomType.name,
                total_amount: baseTotal,
                currency: roomType.currency
            }
        });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * POST /api/public/bookings
 * Create booking from hold (or direct booking)
 */
async function handleCreateBooking({ request, env, params }) {
    try {
        const body = await request.json();
        const supabase = createClient(env);

        const { hold_id, ...bookingData } = body;

        // Validate required fields
        const required = ['guest_name', 'guest_email', 'guest_phone'];
        for (const field of required) {
            if (!bookingData[field]) throw new Error(`${field} is required`);
        }

        let holdId = hold_id;
        let propertyId, roomTypeId, checkIn, checkOut, adults, children, infants, rooms, guestData, property, roomType, tenant;

        if (holdId) {
            // Validate hold exists and is valid
            const { data: hold, error: holdError } = await supabase
                .from('room_holds')
                .select('*')
                .eq('id', holdId)
                .single();

            if (holdError || !hold) throw new Error('Invalid or expired hold');
            if (new Date(hold.hold_expires_at) < new Date()) {
                await supabase.from('room_holds').delete().eq('id', holdId);
                throw new Error('Hold has expired');
            }

            propertyId = hold.property_id;
            roomTypeId = hold.room_type_id;
            checkIn = hold.check_in_date;
            checkOut = hold.check_out_date;
            adults = hold.adults;
            children = hold.children;
            infants = hold.infants;
            rooms = hold.num_rooms;
            guestData = {
                name: hold.guest_name,
                email: hold.guest_email,
                phone: hold.guest_phone
            };

            // Get property and room type
            const { data: prop } = await supabase
                .from('properties')
                .select('id, tenant_id, name, slug, status')
                .eq('id', propertyId)
                .eq('status', 'active')
                .single();
            property = prop;

            const { data: rt } = await supabase
                .from('room_types')
                .select('id, name, base_price, currency, property_id')
                .eq('id', roomTypeId)
                .eq('property_id', propertyId)
                .single();
            roomType = rt;

            const { data: ten } = await supabase
                .from('tenants')
                .select('id, status, plan_status, plan_end_date, hold_minutes')
                .eq('id', property.tenant_id)
                .single();
            tenant = ten;
        } else {
            // Direct booking without hold - validate all fields
            const required = ['property_id', 'room_type_id', 'check_in', 'check_out', 'adults', 'children', 'infants', 'rooms'];
            for (const field of required) {
                if (!bookingData[field]) throw new Error(`${field} is required`);
            }

            propertyId = bookingData.property_id;
            roomTypeId = bookingData.room_type_id;
            checkIn = bookingData.check_in;
            checkOut = bookingData.check_out;
            adults = parseInt(bookingData.adults) || 1;
            children = parseInt(bookingData.children) || 0;
            infants = parseInt(bookingData.infants) || 0;
            rooms = parseInt(bookingData.rooms) || 1;
            guestData = {
                name: bookingData.guest_name,
                email: bookingData.guest_email,
                phone: bookingData.guest_phone
            };

            // Validate property and room type
            const { data: prop } = await supabase
                .from('properties')
                .select('id, tenant_id, name, slug, status')
                .eq('id', propertyId)
                .eq('status', 'active')
                .single();
            property = prop;

            const { data: rt } = await supabase
                .from('room_types')
                .select('id, name, base_price, currency, property_id, max_adults, max_children, max_infants, max_occupancy')
                .eq('id', roomTypeId)
                .eq('property_id', propertyId)
                .eq('is_active', true)
                .single();
            roomType = rt;

            const { data: ten } = await supabase
                .from('tenants')
                .select('id, status, plan_status, plan_end_date, hold_minutes')
                .eq('id', property.tenant_id)
                .single();
            tenant = ten;
        }

        // Validations
        if (!property) throw new Error('Property not found');
        if (!roomType) throw new Error('Room type not found');
        if (!tenant) throw new Error('Tenant not found');
        if (tenant.status !== 'active') throw new Error('Property temporarily unavailable');

        // Validate dates
        if (checkOut <= checkIn) throw new Error('Check-out must be after check-in');
        const today = new Date().toISOString().split('T')[0];
        if (checkIn < today) throw new Error('Check-in cannot be in the past');

        // Capacity check
        const totalGuests = adults + children + infants;
        if (totalGuests > rooms * roomType.max_occupancy) throw new Error('Guest count exceeds room capacity');
        if (adults > rooms * roomType.max_adults) throw new Error('Adults exceed room capacity');
        if (children > rooms * roomType.max_children) throw new Error('Children exceed room capacity');
        if (infants > rooms * roomType.max_infants) throw new Error('Infants exceed room capacity');

        // Check subscription status
        if (tenant.plan_status === 'expired') {
            const graceDays = 7;
            const expiry = tenant.plan_end_date ? new Date(tenant.plan_end_date) : null;
            const graceEnd = expiry ? new Date(expiry.getTime() + graceDays * 24 * 60 * 60 * 1000) : null;
            if (!graceEnd || new Date() > graceEnd) {
                throw new Error('Subscription expired');
            }
        }

        // Call create_booking RPC
        const nights = checkOut - checkIn;
        const baseTotal = parseFloat(roomType.base_price) * rooms * nights;

        const { data: bookingResult, error: bookingError } = await supabase
            .rpc('create_booking', {
                p_tenant_id: property.tenant_id,
                p_property_id: propertyId,
                p_room_type_id: roomTypeId,
                p_check_in_date: checkIn,
                p_check_out_date: checkOut,
                p_adults: adults,
                p_children: children,
                p_infants: infants,
                p_num_rooms: rooms,
                p_guest_name: guestData.name,
                p_guest_email: guestData.email,
                p_guest_phone: guestData.phone,
                p_guest_country: '',
                p_guest_address: {},
                p_special_requests: '',
                p_booking_source: 'direct',
                p_additional_charges: {},
                p_taxes: {},
                p_base_price: parseFloat(roomType.base_price),
                p_total_amount: baseTotal,
                p_currency: roomType.currency,
                p_hold_id: holdId || null
            });

        if (bookingError) throw new Error(bookingError.message);

        return json({
            success: true,
            booking: bookingResult[0]
        });
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

/**
 * GET /api/public/bookings/:reference
 * Get booking by reference with email verification
 */
async function handleGetBooking({ request, env, params }) {
    try {
        const supabase = createClient(env);
        const reference = params.reference;
        const email = new URL(request.url).searchParams.get('email');

        if (!reference) throw new Error('Booking reference required');
        if (!email) throw new Error('Email required for verification');

        const { data: booking, error } = await supabase
            .from('bookings')
            .select(`
                id, booking_reference, booking_status, payment_status,
                guest_name, guest_email, guest_phone, guest_country,
                check_in_date, check_out_date, nights,
                adults, children, infants, num_rooms,
                base_price, total_amount, currency,
                special_requests,
                property:properties!inner(id, name, slug),
                room_type:room_types!inner(id, name)
            `)
            .eq('booking_reference', reference)
            .eq('guest_email', email.toLowerCase())
            .single();

        if (error || !booking) throw new Error('Booking not found or email mismatch');

        return json({
            success: true,
            booking: {
                reference: booking.booking_reference,
                status: booking.booking_status,
                payment_status: booking.payment_status,
                guest: {
                    name: booking.guest_name,
                    email: booking.guest_email,
                    phone: booking.guest_phone,
                    country: booking.guest_country
                },
                stay: {
                    check_in: booking.check_in_date,
                    check_out: booking.check_out_date,
                    nights: booking.nights
                },
                guests: {
                    adults: booking.adults,
                    children: booking.children,
                    infants: booking.infants,
                    rooms: booking.num_rooms
                },
                pricing: {
                    base_price: booking.base_price,
                    total: booking.total_amount,
                    currency: booking.currency
                },
                property: {
                    name: booking.property?.name,
                    slug: booking.property?.slug
                },
                room_type: booking.room_type?.name,
                special_requests: booking.special_requests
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
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/public/bookings', '');

    if (request.method === 'GET' && params.reference) {
        return handleGetBooking({ request, env, params });
    }
    if (request.method === 'POST') {
        const path = url.pathname.replace('/api/public/bookings', '');
        if (path === '/holds') {
            return handleCreateHold({ request, env, params });
        }
        if (path === '/' || path === '') {
            return handleCreateBooking({ request, env, params });
        }
        return json({ error: 'Not found' }, 404);
    }
    return json({ error: 'Method not allowed' }, 405);
}
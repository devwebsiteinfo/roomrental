-- Fix for check_availability RPC function
-- Run this in Supabase Dashboard SQL Editor to fix the "column reference room_type_id is ambiguous" error

CREATE OR REPLACE FUNCTION public.check_availability(
    p_property_id uuid,
    p_check_in_date date,
    p_check_out_date date,
    p_adults int DEFAULT 1,
    p_children int DEFAULT 0,
    p_infants int DEFAULT 0,
    p_num_rooms int DEFAULT 1
)
RETURNS TABLE (
    room_type_id uuid,
    room_type_name text,
    base_price numeric,
    currency text,
    available_count int,
    total_rooms int,
    max_adults int,
    max_children int,
    max_infants int,
    max_occupancy int,
    bed_configuration text,
    capacity_fit boolean,
    capacity_reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id uuid;
    v_nights int;
BEGIN
    -- Get tenant_id from property
    SELECT tenant_id INTO v_tenant_id FROM properties WHERE id = p_property_id;
    IF v_tenant_id IS NULL THEN
        RAISE EXCEPTION 'Property not found';
    END IF;

    -- Validate dates
    IF p_check_out_date <= p_check_in_date THEN
        RAISE EXCEPTION 'Check-out must be after check-in';
    END IF;

    v_nights := p_check_out_date - p_check_in_date;

    RETURN QUERY
    SELECT
        rt.id AS room_type_id,
        rt.name AS room_type_name,
        rt.base_price,
        rt.currency,
        -- Calculate available count: total rooms of this type minus booked/held rooms
        GREATEST(0,
            (SELECT COUNT(*) FROM rooms r
             WHERE r.property_id = p_property_id
               AND r.room_type_id = rt.id
               AND r.status = 'available')
            -
            (SELECT COUNT(*) FROM booking_rooms br
             JOIN bookings b ON br.booking_id = b.id
             WHERE b.tenant_id = v_tenant_id
               AND br.check_in_date < p_check_out_date
               AND br.check_out_date > p_check_in_date
               AND b.booking_status IN ('confirmed', 'checked_in', 'pending', 'hold')
               AND br.room_id IN (SELECT id FROM rooms r WHERE r.room_type_id = rt.id AND r.property_id = p_property_id))
            -
            (SELECT COUNT(*) FROM room_holds rh
             WHERE rh.tenant_id = v_tenant_id
               AND rh.room_type_id = rt.id
               AND rh.check_in_date < p_check_out_date
               AND rh.check_out_date > p_check_in_date
               AND rh.hold_expires_at > now())
        ) AS available_count,
        (SELECT COUNT(*) FROM rooms r WHERE r.property_id = p_property_id AND r.room_type_id = rt.id AND r.status = 'available') AS total_rooms,
        rt.max_adults,
        rt.max_children,
        rt.max_infants,
        rt.max_occupancy,
        rt.bed_configuration,
        -- Capacity check
        CASE
            WHEN p_adults + p_children + p_infants > p_num_rooms * rt.max_occupancy THEN false
            WHEN p_adults > p_num_rooms * rt.max_adults THEN false
            WHEN p_children > p_num_rooms * rt.max_children THEN false
            WHEN p_infants > p_num_rooms * rt.max_infants THEN false
            ELSE true
        END AS capacity_fit,
        CASE
            WHEN p_adults + p_children + p_infants > p_num_rooms * rt.max_occupancy THEN 'Total guests exceed maximum occupancy'
            WHEN p_adults > p_num_rooms * rt.max_adults THEN 'Adults exceed maximum per room'
            WHEN p_children > p_num_rooms * rt.max_children THEN 'Children exceed maximum per room'
            WHEN p_infants > p_num_rooms * rt.max_infants THEN 'Infants exceed maximum per room'
            ELSE 'OK'
        END AS capacity_reason
    FROM room_types rt
    WHERE rt.property_id = p_property_id
      AND rt.is_active = true
    ORDER BY rt.base_price;
END;
$$;
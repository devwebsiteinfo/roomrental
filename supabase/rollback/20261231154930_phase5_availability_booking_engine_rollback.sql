-- RoomRental Phase 5 Rollback: Availability, Pricing & Booking Engine
-- Created: 2026-12-31
-- Description: Rollback for Phase 5 availability, pricing & booking engine migration

-- Drop functions
DROP FUNCTION IF EXISTS public.check_availability(uuid, date, date, int, int, int, int);
DROP FUNCTION IF EXISTS public.calculate_pricing(uuid, date, date, int, int, int, int, boolean, boolean, int, int, int);
DROP FUNCTION IF EXISTS public.create_booking(uuid, uuid, uuid, date, date, int, int, int, int, text, text, text, text, jsonb, text, text, jsonb, jsonb, numeric, numeric, text, uuid);
DROP FUNCTION IF EXISTS public.confirm_booking(uuid, uuid);
DROP FUNCTION IF EXISTS public.cancel_booking(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.check_in_booking(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.check_out_booking(uuid, uuid);
DROP FUNCTION IF EXISTS public.checkNumericLimit(uuid, text, int);
DROP FUNCTION IF EXISTS public.checkTenantCanWrite(uuid);
DROP FUNCTION IF EXISTS public.getEffectiveMaxProperties(uuid);
DROP FUNCTION IF EXISTS public.getEffectiveMaxRooms(uuid);

-- Drop tables
DROP TABLE IF EXISTS announcements CASCADE;
DROP TABLE IF EXISTS platform_settings CASCADE;

-- Drop columns
ALTER TABLE tenants DROP COLUMN IF EXISTS grace_until;
ALTER TABLE tenants DROP COLUMN IF EXISTS hold_minutes;
ALTER TABLE tenants DROP COLUMN IF EXISTS subscription_plan_name;
ALTER TABLE subscription_plans DROP COLUMN IF EXISTS grace_days;

-- Drop indexes
DROP INDEX IF EXISTS idx_bookings_tenant_status_dates;
DROP INDEX IF EXISTS idx_bookings_reference;
DROP INDEX IF EXISTS idx_booking_rooms_room_dates;
DROP INDEX IF EXISTS idx_room_holds_tenant_type_dates;
DROP INDEX IF EXISTS idx_pricing_rules_property_type_dates;
DROP INDEX IF EXISTS idx_additional_charges_property;
DROP INDEX IF EXISTS idx_audit_logs_tenant_action;
DROP INDEX IF EXISTS idx_room_holds_expires_at;
DROP INDEX IF EXISTS idx_room_holds_tenant_dates;
DROP INDEX IF EXISTS idx_room_holds_room_type_dates;
DROP INDEX IF EXISTS idx_pricing_rules_property_type_dates;
DROP INDEX IF EXISTS idx_pricing_rules_dates;
DROP INDEX IF EXISTS idx_additional_charges_property;
DROP INDEX IF EXISTS idx_announcements_status;
DROP INDEX IF EXISTS idx_announcements_expires;
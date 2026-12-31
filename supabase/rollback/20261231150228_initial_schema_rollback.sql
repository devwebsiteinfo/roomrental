-- RoomRental Initial Schema Rollback
-- Created: 2026-12-31
-- Description: Rollback for initial schema migration

-- Drop RLS policies first (must drop before tables)
DROP POLICY IF EXISTS tenants_read ON tenants;
DROP POLICY IF EXISTS tenants_write ON tenants;
DROP POLICY IF EXISTS subscription_plans_read ON subscription_plans;
DROP POLICY IF EXISTS subscription_plans_write ON subscription_plans;
DROP POLICY IF EXISTS profiles_read ON profiles;
DROP POLICY IF EXISTS profiles_insert ON profiles;
DROP POLICY IF EXISTS profiles_update ON profiles;
DROP POLICY IF EXISTS super_admins_read ON super_admins;
DROP POLICY IF EXISTS tenant_members_read ON tenant_members;
DROP POLICY IF EXISTS tenant_members_insert ON tenant_members;
DROP POLICY IF EXISTS tenant_members_update ON tenant_members;
DROP POLICY IF EXISTS tenant_members_delete ON tenant_members;
DROP POLICY IF EXISTS features_read ON features;
DROP POLICY IF EXISTS features_write ON features;
DROP POLICY IF EXISTS plan_features_read ON plan_features;
DROP POLICY IF EXISTS plan_features_write ON plan_features;
DROP POLICY IF EXISTS tenant_feature_overrides_read ON tenant_feature_overrides;
DROP POLICY IF EXISTS tenant_feature_overrides_write ON tenant_feature_overrides;
DROP POLICY IF EXISTS properties_read ON properties;
DROP POLICY IF EXISTS properties_write ON properties;
DROP POLICY IF EXISTS room_types_read ON room_types;
DROP POLICY IF EXISTS room_types_write ON room_types;
DROP POLICY IF EXISTS rooms_read ON rooms;
DROP POLICY IF EXISTS rooms_write ON rooms;
DROP POLICY IF EXISTS amenities_read ON amenities;
DROP POLICY IF EXISTS amenities_write ON amenities;
DROP POLICY IF EXISTS amenity_categories_read ON amenity_categories;
DROP POLICY IF EXISTS amenity_categories_write ON amenity_categories;
DROP POLICY IF EXISTS property_amenities_read ON property_amenities;
DROP POLICY IF EXISTS property_amenities_write ON property_amenities;
DROP POLICY IF EXISTS room_type_amenities_read ON room_type_amenities;
DROP POLICY IF EXISTS room_type_amenities_write ON room_type_amenities;
DROP POLICY IF EXISTS bookings_read ON bookings;
DROP POLICY IF EXISTS bookings_write ON bookings;
DROP POLICY IF EXISTS booking_rooms_read ON booking_rooms;
DROP POLICY IF EXISTS booking_rooms_write ON booking_rooms;
DROP POLICY IF EXISTS room_holds_read ON room_holds;
DROP POLICY IF EXISTS room_holds_insert ON room_holds;
DROP POLICY IF EXISTS room_holds_update ON room_holds;
DROP POLICY IF EXISTS room_holds_delete ON room_holds;
DROP POLICY IF EXISTS pricing_rules_read ON pricing_rules;
DROP POLICY IF EXISTS pricing_rules_write ON pricing_rules;
DROP POLICY IF EXISTS additional_charges_read ON additional_charges;
DROP POLICY IF EXISTS additional_charges_write ON additional_charges;
DROP POLICY IF EXISTS content_blocks_read ON content_blocks;
DROP POLICY IF EXISTS content_blocks_write ON content_blocks;
DROP POLICY IF EXISTS branding_read ON branding;
DROP POLICY IF EXISTS branding_write ON branding;
DROP POLICY IF EXISTS audit_logs_read ON audit_logs;
DROP POLICY IF EXISTS audit_logs_insert ON audit_logs;
DROP POLICY IF EXISTS usage_daily_read ON usage_daily;

-- Drop RLS helper functions
DROP FUNCTION IF EXISTS public.is_super_admin(uuid);
DROP FUNCTION IF EXISTS public.is_member(uuid, uuid);
DROP FUNCTION IF EXISTS public.is_owner(uuid, uuid);
DROP FUNCTION IF EXISTS public.has_tenant_role(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.is_tenant_active(uuid);

-- Drop tables in reverse order (respecting foreign keys)
DROP TABLE IF EXISTS usage_daily CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS branding CASCADE;
DROP TABLE IF EXISTS content_blocks CASCADE;
DROP TABLE IF EXISTS additional_charges CASCADE;
DROP TABLE IF EXISTS pricing_rules CASCADE;
DROP TABLE IF EXISTS room_holds CASCADE;
DROP TABLE IF EXISTS booking_rooms CASCADE;
DROP TABLE IF EXISTS bookings CASCADE;
DROP TABLE IF EXISTS tenant_feature_overrides CASCADE;
DROP TABLE IF EXISTS plan_features CASCADE;
DROP TABLE IF EXISTS features CASCADE;
DROP TABLE IF EXISTS tenant_members CASCADE;
DROP TABLE IF EXISTS super_admins CASCADE;
DROP TABLE IF EXISTS profiles CASCADE;
DROP TABLE IF EXISTS room_type_amenities CASCADE;
DROP TABLE IF EXISTS property_amenities CASCADE;
DROP TABLE IF EXISTS amenities CASCADE;
DROP TABLE IF EXISTS amenity_categories CASCADE;
DROP TABLE IF EXISTS rooms CASCADE;
DROP TABLE IF EXISTS room_types CASCADE;
DROP TABLE IF EXISTS properties CASCADE;
DROP TABLE IF EXISTS subscription_plans CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;

-- Drop extensions (if no other tables use them)
-- Note: Don't drop uuid-ossp and pgcrypto as they may be used by other schemas
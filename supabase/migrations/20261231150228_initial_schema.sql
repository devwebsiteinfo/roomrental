-- RoomRental Initial Schema Migration
-- Created: 2026-12-31
-- Description: Core database schema for multi-tenant hotel booking SaaS

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
-- Note: Using gen_random_uuid() from pgcrypto instead of uuid_generate_v4()

-- ============================================================================
-- 1. TENANTS (SaaS Customers)
-- ============================================================================
CREATE TABLE tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name text NOT NULL,
    slug text UNIQUE NOT NULL,
    status text NOT NULL DEFAULT 'active',
    created_by uuid REFERENCES auth.users(id),
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),

    plan_id uuid,
    plan_start_date date,
    plan_end_date date,
    plan_status text DEFAULT 'active',
    payment_status text DEFAULT 'unpaid',
    payment_received_date date,
    payment_method text,
    payment_reference text,
    payment_notes text,

    max_properties int DEFAULT 1,
    max_rooms int DEFAULT 20,
    max_bookings_monthly int DEFAULT 100,

    feat_advanced_pricing boolean DEFAULT false,
    feat_multiple_properties boolean DEFAULT false,
    feat_custom_domain boolean DEFAULT false,
    feat_reporting boolean DEFAULT false,
    feat_api_access boolean DEFAULT false
);

CREATE INDEX idx_tenants_slug ON tenants(slug);
CREATE INDEX idx_tenants_status ON tenants(status);
CREATE INDEX idx_tenants_created_by ON tenants(created_by);

-- ============================================================================
-- 2. SUBSCRIPTION PLANS (Database-driven)
-- ============================================================================
CREATE TABLE subscription_plans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    description text,
    price numeric(10,2) NOT NULL,
    currency text DEFAULT 'INR',
    billing_period text NOT NULL,
    validity_start_date date,
    validity_end_date date,

    max_properties int DEFAULT 1,
    max_rooms int DEFAULT 20,
    max_bookings_monthly int DEFAULT 100,

    feat_advanced_pricing boolean DEFAULT false,
    feat_multiple_properties boolean DEFAULT false,
    feat_custom_domain boolean DEFAULT false,
    feat_reporting boolean DEFAULT false,
    feat_api_access boolean DEFAULT false,

    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

ALTER TABLE tenants ADD CONSTRAINT fk_tenants_plan
    FOREIGN KEY (plan_id) REFERENCES subscription_plans(id) ON DELETE SET NULL;

INSERT INTO subscription_plans (id, name, description, price, currency, billing_period, max_properties, max_rooms, max_bookings_monthly, feat_advanced_pricing, feat_multiple_properties, feat_custom_domain, feat_reporting, feat_api_access) VALUES
('00000000-0000-0000-0000-000000000001', 'Basic', 'Core booking engine, basic hotel website, standard amenities', 2999.00, 'INR', 'monthly', 1, 20, 100, false, false, false, false, false),
('00000000-0000-0000-0000-000000000002', 'Premium', 'Advanced pricing, multiple properties, custom branding, advanced reports', 7999.00, 'INR', 'monthly', 5, 100, 1000, true, true, false, true, false);

-- ============================================================================
-- 3. PROPERTIES (Hotels/Residencies under a tenant)
-- ============================================================================
CREATE TABLE properties (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL,
    slug text NOT NULL,
    description text,
    property_type text,
    main_image_url text,
    gallery_images text[],
    address_line1 text,
    address_line2 text,
    city text,
    state text,
    country text DEFAULT 'India',
    pincode text,
    latitude numeric(10,8),
    longitude numeric(11,8),
    google_maps_url text,
    contact_phone text,
    contact_email text,
    website text,
    check_in_time time DEFAULT '14:00',
    check_out_time time DEFAULT '11:00',
    floors int,
    total_rooms int,
    year_established int,
    last_renovation_date date,
    license_id text,
    policies jsonb,
    status text DEFAULT 'active',
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),

    UNIQUE (tenant_id, slug)
);

CREATE INDEX idx_properties_tenant ON properties(tenant_id);
CREATE INDEX idx_properties_status ON properties(status);

-- ============================================================================
-- 4. ROOM TYPES (Templates)
-- ============================================================================
CREATE TABLE room_types (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    name text NOT NULL,
    description text,
    base_price numeric(10,2) NOT NULL,
    currency text DEFAULT 'INR',
    max_adults int DEFAULT 2,
    max_children int DEFAULT 2,
    max_infants int DEFAULT 1,
    max_occupancy int DEFAULT 4,
    bed_configuration text,
    room_size_sqft int,
    num_beds int,
    extra_bed_available boolean DEFAULT false,
    extra_bed_charge numeric(10,2) DEFAULT 0,
    child_policy text,
    infant_policy text,
    images text[],
    amenities jsonb,
    is_active boolean DEFAULT true,
    sort_order int DEFAULT 0,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_room_types_property ON room_types(property_id);
CREATE INDEX idx_room_types_active ON room_types(is_active);

-- ============================================================================
-- 5. ACTUAL ROOMS (Inventory)
-- ============================================================================
CREATE TABLE rooms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    room_type_id uuid NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,
    room_number text NOT NULL,
    floor int,
    status text DEFAULT 'available',
    notes text,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),

    UNIQUE (property_id, room_number)
);

CREATE INDEX idx_rooms_property ON rooms(property_id);
CREATE INDEX idx_rooms_room_type ON rooms(room_type_id);
CREATE INDEX idx_rooms_status ON rooms(status);

-- ============================================================================
-- 6. AMENITIES (Dynamic, Categorized)
-- ============================================================================
CREATE TABLE amenity_categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    icon text,
    sort_order int DEFAULT 0,
    is_active boolean DEFAULT true
);

CREATE TABLE amenities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id uuid REFERENCES amenity_categories(id),
    name text NOT NULL,
    description text,
    icon text,
    is_active boolean DEFAULT true,
    is_featured boolean DEFAULT false
);

CREATE TABLE property_amenities (
    property_id uuid REFERENCES properties(id) ON DELETE CASCADE,
    amenity_id uuid REFERENCES amenities(id) ON DELETE CASCADE,
    is_featured boolean DEFAULT false,
    notes text,
    PRIMARY KEY (property_id, amenity_id)
);

CREATE TABLE room_type_amenities (
    room_type_id uuid REFERENCES room_types(id) ON DELETE CASCADE,
    amenity_id uuid REFERENCES amenities(id) ON DELETE CASCADE,
    PRIMARY KEY (room_type_id, amenity_id)
);

-- ============================================================================
-- 7. USERS & ROLES (extends Supabase Auth)
-- ============================================================================
CREATE TABLE profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name text,
    phone text,
    avatar_url text,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

CREATE TABLE super_admins (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at timestamptz DEFAULT now()
);

CREATE TABLE tenant_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role text NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now(),

    UNIQUE (tenant_id, user_id)
);

CREATE INDEX idx_tenant_members_tenant ON tenant_members(tenant_id);
CREATE INDEX idx_tenant_members_user ON tenant_members(user_id);
CREATE INDEX idx_tenant_members_active ON tenant_members(is_active);

-- ============================================================================
-- 8. FEATURE ENTITLEMENTS (Superadmin controlled)
-- ============================================================================
CREATE TABLE features (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key text UNIQUE NOT NULL,
    name text NOT NULL,
    description text,
    category text,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now()
);

CREATE TABLE plan_features (
    plan_id uuid REFERENCES subscription_plans(id) ON DELETE CASCADE,
    feature_id uuid REFERENCES features(id) ON DELETE CASCADE,
    is_enabled boolean DEFAULT true,
    limit_value int,
    PRIMARY KEY (plan_id, feature_id)
);

CREATE TABLE tenant_feature_overrides (
    tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
    feature_id uuid REFERENCES features(id) ON DELETE CASCADE,
    is_enabled boolean,
    limit_value int,
    expires_at timestamptz,
    overridden_by uuid REFERENCES auth.users(id),
    overridden_at timestamptz DEFAULT now(),
    PRIMARY KEY (tenant_id, feature_id)
);

INSERT INTO features (key, name, description, category) VALUES
('advanced_pricing', 'Advanced Pricing', 'Seasonal, weekend, special date pricing rules', 'pricing'),
('multiple_properties', 'Multiple Properties', 'Manage more than one property', 'property'),
('custom_domain', 'Custom Domain', 'Use custom domain for hotel website', 'property'),
('reporting', 'Advanced Reports', 'Occupancy, revenue, booking analytics', 'reporting'),
('api_access', 'API Access', 'REST API for integrations', 'integration');

INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT '00000000-0000-0000-0000-000000000001'::uuid, id, false, null FROM features WHERE key IN ('advanced_pricing', 'multiple_properties', 'custom_domain', 'reporting', 'api_access');

INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT '00000000-0000-0000-0000-000000000002'::uuid, id, true, null FROM features WHERE key IN ('advanced_pricing', 'multiple_properties', 'custom_domain', 'reporting', 'api_access');

-- ============================================================================
-- 9. BOOKINGS
-- ============================================================================
CREATE TABLE bookings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    room_type_id uuid NOT NULL REFERENCES room_types(id),
    room_id uuid REFERENCES rooms(id),
    booking_reference text NOT NULL,

    guest_name text NOT NULL,
    guest_email text NOT NULL,
    guest_phone text,
    guest_country text,
    guest_address jsonb,
    guest_id_document text,

    check_in_date date NOT NULL,
    check_out_date date NOT NULL,
    nights int GENERATED ALWAYS AS (check_out_date - check_in_date) STORED,
    adults int NOT NULL DEFAULT 1,
    children int DEFAULT 0,
    infants int DEFAULT 0,
    num_rooms int NOT NULL DEFAULT 1,

    base_price numeric(10,2) NOT NULL,
    additional_charges jsonb,
    taxes jsonb,
    total_amount numeric(10,2) NOT NULL,
    currency text DEFAULT 'INR',

    booking_status text NOT NULL DEFAULT 'inquiry',
    payment_status text NOT NULL DEFAULT 'unpaid',
    booking_source text DEFAULT 'direct',
    special_requests text,
    internal_notes text,

    created_by uuid REFERENCES auth.users(id),
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    confirmed_at timestamptz,
    checked_in_at timestamptz,
    checked_out_at timestamptz,
    cancelled_at timestamptz,
    cancellation_reason text
);

CREATE INDEX idx_bookings_tenant ON bookings(tenant_id);
CREATE INDEX idx_bookings_property ON bookings(property_id);
CREATE INDEX idx_bookings_dates ON bookings(check_in_date, check_out_date);
CREATE INDEX idx_bookings_status ON bookings(booking_status);
CREATE INDEX idx_bookings_reference ON bookings(booking_reference);

-- ============================================================================
-- 10. BOOKING ROOM ALLOCATION (for multi-room bookings)
-- ============================================================================
CREATE TABLE booking_rooms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    check_in_date date NOT NULL,
    check_out_date date NOT NULL,

    UNIQUE (room_id, check_in_date, check_out_date)
);

CREATE INDEX idx_booking_rooms_booking ON booking_rooms(booking_id);
CREATE INDEX idx_booking_rooms_room ON booking_rooms(room_id);
CREATE INDEX idx_booking_rooms_dates ON booking_rooms(check_in_date, check_out_date);

-- ============================================================================
-- 11. ROOM HOLDS (Temporary reservations during booking flow)
-- ============================================================================
CREATE TABLE room_holds (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    room_type_id uuid NOT NULL REFERENCES room_types(id),
    room_id uuid REFERENCES rooms(id),
    check_in_date date NOT NULL,
    check_out_date date NOT NULL,
    hold_expires_at timestamptz NOT NULL,
    guest_session_id text,
    guest_name text,
    guest_email text,
    guest_phone text,
    adults int DEFAULT 1,
    children int DEFAULT 0,
    infants int DEFAULT 0,
    num_rooms int DEFAULT 1,
    created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_room_holds_tenant ON room_holds(tenant_id);
CREATE INDEX idx_room_holds_expires ON room_holds(hold_expires_at);
CREATE INDEX idx_room_holds_dates ON room_holds(check_in_date, check_out_date);

-- ============================================================================
-- 12. PRICING RULES (Flexible)
-- ============================================================================
CREATE TABLE pricing_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    room_type_id uuid REFERENCES room_types(id) ON DELETE CASCADE,
    name text NOT NULL,
    rule_type text NOT NULL,
    priority int DEFAULT 0,
    start_date date,
    end_date date,
    days_of_week int[],
    price_adjustment_type text,
    price_adjustment_value numeric(10,2),
    min_stay_nights int DEFAULT 1,
    max_stay_nights int,
    advance_booking_days int,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_pricing_rules_property ON pricing_rules(property_id);
CREATE INDEX idx_pricing_rules_dates ON pricing_rules(start_date, end_date);

-- ============================================================================
-- 13. ADDITIONAL CHARGES (Configurable per property)
-- ============================================================================
CREATE TABLE additional_charges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    name text NOT NULL,
    description text,
    charge_type text NOT NULL,
    amount numeric(10,2) NOT NULL,
    calculation_method text,
    applies_to text,
    is_mandatory boolean DEFAULT false,
    is_active boolean DEFAULT true,
    tax_rate numeric(5,2) DEFAULT 0,
    tax_included boolean DEFAULT false,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_additional_charges_property ON additional_charges(property_id);

-- ============================================================================
-- 14. CONTENT MANAGEMENT (Hotel website content)
-- ============================================================================
CREATE TABLE content_blocks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    property_id uuid REFERENCES properties(id) ON DELETE CASCADE,
    key text NOT NULL,
    title text,
    content text,
    content_type text DEFAULT 'html',
    locale text DEFAULT 'en',
    is_published boolean DEFAULT true,
    sort_order int DEFAULT 0,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),

    UNIQUE (tenant_id, property_id, key, locale)
);

CREATE INDEX idx_content_blocks_tenant ON content_blocks(tenant_id);
CREATE INDEX idx_content_blocks_property ON content_blocks(property_id);
CREATE INDEX idx_content_blocks_published ON content_blocks(is_published);

-- ============================================================================
-- 15. BRANDING (Per tenant/property)
-- ============================================================================
CREATE TABLE branding (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    property_id uuid REFERENCES properties(id) ON DELETE CASCADE,
    logo_url text,
    favicon_url text,
    primary_color text DEFAULT '#2563eb',
    secondary_color text DEFAULT '#1e40af',
    accent_color text DEFAULT '#f59e0b',
    font_family text DEFAULT 'Inter',
    hero_image_url text,
    footer_text text,
    contact_info jsonb,
    social_links jsonb,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),

    UNIQUE (tenant_id, property_id)
);

-- ============================================================================
-- 16. AUDIT LOGS
-- ============================================================================
CREATE TABLE audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
    user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    action text NOT NULL,
    entity_type text,
    entity_id uuid,
    old_data jsonb,
    new_data jsonb,
    ip_address inet,
    user_agent text,
    created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_audit_logs_tenant ON audit_logs(tenant_id);
CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at);

-- ============================================================================
-- 17. USAGE TRACKING (for quotas)
-- ============================================================================
CREATE TABLE usage_daily (
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    day date NOT NULL,
    bookings int DEFAULT 0,
    emails int DEFAULT 0,
    edits int DEFAULT 0,
    PRIMARY KEY (tenant_id, day)
);

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE amenity_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE amenities ENABLE ROW LEVEL SECURITY;
ALTER TABLE property_amenities ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_type_amenities ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE features ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_feature_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE additional_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE branding ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_daily ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS HELPER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_super_admin(user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM super_admins WHERE user_id = is_super_admin.user_id);
$$;

CREATE OR REPLACE FUNCTION public.is_member(tenant_id uuid, user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM tenant_members
        WHERE tenant_members.tenant_id = is_member.tenant_id
        AND tenant_members.user_id = is_member.user_id
        AND tenant_members.is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.is_owner(tenant_id uuid, user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM tenant_members
        WHERE tenant_members.tenant_id = is_owner.tenant_id
        AND tenant_members.user_id = is_owner.user_id
        AND tenant_members.role = 'owner'
        AND tenant_members.is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.has_tenant_role(tenant_id uuid, user_id uuid, required_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM tenant_members
        WHERE tenant_members.tenant_id = has_tenant_role.tenant_id
        AND tenant_members.user_id = has_tenant_role.user_id
        AND tenant_members.role = has_tenant_role.required_role
        AND tenant_members.is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_active(tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM tenants
        WHERE id = is_tenant_active.tenant_id
        AND status = 'active'
    );
$$;

-- ============================================================================
-- RLS POLICIES - Correct syntax: USING for SELECT/UPDATE/DELETE, WITH CHECK for INSERT
-- ============================================================================

-- tenants
CREATE POLICY tenants_read ON tenants FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR public.is_member(id, auth.uid()));

CREATE POLICY tenants_write ON tenants FOR ALL
    USING (public.is_super_admin(auth.uid()));

-- subscription_plans
CREATE POLICY subscription_plans_read ON subscription_plans FOR SELECT
    USING (is_active = true);

CREATE POLICY subscription_plans_write ON subscription_plans FOR ALL
    USING (public.is_super_admin(auth.uid()));

-- profiles
CREATE POLICY profiles_read ON profiles FOR SELECT
    USING (id = auth.uid());

CREATE POLICY profiles_insert ON profiles FOR INSERT
    WITH CHECK (id = auth.uid());

CREATE POLICY profiles_update ON profiles FOR UPDATE
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

-- super_admins
CREATE POLICY super_admins_read ON super_admins FOR SELECT
    USING (public.is_super_admin(auth.uid()));

-- tenant_members
CREATE POLICY tenant_members_read ON tenant_members FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR public.is_member(tenant_id, auth.uid()));

CREATE POLICY tenant_members_insert ON tenant_members FOR INSERT
    WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_owner(tenant_id, auth.uid()) AND role != 'owner'));

CREATE POLICY tenant_members_update ON tenant_members FOR UPDATE
    USING (public.is_super_admin(auth.uid()) OR (public.is_owner(tenant_id, auth.uid()) AND role != 'owner'))
    WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_owner(tenant_id, auth.uid()) AND role != 'owner'));

CREATE POLICY tenant_members_delete ON tenant_members FOR DELETE
    USING (public.is_super_admin(auth.uid()) OR (public.is_owner(tenant_id, auth.uid()) AND role != 'owner'));

-- features
CREATE POLICY features_read ON features FOR SELECT
    USING (is_active = true);

CREATE POLICY features_write ON features FOR ALL
    USING (public.is_super_admin(auth.uid()));

-- plan_features
CREATE POLICY plan_features_read ON plan_features FOR SELECT USING (true);
CREATE POLICY plan_features_write ON plan_features FOR ALL USING (public.is_super_admin(auth.uid()));

-- tenant_feature_overrides
CREATE POLICY tenant_feature_overrides_read ON tenant_feature_overrides FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR public.is_owner(tenant_id, auth.uid()));

CREATE POLICY tenant_feature_overrides_write ON tenant_feature_overrides FOR ALL
    USING (public.is_super_admin(auth.uid()));

-- properties
CREATE POLICY properties_read ON properties FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (public.is_member(tenant_id, auth.uid()) AND public.is_tenant_active(tenant_id)));

CREATE POLICY properties_write ON properties FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner(tenant_id, auth.uid()));

-- room_types
CREATE POLICY room_types_read ON room_types FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (public.is_member((SELECT tenant_id FROM properties WHERE id = room_types.property_id), auth.uid()) AND public.is_tenant_active((SELECT tenant_id FROM properties WHERE id = room_types.property_id))));

CREATE POLICY room_types_write ON room_types FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner((SELECT tenant_id FROM properties WHERE id = room_types.property_id), auth.uid()));

-- rooms
CREATE POLICY rooms_read ON rooms FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (public.is_member((SELECT tenant_id FROM properties WHERE id = rooms.property_id), auth.uid()) AND public.is_tenant_active((SELECT tenant_id FROM properties WHERE id = rooms.property_id))));

CREATE POLICY rooms_write ON rooms FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner((SELECT tenant_id FROM properties WHERE id = rooms.property_id), auth.uid()));

-- amenities
CREATE POLICY amenities_read ON amenities FOR SELECT USING (is_active = true);
CREATE POLICY amenities_write ON amenities FOR ALL USING (public.is_super_admin(auth.uid()));

CREATE POLICY amenity_categories_read ON amenity_categories FOR SELECT USING (is_active = true);
CREATE POLICY amenity_categories_write ON amenity_categories FOR ALL USING (public.is_super_admin(auth.uid()));

CREATE POLICY property_amenities_read ON property_amenities FOR SELECT USING (true);
CREATE POLICY property_amenities_write ON property_amenities FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner((SELECT tenant_id FROM properties WHERE id = property_amenities.property_id), auth.uid()));

CREATE POLICY room_type_amenities_read ON room_type_amenities FOR SELECT USING (true);
CREATE POLICY room_type_amenities_write ON room_type_amenities FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner((SELECT tenant_id FROM properties WHERE id = (SELECT property_id FROM room_types WHERE id = room_type_amenities.room_type_id)), auth.uid()));

-- bookings
CREATE POLICY bookings_read ON bookings FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (public.is_member(tenant_id, auth.uid()) AND public.is_tenant_active(tenant_id)));

CREATE POLICY bookings_write ON bookings FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner(tenant_id, auth.uid()));

CREATE POLICY booking_rooms_read ON booking_rooms FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (public.is_member((SELECT tenant_id FROM bookings WHERE id = booking_rooms.booking_id), auth.uid()) AND public.is_tenant_active((SELECT tenant_id FROM bookings WHERE id = booking_rooms.booking_id))));

CREATE POLICY booking_rooms_write ON booking_rooms FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner((SELECT tenant_id FROM bookings WHERE id = booking_rooms.booking_id), auth.uid()));

-- room_holds
CREATE POLICY room_holds_read ON room_holds FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR public.is_member(tenant_id, auth.uid()));

CREATE POLICY room_holds_insert ON room_holds FOR INSERT
    WITH CHECK (public.is_super_admin(auth.uid()) OR public.is_member(tenant_id, auth.uid()));

CREATE POLICY room_holds_update ON room_holds FOR UPDATE
    USING (public.is_super_admin(auth.uid()) OR public.is_member(tenant_id, auth.uid()))
    WITH CHECK (public.is_super_admin(auth.uid()) OR public.is_member(tenant_id, auth.uid()));

CREATE POLICY room_holds_delete ON room_holds FOR DELETE
    USING (public.is_super_admin(auth.uid()) OR public.is_owner(tenant_id, auth.uid()));

-- pricing_rules
CREATE POLICY pricing_rules_read ON pricing_rules FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (public.is_member((SELECT tenant_id FROM properties WHERE id = pricing_rules.property_id), auth.uid()) AND public.is_tenant_active((SELECT tenant_id FROM properties WHERE id = pricing_rules.property_id))));

CREATE POLICY pricing_rules_write ON pricing_rules FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner((SELECT tenant_id FROM properties WHERE id = pricing_rules.property_id), auth.uid()));

-- additional_charges
CREATE POLICY additional_charges_read ON additional_charges FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (public.is_member((SELECT tenant_id FROM properties WHERE id = additional_charges.property_id), auth.uid()) AND public.is_tenant_active((SELECT tenant_id FROM properties WHERE id = additional_charges.property_id))));

CREATE POLICY additional_charges_write ON additional_charges FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner((SELECT tenant_id FROM properties WHERE id = additional_charges.property_id), auth.uid()));

-- content_blocks
CREATE POLICY content_blocks_read ON content_blocks FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (public.is_member(tenant_id, auth.uid()) AND (is_published = true OR public.is_owner(tenant_id, auth.uid()))));

CREATE POLICY content_blocks_write ON content_blocks FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner(tenant_id, auth.uid()));

-- branding
CREATE POLICY branding_read ON branding FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR public.is_member(tenant_id, auth.uid()));

CREATE POLICY branding_write ON branding FOR ALL
    USING (public.is_super_admin(auth.uid()) OR public.is_owner(tenant_id, auth.uid()));

-- audit_logs
CREATE POLICY audit_logs_read ON audit_logs FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR (tenant_id IS NOT NULL AND public.is_owner(tenant_id, auth.uid())));

CREATE POLICY audit_logs_insert ON audit_logs FOR INSERT WITH CHECK (true);

-- usage_daily
CREATE POLICY usage_daily_read ON usage_daily FOR SELECT
    USING (public.is_super_admin(auth.uid()) OR public.is_owner(tenant_id, auth.uid()));

-- ============================================================================
-- GRANTS
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON subscription_plans TO anon, authenticated;
GRANT SELECT ON features TO anon, authenticated;
GRANT SELECT ON amenities TO anon, authenticated;
GRANT SELECT ON amenity_categories TO anon, authenticated;
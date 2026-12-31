-- RoomRental Seed Subscription Plans Correction Migration
-- Created: 2026-12-31
-- Description: Reconcile plan seed data to match Phase 1 approved decision (5 plans)
-- Approved plans: Starter ₹999, Basic ₹1999, Standard ₹3999, Elite ₹5999, Premium ₹7999
-- Strategy: UPDATE existing Basic/Premium plan rows in-place (preserve plan_id FKs),
--           INSERT 3 missing plans, map features to all 5 plans.

-- ============================================================================
-- 1. UPDATE existing plan rows to match approved specs
-- ============================================================================

-- Update Basic plan (was ₹2999, now ₹1999 with updated limits)
UPDATE subscription_plans
SET
    name = 'Basic',
    description = 'Core booking engine, basic hotel website, standard amenities',
    price = 1999.00,
    currency = 'INR',
    billing_period = 'monthly',
    max_properties = 1,
    max_rooms = 20,
    max_bookings_monthly = 100,
    feat_advanced_pricing = false,
    feat_multiple_properties = false,
    feat_custom_domain = false,
    feat_reporting = false,
    feat_api_access = false,
    is_active = true,
    updated_at = now()
WHERE id = '00000000-0000-0000-0000-000000000001';

-- Update Premium plan (was ₹7999, now ₹7999 but with updated feature mapping)
UPDATE subscription_plans
SET
    name = 'Premium',
    description = 'Full suite: advanced pricing, multiple properties, custom domain, reporting, API access',
    price = 7999.00,
    currency = 'INR',
    billing_period = 'monthly',
    max_properties = 10,
    max_rooms = 500,
    max_bookings_monthly = 10000,
    feat_advanced_pricing = true,
    feat_multiple_properties = true,
    feat_custom_domain = true,
    feat_reporting = true,
    feat_api_access = true,
    is_active = true,
    updated_at = now()
WHERE id = '00000000-0000-0000-0000-000000000002';

-- ============================================================================
-- 2. INSERT missing 3 plans
-- ============================================================================

-- Starter plan (₹999)
INSERT INTO subscription_plans (id, name, description, price, currency, billing_period,
    max_properties, max_rooms, max_bookings_monthly,
    feat_advanced_pricing, feat_multiple_properties, feat_custom_domain, feat_reporting, feat_api_access,
    is_active, created_at, updated_at)
VALUES (
    '00000000-0000-0000-0000-000000000003',
    'Starter',
    'Entry-level plan for small properties: core booking, basic website',
    999.00, 'INR', 'monthly',
    1, 10, 50,
    false, false, false, false, false,
    true, now(), now()
)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    price = EXCLUDED.price,
    currency = EXCLUDED.currency,
    billing_period = EXCLUDED.billing_period,
    max_properties = EXCLUDED.max_properties,
    max_rooms = EXCLUDED.max_rooms,
    max_bookings_monthly = EXCLUDED.max_bookings_monthly,
    feat_advanced_pricing = EXCLUDED.feat_advanced_pricing,
    feat_multiple_properties = EXCLUDED.feat_multiple_properties,
    feat_custom_domain = EXCLUDED.feat_custom_domain,
    feat_reporting = EXCLUDED.feat_reporting,
    feat_api_access = EXCLUDED.feat_api_access,
    is_active = EXCLUDED.is_active,
    updated_at = now();

-- Standard plan (₹3999)
INSERT INTO subscription_plans (id, name, description, price, currency, billing_period,
    max_properties, max_rooms, max_bookings_monthly,
    feat_advanced_pricing, feat_multiple_properties, feat_custom_domain, feat_reporting, feat_api_access,
    is_active, created_at, updated_at)
VALUES (
    '00000000-0000-0000-0000-000000000004',
    'Standard',
    'Growing hotel: advanced pricing, multiple properties, basic reporting',
    3999.00, 'INR', 'monthly',
    3, 50, 500,
    true, true, false, true, false,
    true, now(), now()
)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    price = EXCLUDED.price,
    currency = EXCLUDED.currency,
    billing_period = EXCLUDED.billing_period,
    max_properties = EXCLUDED.max_properties,
    max_rooms = EXCLUDED.max_rooms,
    max_bookings_monthly = EXCLUDED.max_bookings_monthly,
    feat_advanced_pricing = EXCLUDED.feat_advanced_pricing,
    feat_multiple_properties = EXCLUDED.feat_multiple_properties,
    feat_custom_domain = EXCLUDED.feat_custom_domain,
    feat_reporting = EXCLUDED.feat_reporting,
    feat_api_access = EXCLUDED.feat_api_access,
    is_active = EXCLUDED.is_active,
    updated_at = now();

-- Elite plan (₹5999)
INSERT INTO subscription_plans (id, name, description, price, currency, billing_period,
    max_properties, max_rooms, max_bookings_monthly,
    feat_advanced_pricing, feat_multiple_properties, feat_custom_domain, feat_reporting, feat_api_access,
    is_active, created_at, updated_at)
VALUES (
    '00000000-0000-0000-0000-000000000005',
    'Elite',
    'Large hotel group: custom domain, full reporting, API access',
    5999.00, 'INR', 'monthly',
    5, 100, 2000,
    true, true, true, true, true,
    true, now(), now()
)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    price = EXCLUDED.price,
    currency = EXCLUDED.currency,
    billing_period = EXCLUDED.billing_period,
    max_properties = EXCLUDED.max_properties,
    max_rooms = EXCLUDED.max_rooms,
    max_bookings_monthly = EXCLUDED.max_bookings_monthly,
    feat_advanced_pricing = EXCLUDED.feat_advanced_pricing,
    feat_multiple_properties = EXCLUDED.feat_multiple_properties,
    feat_custom_domain = EXCLUDED.feat_custom_domain,
    feat_reporting = EXCLUDED.feat_reporting,
    feat_api_access = EXCLUDED.feat_api_access,
    is_active = EXCLUDED.is_active,
    updated_at = now();

-- ============================================================================
-- 3. MAP FEATURES TO ALL 5 PLANS
-- ============================================================================

-- Clear existing plan_features and re-seed for all 5 plans
DELETE FROM plan_features;

-- Feature: advanced_pricing
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN true  -- Premium
        WHEN '00000000-0000-0000-0000-000000000003' THEN false -- Starter
        WHEN '00000000-0000-0000-0000-000000000004' THEN true  -- Standard
        WHEN '00000000-0000-0000-0000-000000000005' THEN true  -- Elite
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'advanced_pricing';

-- Feature: multiple_properties
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN true  -- Premium
        WHEN '00000000-0000-0000-0000-000000000003' THEN false -- Starter
        WHEN '00000000-0000-0000-0000-000000000004' THEN true  -- Standard (3 properties)
        WHEN '00000000-0000-0000-0000-000000000005' THEN true  -- Elite (5 properties)
    END,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000004' THEN 3   -- Standard limit
        WHEN '00000000-0000-0000-0000-000000000005' THEN 5   -- Elite limit
        ELSE null
    END
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'multiple_properties';

-- Feature: custom_domain
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN true  -- Premium
        WHEN '00000000-0000-0000-0000-000000000003' THEN false -- Starter
        WHEN '00000000-0000-0000-0000-000000000004' THEN false -- Standard
        WHEN '00000000-0000-0000-0000-000000000005' THEN true  -- Elite
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'custom_domain';

-- Feature: reporting
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN true  -- Premium
        WHEN '00000000-0000-0000-0000-000000000003' THEN false -- Starter
        WHEN '00000000-0000-0000-0000-000000000004' THEN true  -- Standard
        WHEN '00000000-0000-0000-0000-000000000005' THEN true  -- Elite
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'reporting';

-- Feature: api_access
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN true  -- Premium
        WHEN '00000000-0000-0000-0000-000000000003' THEN false -- Starter
        WHEN '00000000-0000-0000-0000-000000000004' THEN false -- Standard
        WHEN '00000000-0000-0000-0000-000000000005' THEN true  -- Elite
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'api_access';

-- ============================================================================
-- 4. UPDATE tenant plan_id references if needed
-- ============================================================================
-- Note: Existing tenants with plan_id = old Basic (0001) or Premium (0002)
-- will now see updated plan data automatically since we UPDATE in place.
-- New tenants can be assigned any of the 5 plan_ids.
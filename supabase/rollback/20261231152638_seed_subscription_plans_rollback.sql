-- RoomRental Seed Subscription Plans Rollback
-- Created: 2026-12-31
-- Description: Rollback for seed subscription plans correction migration
-- Reverts to original 2-plan seed (Basic ₹2999, Premium ₹7999)

-- ============================================================================
-- 1. DELETE inserted plans (3 new ones)
-- ============================================================================
DELETE FROM subscription_plans WHERE id IN (
    '00000000-0000-0000-0000-000000000003', -- Starter
    '00000000-0000-0000-0000-000000000004', -- Standard
    '00000000-0000-0000-0000-000000000005'  -- Elite
);

-- ============================================================================
-- 2. REVERT Basic and Premium to original seed values
-- ============================================================================

-- Revert Basic plan to original (was ₹1999, now ₹2999)
UPDATE subscription_plans
SET
    name = 'Basic',
    description = 'Core booking engine, basic hotel website, standard amenities',
    price = 2999.00,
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

-- Revert Premium plan to original
UPDATE subscription_plans
SET
    name = 'Premium',
    description = 'Advanced pricing, multiple properties, custom branding, advanced reports',
    price = 7999.00,
    currency = 'INR',
    billing_period = 'monthly',
    max_properties = 5,
    max_rooms = 100,
    max_bookings_monthly = 1000,
    feat_advanced_pricing = true,
    feat_multiple_properties = true,
    feat_custom_domain = false,
    feat_reporting = true,
    feat_api_access = false,
    is_active = true,
    updated_at = now()
WHERE id = '00000000-0000-0000-0000-000000000002';

-- ============================================================================
-- 3. RESEED plan_features to original 2-plan mapping
-- ============================================================================
DELETE FROM plan_features;

-- Feature: advanced_pricing (Basic=false, Premium=true)
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN true  -- Premium
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'advanced_pricing';

-- Feature: multiple_properties (Basic=false, Premium=true)
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN true  -- Premium
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'multiple_properties';

-- Feature: custom_domain (Basic=false, Premium=false originally)
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN false -- Premium
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'custom_domain';

-- Feature: reporting (Basic=false, Premium=true)
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN true  -- Premium
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'reporting';

-- Feature: api_access (Basic=false, Premium=false originally)
INSERT INTO plan_features (plan_id, feature_id, is_enabled, limit_value)
SELECT sp.id, f.id,
    CASE sp.id
        WHEN '00000000-0000-0000-0000-000000000001' THEN false -- Basic
        WHEN '00000000-0000-0000-0000-000000000002' THEN false -- Premium
    END,
    null
FROM subscription_plans sp
CROSS JOIN features f
WHERE f.key = 'api_access';
/**
 * RoomRental - Entitlement Resolution Library
 * Resolves feature flags and numeric limits for a tenant
 * Priority: tenant_feature_overrides > plan_features > default
 */

import { createClient } from './supabase.js';
import { dbError } from './supabase.js';

/**
 * Resolve effective entitlement for a tenant and feature
 * @param {Object} supabase - Supabase client with service role
 * @param {string} tenantId - Tenant UUID
 * @param {string} featureKey - Feature key (e.g., 'multiple_properties')
 * @returns {Promise<Object>} { is_enabled, limit_value, source, expires_at }
 */
export async function resolveEntitlement(supabase, tenantId, featureKey) {
    // 1. Check tenant_feature_overrides (highest priority)
    const { data: override } = await supabase
        .from('tenant_feature_overrides')
        .select('is_enabled, limit_value, expires_at')
        .eq('tenant_id', tenantId)
        .eq('feature_id', (await getFeatureId(supabase, featureKey)))
        .single();

    if (override && override.is_enabled !== null) {
        // Check if override has expired
        if (override.expires_at && new Date(override.expires_at) < new Date()) {
            // Override expired, fall through to plan
        } else {
            return {
                is_enabled: override.is_enabled,
                limit_value: override.limit_value,
                source: 'override',
                expires_at: override.expires_at
            };
        }
    }

    // 2. Check plan_features via tenant's plan
    const { data: tenant } = await supabase
        .from('tenants')
        .select('plan_id')
        .eq('id', tenantId)
        .single();

    if (tenant?.plan_id) {
        const { data: planFeature } = await supabase
            .from('plan_features')
            .select('is_enabled, limit_value')
            .eq('plan_id', tenant.plan_id)
            .eq('feature_id', (await getFeatureId(supabase, featureKey)))
            .single();

        if (planFeature && planFeature.is_enabled !== null) {
            return {
                is_enabled: planFeature.is_enabled,
                limit_value: planFeature.limit_value,
                source: 'plan',
                expires_at: null
            };
        }
    }

    // 3. Default: disabled, no limit
    return {
        is_enabled: false,
        limit_value: null,
        source: 'default',
        expires_at: null
    };
}

/**
 * Get feature ID by key (cached for performance)
 * @param {Object} supabase - Supabase client
 * @param {string} featureKey - Feature key
 * @returns {Promise<string>} Feature UUID
 */
const featureIdCache = new Map();

async function getFeatureId(supabase, featureKey) {
    if (featureIdCache.has(featureKey)) {
        return featureIdCache.get(featureKey);
    }

    const { data, error } = await supabase
        .from('features')
        .select('id')
        .eq('key', featureKey)
        .eq('is_active', true)
        .single();

    if (error || !data) {
        throw dbError(`Feature not found: ${featureKey}`, 404);
    }

    featureIdCache.set(featureKey, data.id);
    return data.id;
}

/**
 * Check if tenant can perform an action based on numeric limit
 * @param {Object} supabase - Supabase client
 * @param {string} tenantId - Tenant UUID
 * @param {string} featureKey - Feature key (e.g., 'multiple_properties')
 * @param {number} currentCount - Current count of resources
 * @returns {Promise<Object>} { allowed, limit, remaining, source, expires_at }
 */
export async function checkNumericLimit(supabase, tenantId, featureKey, currentCount) {
    const entitlement = await resolveEntitlement(supabase, tenantId, featureKey);

    if (!entitlement.is_enabled) {
        return {
            allowed: false,
            limit: 0,
            remaining: 0,
            source: entitlement.source,
            expires_at: entitlement.expires_at,
            code: 'FEATURE_DISABLED'
        };
    }

    // No limit (unlimited)
    if (entitlement.limit_value === null) {
        return {
            allowed: true,
            limit: null,
            remaining: null,
            source: entitlement.source,
            expires_at: entitlement.expires_at,
            code: 'UNLIMITED'
        };
    }

    const limit = entitlement.limit_value;
    const remaining = Math.max(0, limit - currentCount);
    const allowed = currentCount < limit;

    return {
        allowed,
        limit,
        remaining,
        source: entitlement.source,
        expires_at: entitlement.expires_at,
        code: allowed ? 'WITHIN_LIMIT' : 'LIMIT_REACHED'
    };
}

/**
 * Check if tenant subscription is active and can write
 * @param {Object} supabase - Supabase client
 * @param {string} tenantId - Tenant UUID
 * @returns {Promise<Object>} { can_write, reason, code }
 */
export async function checkTenantCanWrite(supabase, tenantId) {
    const { data: tenant } = await supabase
        .from('tenants')
        .select('status, plan_status, plan_end_date')
        .eq('id', tenantId)
        .single();

    if (!tenant) {
        return { can_write: false, reason: 'Tenant not found', code: 'TENANT_NOT_FOUND' };
    }

    if (tenant.status !== 'active') {
        return { can_write: false, reason: `Tenant is ${tenant.status}`, code: 'TENANT_SUSPENDED' };
    }

    if (tenant.plan_status === 'expired') {
        // Check if there's a grace period (could be configurable)
        const graceDays = 7; // Default grace period
        const expiry = tenant.plan_end_date ? new Date(tenant.plan_end_date) : null;
        const graceEnd = expiry ? new Date(expiry.getTime() + graceDays * 24 * 60 * 60 * 1000) : null;
        const now = new Date();

        if (graceEnd && now > graceEnd) {
            return { can_write: false, reason: 'Subscription expired', code: 'SUBSCRIPTION_EXPIRED' };
        }
    }

    return { can_write: true, reason: 'OK', code: 'OK' };
}

/**
 * Clear feature ID cache (call on feature CRUD)
 */
export function clearFeatureIdCache() {
    featureIdCache.clear();
}

/**
 * Resolve effective property limit for a tenant
 * @param {Object} supabase - Supabase client
 * @param {string} tenantId - Tenant UUID
 * @returns {Promise<number>} Effective max properties
 */
export async function getEffectiveMaxProperties(supabase, tenantId) {
    const entitlement = await resolveEntitlement(supabase, tenantId, 'multiple_properties');
    if (entitlement.is_enabled && entitlement.limit_value !== null) {
        return entitlement.limit_value;
    }
    // Fallback to tenant's direct column
    const { data: tenant } = await supabase
        .from('tenants')
        .select('max_properties')
        .eq('id', tenantId)
        .single();
    return tenant?.max_properties || 1;
}

/**
 * Resolve effective room limit for a tenant
 * @param {Object} supabase - Supabase client
 * @param {string} tenantId - Tenant UUID
 * @returns {Promise<number>} Effective max rooms
 */
export async function getEffectiveMaxRooms(supabase, tenantId) {
    // Rooms are controlled by the base limit, not a feature flag
    // Could add a feature key for room limits if needed
    const { data: tenant } = await supabase
        .from('tenants')
        .select('max_rooms')
        .eq('id', tenantId)
        .single();
    return tenant?.max_rooms || 20;
}
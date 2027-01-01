/**
 * RoomRental - Supabase Client Helpers
 * Server-side Supabase client creation with appropriate keys
 */

import { createClient as supabaseCreateClient } from '@supabase/supabase-js';

/**
 * Create Supabase client with service role key (for admin operations)
 * @param {Object} env - Cloudflare environment bindings
 * @returns {Object} Supabase client
 */
export function createClient(env) {
    return supabaseCreateClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    });
}

/**
 * Create Supabase client with anon key (for RLS-enforced operations)
 * @param {Object} env - Cloudflare environment bindings
 * @param {string} userToken - User's access token
 * @returns {Object} Supabase client
 */
export function createClientWithToken(env, userToken) {
    return supabaseCreateClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
        global: {
            headers: {
                Authorization: `Bearer ${userToken}`
            }
        },
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    });
}

/**
 * Execute query with error handling
 * @param {Object} supabase - Supabase client
 * @param {Function} queryFn - Query function
 * @returns {Promise<Object>} Result data
 */
export async function executeQuery(supabase, queryFn) {
    try {
        const { data, error } = await queryFn();
        if (error) throw new Error(error.message);
        return data;
    } catch (error) {
        console.error('Supabase query error:', error);
        throw error;
    }
}

/**
 * Execute RPC with error handling
 * @param {Object} supabase - Supabase client
 * @param {string} fn - Function name
 * @param {Object} params - Function parameters
 * @returns {Promise<Object>} Function result
 */
export async function executeRPC(supabase, fn, params = {}) {
    try {
        const { data, error } = await supabase.rpc(fn, params);
        if (error) throw new Error(error.message);
        return data;
    } catch (error) {
        console.error(`Supabase RPC error (${fn}):`, error);
        throw error;
    }
}

/**
 * Check if user is member of active tenant
 * @param {Object} supabase - Supabase client
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @param {string[]} allowedRoles - Allowed roles
 * @returns {Promise<boolean>} True if member
 */
export async function isTenantMember(supabase, userId, tenantId, allowedRoles = ['owner', 'admin', 'clerk']) {
    const { data, error } = await supabase
        .from('tenant_members')
        .select('role, is_active, tenants!inner(status)')
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .single();

    if (error || !data) return false;
    return data.is_active && data.tenants?.status === 'active' && allowedRoles.includes(data.role);
}

/**
 * Check if user is superadmin
 * @param {Object} supabase - Supabase client
 * @param {string} userId - User ID
 * @returns {Promise<boolean>} True if superadmin
 */
export async function isSuperadmin(supabase, userId) {
    const { data, error } = await supabase
        .from('super_admins')
        .select('user_id')
        .eq('user_id', userId)
        .single();

    return !error && !!data;
}

/**
 * Get tenant with feature flags
 * @param {Object} supabase - Supabase client
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object|null>} Tenant data
 */
export async function getTenantWithFeatures(supabase, tenantId) {
    const { data, error } = await supabase
        .from('tenants')
        .select(`
            id, business_name, slug, status,
            plan_id, plan_start_date, plan_end_date, plan_status,
            payment_status, payment_received_date, payment_method, payment_reference, payment_notes,
            max_properties, max_rooms, max_bookings_monthly,
            feat_advanced_pricing, feat_multiple_properties, feat_custom_domain, feat_reporting, feat_api_access,
            subscription_plans!inner(name, price, currency, billing_period, max_properties, max_rooms, max_bookings_monthly)
        `)
        .eq('id', tenantId)
        .single();

    if (error || !data) return null;
    return data;
}

/**
 * Get tenant membership with role
 * @param {Object} supabase - Supabase client
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object|null>} Membership data
 */
export async function getTenantMembership(supabase, userId, tenantId) {
    const { data, error } = await supabase
        .from('tenant_members')
        .select('role, is_active, tenants!inner(status)')
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .single();

    if (error || !data) return null;
    if (!data.is_active || data.tenants?.status !== 'active') return null;
    return data;
}

/**
 * Standardized error response
 */
export function dbError(message, status = 500) {
    const error = new Error(message);
    error.status = status;
    return error;
}

/**
 * Validate UUID
 */
export function validateUUID(value, fieldName = 'id') {
    if (!/^[0-9a-f-]{36}$/i.test(value || '')) {
        throw dbError(`Invalid ${fieldName}`, 400);
    }
    return value;
}

/**
 * Pagination helpers
 */
export function getPaginationParams(searchParams) {
    const page = Math.max(1, parseInt(searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
}

export function buildPaginationResponse(data, total, page, limit) {
    return {
        data,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            hasNext: page * limit < total,
            hasPrev: page > 1
        }
    };
}
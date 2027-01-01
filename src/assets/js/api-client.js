/**
 * RoomRental - API Client
 * Unified API client for communicating with Cloudflare Pages Functions
 * Adapted from invoice project's api-client.js pattern
 */

import { showError, showSuccess } from './utils.js';

// ==========================================================================
// Configuration
// ==========================================================================

const API_BASE = '/api';
const DEFAULT_HEADERS = {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
};

// ==========================================================================
// Core Request Function
// ==========================================================================

/**
 * Make API request with automatic session handling
 * @param {string} path - API path (e.g., '/session', '/tenant/properties')
 * @param {Object} options - Fetch options
 * @returns {Promise<Object>} Response data
 */
async function apiRequest(path, options = {}) {
    const url = `${API_BASE}${path}`;
    const config = {
        headers: { ...DEFAULT_HEADERS, ...options.headers },
        credentials: 'include', // Include HttpOnly cookie
        ...options
    };

    // Add CSRF protection for mutating requests
    const mutatingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
    if (mutatingMethods.includes(config.method?.toUpperCase() || 'GET')) {
        // The session cookie provides CSRF protection via SameSite=Strict
        // No additional token needed
    }

    try {
        const response = await fetch(url, config);

        // Handle session expiry - only on protected routes
        const isProtectedPath = window.location.pathname.startsWith('/admin/') ||
                               window.location.pathname.startsWith('/superadmin/') ||
                               window.location.pathname.startsWith('/clerk/');
        if (response.status === 401 && isProtectedPath) {
            // Try to refresh session once
            const refreshed = await refreshSession();
            if (refreshed) {
                // Retry original request
                return apiRequest(path, options);
            }
            // Redirect to login if refresh failed
            if (!window.location.pathname.includes('/login')) {
                window.location.href = '/login?redirect=' + encodeURIComponent(window.location.pathname);
            }
            throw new Error('Session expired');
        }

        const contentType = response.headers.get('content-type');
        const isJson = contentType && contentType.includes('application/json');

        let data;
        if (isJson) {
            data = await response.json();
        } else {
            data = await response.text();
        }

        if (!response.ok) {
            const error = data?.error || data?.message || `HTTP ${response.status}`;
            throw new Error(error);
        }

        return data;
    } catch (error) {
        // Network error or other fetch failure
        if (error instanceof TypeError && error.message.includes('fetch')) {
            throw new Error('Network error. Please check your connection.');
        }
        throw error;
    }
}

// ==========================================================================
// Session Management
// ==========================================================================

let sessionRefreshPromise = null;

/**
 * Refresh session using refresh token
 * @returns {Promise<boolean>} True if refresh succeeded
 */
async function refreshSession() {
    if (sessionRefreshPromise) return sessionRefreshPromise;

    sessionRefreshPromise = (async () => {
        try {
            const response = await fetch(`${API_BASE}/session/refresh`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' }
            });
            return response.ok;
        } catch {
            return false;
        } finally {
            sessionRefreshPromise = null;
        }
    })();

    return sessionRefreshPromise;
}

/**
 * Get current session/user info
 * @returns {Promise<Object|null>} Session data or null
 */
export async function getSession() {
    try {
        return await apiRequest('/session');
    } catch {
        return null;
    }
}

/**
 * Login with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 * @param {boolean} remember - Remember me (extends session)
 * @returns {Promise<Object>} Login response
 */
export async function login(email, password, remember = false) {
    return apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, remember })
    });
}

/**
 * Logout current user
 * @returns {Promise<Object>} Logout response
 */
export async function logout() {
    return apiRequest('/auth/logout', { method: 'POST' });
}

/**
 * Request password reset
 * @param {string} email - User email
 * @returns {Promise<Object>} Response
 */
export async function requestPasswordReset(email) {
    return apiRequest('/auth/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ email })
    });
}

/**
 * Reset password with token
 * @param {string} token - Reset token
 * @param {string} password - New password
 * @returns {Promise<Object>} Response
 */
export async function resetPassword(token, password) {
    return apiRequest('/auth/password/reset', {
        method: 'POST',
        body: JSON.stringify({ token, password })
    });
}

// ==========================================================================
// Public Hotel Website APIs
// ==========================================================================

export const publicApi = {
    /**
     * Get tenant's public properties
     * @returns {Promise<Array>} Properties
     */
    async getProperties() {
        return apiRequest('/public/properties');
    },

    /**
     * Get property details by slug
     * @param {string} slug - Property slug
     * @returns {Promise<Object>} Property
     */
    async getProperty(slug) {
        return apiRequest(`/public/properties/${slug}`);
    },

    /**
     * Get available room types for property
     * @param {string} propertyId - Property ID
     * @param {Object} params - Query params (dates, guests)
     * @returns {Promise<Array>} Room types
     */
    async getRoomTypes(propertyId, params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/public/properties/${propertyId}/room-types?${query}`);
    },

    /**
     * Search room availability
     * @param {Object} searchParams - Search parameters
     * @returns {Promise<Object>} Availability results
     */
    async searchAvailability(searchParams) {
        return apiRequest('/public/availability', {
            method: 'POST',
            body: JSON.stringify(searchParams)
        });
    },

    /**
     * Get room type details
     * @param {string} roomTypeId - Room type ID
     * @returns {Promise<Object>} Room type
     */
    async getRoomType(roomTypeId) {
        return apiRequest(`/public/room-types/${roomTypeId}`);
    },

    /**
     * Create booking (starts hold)
     * @param {Object} bookingData - Booking data
     * @returns {Promise<Object>} Booking with hold info
     */
    async createBooking(bookingData) {
        return apiRequest('/public/bookings', {
            method: 'POST',
            body: JSON.stringify(bookingData)
        });
    },

    /**
     * Confirm booking from hold
     * @param {string} holdId - Hold ID
     * @param {Object} confirmData - Confirmation data
     * @returns {Promise<Object>} Confirmed booking
     */
    async confirmBooking(holdId, confirmData) {
        return apiRequest('/public/bookings', {
            method: 'POST',
            body: JSON.stringify({ hold_id: holdId, ...confirmData })
        });
    },

    /**
     * Get booking confirmation
     * @param {string} reference - Booking reference
     * @returns {Promise<Object>} Booking details
     */
    async getBooking(reference) {
        return apiRequest(`/public/bookings/${reference}`);
    },

    /**
     * Get property content (about, FAQs, policies, etc.)
     * @param {string} propertyId - Property ID
     * @param {string} key - Content key
     * @returns {Promise<Object>} Content block
     */
    async getContent(propertyId, key) {
        return apiRequest(`/public/properties/${propertyId}/content/${key}`);
    },

    /**
     * Get all content for property
     * @param {string} propertyId - Property ID
     * @returns {Promise<Array>} Content blocks
     */
    async getAllContent(propertyId) {
        return apiRequest(`/public/properties/${propertyId}/content`);
    },

    /**
     * Get property branding
     * @param {string} propertyId - Property ID
     * @returns {Promise<Object>} Branding
     */
    async getBranding(propertyId) {
        return apiRequest(`/public/properties/${propertyId}/branding`);
    },

    /**
     * Get amenities for property
     * @param {string} propertyId - Property ID
     * @returns {Promise<Array>} Amenities
     */
    async getAmenities(propertyId) {
        return apiRequest(`/public/properties/${propertyId}/amenities`);
    }
};

// ==========================================================================
// Tenant Admin APIs
// ==========================================================================

export const tenantApi = {
    // Dashboard
    async getDashboard() {
        return apiRequest('/tenant/dashboard');
    },

    // Properties
    async getProperties() {
        return apiRequest('/tenant/properties');
    },

    async getProperty(id) {
        return apiRequest(`/tenant/properties/${id}`);
    },

    async createProperty(data) {
        return apiRequest('/tenant/properties', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateProperty(id, data) {
        return apiRequest(`/tenant/properties/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteProperty(id) {
        return apiRequest(`/tenant/properties/${id}`, { method: 'DELETE' });
    },

    // Room Types
    async getRoomTypes(propertyId) {
        return apiRequest(`/tenant/properties/${propertyId}/room-types`);
    },

    async getRoomType(id) {
        return apiRequest(`/tenant/room-types/${id}`);
    },

    async createRoomType(propertyId, data) {
        return apiRequest(`/tenant/properties/${propertyId}/room-types`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateRoomType(id, data) {
        return apiRequest(`/tenant/room-types/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteRoomType(id) {
        return apiRequest(`/tenant/room-types/${id}`, { method: 'DELETE' });
    },

    // Rooms (Actual Inventory)
    async getRooms(propertyId) {
        return apiRequest(`/tenant/properties/${propertyId}/rooms`);
    },

    async createRoom(propertyId, data) {
        return apiRequest(`/tenant/properties/${propertyId}/rooms`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateRoom(id, data) {
        return apiRequest(`/tenant/rooms/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteRoom(id) {
        return apiRequest(`/tenant/rooms/${id}`, { method: 'DELETE' });
    },

    // Bookings
    async getBookings(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/tenant/bookings?${query}`);
    },

    async getBooking(id) {
        return apiRequest(`/tenant/bookings/${id}`);
    },

    async updateBookingStatus(id, status, data = {}) {
        return apiRequest(`/tenant/bookings/${id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status, ...data })
        });
    },

    async cancelBooking(id, reason) {
        return apiRequest(`/tenant/bookings/${id}/cancel`, {
            method: 'POST',
            body: JSON.stringify({ reason })
        });
    },

    // Amenities
    async getAmenities() {
        return apiRequest('/tenant/amenities');
    },

    async getAmenityCategories() {
        return apiRequest('/tenant/amenity-categories');
    },

    async createAmenityCategory(data) {
        return apiRequest('/tenant/amenity-categories', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateAmenityCategory(id, data) {
        return apiRequest(`/tenant/amenity-categories/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteAmenityCategory(id) {
        return apiRequest(`/tenant/amenity-categories/${id}`, { method: 'DELETE' });
    },

    async createAmenity(data) {
        return apiRequest('/tenant/amenities', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateAmenity(id, data) {
        return apiRequest(`/tenant/amenities/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteAmenity(id) {
        return apiRequest(`/tenant/amenities/${id}`, { method: 'DELETE' });
    },

    async setPropertyAmenities(propertyId, amenityIds) {
        return apiRequest(`/tenant/properties/${propertyId}/amenities`, {
            method: 'POST',
            body: JSON.stringify({ amenity_ids: amenityIds })
        });
    },

    async setRoomTypeAmenities(roomTypeId, amenityIds) {
        return apiRequest(`/tenant/room-types/${roomTypeId}/amenities`, {
            method: 'POST',
            body: JSON.stringify({ amenity_ids: amenityIds })
        });
    },

    // Content Management
    async getContent(propertyId = null) {
        const path = propertyId
            ? `/tenant/properties/${propertyId}/content`
            : '/tenant/content';
        return apiRequest(path);
    },

    async getContentBlock(propertyId, key) {
        return apiRequest(`/tenant/properties/${propertyId}/content/${key}`);
    },

    async createContent(propertyId, data) {
        return apiRequest(`/tenant/properties/${propertyId}/content`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateContent(propertyId, key, data) {
        return apiRequest(`/tenant/properties/${propertyId}/content/${key}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteContent(propertyId, key) {
        return apiRequest(`/tenant/properties/${propertyId}/content/${key}`, {
            method: 'DELETE'
        });
    },

    // Branding
    async getBranding(propertyId = null) {
        const path = propertyId
            ? `/tenant/properties/${propertyId}/branding`
            : '/tenant/branding';
        return apiRequest(path);
    },

    async updateBranding(propertyId, data) {
        const path = propertyId
            ? `/tenant/properties/${propertyId}/branding`
            : '/tenant/branding';
        return apiRequest(path, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    // Pricing Rules
    async getPricingRules(propertyId) {
        return apiRequest(`/tenant/properties/${propertyId}/pricing-rules`);
    },

    async createPricingRule(propertyId, data) {
        return apiRequest(`/tenant/properties/${propertyId}/pricing-rules`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updatePricingRule(id, data) {
        return apiRequest(`/tenant/pricing-rules/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deletePricingRule(id) {
        return apiRequest(`/tenant/pricing-rules/${id}`, { method: 'DELETE' });
    },

    // Additional Charges
    async getAdditionalCharges(propertyId) {
        return apiRequest(`/tenant/properties/${propertyId}/additional-charges`);
    },

    async createAdditionalCharge(propertyId, data) {
        return apiRequest(`/tenant/properties/${propertyId}/additional-charges`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateAdditionalCharge(id, data) {
        return apiRequest(`/tenant/additional-charges/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteAdditionalCharge(id) {
        return apiRequest(`/tenant/additional-charges/${id}`, { method: 'DELETE' });
    },

    // Users & Staff
    async getUsers() {
        return apiRequest('/tenant/users');
    },

    async createUser(data) {
        return apiRequest('/tenant/users', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateUser(id, data) {
        return apiRequest(`/tenant/users/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deactivateUser(id) {
        return apiRequest(`/tenant/users/${id}/deactivate`, { method: 'POST' });
    },

    async activateUser(id) {
        return apiRequest(`/tenant/users/${id}/activate`, { method: 'POST' });
    },

    // Settings
    async getSettings() {
        return apiRequest('/tenant/settings');
    },

    async updateSettings(data) {
        return apiRequest('/tenant/settings', {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    // Reports
    async getOccupancyReport(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/tenant/reports/occupancy?${query}`);
    },

    async getRevenueReport(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/tenant/reports/revenue?${query}`);
    },

    async getBookingReport(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/tenant/reports/bookings?${query}`);
    },

    // Image Upload
    async uploadImage(file, path) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('path', path);

        return apiRequest('/tenant/upload', {
            method: 'POST',
            headers: {}, // Let browser set Content-Type with boundary
            body: formData
        });
    },

    async deleteImage(url) {
        return apiRequest('/tenant/upload', {
            method: 'DELETE',
            body: JSON.stringify({ url })
        });
    }
};

// ==========================================================================
// Clerk Read-Only APIs
// ==========================================================================

export const clerkApi = {
    async getDashboard() {
        return apiRequest('/clerk/dashboard');
    },

    async getRooms(propertyId = null) {
        const path = propertyId
            ? `/clerk/properties/${propertyId}/rooms`
            : '/clerk/rooms';
        return apiRequest(path);
    },

    async getBookings(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/clerk/bookings?${query}`);
    },

    async getBooking(id) {
        return apiRequest(`/clerk/bookings/${id}`);
    },

    async getAvailability(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/clerk/availability?${query}`);
    },

    async getCheckIns(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/clerk/check-ins?${query}`);
    },

    async getCheckOuts(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/clerk/check-outs?${query}`);
    }
};

// ==========================================================================
// Superadmin APIs
// ==========================================================================

export const superadminApi = {
    // Dashboard
    async getDashboard() {
        return apiRequest('/superadmin/dashboard');
    },

    // Tenants
    async getTenants(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/superadmin/tenants?${query}`);
    },

    async getTenant(id) {
        return apiRequest(`/superadmin/tenants/${id}`);
    },

    async createTenant(data) {
        return apiRequest('/superadmin/tenants', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateTenant(id, data) {
        return apiRequest(`/superadmin/tenants/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async setTenantStatus(id, status) {
        return apiRequest(`/superadmin/tenants/${id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status })
        });
    },

    async deleteTenant(id) {
        return apiRequest(`/superadmin/tenants/${id}`, { method: 'DELETE' });
    },

    // Subscription Plans
    async getPlans() {
        return apiRequest('/superadmin/plans');
    },

    async createPlan(data) {
        return apiRequest('/superadmin/plans', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updatePlan(id, data) {
        return apiRequest(`/superadmin/plans/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deletePlan(id) {
        return apiRequest(`/superadmin/plans/${id}`, { method: 'DELETE' });
    },

    // Features
    async getFeatures() {
        return apiRequest('/superadmin/features');
    },

    async createFeature(data) {
        return apiRequest('/superadmin/features', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateFeature(id, data) {
        return apiRequest(`/superadmin/features/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteFeature(id) {
        return apiRequest(`/superadmin/features/${id}`, { method: 'DELETE' });
    },

    async getPlanFeatures(planId) {
        return apiRequest(`/superadmin/plans/${planId}/features`);
    },

    async setPlanFeatures(planId, featureIds) {
        return apiRequest(`/superadmin/plans/${planId}/features`, {
            method: 'POST',
            body: JSON.stringify({ feature_ids: featureIds })
        });
    },

    async getTenantFeatureOverrides(tenantId) {
        return apiRequest(`/superadmin/tenants/${tenantId}/features`);
    },

    async getAllTenantFeatureOverrides() {
        return apiRequest('/superadmin/tenant-feature-overrides');
    },

    async deleteTenantFeatureOverride(tenantId, featureId) {
        return apiRequest(`/superadmin/tenants/${tenantId}/features/${featureId}`, { method: 'DELETE' });
    },

    async setTenantFeatureOverride(tenantId, featureId, data) {
        return apiRequest(`/superadmin/tenants/${tenantId}/features/${featureId}`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    // Platform Settings
    async getPlatformSettings() {
        return apiRequest('/superadmin/settings');
    },

    async updatePlatformSettings(data) {
        return apiRequest('/superadmin/settings', {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    // Audit Logs
    async getAuditLogs(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/superadmin/audit?${query}`);
    },

    // Analytics
    async getAnalytics(params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/superadmin/analytics?${query}`);
    },

    // Platform Branding
    async getPlatformBranding() {
        return apiRequest('/superadmin/branding');
    },

    async updatePlatformBranding(data) {
        return apiRequest('/superadmin/branding', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    // Announcements
    async getAnnouncements() {
        return apiRequest('/superadmin/announcements');
    },

    async createAnnouncement(data) {
        return apiRequest('/superadmin/announcements', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    async updateAnnouncement(id, data) {
        return apiRequest(`/superadmin/announcements/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    async deleteAnnouncement(id) {
        return apiRequest(`/superadmin/announcements/${id}`, { method: 'DELETE' });
    }
};

// ==========================================================================
// Generic Data Gateway (allow-listed tables/RPCs)
// ==========================================================================

export const dataApi = {
    /**
     * Query allow-listed table
     * @param {string} table - Table name
     * @param {Object} params - Query parameters
     * @returns {Promise<Array>} Rows
     */
    async query(table, params = {}) {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/data/${table}?${query}`);
    },

    /**
     * Get single row by ID
     * @param {string} table - Table name
     * @param {string} id - Row ID
     * @returns {Promise<Object>} Row
     */
    async get(table, id) {
        return apiRequest(`/data/${table}/id/${id}`);
    },

    /**
     * Insert row (allow-listed tables only)
     * @param {string} table - Table name
     * @param {Object} data - Row data
     * @returns {Promise<Object>} Inserted row
     */
    async insert(table, data) {
        return apiRequest(`/data/${table}`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    },

    /**
     * Update row (allow-listed tables only)
     * @param {string} table - Table name
     * @param {string} id - Row ID
     * @param {Object} data - Update data
     * @returns {Promise<Object>} Updated row
     */
    async update(table, id, data) {
        return apiRequest(`/data/${table}/id/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    },

    /**
     * Delete row (allow-listed tables only)
     * @param {string} table - Table name
     * @param {string} id - Row ID
     * @returns {Promise<Object>} Result
     */
    async delete(table, id) {
        return apiRequest(`/data/${table}/id/${id}`, { method: 'DELETE' });
    },

    /**
     * Call allow-listed RPC function
     * @param {string} fn - Function name
     * @param {Object} params - Function parameters
     * @returns {Promise<any>} Function result
     */
    async rpc(fn, params = {}) {
        return apiRequest(`/data/rpc/${fn}`, {
            method: 'POST',
            body: JSON.stringify(params)
        });
    }
};

// ==========================================================================
// Default Export
// ==========================================================================

const api = {
    request: apiRequest,
    login,
    logout,
    getSession,
    refreshSession,
    requestPasswordReset,
    resetPassword,
    public: publicApi,
    tenant: tenantApi,
    clerk: clerkApi,
    superadmin: superadminApi,
    data: dataApi
};

export default api;
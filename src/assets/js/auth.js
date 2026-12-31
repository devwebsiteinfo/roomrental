/**
 * RoomRental - Authentication Helpers
 * Client-side auth state management
 * Adapted from invoice project's session handling pattern
 */

import api from './api-client.js';
import { showError, showSuccess } from './utils.js';

// ==========================================================================
// Auth State
// ==========================================================================

let authState = {
    user: null,
    tenant: null,
    role: null,
    permissions: [],
    isAuthenticated: false,
    isLoading: true
};

const authListeners = new Set();

/**
 * Subscribe to auth state changes
 * @param {Function} listener - Callback function
 * @returns {Function} Unsubscribe function
 */
export function onAuthChange(listener) {
    authListeners.add(listener);
    return () => authListeners.delete(listener);
}

function notifyListeners() {
    authListeners.forEach(listener => {
        try {
            listener({ ...authState });
        } catch (e) {
            console.error('Auth listener error:', e);
        }
    });
}

function setAuthState(updates) {
    authState = { ...authState, ...updates };
    notifyListeners();
}

// ==========================================================================
// Session Initialization
// ==========================================================================

/**
 * Initialize auth state from session
 * Call this on app startup
 * @returns {Promise<Object>} Auth state
 */
export async function initAuth() {
    setAuthState({ isLoading: true });

    try {
        const session = await api.getSession();
        if (session) {
            setAuthState({
                user: session.user,
                tenant: session.tenant,
                role: session.role,
                permissions: session.permissions || [],
                isAuthenticated: true,
                isLoading: false
            });
        } else {
            setAuthState({
                user: null,
                tenant: null,
                role: null,
                permissions: [],
                isAuthenticated: false,
                isLoading: false
            });
        }
    } catch (error) {
        console.error('Auth init error:', error);
        setAuthState({
            user: null,
            tenant: null,
            role: null,
            permissions: [],
            isAuthenticated: false,
            isLoading: false
        });
    }

    return { ...authState };
}

/**
 * Get current auth state (synchronous)
 * @returns {Object} Current auth state
 */
export function getAuthState() {
    return { ...authState };
}

/**
 * Check if user has specific role
 * @param {...string} roles - Roles to check
 * @returns {boolean} True if user has any of the roles
 */
export function hasRole(...roles) {
    return authState.isAuthenticated && roles.includes(authState.role);
}

/**
 * Check if user is superadmin
 * @returns {boolean}
 */
export function isSuperadmin() {
    return authState.role === 'superadmin';
}

/**
 * Check if user is tenant owner
 * @returns {boolean}
 */
export function isTenantOwner() {
    return authState.role === 'owner';
}

/**
 * Check if user is tenant admin
 * @returns {boolean}
 */
export function isTenantAdmin() {
    return authState.role === 'admin';
}

/**
 * Check if user is clerk (read-only)
 * @returns {boolean}
 */
export function isClerk() {
    return authState.role === 'clerk';
}

/**
 * Check if user has tenant admin access (owner or admin)
 * @returns {boolean}
 */
export function hasTenantAdminAccess() {
    return authState.isAuthenticated && ['owner', 'admin'].includes(authState.role);
}

/**
 * Check if user has specific permission
 * @param {string} permission - Permission to check
 * @returns {boolean}
 */
export function hasPermission(permission) {
    return authState.permissions.includes(permission);
}

/**
 * Check if current tenant has feature enabled
 * @param {string} featureKey - Feature key
 * @returns {boolean}
 */
export function hasFeature(featureKey) {
    if (!authState.tenant?.features) return false;
    return authState.tenant.features[featureKey] === true;
}

/**
 * Get tenant feature limit
 * @param {string} featureKey - Feature key
 * @returns {number|null} Limit or null for unlimited
 */
export function getFeatureLimit(featureKey) {
    if (!authState.tenant?.features) return null;
    const feature = authState.tenant.features[featureKey];
    if (feature === true) return null; // unlimited
    if (typeof feature === 'number') return feature;
    return null;
}

// ==========================================================================
// Login & Logout
// ==========================================================================

/**
 * Login user
 * @param {string} email - Email
 * @param {string} password - Password
 * @param {boolean} remember - Remember me
 * @returns {Promise<Object>} Login result
 */
export async function doLogin(email, password, remember = false) {
    try {
        const result = await api.login(email, password, remember);
        if (result?.session) {
            setAuthState({
                user: result.session.user,
                tenant: result.session.tenant,
                role: result.session.role,
                permissions: result.session.permissions || [],
                isAuthenticated: true,
                isLoading: false
            });
            showSuccess('Welcome back!', `Logged in as ${result.session.user?.name || email}`);
            return { success: true };
        }
        throw new Error(result?.message || 'Login failed');
    } catch (error) {
        showError('Login Failed', error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Logout user
 * @returns {Promise<void>}
 */
export async function doLogout() {
    try {
        await api.logout();
    } catch (error) {
        console.error('Logout error:', error);
    } finally {
        setAuthState({
            user: null,
            tenant: null,
            role: null,
            permissions: [],
            isAuthenticated: false,
            isLoading: false
        });
        showInfo('Logged out', 'You have been successfully logged out');
    }
}

/**
 * Switch tenant context (for superadmin)
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object>} Result
 */
export async function switchTenant(tenantId) {
    try {
        const result = await api.superadmin.getTenant(tenantId);
        if (result?.tenant) {
            setAuthState({
                tenant: result.tenant,
                role: 'owner' // Superadmin acts as owner in tenant context
            });
            return { success: true };
        }
        throw new Error('Failed to switch tenant');
    } catch (error) {
        showError('Switch Failed', error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Return to superadmin context
 * @returns {Promise<void>}
 */
export async function returnToSuperadmin() {
    const session = await api.getSession();
    if (session) {
        setAuthState({
            tenant: session.tenant,
            role: session.role
        });
    }
}

// ==========================================================================
// Route Protection Helpers
// ==========================================================================

/**
 * Require authentication (redirect to login if not authenticated)
 * @param {string} redirectUrl - URL to redirect after login
 * @returns {Promise<boolean>} True if authenticated
 */
export async function requireAuth(redirectUrl = null) {
    if (!authState.isLoading) {
        // Already initialized
        if (!authState.isAuthenticated) {
            const loginUrl = `/login${redirectUrl ? `?redirect=${encodeURIComponent(redirectUrl)}` : ''}`;
            window.location.href = loginUrl;
            return false;
        }
        return true;
    }

    // Wait for initialization
    return new Promise((resolve) => {
        const unsubscribe = onAuthChange((state) => {
            if (!state.isLoading) {
                unsubscribe();
                if (!state.isAuthenticated) {
                    const loginUrl = `/login${redirectUrl ? `?redirect=${encodeURIComponent(redirectUrl)}` : ''}`;
                    window.location.href = loginUrl;
                    resolve(false);
                } else {
                    resolve(true);
                }
            }
        });
    });
}

/**
 * Require specific role
 * @param {...string} roles - Allowed roles
 * @returns {Promise<boolean>} True if authorized
 */
export async function requireRole(...roles) {
    const authenticated = await requireAuth();
    if (!authenticated) return false;

    if (!roles.includes(authState.role)) {
        showError('Access Denied', 'You do not have permission to access this page');
        // Redirect based on role
        if (authState.role === 'superadmin') {
            window.location.href = '/superadmin/';
        } else if (['owner', 'admin'].includes(authState.role)) {
            window.location.href = '/admin/';
        } else if (authState.role === 'clerk') {
            window.location.href = '/clerk/';
        } else {
            window.location.href = '/';
        }
        return false;
    }
    return true;
}

/**
 * Require tenant admin access (owner or admin)
 * @returns {Promise<boolean>} True if authorized
 */
export async function requireTenantAdmin() {
    return requireRole('owner', 'admin');
}

/**
 * Require superadmin access
 * @returns {Promise<boolean>} True if authorized
 */
export async function requireSuperadmin() {
    return requireRole('superadmin');
}

/**
 * Require clerk or higher access
 * @returns {Promise<boolean>} True if authorized
 */
export async function requireClerkOrHigher() {
    return requireRole('superadmin', 'owner', 'admin', 'clerk');
}

// ==========================================================================
// UI Helpers
// ==========================================================================

/**
 * Update UI elements with user info
 */
export function updateUserUI() {
    // Update user name displays
    document.querySelectorAll('[data-auth-user-name]').forEach(el => {
        el.textContent = authState.user?.name || authState.user?.email || 'User';
    });

    // Update user avatar initials
    document.querySelectorAll('[data-auth-user-avatar]').forEach(el => {
        const name = authState.user?.name || authState.user?.email || 'U';
        el.textContent = name.charAt(0).toUpperCase();
    });

    // Update tenant name displays
    document.querySelectorAll('[data-auth-tenant-name]').forEach(el => {
        el.textContent = authState.tenant?.name || 'Select Property';
    });

    // Update tenant type
    document.querySelectorAll('[data-auth-tenant-type]').forEach(el => {
        el.textContent = authState.tenant?.type || 'Hotel';
    });

    // Show/hide elements based on role
    document.querySelectorAll('[data-auth-role]').forEach(el => {
        const allowedRoles = el.dataset.authRole.split(',').map(r => r.trim());
        const hasAccess = allowedRoles.some(r => r === authState.role || r === '*');
        el.style.display = hasAccess ? '' : 'none';
    });

    // Show/hide elements based on permission
    document.querySelectorAll('[data-auth-permission]').forEach(el => {
        const permission = el.dataset.authPermission;
        el.style.display = hasPermission(permission) ? '' : 'none';
    });

    // Show/hide elements based on feature
    document.querySelectorAll('[data-auth-feature]').forEach(el => {
        const feature = el.dataset.authFeature;
        el.style.display = hasFeature(feature) ? '' : 'none';
    });
}

/**
 * Initialize auth UI updates on auth change
 */
export function initAuthUI() {
    onAuthChange(() => {
        updateUserUI();
    });

    // Initial update
    updateUserUI();
}

// ==========================================================================
// Tenant Context (for public hotel websites)
// ==========================================================================

let publicTenantContext = null;

/**
 * Set public tenant context (from subdomain detection)
 * @param {Object} tenant - Tenant data
 */
export function setPublicTenantContext(tenant) {
    publicTenantContext = tenant;
}

/**
 * Get public tenant context
 * @returns {Object|null} Tenant context
 */
export function getPublicTenantContext() {
    return publicTenantContext;
}

/**
 * Get current tenant ID (from auth or public context)
 * @returns {string|null} Tenant ID
 */
export function getCurrentTenantId() {
    return authState.tenant?.id || publicTenantContext?.id || null;
}

// ==========================================================================
// Export
// ==========================================================================

const auth = {
    initAuth,
    getAuthState,
    onAuthChange,
    hasRole,
    isSuperadmin,
    isTenantOwner,
    isTenantAdmin,
    isClerk,
    hasTenantAdminAccess,
    hasPermission,
    hasFeature,
    getFeatureLimit,
    doLogin,
    doLogout,
    switchTenant,
    returnToSuperadmin,
    requireAuth,
    requireRole,
    requireTenantAdmin,
    requireSuperadmin,
    requireClerkOrHigher,
    updateUserUI,
    initAuthUI,
    setPublicTenantContext,
    getPublicTenantContext,
    getCurrentTenantId
};

export default auth;
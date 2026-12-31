/**
 * RoomRental - Input Validation Library
 * Shared validation helpers for API endpoints
 */

import { dbError } from './supabase.js';

/**
 * Validate UUID format
 * @param {string} value - Value to validate
 * @param {string} fieldName - Field name for error message
 * @returns {string} Validated UUID
 */
export function validateUUID(value, fieldName = 'id') {
    if (!/^[0-9a-f-]{36}$/i.test(value || '')) {
        throw dbError(`Invalid ${fieldName}`, 400);
    }
    return value;
}

/**
 * Validate slug format
 * @param {string} value - Slug to validate
 * @returns {string} Validated slug
 */
export function validateSlug(value) {
    if (!/^[a-z0-9-]+$/.test(value || '')) {
        throw dbError('Slug must be lowercase alphanumeric with hyphens only', 400);
    }
    if (value.length > 100) {
        throw dbError('Slug too long (max 100 chars)', 400);
    }
    return value;
}

/**
 * Validate email format
 * @param {string} value - Email to validate
 * @returns {string} Validated email
 */
export function validateEmail(value) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '')) {
        throw dbError('Invalid email format', 400);
    }
    return value;
}

/**
 * Validate URL format (http/https only)
 * @param {string} value - URL to validate
 * @param {boolean} required - Whether value is required
 * @returns {string|null} Validated URL or null
 */
export function validateUrl(value, required = false) {
    if (!value || value === '') {
        if (required) throw dbError('URL is required', 400);
        return null;
    }
    // Reject javascript:, data:, and other dangerous protocols
    if (/^(javascript|data|vbscript|file|ftp):/i.test(value)) {
        throw dbError('Invalid URL protocol', 400);
    }
    try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) {
            throw dbError('URL must use http or https protocol', 400);
        }
        return value;
    } catch {
        throw dbError('Invalid URL format', 400);
    }
}

/**
 * Validate positive integer
 * @param {number|string} value - Value to validate
 * @param {number} min - Minimum value
 * @param {number} max - Maximum value
 * @param {string} fieldName - Field name for error
 * @returns {number} Validated integer
 */
export function validatePositiveInt(value, min = 0, max = 2147483647, fieldName = 'value') {
    const num = parseInt(value);
    if (isNaN(num) || num < min || num > max) {
        throw dbError(`${fieldName} must be an integer between ${min} and ${max}`, 400);
    }
    return num;
}

/**
 * Validate positive number (float)
 * @param {number|string} value - Value to validate
 * @param {number} min - Minimum value
 * @param {number} max - Maximum value
 * @param {string} fieldName - Field name for error
 * @returns {number} Validated number
 */
export function validatePositiveNum(value, min = 0, max = 999999999.99, fieldName = 'value') {
    const num = parseFloat(value);
    if (isNaN(num) || num < min || num > max) {
        throw dbError(`${fieldName} must be a number between ${min} and ${max}`, 400);
    }
    return num;
}

/**
 * Validate enum value
 * @param {string} value - Value to validate
 * @param {string[]} allowed - Allowed values
 * @param {string} fieldName - Field name for error
 * @returns {string} Validated value
 */
export function validateEnum(value, allowed, fieldName = 'value') {
    if (!allowed.includes(value)) {
        throw dbError(`${fieldName} must be one of: ${allowed.join(', ')}`, 400);
    }
    return value;
}

/**
 * Validate date string (YYYY-MM-DD)
 * @param {string} value - Date string
 * @returns {string} Validated date string
 */
export function validateDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw dbError('Date must be in YYYY-MM-DD format', 400);
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) {
        throw dbError('Invalid date', 400);
    }
    return value;
}

/**
 * Validate time string (HH:MM or HH:MM:SS)
 * @param {string} value - Time string
 * @returns {string} Validated time string
 */
export function validateTime(value) {
    if (!/^\d{2}:\d{2}(:\d{2})?$/.test(value)) {
        throw dbError('Time must be in HH:MM or HH:MM:SS format', 400);
    }
    const [hours, minutes] = value.split(':').map(Number);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
        throw dbError('Invalid time', 400);
    }
    return value;
}

/**
 * Validate JSON object
 * @param {any} value - Value to validate
 * @param {boolean} required - Whether value is required
 * @returns {object|null} Validated object or null
 */
export function validateJsonObject(value, required = false) {
    if (value === undefined || value === null || value === '') {
        if (required) throw dbError('JSON object is required', 400);
        return null;
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
        throw dbError('Value must be a JSON object', 400);
    }
    return value;
}

/**
 * Validate array of strings
 * @param {any} value - Value to validate
 * @param {boolean} required - Whether value is required
 * @param {number} maxLength - Max array length
 * @returns {string[]} Validated array
 */
export function validateStringArray(value, required = false, maxLength = 100) {
    if (!value || value.length === 0) {
        if (required) throw dbError('Array is required', 400);
        return [];
    }
    if (!Array.isArray(value)) {
        throw dbError('Value must be an array', 400);
    }
    if (value.length > maxLength) {
        throw dbError(`Array too long (max ${maxLength})`, 400);
    }
    for (const item of value) {
        if (typeof item !== 'string') {
            throw dbError('Array items must be strings', 400);
        }
    }
    return value;
}

/**
 * Validate property type
 * @param {string} value - Property type
 * @returns {string} Validated property type
 */
export function validatePropertyType(value) {
    const allowed = ['hotel', 'residency', 'resort', 'guesthouse', 'serviced_apartments'];
    return validateEnum(value, allowed, 'property_type');
}

/**
 * Validate property status
 * @param {string} value - Status value
 * @returns {string} Validated status
 */
export function validatePropertyStatus(value) {
    const allowed = ['active', 'inactive', 'maintenance'];
    return validateEnum(value, allowed, 'status');
}

/**
 * Validate room status
 * @param {string} value - Status value
 * @returns {string} Validated status
 */
export function validateRoomStatus(value) {
    const allowed = ['available', 'maintenance', 'blocked', 'unavailable'];
    return validateEnum(value, allowed, 'room_status');
}

/**
 * Validate room type status
 * @param {string} value - Status value
 * @returns {string} Validated status
 */
export function validateRoomTypeStatus(value) {
    const allowed = ['active', 'inactive'];
    return validateEnum(value, allowed, 'room_type_status');
}

/**
 * Validate amenity category status
 * @param {string} value - Status value
 * @returns {string} Validated status
 */
export function validateAmenityCategoryStatus(value) {
    const allowed = ['active', 'inactive'];
    return validateEnum(value, allowed, 'amenity_category_status');
}

/**
 * Validate amenity status
 * @param {string} value - Status value
 * @returns {string} Validated status
 */
export function validateAmenityStatus(value) {
    const allowed = ['active', 'inactive'];
    return validateEnum(value, allowed, 'amenity_status');
}

/**
 * Validate booking status
 * @param {string} value - Status value
 * @returns {string} Validated status
 */
export function validateBookingStatus(value) {
    const allowed = ['inquiry', 'hold', 'pending', 'confirmed', 'cancelled', 'no_show', 'checked_in', 'checked_out'];
    return validateEnum(value, allowed, 'booking_status');
}

/**
 * Validate payment status
 * @param {string} value - Status value
 * @returns {string} Validated status
 */
export function validatePaymentStatus(value) {
    const allowed = ['unpaid', 'pay_at_hotel', 'partial', 'paid', 'refunded', 'partial_refund'];
    return validateEnum(value, allowed, 'payment_status');
}

/**
 * Validate tenant status
 * @param {string} value - Status value
 * @returns {string} Validated status
 */
export function validateTenantStatus(value) {
    const allowed = ['active', 'suspended', 'cancelled', 'trial'];
    return validateEnum(value, allowed, 'tenant_status');
}

/**
 * Validate role
 * @param {string} value - Role value
 * @returns {string} Validated role
 */
export function validateRole(value) {
    const allowed = ['owner', 'admin', 'clerk'];
    return validateEnum(value, allowed, 'role');
}

/**
 * Sanitize string input (trim, limit length)
 * @param {string} value - String to sanitize
 * @param {number} maxLength - Maximum length
 * @returns {string} Sanitized string
 */
export function sanitizeString(value, maxLength = 1000) {
    if (!value) return '';
    return String(value).trim().slice(0, maxLength);
}

/**
 * Generate slug from string
 * @param {string} str - String to slugify
 * @returns {string} Slug
 */
export function generateSlug(str) {
    if (!str) return '';
    return String(str)
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 100);
}

/**
 * Validate price
 * @param {number|string} value - Price value
 * @returns {number} Validated price
 */
export function validatePrice(value) {
    const num = parseFloat(value);
    if (isNaN(num) || num < 0 || num > 999999999.99) {
        throw dbError('Price must be a positive number', 400);
    }
    return Math.round(num * 100) / 100; // 2 decimal places
}

/**
 * Validate latitude
 * @param {number|string} value - Latitude
 * @returns {number} Validated latitude
 */
export function validateLatitude(value) {
    const num = parseFloat(value);
    if (isNaN(num) || num < -90 || num > 90) {
        throw dbError('Latitude must be between -90 and 90', 400);
    }
    return num;
}

/**
 * Validate longitude
 * @param {number|string} value - Longitude
 * @returns {number} Validated longitude
 */
export function validateLongitude(value) {
    const num = parseFloat(value);
    if (isNaN(num) || num < -180 || num > 180) {
        throw dbError('Longitude must be between -180 and 180', 400);
    }
    return num;
}

/**
 * Validate JSON array of URLs
 * @param {any} value - Value to validate
 * @returns {string[]} Validated array of URLs
 */
export function validateImageUrls(value) {
    if (!value) return [];
    if (!Array.isArray(value)) throw dbError('Images must be an array', 400);
    if (value.length > 20) throw dbError('Too many images (max 20)', 400);
    for (const url of value) {
        validateUrl(url, true);
    }
    return value;
}

/**
 * Validate bed configuration
 * @param {string} value - Bed configuration
 * @returns {string} Validated bed configuration
 */
export function validateBedConfiguration(value) {
    if (!value) return '';
    return sanitizeString(value, 200);
}

/**
 * Validate policies JSON
 * @param {any} value - Policies object
 * @returns {object} Validated policies
 */
export function validatePolicies(value) {
    if (!value) return {};
    if (typeof value !== 'object' || Array.isArray(value)) {
        throw dbError('Policies must be a JSON object', 400);
    }
    // Check for known policy keys
    const allowedKeys = [
        'check_in', 'check_out', 'cancellation', 'children', 'pets',
        'smoking', 'events', 'quiet_hours', 'payment', 'damage'
    ];
    for (const key of Object.keys(value)) {
        if (!allowedKeys.includes(key)) {
            // Allow custom keys but warn
        }
    }
    return value;
}
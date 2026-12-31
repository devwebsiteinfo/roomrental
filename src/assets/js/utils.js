/**
 * RoomRental - Utility Functions
 * Shared utilities for public and admin areas
 */

// ==========================================================================
// HTML Escaping (XSS Prevention)
// ==========================================================================

/**
 * Escape HTML special characters to prevent XSS
 * @param {string} str - String to escape
 * @returns {string} Escaped string
 */
export function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * Escape for HTML attribute context
 * @param {string} str - String to escape
 * @returns {string} Escaped string
 */
export function escAttr(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Escape for URL context
 * @param {string} str - String to escape
 * @returns {string} Escaped string
 */
export function escUrl(str) {
    if (str === null || str === undefined) return '';
    return encodeURIComponent(String(str));
}

// ==========================================================================
// Date & Time Formatting
// ==========================================================================

/**
 * Format date as YYYY-MM-DD
 * @param {Date|string|number} date - Date to format
 * @returns {string} Formatted date
 */
export function formatDate(date) {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
}

/**
 * Format date as DD/MM/YYYY
 * @param {Date|string|number} date - Date to format
 * @returns {string} Formatted date
 */
export function formatDateUK(date) {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB');
}

/**
 * Format date as MMM DD, YYYY
 * @param {Date|string|number} date - Date to format
 * @returns {string} Formatted date
 */
export function formatDateLong(date) {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Format datetime for display
 * @param {Date|string|number} date - Date to format
 * @returns {string} Formatted datetime
 */
export function formatDateTime(date) {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

/**
 * Get relative time string (e.g., "2 hours ago")
 * @param {Date|string|number} date - Date to compare
 * @returns {string} Relative time string
 */
export function timeAgo(date) {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;
    return formatDateUK(d);
}

// ==========================================================================
// Number & Currency Formatting
// ==========================================================================

/**
 * Format number with Indian numbering system (lakhs, crores)
 * @param {number} num - Number to format
 * @param {number} decimals - Decimal places
 * @returns {string} Formatted number
 */
export function formatNumber(num, decimals = 0) {
    if (num === null || num === undefined || isNaN(num)) return '';
    return new Intl.NumberFormat('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    }).format(num);
}

/**
 * Format currency in INR
 * @param {number} amount - Amount to format
 * @param {string} currency - Currency code (default: INR)
 * @returns {string} Formatted currency
 */
export function formatCurrency(amount, currency = 'INR') {
    if (amount === null || amount === undefined || isNaN(amount)) return '';
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
}

/**
 * Parse currency string to number
 * @param {string} str - Currency string
 * @returns {number} Parsed number
 */
export function parseCurrency(str) {
    if (!str) return 0;
    return parseFloat(String(str).replace(/[^\d.-]/g, '')) || 0;
}

// ==========================================================================
// String Utilities
// ==========================================================================

/**
 * Generate slug from string
 * @param {string} str - String to slugify
 * @returns {string} Slugified string
 */
export function slugify(str) {
    if (!str) return '';
    return String(str)
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/**
 * Truncate string with ellipsis
 * @param {string} str - String to truncate
 * @param {number} length - Max length
 * @returns {string} Truncated string
 */
export function truncate(str, length = 100) {
    if (!str) return '';
    if (str.length <= length) return str;
    return str.slice(0, length).trim() + '...';
}

/**
 * Capitalize first letter of each word
 * @param {string} str - String to capitalize
 * @returns {string} Capitalized string
 */
export function capitalize(str) {
    if (!str) return '';
    return String(str).replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Generate random ID
 * @param {number} length - Length of ID
 * @returns {string} Random ID
 */
export function generateId(length = 8) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// ==========================================================================
// DOM Utilities
// ==========================================================================

/**
 * Create element from HTML string
 * @param {string} html - HTML string
 * @returns {HTMLElement} Created element
 */
export function createElement(html) {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstElementChild;
}

/**
 * Remove all children from element
 * @param {HTMLElement} element - Parent element
 */
export function empty(element) {
    while (element.firstChild) {
        element.removeChild(element.firstChild);
    }
}

/**
 * Debounce function
 * @param {Function} fn - Function to debounce
 * @param {number} delay - Delay in ms
 * @returns {Function} Debounced function
 */
export function debounce(fn, delay = 300) {
    let timeoutId;
    return (...args) => {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => fn(...args), delay);
    };
}

/**
 * Throttle function
 * @param {Function} fn - Function to throttle
 * @param {number} limit - Limit in ms
 * @returns {Function} Throttled function
 */
export function throttle(fn, limit = 300) {
    let inThrottle;
    return (...args) => {
        if (!inThrottle) {
            fn(...args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

// ==========================================================================
// Toast Notifications
// ==========================================================================

/**
 * Show toast notification
 * @param {Object} options - Toast options
 * @param {string} options.type - 'success' | 'error' | 'warning' | 'info'
 * @param {string} options.title - Toast title
 * @param {string} options.message - Toast message
 * @param {number} options.delay - Auto-dismiss delay in ms (default: 5000)
 */
export function showToast({ type = 'info', title = 'Notification', message = '', delay = 5000 }) {
    const container = document.getElementById('toastContainer');
    const template = document.getElementById('toastTemplate');
    if (!container || !template) return;

    const toastEl = template.querySelector('.toast').cloneNode(true);
    const iconEl = toastEl.querySelector('#toastIcon');
    const titleEl = toastEl.querySelector('#toastTitle');
    const messageEl = toastEl.querySelector('#toastMessage');
    const timeEl = toastEl.querySelector('#toastTime');

    // Set icon based on type
    const icons = {
        success: 'bi-check-circle-fill text-success',
        error: 'bi-x-circle-fill text-danger',
        warning: 'bi-exclamation-triangle-fill text-warning',
        info: 'bi-info-circle-fill text-primary'
    };
    iconEl.className = `bi ${icons[type] || icons.info} me-2`;

    titleEl.textContent = title;
    messageEl.textContent = message;
    timeEl.textContent = 'just now';

    container.appendChild(toastEl);

    const toast = new bootstrap.Toast(toastEl, { delay });
    toast.show();

    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
}

/**
 * Show success toast
 * @param {string} title - Title
 * @param {string} message - Message
 * @param {number} delay - Delay
 */
export function showSuccess(title, message, delay) {
    showToast({ type: 'success', title, message, delay });
}

/**
 * Show error toast
 * @param {string} title - Title
 * @param {string} message - Message
 * @param {number} delay - Delay
 */
export function showError(title, message, delay) {
    showToast({ type: 'error', title, message, delay: delay || 8000 });
}

/**
 * Show warning toast
 * @param {string} title - Title
 * @param {string} message - Message
 * @param {number} delay - Delay
 */
export function showWarning(title, message, delay) {
    showToast({ type: 'warning', title, message, delay });
}

/**
 * Show info toast
 * @param {string} title - Title
 * @param {string} message - Message
 * @param {number} delay - Delay
 */
export function showInfo(title, message, delay) {
    showToast({ type: 'info', title, message, delay });
}

// ==========================================================================
// Confirmation Modal
// ==========================================================================

let confirmResolve = null;

/**
 * Show confirmation modal
 * @param {string} message - Confirmation message
 * @param {string} title - Modal title
 * @returns {Promise<boolean>} Resolves to true if confirmed
 */
export function confirmAction(message, title = 'Confirm Action') {
    return new Promise((resolve) => {
        const modalEl = document.getElementById('confirmModal');
        if (!modalEl) {
            resolve(false);
            return;
        }

        const messageEl = modalEl.querySelector('#confirmMessage');
        const titleEl = modalEl.querySelector('#confirmModalLabel');
        const confirmBtn = modalEl.querySelector('#confirmBtn');

        messageEl.textContent = message;
        titleEl.innerHTML = `<i class="bi bi-question-circle text-warning me-2"></i>${esc(title)}`;

        const modal = new bootstrap.Modal(modalEl);
        modal.show();

        const cleanup = () => {
            confirmBtn.removeEventListener('click', onConfirm);
            modalEl.removeEventListener('hidden.bs.modal', onHide);
            resolve(false);
        };

        const onConfirm = () => {
            modal.hide();
            confirmResolve = null;
            resolve(true);
        };

        const onHide = () => cleanup();

        confirmBtn.addEventListener('click', onConfirm, { once: true });
        modalEl.addEventListener('hidden.bs.modal', onHide, { once: true });
    });
}

// ==========================================================================
// Loading States
// ==========================================================================

/**
 * Show loading state on button
 * @param {HTMLButtonElement} btn - Button element
 * @param {string} loadingText - Text to show while loading
 */
export function setButtonLoading(btn, loadingText = 'Loading...') {
    if (!btn) return;
    btn.disabled = true;
    btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>${esc(loadingText)}`;
}

/**
 * Reset button from loading state
 * @param {HTMLButtonElement} btn - Button element
 */
export function resetButtonLoading(btn) {
    if (!btn) return;
    btn.disabled = false;
    if (btn.dataset.originalText) {
        btn.innerHTML = btn.dataset.originalText;
        delete btn.dataset.originalText;
    }
}

/**
 * Show skeleton loaders in container
 * @param {HTMLElement} container - Container element
 * @param {number} count - Number of skeletons
 * @param {string} className - Additional class for skeleton
 */
export function showSkeletons(container, count = 5, className = '') {
    if (!container) return;
    container.innerHTML = Array(count).fill(0).map(() =>
        `<div class="skeleton ${className}" style="height: 100px;"></div>`
    ).join('');
}

// ==========================================================================
// Form Utilities
// ==========================================================================

/**
 * Serialize form to object
 * @param {HTMLFormElement} form - Form element
 * @returns {Object} Form data object
 */
export function serializeForm(form) {
    const data = {};
    const formData = new FormData(form);
    for (const [key, value] of formData.entries()) {
        if (data[key]) {
            if (!Array.isArray(data[key])) data[key] = [data[key]];
            data[key].push(value);
        } else {
            data[key] = value;
        }
    }
    return data;
}

/**
 * Populate form from object
 * @param {HTMLFormElement} form - Form element
 * @param {Object} data - Data object
 */
export function populateForm(form, data) {
    if (!form || !data) return;
    for (const [key, value] of Object.entries(data)) {
        const field = form.querySelector(`[name="${key}"]`);
        if (!field) continue;

        if (field.type === 'checkbox') {
            field.checked = value === '1' || value === true || value === 'true';
        } else if (field.type === 'radio') {
            const radio = form.querySelector(`[name="${key}"][value="${value}"]`);
            if (radio) radio.checked = true;
        } else if (field.tagName === 'SELECT' && field.multiple) {
            Array.from(field.options).forEach(opt => {
                opt.selected = Array.isArray(value) && value.includes(opt.value);
            });
        } else {
            field.value = value === null || value === undefined ? '' : value;
        }
    }
}

/**
 * Clear form
 * @param {HTMLFormElement} form - Form element
 */
export function clearForm(form) {
    if (!form) return;
    form.reset();
    form.querySelectorAll('.is-invalid, .is-valid').forEach(el => {
        el.classList.remove('is-invalid', 'is-valid');
    });
    form.querySelectorAll('.invalid-feedback').forEach(el => el.remove());
}

/**
 * Show field error
 * @param {HTMLFormElement} form - Form element
 * @param {string} fieldName - Field name
 * @param {string} message - Error message
 */
export function showFieldError(form, fieldName, message) {
    const field = form.querySelector(`[name="${fieldName}"]`);
    if (!field) return;
    field.classList.add('is-invalid');
    let feedback = field.parentNode.querySelector('.invalid-feedback');
    if (!feedback) {
        feedback = document.createElement('div');
        feedback.className = 'invalid-feedback';
        field.parentNode.appendChild(feedback);
    }
    feedback.textContent = message;
}

/**
 * Clear field errors
 * @param {HTMLFormElement} form - Form element
 */
export function clearFieldErrors(form) {
    if (!form) return;
    form.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
    form.querySelectorAll('.invalid-feedback').forEach(el => el.remove());
}

// ==========================================================================
// URL Utilities
// ==========================================================================

/**
 * Get query parameter from URL
 * @param {string} name - Parameter name
 * @param {string} url - URL to parse (default: current)
 * @returns {string|null} Parameter value
 */
export function getQueryParam(name, url = window.location.href) {
    const params = new URLSearchParams(new URL(url).search);
    return params.get(name);
}

/**
 * Set query parameter
 * @param {string} name - Parameter name
 * @param {string} value - Parameter value
 * @param {boolean} replace - Replace history entry (default: false)
 */
export function setQueryParam(name, value, replace = false) {
    const url = new URL(window.location.href);
    if (value === null || value === '') {
        url.searchParams.delete(name);
    } else {
        url.searchParams.set(name, value);
    }
    if (replace) {
        history.replaceState({}, '', url);
    } else {
        history.pushState({}, '', url);
    }
}

/**
 * Get all query params as object
 * @returns {Object} Query params
 */
export function getQueryParams() {
    const params = {};
    new URLSearchParams(window.location.search).forEach((value, key) => {
        params[key] = value;
    });
    return params;
}

// ==========================================================================
// Local Storage Helpers
// ==========================================================================

/**
 * Get item from localStorage with JSON parsing
 * @param {string} key - Storage key
 * @param {*} defaultValue - Default value
 * @returns {*} Parsed value or default
 */
export function getStorage(key, defaultValue = null) {
    try {
        const item = localStorage.getItem(key);
        return item ? JSON.parse(item) : defaultValue;
    } catch {
        return defaultValue;
    }
}

/**
 * Set item in localStorage with JSON stringify
 * @param {string} key - Storage key
 * @param {*} value - Value to store
 */
export function setStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore quota exceeded errors
    }
}

/**
 * Remove item from localStorage
 * @param {string} key - Storage key
 */
export function removeStorage(key) {
    try {
        localStorage.removeItem(key);
    } catch {
        // Ignore
    }
}

// ==========================================================================
// Export all utilities as default object
// ==========================================================================

const utils = {
    esc,
    escAttr,
    escUrl,
    formatDate,
    formatDateUK,
    formatDateLong,
    formatDateTime,
    timeAgo,
    formatNumber,
    formatCurrency,
    parseCurrency,
    slugify,
    truncate,
    capitalize,
    generateId,
    createElement,
    empty,
    debounce,
    throttle,
    showToast,
    showSuccess,
    showError,
    showWarning,
    showInfo,
    confirmAction,
    setButtonLoading,
    resetButtonLoading,
    showSkeletons,
    serializeForm,
    populateForm,
    clearForm,
    showFieldError,
    clearFieldErrors,
    getQueryParam,
    setQueryParam,
    getQueryParams,
    getStorage,
    setStorage,
    removeStorage
};

export default utils;
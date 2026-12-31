/**
 * RoomRental - Booking Logic
 * Client-side booking form handling and validation
 */

import api from './api-client.js';
import { showError, showSuccess, formatCurrency, formatDate } from './utils.js';

// ==========================================================================
// Booking Form State
// ==========================================================================

let bookingState = {
    propertyId: null,
    roomTypeId: null,
    checkIn: null,
    checkOut: null,
    adults: 1,
    children: 0,
    infants: 0,
    rooms: 1,
    holdId: null,
    guestData: {}
};

/**
 * Initialize booking form
 * @param {Object} options - Initial options
 */
export function initBookingForm(options = {}) {
    bookingState = { ...bookingState, ...options };

    // Handle hold parameter from URL (from availability search redirect)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('hold')) {
        bookingState.holdId = urlParams.get('hold');
    }

    setupDatePickers();
    setupGuestCounter();
    setupFormValidation();
}

/**
 * Setup date pickers with min/max constraints
 */
function setupDatePickers() {
    const checkInEl = document.getElementById('checkIn');
    const checkOutEl = document.getElementById('checkOut');

    if (!checkInEl || !checkOutEl) return;

    const today = new Date().toISOString().split('T')[0];
    checkInEl.min = today;
    checkOutEl.min = today;

    checkInEl.addEventListener('change', () => {
        const checkIn = checkInEl.value;
        if (checkIn) {
            checkOutEl.min = checkIn;
            if (checkOutEl.value && checkOutEl.value <= checkIn) {
                const nextDay = new Date(checkIn);
                nextDay.setDate(nextDay.getDate() + 1);
                checkOutEl.value = nextDay.toISOString().split('T')[0];
            }
            updateNights();
        }
    });

    checkOutEl.addEventListener('change', updateNights);
}

/**
 * Update nights display
 */
function updateNights() {
    const checkInEl = document.getElementById('checkIn');
    const checkOutEl = document.getElementById('checkOut');
    const nightsEl = document.getElementById('nightsCount');
    const nightsDisplayEl = document.getElementById('nightsDisplay');

    if (!checkInEl || !checkOutEl) return;

    const checkIn = checkInEl.value;
    const checkOut = checkOutEl.value;

    if (checkIn && checkOut) {
        const diff = (new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24);
        bookingState.checkIn = checkIn;
        bookingState.checkOut = checkOut;

        if (nightsEl) nightsEl.textContent = diff;
        if (nightsDisplayEl) nightsDisplayEl.textContent = `${diff} night${diff !== 1 ? 's' : ''}`;
    }
}

/**
 * Setup guest counter buttons
 */
function setupGuestCounter() {
    document.querySelectorAll('[data-guest-counter]').forEach(counter => {
        const type = counter.dataset.guestCounter; // adults, children, infants, rooms
        const decrementBtn = counter.querySelector('[data-decrement]');
        const incrementBtn = counter.querySelector('[data-increment]');
        const valueEl = counter.querySelector('[data-value]');
        const inputEl = counter.querySelector('input[type="hidden"]');

        const updateValue = (delta) => {
            let current = parseInt(valueEl.textContent) || 0;
            const min = type === 'adults' ? 1 : 0;
            const max = type === 'rooms' ? 5 : (type === 'adults' ? 10 : 5);
            current = Math.max(min, Math.min(max, current + delta));
            valueEl.textContent = current;
            if (inputEl) inputEl.value = current;
            bookingState[type] = current;
        };

        decrementBtn?.addEventListener('click', () => updateValue(-1));
        incrementBtn?.addEventListener('click', () => updateValue(1));
    });
}

/**
 * Setup form validation
 */
function setupFormValidation() {
    const form = document.getElementById('bookingForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (await validateBookingForm(form)) {
            await submitBooking(form);
        }
    });
}

/**
 * Validate booking form
 * @param {HTMLFormElement} form - Form element
 * @returns {Promise<boolean>} True if valid
 */
async function validateBookingForm(form) {
    const checkIn = form.checkIn?.value;
    const checkOut = form.checkOut?.value;
    const guestName = form.guestName?.value?.trim();
    const guestEmail = form.guestEmail?.value?.trim();
    const guestPhone = form.guestPhone?.value?.trim();

    if (!checkIn || !checkOut) {
        showError('Missing Dates', 'Please select check-in and check-out dates');
        return false;
    }

    if (new Date(checkOut) <= new Date(checkIn)) {
        showError('Invalid Dates', 'Check-out must be after check-in');
        return false;
    }

    if (!guestName) {
        showError('Missing Name', 'Please enter guest name');
        form.guestName?.focus();
        return false;
    }

    if (!guestEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
        showError('Invalid Email', 'Please enter a valid email address');
        form.guestEmail?.focus();
        return false;
    }

    if (!guestPhone || guestPhone.length < 10) {
        showError('Invalid Phone', 'Please enter a valid phone number');
        form.guestPhone?.focus();
        return false;
    }

    bookingState.guestData = {
        name: guestName,
        email: guestEmail,
        phone: guestPhone,
        country: form.guestCountry?.value || '',
        specialRequests: form.specialRequests?.value?.trim() || ''
    };

    return true;
}

/**
 * Submit booking (confirm hold or create new booking)
 * @param {HTMLFormElement} form - Form element
 */
async function submitBooking(form) {
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
        let result;

        if (bookingState.holdId) {
            // Confirm existing hold
            result = await api.public.confirmBooking(bookingState.holdId, {
                guest: bookingState.guestData
            });
        } else {
            // Create new booking (direct booking without hold)
            const bookingData = {
                property_id: bookingState.propertyId,
                room_type_id: bookingState.roomTypeId,
                check_in: bookingState.checkIn,
                check_out: bookingState.checkOut,
                adults: bookingState.adults,
                children: bookingState.children,
                infants: bookingState.infants,
                rooms: bookingState.rooms,
                guest: bookingState.guestData
            };
            result = await api.public.createBooking(bookingData);
        }

        if (result?.booking?.booking_reference) {
            showSuccess('Booking Confirmed!', `Your booking reference is ${result.booking.booking_reference}`);
            // Redirect to confirmation page with booking reference
            window.location.href = `/booking/confirmation?ref=${result.booking.booking_reference}`;
        } else if (result?.hold_id) {
            // New hold created (direct booking without prior hold)
            showSuccess('Room Held!', `Your room is held for ${result.hold_expires_minutes} minutes. Please complete your booking.`);
            window.location.href = `/booking?hold=${result.hold_id}`;
        } else {
            throw new Error(result?.message || 'Booking failed');
        }
    } catch (error) {
        showError('Booking Failed', error.message);
    } finally {
        const submitBtn = document.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = false;
    }
}

/**
 * Confirm booking from hold
 * @param {string} holdId - Hold ID
 * @param {Object} confirmData - Additional confirmation data
 */
export async function confirmBooking(holdId, confirmData = {}) {
    try {
        const result = await api.public.confirmBooking(holdId, confirmData);
        if (result?.booking) {
            showSuccess('Booking Confirmed!', `Your booking reference is ${result.booking.booking_reference}`);
            // Redirect to confirmation page with booking reference
            window.location.href = `/booking/confirmation?ref=${result.booking.booking_reference}`;
        } else {
            throw new Error(result?.message || 'Confirmation failed');
        }
    } catch (error) {
        showError('Confirmation Failed', error.message);
    }
}

/**
 * Get booking details for confirmation page
 * @param {string} reference - Booking reference
 */
export async function loadBookingConfirmation(reference) {
    try {
        const booking = await api.public.getBooking(reference);
        renderBookingConfirmation(booking);
    } catch (error) {
        showError('Error', 'Failed to load booking details');
    }
}

/**
 * Render booking confirmation
 * @param {Object} booking - Booking data
 */
function renderBookingConfirmation(booking) {
    const container = document.getElementById('bookingConfirmation');
    if (!container) return;

    container.innerHTML = `
        <div class="confirmation-card">
            <div class="confirmation-icon">
                <i class="bi bi-check-circle-fill"></i>
            </div>
            <h2 class="confirmation-title">Booking Confirmed!</h2>
            <div class="confirmation-reference">${esc(booking.booking_reference)}</div>

            <div class="confirmation-details">
                <div class="confirmation-detail-row">
                    <span class="confirmation-detail-label">Property</span>
                    <span class="confirmation-detail-value">${esc(booking.property_name)}</span>
                </div>
                <div class="confirmation-detail-row">
                    <span class="confirmation-detail-label">Room Type</span>
                    <span class="confirmation-detail-value">${esc(booking.room_type_name)}</span>
                </div>
                <div class="confirmation-detail-row">
                    <span class="confirmation-detail-label">Check-in</span>
                    <span class="confirmation-detail-value">${formatDate(booking.check_in)}</span>
                </div>
                <div class="confirmation-detail-row">
                    <span class="confirmation-detail-label">Check-out</span>
                    <span class="confirmation-detail-value">${formatDate(booking.check_out)}</span>
                </div>
                <div class="confirmation-detail-row">
                    <span class="confirmation-detail-label">Guests</span>
                    <span class="confirmation-detail-value">${booking.adults} Adult${booking.adults !== 1 ? 's' : ''}${booking.children ? `, ${booking.children} Child${booking.children !== 1 ? 'ren' : ''}` : ''}${booking.infants ? `, ${booking.infants} Infant${booking.infants !== 1 ? 's' : ''}` : ''}</span>
                </div>
                <div class="confirmation-detail-row">
                    <span class="confirmation-detail-label">Total</span>
                    <span class="confirmation-detail-value">${formatCurrency(booking.total_amount, booking.currency)}</span>
                </div>
            </div>

            <div class="alert alert-info mt-4">
                <i class="bi bi-info-circle me-2"></i>
                <strong>Next Steps:</strong> A confirmation email has been sent to ${esc(booking.guest_email)}. Please bring a valid ID for check-in.
            </div>

            <a href="/" class="btn btn-primary mt-3">Back to Home</a>
        </div>
    `;
}

// ==========================================================================
// Utility
// ==========================================================================

import { esc } from './utils.js';

export default {
    initBookingForm,
    confirmBooking,
    loadBookingConfirmation
};
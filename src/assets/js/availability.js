/**
 * RoomRental - Availability Search
 * Client-side availability search form and results handling
 */

import api from './api-client.js';
import { showError, showSuccess, formatCurrency, formatDate, esc, debounce } from './utils.js';

// ==========================================================================
// Availability Search State
// ==========================================================================

let availabilityState = {
    propertyId: null,
    checkIn: null,
    checkOut: null,
    adults: 1,
    children: 0,
    infants: 0,
    rooms: 1,
    results: [],
    filters: {
        roomTypes: [],
        priceRange: [0, 100000],
        amenities: [],
        sortBy: 'price_asc'
    }
};

/**
 * Initialize availability search
 * @param {Object} options - Initial options
 */
export function initAvailabilitySearch(options = {}) {
    availabilityState = { ...availabilityState, ...options };
    setupSearchForm();
    setupFilters();
    setupSort();
}

/**
 * Setup search form
 */
function setupSearchForm() {
    const form = document.getElementById('availabilitySearchForm');
    if (!form) return;

    // Set minimum dates
    const today = new Date().toISOString().split('T')[0];
    const checkInEl = form.checkIn;
    const checkOutEl = form.checkOut;

    if (checkInEl) checkInEl.min = today;
    if (checkOutEl) checkOutEl.min = today;

    // Sync dates
    checkInEl?.addEventListener('change', () => {
        if (checkOutEl) {
            checkOutEl.min = checkInEl.value;
            if (checkOutEl.value && checkOutEl.value <= checkInEl.value) {
                const nextDay = new Date(checkInEl.value);
                nextDay.setDate(nextDay.getDate() + 1);
                checkOutEl.value = nextDay.toISOString().split('T')[0];
            }
        }
    });

    // Guest counter
    setupGuestCounter(form);

    // Form submit
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await performSearch();
    });

    // URL params support
    loadFromUrlParams();
}

/**
 * Setup guest counter in form
 */
function setupGuestCounter(form) {
    form.querySelectorAll('[data-guest-counter]').forEach(counter => {
        const counterType = counter.dataset.guestCounter;
        const decrementBtn = counter.querySelector('[data-decrement]');
        const incrementBtn = counter.querySelector('[data-increment]');
        const valueEl = counter.querySelector('[data-value]');
        const inputEl = counter.querySelector('input[type="hidden"]');

        const updateValue = (delta) => {
            let current = parseInt(valueEl.textContent) || 0;
            const min = counterType === 'adults' ? 1 : 0;
            const max = counterType === 'rooms' ? 5 : (counterType === 'adults' ? 10 : 5);
            current = Math.max(min, Math.min(max, current + delta));
            valueEl.textContent = current;
            if (inputEl) inputEl.value = current;
            availabilityState[counterType] = current;
        };

        decrementBtn?.addEventListener('click', () => updateValue(-1));
        incrementBtn?.addEventListener('click', () => updateValue(1));
    });
}

/**
 * Load search params from URL
 */
function loadFromUrlParams() {
    const params = new URLSearchParams(window.location.search);
    const form = document.getElementById('availabilitySearchForm');
    if (!form) return;

    const mapping = {
        checkIn: 'check_in',
        checkOut: 'check_out',
        adults: 'adults',
        children: 'children',
        infants: 'infants',
        rooms: 'rooms'
    };

    Object.entries(mapping).forEach(([stateKey, paramKey]) => {
        const value = params.get(paramKey);
        if (value) {
            const input = form[stateKey];
            if (input) {
                if (input.type === 'hidden') {
                    input.value = value;
                    const valueEl = input.parentElement?.querySelector('[data-value]');
                    if (valueEl) valueEl.textContent = value;
                } else {
                    input.value = value;
                }
                availabilityState[stateKey] = value;
            }
        }
    });

    // Auto-search if dates in URL
    if (params.get('check_in') && params.get('check_out')) {
        performSearch();
    }
}

/**
 * Update URL with search params
 */
function updateUrlParams() {
    const params = new URLSearchParams();
    Object.entries({
        check_in: availabilityState.checkIn,
        check_out: availabilityState.checkOut,
        adults: availabilityState.adults,
        children: availabilityState.children,
        infants: availabilityState.infants,
        rooms: availabilityState.rooms
    }).forEach(([key, value]) => {
        if (value) params.set(key, value);
    });

    const url = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState({}, '', url);
}

/**
 * Perform availability search
 */
async function performSearch() {
    const form = document.getElementById('availabilitySearchForm');
    if (!form) return;

    availabilityState.checkIn = form.checkIn?.value;
    availabilityState.checkOut = form.checkOut?.value;
    availabilityState.adults = parseInt(form.adults?.value) || 1;
    availabilityState.children = parseInt(form.children?.value) || 0;
    availabilityState.infants = parseInt(form.infants?.value) || 0;
    availabilityState.rooms = parseInt(form.rooms?.value) || 1;

    if (!availabilityState.checkIn || !availabilityState.checkOut) {
        showError('Missing Dates', 'Please select both check-in and check-out dates');
        return;
    }

    if (new Date(availabilityState.checkOut) <= new Date(availabilityState.checkIn)) {
        showError('Invalid Dates', 'Check-out must be after check-in');
        return;
    }

    updateUrlParams();
    await loadResults();
}

/**
 * Load search results
 */
async function loadResults() {
    const container = document.getElementById('availabilityResults');
    const loadingEl = document.getElementById('resultsLoading');
    const emptyEl = document.getElementById('resultsEmpty');

    if (loadingEl) loadingEl.style.display = 'block';
    if (container) container.style.display = 'none';
    if (emptyEl) emptyEl.style.display = 'none';

    try {
        const searchParams = {
            property_id: availabilityState.propertyId,
            check_in: availabilityState.checkIn,
            check_out: availabilityState.checkOut,
            adults: availabilityState.adults,
            children: availabilityState.children,
            infants: availabilityState.infants,
            rooms: availabilityState.rooms,
            ...availabilityState.filters
        };

        const result = await api.public.searchAvailability(searchParams);
        availabilityState.results = result?.room_types || [];

        renderResults(result);
    } catch (error) {
        showError('Search Failed', error.message);
        if (emptyEl) emptyEl.style.display = 'block';
    } finally {
        if (loadingEl) loadingEl.style.display = 'none';
    }
}

/**
 * Render search results
 * @param {Object} result - Search result data
 */
function renderResults(result) {
    const container = document.getElementById('availabilityResults');
    const emptyEl = document.getElementById('resultsEmpty');
    const countEl = document.getElementById('resultsCount');

    if (!container) return;

    const roomTypes = result?.room_types || [];

    if (countEl) {
        countEl.textContent = `${roomTypes.length} room type${roomTypes.length !== 1 ? 's' : ''} available`;
    }

    if (roomTypes.length === 0) {
        container.style.display = 'none';
        if (emptyEl) emptyEl.style.display = 'block';
        return;
    }

    container.style.display = 'grid';
    if (emptyEl) emptyEl.style.display = 'none';

    container.innerHTML = roomTypes.map(roomType => renderRoomCard(roomType)).join('');

    // Add click handlers for book buttons
    container.querySelectorAll('[data-book-room]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const roomTypeId = btn.dataset.bookRoom;
            const roomType = roomTypes.find(rt => rt.id === roomTypeId);
            if (roomType) {
                window.location.href = `/booking?room_type=${roomTypeId}&check_in=${availabilityState.checkIn}&check_out=${availabilityState.checkOut}&adults=${availabilityState.adults}&children=${availabilityState.children}&infants=${availabilityState.infants}&rooms=${availabilityState.rooms}`;
            }
        });
    });
}

/**
 * Render room card for results
 * @param {Object} roomType - Room type data
 */
function renderRoomCard(roomType) {
    const images = roomType.images || [];
    const mainImage = images[0] || '/assets/images/room-placeholder.jpg';
    const amenities = roomType.amenities || [];
    const price = roomType.base_price || 0;
    const currency = roomType.currency || 'INR';

    return `
        <div class="room-card" data-room-type="${esc(roomType.id)}">
            <div class="room-card-image">
                <img src="${esc(mainImage)}" alt="${esc(roomType.name)}" loading="lazy">
                <button class="room-card-favorite" aria-label="Add to favorites">
                    <i class="bi bi-heart"></i>
                </button>
            </div>
            <div class="room-card-content">
                <h3 class="room-card-title">${esc(roomType.name)}</h3>
                <p class="room-card-description">${esc(roomType.description || '')}</p>
                <div class="room-card-amenities">
                    ${amenities.slice(0, 4).map(a => `<span class="room-amenity-tag"><i class="bi bi-check"></i>${esc(a.name)}</span>`).join('')}
                    ${amenities.length > 4 ? `<span class="room-amenity-tag">+${amenities.length - 4} more</span>` : ''}
                </div>
                <div class="room-card-footer">
                    <div class="room-price">
                        <span class="room-price-amount">${formatCurrency(price, currency)}</span>
                        <span class="room-price-per">per night</span>
                    </div>
                    <button class="btn btn-primary room-card-btn" data-book-room="${esc(roomType.id)}">
                        Book Now
                    </button>
                </div>
            </div>
        </div>
    `;
}

/**
 * Setup filter controls
 */
function setupFilters() {
    const filterForm = document.getElementById('filterForm');
    if (!filterForm) return;

    // Debounced filter apply
    const debouncedApply = debounce(() => {
        applyFilters();
    }, 300);

    filterForm.querySelectorAll('input, select').forEach(input => {
        input.addEventListener('change', debouncedApply);
        input.addEventListener('input', debouncedApply);
    });

    // Clear filters
    const clearBtn = document.getElementById('clearFilters');
    clearBtn?.addEventListener('click', () => {
        filterForm.reset();
        availabilityState.filters = {
            roomTypes: [],
            priceRange: [0, 100000],
            amenities: [],
            sortBy: 'price_asc'
        };
        applyFilters();
    });
}

/**
 * Apply current filters
 */
async function applyFilters() {
    const filterForm = document.getElementById('filterForm');
    if (!filterForm) return;

    const formData = new FormData(filterForm);

    availabilityState.filters.roomTypes = formData.getAll('room_type');
    availabilityState.filters.priceRange = [
        parseInt(formData.get('price_min')) || 0,
        parseInt(formData.get('price_max')) || 100000
    ];
    availabilityState.filters.amenities = formData.getAll('amenity');
    availabilityState.filters.sortBy = formData.get('sort_by') || 'price_asc';

    await loadResults();
}

/**
 * Setup sort controls
 */
function setupSort() {
    const sortSelect = document.getElementById('sortBy');
    if (!sortSelect) return;

    sortSelect.addEventListener('change', async () => {
        availabilityState.filters.sortBy = sortSelect.value;
        await loadResults();
    });
}

/**
 * Render room type detail (for room detail page)
 * @param {Object} roomType - Room type data
 */
export function renderRoomDetail(roomType) {
    const container = document.getElementById('roomDetail');
    if (!container) return;

    const images = roomType.images || [];
    const amenities = roomType.amenities || [];

    container.innerHTML = `
        <div class="room-detail-gallery">
            <img id="mainRoomImage" class="room-detail-main-image" src="${esc(images[0] || '/assets/images/room-placeholder.jpg')}" alt="${esc(roomType.name)}">
            ${images.length > 1 ? `
            <div class="room-detail-thumbnails">
                ${images.map((img, i) => `
                    <div class="room-detail-thumb ${i === 0 ? 'active' : ''}" data-index="${i}">
                        <img src="${esc(img)}" alt="${esc(roomType.name)} ${i + 1}">
                    </div>
                `).join('')}
            </div>
            ` : ''}
        </div>

        <div class="room-detail-info">
            <h1 class="room-detail-title">${esc(roomType.name)}</h1>
            <div class="room-detail-rating">
                <span class="badge badge-primary">${esc(roomType.property_name || 'Hotel')}</span>
            </div>
            <div class="room-detail-price">
                ${formatCurrency(roomType.base_price || 0, roomType.currency || 'INR')}
                <span>/ night</span>
            </div>
            <p class="room-detail-description">${esc(roomType.description || '')}</p>

            <div class="room-detail-amenities">
                ${amenities.map(a => `
                    <div class="room-amenity-item">
                        <i class="bi bi-${esc(a.icon || 'check-circle')}"></i>
                        <div>
                            <div class="room-amenity-name">${esc(a.name)}</div>
                            ${a.description ? `<div class="room-amenity-desc">${esc(a.description)}</div>` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    // Thumbnail click handler
    container.querySelectorAll('.room-detail-thumb').forEach(thumb => {
        thumb.addEventListener('click', () => {
            const index = parseInt(thumb.dataset.index);
            const mainImg = document.getElementById('mainRoomImage');
            if (mainImg && images[index]) {
                mainImg.src = images[index];
                container.querySelectorAll('.room-detail-thumb').forEach(t => t.classList.remove('active'));
                thumb.classList.add('active');
            }
        });
    });
}

export default {
    initAvailabilitySearch,
    renderRoomDetail
};
/**
 * RoomRental - Generic Data Gateway
 * /api/data/* - Allow-listed tables and RPCs
 * Uses anon key + user token, so RLS applies
 * NEVER use service-role key here
 * Adapted from invoice project's data/[[path]].js
 */

import { configured, loadSession, json } from '../../lib/session.js';

// ==========================================================================
// Allow-listed Tables and RPCs
// ==========================================================================

// Tables that can be accessed via /api/data/<table>
// Format: 'table_name': ['GET', 'POST', 'PATCH', 'DELETE']
const TABLES = {
    // Public read-only (RLS will filter by tenant)
    'properties': ['GET'],
    'room_types': ['GET'],
    'rooms': ['GET'],
    'amenities': ['GET'],
    'amenity_categories': ['GET'],
    'content_blocks': ['GET'],
    'branding': ['GET'],
    'pricing_rules': ['GET'],
    'additional_charges': ['GET'],

    // Tenant-scoped (require authentication + tenant membership)
    'bookings': ['GET', 'DELETE'],
    'booking_rooms': ['GET'],

    // User profile (self)
    'profiles': ['GET', 'POST', 'PATCH']
};

// RPC functions that can be called via /api/data/rpc/<fn>
const RPC = new Set([
    // Auth/permissions
    'is_super_admin',
    'is_member',
    'is_owner',
    'has_tenant_role',

    // Booking/availability (to be implemented in Phase 2)
    'check_availability',
    'create_booking_hold',
    'confirm_booking',
    'calculate_pricing',

    // Reports
    'tenant_usage',
    'monthly_occupancy_report',
    'revenue_report'
]);

// Preferred headers for PostgREST
const PREFER = new Set(['return=representation', 'return=minimal', 'resolution=merge-duplicates']);

/**
 * Main handler for /api/data/*
 */
export async function onRequest({ request, env, params }) {
    if (!configured(env)) return json({ error: 'Server not configured' }, 500);

    const path = [].concat(params.path || []);
    const url = new URL(request.url);
    const method = request.method;

    // Check if RPC call
    const isRpc = path.length === 2 && path[0] === 'rpc' && method === 'POST' && RPC.has(path[1]);

    // Check if table access
    const isTable = path.length === 1 && Object.hasOwn(TABLES, path[0]) && TABLES[path[0]].includes(method);

    // Validate DELETE requires specific ID filter
    if (method === 'DELETE' && isTable) {
        const idFilter = url.searchParams.get('id');
        if (!idFilter || !idFilter.startsWith('eq.')) {
            return json({ error: 'DELETE requires specific id filter (id=eq.xxx)' }, 400);
        }
    }

    if (!isRpc && !isTable) {
        return json({ error: 'Not found' }, 404);
    }

    try {
        // Load user session
        const session = await loadSession(request, env);

        if (session?.unavailable) {
            return json({ error: 'Authentication service temporarily unavailable' }, 503);
        }

        if (!session?.access) {
            return json({ error: 'Unauthorized: Please log in' }, 401, {
                'Set-Cookie': session?.setCookie || ''
            });
        }

        const cookieHeader = session?.setCookie ? { 'Set-Cookie': session.setCookie } : {};

        // Build headers for Supabase request
        const headers = {
            'apikey': env.SUPABASE_ANON_KEY,
            'Authorization': `Bearer ${session.access}`,
            'Content-Type': 'application/json'
        };

        // Add Prefer header if present
        const prefer = (request.headers.get('Prefer') || '').split(',').map(s => s.trim()).filter(s => PREFER.has(s));
        if (prefer.length) headers['Prefer'] = prefer.join(',');

        // Forward request to Supabase
        const supabaseUrl = `${env.SUPABASE_URL}/rest/v1/${path.join('/')}${url.search}`;
        const supabaseResponse = await fetch(supabaseUrl, {
            method,
            headers,
            body: method === 'POST' || method === 'PATCH' ? await request.text() : undefined
        });

        const responseText = await supabaseResponse.text();

        if (!supabaseResponse.ok) {
            let errorData = {};
            try { errorData = JSON.parse(responseText); } catch { /* ignore */ }

            // Hide internal Supabase errors
            const isInternal = !errorData.message ||
                /^PGRST/.test(errorData.code || '') ||
                /schema cache|postgrest|supabase/i.test(errorData.message || '');

            return json(
                { error: isInternal ? 'Request failed' : errorData.message },
                supabaseResponse.status,
                cookieHeader
            );
        }

        return new Response(responseText || null, {
            status: supabaseResponse.status,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                ...cookieHeader
            }
        });
    } catch (error) {
        console.error('Data gateway error:', error);
        return json({ error: 'Request failed' }, 502);
    }
}
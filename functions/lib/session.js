/**
 * RoomRental - Session Management
 * Encrypted HttpOnly cookie for session handling
 * Adapted from invoice project's session.js pattern
 */

const COOKIE_NAME = 'roomrental_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const REFRESH_THRESHOLD = 60; // Refresh if expires within 60 seconds

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Base64 URL-safe encoding
 */
function b64encode(bytes) {
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

function b64decode(str) {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

/**
 * Derive encryption key from SESSION_SECRET
 */
async function getKey(env) {
    const secret = env.SESSION_SECRET;
    if (!secret || secret.length < 32) {
        throw new Error('SESSION_SECRET must be at least 32 characters');
    }
    const keyMaterial = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
    return crypto.subtle.importKey('raw', keyMaterial, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/**
 * Create session cookie value
 */
export async function makeCookie(env, tokens) {
    const key = await getKey(env);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = encoder.encode(JSON.stringify({
        a: tokens.access_token,
        r: tokens.refresh_token
    }));
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);
    return `${COOKIE_NAME}=${b64encode(combined)}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE}`;
}

/**
 * Clear session cookie
 */
export function clearCookie() {
    return `${COOKIE_NAME}=; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

/**
 * Check if environment is configured
 */
export function configured(env) {
    return !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.SESSION_SECRET && env.SESSION_SECRET.length >= 32);
}

/**
 * Parse and decrypt session cookie
 */
export async function loadSession(request, env) {
    const cookieHeader = request.headers.get('Cookie') || '';
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));

    if (!match) return null;

    try {
        const combined = b64decode(match[1]);

        // Check if ciphertext is valid (must have at least 13 bytes: 12 bytes IV + at least 1 byte ciphertext + 16 bytes GCM tag)
        if (combined.length < 29) {
            console.warn('Session cookie too short, treating as expired');
            return { expired: true, setCookie: clearCookie() };
        }

        const iv = combined.slice(0, 12);
        const encrypted = combined.slice(12);

        const key = await getKey(env);
        const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encrypted);
        const tokens = JSON.parse(decoder.decode(decrypted));

        // Parse JWT to check expiry
        const payload = JSON.parse(decoder.decode(b64decode(tokens.a.split('.')[1])));
        const exp = payload.exp * 1000; // Convert to milliseconds

        // If token is still valid for more than 60 seconds, return it
        if (exp > Date.now() + REFRESH_THRESHOLD * 1000) {
            return {
                access: tokens.a,
                refresh: tokens.r,
                uid: payload.sub,
                email: payload.email
            };
        }

        // Token expired or expiring soon, try to refresh
        return await refreshSession(env, tokens.r);
    } catch (error) {
        console.error('Session decrypt error:', error);
        // Handle specific AES-GCM errors (empty/corrupted ciphertext)
        if (error.name === 'OperationError' && error.message?.includes('Ciphertext length')) {
            return { expired: true, setCookie: clearCookie() };
        }
        console.error('Session decrypt error:', error);
        return { expired: true, setCookie: clearCookie() };
    }
}

/**
 * Refresh access token using refresh token
 */
async function refreshSession(env, refreshToken) {
    try {
        const response = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
            method: 'POST',
            headers: {
                'apikey': env.SUPABASE_ANON_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ refresh_token: refreshToken })
        });

        if (!response.ok) {
            if (response.status === 429 || response.status >= 500) {
                return { unavailable: true };
            }
            return { expired: true, setCookie: clearCookie() };
        }

        const tokens = await response.json();
        const newCookie = await makeCookie(env, {
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token
        });

        const payload = JSON.parse(decoder.decode(b64decode(tokens.access_token.split('.')[1])));
        return {
            access: tokens.access_token,
            refresh: tokens.refresh_token,
            uid: payload.sub,
            email: payload.email,
            setCookie: newCookie
        };
    } catch (error) {
        console.error('Token refresh error:', error);
        return { unavailable: true };
    }
}

/**
 * Standard JSON response helper
 */
export function json(data, status = 200, headers = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...headers
        }
    });
}

/**
 * Call Supabase Auth API
 */
export async function authCall(env, path, body, token) {
    return fetch(`${env.SUPABASE_URL}/auth/v1/${path}`, {
        method: 'POST',
        headers: {
            'apikey': env.SUPABASE_ANON_KEY,
            'Authorization': `Bearer ${token || env.SUPABASE_ANON_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body || {})
    });
}

/**
 * Load session from request and return user ID
 * @param {Request} request - Cloudflare Pages Functions request
 * @param {Object} env - Environment bindings
 * @returns {Promise<string>} User ID
 */
export async function loadSessionRequest(request, env) {
    const session = await loadSession(request, env);
    if (!session?.access) {
        throw new Error('No valid session');
    }
    const payload = JSON.parse(decoder.decode(b64decode(session.access.split('.')[1])));
    return { userId: payload.sub, email: payload.email };
}
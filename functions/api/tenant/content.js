/**
 * Tenant Content API
 * GET/POST /api/tenant/content - List/create content blocks
 * GET/PATCH/DELETE /api/tenant/content/:key - Get/update/delete content block
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { sanitizeHtml } from '../../../lib/sanitize.js';
import { loadSessionRequest } from '../../../lib/session.js';

const CONTENT_TYPES = ['html', 'markdown', 'plain'];
const LOCALES = ['en', 'hi', 'es', 'fr'];

/**
 * GET /api/tenant/content
 * List content blocks for tenant
 */
async function handleGet({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);
    const propertyId = url.searchParams.get('property_id');
    const locale = url.searchParams.get('locale') || 'en';
    const publishedOnly = url.searchParams.get('published_only') !== 'false';

    let query = supabase
        .from('content_blocks')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('locale', locale)
        .order('sort_order');

    if (propertyId) {
        query = query.eq('property_id', propertyId);
    } else {
        query = query.is('property_id', null);
    }

    if (publishedOnly) {
        query = query.eq('is_published', true);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    return json({ content_blocks: data || [] });
}

/**
 * POST /api/tenant/content
 * Create content block
 */
async function handlePost({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    const { key, title, content, content_type, locale, property_id, is_published, sort_order } = body;

    if (!key || !content) {
        throw new Error('key and content are required');
    }

    if (!CONTENT_TYPES.includes(content_type || 'html')) {
        throw new Error('Invalid content_type');
    }

    if (!LOCALES.includes(locale || 'en')) {
        throw new Error('Invalid locale');
    }

    // Validate key format
    if (!/^[a-z_][a-z0-9_]*$/.test(key)) {
        throw new Error('Key must be lowercase with underscores only');
    }

    // Sanitize HTML content
    const sanitizedContent = sanitizeHtml(content);

    const payload = {
        tenant_id: tenantId,
        property_id: property_id ? property_id : null,
        key,
        title: title || null,
        content: sanitizedContent,
        content_type: content_type || 'html',
        locale: locale || 'en',
        is_published: is_published !== false,
        sort_order: parseInt(sort_order) || 0
    };

    const { data, error } = await supabase
        .from('content_blocks')
        .insert(payload)
        .select()
        .single();

    if (error) {
        if (error.code === '23505') {
            throw new Error('Content block with this key already exists');
        }
        throw new Error(error.message);
    }

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'content.create',
        entity_type: 'content_block',
        entity_id: data.id,
        new_data: payload
    });

    return json({ ok: true, content_block: data });
}

/**
 * GET /api/tenant/content/:key
 * Get content block by key
 */
async function handleGetByKey({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const key = params.key;
    const locale = new URL(request.url).searchParams.get('locale') || 'en';

    let query = supabase
        .from('content_blocks')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('key', key)
        .eq('locale', locale);

    const { data, error } = await query.single();
    if (error || !data) throw new Error('Content block not found');

    return json({ content_block: data });
}

/**
 * PATCH /api/tenant/content/:key
 * Update content block
 */
async function handlePatch({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const key = params.key;
    const body = await request.json();

    const allowed = ['title', 'content', 'content_type', 'locale', 'is_published', 'sort_order'];
    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (patch.content) patch.content = sanitizeHtml(patch.content);
    if (patch.content_type && !CONTENT_TYPES.includes(patch.content_type)) {
        throw new Error('Invalid content_type');
    }
    if (patch.locale && !LOCALES.includes(patch.locale)) {
        throw new Error('Invalid locale');
    }

    const { data: oldData } = await supabase
        .from('content_blocks')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('key', key)
        .single();

    if (!oldData) throw new Error('Content block not found');

    const { data, error } = await supabase
        .from('content_blocks')
        .update(patch)
        .eq('id', oldData.id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw new Error(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'content.update',
        entity_type: 'content_block',
        entity_id: oldData.id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, content_block: data });
}

/**
 * DELETE /api/tenant/content/:key
 * Delete content block
 */
async function handleDelete({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const key = params.key;

    const { data: existing } = await supabase
        .from('content_blocks')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('key', key)
        .single();

    if (!existing) throw new Error('Content block not found');

    const { error } = await supabase
        .from('content_blocks')
        .delete()
        .eq('id', existing.id)
        .eq('tenant_id', tenantId);

    if (error) throw new Error(error.message);

    return json({ ok: true, message: 'Content block deleted' });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/tenant/content', '');

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        if (method === 'GET' && !params.key) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGet({ request, env, userContext }));
        }
        if (method === 'POST') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePost({ request, env, userContext }));
        }
        if (method === 'GET' && params.key) {
            return withGuard(requireTenantAdmin)(request, env, () => handleGetByKey({ request, env, params, userContext }));
        }
        if (method === 'PATCH') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePatch({ request, env, params, userContext }));
        }
        if (method === 'DELETE') {
            return withGuard(requireTenantAdmin)(request, env, () => handleDelete({ request, env, params, userContext }));
        }
        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

import { loadSessionRequest } from '../../../lib/session.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
import { sanitizeHtml } from '../../../lib/sanitize.js';
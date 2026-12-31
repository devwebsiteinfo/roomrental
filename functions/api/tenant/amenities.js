/**
 * Tenant Amenities API
 * GET/POST /api/tenant/amenities
 * GET/POST /api/tenant/amenity-categories
 * POST/DELETE /api/tenant/properties/:propertyId/amenities
 * POST/DELETE /api/tenant/room-types/:roomTypeId/amenities
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { validateEnum, sanitizeString, dbError as dbErr } from '../../../lib/validation.js';
import { checkTenantCanWrite } from '../../../lib/entitlements.js';
import { loadSessionRequest } from '../../../lib/session.js';

const AMENITY_CATEGORY_STATUSES = ['active', 'inactive'];
const AMENITY_STATUSES = ['active', 'inactive'];

/**
 * GET /api/tenant/amenity-categories
 * List amenity categories (global + tenant-custom)
 */
async function handleGetCategories({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);

    // Get global categories (no tenant_id) + tenant-specific categories
    const { data: globalCats } = await supabase
        .from('amenity_categories')
        .select('*')
        .is('tenant_id', null)
        .eq('is_active', true)
        .order('sort_order');

    const { data: tenantCats } = await supabase
        .from('amenity_categories')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('sort_order');

    // Merge, tenant categories override global with same key
    const merged = [...(globalCats || []), ...(tenantCats || [])];

    return json({ categories: merged });
}

/**
 * POST /api/tenant/amenity-categories
 * Create tenant-specific amenity category
 */
async function handlePostCategory({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { name, icon, sort_order } = body;
    if (!name) throw dbError('name is required', 400);

    const category = {
        tenant_id: tenantId,
        name: sanitizeString(name, 100),
        icon: body.icon || null,
        sort_order: parseInt(sort_order) || 0,
        is_active: true
    };

    const { data, error } = await supabase
        .from('amenity_categories')
        .insert(category)
        .select()
        .single();

    if (error) throw dbError(error.message);

    return json({ ok: true, category: data });
}

/**
 * PATCH /api/tenant/amenity-categories/:id
 * Update tenant amenity category
 */
async function handlePatchCategory({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify category belongs to tenant
    const { data: existing } = await supabase
        .from('amenity_categories')
        .select('id, tenant_id')
        .eq('id', id)
        .single();

    if (!existing) throw dbError('Category not found', 404);
    if (existing.tenant_id !== tenantId) {
        throw dbError('Cannot modify global category', 403);
    }

    const allowed = ['name', 'icon', 'sort_order', 'is_active'];
    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (patch.name) patch.name = sanitizeString(patch.name, 100);
    if (patch.is_active !== undefined) patch.is_active = patch.is_active === true;
    if (patch.sort_order !== undefined) patch.sort_order = parseInt(patch.sort_order) || 0;

    patch.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('amenity_categories')
        .update(patch)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw dbError(error.message);

    return json({ ok: true, category: data });
}

/**
 * DELETE /api/tenant/amenity-categories/:id
 * Delete tenant amenity category
 */
async function handleDeleteCategory({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify category belongs to tenant and is not global
    const { data: existing } = await supabase
        .from('amenity_categories')
        .select('id, tenant_id')
        .eq('id', id)
        .single();

    if (!existing) throw dbError('Category not found', 404);
    if (existing.tenant_id !== tenantId) {
        throw dbError('Cannot delete global category', 403);
    }

    // Check for associated amenities
    const { data: amenities } = await supabase
        .from('amenities')
        .select('id')
        .eq('category_id', id)
        .limit(1);

    if (amenities && amenities.length > 0) {
        throw dbError('Cannot delete category with associated amenities', 409, 'AMENITIES_EXIST');
    }

    const { error } = await supabase
        .from('amenity_categories')
        .delete()
        .eq('id', id)
        .eq('tenant_id', tenantId);

    if (error) throw dbError(error.message);

    return json({ ok: true, message: 'Category deleted' });
}

/**
 * GET /api/tenant/amenities
 * List amenities (global + tenant-custom)
 */
async function handleGetAmenities({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);
    const categoryId = url.searchParams.get('category_id');

    let query = supabase
        .from('amenities')
        .select(`
            *,
            category:amenity_categories(id, name, icon)
        `)
        .or(`tenant_id.is.null,tenant_id.eq.${tenantId}`)
        .eq('is_active', true)
        .order('name');

    if (categoryId) query = query.eq('category_id', categoryId);

    const { data, error } = await query;
    if (error) throw dbError(error.message);

    return json({ amenities: data || [] });
}

/**
 * POST /api/tenant/amenities
 * Create tenant-custom amenity
 */
async function handlePostAmenity({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { name, description, icon, category_id, is_featured } = body;
    if (!name) throw dbError('name is required', 400);
    if (!category_id) throw dbError('category_id is required', 400);

    // Verify category exists and is accessible
    const { data: category } = await supabase
        .from('amenity_categories')
        .select('id')
        .eq('id', category_id)
        .or(`tenant_id.eq.${tenantId},tenant_id.is.null`)
        .single();

    if (!category) throw dbError('Category not found', 404);

    const amenity = {
        tenant_id: tenantId,
        category_id,
        name: sanitizeString(name, 100),
        description: sanitizeString(body.description, 500),
        icon: body.icon || null,
        is_active: true,
        is_featured: is_featured === true
    };

    const { data, error } = await supabase
        .from('amenities')
        .insert(amenity)
        .select()
        .single();

    if (error) throw dbError(error.message);

    return json({ ok: true, amenity: data });
}

/**
 * POST /api/tenant/properties/:propertyId/amenities
 * Attach amenity to property
 */
async function handleAttachPropertyAmenity({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const propertyId = validateUUID(params.propertyId);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify property belongs to tenant
    const { data: property } = await supabase
        .from('properties')
        .select('id')
        .eq('id', propertyId)
        .eq('tenant_id', tenantId)
        .single();

    if (!property) throw dbError('Property not found', 404);

    const { amenity_ids, is_featured, notes } = body;
    if (!amenity_ids || !Array.isArray(amenity_ids) || amenity_ids.length === 0) {
        throw dbError('amenity_ids array required', 400);
    }

    // Verify all amenities exist and are accessible
    const { data: amenities } = await supabase
        .from('amenities')
        .select('id')
        .in('id', amenity_ids)
        .or(`tenant_id.eq.${tenantId},tenant_id.is.null`)
        .eq('is_active', true);

    if (!amenities || amenities.length !== amenity_ids.length) {
        throw dbError('One or more amenities not found or not accessible', 404);
    }

    const links = amenity_ids.map(aid => ({
        property_id: propertyId,
        amenity_id: aid,
        is_featured: is_featured || false,
        notes: notes || null
    }));

    const { data, error } = await supabase
        .from('property_amenities')
        .upsert(links, { onConflict: 'property_id,amenity_id' })
        .select();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'property.amenities.attach',
        entity_type: 'property',
        entity_id: propertyId,
        new_data: { amenity_ids }
    });

    return json({ ok: true, property_amenities: data });
}

/**
 * DELETE /api/tenant/properties/:propertyId/amenities/:amenityId
 * Detach amenity from property
 */
async function handleDetachPropertyAmenity({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const propertyId = validateUUID(params.propertyId);
    const amenityId = validateUUID(params.amenityId);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify property belongs to tenant
    const { data: property } = await supabase
        .from('properties')
        .select('id')
        .eq('id', propertyId)
        .eq('tenant_id', tenantId)
        .single();

    if (!property) throw dbError('Property not found', 404);

    const { error } = await supabase
        .from('property_amenities')
        .delete()
        .eq('property_id', propertyId)
        .eq('amenity_id', amenityId);

    if (error) throw dbError(error.message);

    return json({ ok: true, message: 'Amenity detached' });
}

/**
 * POST /api/tenant/room-types/:roomTypeId/amenities
 * Attach amenity to room type
 */
async function handleAttachRoomTypeAmenity({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const roomTypeId = validateUUID(params.roomTypeId);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify room type belongs to tenant via property
    const { data: roomType } = await supabase
        .from('room_types')
        .select('id, property:properties!inner(tenant_id)')
        .eq('id', roomTypeId)
        .eq('property.tenant_id', tenantId)
        .single();

    if (!roomType) throw dbError('Room type not found', 404);

    const { amenity_ids } = body;
    if (!amenity_ids || !Array.isArray(amenity_ids) || amenity_ids.length === 0) {
        throw dbError('amenity_ids array required', 400);
    }

    // Verify amenities
    const { data: amenities } = await supabase
        .from('amenities')
        .select('id')
        .in('id', amenity_ids)
        .or(`tenant_id.eq.${tenantId},tenant_id.is.null`)
        .eq('is_active', true);

    if (!amenities || amenities.length !== amenity_ids.length) {
        throw dbError('One or more amenities not found or not accessible', 404);
    }

    const links = amenity_ids.map(aid => ({
        room_type_id: roomTypeId,
        amenity_id: aid
    }));

    const { data, error } = await supabase
        .from('room_type_amenities')
        .upsert(links, { onConflict: 'room_type_id,amenity_id' })
        .select();

    if (error) throw dbError(error.message);

    return json({ ok: true, room_type_amenities: data });
}

/**
 * DELETE /api/tenant/room-types/:roomTypeId/amenities/:amenityId
 * Detach amenity from room type
 */
async function handleDetachRoomTypeAmenity({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const roomTypeId = validateUUID(params.roomTypeId);
    const amenityId = validateUUID(params.amenityId);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify room type belongs to tenant
    const { data: roomType } = await supabase
        .from('room_types')
        .select('id, property:properties!inner(tenant_id)')
        .eq('id', roomTypeId)
        .eq('property.tenant_id', tenantId)
        .single();

    if (!roomType) throw dbError('Room type not found', 404);

    const { error } = await supabase
        .from('room_type_amenities')
        .delete()
        .eq('room_type_id', roomTypeId)
        .eq('amenity_id', amenityId);

    if (error) throw dbError(error.message);

    return json({ ok: true, message: 'Amenity detached' });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/tenant/', '');

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        // Amenity Categories
        if (path === 'amenity-categories' && method === 'GET') {
            return withGuard(requireTenantAdmin)(request, env, () => handleGetCategories({ request, env, userContext }));
        }
        if (path === 'amenity-categories' && method === 'POST') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePostCategory({ request, env, userContext }));
        }
        if (path.startsWith('amenity-categories/') && method === 'PATCH') {
            const id = path.split('/')[1];
            return withGuard(requireTenantAdmin)(request, env, () => handlePatchCategory({ request, env, params: { id }, userContext }));
        }
        if (path.startsWith('amenity-categories/') && method === 'DELETE') {
            const id = path.split('/')[1];
            return withGuard(requireTenantAdmin)(request, env, () => handleDeleteCategory({ request, env, params: { id }, userContext }));
        }

        // Amenities
        if (path === 'amenities' && method === 'GET') {
            return withGuard(requireTenantAdmin)(request, env, () => handleGetAmenities({ request, env, userContext }));
        }
        if (path === 'amenities' && method === 'POST') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePostAmenity({ request, env, userContext }));
        }

        // Property Amenities
        if (path.startsWith('properties/') && path.includes('/amenities') && method === 'POST') {
            const parts = path.split('/');
            const propertyId = parts[1];
            return withGuard(requireTenantAdmin)(request, env, () => handleAttachPropertyAmenity({ request, env, params: { propertyId }, userContext }));
        }
        if (path.startsWith('properties/') && path.includes('/amenities/') && method === 'DELETE') {
            const parts = path.split('/');
            const propertyId = parts[1];
            const amenityId = parts[3];
            return withGuard(requireTenantAdmin)(request, env, () => handleDetachPropertyAmenity({ request, env, params: { propertyId, amenityId }, userContext }));
        }

        // Room Type Amenities
        if (path.startsWith('room-types/') && path.includes('/amenities') && method === 'POST') {
            const parts = path.split('/');
            const roomTypeId = parts[1];
            return withGuard(requireTenantAdmin)(request, env, () => handleAttachRoomTypeAmenity({ request, env, params: { roomTypeId }, userContext }));
        }
        if (path.startsWith('room-types/') && path.includes('/amenities/') && method === 'DELETE') {
            const parts = path.split('/');
            const roomTypeId = parts[1];
            const amenityId = parts[3];
            return withGuard(requireTenantAdmin)(request, env, () => handleDetachRoomTypeAmenity({ request, env, params: { roomTypeId, amenityId }, userContext }));
        }

        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}

import { loadSessionRequest } from '../../../lib/session.js';
import { withGuard, requireTenantAdmin, requireTenantActive, getUserContext, getTenantId, createClient, validateUUID } from '../../../lib/rbac.js';
import { json, dbError } from '../../../lib/supabase.js';
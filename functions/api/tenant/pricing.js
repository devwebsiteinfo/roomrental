/**
 * Tenant Pricing API
 * GET/POST /api/tenant/pricing-rules
 * GET/PATCH/DELETE /api/tenant/pricing-rules/:id
 * GET/POST /api/tenant/additional-charges
 * GET/PATCH/DELETE /api/tenant/additional-charges/:id
 */

import { json, dbError, validateUUID, createClient } from '../../../lib/supabase.js';
import { withGuard, requireTenantAdmin, getUserContext, getTenantId } from '../../../lib/rbac.js';
import { loadSessionRequest } from '../../../lib/session.js';
import { validateDate, validatePositiveNum, validatePositiveInt, validateJsonObject, sanitizeString } from '../../../lib/validation.js';
import { checkTenantCanWrite } from '../../../lib/entitlements.js';

/**
 * GET /api/tenant/pricing-rules
 * List pricing rules for tenant's properties
 */
async function handleGetPricingRules({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    const propertyId = url.searchParams.get('property_id');
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;

    // Verify property belongs to tenant if specified
    if (propertyId) {
        const { data: property } = await createClient(env)
            .from('properties')
            .select('id')
            .eq('id', propertyId)
            .eq('tenant_id', tenantId)
            .single();
        if (!property) throw dbError('Property not found', 404);
    }

    let query = createClient(env)
        .from('pricing_rules')
        .select(`
            *,
            property:properties!inner(id, name, slug)
        `, { count: 'exact' })
        .eq('property.tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

    if (propertyId) query = query.eq('property_id', propertyId);

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    return json({
        pricing_rules: data || [],
        pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    });
}

/**
 * POST /api/tenant/pricing-rules
 * Create new pricing rule
 */
async function handlePostPricingRule({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { property_id, name, rule_type, priority, start_date, end_date, days_of_week, adjustment_type, adjustment_value, is_active } = body;

    if (!property_id) throw dbError('property_id is required', 400);
    if (!name) throw dbError('name is required', 400);
    if (!rule_type) throw dbError('rule_type is required', 400);
    if (!adjustment_type) throw dbError('adjustment_type is required', 400);
    if (adjustment_value === undefined) throw dbError('adjustment_value is required', 400);

    // Verify property belongs to tenant
    const { data: property } = await createClient(env)
        .from('properties')
        .select('id')
        .eq('id', property_id)
        .eq('tenant_id', tenantId)
        .single();
    if (!property) throw dbError('Property not found', 404);

    // Validate rule_type
    const validRuleTypes = ['seasonal', 'weekend', 'date_specific', 'special_date'];
    if (!validRuleTypes.includes(rule_type)) {
        throw dbError(`Invalid rule_type. Must be one of: ${validRuleTypes.join(', ')}`, 400);
    }

    // Validate adjustment_type
    const validAdjustmentTypes = ['fixed', 'percentage', 'multiplier'];
    if (!validAdjustmentTypes.includes(adjustment_type)) {
        throw dbError(`Invalid adjustment_type. Must be one of: ${validAdjustmentTypes.join(', ')}`, 400);
    }

    // Validate dates based on rule_type
    if (rule_type === 'seasonal' || rule_type === 'date_specific') {
        if (!start_date) throw dbError('start_date is required for seasonal/date_specific rules', 400);
        if (!end_date) throw dbError('end_date is required for seasonal/date_specific rules', 400);
        validateDate(start_date);
        validateDate(end_date);
        if (start_date >= end_date) throw dbError('end_date must be after start_date', 400);
    }
    if (rule_type === 'special_date') {
        if (!start_date) throw dbError('start_date is required for special_date rules', 400);
        validateDate(start_date);
    }
    if (rule_type === 'weekend') {
        if (!days_of_week) throw dbError('days_of_week is required for weekend rules', 400);
        if (!Array.isArray(days_of_week) || days_of_week.length === 0) {
            throw dbError('days_of_week must be a non-empty array', 400);
        }
        for (const day of days_of_week) {
            if (!Number.isInteger(day) || day < 0 || day > 6) {
                throw dbError('days_of_week must contain integers 0-6 (0=Sunday)', 400);
            }
        }
    }

    // Validate adjustment_value
    validatePositiveNum(adjustment_value, 'adjustment_value');

    const pricingRule = {
        tenant_id: tenantId,
        property_id,
        name: sanitizeString(name, 200),
        rule_type,
        priority: priority || 0,
        start_date: start_date || null,
        end_date: end_date || null,
        days_of_week: days_of_week || null,
        adjustment_type,
        adjustment_value,
        is_active: is_active !== false
    };

    const { data, error } = await supabase
        .from('pricing_rules')
        .insert(pricingRule)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'pricing_rule.create',
        entity_type: 'pricing_rule',
        entity_id: data.id,
        new_data: pricingRule
    });

    return json({ ok: true, pricing_rule: data });
}

/**
 * GET /api/tenant/pricing-rules/:id
 * Get pricing rule by ID (tenant-scoped)
 */
async function handleGetPricingRuleById({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const { data, error } = await supabase
        .from('pricing_rules')
        .select(`
            *,
            property:properties!inner(id, name, slug)
        `)
        .eq('id', id)
        .eq('property.tenant_id', tenantId)
        .single();

    if (error || !data) throw dbError('Pricing rule not found', 404);

    return json({ pricing_rule: data });
}

/**
 * PATCH /api/tenant/pricing-rules/:id
 * Update pricing rule
 */
async function handlePatchPricingRule({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    // Verify pricing rule belongs to tenant
    const { data: existing } = await supabase
        .from('pricing_rules')
        .select('id, property_id')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Pricing rule not found', 404);

    // Allowed fields
    const allowed = [
        'name', 'rule_type', 'priority', 'start_date', 'end_date',
        'days_of_week', 'adjustment_type', 'adjustment_value', 'is_active'
    ];

    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) throw dbError('No valid fields to update', 400);

    // Validate rule_type
    if (patch.rule_type) {
        const validRuleTypes = ['seasonal', 'weekend', 'date_specific', 'special_date'];
        if (!validRuleTypes.includes(patch.rule_type)) {
            throw dbError(`Invalid rule_type. Must be one of: ${validRuleTypes.join(', ')}`, 400);
        }
    }

    // Validate adjustment_type
    if (patch.adjustment_type) {
        const validAdjustmentTypes = ['fixed', 'percentage', 'multiplier'];
        if (!validAdjustmentTypes.includes(patch.adjustment_type)) {
            throw dbError(`Invalid adjustment_type. Must be one of: ${validAdjustmentTypes.join(', ')}`, 400);
        }
    }

    // Validate dates
    if (patch.start_date) validateDate(patch.start_date);
    if (patch.end_date) validateDate(patch.end_date);
    if (patch.start_date && patch.end_date && patch.start_date >= patch.end_date) {
        throw dbError('end_date must be after start_date', 400);
    }
    if (patch.adjustment_value !== undefined) validatePositiveNum(patch.adjustment_value, 'adjustment_value');
    if (patch.name) patch.name = sanitizeString(patch.name, 200);

    // Get old data for audit
    const { data: oldData } = await supabase
        .from('pricing_rules')
        .select('*')
        .eq('id', id)
        .single();

    patch.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('pricing_rules')
        .update(patch)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw dbError(error.message);

    // Audit log
    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'pricing_rule.update',
        entity_type: 'pricing_rule',
        entity_id: id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, pricing_rule: data });
}

/**
 * DELETE /api/tenant/pricing-rules/:id
 * Delete pricing rule
 */
async function handleDeletePricingRule({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { data: existing } = await supabase
        .from('pricing_rules')
        .select('id')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Pricing rule not found', 404);

    const { error } = await supabase
        .from('pricing_rules')
        .delete()
        .eq('id', id)
        .eq('tenant_id', tenantId);

    if (error) throw dbError(error.message);

    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'pricing_rule.delete',
        entity_type: 'pricing_rule',
        entity_id: id
    });

    return json({ ok: true, message: 'Pricing rule deleted' });
}

/**
 * GET /api/tenant/additional-charges
 * List additional charges for tenant's properties
 */
async function handleGetAdditionalCharges({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const url = new URL(request.url);

    const propertyId = url.searchParams.get('property_id');
    const page = Math.max(1, parseInt(url.searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;

    // Verify property belongs to tenant if specified
    if (propertyId) {
        const { data: property } = await createClient(env)
            .from('properties')
            .select('id')
            .eq('id', propertyId)
            .eq('tenant_id', tenantId)
            .single();
        if (!property) throw dbError('Property not found', 404);
    }

    let query = createClient(env)
        .from('additional_charges')
        .select(`
            *,
            property:properties!inner(id, name, slug)
        `, { count: 'exact' })
        .eq('property.tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

    if (propertyId) query = query.eq('property_id', propertyId);

    const { data, error, count } = await query;
    if (error) throw dbError(error.message);

    return json({
        additional_charges: data || [],
        pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    });
}

/**
 * POST /api/tenant/additional-charges
 * Create new additional charge
 */
async function handlePostAdditionalCharge({ request, env, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { property_id, name, charge_type, amount, is_taxable, is_per_night, is_per_room, is_per_guest, is_active } = body;

    if (!property_id) throw dbError('property_id is required', 400);
    if (!name) throw dbError('name is required', 400);
    if (!charge_type) throw dbError('charge_type is required', 400);
    if (amount === undefined) throw dbError('amount is required', 400);

    // Verify property belongs to tenant
    const { data: property } = await createClient(env)
        .from('properties')
        .select('id')
        .eq('id', property_id)
        .eq('tenant_id', tenantId)
        .single();
    if (!property) throw dbError('Property not found', 404);

    // Validate charge_type
    const validChargeTypes = ['extra_bed', 'breakfast', 'early_checkin', 'late_checkout', 'cot', 'airport_transfer', 'spa', 'laundry', 'parking', 'wifi', 'other'];
    if (!validChargeTypes.includes(charge_type)) {
        throw dbError(`Invalid charge_type. Must be one of: ${validChargeTypes.join(', ')}`, 400);
    }

    validatePositiveNum(amount, 'amount');

    const additionalCharge = {
        tenant_id: tenantId,
        property_id,
        name: sanitizeString(name, 200),
        charge_type,
        amount,
        is_taxable: is_taxable || false,
        is_per_night: is_per_night || false,
        is_per_room: is_per_room || false,
        is_per_guest: is_per_guest || false,
        is_active: is_active !== false
    };

    const { data, error } = await supabase
        .from('additional_charges')
        .insert(additionalCharge)
        .select()
        .single();

    if (error) throw dbError(error.message);

    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'additional_charge.create',
        entity_type: 'additional_charge',
        entity_id: data.id,
        new_data: additionalCharge
    });

    return json({ ok: true, additional_charge: data });
}

/**
 * GET /api/tenant/additional-charges/:id
 * Get additional charge by ID (tenant-scoped)
 */
async function handleGetAdditionalChargeById({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const { data, error } = await supabase
        .from('additional_charges')
        .select(`
            *,
            property:properties!inner(id, name, slug)
        `)
        .eq('id', id)
        .eq('property.tenant_id', tenantId)
        .single();

    if (error || !data) throw dbError('Additional charge not found', 404);

    return json({ additional_charge: data });
}

/**
 * PATCH /api/tenant/additional-charges/:id
 * Update additional charge
 */
async function handlePatchAdditionalCharge({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);
    const body = await request.json();

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { data: existing } = await supabase
        .from('additional_charges')
        .select('id')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Additional charge not found', 404);

    const allowed = [
        'name', 'charge_type', 'amount', 'is_taxable', 'is_per_night', 'is_per_room', 'is_per_guest', 'is_active'
    ];

    const patch = {};
    for (const key of allowed) {
        if (body[key] !== undefined) patch[key] = body[key];
    }

    if (Object.keys(patch).length === 0) throw dbError('No valid fields to update', 400);

    if (patch.charge_type) {
        const validChargeTypes = ['extra_bed', 'breakfast', 'early_checkin', 'late_checkout', 'cot', 'airport_transfer', 'spa', 'laundry', 'parking', 'wifi', 'other'];
        if (!validChargeTypes.includes(patch.charge_type)) {
            throw dbError(`Invalid charge_type. Must be one of: ${validChargeTypes.join(', ')}`, 400);
        }
    }
    if (patch.amount !== undefined) validatePositiveNum(patch.amount, 'amount');
    if (patch.name) patch.name = sanitizeString(patch.name, 200);

    const { data: oldData } = await supabase
        .from('additional_charges')
        .select('*')
        .eq('id', id)
        .single();

    patch.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('additional_charges')
        .update(patch)
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select()
        .single();

    if (error) throw dbError(error.message);

    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'additional_charge.update',
        entity_type: 'additional_charge',
        entity_id: id,
        old_data: oldData,
        new_data: patch
    });

    return json({ ok: true, additional_charge: data });
}

/**
 * DELETE /api/tenant/additional-charges/:id
 * Delete additional charge
 */
async function handleDeleteAdditionalCharge({ request, env, params, userContext }) {
    const supabase = createClient(env);
    const tenantId = getTenantId(userContext);
    const id = validateUUID(params.id);

    const writeCheck = await checkTenantCanWrite(supabase, tenantId);
    if (!writeCheck.can_write) {
        throw dbError(writeCheck.reason, 403, writeCheck.code);
    }

    const { data: existing } = await supabase
        .from('additional_charges')
        .select('id')
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .single();

    if (!existing) throw dbError('Additional charge not found', 404);

    const { error } = await supabase
        .from('additional_charges')
        .delete()
        .eq('id', id)
        .eq('tenant_id', tenantId);

    if (error) throw dbError(error.message);

    await supabase.from('audit_logs').insert({
        tenant_id: tenantId,
        user_id: (await loadSessionRequest(request, env)).userId,
        action: 'additional_charge.delete',
        entity_type: 'additional_charge',
        entity_id: id
    });

    return json({ ok: true, message: 'Additional charge deleted' });
}

export async function onRequest({ request, env, params }) {
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/tenant', '');

    try {
        const session = await loadSessionRequest(request, env);
        const userContext = await getUserContext(env, session.userId);

        // Pricing Rules
        if (method === 'GET' && (path === '/pricing-rules' || path.startsWith('/pricing-rules/'))) {
            if (params?.id && path === `/pricing-rules/${params.id}`) {
                return withGuard(requireTenantAdmin)(request, env, () => handleGetPricingRuleById({ request, env, params, userContext }));
            }
            return withGuard(requireTenantAdmin)(request, env, () => handleGetPricingRules({ request, env, userContext }));
        }
        if (method === 'POST' && path === '/pricing-rules') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePostPricingRule({ request, env, userContext }));
        }
        if (method === 'PATCH' && params?.id && path === `/pricing-rules/${params.id}`) {
            return withGuard(requireTenantAdmin)(request, env, () => handlePatchPricingRule({ request, env, params, userContext }));
        }
        if (method === 'DELETE' && params?.id && path === `/pricing-rules/${params.id}`) {
            return withGuard(requireTenantAdmin)(request, env, () => handleDeletePricingRule({ request, env, params, userContext }));
        }

        // Additional Charges
        if (method === 'GET' && (path === '/additional-charges' || path.startsWith('/additional-charges/'))) {
            if (params?.id && path === `/additional-charges/${params.id}`) {
                return withGuard(requireTenantAdmin)(request, env, () => handleGetAdditionalChargeById({ request, env, params, userContext }));
            }
            return withGuard(requireTenantAdmin)(request, env, () => handleGetAdditionalCharges({ request, env, userContext }));
        }
        if (method === 'POST' && path === '/additional-charges') {
            return withGuard(requireTenantAdmin)(request, env, () => handlePostAdditionalCharge({ request, env, userContext }));
        }
        if (method === 'PATCH' && params?.id && path === `/additional-charges/${params.id}`) {
            return withGuard(requireTenantAdmin)(request, env, () => handlePatchAdditionalCharge({ request, env, params, userContext }));
        }
        if (method === 'DELETE' && params?.id && path === `/additional-charges/${params.id}`) {
            return withGuard(requireTenantAdmin)(request, env, () => handleDeleteAdditionalCharge({ request, env, params, userContext }));
        }

        return json({ error: 'Not found' }, 404);
    } catch (e) {
        return json({ error: e.message }, e.status || 500);
    }
}
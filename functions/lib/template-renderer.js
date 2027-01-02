/**
 * Template Renderer
 * Server-side Liquid template rendering for Cloudflare Pages Functions
 */

import { Liquid } from 'liquidjs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = join(__dirname, '..', '..');
const SRC_ROOT = join(PROJECT_ROOT, 'src');

const engine = new Liquid({
    root: [SRC_ROOT, join(SRC_ROOT, '_includes')],
    extname: '.liquid',
    cache: true,
    dynamicPartials: true,
    strict_filters: false,
    strict_variables: false
});

// Register custom filters
engine.registerFilter('default', (value, defaultValue) => {
    return value !== undefined && value !== null && value !== '' ? value : defaultValue;
});

engine.registerFilter('safe', (value) => value); // No-op for server-side

engine.registerFilter('formatCurrency', (value, currency = 'INR') => {
    const num = Number(value) || 0;
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(num);
});

engine.registerFilter('formatDate', (value) => {
    if (!value) return '';
    const date = new Date(value);
    return date.toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
});

engine.registerFilter('esc', (value) => {
    if (!value) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
});

engine.registerFilter('formatNumber', (value) => {
    const num = Number(value) || 0;
    return new Intl.NumberFormat('en-IN').format(num);
});

/**
 * Render a Liquid template with data
 * @param {string} templateName - Template name (e.g., 'public/index')
 * @param {Object} data - Template data
 * @returns {Promise<string>} Rendered HTML
 */
export async function renderTemplate(templateName, data) {
    try {
        const html = await engine.renderFile(templateName, data);
        return html;
    } catch (error) {
        console.error(`Template render error for ${templateName}:`, error);
        throw new Error(`Failed to render template: ${error.message}`);
    }
}

/**
 * Render a template string directly
 * @param {string} templateString - Liquid template string
 * @param {Object} data - Template data
 * @returns {Promise<string>} Rendered HTML
 */
export async function renderString(templateString, data) {
    try {
        const html = await engine.parseAndRender(templateString, data);
        return html;
    } catch (error) {
        console.error('Template string render error:', error);
        throw new Error(`Failed to render template string: ${error.message}`);
    }
}
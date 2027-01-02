/**
 * Template Renderer
 * Server-side Liquid template rendering for Cloudflare Pages Functions
 * No Node.js built-in dependencies (compatible with Cloudflare Workers)
 */

import { Liquid } from 'liquidjs';

/**
 * Resolve project root path without Node.js built-ins
 * In Cloudflare Pages Functions, import.meta.url is available
 */
function getProjectPaths() {
    // import.meta.url gives us the current module URL
    // e.g., "https://example.com/functions/lib/template-renderer.js"
    const moduleUrl = new URL(import.meta.url);
    const pathname = moduleUrl.pathname; // /functions/lib/template-renderer.js

    // Navigate up to project root: /functions/lib/ -> /functions/ -> project root
    const parts = pathname.split('/').filter(Boolean);
    const functionsIndex = parts.indexOf('functions');

    if (functionsIndex === -1) {
        // Fallback: assume standard structure
        return {
            projectRoot: '/',
            srcRoot: '/src'
        };
    }

    // Build path to project root
    const projectRootParts = parts.slice(0, functionsIndex);
    const projectRoot = '/' + projectRootParts.join('/');
    const srcRoot = projectRoot + '/src';

    return { projectRoot, srcRoot };
}

const { srcRoot: SRC_ROOT } = getProjectPaths();

const engine = new Liquid({
    root: [SRC_ROOT, SRC_ROOT + '/_includes'],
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
        console.log(`[TemplateRenderer] Rendering template: ${templateName}, roots: ${SRC_ROOT}, ${SRC_ROOT}/_includes`);
        const html = await engine.renderFile(templateName, data);
        console.log(`[TemplateRenderer] Successfully rendered ${templateName}`);
        return html;
    } catch (error) {
        console.error(`[TemplateRenderer] Template render error for ${templateName}:`, error);
        // Try to provide more context
        throw new Error(`Failed to render template "${templateName}": ${error.message}`);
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
/**
 * RoomRental - HTML Sanitizer
 * Server-side HTML sanitization for content_blocks to prevent XSS
 * Conservative allow-list approach for security - NO JSDOM dependency
 */

// Allow-list of safe HTML tags
const ALLOWED_TAGS = new Set([
    'p', 'br', 'strong', 'em', 'u', 's', 'sub', 'sup',
    'ul', 'ol', 'li',
    'h2', 'h3', 'h4', 'h5', 'h6',
    'blockquote', 'hr',
    'a', 'img',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'div', 'span'
]);

// Allow-list of safe attributes per tag
const ALLOWED_ATTRIBUTES = {
    'a': ['href', 'title', 'target', 'rel'],
    'img': ['src', 'alt', 'title', 'width', 'height'],
    'table': ['class'],
    'th': ['scope'],
    'td': ['colspan', 'rowspan'],
    'div': ['class'],
    'span': ['class'],
    '*': ['class', 'id']
};

// Protocols allowed for href/src
const ALLOWED_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];

// Safe class names that are allowed (basic Bootstrap/text utility classes)
const ALLOWED_CLASSES = new Set([
    'text-primary', 'text-secondary', 'text-success', 'text-danger', 'text-warning', 'text-info',
    'bg-primary', 'bg-secondary', 'bg-success', 'bg-danger', 'bg-warning', 'bg-info',
    'fw-bold', 'fw-normal', 'fst-italic', 'text-center', 'text-start', 'text-end',
    'd-block', 'd-inline', 'd-flex', 'd-none', 'w-100', 'w-50', 'w-25', 'w-75',
    'm-0', 'm-1', 'm-2', 'm-3', 'm-4', 'm-5',
    'mt-0', 'mt-1', 'mt-2', 'mt-3', 'mt-4', 'mt-5',
    'mb-0', 'mb-1', 'mb-2', 'mb-3', 'mb-4', 'mb-5',
    'ms-0', 'ms-1', 'ms-2', 'ms-3', 'ms-4', 'ms-5',
    'me-0', 'me-1', 'me-2', 'me-3', 'me-4', 'me-5',
    'p-0', 'p-1', 'p-2', 'p-3', 'p-4', 'p-5',
    'pt-0', 'pt-1', 'pt-2', 'pt-3', 'pt-4', 'pt-5',
    'pb-0', 'pb-1', 'pb-2', 'pb-3', 'pb-4', 'pb-5',
    'ps-0', 'ps-1', 'ps-2', 'ps-3', 'ps-4', 'ps-5',
    'pe-0', 'pe-1', 'pe-2', 'pe-3', 'pe-4', 'pe-5',
    'text-start', 'text-center', 'text-end',
    'fw-light', 'fw-semibold', 'fw-bold',
    'fst-italic', 'fst-normal',
    'text-lowercase', 'text-uppercase', 'text-capitalize',
    'lh-1', 'lh-sm', 'lh-base', 'lh-lg',
    'small', 'lead',
    'list-unstyled', 'list-inline',
    'img-fluid', 'img-thumbnail', 'rounded', 'rounded-circle',
    'shadow', 'shadow-sm', 'shadow-lg',
    'border', 'border-0', 'border-primary', 'border-secondary',
    'border-success', 'border-danger', 'border-warning', 'border-info'
]);

// Tags that must be removed entirely (including their content)
const DANGEROUS_TAGS = new Set([
    'script', 'style', 'iframe', 'frame', 'frameset',
    'object', 'embed', 'applet', 'link', 'meta',
    'form', 'input', 'button', 'select', 'textarea',
    'video', 'audio', 'source', 'track',
    'noscript', 'template', 'slot'
]);

// Attributes that are never allowed
const DANGEROUS_ATTRIBUTES = new Set([
    'onclick', 'ondblclick', 'onmousedown', 'onmouseup', 'onmouseover',
    'onmouseout', 'onmouseenter', 'onmouseleave', 'onmousemove',
    'onkeydown', 'onkeyup', 'onkeypress', 'onfocus', 'onblur',
    'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect',
    'onload', 'onunload', 'onerror', 'onresize', 'onscroll',
    'oncontextmenu', 'ondrag', 'ondrop', 'onwheel',
    'style', 'onanimationstart', 'onanimationend', 'onanimationiteration',
    'ontransitionstart', 'ontransitionend', 'ontransitioncancel'
]);

/**
 * Escape regex special characters
 */
function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Sanitize HTML string - conservative allow-list approach
 * Uses regex-based parsing to avoid JSDOM/NodeFilter dependency
 * @param {string} html - HTML string to sanitize
 * @returns {string} Sanitized HTML string
 */
export function sanitizeHtml(html) {
    if (!html || typeof html !== 'string') return '';

    let output = html;

    // First pass: Remove dangerous tags WITH their content (script, style, iframe, etc.)
    // We need to handle nested tags properly
    for (const tag of ['script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'noscript', 'template', 'slot']) {
        const regex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\/${tag}>`, 'gi');
        output = output.replace(regex, '');
    }

    // Also handle self-closing dangerous tags
    for (const tag of ['iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'link', 'meta', 'form', 'input', 'button', 'select', 'textarea', 'video', 'audio', 'source', 'track']) {
        const regex = new RegExp(`<${tag}\\b[^>]*>`, 'gi');
        output = output.replace(regex, '');
    }

    // Now parse remaining HTML and filter tags/attributes
    // Use a simple state machine to parse tags
    let output2 = '';
    let i = 0;
    let inTag = false;
    let currentTag = '';
    let tagBuffer = '';
    let inQuote = false;
    let quoteChar = '';

    for (let i = 0; i < output.length; i++) {
        const char = output[i];

        if (!inTag) {
            if (char === '<') {
                inTag = true;
                tagBuffer = '<';
            } else {
                output2 += char;
            }
        } else {
            tagBuffer += char;
            if (char === '"' || char === "'") {
                if (!inQuote) {
                    inQuote = true;
                    quoteChar = char;
                } else if (char === quoteChar) {
                    inQuote = false;
                    quoteChar = '';
                }
            } else if (char === '>' && !inQuote) {
                inTag = false;
                // Process the tag
                const processedTag = processTag(tagBuffer);
                if (processedTag !== null) {
                    output2 += processedTag;
                }
                tagBuffer = '';
            }
        }
    }

    // If we ended while still in a tag (malformed HTML), discard it
    if (inTag) {
        // Discard incomplete tag
    }

    return output2;
}

/**
 * Process a single HTML tag - validate and sanitize
 * @param {string} tag - Complete tag including < >
 * @returns {string|null} Sanitized tag or null to remove
 */
function processTag(tag) {
    // Check if it's a closing tag
    const isClosing = tag.startsWith('</');
    const tagNameMatch = tag.match(/^<\/?([a-zA-Z][a-zA-Z0-9]*)/);
    if (!tagNameMatch) return null; // Malformed tag

    const tagName = tagNameMatch[1].toLowerCase();

    // Remove dangerous tags entirely
    const DANGEROUS_TAGS = new Set([
        'script', 'style', 'iframe', 'frame', 'frameset',
        'object', 'embed', 'applet', 'link', 'meta',
        'form', 'input', 'button', 'select', 'textarea',
        'video', 'audio', 'source', 'track',
        'noscript', 'template', 'slot'
    ]);

    if (DANGEROUS_TAGS.has(tagName)) {
        return null; // Remove entirely
    }

    // Check if tag is allowed
    const ALLOWED_TAGS = new Set([
        'p', 'br', 'strong', 'em', 'u', 's', 'sub', 'sup',
        'ul', 'ol', 'li',
        'h2', 'h3', 'h4', 'h5', 'h6',
        'blockquote', 'hr',
        'a', 'img',
        'table', 'thead', 'tbody', 'tr', 'th', 'td',
        'div', 'span'
    ]);

    if (!ALLOWED_TAGS.has(tagName)) {
        // For unrecognized tags, if closing tag, allow it (to not break structure)
        // If opening tag, strip it but keep content
        if (isClosing) return tag;
        // Strip the tag but keep content
        return '';
    }

    // Process attributes for allowed tags
    const ALLOWED_ATTRIBUTES = {
        'a': ['href', 'title', 'target', 'rel'],
        'img': ['src', 'alt', 'title', 'width', 'height'],
        'table': ['class'],
        'th': ['scope'],
        'td': ['colspan', 'rowspan'],
        'div': ['class'],
        'span': ['class'],
        '*': ['class', 'id']
    };

    const ALLOWED_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];
    const ALLOWED_CLASSES = new Set([
        'text-primary', 'text-secondary', 'text-success', 'text-danger', 'text-warning', 'text-info',
        'bg-primary', 'bg-secondary', 'bg-success', 'bg-danger', 'bg-warning', 'bg-info',
        'fw-bold', 'fw-normal', 'fst-italic', 'text-center', 'text-start', 'text-end',
        'd-block', 'd-inline', 'd-flex', 'd-none', 'w-100', 'w-50', 'w-25', 'w-75',
        'm-0', 'm-1', 'm-2', 'm-3', 'm-4', 'm-5',
        'mt-0', 'mt-1', 'mt-2', 'mt-3', 'mt-4', 'mt-5',
        'mb-0', 'mb-1', 'mb-2', 'mb-3', 'mb-4', 'mb-5',
        'ms-0', 'ms-1', 'ms-2', 'ms-3', 'ms-4', 'ms-5',
        'me-0', 'me-1', 'me-2', 'me-3', 'me-4', 'me-5',
        'p-0', 'p-1', 'p-2', 'p-3', 'p-4', 'p-5',
        'pt-0', 'pt-1', 'pt-2', 'pt-3', 'pt-4', 'pt-5',
        'pb-0', 'pb-1', 'pb-2', 'pb-3', 'pb-4', 'pb-5',
        'ps-0', 'ps-1', 'ps-2', 'ps-3', 'ps-4', 'ps-5',
        'pe-0', 'pe-1', 'pe-2', 'pe-3', 'pe-4', 'pe-5',
        'text-start', 'text-center', 'text-end',
        'fw-light', 'fw-semibold', 'fw-bold',
        'fst-italic', 'fst-normal',
        'text-lowercase', 'text-uppercase', 'text-capitalize',
        'lh-1', 'lh-sm', 'lh-base', 'lh-lg',
        'small', 'lead',
        'list-unstyled', 'list-inline',
        'img-fluid', 'img-thumbnail', 'rounded', 'rounded-circle',
        'shadow', 'shadow-sm', 'shadow-lg',
        'border', 'border-0', 'border-primary', 'border-secondary',
        'border-success', 'border-danger', 'border-warning', 'border-info'
    ]);

    const DANGEROUS_ATTRIBUTES = new Set([
        'onclick', 'ondblclick', 'onmousedown', 'onmouseup', 'onmouseover',
        'onmouseout', 'onmouseenter', 'onmouseleave', 'onmousemove',
        'onkeydown', 'onkeyup', 'onkeypress', 'onfocus', 'onblur',
        'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect',
        'onload', 'onunload', 'onerror', 'onresize', 'onscroll',
        'oncontextmenu', 'ondrag', 'ondrop', 'onwheel',
        'style', 'onanimationstart', 'onanimationend', 'onanimationiteration',
        'ontransitionstart', 'ontransitionend', 'ontransitioncancel'
    ]);


    // Parse attributes from the tag
    let result = tag;
    if (!isClosing) {
        // Extract attributes
        const attrRegex = /(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g;
        let newTag = tag.replace(attrRegex, (match, attrName, doubleQuoted, singleQuoted, unquoted) => {
            const name = attrName.toLowerCase();
            const attrValue = doubleQuoted || singleQuoted || unquoted || '';

            // Remove dangerous attributes
            if (name.startsWith('on') || ['style', 'onclick', 'ondblclick', 'onmousedown', 'onmouseup', 'onmouseover', 'onmouseout', 'onmouseenter', 'onmouseleave', 'onmousemove', 'onkeydown', 'onkeyup', 'onkeypress', 'onfocus', 'onblur', 'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect', 'onload', 'onunload', 'onerror', 'onresize', 'onscroll', 'oncontextmenu', 'ondrag', 'ondrop', 'onwheel', 'oncontextmenu', 'ondrag', 'ondrop', 'onwheel', 'onanimationstart', 'onanimationend', 'onanimationiteration', 'ontransitionstart', 'ontransitionend', 'ontransitioncancel'].includes(name.toLowerCase())) {
                return ''; // Remove dangerous attribute
            }

            // Check if attribute is allowed for this tag
            const allowedAttrs = ALLOWED_ATTRIBUTES[tagName] || ALLOWED_ATTRIBUTES['*'] || [];
            if (!allowedAttrs.includes(name)) {
                return ''; // Remove disallowed attribute
            }

            // Sanitize href/src
            if (['href', 'src'].includes(name)) {
                const value = attrValue.trim();
                try {
                    const url = new URL(value, 'http://example.com');
                    if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
                        return ''; // Remove disallowed protocol
                    }
                    // Valid URL, keep as-is
                } catch {
                    return ''; // Invalid URL, remove attribute
                }
            }

            // Sanitize class attribute
            if (name === 'class') {
                const classes = attrValue.split(/\s+/).filter(c => c && ALLOWED_CLASSES.has(c));
                if (classes.length === 0) return '';
                return `${name}="${classes.join(' ')}"`;
            }

            return match; // Keep allowed attribute as-is
        });

        return newTag;
    }

    return result;
}

/**
 * Sanitize plain text (escape HTML entities)
 * @param {string} text - Text to sanitize
 * @returns {string} Sanitized text
 */
export function sanitizeText(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * Sanitize for use in HTML attribute
 * @param {string} text - Text to sanitize
 * @returns {string} Sanitized text
 */
export function sanitizeAttribute(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Check if HTML is safe (no dangerous content)
 * @param {string} html - HTML to check
 * @returns {boolean} True if safe
 */
export function isSafeHtml(html) {
    if (!html || typeof html !== 'string') return true;

    const dangerousPatterns = [
        /<script/i,
        /javascript:/i,
        /data:/i,
        /vbscript:/i,
        /on\w+\s*=/i,
        /<iframe/i,
        /<object/i,
        /<embed/i,
        /<style/i,
        /expression\s*\(/i
    ];

    return !dangerousPatterns.some(pattern => pattern.test(html));
}

/**
 * Truncate HTML safely
 * @param {string} html - HTML to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} Truncated HTML
 */
export function truncateHtml(html, maxLength = 500) {
    if (!html || typeof html !== 'string') return '';
    if (html.length <= maxLength) return html;

    const sanitized = sanitizeHtml(html);

    if (sanitized.length <= maxLength) return sanitized;

    let truncated = sanitized.slice(0, maxLength);
    const lastTagEnd = truncated.lastIndexOf('>');
    if (lastTagEnd > maxLength * 0.8) {
        truncated = truncated.slice(0, lastTagEnd + 1);
    }

    return truncated + '...';
}

export default {
    sanitizeHtml,
    sanitizeText,
    sanitizeAttribute,
    isSafeHtml,
    truncateHtml
};
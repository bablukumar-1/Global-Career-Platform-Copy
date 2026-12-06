import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'del',
  'sup',
  'sub',
  'ul',
  'ol',
  'li',
  'a',
  'hr',
  'span',
  'div',
  'blockquote'
];

const COLOR_REGEX = [
  /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/,
  /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i,
  /^[a-zA-Z]{3,20}$/
];

const SANITIZE_OPTIONS = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    '*': ['style']
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    a: ['http', 'https', 'mailto']
  },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  allowedStyles: {
    '*': {
      color: COLOR_REGEX,
      'background-color': [...COLOR_REGEX, /^transparent$/i],
      'font-family': [/^[a-zA-Z0-9\s,'"-]{1,80}$/],
      'font-size': [/^\d{1,3}(?:\.\d{1,2})?(?:px|em|rem|%)$/],
      'text-align': [/^(?:left|center|right|justify)$/],
      'line-height': [/^(?:\d(?:\.\d{1,2})?|normal)$/],
      'margin-left': [/^\d{1,3}(?:\.\d{1,2})?(?:px|em|rem|%)$/],
      'padding-left': [/^\d{1,3}(?:\.\d{1,2})?(?:px|em|rem|%)$/]
    }
  },
  transformTags: {
    a: (_tagName, attribs) => {
      if (!attribs.href) {
        return { tagName: 'span', attribs: {} };
      }
      return {
        tagName: 'a',
        attribs: {
          href: attribs.href,
          target: '_blank',
          rel: 'noopener noreferrer'
        }
      };
    }
  }
};

/**
 * Sanitizes employer-submitted rich text HTML using a strict tag/attribute/CSS allowlist.
 *
 * @param {string | null | undefined} input
 * @returns {string | null}
 */
export function sanitizeJobHtml(input) {
  if (input === null || input === undefined) {
    return null;
  }
  const raw = String(input).trim();
  if (!raw) {
    return null;
  }
  const cleaned = sanitizeHtml(raw, SANITIZE_OPTIONS).trim();
  return cleaned || null;
}

/**
 * Extracts plain text from HTML for length validation and search/excerpt safety.
 *
 * @param {string | null | undefined} html
 * @returns {string}
 */
export function stripHtmlToText(html) {
  if (!html) {
    return '';
  }
  return sanitizeHtml(String(html), { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Converts a display name into a clean lowercase hyphenated URL/database slug.
 *
 * @param {string} input
 * @returns {string}
 */
export function slugify(input) {
  return String(input)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

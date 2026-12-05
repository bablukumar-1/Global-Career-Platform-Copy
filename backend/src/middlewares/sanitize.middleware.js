/**
 * Recursively removes keys starting with `$` or containing `.` from objects
 * to mitigate MongoDB operator injection.
 *
 * @param {unknown} value - Input object or array.
 * @returns {unknown}
 */
function sanitizeValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (value !== null && typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = sanitizeValue(val);
    }
    return clean;
  }
  return value;
}

/**
 * Express middleware that sanitizes `req.body`, `req.query`, and `req.params`
 * against MongoDB operator injection.
 *
 * @param {import('express').Request} req - Incoming HTTP request.
 * @param {import('express').Response} _res - Outgoing HTTP response.
 * @param {import('express').NextFunction} next - Express next callback.
 * @returns {void}
 */
export function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = /** @type {Record<string, unknown>} */ (sanitizeValue(req.query));
    for (const key of Object.keys(req.query)) {
      delete req.query[key];
    }
    Object.assign(req.query, sanitizedQuery);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = /** @type {Record<string, string>} */ (sanitizeValue(req.params));
  }
  next();
}

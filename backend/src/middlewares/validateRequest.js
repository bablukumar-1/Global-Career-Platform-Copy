/**
 * Creates an Express middleware that validates `req.body`, `req.query`, and `req.params`
 * against provided Zod schemas before reaching the route controller.
 *
 * @param {{
 *   body?: import('zod').ZodTypeAny,
 *   query?: import('zod').ZodTypeAny,
 *   params?: import('zod').ZodTypeAny
 * }} schemas - Object containing optional Zod schemas for request parts.
 * @returns {import('express').RequestHandler}
 */
export function validateRequest(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

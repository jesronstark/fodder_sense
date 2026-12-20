'use strict';

/**
 * Zod validation middleware.
 * Usage: validate({ body: schema, query: schema, params: schema })
 * Parsed (and coerced) values replace the originals.
 */
function validate(schemas = {}) {
  return (req, _res, next) => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params);
      if (schemas.query) req.query = schemas.query.parse(req.query);
      if (schemas.body) req.body = schemas.body.parse(req.body);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = validate;

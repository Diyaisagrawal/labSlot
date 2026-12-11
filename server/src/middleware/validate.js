import { HttpError } from '../utils/HttpError.js';

/** Parses req[source] with a zod schema; the parsed result lands in req.valid. */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const { path, message } = result.error.issues[0];
    throw new HttpError(400, path.length ? `${path.join('.')}: ${message}` : message);
  }
  req.valid = { ...req.valid, ...result.data };
  next();
};

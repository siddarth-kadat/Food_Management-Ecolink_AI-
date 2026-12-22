const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');

function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(422).json({
      detail: err.errors.map((e) => ({
        loc: ['body', ...e.path],
        msg: e.message,
        type: e.code,
      })),
    });
  }

  if (err instanceof AppError) {
    if (err.headers) {
      Object.entries(err.headers).forEach(([k, v]) => res.setHeader(k, v));
    }
    return res.status(err.statusCode).json({ detail: err.detail });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({ detail: 'Internal server error' });
}

module.exports = errorHandler;

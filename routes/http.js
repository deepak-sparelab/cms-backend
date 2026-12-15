const { z, ZodError } = require('zod');
const { MulterError } = require('multer');
const { createHash } = require('node:crypto');

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, publicCode: code });
}
function required(value) {
  if (!value) fail(404, 'NOT_FOUND', 'Resource not found');
  return value;
}
const uuid = z.uuid();
const digest = (value) => createHash('sha256').update(value).digest('hex');
const send = (res, data, status = 200) => res.status(status).json({ data });
function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  function respond(status, code, message, details) {
    if (status >= 500) req.log?.error({ code, errorType: error.name, frames: error.stack?.split('\n').slice(1) }, 'Request failed');
    return res.status(status).json({ error: { code, message, details }, requestId: req.id });
  }

  if (error.publicCode) return respond(error.status, error.publicCode, error.message);
  if (error instanceof ZodError) {
    return respond(422, 'VALIDATION_ERROR', 'Invalid request', error.issues.map(({ path, message }) => ({ path: path.join('.'), message })));
  } else if ((error instanceof MulterError && error.code === 'LIMIT_FILE_SIZE') ||
      error.type === 'entity.too.large') {
    return respond(413, 'PAYLOAD_TOO_LARGE', 'Payload is too large');
  } else if (error instanceof MulterError || error.status === 400 || error instanceof URIError) {
    return respond(400, 'INVALID_REQUEST', 'Malformed request');
  } else if (error.status === 415) {
    return respond(415, 'UNSUPPORTED_MEDIA', 'Unsupported request format');
  } else if (error.code === '23505') {
    return respond(409, 'CONFLICT', 'Resource already exists');
  } else if (error.code === '22P05' || error.code === '22021') {
    return respond(422, 'VALIDATION_ERROR', 'Unsupported text encoding');
  } else if (['ECONNREFUSED','ETIMEDOUT','ECONNRESET','ENOTFOUND','EAI_AGAIN','57P01','57014','53300','40001','40P01'].includes(error.code) ||
      String(error.code).startsWith('08') || /connection terminated|timeout exceeded when trying to connect/i.test(error.message ?? '')) {
    return respond(503, 'DEPENDENCY_UNAVAILABLE', 'Service temporarily unavailable');
  }
  return respond(500, 'INTERNAL_ERROR', 'An unexpected error occurred');
}
module.exports = { fail, required, uuid, digest, send, errorHandler };

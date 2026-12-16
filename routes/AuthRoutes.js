const express = require('express');
const { rateLimit } = require('express-rate-limit');

module.exports = function authRoutes(auth) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 900000, limit: 15, skipSuccessfulRequests: true });
  router.use(require('cookie-parser')(), auth.checkOrigin);
  router.post('/refresh', auth.refresh);
  router.post('/login', limit, auth.login);
  router.post('/logout', (req, res, next) =>
    req.get('Authorization') || !req.cookies.cms_refresh
      ? auth.authenticate(req, res, next)
      : next(), auth.logout);
  return router;
};

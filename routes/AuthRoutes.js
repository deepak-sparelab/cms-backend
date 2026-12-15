const express = require('express');
const { rateLimit } = require('express-rate-limit');

module.exports = function authRoutes(auth) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 900000, limit: 15, skipSuccessfulRequests: true });
  router.post('/login', limit, auth.login);
  router.post('/logout', auth.authenticate, auth.logout);
  return router;
};

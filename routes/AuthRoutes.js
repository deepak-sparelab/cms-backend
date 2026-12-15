const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { accountKey } = require("./http");

module.exports = function authRoutes(auth) {
  const router = express.Router();
  const byIp = rateLimit({ windowMs: 900000, limit: 60 });
  const byAccount = rateLimit({ windowMs: 900000, limit: 10, keyGenerator: accountKey });

  router.post("/login", auth.origin, byIp, byAccount, auth.login);
  router.post("/refresh", auth.origin, auth.refresh);
  router.post("/logout", auth.origin, auth.logout);
  router.post("/forgot-password", byIp, byAccount, auth.forgot);
  router.post("/reset-password", byIp, auth.consume("reset"));
  router.post("/accept-invite", byIp, auth.consume("invite"));

  router.get("/me", auth.authenticate, auth.me);
  router.get("/sessions", auth.authenticate, auth.sessions);
  router.delete("/sessions/:id", auth.authenticate, auth.revoke);
  return router;
};

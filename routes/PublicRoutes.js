const express = require("express");
const { documentKind } = require("./http");

module.exports = function publicRoutes(content) {
  const router = express.Router();
  router.get("/pages/:slug", documentKind("page"), content.public);
  router.get("/navigation", documentKind("navigation"), content.public);
  router.get("/settings", documentKind("settings"), content.public);
  return router;
};

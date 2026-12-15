const express = require('express');

module.exports = function publicRoutes(content) {
  const router = express.Router();
  router.get('/pages/home', content.public);
  return router;
};

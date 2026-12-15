const express = require('express');

module.exports = function contentRoutes(content, authenticate) {
  const router = express.Router();
  router.get('/home', authenticate, content.home);
  router.get('/pages/:id/draft', authenticate, content.draft);
  router.put('/pages/:id/draft', authenticate, content.save);
  router.post('/pages/:id/publish', authenticate, content.publish);
  return router;
};

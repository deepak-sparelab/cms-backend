const express = require('express');

module.exports = function publicRoutes(content) {
  const router = express.Router();
  router.get('/pages/home', content.public);
  router.get('/pages/home/design', content.design);
  router.use('/vehicles', require('./vehicles').vehicleRoutes());
  return router;
};

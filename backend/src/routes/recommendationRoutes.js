const express = require('express');
const recommendationController = require('../controllers/recommendationController');
const { requireRoles, ROLE_RESTAURANT } = require('../middleware/auth');

const router = express.Router();

router.post(
  '/recommendations/generate',
  requireRoles(ROLE_RESTAURANT),
  recommendationController.generateRecommendation
);

module.exports = router;

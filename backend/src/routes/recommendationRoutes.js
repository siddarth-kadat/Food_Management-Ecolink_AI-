const express = require('express');
const recommendationController = require('../controllers/recommendationController');
const { getCurrentUserOptional } = require('../middleware/auth');

const router = express.Router();

router.post(
  '/recommendations/generate',
  getCurrentUserOptional,
  recommendationController.generateRecommendation
);

module.exports = router;

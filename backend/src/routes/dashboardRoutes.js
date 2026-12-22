const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { getCurrentUser } = require('../middleware/auth');

const router = express.Router();

router.get('/stats', getCurrentUser, dashboardController.getStats);

module.exports = router;

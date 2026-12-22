const express = require('express');
const ngoController = require('../controllers/ngoController');
const { requireRoles, ROLE_NGO } = require('../middleware/auth');

const router = express.Router();

router.use(requireRoles(ROLE_NGO));

router.get('/recommendations', ngoController.getRecommendations);
router.post('/recommendations/:recommendation_id/accept', ngoController.acceptRecommendation);
router.post('/donations/:donation_id/distribute', ngoController.distributeSupplies);
router.post('/donations/:donation_id/receive', ngoController.receiveSupplies);

module.exports = router;

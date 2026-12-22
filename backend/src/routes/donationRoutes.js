const express = require('express');
const donationController = require('../controllers/donationController');
const {
  getCurrentUserOptional,
  requireRoles,
  ROLE_RESTAURANT,
  ROLE_VOLUNTEER,
} = require('../middleware/auth');

const router = express.Router();

router.post('/donations', getCurrentUserOptional, donationController.addDonation);
router.get(
  '/donations/history',
  requireRoles(ROLE_RESTAURANT, ROLE_VOLUNTEER),
  donationController.getHistory
);
router.get(
  '/donations/:donation_id/track',
  requireRoles(ROLE_RESTAURANT, ROLE_VOLUNTEER),
  donationController.getTracking
);

module.exports = router;

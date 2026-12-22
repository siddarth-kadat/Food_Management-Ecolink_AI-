const express = require('express');
const volunteerController = require('../controllers/volunteerController');
const { requireRoles, ROLE_VOLUNTEER } = require('../middleware/auth');

const router = express.Router();

router.use(requireRoles(ROLE_VOLUNTEER));

router.get('/deliveries/available', volunteerController.getAvailableDeliveries);
router.get('/deliveries/my', volunteerController.getMyDeliveries);
router.post('/deliveries/:delivery_id/accept', volunteerController.acceptTask);
router.post('/deliveries/:delivery_id/pickup', volunteerController.confirmPickup);
router.post('/deliveries/:delivery_id/deliver', volunteerController.confirmDelivery);

module.exports = router;

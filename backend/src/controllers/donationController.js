const { z } = require('zod');
const donationService = require('../services/donationService');
const { formatDonationResponse, formatDeliveryResponse } = require('../utils/helpers');
const { AppError } = require('../utils/errors');

const createDonationSchema = z.object({
  food_type: z.string(),
  quantity: z.coerce.number().int().positive(),
  expiry_time: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)) && Date.parse(val) > Date.now(), {
      message: 'expiry_time must be a valid future datetime',
    }),
  pickup_location: z.string(),
});

async function addDonation(req, res, next) {
  try {
    const payload = createDonationSchema.parse(req.body);
    const restaurantId = req.user ? parseInt(req.user.sub, 10) : null;
    const donation = await donationService.createDonation(payload, restaurantId);
    return res.status(201).json(formatDonationResponse(donation));
  } catch (err) {
    return next(err);
  }
}

async function getHistory(req, res, next) {
  try {
    const userId = parseInt(req.user.sub, 10);
    const role = req.user.role;
    const rows =
      role === 'Volunteer'
        ? await donationService.getVolunteerDonationHistory(userId)
        : await donationService.getRestaurantDonations(userId);
    return res.status(200).json(rows.map(formatDonationResponse));
  } catch (err) {
    return next(err);
  }
}

async function getTracking(req, res, next) {
  try {
    const donationId = parseInt(req.params.donation_id, 10);
    if (Number.isNaN(donationId)) {
      throw new AppError(422, 'Invalid donation_id');
    }
    const userId = parseInt(req.user.sub, 10);
    const role = req.user.role;
    const data = await donationService.trackDonationStatus(donationId, userId, role);

    const response = {
      ...formatDonationResponse(data.donation),
      delivery: data.delivery ? formatDeliveryResponse(data.delivery, null, data.ngoName) : null,
    };
    return res.status(200).json(response);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createDonationSchema,
  addDonation,
  getHistory,
  getTracking,
};

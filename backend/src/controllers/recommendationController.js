const donationService = require('../services/donationService');
const recommendationService = require('../services/recommendationService');
const { createDonationSchema } = require('./donationController');

async function generateRecommendation(req, res, next) {
  try {
    const payload = createDonationSchema.parse(req.body);
    const restaurantId = req.user ? parseInt(req.user.sub, 10) : null;
    const donation = await donationService.createDonation(payload, restaurantId);
    const result = await recommendationService.getRecommendation(donation);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  generateRecommendation,
};

const ngoService = require('../services/ngoService');
const { parseQuantity } = require('../utils/helpers');
const { AppError } = require('../utils/errors');

async function getRecommendations(req, res, next) {
  try {
    const ngoId = parseInt(req.user.sub, 10);
    const rows = await ngoService.getNgoRecommendations(ngoId);
    const formatted = rows.map((r) => ({
      recommendation_id: r.recommendation_id,
      donation_id: r.donation_id,
      ngo_id: r.ngo_id,
      confidence_score: r.confidence_score,
      priority_score: r.priority_score,
      delivery_risk: r.delivery_risk,
      recommendation_explanation: r.recommendation_explanation,
      created_at: r.created_at,
      donation: {
        id: r.donation_id,
        food_type: r.food_type,
        quantity: parseQuantity(r.quantity),
        expiry_time: r.expiry_time,
        pickup_location: r.pickup_location,
        status: r.donation_status,
      },
    }));
    return res.status(200).json(formatted);
  } catch (err) {
    return next(err);
  }
}

async function acceptRecommendation(req, res, next) {
  try {
    const recommendationId = parseInt(req.params.recommendation_id, 10);
    if (Number.isNaN(recommendationId)) {
      throw new AppError(422, 'Invalid recommendation_id');
    }
    const ngoId = parseInt(req.user.sub, 10);
    const delivery = await ngoService.acceptRecommendation(recommendationId, ngoId);
    return res.status(200).json({
      success: true,
      message: 'Recommendation accepted successfully',
      delivery_id: delivery.delivery_id,
      donation_id: delivery.donation_id,
    });
  } catch (err) {
    return next(err);
  }
}

async function distributeSupplies(req, res, next) {
  try {
    const donationId = parseInt(req.params.donation_id, 10);
    if (Number.isNaN(donationId)) {
      throw new AppError(422, 'Invalid donation_id');
    }
    const ngoId = parseInt(req.user.sub, 10);
    const result = await ngoService.distributeSupplies(donationId, ngoId);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function receiveSupplies(req, res, next) {
  try {
    const donationId = parseInt(req.params.donation_id, 10);
    if (Number.isNaN(donationId)) {
      throw new AppError(422, 'Invalid donation_id');
    }
    const ngoId = parseInt(req.user.sub, 10);
    const result = await ngoService.receiveSupplies(donationId, ngoId);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getRecommendations,
  acceptRecommendation,
  distributeSupplies,
  receiveSupplies,
};

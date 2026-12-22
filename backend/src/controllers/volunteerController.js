const volunteerService = require('../services/volunteerService');
const { formatDeliveryResponse } = require('../utils/helpers');
const { AppError } = require('../utils/errors');

function mapDeliveryWithJoinedDonation(row) {
  const donationRow = row.food_type
    ? {
        donation_id: row.donation_id,
        food_type: row.food_type,
        quantity: row.quantity,
        expiry_time: row.expiry_time,
        pickup_location: row.pickup_location,
        status: row.donation_status,
      }
    : null;
  return formatDeliveryResponse(row, donationRow, row.ngo_name);
}

async function getAvailableDeliveries(req, res, next) {
  try {
    const rows = await volunteerService.getAvailableDeliveries();
    return res.status(200).json(rows.map(mapDeliveryWithJoinedDonation));
  } catch (err) {
    return next(err);
  }
}

async function getMyDeliveries(req, res, next) {
  try {
    const volunteerId = parseInt(req.user.sub, 10);
    const rows = await volunteerService.getVolunteerDeliveries(volunteerId);
    return res.status(200).json(rows.map(mapDeliveryWithJoinedDonation));
  } catch (err) {
    return next(err);
  }
}

async function acceptTask(req, res, next) {
  try {
    const deliveryId = parseInt(req.params.delivery_id, 10);
    if (Number.isNaN(deliveryId)) {
      throw new AppError(422, 'Invalid delivery_id');
    }
    const volunteerId = parseInt(req.user.sub, 10);
    const row = await volunteerService.acceptDeliveryTask(deliveryId, volunteerId);
    return res.status(200).json(mapDeliveryWithJoinedDonation(row));
  } catch (err) {
    return next(err);
  }
}

async function confirmPickup(req, res, next) {
  try {
    const deliveryId = parseInt(req.params.delivery_id, 10);
    if (Number.isNaN(deliveryId)) {
      throw new AppError(422, 'Invalid delivery_id');
    }
    const volunteerId = parseInt(req.user.sub, 10);
    const row = await volunteerService.confirmPickup(deliveryId, volunteerId);
    return res.status(200).json(mapDeliveryWithJoinedDonation(row));
  } catch (err) {
    return next(err);
  }
}

async function confirmDelivery(req, res, next) {
  try {
    const deliveryId = parseInt(req.params.delivery_id, 10);
    if (Number.isNaN(deliveryId)) {
      throw new AppError(422, 'Invalid delivery_id');
    }
    const volunteerId = parseInt(req.user.sub, 10);
    const row = await volunteerService.confirmDelivery(deliveryId, volunteerId);
    return res.status(200).json(mapDeliveryWithJoinedDonation(row));
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAvailableDeliveries,
  getMyDeliveries,
  acceptTask,
  confirmPickup,
  confirmDelivery,
};

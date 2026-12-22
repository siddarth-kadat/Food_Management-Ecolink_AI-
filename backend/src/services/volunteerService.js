const { getClient } = require('../config/db');
const deliveryRepo = require('../repositories/deliveryRepo');
const donationRepo = require('../repositories/donationRepo');
const { AppError } = require('../utils/errors');

async function getAvailableDeliveries() {
  return deliveryRepo.findAvailableWithDonation();
}

async function getVolunteerDeliveries(volunteerId) {
  return deliveryRepo.findByVolunteerIdWithDonation(volunteerId);
}

async function acceptDeliveryTask(deliveryId, volunteerId) {
  const delivery = await deliveryRepo.findById(deliveryId);
  if (!delivery) {
    throw new AppError(404, 'Delivery task not found');
  }

  if (delivery.volunteer_id !== null && delivery.volunteer_id !== undefined) {
    throw new AppError(409, 'Delivery task has already been claimed by another volunteer');
  }

  await deliveryRepo.assignVolunteer(deliveryId, volunteerId);
  return deliveryRepo.findWithDonationByDeliveryId(deliveryId);
}

async function confirmPickup(deliveryId, volunteerId) {
  const delivery = await deliveryRepo.findByIdAndVolunteer(deliveryId, volunteerId);
  if (!delivery) {
    throw new AppError(404, 'Delivery task not found or not assigned to you');
  }

  if (delivery.pickup_status === 'Picked Up') {
    throw new AppError(409, 'Donation has already been picked up');
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');
    await deliveryRepo.markPickedUp(deliveryId, new Date(), client);
    await donationRepo.updateStatus(delivery.donation_id, 'Picked Up', client);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return deliveryRepo.findWithDonationByDeliveryId(deliveryId);
}

async function confirmDelivery(deliveryId, volunteerId) {
  const delivery = await deliveryRepo.findByIdAndVolunteer(deliveryId, volunteerId);
  if (!delivery) {
    throw new AppError(404, 'Delivery task not found or not assigned to you');
  }

  if (delivery.pickup_status !== 'Picked Up') {
    throw new AppError(400, 'Cannot confirm delivery before pickup has been completed');
  }

  if (delivery.delivery_status === 'Delivered') {
    throw new AppError(409, 'Donation has already been delivered');
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');
    await deliveryRepo.markDelivered(deliveryId, new Date(), client);
    await donationRepo.updateStatus(delivery.donation_id, 'Delivered', client);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return deliveryRepo.findWithDonationByDeliveryId(deliveryId);
}

module.exports = {
  getAvailableDeliveries,
  getVolunteerDeliveries,
  acceptDeliveryTask,
  confirmPickup,
  confirmDelivery,
};

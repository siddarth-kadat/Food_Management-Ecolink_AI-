const { getClient } = require('../config/db');
const recommendationRepo = require('../repositories/recommendationRepo');
const donationRepo = require('../repositories/donationRepo');
const deliveryRepo = require('../repositories/deliveryRepo');
const { AppError } = require('../utils/errors');

async function getNgoRecommendations(ngoId) {
  return recommendationRepo.findByNgoIdWithDonation(ngoId);
}

async function acceptRecommendation(recommendationId, ngoId) {
  const recommendation = await recommendationRepo.findById(recommendationId);
  if (!recommendation) {
    throw new AppError(404, 'Recommendation not found');
  }

  if (recommendation.ngo_id !== ngoId) {
    throw new AppError(403, 'This recommendation belongs to another NGO');
  }

  const donation = await donationRepo.findById(recommendation.donation_id);
  if (!donation) {
    throw new AppError(404, 'Donation not found');
  }

  if (donation.status !== 'Available') {
    throw new AppError(409, `Donation is already ${donation.status}`);
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');
    await donationRepo.updateStatus(donation.donation_id, 'Claimed', client);
    const delivery = await deliveryRepo.createDelivery(
      {
        donation_id: donation.donation_id,
        volunteer_id: null,
        pickup_status: 'Pending',
        delivery_status: 'Pending',
      },
      client
    );
    await client.query('COMMIT');
    return delivery;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function distributeSupplies(donationId, ngoId) {
  const recommendation = await recommendationRepo.findByDonationAndNgo(donationId, ngoId);
  if (!recommendation) {
    throw new AppError(404, 'Donation match not found for this NGO');
  }

  const donation = await donationRepo.findById(donationId);
  if (!donation) {
    throw new AppError(404, 'Donation not found');
  }

  if (donation.status !== 'Delivered') {
    throw new AppError(409, `Cannot distribute a donation that is ${donation.status}`);
  }

  await donationRepo.updateStatus(donation.donation_id, 'Distributed');
  return { success: true, message: 'Donation supplies distributed successfully' };
}

async function receiveSupplies(donationId, ngoId) {
  const recommendation = await recommendationRepo.findByDonationAndNgo(donationId, ngoId);
  if (!recommendation) {
    throw new AppError(404, 'Donation match not found for this NGO');
  }

  const donation = await donationRepo.findById(donationId);
  if (!donation) {
    throw new AppError(404, 'Donation not found');
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');
    await donationRepo.updateStatus(donation.donation_id, 'Delivered', client);
    await deliveryRepo.markReceivedByNgo(donation.donation_id, client);
    await client.query('COMMIT');
    return { success: true, message: 'Donation marked as Delivered (Received)' };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  getNgoRecommendations,
  acceptRecommendation,
  distributeSupplies,
  receiveSupplies,
};

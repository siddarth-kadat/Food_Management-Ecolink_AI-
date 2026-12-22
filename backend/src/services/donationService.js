const bcrypt = require('bcryptjs');
const donationRepo = require('../repositories/donationRepo');
const userRepo = require('../repositories/userRepo');
const deliveryRepo = require('../repositories/deliveryRepo');
const { AppError } = require('../utils/errors');

async function createDonation(donationInput, restaurantId = null) {
  let resolvedRestaurantId = restaurantId;

  if (!resolvedRestaurantId) {
    let restaurant = await userRepo.findFirstByRole('Restaurant');
    if (!restaurant) {
      const hashedPassword = await bcrypt.hash('hashedpassword123', 10);
      restaurant = await userRepo.createUser({
        name: 'EcoLink Partner Restaurant',
        email: 'restaurant@ecolink.ai',
        password: hashedPassword,
        role: 'Restaurant',
      });
    }
    resolvedRestaurantId = restaurant.user_id;
  }

  return donationRepo.createDonation({
    restaurant_id: resolvedRestaurantId,
    food_type: donationInput.food_type,
    quantity: String(donationInput.quantity),
    expiry_time: new Date(donationInput.expiry_time),
    pickup_location: donationInput.pickup_location,
    status: 'Available',
  });
}

async function getRestaurantDonations(restaurantId) {
  return donationRepo.findByRestaurantId(restaurantId);
}

async function getVolunteerDonationHistory(volunteerId) {
  const rows = await deliveryRepo.findByVolunteerIdWithDonation(volunteerId);
  return rows.map((row) => ({
    donation_id: row.donation_id,
    restaurant_id: row.restaurant_id,
    food_type: row.food_type,
    quantity: row.quantity,
    expiry_time: row.expiry_time,
    pickup_location: row.pickup_location,
    status: row.donation_status,
    created_at: row.donation_created_at,
  }));
}

async function trackDonationStatus(donationId, userId, role) {
  const data = await donationRepo.findByIdWithTracking(donationId);
  if (!data) {
    throw new AppError(404, 'Donation not found');
  }

  if (role === 'Restaurant') {
    if (data.donation.restaurant_id !== userId) {
      throw new AppError(403, 'Access denied to this donation tracking route.');
    }
  } else if (role === 'Volunteer') {
    if (!data.delivery || data.delivery.volunteer_id !== userId) {
      throw new AppError(403, 'Access denied. You are not the assigned volunteer courier.');
    }
  }

  return data;
}

module.exports = {
  createDonation,
  getRestaurantDonations,
  getVolunteerDonationHistory,
  trackDonationStatus,
};

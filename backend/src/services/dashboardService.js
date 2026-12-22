const donationRepo = require('../repositories/donationRepo');
const recommendationRepo = require('../repositories/recommendationRepo');
const deliveryRepo = require('../repositories/deliveryRepo');
const { parseQuantity } = require('../utils/helpers');

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDERED_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

async function getDashboardStats(userId, role) {
  let donations = [];

  if (role === 'Restaurant') {
    donations = await donationRepo.findByRestaurantId(userId);
  } else if (role === 'NGO') {
    const recs = await recommendationRepo.findByNgoIdWithDonation(userId);
    donations = recs.map((r) => ({
      donation_id: r.donation_id,
      food_type: r.food_type,
      quantity: r.quantity,
      pickup_location: r.pickup_location,
      status: r.donation_status,
      created_at: r.donation_created_at,
    }));
  } else if (role === 'Volunteer') {
    const dels = await deliveryRepo.findByVolunteerIdWithDonation(userId);
    donations = dels.map((d) => ({
      donation_id: d.donation_id,
      food_type: d.food_type,
      quantity: d.quantity,
      pickup_location: d.pickup_location,
      status: d.donation_status,
      created_at: d.donation_created_at,
    }));
  } else {
    donations = await donationRepo.findAll();
  }

  const delivered = donations.filter((d) => d.status === 'Delivered' || d.status === 'Distributed');
  const active = donations.filter((d) => d.status === 'Available' || d.status === 'Claimed');

  const mealsDonated = delivered.reduce((sum, d) => sum + parseQuantity(d.quantity), 0);
  const activeCount = active.length;

  const dayTotals = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
  for (const d of donations) {
    if (d.created_at) {
      const dt = new Date(d.created_at);
      const dayName = WEEKDAYS[dt.getUTCDay()];
      if (dayName in dayTotals) {
        dayTotals[dayName] += parseQuantity(d.quantity);
      }
    }
  }

  const trend = ORDERED_DAYS.map((day) => ({ name: day, pounds: dayTotals[day] }));

  const recentDonations = [...donations]
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .slice(0, 3);

  const activities = recentDonations.map((d, i) => ({
    id: `act-${i}`,
    type: d.status === 'Delivered' ? 'pickup' : 'log',
    title: d.status === 'Available' ? `Donation #${d.donation_id} logged` : `Donation #${d.donation_id} status: ${d.status}`,
    desc: `${d.quantity} of ${d.food_type} at ${d.pickup_location}.`,
    time: i === 0 ? 'Just now' : `${i * 2} hours ago`,
  }));

  const totalCount = donations.length;
  const deliveryRate = totalCount > 0 ? `${Math.round((delivered.length / totalCount) * 100)}%` : '0%';
  const matched = donations.filter((d) =>
    ['Claimed', 'Delivered', 'Distributed'].includes(d.status)
  );
  const matchRate = totalCount > 0 ? `${Math.round((matched.length / totalCount) * 100)}%` : '0%';

  return {
    mealsDonated: String(mealsDonated),
    activeDonations: String(activeCount),
    deliverySuccess: deliveryRate,
    matchSuccess: matchRate,
    trend,
    activities,
  };
}

module.exports = {
  getDashboardStats,
};

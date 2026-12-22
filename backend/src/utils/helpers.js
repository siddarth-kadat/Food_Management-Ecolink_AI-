function parseQuantity(qtyRaw) {
  if (typeof qtyRaw === 'number' && !Number.isNaN(qtyRaw)) {
    return Math.trunc(qtyRaw);
  }
  if (typeof qtyRaw === 'string') {
    const digits = qtyRaw.replace(/\D/g, '');
    if (digits.length > 0) {
      return parseInt(digits, 10);
    }
  }
  return 10;
}

function formatDonationResponse(row) {
  if (!row) return null;
  return {
    id: row.donation_id,
    food_type: row.food_type,
    quantity: parseQuantity(row.quantity),
    expiry_time: row.expiry_time,
    pickup_location: row.pickup_location,
    status: row.status,
  };
}

function formatDonationBasic(row, destination = null) {
  if (!row) return null;
  return {
    id: row.donation_id,
    food_type: row.food_type,
    quantity: parseQuantity(row.quantity),
    expiry_time: row.expiry_time,
    pickup_location: row.pickup_location,
    status: row.status,
    destination: destination || 'Hope Mission',
  };
}

function formatDeliveryResponse(row, donationRow = null, destination = null) {
  if (!row) return null;
  return {
    delivery_id: row.delivery_id,
    donation_id: row.donation_id,
    volunteer_id: row.volunteer_id ?? null,
    pickup_status: row.pickup_status,
    delivery_status: row.delivery_status,
    pickup_time: row.pickup_time ?? null,
    delivery_time: row.delivery_time ?? null,
    donation: donationRow ? formatDonationBasic(donationRow, destination) : null,
  };
}

module.exports = {
  parseQuantity,
  formatDonationResponse,
  formatDonationBasic,
  formatDeliveryResponse,
};

const { query } = require('../config/db');

async function createDelivery({ donation_id, volunteer_id = null, pickup_status = 'Pending', delivery_status = 'Pending' }, client = null) {
  const executor = client ? client.query.bind(client) : query;
  const res = await executor(
    `INSERT INTO deliveries (donation_id, volunteer_id, pickup_status, delivery_status)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [donation_id, volunteer_id, pickup_status, delivery_status]
  );
  return res.rows[0];
}

async function findAvailableWithDonation() {
  const sql = `
    SELECT DISTINCT ON (del.delivery_id)
      del.*,
      d.restaurant_id,
      d.food_type,
      d.quantity,
      d.expiry_time,
      d.pickup_location,
      d.status AS donation_status,
      d.created_at AS donation_created_at,
      u.name AS ngo_name
    FROM deliveries del
    JOIN donations d ON d.donation_id = del.donation_id
    LEFT JOIN recommendations r ON r.donation_id = d.donation_id
    LEFT JOIN users u ON u.user_id = r.ngo_id
    WHERE del.volunteer_id IS NULL AND del.delivery_status = $1
    ORDER BY del.delivery_id DESC, r.recommendation_id ASC
  `;
  const res = await query(sql, ['Pending']);
  return res.rows;
}

async function findByVolunteerIdWithDonation(volunteerId) {
  const sql = `
    SELECT DISTINCT ON (del.delivery_id)
      del.*,
      d.restaurant_id,
      d.food_type,
      d.quantity,
      d.expiry_time,
      d.pickup_location,
      d.status AS donation_status,
      d.created_at AS donation_created_at,
      u.name AS ngo_name
    FROM deliveries del
    JOIN donations d ON d.donation_id = del.donation_id
    LEFT JOIN recommendations r ON r.donation_id = d.donation_id
    LEFT JOIN users u ON u.user_id = r.ngo_id
    WHERE del.volunteer_id = $1
    ORDER BY del.delivery_id DESC, r.recommendation_id ASC
  `;
  const res = await query(sql, [volunteerId]);
  return res.rows;
}

async function findById(deliveryId) {
  const res = await query('SELECT * FROM deliveries WHERE delivery_id = $1 LIMIT 1', [deliveryId]);
  return res.rows[0] || null;
}

async function findByIdAndVolunteer(deliveryId, volunteerId) {
  const res = await query(
    'SELECT * FROM deliveries WHERE delivery_id = $1 AND volunteer_id = $2 LIMIT 1',
    [deliveryId, volunteerId]
  );
  return res.rows[0] || null;
}

async function findWithDonationByDeliveryId(deliveryId) {
  const sql = `
    SELECT DISTINCT ON (del.delivery_id)
      del.*,
      d.restaurant_id,
      d.food_type,
      d.quantity,
      d.expiry_time,
      d.pickup_location,
      d.status AS donation_status,
      d.created_at AS donation_created_at,
      u.name AS ngo_name
    FROM deliveries del
    JOIN donations d ON d.donation_id = del.donation_id
    LEFT JOIN recommendations r ON r.donation_id = d.donation_id
    LEFT JOIN users u ON u.user_id = r.ngo_id
    WHERE del.delivery_id = $1
    ORDER BY del.delivery_id DESC, r.recommendation_id ASC
    LIMIT 1
  `;
  const res = await query(sql, [deliveryId]);
  return res.rows[0] || null;
}

async function assignVolunteer(deliveryId, volunteerId) {
  const res = await query(
    'UPDATE deliveries SET volunteer_id = $1 WHERE delivery_id = $2 RETURNING *',
    [volunteerId, deliveryId]
  );
  return res.rows[0] || null;
}

async function markPickedUp(deliveryId, pickupTime, client = null) {
  const executor = client ? client.query.bind(client) : query;
  const res = await executor(
    'UPDATE deliveries SET pickup_status = $1, pickup_time = $2 WHERE delivery_id = $3 RETURNING *',
    ['Picked Up', pickupTime, deliveryId]
  );
  return res.rows[0] || null;
}

async function markDelivered(deliveryId, deliveryTime, client = null) {
  const executor = client ? client.query.bind(client) : query;
  const res = await executor(
    'UPDATE deliveries SET delivery_status = $1, delivery_time = $2 WHERE delivery_id = $3 RETURNING *',
    ['Delivered', deliveryTime, deliveryId]
  );
  return res.rows[0] || null;
}

async function markReceivedByNgo(donationId, client = null) {
  const executor = client ? client.query.bind(client) : query;
  await executor(
    'UPDATE deliveries SET delivery_status = $1, pickup_status = $2 WHERE donation_id = $3',
    ['Delivered', 'Picked Up', donationId]
  );
}

module.exports = {
  createDelivery,
  findAvailableWithDonation,
  findByVolunteerIdWithDonation,
  findById,
  findByIdAndVolunteer,
  findWithDonationByDeliveryId,
  assignVolunteer,
  markPickedUp,
  markDelivered,
  markReceivedByNgo,
};

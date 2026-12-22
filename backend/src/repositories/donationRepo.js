const { query } = require('../config/db');

async function createDonation({ restaurant_id, food_type, quantity, expiry_time, pickup_location, status = 'Available' }) {
  const now = new Date();
  const res = await query(
    `INSERT INTO donations (
       restaurant_id, food_type, quantity, expiry_time, pickup_location, status, created_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [restaurant_id, food_type, String(quantity), expiry_time, pickup_location, status, now]
  );
  return res.rows[0];
}

async function findById(donationId) {
  const res = await query('SELECT * FROM donations WHERE donation_id = $1 LIMIT 1', [donationId]);
  return res.rows[0] || null;
}

async function findByRestaurantId(restaurantId) {
  const res = await query('SELECT * FROM donations WHERE restaurant_id = $1', [restaurantId]);
  return res.rows;
}

async function findAll() {
  const res = await query('SELECT * FROM donations');
  return res.rows;
}

async function findByIdWithTracking(donationId) {
  const sql = `
    SELECT
      d.*,
      del.delivery_id,
      del.volunteer_id,
      del.pickup_status,
      del.delivery_status,
      del.pickup_time,
      del.delivery_time,
      u.name AS ngo_name
    FROM donations d
    LEFT JOIN deliveries del ON del.donation_id = d.donation_id
    LEFT JOIN recommendations r ON r.donation_id = d.donation_id
    LEFT JOIN users u ON u.user_id = r.ngo_id
    WHERE d.donation_id = $1
    LIMIT 1
  `;
  const res = await query(sql, [donationId]);
  const row = res.rows[0];
  if (!row) return null;

  return {
    donation: {
      donation_id: row.donation_id,
      restaurant_id: row.restaurant_id,
      food_type: row.food_type,
      quantity: row.quantity,
      expiry_time: row.expiry_time,
      pickup_location: row.pickup_location,
      status: row.status,
      created_at: row.created_at,
    },
    delivery: row.delivery_id
      ? {
          delivery_id: row.delivery_id,
          donation_id: row.donation_id,
          volunteer_id: row.volunteer_id,
          pickup_status: row.pickup_status,
          delivery_status: row.delivery_status,
          pickup_time: row.pickup_time,
          delivery_time: row.delivery_time,
        }
      : null,
    ngoName: row.ngo_name || null,
  };
}

async function updateStatus(donationId, status, client = null) {
  const executor = client ? client.query.bind(client) : query;
  const res = await executor(
    'UPDATE donations SET status = $1 WHERE donation_id = $2 RETURNING *',
    [status, donationId]
  );
  return res.rows[0] || null;
}

module.exports = {
  createDonation,
  findById,
  findByRestaurantId,
  findAll,
  findByIdWithTracking,
  updateStatus,
};

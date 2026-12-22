const { query } = require('../config/db');

async function findByUserId(userId) {
  const res = await query('SELECT * FROM ngo_profiles WHERE user_id = $1 LIMIT 1', [userId]);
  return res.rows[0] || null;
}

async function createNgoProfile({
  user_id,
  location,
  latitude,
  longitude,
  capacity,
  accepted_food_type,
  available_volunteers = 0,
}) {
  const now = new Date();
  const res = await query(
    `INSERT INTO ngo_profiles (
       user_id, location, latitude, longitude, capacity,
       accepted_food_type, available_volunteers, created_at, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      user_id,
      location,
      latitude,
      longitude,
      capacity,
      accepted_food_type,
      available_volunteers,
      now,
      now,
    ]
  );
  return res.rows[0];
}

module.exports = {
  findByUserId,
  createNgoProfile,
};

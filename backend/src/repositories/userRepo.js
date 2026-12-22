const { query } = require('../config/db');

async function findByEmail(email) {
  const res = await query('SELECT * FROM users WHERE email = $1 LIMIT 1', [email]);
  return res.rows[0] || null;
}

async function findById(userId) {
  const res = await query('SELECT * FROM users WHERE user_id = $1 LIMIT 1', [userId]);
  return res.rows[0] || null;
}

async function findFirstByRole(role) {
  const res = await query('SELECT * FROM users WHERE role = $1 LIMIT 1', [role]);
  return res.rows[0] || null;
}

async function findByRole(role) {
  const res = await query('SELECT * FROM users WHERE role = $1', [role]);
  return res.rows;
}

async function findNgosWithProfile() {
  const sql = `
    SELECT
      u.user_id,
      u.name,
      u.email,
      u.role,
      np.ngo_profile_id,
      np.location,
      np.latitude,
      np.longitude,
      np.capacity,
      np.accepted_food_type,
      np.available_volunteers
    FROM users u
    LEFT JOIN ngo_profiles np ON np.user_id = u.user_id
    WHERE u.role = $1
  `;
  const res = await query(sql, ['NGO']);
  return res.rows.map((row) => ({
    user_id: row.user_id,
    name: row.name,
    email: row.email,
    role: row.role,
    ngo_profile: row.ngo_profile_id
      ? {
          ngo_profile_id: row.ngo_profile_id,
          user_id: row.user_id,
          location: row.location,
          latitude: row.latitude,
          longitude: row.longitude,
          capacity: row.capacity,
          accepted_food_type: row.accepted_food_type,
          available_volunteers: row.available_volunteers,
        }
      : null,
  }));
}

async function createUser({ name, email, password, role }) {
  const res = await query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING user_id, name, email, password, role`,
    [name, email, password, role]
  );
  return res.rows[0];
}

async function updatePasswordById(userId, hashedPassword) {
  const res = await query(
    'UPDATE users SET password = $1 WHERE user_id = $2 RETURNING user_id, name, email, role',
    [hashedPassword, userId]
  );
  return res.rows[0] || null;
}

async function deleteByEmail(email) {
  await query('DELETE FROM users WHERE email = $1', [email]);
}

module.exports = {
  findByEmail,
  findById,
  findFirstByRole,
  findByRole,
  findNgosWithProfile,
  createUser,
  updatePasswordById,
  deleteByEmail,
};

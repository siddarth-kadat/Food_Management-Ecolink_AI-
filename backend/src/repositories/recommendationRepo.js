const { query } = require('../config/db');

async function createRecommendation({
  donation_id,
  ngo_id,
  confidence_score,
  priority_score,
  delivery_risk,
  recommendation_explanation,
}) {
  const now = new Date();
  const res = await query(
    `INSERT INTO recommendations (
       donation_id, ngo_id, confidence_score, priority_score,
       delivery_risk, recommendation_explanation, created_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      donation_id,
      ngo_id,
      confidence_score,
      priority_score,
      delivery_risk,
      recommendation_explanation,
      now,
    ]
  );
  return res.rows[0];
}

async function findByNgoIdWithDonation(ngoId) {
  const sql = `
    SELECT
      r.recommendation_id,
      r.donation_id,
      r.ngo_id,
      r.confidence_score,
      r.priority_score,
      r.delivery_risk,
      r.recommendation_explanation,
      r.created_at,
      d.restaurant_id,
      d.food_type,
      d.quantity,
      d.expiry_time,
      d.pickup_location,
      d.status AS donation_status,
      d.created_at AS donation_created_at
    FROM recommendations r
    JOIN donations d ON d.donation_id = r.donation_id
    WHERE r.ngo_id = $1
    ORDER BY d.created_at DESC, r.created_at DESC
  `;
  const res = await query(sql, [ngoId]);
  return res.rows;
}

async function findById(recommendationId) {
  const res = await query(
    'SELECT * FROM recommendations WHERE recommendation_id = $1 LIMIT 1',
    [recommendationId]
  );
  return res.rows[0] || null;
}

async function findByDonationAndNgo(donationId, ngoId) {
  const res = await query(
    'SELECT * FROM recommendations WHERE donation_id = $1 AND ngo_id = $2 LIMIT 1',
    [donationId, ngoId]
  );
  return res.rows[0] || null;
}

module.exports = {
  createRecommendation,
  findByNgoIdWithDonation,
  findById,
  findByDonationAndNgo,
};

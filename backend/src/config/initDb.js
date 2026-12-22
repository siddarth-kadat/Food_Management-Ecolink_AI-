const { pool } = require('./db');

const SCHEMA_DDL = `
  CREATE TABLE IF NOT EXISTS users (
    user_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ngo_profiles (
    ngo_profile_id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    location VARCHAR(255) NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    capacity INTEGER NOT NULL,
    accepted_food_type VARCHAR(255) NOT NULL,
    available_volunteers INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS donations (
    donation_id SERIAL PRIMARY KEY,
    restaurant_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    food_type VARCHAR(100) NOT NULL,
    quantity VARCHAR(100) NOT NULL,
    expiry_time TIMESTAMP NOT NULL,
    pickup_location VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Available',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS recommendations (
    recommendation_id SERIAL PRIMARY KEY,
    donation_id INTEGER NOT NULL REFERENCES donations(donation_id) ON DELETE CASCADE,
    ngo_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    confidence_score DOUBLE PRECISION NOT NULL,
    priority_score DOUBLE PRECISION NOT NULL,
    delivery_risk VARCHAR(100) NOT NULL,
    recommendation_explanation TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS deliveries (
    delivery_id SERIAL PRIMARY KEY,
    donation_id INTEGER NOT NULL REFERENCES donations(donation_id) ON DELETE CASCADE,
    volunteer_id INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    pickup_status VARCHAR(50) NOT NULL DEFAULT 'Pending',
    delivery_status VARCHAR(50) NOT NULL DEFAULT 'Pending',
    pickup_time TIMESTAMP,
    delivery_time TIMESTAMP
  );
`;

async function ensureTablesExist() {
  await pool.query(SCHEMA_DDL);
}

module.exports = { ensureTablesExist };

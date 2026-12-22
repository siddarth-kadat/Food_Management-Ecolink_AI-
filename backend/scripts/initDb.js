const { pool } = require('../src/config/db');
const { ensureTablesExist } = require('../src/config/initDb');

async function initDb() {
  try {
    await ensureTablesExist();
    console.log('All 5 EcoLink AI tables verified/created successfully in Neon PostgreSQL.');
  } catch (err) {
    console.error('Database initialization error:', err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

initDb();

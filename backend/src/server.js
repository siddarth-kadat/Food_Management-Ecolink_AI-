const env = require('./config/env');
const { pool } = require('./config/db');
const { ensureTablesExist } = require('./config/initDb');
const app = require('./app');

async function startServer() {
  try {
    await pool.query('SELECT 1');
    console.log('Connected to Neon PostgreSQL database.');
    await ensureTablesExist();
    console.log('Database tables verified.');
  } catch (err) {
    console.error('Database connection warning:', err.message);
  }

  app.listen(env.PORT, () => {
    console.log(`EcoLink AI Node.js server listening on port ${env.PORT}`);
  });
}

startServer();

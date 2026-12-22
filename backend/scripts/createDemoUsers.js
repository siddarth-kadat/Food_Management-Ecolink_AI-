const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/db');
const { ensureTablesExist } = require('../src/config/initDb');
const userRepo = require('../src/repositories/userRepo');
const ngoProfileRepo = require('../src/repositories/ngoProfileRepo');

async function createDemoUsers() {
  try {
    await ensureTablesExist();
    const demoUsersData = [
      {
        name: 'Demo Restaurant',
        email: 'demo.restaurant@example.com',
        password: 'Password@123',
        role: 'Restaurant',
      },
      {
        name: 'Demo NGO',
        email: 'demo.ngo@example.com',
        password: 'Password@123',
        role: 'NGO',
      },
      {
        name: 'Demo Volunteer',
        email: 'demo.volunteer@example.com',
        password: 'Password@123',
        role: 'Volunteer',
      },
      {
        name: 'System Admin',
        email: 'admin@gmail.com',
        password: 'Admin@123',
        role: 'Admin',
      },
    ];

    // Remove legacy demo admin if present so only one admin exists
    await userRepo.deleteByEmail('demo.admin@example.com');

    for (const uData of demoUsersData) {
      const existing = await userRepo.findByEmail(uData.email);
      if (!existing) {
        console.log(`Creating user: ${uData.name} (${uData.email})`);
        const hashed = await bcrypt.hash(uData.password, 10);
        await userRepo.createUser({
          name: uData.name,
          email: uData.email,
          password: hashed,
          role: uData.role,
        });
      } else {
        if (uData.role === 'Admin') {
          const hashed = await bcrypt.hash(uData.password, 10);
          await userRepo.updatePasswordById(existing.user_id, hashed);
        }
        console.log(`User already exists: ${uData.name} (${uData.email})`);
      }
    }

    const demoNgo = await userRepo.findByEmail('demo.ngo@example.com');
    if (demoNgo) {
      const existingProfile = await ngoProfileRepo.findByUserId(demoNgo.user_id);
      if (!existingProfile) {
        console.log(`Creating NGO Profile for user_id ${demoNgo.user_id}...`);
        await ngoProfileRepo.createNgoProfile({
          user_id: demoNgo.user_id,
          location: 'Hubballi',
          latitude: 15.3647,
          longitude: 75.1240,
          capacity: 150,
          accepted_food_type: 'Cooked Food',
          available_volunteers: 20,
        });
        console.log('NGO Profile created successfully.');
      } else {
        console.log('NGO Profile already exists.');
      }
    }
  } catch (err) {
    console.error('Error occurred:', err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

createDemoUsers();

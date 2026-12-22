const bcrypt = require('bcryptjs');
const userRepo = require('../repositories/userRepo');
const ngoProfileRepo = require('../repositories/ngoProfileRepo');
const {
  ROLE_RESTAURANT,
  ROLE_NGO,
  ROLE_VOLUNTEER,
  createAccessToken,
} = require('../middleware/auth');

const ROLE_MAP = {
  restaurant: ROLE_RESTAURANT,
  ngo: ROLE_NGO,
  volunteer: ROLE_VOLUNTEER,
};

async function getUserByEmail(email) {
  return userRepo.findByEmail(email);
}

async function verifyPassword(plainPassword, hashedPassword) {
  return bcrypt.compare(plainPassword, hashedPassword);
}

async function authenticateUser(email, password) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await getUserByEmail(normalizedEmail);
  if (!user) return null;
  const isValid = await verifyPassword(password, user.password);
  if (!isValid) return null;
  return user;
}

function generateLoginToken(user, role = null, expiresInMinutes = undefined) {
  const userId = typeof user === 'object' && user !== null ? user.user_id : user;
  const userRole = typeof user === 'object' && user !== null ? user.role : role;
  if (!userRole) {
    throw new Error('User role must be provided to generate login token.');
  }
  return createAccessToken(userId, userRole, expiresInMinutes);
}

async function registerUser({ name, email, password, role }) {
  const canonicalRole = ROLE_MAP[role.trim().toLowerCase()];
  if (!canonicalRole) {
    throw new Error(`Unsupported role: ${role}`);
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = await userRepo.createUser({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password: hashedPassword,
    role: canonicalRole,
  });

  if (canonicalRole === ROLE_NGO) {
    await ngoProfileRepo.createNgoProfile({
      user_id: newUser.user_id,
      location: 'Hubballi',
      latitude: 15.3647,
      longitude: 75.1240,
      capacity: 150,
      accepted_food_type: 'Cooked Food',
      available_volunteers: 20,
    });
  }

  return newUser;
}

module.exports = {
  getUserByEmail,
  verifyPassword,
  authenticateUser,
  generateLoginToken,
  registerUser,
};

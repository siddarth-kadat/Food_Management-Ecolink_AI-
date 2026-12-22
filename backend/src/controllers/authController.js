const { z } = require('zod');
const authService = require('../services/authService');
const { AppError } = require('../utils/errors');

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const registerSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z
    .string()
    .min(6)
    .max(128)
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/, {
      message: 'Password must contain uppercase, lowercase, number, and special character',
    }),
  role: z.enum([
    'Restaurant',
    'NGO',
    'Volunteer',
    'Admin',
    'restaurant',
    'ngo',
    'volunteer',
    'admin',
  ]),
});

async function login(req, res, next) {
  try {
    const payload = loginSchema.parse(req.body);
    const user = await authService.authenticateUser(payload.email, payload.password);
    if (!user) {
      throw new AppError(401, 'Invalid email or password', { 'WWW-Authenticate': 'Bearer' });
    }
    const accessToken = authService.generateLoginToken(user);
    return res.status(200).json({ access_token: accessToken, token_type: 'bearer' });
  } catch (err) {
    return next(err);
  }
}

async function register(req, res, next) {
  try {
    const payload = registerSchema.parse(req.body);
    if (payload.role.trim().toLowerCase() === 'admin') {
      throw new AppError(403, 'Admin registration is not allowed');
    }

    const existingUser = await authService.getUserByEmail(payload.email.trim().toLowerCase());
    if (existingUser) {
      throw new AppError(400, 'An account with this email already exists');
    }

    const user = await authService.registerUser(payload);
    const accessToken = authService.generateLoginToken(user);
    return res.status(201).json({ access_token: accessToken, token_type: 'bearer' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  register,
};

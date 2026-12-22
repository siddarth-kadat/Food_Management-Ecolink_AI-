const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { AppError } = require('../utils/errors');

const ROLE_RESTAURANT = 'Restaurant';
const ROLE_NGO = 'NGO';
const ROLE_VOLUNTEER = 'Volunteer';
const ROLE_ADMIN = 'Admin';

const SUPPORTED_ROLES = new Set([ROLE_RESTAURANT, ROLE_NGO, ROLE_VOLUNTEER, ROLE_ADMIN]);

function createAccessToken(userId, role, expiresInMinutes = env.ACCESS_TOKEN_EXPIRE_MINUTES) {
  return jwt.sign(
    { sub: String(userId), role },
    env.JWT_SECRET,
    {
      algorithm: env.JWT_ALGORITHM,
      expiresIn: `${expiresInMinutes}m`,
    }
  );
}

function decodeAccessToken(token) {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: [env.JWT_ALGORITHM],
    });
    if (!payload || !payload.sub) {
      throw new AppError(401, 'Could not validate credentials', { 'WWW-Authenticate': 'Bearer' });
    }
    return payload;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'Could not validate credentials', { 'WWW-Authenticate': 'Bearer' });
  }
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim();
}

function getCurrentUser(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new AppError(401, 'Not authenticated', { 'WWW-Authenticate': 'Bearer' }));
  }
  try {
    req.user = decodeAccessToken(token);
    return next();
  } catch (err) {
    return next(err);
  }
}

function getCurrentUserOptional(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    req.user = decodeAccessToken(token);
  } catch {
    req.user = null;
  }
  return next();
}

function requireRoles(...allowedRoles) {
  const invalidRoles = allowedRoles.filter((r) => !SUPPORTED_ROLES.has(r));
  if (invalidRoles.length > 0) {
    throw new Error(`Invalid role(s) requested: ${invalidRoles.join(', ')}`);
  }

  return (req, res, next) => {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError(401, 'Not authenticated', { 'WWW-Authenticate': 'Bearer' }));
    }
    try {
      const payload = decodeAccessToken(token);
      if (!payload.role || !allowedRoles.includes(payload.role)) {
        return next(
          new AppError(403, `Operation not permitted. Required role: ${allowedRoles.join(', ')}`)
        );
      }
      req.user = payload;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  ROLE_RESTAURANT,
  ROLE_NGO,
  ROLE_VOLUNTEER,
  ROLE_ADMIN,
  SUPPORTED_ROLES,
  createAccessToken,
  decodeAccessToken,
  getCurrentUser,
  getCurrentUserOptional,
  requireRoles,
};

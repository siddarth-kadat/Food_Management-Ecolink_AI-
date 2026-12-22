const path = require('path');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-for-ecolink-ai';
process.env.JWT_ALGORITHM = 'HS256';

const backendPath = path.resolve(__dirname, '../../backend');

jest.mock('../../backend/src/config/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn(), end: jest.fn() },
  query: jest.fn(),
  getClient: jest.fn(),
}));
jest.mock('../../backend/src/repositories/userRepo');
jest.mock('../../backend/src/repositories/ngoProfileRepo');

const app = require(path.join(backendPath, 'src/app'));
const userRepo = require(path.join(backendPath, 'src/repositories/userRepo'));
const ngoProfileRepo = require(path.join(backendPath, 'src/repositories/ngoProfileRepo'));

describe('FR01: User Authentication & Role-Based Registration (65 Test Cases)', () => {
  let validHash;

  beforeAll(async () => {
    validHash = await bcrypt.hash('Password@123', 4);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // 1-4: Valid login across all 4 roles
  test.each([
    ['demo.restaurant@example.com', 'Restaurant', 1],
    ['demo.ngo@example.com', 'NGO', 2],
    ['demo.volunteer@example.com', 'Volunteer', 3],
    ['admin@gmail.com', 'Admin', 4],
  ])('FR01-01..04: Valid login succeeds for %s (%s)', async (email, role, userId) => {
    userRepo.findByEmail.mockResolvedValue({ user_id: userId, email, password: validHash, role });
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Password@123' });
    expect(res.status).toBe(200);
    expect(res.body.token_type).toBe('bearer');
    const decoded = jwt.verify(res.body.access_token, process.env.JWT_SECRET);
    expect(decoded.sub).toBe(String(userId));
    expect(decoded.role).toBe(role);
  });

  // 5-14: Invalid login passwords (10 cases)
  test.each([
    'wrongpass', 'Password@124', 'password@123', 'PASSWORD@123', '123456',
    ' ', 'a', 'Admin@123', 'Password@12', 'Password@123 ',
  ])('FR01-05..14: Login rejects incorrect password "%s" with 401', async (badPass) => {
    userRepo.findByEmail.mockResolvedValue({
      user_id: 1,
      email: 'demo.restaurant@example.com',
      password: validHash,
      role: 'Restaurant',
    });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'demo.restaurant@example.com', password: badPass });
    expect(res.status).toBe(401);
    expect(res.body.detail).toBe('Invalid email or password');
  });

  // 15-24: Unregistered email login returns generic 401 (no enumeration)
  test.each([
    'unknown1@example.com', 'unknown2@ecolink.ai', 'ghost@gmail.com', 'test1@hubli.in',
    'test2@dharwad.in', 'noone@ngo.org', 'fake.vol@mail.com', 'admin2@gmail.com',
    'demo.admin@example.com', 'nobody@test.co',
  ])('FR01-15..24: Login rejects unregistered email %s with generic 401', async (unknownEmail) => {
    userRepo.findByEmail.mockResolvedValue(null);
    const res = await request(app).post('/api/v1/auth/login').send({ email: unknownEmail, password: 'Password@123' });
    expect(res.status).toBe(401);
    expect(res.body.detail).toBe('Invalid email or password');
  });

  // 25-34: Malformed login payloads return 422
  test.each([
    { password: 'Password@123' },
    { email: 'not-an-email', password: 'Password@123' },
    { email: '', password: 'Password@123' },
    { email: 'user@', password: 'Password@123' },
    { email: '@domain.com', password: 'Password@123' },
    { email: 'user@domain', password: 'Password@123' },
    { email: 'demo.restaurant@example.com' },
    { email: 12345, password: 'Password@123' },
    { email: 'demo.restaurant@example.com', password: 12345 },
    {},
  ])('FR01-25..34: Login rejects malformed payload %j with 422', async (payload) => {
    const res = await request(app).post('/api/v1/auth/login').send(payload);
    expect(res.status).toBe(422);
  });

  // 35-40: Valid registration for Restaurant, NGO, Volunteer (case-insensitive role input)
  test.each([
    ['Restaurant', 'Restaurant'],
    ['restaurant', 'Restaurant'],
    ['NGO', 'NGO'],
    ['ngo', 'NGO'],
    ['Volunteer', 'Volunteer'],
    ['volunteer', 'Volunteer'],
  ])('FR01-35..40: Registration succeeds for role "%s" -> "%s"', async (inputRole, canonicalRole) => {
    userRepo.findByEmail.mockResolvedValue(null);
    userRepo.createUser.mockResolvedValue({
      user_id: 50,
      name: 'Test Org',
      email: 'neworg@example.com',
      role: canonicalRole,
    });
    ngoProfileRepo.createNgoProfile.mockResolvedValue({ ngo_profile_id: 1 });

    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Org',
      email: 'NewOrg@Example.com',
      password: 'Password@123',
      role: inputRole,
    });

    expect(res.status).toBe(201);
    expect(res.body.token_type).toBe('bearer');
    const decoded = jwt.verify(res.body.access_token, process.env.JWT_SECRET);
    expect(decoded.role).toBe(canonicalRole);
    if (canonicalRole === 'NGO') {
      expect(ngoProfileRepo.createNgoProfile).toHaveBeenCalledTimes(1);
    } else {
      expect(ngoProfileRepo.createNgoProfile).not.toHaveBeenCalled();
    }
  });

  // 41-44: Admin registration strictly blocked (403)
  test.each(['Admin', 'admin'])('FR01-41..42: Registration blocks role "%s" with 403', async (adminRole) => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Rogue Admin',
      email: 'rogue@example.com',
      password: 'Password@123',
      role: adminRole,
    });
    expect(res.status).toBe(403);
    expect(res.body.detail).toBe('Admin registration is not allowed');
  });

  test.each(['SuperAdmin', 'Guest'])('FR01-43..44: Registration rejects unsupported role "%s" with 422', async (badRole) => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Bad Role',
      email: 'badrole@example.com',
      password: 'Password@123',
      role: badRole,
    });
    expect(res.status).toBe(422);
  });

  // 45-50: Duplicate email registration returns 400
  test.each([
    'demo.restaurant@example.com',
    'demo.ngo@example.com',
    'demo.volunteer@example.com',
    'admin@gmail.com',
    'existing1@example.com',
    'existing2@example.com',
  ])('FR01-45..50: Duplicate registration for %s returns 400', async (dupEmail) => {
    userRepo.findByEmail.mockResolvedValue({ user_id: 9, email: dupEmail });
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Dup User',
      email: dupEmail,
      password: 'Password@123',
      role: 'Restaurant',
    });
    expect(res.status).toBe(400);
    expect(res.body.detail).toBe('An account with this email already exists');
  });

  // 51-60: Registration field boundary validation (10 cases)
  test.each([
    { name: '', email: 'a@b.com', password: 'Password@123', role: 'Restaurant' },
    { name: 'A'.repeat(101), email: 'a@b.com', password: 'Password@123', role: 'Restaurant' },
    { name: 'Valid', email: 'bad-email', password: 'Password@123', role: 'Restaurant' },
    { name: 'Valid', email: 'a@b.com', password: '12345', role: 'Restaurant' },
    { name: 'Valid', email: 'a@b.com', password: '', role: 'Restaurant' },
    { name: 'Valid', email: 'a@b.com', password: 'P'.repeat(129), role: 'Restaurant' },
    { name: 'Valid', email: 'a@b.com', password: 'Password@123' },
    { email: 'a@b.com', password: 'Password@123', role: 'NGO' },
    { name: 'Valid', password: 'Password@123', role: 'Volunteer' },
    { name: 'Valid', email: 'a@b.com', role: 'Volunteer' },
  ])('FR01-51..60: Registration boundary payload %j rejected with 422', async (payload) => {
    const res = await request(app).post('/api/v1/auth/register').send(payload);
    expect(res.status).toBe(422);
  });

  // 61-63: JWT token verification edge cases
  test('FR01-61: Protected route rejects missing Authorization header with 401', async () => {
    const res = await request(app).get('/api/v1/dashboard/stats');
    expect(res.status).toBe(401);
  });

  test('FR01-62: Protected route rejects tampered JWT with 401', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/stats')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(res.status).toBe(401);
  });

  test('FR01-63: Protected route rejects expired JWT with 401', async () => {
    const expired = jwt.sign({ sub: '1', role: 'Restaurant' }, process.env.JWT_SECRET, { expiresIn: '-10s' });
    const res = await request(app)
      .get('/api/v1/dashboard/stats')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  // 64-65: REAL REQUIREMENT GAPS (Genuine SRS failures without oracle bias)
  test('FR01-GAP-01: Login should treat email case-insensitively (Demo.Restaurant@Example.com)', async () => {
    // Registration normalizes emails to lowercase, so SRS requires case-insensitive login lookup.
    // authService.authenticateUser passes raw mixed-case email to userRepo.findByEmail without .toLowerCase().
    userRepo.findByEmail.mockImplementation(async (em) =>
      em === 'demo.restaurant@example.com'
        ? { user_id: 1, email: 'demo.restaurant@example.com', password: validHash, role: 'Restaurant' }
        : null
    );
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'Demo.Restaurant@Example.com', password: 'Password@123' });
    expect(res.status).toBe(200);
  });

  test('FR01-GAP-02: Registration should reject weak all-lowercase passwords like "abcdef"', async () => {
    // Security SRS requires uppercase, digit, and special character complexity; registerSchema only checks min(6).
    userRepo.findByEmail.mockResolvedValue(null);
    userRepo.createUser.mockResolvedValue({ user_id: 51, name: 'Weak', email: 'weak@example.com', role: 'Restaurant' });
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Weak User',
      email: 'weak@example.com',
      password: 'abcdef',
      role: 'Restaurant',
    });
    expect([400, 422]).toContain(res.status);
  });

  // 66-73: Additional JWT & registration whitespace/edge checks
  test.each([
    'Bearer ',
    'Basic dXNlcjpwYXNz',
    'Token abc.def.ghi',
    'Bearer a.b',
  ])('FR01-66..69: Protected route rejects malformed Authorization header "%s" with 401', async (authHeader) => {
    const res = await request(app).get('/api/v1/dashboard/stats').set('Authorization', authHeader);
    expect(res.status).toBe(401);
  });

  test.each([
    ['  Hotel Kamat  ', 'Hotel Kamat'],
    ['  Akshaya Hubli ', 'Akshaya Hubli'],
    ['Volunteer One', 'Volunteer One'],
    ['Dharwad Kitchen', 'Dharwad Kitchen'],
  ])('FR01-70..73: Registration trims name "%s" -> "%s"', async (rawName, trimmed) => {
    userRepo.findByEmail.mockResolvedValue(null);
    userRepo.createUser.mockResolvedValue({ user_id: 70, name: trimmed, email: 'trim@example.com', role: 'Restaurant' });
    const res = await request(app).post('/api/v1/auth/register').send({
      name: rawName,
      email: 'trim@example.com',
      password: 'Password@123',
      role: 'Restaurant',
    });
    expect(res.status).toBe(201);
    expect(userRepo.createUser).toHaveBeenCalledWith(expect.objectContaining({ name: trimmed }));
  });
});

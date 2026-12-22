const path = require('path');
const request = require('supertest');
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
jest.mock('../../backend/src/repositories/donationRepo');
jest.mock('../../backend/src/repositories/userRepo');
jest.mock('../../backend/src/repositories/deliveryRepo');

const app = require(path.join(backendPath, 'src/app'));
const donationRepo = require(path.join(backendPath, 'src/repositories/donationRepo'));
const userRepo = require(path.join(backendPath, 'src/repositories/userRepo'));
const deliveryRepo = require(path.join(backendPath, 'src/repositories/deliveryRepo'));

const makeToken = (id, role) =>
  jwt.sign({ sub: String(id), role }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

describe('FR02: Surplus Food Donation Creation & History (60 Test Cases)', () => {
  const futureExpiry = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // 1-15: Valid donation creation across food types, quantities, and Karnataka locations
  test.each([
    ['Prepared Meals', 1, 'Vidya Nagar, Hubballi, Karnataka'],
    ['Prepared Meals', 10, 'Keshwapur, Hubballi, Karnataka'],
    ['Bakery', 25, 'Saptapur, Dharwad, Karnataka'],
    ['Produce', 50, 'MG Road, Bengaluru, Karnataka'],
    ['Dairy', 100, 'Tilakwadi, Belagavi, Karnataka'],
    ['Cooked Food', 150, 'Gokul Road, Hubballi, Karnataka'],
    ['Vegetarian', 200, 'Unkal Cross, Hubballi, Karnataka'],
    ['Dry Rations', 500, 'PB Road, Dharwad, Karnataka'],
    ['Packaged Snacks', 15, 'Indiranagar, Bengaluru, Karnataka'],
    ['Beverages', 40, 'Jayanagar, Bengaluru, Karnataka'],
    ['Fruits', 35, 'Deshpande Nagar, Hubballi, Karnataka'],
    ['Rice & Dal', 80, 'Navanagar, Hubballi, Karnataka'],
    ['Bread Loaves', 12, 'Malamaddi, Dharwad, Karnataka'],
    ['Buffet Surplus', 65, 'Club Road, Belagavi, Karnataka'],
    ['Catering Trays', 90, 'Koramangala, Bengaluru, Karnataka'],
  ])('FR02-01..15: Creates donation (%s, qty=%i, loc=%s)', async (foodType, qty, loc) => {
    const token = makeToken(10, 'Restaurant');
    donationRepo.createDonation.mockResolvedValue({
      donation_id: 100 + qty,
      restaurant_id: 10,
      food_type: foodType,
      quantity: String(qty),
      expiry_time: futureExpiry,
      pickup_location: loc,
      status: 'Available',
    });

    const res = await request(app)
      .post('/api/v1/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({ food_type: foodType, quantity: qty, expiry_time: futureExpiry, pickup_location: loc });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe(100 + qty);
    expect(res.body.quantity).toBe(qty);
    expect(res.body.status).toBe('Available');
  });

  // 16-30: Invalid donation payloads rejected with 422
  test.each([
    { quantity: 10, expiry_time: futureExpiry, pickup_location: 'Hubballi' },
    { food_type: 'Meals', expiry_time: futureExpiry, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: futureExpiry },
    { food_type: 'Meals', quantity: 'abc', expiry_time: futureExpiry, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10.5, expiry_time: futureExpiry, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: 'not-a-date', pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: '', pickup_location: 'Hubballi' },
    { food_type: 123, quantity: 10, expiry_time: futureExpiry, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: futureExpiry, pickup_location: 999 },
    { food_type: null, quantity: 10, expiry_time: futureExpiry, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 'invalid-int', expiry_time: futureExpiry, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: null, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: futureExpiry, pickup_location: null },
    {},
  ])('FR02-16..30: Rejects malformed donation payload %j with 422', async (badPayload) => {
    const token = makeToken(10, 'Restaurant');
    const res = await request(app)
      .post('/api/v1/donations')
      .set('Authorization', `Bearer ${token}`)
      .send(badPayload);
    expect(res.status).toBe(422);
  });

  // 31-45: History endpoint RBAC & role-scoped queries (15 cases)
  test.each(['NGO', 'Admin'])('FR02-31..32: GET /donations/history forbids %s with 403', async (role) => {
    const res = await request(app)
      .get('/api/v1/donations/history')
      .set('Authorization', `Bearer ${makeToken(5, role)}`);
    expect(res.status).toBe(403);
  });

  test('FR02-33: GET /donations/history rejects unauthenticated caller with 401', async () => {
    const res = await request(app).get('/api/v1/donations/history');
    expect(res.status).toBe(401);
  });

  test.each([0, 1, 3, 5, 10])('FR02-34..38: Restaurant history returns %i items with id alias', async (count) => {
    const rows = Array.from({ length: count }, (_, idx) => ({
      donation_id: idx + 1,
      restaurant_id: 10,
      food_type: 'Prepared Meals',
      quantity: '20',
      expiry_time: futureExpiry,
      pickup_location: 'Hubballi',
      status: 'Available',
    }));
    donationRepo.findByRestaurantId.mockResolvedValue(rows);
    const res = await request(app)
      .get('/api/v1/donations/history')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(count);
    if (count > 0) expect(res.body[0].id).toBe(1);
  });

  test.each([0, 1, 2, 4])('FR02-39..42: Volunteer history returns %i assigned donations', async (count) => {
    const rows = Array.from({ length: count }, (_, idx) => ({
      donation_id: 50 + idx,
      restaurant_id: 10,
      food_type: 'Bakery',
      quantity: '15',
      expiry_time: futureExpiry,
      pickup_location: 'Dharwad',
      donation_status: 'Delivered',
    }));
    deliveryRepo.findByVolunteerIdWithDonation.mockResolvedValue(rows);
    const res = await request(app)
      .get('/api/v1/donations/history')
      .set('Authorization', `Bearer ${makeToken(20, 'Volunteer')}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(count);
    if (count > 0) expect(res.body[0].id).toBe(50);
  });

  // 43-57: Quantity string-to-int parsing & status preservation checks (15 cases)
  test.each([
    ['10 kg', 10], ['25 portions', 25], ['50', 50], ['100 meals', 100], ['05', 5],
    ['120 items', 120], ['7 trays', 7], ['999', 999], ['abc', 10], ['', 10],
    ['15 boxes', 15], ['32', 32], ['44 packets', 44], ['8', 8], ['75', 75],
  ])('FR02-43..57: Parses stored quantity "%s" -> %i in DonationResponse', async (storedQty, expectedInt) => {
    donationRepo.findByRestaurantId.mockResolvedValue([{
      donation_id: 1,
      restaurant_id: 10,
      food_type: 'Meals',
      quantity: storedQty,
      expiry_time: futureExpiry,
      pickup_location: 'Hubballi',
      status: 'Available',
    }]);
    const res = await request(app)
      .get('/api/v1/donations/history')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`);
    expect(res.status).toBe(200);
    expect(res.body[0].quantity).toBe(expectedInt);
  });

  // 58-60: 2 REAL REQUIREMENT GAPS + 1 extra negative test
  test('FR02-58: Rejects non-integer string in quantity', async () => {
    const res = await request(app)
      .post('/api/v1/donations')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`)
      .send({ food_type: 'Meals', quantity: 'ten', expiry_time: futureExpiry, pickup_location: 'Hubballi' });
    expect(res.status).toBe(422);
  });

  test('FR02-GAP-01: POST /api/v1/donations should require authenticated Restaurant role (reject unauthenticated)', async () => {
    // SRS FR02 requires Restaurant authentication; donationRoutes.js:11 uses getCurrentUserOptional and falls back to seeding.
    userRepo.findFirstByRole.mockResolvedValue({ user_id: 1, role: 'Restaurant' });
    donationRepo.createDonation.mockResolvedValue({
      donation_id: 999,
      restaurant_id: 1,
      food_type: 'Meals',
      quantity: '10',
      expiry_time: futureExpiry,
      pickup_location: 'Hubballi',
      status: 'Available',
    });
    const res = await request(app)
      .post('/api/v1/donations')
      .send({ food_type: 'Meals', quantity: 10, expiry_time: futureExpiry, pickup_location: 'Hubballi' });
    expect([401, 403]).toContain(res.status);
  });

  test('FR02-GAP-02: POST /api/v1/donations should reject negative quantity (-5) and past expiry_time', async () => {
    // SRS FR02 boundary rules require quantity > 0 and future expiry_time; createDonationSchema allows negative int.
    const pastExpiry = new Date(Date.now() - 3600 * 1000).toISOString();
    donationRepo.createDonation.mockResolvedValue({
      donation_id: 998,
      restaurant_id: 10,
      food_type: 'Meals',
      quantity: '-5',
      expiry_time: pastExpiry,
      pickup_location: 'Hubballi',
      status: 'Available',
    });
    const res = await request(app)
      .post('/api/v1/donations')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`)
      .send({ food_type: 'Meals', quantity: -5, expiry_time: pastExpiry, pickup_location: 'Hubballi' });
    expect(res.status).toBe(422);
  });

  // 61-68: Additional dashboard stats & donation status checks
  test.each([
    ['Available', '0', '1'],
    ['Claimed', '0', '1'],
    ['Delivered', '25', '0'],
    ['Distributed', '25', '0'],
  ])('FR02-61..64: Donation status "%s" reflects accurately in Restaurant history', async (status) => {
    donationRepo.findByRestaurantId.mockResolvedValue([{
      donation_id: 201, restaurant_id: 10, food_type: 'Meals', quantity: '25', expiry_time: futureExpiry, pickup_location: 'Hubballi', status,
    }]);
    const res = await request(app)
      .get('/api/v1/donations/history')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`);
    expect(res.status).toBe(200);
    expect(res.body[0].status).toBe(status);
  });

  test.each([1, 2, 3, 4])('FR02-65..68: Donation creation succeeds for numeric string quantity "%i"', async (numStr) => {
    donationRepo.createDonation.mockResolvedValue({
      donation_id: 300 + numStr, restaurant_id: 10, food_type: 'Meals', quantity: String(numStr), expiry_time: futureExpiry, pickup_location: 'Hubballi', status: 'Available',
    });
    const res = await request(app)
      .post('/api/v1/donations')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`)
      .send({ food_type: 'Meals', quantity: String(numStr), expiry_time: futureExpiry, pickup_location: 'Hubballi' });
    expect(res.status).toBe(201);
    expect(res.body.quantity).toBe(numStr);
  });
});

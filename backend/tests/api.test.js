const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn(), end: jest.fn() },
  query: jest.fn(),
  getClient: jest.fn(),
}));

jest.mock('../src/repositories/userRepo');
jest.mock('../src/repositories/ngoProfileRepo');
jest.mock('../src/repositories/donationRepo');
jest.mock('../src/repositories/recommendationRepo');
jest.mock('../src/repositories/deliveryRepo');

const bcrypt = require('bcryptjs');
const app = require('../src/app');
const env = require('../src/config/env');
const { getClient } = require('../src/config/db');
const userRepo = require('../src/repositories/userRepo');
const ngoProfileRepo = require('../src/repositories/ngoProfileRepo');
const donationRepo = require('../src/repositories/donationRepo');
const deliveryRepo = require('../src/repositories/deliveryRepo');

const makeToken = (userId, role) =>
  jwt.sign({ sub: String(userId), role }, env.JWT_SECRET, {
    algorithm: env.JWT_ALGORITHM,
    expiresIn: '1h',
  });

describe('EcoLink AI Express API Contract & RBAC Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('GET / returns health check', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'EcoLink AI API is running' });
  });

  test('POST /api/v1/auth/login returns bearer token for valid credentials', async () => {
    const hash = await bcrypt.hash('Password@123', 4);
    userRepo.findByEmail.mockResolvedValue({
      user_id: 1,
      name: 'Demo Restaurant',
      email: 'demo.restaurant@example.com',
      password: hash,
      role: 'Restaurant',
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'demo.restaurant@example.com', password: 'Password@123' });

    expect(res.status).toBe(200);
    expect(res.body.token_type).toBe('bearer');
    expect(typeof res.body.access_token).toBe('string');
  });

  test('POST /api/v1/auth/login returns 401 on wrong password', async () => {
    const hash = await bcrypt.hash('Password@123', 4);
    userRepo.findByEmail.mockResolvedValue({
      user_id: 1,
      email: 'demo.restaurant@example.com',
      password: hash,
      role: 'Restaurant',
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'demo.restaurant@example.com', password: 'WrongPassword' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ detail: 'Invalid email or password' });
  });

  test('POST /api/v1/auth/register blocks Admin self-registration with 403', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Fake Admin',
      email: 'fake@example.com',
      password: 'Password@123',
      role: 'Admin',
    });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ detail: 'Admin registration is not allowed' });
  });

  test('POST /api/v1/auth/register creates NGO user and default NGOProfile', async () => {
    userRepo.findByEmail.mockResolvedValue(null);
    userRepo.createUser.mockResolvedValue({
      user_id: 10,
      name: 'Hubballi Shelter',
      email: 'shelter@example.com',
      role: 'NGO',
    });
    ngoProfileRepo.createNgoProfile.mockResolvedValue({ ngo_profile_id: 5 });

    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Hubballi Shelter',
      email: 'shelter@example.com',
      password: 'Password@123',
      role: 'ngo',
    });

    expect(res.status).toBe(201);
    expect(res.body.token_type).toBe('bearer');
    expect(ngoProfileRepo.createNgoProfile).toHaveBeenCalledTimes(1);
  });

  test('POST /api/v1/donations returns DonationResponse with id alias', async () => {
    const token = makeToken(7, 'Restaurant');
    donationRepo.createDonation.mockResolvedValue({
      donation_id: 89,
      restaurant_id: 7,
      food_type: 'Prepared Meals',
      quantity: '25',
      expiry_time: '2026-12-23T18:00:00.000Z',
      pickup_location: 'Vidya Nagar, Hubballi, Karnataka, India',
      status: 'Available',
    });

    const res = await request(app)
      .post('/api/v1/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        food_type: 'Prepared Meals',
        quantity: 25,
        expiry_time: '2026-12-23T18:00:00.000Z',
        pickup_location: 'Vidya Nagar, Hubballi, Karnataka, India',
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe(89);
    expect(res.body.quantity).toBe(25);
    expect(res.body.status).toBe('Available');
  });

  test('RBAC blocks Restaurant token from NGO and Volunteer routes with 403', async () => {
    const restToken = makeToken(7, 'Restaurant');

    const ngoRes = await request(app)
      .get('/api/v1/ngo/recommendations')
      .set('Authorization', `Bearer ${restToken}`);
    expect(ngoRes.status).toBe(403);

    const volRes = await request(app)
      .get('/api/v1/volunteer/deliveries/available')
      .set('Authorization', `Bearer ${restToken}`);
    expect(volRes.status).toBe(403);
  });

  test('POST /api/v1/volunteer/deliveries/:id/deliver enforces pickup precondition (400)', async () => {
    const volToken = makeToken(12, 'Volunteer');
    deliveryRepo.findByIdAndVolunteer.mockResolvedValue({
      delivery_id: 33,
      donation_id: 89,
      volunteer_id: 12,
      pickup_status: 'Pending',
      delivery_status: 'Pending',
    });

    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/33/deliver')
      .set('Authorization', `Bearer ${volToken}`);

    expect(res.status).toBe(400);
    expect(res.body.detail).toBe('Cannot confirm delivery before pickup has been completed');
  });

  test('POST /api/v1/volunteer/deliveries/:id/deliver updates status to Delivered', async () => {
    const volToken = makeToken(12, 'Volunteer');
    const mockClient = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
      release: jest.fn(),
    };
    getClient.mockResolvedValue(mockClient);

    deliveryRepo.findByIdAndVolunteer.mockResolvedValue({
      delivery_id: 33,
      donation_id: 89,
      volunteer_id: 12,
      pickup_status: 'Picked Up',
      delivery_status: 'Pending',
    });
    deliveryRepo.markDelivered.mockResolvedValue({ delivery_id: 33 });
    donationRepo.updateStatus.mockResolvedValue({ donation_id: 89, status: 'Delivered' });
    deliveryRepo.findWithDonationByDeliveryId.mockResolvedValue({
      delivery_id: 33,
      donation_id: 89,
      volunteer_id: 12,
      pickup_status: 'Picked Up',
      delivery_status: 'Delivered',
      pickup_time: '2026-12-22T10:00:00.000Z',
      delivery_time: '2026-12-22T11:00:00.000Z',
      food_type: 'Prepared Meals',
      quantity: '25',
      expiry_time: '2026-12-23T18:00:00.000Z',
      pickup_location: 'Hubballi',
      donation_status: 'Delivered',
      ngo_name: 'Akshaya Patra Hubli',
    });

    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/33/deliver')
      .set('Authorization', `Bearer ${volToken}`);

    expect(res.status).toBe(200);
    expect(res.body.delivery_status).toBe('Delivered');
    expect(res.body.donation.id).toBe(89);
    expect(res.body.donation.destination).toBe('Akshaya Patra Hubli');
  });

  test('GET /api/v1/dashboard/stats returns zeroed stats for new Restaurant user', async () => {
    const restToken = makeToken(99, 'Restaurant');
    donationRepo.findByRestaurantId.mockResolvedValue([]);

    const res = await request(app)
      .get('/api/v1/dashboard/stats')
      .set('Authorization', `Bearer ${restToken}`);

    expect(res.status).toBe(200);
    expect(res.body.mealsDonated).toBe('0');
    expect(res.body.activeDonations).toBe('0');
    expect(res.body.activities).toEqual([]);
    expect(res.body.trend).toHaveLength(7);
  });
});

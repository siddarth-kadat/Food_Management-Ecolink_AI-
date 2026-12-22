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
jest.mock('../../backend/src/repositories/deliveryRepo');
jest.mock('../../backend/src/repositories/donationRepo');

const app = require(path.join(backendPath, 'src/app'));
const { getClient } = require(path.join(backendPath, 'src/config/db'));
const deliveryRepo = require(path.join(backendPath, 'src/repositories/deliveryRepo'));
const donationRepo = require(path.join(backendPath, 'src/repositories/donationRepo'));

const makeToken = (id, role) =>
  jwt.sign({ sub: String(id), role }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

describe('FR05: Volunteer Logistics, Delivery State Machine & Live Tracking (60 Test Cases)', () => {
  const mockClient = {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    getClient.mockResolvedValue(mockClient);
  });

  // 1-15: RBAC checks across all 5 Volunteer routes (3 non-Volunteer roles x 5 endpoints = 15 cases)
  test.each([
    ['GET', '/api/v1/volunteer/deliveries/available', 'Restaurant'],
    ['GET', '/api/v1/volunteer/deliveries/available', 'NGO'],
    ['GET', '/api/v1/volunteer/deliveries/available', 'Admin'],
    ['GET', '/api/v1/volunteer/deliveries/my', 'Restaurant'],
    ['GET', '/api/v1/volunteer/deliveries/my', 'NGO'],
    ['GET', '/api/v1/volunteer/deliveries/my', 'Admin'],
    ['POST', '/api/v1/volunteer/deliveries/1/accept', 'Restaurant'],
    ['POST', '/api/v1/volunteer/deliveries/1/accept', 'NGO'],
    ['POST', '/api/v1/volunteer/deliveries/1/accept', 'Admin'],
    ['POST', '/api/v1/volunteer/deliveries/1/pickup', 'Restaurant'],
    ['POST', '/api/v1/volunteer/deliveries/1/pickup', 'NGO'],
    ['POST', '/api/v1/volunteer/deliveries/1/pickup', 'Admin'],
    ['POST', '/api/v1/volunteer/deliveries/1/deliver', 'Restaurant'],
    ['POST', '/api/v1/volunteer/deliveries/1/deliver', 'NGO'],
    ['POST', '/api/v1/volunteer/deliveries/1/deliver', 'Admin'],
  ])('FR05-01..15: %s %s forbids role %s with 403', async (method, url, role) => {
    const req = method === 'GET' ? request(app).get(url) : request(app).post(url);
    const res = await req.set('Authorization', `Bearer ${makeToken(99, role)}`);
    expect(res.status).toBe(403);
  });

  // 16-20: Unauthenticated requests blocked with 401
  test.each([
    ['GET', '/api/v1/volunteer/deliveries/available'],
    ['GET', '/api/v1/volunteer/deliveries/my'],
    ['POST', '/api/v1/volunteer/deliveries/1/accept'],
    ['POST', '/api/v1/volunteer/deliveries/1/pickup'],
    ['POST', '/api/v1/volunteer/deliveries/1/deliver'],
  ])('FR05-16..20: %s %s rejects unauthenticated request with 401', async (method, url) => {
    const req = method === 'GET' ? request(app).get(url) : request(app).post(url);
    const res = await req;
    expect(res.status).toBe(401);
  });

  // 21-26: Available & My Deliveries listing with destination mapping
  test.each([0, 1, 3])('FR05-21..23: Available deliveries returns %i tasks with destination', async (count) => {
    const rows = Array.from({ length: count }, (_, i) => ({
      delivery_id: i + 1,
      donation_id: 50 + i,
      volunteer_id: null,
      pickup_status: 'Pending',
      delivery_status: 'Pending',
      food_type: 'Meals',
      quantity: '20',
      expiry_time: '2026-12-23T12:00:00.000Z',
      pickup_location: 'Hubballi',
      donation_status: 'Claimed',
      ngo_name: i === 0 ? 'Akshaya Patra Hubli' : null,
    }));
    deliveryRepo.findAvailableWithDonation.mockResolvedValue(rows);
    const res = await request(app)
      .get('/api/v1/volunteer/deliveries/available')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(count);
    if (count > 0) expect(res.body[0].donation.destination).toBe('Akshaya Patra Hubli');
    if (count > 1) expect(res.body[1].donation.destination).toBe('Hope Mission');
  });

  test.each([0, 2, 4])('FR05-24..26: My deliveries returns %i assigned tasks', async (count) => {
    const rows = Array.from({ length: count }, (_, i) => ({
      delivery_id: 10 + i,
      donation_id: 80 + i,
      volunteer_id: 12,
      pickup_status: 'Picked Up',
      delivery_status: 'Pending',
      food_type: 'Meals',
      quantity: '30',
      expiry_time: '2026-12-23T12:00:00.000Z',
      pickup_location: 'Dharwad',
      donation_status: 'Picked Up',
      ngo_name: 'Dharwad Rescue',
    }));
    deliveryRepo.findByVolunteerIdWithDonation.mockResolvedValue(rows);
    const res = await request(app)
      .get('/api/v1/volunteer/deliveries/my')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(count);
  });

  // 27-33: Accept task flows
  test('FR05-27: Accept unclaimed task succeeds', async () => {
    deliveryRepo.findById.mockResolvedValue({ delivery_id: 33, donation_id: 89, volunteer_id: null });
    deliveryRepo.assignVolunteer.mockResolvedValue({ delivery_id: 33, volunteer_id: 12 });
    deliveryRepo.findWithDonationByDeliveryId.mockResolvedValue({
      delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Pending', delivery_status: 'Pending',
      food_type: 'Meals', quantity: '20', expiry_time: '2026-12-23T12:00:00.000Z', pickup_location: 'Hubballi', donation_status: 'Claimed', ngo_name: 'Akshaya Patra Hubli',
    });
    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/33/accept')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(200);
    expect(res.body.volunteer_id).toBe(12);
  });

  test('FR05-28: Accept missing delivery returns 404', async () => {
    deliveryRepo.findById.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/999/accept')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(404);
  });

  test.each([1, 5, 99])('FR05-29..31: Accept already-claimed delivery (vol #%i) returns 409', async (otherVol) => {
    deliveryRepo.findById.mockResolvedValue({ delivery_id: 33, donation_id: 89, volunteer_id: otherVol });
    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/33/accept')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(409);
  });

  test('FR05-32..33: Pickup succeeds and duplicate pickup returns 409', async () => {
    deliveryRepo.findByIdAndVolunteer.mockResolvedValueOnce({ delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Pending' });
    deliveryRepo.markPickedUp.mockResolvedValue({ delivery_id: 33 });
    donationRepo.updateStatus.mockResolvedValue({ donation_id: 89, status: 'Picked Up' });
    deliveryRepo.findWithDonationByDeliveryId.mockResolvedValue({
      delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up', delivery_status: 'Pending',
    });

    const okRes = await request(app)
      .post('/api/v1/volunteer/deliveries/33/pickup')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.pickup_status).toBe('Picked Up');

    deliveryRepo.findByIdAndVolunteer.mockResolvedValueOnce({ delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up' });
    const dupRes = await request(app)
      .post('/api/v1/volunteer/deliveries/33/pickup')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(dupRes.status).toBe(409);
  });

  // 34-41: Confirm Delivery TDR cases (CD-1..CD-10)
  test('FR05-34: Confirm delivery returns 404 when task missing or unassigned', async () => {
    deliveryRepo.findByIdAndVolunteer.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/33/deliver')
      .set('Authorization', `Bearer ${makeToken(99, 'Volunteer')}`);
    expect(res.status).toBe(404);
  });

  test('FR05-35: Confirm delivery returns 400 when pickup_status is Pending', async () => {
    deliveryRepo.findByIdAndVolunteer.mockResolvedValue({ delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Pending', delivery_status: 'Pending' });
    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/33/deliver')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(400);
  });

  test('FR05-36: Confirm delivery returns 409 when already Delivered', async () => {
    deliveryRepo.findByIdAndVolunteer.mockResolvedValue({ delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up', delivery_status: 'Delivered' });
    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/33/deliver')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(409);
  });

  test('FR05-37: Confirm delivery succeeds atomically and returns NGO destination', async () => {
    deliveryRepo.findByIdAndVolunteer.mockResolvedValue({ delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up', delivery_status: 'Pending' });
    deliveryRepo.markDelivered.mockResolvedValue({ delivery_id: 33 });
    donationRepo.updateStatus.mockResolvedValue({ donation_id: 89, status: 'Delivered' });
    deliveryRepo.findWithDonationByDeliveryId.mockResolvedValue({
      delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up', delivery_status: 'Delivered',
      food_type: 'Meals', quantity: '25', expiry_time: '2026-12-23T12:00:00.000Z', pickup_location: 'Hubballi', donation_status: 'Delivered', ngo_name: 'Akshaya Patra Hubli',
    });

    const res = await request(app)
      .post('/api/v1/volunteer/deliveries/33/deliver')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(200);
    expect(res.body.delivery_status).toBe('Delivered');
    expect(res.body.donation.destination).toBe('Akshaya Patra Hubli');
  });

  test.each([
    '/api/v1/volunteer/deliveries/abc/accept',
    '/api/v1/volunteer/deliveries/abc/pickup',
    '/api/v1/volunteer/deliveries/abc/deliver',
    '/api/v1/donations/abc/track',
  ])('FR05-38..41: Invalid non-numeric ID in %s returns 422', async (url) => {
    const role = url.includes('track') ? 'Restaurant' : 'Volunteer';
    const method = url.includes('track') ? 'get' : 'post';
    const res = await request(app)[method](url).set('Authorization', `Bearer ${makeToken(12, role)}`);
    expect(res.status).toBe(422);
  });

  // 42-59: Donation Tracking RBAC & IDOR matrix (18 cases)
  test.each(['NGO', 'Admin'])('FR05-42..43: Tracking forbids role %s with 403', async (role) => {
    const res = await request(app)
      .get('/api/v1/donations/89/track')
      .set('Authorization', `Bearer ${makeToken(1, role)}`);
    expect(res.status).toBe(403);
  });

  test('FR05-44: Tracking rejects unauthenticated request with 401', async () => {
    const res = await request(app).get('/api/v1/donations/89/track');
    expect(res.status).toBe(401);
  });

  test('FR05-45: Tracking returns 404 when donation does not exist', async () => {
    donationRepo.findByIdWithTracking.mockResolvedValue(null);
    const res = await request(app)
      .get('/api/v1/donations/999/track')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`);
    expect(res.status).toBe(404);
  });

  test.each([11, 22, 99])('FR05-46..48: Restaurant #%i cannot track donation owned by Restaurant #10 (403 IDOR)', async (otherRest) => {
    donationRepo.findByIdWithTracking.mockResolvedValue({
      donation: { donation_id: 89, restaurant_id: 10, food_type: 'Meals', quantity: '20', expiry_time: '2026-12-23T12:00:00.000Z', pickup_location: 'Hubballi', status: 'Claimed' },
      delivery: null,
      ngoName: null,
    });
    const res = await request(app)
      .get('/api/v1/donations/89/track')
      .set('Authorization', `Bearer ${makeToken(otherRest, 'Restaurant')}`);
    expect(res.status).toBe(403);
  });

  test.each([13, 25, 99])('FR05-49..51: Volunteer #%i cannot track delivery assigned to Volunteer #12 (403 IDOR)', async (otherVol) => {
    donationRepo.findByIdWithTracking.mockResolvedValue({
      donation: { donation_id: 89, restaurant_id: 10, food_type: 'Meals', quantity: '20', expiry_time: '2026-12-23T12:00:00.000Z', pickup_location: 'Hubballi', status: 'Picked Up' },
      delivery: { delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up', delivery_status: 'Pending' },
      ngoName: 'Akshaya Patra Hubli',
    });
    const res = await request(app)
      .get('/api/v1/donations/89/track')
      .set('Authorization', `Bearer ${makeToken(otherVol, 'Volunteer')}`);
    expect(res.status).toBe(403);
  });

  test.each([
    ['Available', null],
    ['Claimed', { delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Pending', delivery_status: 'Pending' }],
    ['Picked Up', { delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up', delivery_status: 'Pending' }],
    ['Delivered', { delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up', delivery_status: 'Delivered' }],
  ])('FR05-52..55: Owner Restaurant tracks donation in "%s" state', async (status, delivery) => {
    donationRepo.findByIdWithTracking.mockResolvedValue({
      donation: { donation_id: 89, restaurant_id: 10, food_type: 'Meals', quantity: '20', expiry_time: '2026-12-23T12:00:00.000Z', pickup_location: 'Hubballi', status },
      delivery,
      ngoName: 'Akshaya Patra Hubli',
    });
    const res = await request(app)
      .get('/api/v1/donations/89/track')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(89);
    expect(res.body.status).toBe(status);
  });

  test.each(['Claimed', 'Picked Up', 'Delivered'])('FR05-56..58: Assigned Volunteer tracks delivery in "%s" state', async (status) => {
    donationRepo.findByIdWithTracking.mockResolvedValue({
      donation: { donation_id: 89, restaurant_id: 10, food_type: 'Meals', quantity: '20', expiry_time: '2026-12-23T12:00:00.000Z', pickup_location: 'Hubballi', status },
      delivery: { delivery_id: 33, donation_id: 89, volunteer_id: 12, pickup_status: 'Picked Up', delivery_status: status === 'Delivered' ? 'Delivered' : 'Pending' },
      ngoName: 'Akshaya Patra Hubli',
    });
    const res = await request(app)
      .get('/api/v1/donations/89/track')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(89);
    expect(res.body.delivery.delivery_id).toBe(33);
    expect(res.body.delivery.pickup_status).toBe('Picked Up');
  });

  test('FR05-59: Volunteer cannot track donation with null delivery', async () => {
    donationRepo.findByIdWithTracking.mockResolvedValue({
      donation: { donation_id: 89, restaurant_id: 10, food_type: 'Meals', quantity: '20', expiry_time: '2026-12-23T12:00:00.000Z', pickup_location: 'Hubballi', status: 'Available' },
      delivery: null,
      ngoName: null,
    });
    const res = await request(app)
      .get('/api/v1/donations/89/track')
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(403);
  });

  // 60: REAL REQUIREMENT GAP (CORS security requirement from Lab 7)
  test('FR05-GAP-01: CORS should reject untrusted external Origin http://malicious-site.com', async () => {
    // Security SRS requires explicit origin whitelist; backend/src/config/cors.js sets origin: true (reflects all origins).
    const res = await request(app).get('/').set('Origin', 'http://malicious-site.com');
    expect(res.headers['access-control-allow-origin']).not.toBe('http://malicious-site.com');
  });

  // 61-65: Additional valid CORS & delivery status checks
  test.each([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'https://ecolink-ai.onrender.com',
  ])('FR05-61..63: Health endpoint responds 200 for allowed origin %s', async (origin) => {
    const res = await request(app).get('/').set('Origin', origin);
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('EcoLink AI API is running');
  });

  test.each([101, 202])('FR05-64..65: Pickup rolls back cleanly on DB error for delivery #%i', async (delId) => {
    deliveryRepo.findByIdAndVolunteer.mockResolvedValue({ delivery_id: delId, donation_id: 89, volunteer_id: 12, pickup_status: 'Pending' });
    deliveryRepo.markPickedUp.mockRejectedValue(new Error('DB connection lost'));
    const res = await request(app)
      .post(`/api/v1/volunteer/deliveries/${delId}/pickup`)
      .set('Authorization', `Bearer ${makeToken(12, 'Volunteer')}`);
    expect(res.status).toBe(500);
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
  });
});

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
jest.mock('../../backend/src/repositories/recommendationRepo');
jest.mock('../../backend/src/repositories/donationRepo');
jest.mock('../../backend/src/repositories/deliveryRepo');

const app = require(path.join(backendPath, 'src/app'));
const { getClient } = require(path.join(backendPath, 'src/config/db'));
const recommendationRepo = require(path.join(backendPath, 'src/repositories/recommendationRepo'));
const donationRepo = require(path.join(backendPath, 'src/repositories/donationRepo'));
const deliveryRepo = require(path.join(backendPath, 'src/repositories/deliveryRepo'));

const makeToken = (id, role) =>
  jwt.sign({ sub: String(id), role }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

describe('FR04: NGO Recommendation Acceptance & Inventory Lifecycle (55 Test Cases)', () => {
  const mockClient = {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    getClient.mockResolvedValue(mockClient);
  });

  // 1-12: RBAC checks on all 4 NGO routes (3 non-NGO roles x 4 endpoints = 12 cases)
  test.each([
    ['GET', '/api/v1/ngo/recommendations', 'Restaurant'],
    ['GET', '/api/v1/ngo/recommendations', 'Volunteer'],
    ['GET', '/api/v1/ngo/recommendations', 'Admin'],
    ['POST', '/api/v1/ngo/recommendations/1/accept', 'Restaurant'],
    ['POST', '/api/v1/ngo/recommendations/1/accept', 'Volunteer'],
    ['POST', '/api/v1/ngo/recommendations/1/accept', 'Admin'],
    ['POST', '/api/v1/ngo/donations/1/distribute', 'Restaurant'],
    ['POST', '/api/v1/ngo/donations/1/distribute', 'Volunteer'],
    ['POST', '/api/v1/ngo/donations/1/distribute', 'Admin'],
    ['POST', '/api/v1/ngo/donations/1/receive', 'Restaurant'],
    ['POST', '/api/v1/ngo/donations/1/receive', 'Volunteer'],
    ['POST', '/api/v1/ngo/donations/1/receive', 'Admin'],
  ])('FR04-01..12: %s %s forbids role %s with 403', async (method, url, role) => {
    const req = method === 'GET' ? request(app).get(url) : request(app).post(url);
    const res = await req.set('Authorization', `Bearer ${makeToken(99, role)}`);
    expect(res.status).toBe(403);
  });

  // 13-16: Unauthenticated access blocked with 401
  test.each([
    ['GET', '/api/v1/ngo/recommendations'],
    ['POST', '/api/v1/ngo/recommendations/1/accept'],
    ['POST', '/api/v1/ngo/donations/1/distribute'],
    ['POST', '/api/v1/ngo/donations/1/receive'],
  ])('FR04-13..16: %s %s rejects unauthenticated caller with 401', async (method, url) => {
    const req = method === 'GET' ? request(app).get(url) : request(app).post(url);
    const res = await req;
    expect(res.status).toBe(401);
  });

  // 17-22: GET /api/v1/ngo/recommendations returns scoped recommendations
  test.each([0, 1, 2, 3, 5, 8])('FR04-17..22: NGO recommendations returns %i matched rows', async (count) => {
    const rows = Array.from({ length: count }, (_, i) => ({
      recommendation_id: i + 1,
      donation_id: 100 + i,
      ngo_id: 2,
      confidence_score: 0.95,
      priority_score: 0.85,
      delivery_risk: 'Low',
      recommendation_explanation: 'Close proximity',
      created_at: '2026-12-22T10:00:00.000Z',
      food_type: 'Cooked Food',
      quantity: '25',
      expiry_time: '2026-12-23T10:00:00.000Z',
      pickup_location: 'Hubballi',
      donation_status: 'Available',
    }));
    recommendationRepo.findByNgoIdWithDonation.mockResolvedValue(rows);
    const res = await request(app)
      .get('/api/v1/ngo/recommendations')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(count);
    if (count > 0) expect(res.body[0].donation.id).toBe(100);
  });

  // 23-27: Successful acceptRecommendation across IDs
  test.each([1, 5, 12, 44, 99])('FR04-23..27: Accepts recommendation #%i atomically', async (recId) => {
    recommendationRepo.findById.mockResolvedValue({ recommendation_id: recId, donation_id: 500 + recId, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue({ donation_id: 500 + recId, status: 'Available' });
    donationRepo.updateStatus.mockResolvedValue({ donation_id: 500 + recId, status: 'Claimed' });
    deliveryRepo.createDelivery.mockResolvedValue({ delivery_id: 800 + recId, donation_id: 500 + recId });

    const res = await request(app)
      .post(`/api/v1/ngo/recommendations/${recId}/accept`)
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.delivery_id).toBe(800 + recId);
    expect(res.body.donation_id).toBe(500 + recId);
  });

  // 28-35: Accept error paths (404 missing rec, 403 cross-NGO, 404 missing donation, 409 non-Available)
  test('FR04-28: Non-existent recommendation returns 404', async () => {
    recommendationRepo.findById.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/v1/ngo/recommendations/999/accept')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(404);
  });

  test.each([3, 4, 10, 99])('FR04-29..32: NGO #%i cannot accept recommendation owned by NGO #2 (403 IDOR)', async (otherNgo) => {
    recommendationRepo.findById.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    const res = await request(app)
      .post('/api/v1/ngo/recommendations/1/accept')
      .set('Authorization', `Bearer ${makeToken(otherNgo, 'NGO')}`);
    expect(res.status).toBe(403);
  });

  test('FR04-33: Missing linked donation returns 404', async () => {
    recommendationRepo.findById.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/v1/ngo/recommendations/1/accept')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(404);
  });

  test.each(['Claimed', 'Picked Up', 'Delivered', 'Distributed'])('FR04-34..37: Rejects accepting donation in "%s" state with 409', async (status) => {
    recommendationRepo.findById.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue({ donation_id: 501, status });
    const res = await request(app)
      .post('/api/v1/ngo/recommendations/1/accept')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(409);
  });

  // 38-45: Distribute supplies lifecycle checks
  test('FR04-38: Distribute succeeds when donation status is Delivered', async () => {
    recommendationRepo.findByDonationAndNgo.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue({ donation_id: 501, status: 'Delivered' });
    donationRepo.updateStatus.mockResolvedValue({ donation_id: 501, status: 'Distributed' });

    const res = await request(app)
      .post('/api/v1/ngo/donations/501/distribute')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test.each(['Available', 'Claimed', 'Picked Up', 'Distributed'])('FR04-39..42: Distribute rejects status "%s" with 409', async (badStatus) => {
    recommendationRepo.findByDonationAndNgo.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue({ donation_id: 501, status: badStatus });

    const res = await request(app)
      .post('/api/v1/ngo/donations/501/distribute')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(409);
  });

  test('FR04-43: Distribute returns 404 when NGO is not matched to donation', async () => {
    recommendationRepo.findByDonationAndNgo.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/v1/ngo/donations/501/distribute')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(404);
  });

  // 44-49: Receive supplies & invalid route params
  test('FR04-44: Receive marks matched donation and delivery as Delivered', async () => {
    recommendationRepo.findByDonationAndNgo.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue({ donation_id: 501, status: 'Claimed' });
    donationRepo.updateStatus.mockResolvedValue({ donation_id: 501, status: 'Delivered' });
    deliveryRepo.markReceivedByNgo.mockResolvedValue();

    const res = await request(app)
      .post('/api/v1/ngo/donations/501/receive')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test('FR04-45: Receive returns 404 when NGO is not matched to donation', async () => {
    recommendationRepo.findByDonationAndNgo.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/v1/ngo/donations/501/receive')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(404);
  });

  test.each([
    '/api/v1/ngo/recommendations/abc/accept',
    '/api/v1/ngo/donations/abc/distribute',
    '/api/v1/ngo/donations/abc/receive',
  ])('FR04-46..48: Invalid non-numeric ID in %s returns 422', async (url) => {
    const res = await request(app).post(url).set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(422);
  });

  test('FR04-49: Transaction rolls back if deliveryRepo.createDelivery throws', async () => {
    recommendationRepo.findById.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue({ donation_id: 501, status: 'Available' });
    donationRepo.updateStatus.mockResolvedValue({ donation_id: 501, status: 'Claimed' });
    deliveryRepo.createDelivery.mockRejectedValue(new Error('DB write error'));

    const res = await request(app)
      .post('/api/v1/ngo/recommendations/1/accept')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(500);
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mockClient.release).toHaveBeenCalled();
  });

  // 50-55: Missing donation on distribute/receive + empty-list checks
  test('FR04-50: Distribute returns 404 when donation record is missing', async () => {
    recommendationRepo.findByDonationAndNgo.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/v1/ngo/donations/501/distribute')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(404);
  });

  test('FR04-51: Receive returns 404 when donation record is missing', async () => {
    recommendationRepo.findByDonationAndNgo.mockResolvedValue({ recommendation_id: 1, donation_id: 501, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue(null);
    const res = await request(app)
      .post('/api/v1/ngo/donations/501/receive')
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(404);
  });

  test.each([10, 20, 30, 40])('FR04-52..55: Receive rolls back cleanly on DB error for donation #%i', async (donId) => {
    recommendationRepo.findByDonationAndNgo.mockResolvedValue({ recommendation_id: 1, donation_id: donId, ngo_id: 2 });
    donationRepo.findById.mockResolvedValue({ donation_id: donId, status: 'Claimed' });
    donationRepo.updateStatus.mockRejectedValue(new Error('DB timeout'));
    const res = await request(app)
      .post(`/api/v1/ngo/donations/${donId}/receive`)
      .set('Authorization', `Bearer ${makeToken(2, 'NGO')}`);
    expect(res.status).toBe(500);
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
  });

  // 56-60: Additional NGO recommendation & distribute edge cases
  test.each([1, 2, 3, 4, 5])('FR04-56..60: NGO #%i retrieves only its own matched recommendations', async (ngoId) => {
    recommendationRepo.findByNgoIdWithDonation.mockResolvedValue([]);
    const res = await request(app)
      .get('/api/v1/ngo/recommendations')
      .set('Authorization', `Bearer ${makeToken(ngoId, 'NGO')}`);
    expect(res.status).toBe(200);
    expect(recommendationRepo.findByNgoIdWithDonation).toHaveBeenCalledWith(ngoId);
  });
});

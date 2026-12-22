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
jest.mock('../../backend/src/repositories/recommendationRepo');

const app = require(path.join(backendPath, 'src/app'));
const { haversineKm, generateRecommendation } = require(path.join(backendPath, 'src/ai/recommendationEngine'));
const donationRepo = require(path.join(backendPath, 'src/repositories/donationRepo'));
const userRepo = require(path.join(backendPath, 'src/repositories/userRepo'));
const recommendationRepo = require(path.join(backendPath, 'src/repositories/recommendationRepo'));

const makeToken = (id, role) =>
  jwt.sign({ sub: String(id), role }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

describe('FR03: AI-Powered NGO Recommendation & MCDA Engine (60 Test Cases)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '15.3647', lon: '75.1240' }],
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // 1-10: Haversine distance calculations
  test.each([
    [[15.3647, 75.1240], [15.3647, 75.1240], 0, 0.1],
    [[15.3647, 75.1240], [15.3747, 75.1240], 0.5, 2.0],
    [[15.3647, 75.1240], [15.4000, 75.1240], 3.0, 5.0],
    [[15.3647, 75.1240], [15.4589, 75.0078], 14.0, 18.0],
    [[15.3647, 75.1240], [15.8497, 74.4977], 75.0, 95.0],
    [[15.3647, 75.1240], [12.9716, 77.5946], 340.0, 410.0],
    [[12.9716, 77.5946], [12.9800, 77.6000], 0.5, 2.0],
    [[12.9716, 77.5946], [12.2958, 76.6394], 120.0, 140.0],
    [[15.8497, 74.4977], [15.4589, 75.0078], 60.0, 75.0],
    [[13.3409, 74.7421], [12.9141, 74.8560], 45.0, 55.0],
  ])('FR03-01..10: haversineKm(%j, %j) within [%f, %f] km', (c1, c2, minKm, maxKm) => {
    const d = haversineKm(c1, c2);
    expect(d).toBeGreaterThanOrEqual(minKm);
    expect(d).toBeLessThanOrEqual(maxKm);
  });

  // 11-18: Expiry priority & urgency scoring windows
  test.each([
    [1, 0.95, 'Food expires soon'],
    [3, 0.95, 'Food expires soon'],
    [6, 0.95, 'Food expires soon'],
    [7, 0.85, 'Food expires within'],
    [10, 0.85, 'Food expires within'],
    [12, 0.85, 'Food expires within'],
    [15, 0.70, 'Standard expiration window'],
    [48, 0.70, 'Standard expiration window'],
  ])('FR03-11..18: Expiry in %i hours yields priority=%f', async (hours, expectedPriority, expectedText) => {
    const expiry = new Date(Date.now() + hours * 3600 * 1000 - 60000);
    const res = await generateRecommendation(
      { food_type: 'Cooked Food', quantity: '20', expiry_time: expiry, pickup_location: 'Hubballi' },
      [{
        user_id: 2,
        name: 'Hubballi NGO',
        ngo_profile: { location: 'Hubballi', latitude: 15.3647, longitude: 75.1240, capacity: 100, accepted_food_type: 'Cooked Food', available_volunteers: 10 },
      }],
      []
    );
    expect(res.recommendations[0].priority_score).toBe(expectedPriority);
    expect(res.recommendations[0].recommendation_explanation.join(' ')).toContain(expectedText);
  });

  // 19-28: Volunteer availability -> delivery_risk classification
  test.each([
    [0, 'High'], [1, 'Low'], [3, 'Low'], [5, 'Low'], [9, 'Low'],
    [10, 'Low'], [15, 'Low'], [25, 'Low'], [null, 'High'], [undefined, 'High'],
  ])('FR03-19..28: available_volunteers=%p yields delivery_risk=%s', async (vols, expectedRisk) => {
    const expiry = new Date(Date.now() + 24 * 3600 * 1000);
    const res = await generateRecommendation(
      { food_type: 'Cooked Food', quantity: '20', expiry_time: expiry, pickup_location: 'Hubballi' },
      [{
        user_id: 2,
        name: 'Test NGO',
        ngo_profile: { location: 'Hubballi', latitude: 15.3647, longitude: 75.1240, capacity: 100, accepted_food_type: 'Cooked Food', available_volunteers: vols },
      }],
      []
    );
    expect(res.recommendations[0].delivery_risk).toBe(expectedRisk);
  });

  // 29-38: Food type compatibility & capacity checks
  test.each([
    ['Prepared Meals', 'Prepared Meals,Bakery', 100, 50, true, true],
    ['Prepared Meals', 'Bakery', 100, 50, false, true],
    ['Prepared Meals', 'Prepared Meals', 30, 50, true, false],
    ['Produce', 'Produce,Dairy', 50, 50, true, true],
    ['Produce', 'Bakery', 20, 50, false, false],
    ['Dairy', 'Dairy', 200, 10, true, true],
    ['Vegetarian', 'vegetarian', 100, 100, true, true],
    ['Cooked Food', 'Cooked Food,Vegan', 10, 20, true, false],
    ['Bakery', 'Dry Rations', 500, 100, false, true],
    ['Mixed Meals', 'Prepared Meals', 100, 25, false, true],
  ])('FR03-29..38: Food="%s" vs "%s", cap=%i qty=%i', async (food, accepted, cap, qty, foodMatch, capOk) => {
    const expiry = new Date(Date.now() + 24 * 3600 * 1000);
    const res = await generateRecommendation(
      { food_type: food, quantity: String(qty), expiry_time: expiry, pickup_location: 'Hubballi' },
      [{
        user_id: 2,
        name: 'NGO',
        ngo_profile: { location: 'Hubballi', latitude: 15.3647, longitude: 75.1240, capacity: cap, accepted_food_type: accepted, available_volunteers: 10 },
      }],
      []
    );
    const expl = res.recommendations[0].recommendation_explanation.join(' ');
    expect(expl).toContain(foodMatch ? 'accepts this food category' : 'general food redistribution');
    expect(expl).toContain(capOk ? 'sufficient storage capacity' : 'partially filled');
  });

  // 39-48: Confidence score clamping [0.50, 0.99], Top-2 cap, and geocoding fallback
  test.each([0, 1, 2, 3, 5])('FR03-39..43: Returns min(2, %i) ranked recommendations', async (ngoCount) => {
    const expiry = new Date(Date.now() + 24 * 3600 * 1000);
    const ngos = Array.from({ length: ngoCount }, (_, i) => ({
      user_id: i + 1,
      name: `NGO ${i + 1}`,
      ngo_profile: { location: 'Hubballi', latitude: 15.3647, longitude: 75.1240, capacity: 100 + i * 20, accepted_food_type: 'Cooked Food', available_volunteers: i * 3 },
    }));
    const res = await generateRecommendation(
      { food_type: 'Cooked Food', quantity: '50', expiry_time: expiry, pickup_location: 'Hubballi' },
      ngos,
      []
    );
    expect(res.recommendations).toHaveLength(Math.min(2, ngoCount));
    for (const r of res.recommendations) {
      expect(r.confidence_score).toBeGreaterThanOrEqual(0.50);
      expect(r.confidence_score).toBeLessThanOrEqual(0.99);
    }
  });

  test('FR03-44: Gracefully falls back when Nominatim geocoding fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('Network timeout'));
    const expiry = new Date(Date.now() + 24 * 3600 * 1000);
    const res = await generateRecommendation(
      { food_type: 'Cooked Food', quantity: '20', expiry_time: expiry, pickup_location: 'Unknown Place' },
      [{ user_id: 2, name: 'Fallback NGO', ngo_profile: { location: 'Hubballi', latitude: 15.3647, longitude: 75.1240, capacity: 100, accepted_food_type: 'Cooked Food', available_volunteers: 5 } }],
      []
    );
    expect(res.recommendations).toHaveLength(1);
    expect(res.recommendations[0].confidence_score).toBeGreaterThanOrEqual(0.50);
  });

  test('FR03-45: Gracefully handles NGO without ngo_profile', async () => {
    const expiry = new Date(Date.now() + 24 * 3600 * 1000);
    const res = await generateRecommendation(
      { food_type: 'Vegetarian', quantity: '20', expiry_time: expiry, pickup_location: 'Hubballi' },
      [{ user_id: 2, name: 'Profileless NGO', ngo_profile: null }],
      []
    );
    expect(res.recommendations).toHaveLength(1);
  });

  test('FR03-46..59: POST /api/v1/recommendations/generate persists Top 2 and strips _ngo_obj', async () => {
    const token = makeToken(10, 'Restaurant');
    const futureExpiry = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    donationRepo.createDonation.mockResolvedValue({
      donation_id: 77,
      restaurant_id: 10,
      food_type: 'Cooked Food',
      quantity: '20',
      expiry_time: futureExpiry,
      pickup_location: 'Hubballi',
      status: 'Available',
    });
    userRepo.findNgosWithProfile.mockResolvedValue([
      { user_id: 2, name: 'Akshaya Patra Hubli', ngo_profile: { location: 'Hubballi', latitude: 15.3647, longitude: 75.1240, capacity: 150, accepted_food_type: 'Cooked Food', available_volunteers: 20 } },
      { user_id: 3, name: 'Dharwad Rescue', ngo_profile: { location: 'Dharwad', latitude: 15.4589, longitude: 75.0078, capacity: 100, accepted_food_type: 'Cooked Food', available_volunteers: 5 } },
    ]);
    userRepo.findByRole.mockResolvedValue([]);
    recommendationRepo.createRecommendation.mockResolvedValue({ recommendation_id: 1 });

    const res = await request(app)
      .post('/api/v1/recommendations/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ food_type: 'Cooked Food', quantity: 20, expiry_time: futureExpiry, pickup_location: 'Hubballi' });

    expect(res.status).toBe(200);
    expect(res.body.recommendations).toHaveLength(2);
    expect(res.body.recommendations[0]._ngo_obj).toBeUndefined();
    expect(recommendationRepo.createRecommendation).toHaveBeenCalledTimes(2);
  });

  // 13 additional validation checks on /recommendations/generate
  test.each([
    { quantity: 10, expiry_time: new Date(Date.now() + 3600000).toISOString(), pickup_location: 'Hubballi' },
    { food_type: 'Meals', expiry_time: new Date(Date.now() + 3600000).toISOString(), pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: new Date(Date.now() + 3600000).toISOString() },
    { food_type: 'Meals', quantity: 'bad', expiry_time: new Date(Date.now() + 3600000).toISOString(), pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: 'bad-date', pickup_location: 'Hubballi' },
    { food_type: 99, quantity: 10, expiry_time: new Date(Date.now() + 3600000).toISOString(), pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: new Date(Date.now() + 3600000).toISOString(), pickup_location: 99 },
    { food_type: null, quantity: 10, expiry_time: new Date(Date.now() + 3600000).toISOString(), pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 'invalid-qty', expiry_time: new Date(Date.now() + 3600000).toISOString(), pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: null, pickup_location: 'Hubballi' },
    { food_type: 'Meals', quantity: 10, expiry_time: new Date(Date.now() + 3600000).toISOString(), pickup_location: null },
    {},
  ])('FR03-47..59: /recommendations/generate rejects invalid payload %j with 422', async (badPayload) => {
    const res = await request(app)
      .post('/api/v1/recommendations/generate')
      .set('Authorization', `Bearer ${makeToken(10, 'Restaurant')}`)
      .send(badPayload);
    expect(res.status).toBe(422);
  });

  // 60: REAL REQUIREMENT GAP
  test('FR03-GAP-01: POST /api/v1/recommendations/generate should reject unauthenticated requests', async () => {
    // SRS FR03 requires Restaurant authentication; recommendationRoutes.js uses getCurrentUserOptional.
    const futureExpiry = new Date(Date.now() + 3600000).toISOString();
    userRepo.findFirstByRole.mockResolvedValue({ user_id: 1, role: 'Restaurant' });
    donationRepo.createDonation.mockResolvedValue({
      donation_id: 78,
      restaurant_id: 1,
      food_type: 'Cooked Food',
      quantity: '10',
      expiry_time: futureExpiry,
      pickup_location: 'Hubballi',
      status: 'Available',
    });
    userRepo.findNgosWithProfile.mockResolvedValue([]);
    userRepo.findByRole.mockResolvedValue([]);

    const res = await request(app)
      .post('/api/v1/recommendations/generate')
      .send({ food_type: 'Cooked Food', quantity: 10, expiry_time: futureExpiry, pickup_location: 'Hubballi' });
    expect([401, 403]).toContain(res.status);
  });

  // 61-66: Additional MCDA distance & scoring tie-breaker checks
  test.each([
    [1.0, 'closest to pickup location'],
    [3.5, 'near pickup location'],
    [10.0, 'km away from pickup location'],
    [50.0, 'located in Hubballi'],
  ])('FR03-61..64: Distance tier ~%f km produces expected explanation', async (offsetKm, expectedPhrase) => {
    // ~0.009 deg latitude ~ 1 km
    const latOffset = offsetKm * 0.009;
    const expiry = new Date(Date.now() + 24 * 3600 * 1000);
    const res = await generateRecommendation(
      { food_type: 'Cooked Food', quantity: '10', expiry_time: expiry, pickup_location: 'Hubballi' },
      [{
        user_id: 2,
        name: 'Tier NGO',
        ngo_profile: { location: 'Hubballi', latitude: 15.3647 + latOffset, longitude: 75.1240, capacity: 100, accepted_food_type: 'Cooked Food', available_volunteers: 5 },
      }],
      []
    );
    expect(res.recommendations[0].recommendation_explanation.join(' ')).toContain(expectedPhrase);
  });

  test.each([10, 50])('FR03-65..66: Authenticated Restaurant generates recommendations for qty=%i', async (qty) => {
    const token = makeToken(10, 'Restaurant');
    const futureExpiry = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    donationRepo.createDonation.mockResolvedValue({
      donation_id: 80 + qty, restaurant_id: 10, food_type: 'Cooked Food', quantity: String(qty), expiry_time: futureExpiry, pickup_location: 'Hubballi', status: 'Available',
    });
    userRepo.findNgosWithProfile.mockResolvedValue([]);
    userRepo.findByRole.mockResolvedValue([]);
    const res = await request(app)
      .post('/api/v1/recommendations/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ food_type: 'Cooked Food', quantity: qty, expiry_time: futureExpiry, pickup_location: 'Hubballi' });
    expect(res.status).toBe(200);
    expect(res.body.recommendations).toEqual([]);
  });
});

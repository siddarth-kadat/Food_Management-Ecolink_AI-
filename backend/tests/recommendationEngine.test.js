const { haversineKm, generateRecommendation } = require('../src/ai/recommendationEngine');

describe('MCDA Recommendation Engine Parity Tests', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '15.3647', lon: '75.1240' }],
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('haversineKm computes accurate distance between Hubballi and Dharwad', () => {
    const dist = haversineKm([15.3647, 75.1240], [15.4589, 75.0078]);
    expect(dist).toBeGreaterThan(14);
    expect(dist).toBeLessThan(18);
  });

  test('generateRecommendation ranks NGOs by weighted MCDA score and returns Top 2', async () => {
    const soonExpiry = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
    const donation = {
      food_type: 'Cooked Food',
      quantity: '30',
      expiry_time: soonExpiry,
      pickup_location: 'Vidya Nagar, Hubballi',
    };

    const ngos = [
      {
        user_id: 1,
        name: 'Far NGO',
        ngo_profile: {
          location: 'Bengaluru',
          latitude: 12.9716,
          longitude: 77.5946,
          capacity: 20,
          accepted_food_type: 'Bakery',
          available_volunteers: 0,
        },
      },
      {
        user_id: 2,
        name: 'Akshaya Patra Hubli',
        ngo_profile: {
          location: 'Hubballi',
          latitude: 15.3650,
          longitude: 75.1245,
          capacity: 200,
          accepted_food_type: 'Cooked Food,Vegetarian',
          available_volunteers: 12,
        },
      },
      {
        user_id: 3,
        name: 'Dharwad Food Rescue',
        ngo_profile: {
          location: 'Dharwad',
          latitude: 15.4589,
          longitude: 75.0078,
          capacity: 100,
          accepted_food_type: 'Cooked Food',
          available_volunteers: 5,
        },
      },
    ];

    const result = await generateRecommendation(donation, ngos, []);

    expect(result.recommendations).toHaveLength(2);
    expect(result.recommendations[0].ngo).toBe('Akshaya Patra Hubli');
    expect(result.recommendations[0].confidence_score).toBe(0.99);
    expect(result.recommendations[0].priority_score).toBe(0.95);
    expect(result.recommendations[0].delivery_risk).toBe('Low');
    expect(result.recommendations[1].ngo).toBe('Dharwad Food Rescue');
    expect(result.recommendations[1].delivery_risk).toBe('Low');
  });
});

const { parseQuantity } = require('../utils/helpers');

function haversineKm([lat1, lon1], [lat2, lon2]) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371.0;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function geocodeLocation(locationStr) {
  if (!locationStr || typeof locationStr !== 'string') return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(locationStr)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ecolink_ai_recommendation_engine' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return [parseFloat(data[0].lat), parseFloat(data[0].lon)];
    }
  } catch {
    // Fail gracefully matching Python geocodeLocation
  } finally {
    clearTimeout(timeout);
  }
  return null;
}

function toTitleCase(str) {
  return str.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase());
}

async function generateRecommendation(donation, ngos, volunteers) {
  const candidateScores = [];

  const donationFood = String(donation?.food_type || '').trim().toLowerCase();
  const donationQty = parseQuantity(donation?.quantity ?? 10);
  const expiryTime = donation?.expiry_time ? new Date(donation.expiry_time) : null;
  const pickupLocationStr = String(donation?.pickup_location || '');

  const pickupCoords = await geocodeLocation(pickupLocationStr);

  // Expiry Priority (10% weight)
  let expiryScore = 0.05;
  let priorityScore = 0.70;
  let expiryExplanation = 'Standard expiration window.';

  if (expiryTime && !Number.isNaN(expiryTime.getTime())) {
    const now = new Date();
    const hoursUntilExpiry = (expiryTime.getTime() - now.getTime()) / (1000 * 3600);

    if (hoursUntilExpiry <= 6) {
      expiryScore = 0.10;
      priorityScore = 0.95;
      expiryExplanation = 'Food expires soon so priority is increased.';
    } else if (hoursUntilExpiry <= 12) {
      expiryScore = 0.08;
      priorityScore = 0.85;
      expiryExplanation = `Food expires within ${Math.trunc(hoursUntilExpiry)} hours.`;
    }
  }

  for (const ngo of ngos) {
    const ngoName = ngo?.name || 'Community Food Bank';
    const profile = ngo?.ngo_profile || null;
    const explanations = [];

    const ngoLocation = profile?.location || 'City Center';

    // 1. Real Distance Calculation (40% weight)
    const ngoLat = profile?.latitude ?? null;
    const ngoLon = profile?.longitude ?? null;
    let distScore;

    if (pickupCoords && ngoLat !== null && ngoLon !== null) {
      const distKm = haversineKm(pickupCoords, [parseFloat(ngoLat), parseFloat(ngoLon)]);
      const distRounded = Math.round(distKm * 100) / 100;

      if (distKm <= 2.0) {
        distScore = 0.40;
        explanations.push(`NGO '${ngoName}' is closest to pickup location (${distRounded} km away).`);
      } else if (distKm <= 5.0) {
        distScore = 0.32;
        explanations.push(`NGO '${ngoName}' is near pickup location (${distRounded} km away).`);
      } else if (distKm <= 15.0) {
        distScore = 0.22;
        explanations.push(`NGO '${ngoName}' is ${distRounded} km away from pickup location.`);
      } else {
        distScore = 0.10;
        explanations.push(`NGO '${ngoName}' is located in ${ngoLocation} (${distRounded} km away).`);
      }
    } else {
      distScore = 0.25;
      explanations.push(`NGO '${ngoName}' is located in ${ngoLocation}.`);
    }

    // 2. Food Type Compatibility Score (25% weight)
    const acceptedRaw = String(profile ? (profile.accepted_food_type ?? 'Vegetarian,Prepared Meals') : 'Vegetarian');
    const acceptedTypes = acceptedRaw.split(',').map((t) => t.trim().toLowerCase());

    let foodScore;
    if (acceptedTypes.some((t) => donationFood.includes(t) || t.includes(donationFood))) {
      foodScore = 0.25;
      explanations.push(`NGO accepts this food category (${toTitleCase(donationFood)}).`);
    } else {
      foodScore = 0.08;
      explanations.push('NGO handles general food redistribution.');
    }

    // 3. Capacity Score (15% weight)
    const capacity = parseInt(profile ? (profile.capacity ?? 100) : 100, 10);
    let capacityScore;
    if (capacity >= donationQty) {
      capacityScore = 0.15;
      explanations.push(`NGO has sufficient storage capacity (${capacity} items).`);
    } else {
      capacityScore = 0.05;
      explanations.push(`NGO storage capacity (${capacity} items) is partially filled.`);
    }

    // 4. Volunteer Availability Score (10% weight)
    const ngoVols = parseInt(profile ? (profile.available_volunteers ?? 0) : 0, 10);
    let volScore;
    if (ngoVols >= 10) {
      volScore = 0.10;
      explanations.push(`Multiple volunteers (${ngoVols}) are available.`);
    } else if (ngoVols > 0) {
      volScore = 0.07;
      explanations.push(`${ngoVols} volunteer(s) available.`);
    } else {
      volScore = 0.02;
      explanations.push('Limited volunteer availability.');
    }

    explanations.push(expiryExplanation);

    const totalScore = distScore + foodScore + capacityScore + volScore + expiryScore;
    const confidenceScore = Math.round(Math.min(Math.max(totalScore, 0.50), 0.99) * 100) / 100;

    let deliveryRisk;
    if (volScore >= 0.07) {
      deliveryRisk = 'Low';
    } else if (volScore >= 0.04) {
      deliveryRisk = 'Medium';
    } else {
      deliveryRisk = 'High';
    }

    candidateScores.push({
      ngo_obj: ngo,
      ngo_name: ngoName,
      confidence_score: confidenceScore,
      priority_score: Math.round(priorityScore * 100) / 100,
      delivery_risk: deliveryRisk,
      recommendation_explanation: explanations,
      _total_score: totalScore,
    });
  }

  candidateScores.sort((a, b) => b._total_score - a._total_score);
  const topCandidates = candidateScores.slice(0, 2);

  const formattedRecommendations = topCandidates.map((cand) => ({
    ngo: cand.ngo_name,
    confidence_score: cand.confidence_score,
    priority_score: cand.priority_score,
    delivery_risk: cand.delivery_risk,
    recommendation_explanation: cand.recommendation_explanation,
    _ngo_obj: cand.ngo_obj,
  }));

  return {
    recommendations: formattedRecommendations,
  };
}

module.exports = {
  haversineKm,
  geocodeLocation,
  generateRecommendation,
};

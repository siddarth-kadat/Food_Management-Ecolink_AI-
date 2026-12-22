const userRepo = require('../repositories/userRepo');
const recommendationRepo = require('../repositories/recommendationRepo');
const { generateRecommendation } = require('../ai/recommendationEngine');

async function getRecommendation(donation) {
  const ngos = await userRepo.findNgosWithProfile();
  const volunteers = await userRepo.findByRole('Volunteer');

  const aiResult = await generateRecommendation(donation, ngos, volunteers);
  const recommendationsList = aiResult.recommendations || [];

  if (recommendationsList.length > 0) {
    for (const rec of recommendationsList) {
      const topNgo = rec._ngo_obj;
      const ngoId = topNgo?.user_id ?? (ngos[0]?.user_id ?? 1);

      const explanationText = Array.isArray(rec.recommendation_explanation)
        ? rec.recommendation_explanation.join('; ')
        : String(rec.recommendation_explanation);

      await recommendationRepo.createRecommendation({
        donation_id: donation.donation_id,
        ngo_id: ngoId,
        confidence_score: Number(rec.confidence_score),
        priority_score: Number(rec.priority_score),
        delivery_risk: String(rec.delivery_risk),
        recommendation_explanation: explanationText,
      });
    }
  }

  for (const rec of recommendationsList) {
    delete rec._ngo_obj;
  }

  return aiResult;
}

module.exports = {
  getRecommendation,
};

const dashboardService = require('../services/dashboardService');

async function getStats(req, res, next) {
  try {
    const userId = parseInt(req.user.sub, 10);
    const role = req.user.role;
    const stats = await dashboardService.getDashboardStats(userId, role);
    return res.status(200).json(stats);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStats,
};

const express = require('express');
const corsMiddleware = require('./config/cors');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const donationRoutes = require('./routes/donationRoutes');
const recommendationRoutes = require('./routes/recommendationRoutes');
const ngoRoutes = require('./routes/ngoRoutes');
const volunteerRoutes = require('./routes/volunteerRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');

const app = express();

app.use(corsMiddleware);
app.use(express.json());

// Register API routers matching FastAPI prefixes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', donationRoutes);
app.use('/api/v1', recommendationRoutes);
app.use('/api/v1/ngo', ngoRoutes);
app.use('/api/v1/volunteer', volunteerRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);

app.get('/', (req, res) => {
  res.status(200).json({ message: 'EcoLink AI API is running' });
});

app.use(errorHandler);

module.exports = app;

// src/server.js
require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const connectDB = require('./config/db');
const redisConnection = require('./config/redis');
const holdWorker = require('./queues/holdExpiry.worker'); // start worker
const { holdExpiryQueue } = require('./queues');
const hostelRoutes = require('./routes/hostel.routes');
const bookingRoutes = require('./routes/booking.routes');
const paymentRoutes = require('./routes/payment.routes');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const app = express();
app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(bodyParser.json()); // general parsing

// routes
app.use('/api/hostels', hostelRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);

// error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

const PORT = process.env.PORT || 5000;
(async () => {
  await connectDB(process.env.MONGO_URI);
  // ensure redis connection ready
  redisConnection.on('connect', () => console.log('Redis connected (server)'));
  redisConnection.on('error', (e) => console.error('Redis error (server)', e));

  app.listen(PORT, () => console.log(`Server running on ${PORT}`));
})();

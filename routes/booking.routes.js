// src/routes/booking.routes.js
const express = require('express');
const router = express.Router();
const { searchAvailability, createHold, cancelBooking } = require('../controllers/booking.controller');

router.get('/search', searchAvailability);
router.post('/hold', createHold);
router.post('/:bookingId/cancel', cancelBooking);

module.exports = router;

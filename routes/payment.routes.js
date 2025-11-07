// src/routes/payment.routes.js
const express = require('express');
const router = express.Router();
const { createOrder, confirmPayment } = require('../controllers/payment.controller');

router.post('/:bookingId/create-order', createOrder);
router.post('/:bookingId/confirm', express.json(), confirmPayment);

module.exports = router;

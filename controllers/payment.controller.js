// src/controllers/payment.controller.js
const Razorpay = require('razorpay');
const crypto = require('crypto');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const HostelAvailability = require('../models/HostelAvailability');
const { holdExpiryQueue } = require('../queues');

const razorpay = new Razorpay({
  key_id: process.env.RZP_KEY_ID,
  key_secret: process.env.RZP_KEY_SECRET
});

async function createOrder(req, res, next) {
  try {
    const { bookingId } = req.params;
    if (!bookingId) return res.status(400).json({ error: 'bookingId required' });

    const booking = await Booking.findById(bookingId);
    console.log("Bookings-----",booking);
    
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (booking.status !== 'HOLD') return res.status(400).json({ error: 'Booking not in HOLD' });

    const orderPayload = {
      amount: booking.priceCents,
      currency: 'INR',
      receipt: `booking_${booking._id}`,
      payment_capture: 1
    };

    

    const order = await razorpay.orders.create(orderPayload);
    booking.payment = booking.payment || {};
    booking.payment.razorpayOrderId = order.id;
    await booking.save();

    res.json({ order });
  } catch (err) { next(err); }
}

async function confirmPayment(req, res, next) {
  try {
    const { bookingId } = req.params;
    const { razorpayPaymentId, razorpayOrderId, razorpaySignature } = req.body;
    if (!bookingId) return res.status(400).json({ error: 'bookingId required' });
    if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
      return res.status(400).json({ error: 'payment fields required' });
    }

    const generated = crypto.createHmac('sha256', process.env.RZP_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (generated !== razorpaySignature) return res.status(400).json({ error: 'Invalid signature' });

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) { await session.abortTransaction(); session.endSession(); return res.status(404).json({ error: 'Booking not found' }); }

      if (booking.status === 'CONFIRMED') { await session.commitTransaction(); session.endSession(); return res.json({ ok: true, message: 'Already confirmed' }); }
      if (booking.status !== 'HOLD') { await session.abortTransaction(); session.endSession(); return res.status(400).json({ error: 'Booking not in HOLD state' }); }
      if (!booking.payment || booking.payment.razorpayOrderId !== razorpayOrderId) { await session.abortTransaction(); session.endSession(); return res.status(400).json({ error: 'Order ID mismatch' }); }

      const nights = [];
      for (let d = new Date(booking.startDate); d < new Date(booking.endDate); d.setUTCDate(d.getUTCDate()+1)) {
        nights.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())));
      }

      for (const date of nights) {
        const upd = await HostelAvailability.findOneAndUpdate(
          { roomTypeId: booking.roomTypeId, date },
          { $inc: { heldRooms: -booking.quantity, reservedRooms: booking.quantity } },
          { session, new: true }
        );
        if (!upd) throw new Error(`Availability missing for ${date.toISOString().slice(0,10)}`);
      }

      booking.status = 'CONFIRMED';
      booking.payment = booking.payment || {};
      booking.payment.razorpayPaymentId = razorpayPaymentId;
      booking.payment.razorpaySignature = razorpaySignature;
      booking.updatedAt = new Date();
      await booking.save({ session });

      await session.commitTransaction();
      session.endSession();

      // best-effort: remove hold expiry job
      try { if (booking.holdJobId) await holdExpiryQueue.remove(booking.holdJobId.toString()).catch(()=>{}); } catch (e) {}

      return res.json({ ok: true });
    } catch (err) {
      await session.abortTransaction();
      session.endSession();
      throw err;
    }
  } catch (err) { next(err); }
}

module.exports = { createOrder, confirmPayment };

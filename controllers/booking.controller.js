// src/controllers/booking.controller.js
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const HostelAvailability = require('../models/HostelAvailability');
const WeeklyAvailability = require('../models/WeeklyAvailability');
const Block = require('../models/Block');
const { holdSchema } = require('../validators/booking.validator');
const { holdExpiryQueue } = require('../queues');

function getNights(startDate, endDate) {
  const nights = [];
  for (let d = new Date(startDate); d < new Date(endDate); d.setUTCDate(d.getUTCDate()+1)) {
    nights.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())));
  }
  return nights;
}

async function searchAvailability(req, res, next) {
  try {
    const { roomTypeId, start, end } = req.query;
    if (!roomTypeId || !start || !end) return res.status(400).json({ error: 'roomTypeId,start,end required' });

    const nights = getNights(new Date(start), new Date(end));
    if (nights.length === 0) return res.status(400).json({ error: 'Invalid date range' });

    const weekly = await WeeklyAvailability.find({ roomTypeId });
    
    const weeklyMap = new Map(weekly.map(w => [w.weekday, w]));

    const perNight = [];
    for (const date of nights) {
      const weekday = date.getUTCDay();
      const rule = weeklyMap.get(weekday);
      if (rule && rule.isAvailable === false) {
        perNight.push({ date: date.toISOString().slice(0,10), availableCount: 0, reason: 'Closed (weekly rule)' });
        continue;
      }
      const block = await Block.findOne({
        $or: [{ roomTypeId }, { hostelId: req.query.hostelId }],
        startAt: { $lte: new Date(date.getTime() + 86400000 - 1) },
        endAt: { $gt: date }
      });
      if (block) {
        perNight.push({ date: date.toISOString().slice(0,10), availableCount: 0, reason: 'Closed (block)' });
        continue;
      }
      const slot = await HostelAvailability.findOne({ roomTypeId, date });
      const availableCount = slot ? slot.totalRooms - slot.reservedRooms - slot.heldRooms : 0;
      perNight.push({ date: date.toISOString().slice(0,10), availableCount });
    }

    const allAvailable = perNight.every(p => p.availableCount > 0);
    res.json({ available: allAvailable, perNight, message: allAvailable ? 'Available' : 'Partial/Unavailable' });
  } catch (err) { next(err); }
}

async function createHold(req, res, next) {
  try {
    const { error, value } = holdSchema.validate(req.body);
    if (error) return res.status(400).json({ error: error.message });
    const { userId, hostelId, roomTypeId, startDate, endDate, quantity, holdMinutes } = value;

    const nights = getNights(new Date(startDate), new Date(endDate));
    if (nights.length === 0) return res.status(400).json({ error: 'Invalid date range' });

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      // Check weekly rules and blocks & availability first
      for (const date of nights) {
        const weekday = date.getUTCDay();
        const weeklyRule = await WeeklyAvailability.findOne({ roomTypeId, weekday }).session(session);
        if (weeklyRule && weeklyRule.isAvailable === false) {
          throw new Error(`Closed on ${date.toISOString().slice(0,10)} (weekly rule)`);
        }

        const block = await Block.findOne({
          $or: [{ roomTypeId }, { hostelId }],
          startAt: { $lte: new Date(date.getTime() + 86400000 - 1) },
          endAt: { $gt: date }
        }).session(session);
        if (block) throw new Error(`Closed on ${date.toISOString().slice(0,10)} (block)`);

        const slot = await HostelAvailability.findOne({ roomTypeId, date }).session(session);
        if (!slot) throw new Error(`No availability data for ${date.toISOString().slice(0,10)}`);
        const available = slot.totalRooms - slot.reservedRooms - slot.heldRooms;
        if (available < quantity) throw new Error(`Insufficient on ${date.toISOString().slice(0,10)}`);
      }

      // Increment heldRooms
      for (const date of nights) {
        await HostelAvailability.updateOne({ roomTypeId, date }, { $inc: { heldRooms: quantity } }).session(session);
      }

      const holdExpiresAt = new Date(Date.now() + holdMinutes * 60 * 1000);
      const pricePerNight = (await HostelAvailability.findOne({ roomTypeId, date: nights[0] }).session(session)).priceCents || 0;
      const totalPrice = pricePerNight * quantity * nights.length;

      const booking = new Booking({
        userId, hostelId, roomTypeId, startDate, endDate,
        quantity, status: 'HOLD', holdExpiresAt, priceCents: totalPrice
      });

      await booking.save({ session });

      // schedule hold expiry job & store id on booking
      const job = await holdExpiryQueue.add('expire', { bookingId: booking._id.toString() }, { delay: holdMinutes * 60 * 1000 });
      booking.holdJobId = job.id.toString();
      await booking.save({ session });

      await session.commitTransaction();
      session.endSession();

      res.json({ bookingId: booking._id, holdExpiresAt, priceCents: totalPrice });
    } catch (err) {
      await session.abortTransaction();
      session.endSession();
      throw err;
    }
  } catch (err) { next(err); }
}

async function cancelBooking(req, res, next) {
  try {
    const { bookingId } = req.params;
    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) return res.status(404).json({ error: 'Booking not found' });
      if (booking.status !== 'HOLD' && booking.status !== 'CONFIRMED') {
        await session.commitTransaction();
        session.endSession();
        return res.json({ ok: true, message: 'Already cancelled/expired' });
      }

      // If HOLD: decrement heldRooms; if CONFIRMED: decrement reservedRooms
      const nights = getNights(new Date(booking.startDate), new Date(booking.endDate));
      for (const date of nights) {
        const inc = booking.status === 'HOLD' ? { heldRooms: -booking.quantity } : { reservedRooms: -booking.quantity };
        await HostelAvailability.updateOne({ roomTypeId: booking.roomTypeId, date }, { $inc: inc }).session(session);
      }

      booking.status = 'CANCELLED';
      booking.updatedAt = new Date();
      await booking.save({ session });

      await session.commitTransaction();
      session.endSession();

      // remove hold job if present
      try {
        if (booking.holdJobId) await holdExpiryQueue.remove(booking.holdJobId.toString()).catch(()=>{});
      } catch (e) { /* ignore */ }

      res.json({ ok: true });
    } catch (err) {
      await session.abortTransaction();
      session.endSession();
      throw err;
    }
  } catch (err) { next(err); }
}

module.exports = { searchAvailability, createHold, cancelBooking };

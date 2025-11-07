// src/queues/holdExpiry.worker.js
const { Worker } = require('bullmq');
const connection = require('../config/redis');
const Booking = require('../models/Booking');
const HostelAvailability = require('../models/HostelAvailability');
const mongoose = require('mongoose');

const worker = new Worker('holdExpiry', async job => {
  const { bookingId } = job.data;
  if (!bookingId) return;
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const booking = await Booking.findById(bookingId).session(session);
    if (!booking) {
      await session.commitTransaction();
      session.endSession();
      return;
    }
    if (booking.status !== 'HOLD') {
      await session.commitTransaction();
      session.endSession();
      return;
    }

    // compute nights
    const nights = [];
    for (let d = new Date(booking.startDate); d < new Date(booking.endDate); d.setUTCDate(d.getUTCDate()+1)) {
      nights.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())));
    }

    for (const date of nights) {
      await HostelAvailability.updateOne({
        roomTypeId: booking.roomTypeId,
        date
      }, {
        $inc: { heldRooms: -booking.quantity }
      }).session(session);
    }

    booking.status = 'EXPIRED';
    booking.updatedAt = new Date();
    await booking.save({ session });

    await session.commitTransaction();
    session.endSession();
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    console.error('holdExpiry worker error:', err);
    throw err;
  }
}, { connection });

worker.on('failed', (job, err) => {
  console.error('HoldExpiry job failed', job.id, err);
});

module.exports = worker;

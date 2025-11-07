// src/models/Booking.js
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const BookingSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true },
  hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true },
  roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  quantity: { type: Number, default: 1 },
  status: { type: String, enum: ['HOLD','CONFIRMED','CANCELLED','EXPIRED'], default: 'HOLD' },
  holdExpiresAt: { type: Date },
  holdJobId: { type: String, default: null }, // store hold expiry job id
  priceCents: { type: Number, default: 0 },
  payment: {
    razorpayOrderId: String,
    razorpayPaymentId: String,
    razorpaySignature: String
  },
  meta: Schema.Types.Mixed,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

BookingSchema.index({ hostelId:1, roomTypeId:1, startDate:1, endDate:1, status:1 });

module.exports = mongoose.model('Booking', BookingSchema);

// src/models/HostelAvailability.js
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const HostelAvailabilitySchema = new Schema({
  hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true },
  roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
  date: { type: Date, required: true }, // midnight UTC date for the night
  totalRooms: { type: Number, required: true },
  reservedRooms: { type: Number, default: 0 },
  heldRooms: { type: Number, default: 0 },
  priceCents: { type: Number, default: 0 }
}, { timestamps: true });

HostelAvailabilitySchema.index({ roomTypeId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('HostelAvailability', HostelAvailabilitySchema);

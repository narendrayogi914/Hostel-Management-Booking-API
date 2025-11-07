// src/models/WeeklyAvailability.js
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const WeeklyAvailabilitySchema = new Schema({
  roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
  weekday: { type: Number, min: 0, max: 6, required: true }, // 0=Sun..6=Sat
  isAvailable: { type: Boolean, default: true },
  capacityOverride: { type: Number, default: null }
});

WeeklyAvailabilitySchema.index({ roomTypeId: 1, weekday: 1 }, { unique: true });

module.exports = mongoose.model('WeeklyAvailability', WeeklyAvailabilitySchema);

// src/models/RoomType.js
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const RoomTypeSchema = new Schema({
  hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true },
  name: { type: String, required: true },
  isFungible: { type: Boolean, default: true },
  totalCount: { type: Number, default: 1 },
  capacity: { type: Number, default: 1 },
  priceCents: { type: Number, default: 0 }
}, { timestamps: true });

RoomTypeSchema.index({ hostelId: 1 });

module.exports = mongoose.model('RoomType', RoomTypeSchema);

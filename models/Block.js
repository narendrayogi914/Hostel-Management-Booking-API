// src/models/Block.js
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const BlockSchema = new Schema({
  hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true },
  roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', default: null }, // null => hostel-level
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  reason: { type: String, default: '' }
});

BlockSchema.index({ roomTypeId:1, startAt:1, endAt:1 });

module.exports = mongoose.model('Block', BlockSchema);

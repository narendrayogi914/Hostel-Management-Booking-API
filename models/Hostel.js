// src/models/Hostel.js
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const HostelSchema = new Schema({
  name: { type: String, required: true },
  slug: { type: String, index: true },
  address: { type: String, default: '' },
  partnerId: { type: Schema.Types.ObjectId, ref: 'Partner', default: null },
  checkInTime: { type: String, default: '14:00' },
  checkOutTime: { type: String, default: '11:00' },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Hostel', HostelSchema);

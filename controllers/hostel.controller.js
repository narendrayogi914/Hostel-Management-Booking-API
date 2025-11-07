// src/controllers/hostel.controller.js
const Hostel = require('../models/Hostel');
const RoomType = require('../models/RoomType');
const HostelAvailability = require('../models/HostelAvailability');
const { createHostel, createRoomType } = require('../validators/hostel.validator');
const { default: mongoose } = require('mongoose');
const WeeklyAvailability = require('../models/WeeklyAvailability');

async function createHostelHandler(req, res, next) {
  try {
    const { error, value } = createHostel.validate(req.body);
    if (error) return res.status(400).json({ error: error.message });
    const hostel = await Hostel.create(value);
    res.json({ hostel });
  } catch (err) { next(err); }
}

async function createRoomTypeHandler(req, res, next) {
  try {
    const { error, value } = createRoomType.validate(req.body);
    if (error) return res.status(400).json({ error: error.message });

    const roomType = await RoomType.create(value);

    // pre-create availability for next N days (optional)
    const daysToCreate = 60;
    const arr = [];
    for (let i = 0; i < daysToCreate; i++) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + i);
      const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      arr.push({
        hostelId: value.hostelId,
        roomTypeId: roomType._id,
        date,
        totalRooms: value.totalCount,
        reservedRooms: 0,
        heldRooms: 0,
        priceCents: value.priceCents
      });
    }
    await HostelAvailability.insertMany(arr).catch(() => { /* ignore duplicates */ });

    res.json({ roomType });
  } catch (err) { next(err); }
}


async function getAllHostels(req, res) {
  try {
    const hostels = await Hostel.find(); // ✅ await is required
    res.status(200).json(hostels);       // ✅ send response after data is fetched
  } catch (error) {
    console.error("Error fetching hostels:", error);
    res.status(500).json({ message: "Failed to fetch hostels" }); // ✅ proper error handling
  }
}
async function getAllRoom(req, res) {
  try {
    const { hostelId } = req.query; // ✅ Extract hostelId from query

    if (!hostelId) {
      return res.status(400).json({ message: "hostelId is required" });
    }

    // ✅ Check if hostelId is a valid MongoDB ObjectId
    if (!mongoose.Types.ObjectId.isValid(hostelId)) {
      return res.status(400).json({ message: "Invalid hostelId format" });
    }

    // ✅ Check if the hostel actually exists
    const hostelExists = await Hostel.findById(hostelId);
    if (!hostelExists) {
      return res.status(404).json({ message: "Hostel not found" });
    }

    // ✅ Fetch all room types related to that hostel
    const rooms = await RoomType.find({ hostelId });

    if (!rooms || rooms.length === 0) {
      return res.status(404).json({ message: "No rooms found for this hostel" });
    }

    res.status(200).json({
      message: "Rooms fetched successfully",
      hostel: hostelExists.name || hostelExists._id, // Optional: include hostel name
      totalRooms: rooms.length,
      data: rooms
    });

  } catch (error) {
    console.error("Error fetching rooms:", error);
    res.status(500).json({ message: "Failed to fetch rooms", error: error.message });
  }
}


async function setWeekly(req, res) {
  try {
    const { roomTypeId, weekday, isAvailable, capacityOverride, entries } = req.body;

    // ✅ Validate roomTypeId
    if (!roomTypeId) {
      return res.status(400).json({ message: "roomTypeId is required" });
    }
    if (!mongoose.Types.ObjectId.isValid(roomTypeId)) {
      return res.status(400).json({ message: "Invalid roomTypeId" });
    }

    // ✅ Check if RoomType exists
    const roomType = await RoomType.findById(roomTypeId).select("_id name");
    if (!roomType) {
      return res.status(404).json({ message: "RoomType not found" });
    }

    // ✅ BULK mode
    if (Array.isArray(entries) && entries.length > 0) {
      const ops = [];

      for (const e of entries) {
        const { weekday: wd, isAvailable: ava = true, capacityOverride: cap = null } = e;

        if (typeof wd !== "number" || wd < 0 || wd > 6) {
          return res.status(400).json({ message: `Invalid weekday in entries: ${JSON.stringify(e)}` });
        }

        ops.push({
          updateOne: {
            filter: { roomTypeId: new mongoose.Types.ObjectId(roomTypeId), weekday: wd }, // ✅ FIXED
            update: { $set: { isAvailable: !!ava, capacityOverride: cap ?? null } },
            upsert: true,
          },
        });
      }

      if (ops.length === 0) {
        return res.status(400).json({ message: "No valid entries provided" });
      }

      const result = await WeeklyAvailability.bulkWrite(ops);

      return res.status(200).json({
        message: "Weekly availability updated (bulk)",
        roomType: { id: roomType._id, name: roomType.name },
        bulkResult: result,
      });
    }

    // ✅ SINGLE mode
    if (weekday === undefined || weekday === null) {
      return res.status(400).json({ message: "weekday is required when not using entries" });
    }
    if (typeof weekday !== "number" || weekday < 0 || weekday > 6) {
      return res.status(400).json({ message: "weekday must be a number between 0 and 6" });
    }

    const update = {
      isAvailable: typeof isAvailable === "boolean" ? isAvailable : true,
      capacityOverride: capacityOverride ?? null,
    };

    const doc = await WeeklyAvailability.findOneAndUpdate(
      { roomTypeId: new mongoose.Types.ObjectId(roomTypeId), weekday }, // ✅ FIXED
      { $set: update },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      message: "Weekly availability set",
      roomType: { id: roomType._id, name: roomType.name },
      data: doc,
    });
  } catch (err) {
    console.error("setWeekly error:", err);
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: "Validation error", details: err.message });
    }
    return res.status(500).json({ message: "Failed to set weekly availability", error: err.message });
  }
}





module.exports = { createHostelHandler, createRoomTypeHandler, getAllHostels, getAllRoom, setWeekly };

// src/routes/hostel.routes.js
const express = require('express');
const router = express.Router();
const { createHostelHandler, createRoomTypeHandler, getAllHostels, getAllRoom, setWeekly } = require('../controllers/hostel.controller');

router.post('/', createHostelHandler);
router.post('/room-types', createRoomTypeHandler);
router.get('/room-types', getAllRoom);
router.get('/', getAllHostels)
router.post('/weekly-availability', setWeekly)

module.exports = router;

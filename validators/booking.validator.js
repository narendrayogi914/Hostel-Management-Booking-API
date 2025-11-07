const Joi = require('joi');

const holdSchema = Joi.object({
  userId: Joi.string().required(),
  hostelId: Joi.string().required(),
  roomTypeId: Joi.string().required(),
  startDate: Joi.date().required(),
  endDate: Joi.date().required(),
  quantity: Joi.number().integer().min(1).default(1),
  holdMinutes: Joi.number().integer().min(1).max(60).default(15)
});

module.exports = { holdSchema };

const Joi = require('joi');

const createHostel = Joi.object({
  name: Joi.string().required(),
  address: Joi.string().allow('', null)
});

const createRoomType = Joi.object({
  hostelId: Joi.string().required(),
  name: Joi.string().required(),
  isFungible: Joi.boolean().default(true),
  totalCount: Joi.number().integer().min(1).default(1),
  capacity: Joi.number().integer().min(1).default(1),
  priceCents: Joi.number().integer().min(0).default(0)
});

module.exports = { createHostel, createRoomType };

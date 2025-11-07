const { Queue } = require('bullmq');
const connection = require('../config/redis');

const holdExpiryQueue = new Queue('holdExpiry', { connection });

module.exports = { holdExpiryQueue };

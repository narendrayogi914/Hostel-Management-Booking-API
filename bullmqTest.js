// bullmqTest.js
const { Queue, Worker, QueueEvents } = require('bullmq');
const IORedis = require('ioredis');

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

// Create an ioredis instance with required options for BullMQ
const connection = new IORedis(REDIS_URL, {
  // IMPORTANT: BullMQ requires this to be `null`
  maxRetriesPerRequest: null,
  // Optional: disable ready check to avoid some connection delays
  enableReadyCheck: true
});

// Create queue, events, worker — all using the same connection
const testQueue = new Queue('testQueue', { connection });
const queueEvents = new QueueEvents('testQueue', { connection });

queueEvents.on('waiting', ({ jobId }) => console.log('Job waiting:', jobId));
queueEvents.on('completed', ({ jobId, returnvalue }) => console.log('Job completed:', jobId, returnvalue));
queueEvents.on('failed', ({ jobId, failedReason }) => console.log('Job failed:', jobId, failedReason));

const worker = new Worker('testQueue', async job => {
  console.log('Worker got job:', job.id, job.name, job.data);
  await new Promise(r => setTimeout(r, 500));
  return { ok: true };
}, { connection });

// Graceful shutdown
async function shutdown() {
  console.log('Shutting down...');
  await worker.close();
  await testQueue.close();
  await queueEvents.close();
  await connection.quit();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Add job and wait a bit
(async () => {
  const job = await testQueue.add('sayHello', { name: 'Narendra' });
  console.log('Added job id:', job.id);

  // Wait so worker can pick up job, then shutdown
  setTimeout(shutdown, 2000);
})();

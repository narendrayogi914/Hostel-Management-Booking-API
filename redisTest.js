const { Redis } = require("ioredis");

const redis = new Redis("redis://127.0.0.1:6379");

(async () => {
  try {
    await redis.set("testKey", "Hello Narendra");
    const value = await redis.get("testKey");
    console.log("✅ Redis connected successfully");
    console.log("Value:", value);
    redis.disconnect();
  } catch (err) {
    console.error("❌ Redis connection failed:", err);
  }
})();

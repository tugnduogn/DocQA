import Redis, { RedisOptions } from 'ioredis';
import { env } from './env';

export const getRedisConnectionOptions = (): RedisOptions => {
  if (env.REDIS_URL && env.REDIS_URL.trim() !== '') {
    try {
      const url = new URL(env.REDIS_URL);
      const isTls = url.protocol === 'rediss:' || url.hostname.includes('upstash.io');
      return {
        host: url.hostname,
        port: parseInt(url.port || '6379', 10),
        username: url.username || 'default',
        password: url.password || undefined,
        maxRetriesPerRequest: null,
        ...(isTls ? { tls: {} } : {}),
      };
    } catch (e) {
      console.warn('Không thể parse REDIS_URL, chuyển sang dùng REDIS_HOST/PORT/PASSWORD');
    }
  }

  const isTls =
    env.REDIS_HOST.includes('upstash.io') ||
    process.env.REDIS_TLS === 'true' ||
    Boolean(env.REDIS_PASSWORD && env.REDIS_HOST !== '127.0.0.1' && env.REDIS_HOST !== 'localhost');

  return {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    password: env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
    ...(isTls ? { tls: {} } : {}),
  };
};

export const redisConnectionOptions: RedisOptions = getRedisConnectionOptions();

export const redisClient = new Redis(redisConnectionOptions);

redisClient.on('connect', () => {
  console.log('✅ Redis connected successfully.');
});

redisClient.on('error', (err) => {
  console.error('❌ Redis connection error:', err.message);
});

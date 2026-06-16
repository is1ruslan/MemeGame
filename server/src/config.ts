export const PORT = Number(process.env.PORT ?? 5000)
export const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379'
export const GRACE_MS = Number(process.env.GRACE_MS ?? 20_000)
export const SESSION_TTL_SECONDS = Number(process.env.SESSION_TTL_SECONDS ?? 6 * 60 * 60)

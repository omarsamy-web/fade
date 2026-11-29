import { AppError } from "../errors";

/** In-memory fixed-window limiter. Single-instance only; swap for Redis when scaling horizontally. */
const hits = new Map<string, { n: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const h = hits.get(key);
  if (!h || h.reset <= now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    return;
  }
  h.n++;
  if (h.n > limit) throw new AppError("RATE_LIMITED");
}

export const resetRateLimits = () => hits.clear();

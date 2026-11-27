export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

export function checkSlidingWindowRateLimit(params: {
  bucketKey: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): RateLimitResult {
  const now = params.nowMs ?? Date.now();
  const cutoff = now - params.windowMs;
  const existing = buckets.get(params.bucketKey);
  const active = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (active.length >= params.limit) {
    const oldest = active[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + params.windowMs - now) / 1000)
    );
    buckets.set(params.bucketKey, { timestamps: active });
    return {
      allowed: false,
      remaining: 0,
      limit: params.limit,
      retryAfterSeconds,
    };
  }

  active.push(now);
  buckets.set(params.bucketKey, { timestamps: active });

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - active.length),
    limit: params.limit,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimiter(): void {
  buckets.clear();
}

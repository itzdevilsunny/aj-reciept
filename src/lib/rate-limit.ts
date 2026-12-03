interface RateEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateEntry>();

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim() || 'unknown';
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Checks whether an IP/key is currently rate-limited without incrementing the failure counter.
 */
export function isRateLimited(
  key: string,
  maxAttempts = 5
): { limited: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now >= entry.resetAt) {
    if (entry) buckets.delete(key);
    return { limited: false, retryAfterSec: 0, remaining: maxAttempts };
  }
  if (entry.count >= maxAttempts) {
    return {
      limited: true,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
      remaining: 0,
    };
  }
  return {
    limited: false,
    retryAfterSec: 0,
    remaining: Math.max(0, maxAttempts - entry.count),
  };
}

/**
 * Records a failed attempt in the sliding window.
 */
export function recordFailedAttempt(
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000
): { limited: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      limited: maxAttempts <= 1,
      retryAfterSec: Math.ceil(windowMs / 1000),
      remaining: Math.max(0, maxAttempts - 1),
    };
  }
  existing.count += 1;
  buckets.set(key, existing);
  return {
    limited: existing.count >= maxAttempts,
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    remaining: Math.max(0, maxAttempts - existing.count),
  };
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}

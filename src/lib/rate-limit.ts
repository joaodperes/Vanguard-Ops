// ============================================================================
// VANGUARD OPS — Lightweight bounded in-memory sliding-window rate limiter
// ============================================================================

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5000,
  ) {}

  consume(key: string, now = Date.now()): RateLimitDecision {
    const cutoff = now - this.windowMs;
    const prev = this.hits.get(key);
    const active = prev ? prev.filter((t) => t > cutoff) : [];

    if (active.length >= this.limit) {
      this.hits.set(key, active);
      const retryAfterMs = Math.max(0, active[0] + this.windowMs - now);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    active.push(now);
    this.hits.set(key, active);

    if (this.hits.size > this.maxKeys) {
      this.prune(cutoff);
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.limit - active.length),
      retryAfterMs: 0,
    };
  }

  private prune(cutoff: number): void {
    for (const [k, timestamps] of this.hits) {
      if (!timestamps.length || timestamps[timestamps.length - 1] <= cutoff) {
        this.hits.delete(k);
      }
    }
    while (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
  }

  reset(): void {
    this.hits.clear();
  }
}

/** Bounded deduplication set for short-lived idempotency keys / nonces. */
export class ExpiringNonceStore {
  private readonly seen = new Map<string, number>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 10_000,
  ) {}

  /** Returns true if the nonce is fresh and was recorded; false if already seen. */
  claim(nonce: string, now = Date.now()): boolean {
    const exp = this.seen.get(nonce);
    if (exp !== undefined && exp > now) {
      return false;
    }
    this.seen.set(nonce, now + this.ttlMs);
    if (this.seen.size > this.maxEntries) {
      for (const [k, expiresAt] of this.seen) {
        if (expiresAt <= now) this.seen.delete(k);
      }
      while (this.seen.size > this.maxEntries) {
        const oldest = this.seen.keys().next().value;
        if (oldest === undefined) break;
        this.seen.delete(oldest);
      }
    }
    return true;
  }

  clear(): void {
    this.seen.clear();
  }
}

export function clientIpFromHeaders(headers: { get(name: string): string | null }): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = headers.get("x-real-ip")?.trim();
  return real || "unknown";
}

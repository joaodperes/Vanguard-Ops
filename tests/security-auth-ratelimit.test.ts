import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { resolve } from "path";
import {
  createSessionToken,
  verifySessionToken,
  hashPassword,
  verifyPassword,
  dummyVerifyPassword,
  signProfileExport,
  verifyProfileExport,
  createOnlineMatchToken,
  verifyOnlineMatchToken,
  generatePlayerKey,
  MAX_PASSWORD_LENGTH,
} from "../src/lib/auth";
import {
  SlidingWindowLimiter,
  ExpiringNonceStore,
  clientIpFromHeaders,
} from "../src/lib/rate-limit";

describe("auth tokens, passwords, and HMAC signatures", () => {
  test("session tokens round-trip, reject tampering, and expire cleanly", () => {
    const now = 1_700_000_000_000;
    const ttlMs = 30 * 24 * 60 * 60 * 1000;
    const token = createSessionToken("player-123", ttlMs, now);
    expect(verifySessionToken(token, now + 1000)).toBe("player-123");
    // Tampered signature rejected
    expect(verifySessionToken(token.slice(0, -2) + "xx", now + 1000)).toBeNull();
    // Tampered payload rejected
    const parts = token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ sub: "other-player", exp: now + 999_999 })).toString("base64url");
    expect(verifySessionToken(`${forgedPayload}.${parts[1]}`, now + 1000)).toBeNull();
    // Expired token rejected (TTL is 30 days)
    expect(verifySessionToken(token, now + 31 * 24 * 60 * 60 * 1000)).toBeNull();
  });

  test("passwords hash with per-user salt, verify accurately, and enforce length cap", async () => {
    const hashA = await hashPassword("correct-horse-battery");
    const hashB = await hashPassword("correct-horse-battery");
    expect(hashA).not.toBe(hashB);
    expect(await verifyPassword("correct-horse-battery", hashA)).toBe(true);
    expect(await verifyPassword("wrong-password", hashA)).toBe(false);
    expect(await verifyPassword("x".repeat(MAX_PASSWORD_LENGTH + 1), hashA)).toBe(false);
    await expect(dummyVerifyPassword("probe")).resolves.toBeUndefined();
  });

  test("generatePlayerKey produces high-entropy unique keys", () => {
    const keys = new Set<string>();
    for (let i = 0; i < 64; i++) {
      const k = generatePlayerKey();
      expect(k.startsWith("p_")).toBe(true);
      expect(k.length).toBeGreaterThanOrEqual(20);
      keys.add(k);
    }
    expect(keys.size).toBe(64);
  });

  test("profile export HMAC signing detects tampering and ignores key ordering", () => {
    const payload = {
      format: "vanguard-ops-profile-v1",
      playerKey: "p_abc123",
      player: { name: "Operative", xp: 1200, credits: 500 },
      weaponUnlocks: [{ weaponId: "rifle_ar" }],
    };
    const sig = signProfileExport(payload);
    expect(verifyProfileExport(payload, sig)).toBe(true);
    // Reordered keys produce the exact same canonical signature
    const reordered = {
      weaponUnlocks: [{ weaponId: "rifle_ar" }],
      player: { credits: 500, name: "Operative", xp: 1200 },
      playerKey: "p_abc123",
      format: "vanguard-ops-profile-v1",
      signature: sig,
    };
    expect(verifyProfileExport(reordered, sig)).toBe(true);
    // Tampering credits invalidates signature
    const tampered = { ...payload, player: { ...payload.player, credits: 9_999_999 } };
    expect(verifyProfileExport(tampered, sig)).toBe(false);
    expect(verifyProfileExport(payload, undefined)).toBe(false);
  });

  test("online match tokens bind playerKey, stats, and expiration", () => {
    const now = 1_700_000_000_000;
    const token = createOnlineMatchToken(
      {
        nonce: "room1:1:sock1:100",
        playerKey: "p_hero",
        mode: "tdm",
        kills: 14,
        deaths: 4,
        assists: 3,
        score: 14,
        won: true,
        placement: 1,
        survivalWaves: 0,
        participants: 6,
        mapId: "terminal",
        timeOfDay: "night",
      },
      60_000,
      now,
    );
    const verified = verifyOnlineMatchToken(token, "p_hero", now + 5000);
    expect(verified).not.toBeNull();
    expect(verified?.kills).toBe(14);
    expect(verified?.won).toBe(true);
    expect(verified?.mapId).toBe("terminal");
    expect(verified?.timeOfDay).toBe("night");
    // Wrong playerKey rejected
    expect(verifyOnlineMatchToken(token, "p_attacker", now + 5000)).toBeNull();
    // Expired rejected
    expect(verifyOnlineMatchToken(token, "p_hero", now + 61_000)).toBeNull();
    // Tampered rejected
    expect(verifyOnlineMatchToken(token + "a", "p_hero", now + 5000)).toBeNull();
  });
});

describe("rate limiting and replay protection", () => {
  test("SlidingWindowLimiter enforces caps and refills after window elapses", () => {
    const limiter = new SlidingWindowLimiter(3, 1000);
    expect(limiter.consume("ip:1", 100).allowed).toBe(true);
    expect(limiter.consume("ip:1", 200).allowed).toBe(true);
    expect(limiter.consume("ip:1", 300).allowed).toBe(true);
    const blocked = limiter.consume("ip:1", 400);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    // Independent key unaffected
    expect(limiter.consume("ip:2", 400).allowed).toBe(true);
    // Refills once oldest hit falls outside the 1000ms window
    expect(limiter.consume("ip:1", 1101).allowed).toBe(true);
  });

  test("ExpiringNonceStore claims each nonce once until TTL expires", () => {
    const nonces = new ExpiringNonceStore(10_000);
    expect(nonces.claim("run-1", 1000)).toBe(true);
    expect(nonces.claim("run-1", 2000)).toBe(false);
    expect(nonces.claim("run-2", 2000)).toBe(true);
    expect(nonces.claim("run-1", 12_000)).toBe(true);
  });

  test("clientIpFromHeaders extracts first forwarded IP or fallback", () => {
    const h = new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" });
    expect(clientIpFromHeaders(h)).toBe("203.0.113.5");
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});

describe("reverse proxy SSRF hardening", () => {
  test("Caddyfile locks XTransformPort proxy strictly to port 3003", () => {
    const caddy = readFileSync(resolve(process.cwd(), "Caddyfile"), "utf8");
    expect(caddy).not.toContain("{query.XTransformPort}");
    expect(caddy).toContain("XTransformPort=3003");
    expect(caddy).toContain("reverse_proxy localhost:3003");
  });
});

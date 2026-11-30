import { describe, expect, test } from "bun:test";
import {
  validateShotRay,
  sanitizeArenaPosition,
  clampPlayerMovementStep,
  isReloadLocked,
  isAllowedSocketOrigin,
  MAX_ARENA_HEIGHT,
} from "../src/lib/server-authority";

describe("multiplayer server authority validation", () => {
  test("validateShotRay accepts legitimate eye-height shots and rejects spoofed origins", () => {
    const playerPos: [number, number, number] = [10, 0, -5];
    // Legitimate shot from player eye height
    expect(validateShotRay([10.1, 1.62, -4.9], [0, 0, 1], playerPos)).toBe(true);
    // Cross-map origin spoof rejected for ALL weapons
    expect(validateShotRay([30, 1.6, -5], [0, 0, 1], playerPos)).toBe(false);
    // Ceiling/underground origin spoof rejected
    expect(validateShotRay([10, 12, -5], [0, -1, 0], playerPos)).toBe(false);
    // Non-finite coordinates rejected
    expect(validateShotRay([Number.NaN, 1.6, -5], [0, 0, 1], playerPos)).toBe(false);
    expect(validateShotRay([10, 1.6, -5], [0, Number.POSITIVE_INFINITY, 1], playerPos)).toBe(false);
    // Non-unit direction vectors rejected
    expect(validateShotRay([10, 1.6, -5], [0, 0, 0], playerPos)).toBe(false);
    expect(validateShotRay([10, 1.6, -5], [5, 0, 0], playerPos)).toBe(false);
  });

  test("sanitizeArenaPosition rejects NaN/Infinity and clamps floor/ceiling/arena bounds", () => {
    const fallback: [number, number, number] = [4, 1, -3];
    expect(sanitizeArenaPosition([Number.NaN, 0, 0], fallback, 50)).toEqual([4, 1, -3]);
    expect(sanitizeArenaPosition([0, Number.POSITIVE_INFINITY, 0], fallback, 50)).toEqual([4, 1, -3]);
    expect(sanitizeArenaPosition("bad" as unknown, fallback, 50)).toEqual([4, 1, -3]);
    expect(sanitizeArenaPosition([999, 500, -999], fallback, 50)).toEqual([49, MAX_ARENA_HEIGHT, -49]);
    expect(sanitizeArenaPosition([10, -25, 12], fallback, 50)).toEqual([10, 0, 12]);
  });

  test("clampPlayerMovementStep allows normal sprinting and clamps teleports", () => {
    const prev: [number, number, number] = [0, 0, 0];
    // Normal 50ms sprint step (~0.5u) passes untouched
    expect(clampPlayerMovementStep(prev, [0.5, 0.2, 0.3], 50)).toEqual([0.5, 0.2, 0.3]);
    // Cross-map teleport in 50ms is clamped cleanly
    const clamped = clampPlayerMovementStep(prev, [100, 0, 0], 50);
    expect(clamped[0]).toBeLessThan(5);
    expect(clamped[0]).toBeGreaterThan(1);
    // Extreme vertical teleport clamped
    const verticalClamped = clampPlayerMovementStep(prev, [0, 45, 0], 50);
    expect(verticalClamped[1]).toBeLessThanOrEqual(14);
  });

  test("isReloadLocked enforces reload window with small latency grace", () => {
    expect(isReloadLocked(undefined, 10_000)).toBe(false);
    expect(isReloadLocked(12_000, 10_500)).toBe(true);
    // Within 120ms latency grace at end of reload -> allowed
    expect(isReloadLocked(12_000, 11_920)).toBe(false);
    expect(isReloadLocked(12_000, 12_100)).toBe(false);
  });

  test("isAllowedSocketOrigin restricts arbitrary origins while permitting local/LAN/explicit allowlist", () => {
    expect(isAllowedSocketOrigin(undefined, "")).toBe(true);
    expect(isAllowedSocketOrigin("http://localhost:3000", "")).toBe(true);
    expect(isAllowedSocketOrigin("http://127.0.0.1:3000", "")).toBe(true);
    expect(isAllowedSocketOrigin("http://192.168.1.42:3000", "")).toBe(true);
    expect(isAllowedSocketOrigin("https://3000-sandbox.e2b.app", "")).toBe(true);
    expect(isAllowedSocketOrigin("https://evil.example.com", "")).toBe(false);
    // Explicit ALLOWED_ORIGINS overrides default
    expect(isAllowedSocketOrigin("https://play.vanguardops.gg", "https://play.vanguardops.gg")).toBe(true);
    expect(isAllowedSocketOrigin("http://localhost:3000", "https://play.vanguardops.gg")).toBe(false);
  });
});

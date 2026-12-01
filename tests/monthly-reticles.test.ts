import { describe, expect, test } from "bun:test";
import { COSMETICS } from "../src/lib/cosmetics";
import { SHOP_ITEMS } from "../src/lib/shop-catalog";

describe("December 2026 reticle collection", () => {
  test("adds four unique reticle definitions", () => {
    const ids = ["reticle_sentinel", "reticle_meteor", "reticle_lockstep", "reticle_flux"];
    for (const id of ids) {
      expect(COSMETICS.some(item => item.id === id && item.kind === "reticle")).toBe(true);
    }
    expect(new Set(COSMETICS.filter(item => item.kind === "reticle").map(item => item.id)).size)
      .toBe(COSMETICS.filter(item => item.kind === "reticle").length);
  });

  test("adds authoritative Shop entries with both currencies", () => {
    const ids = ["reticle_sentinel", "reticle_meteor", "reticle_lockstep", "reticle_flux"];
    const items = SHOP_ITEMS.filter(item => item.kind === "reticle" && item.cosmeticId && ids.includes(item.cosmeticId));
    expect(items).toHaveLength(4);
    expect(items.some(item => item.currency === "credits")).toBe(true);
    expect(items.some(item => item.currency === "career")).toBe(true);
    expect(new Set(items.map(item => item.id)).size).toBe(4);
  });
});

import { describe, expect, it } from "vitest";
import { BUILDING_WORLD_LABELS } from "./world-labels";
import { TOWN_BUILDINGS_LAYOUT } from "./town-buildings";
import { computeDayNightState } from "./day-night";

describe("world-labels and office-readable day-night lighting", () => {
  it("defines recruiter-readable floating labels for all 8 town buildings", () => {
    for (const b of TOWN_BUILDINGS_LAYOUT) {
      const meta = BUILDING_WORLD_LABELS[b.id];
      expect(meta).toBeDefined();
      expect(meta.title.length).toBeGreaterThan(2);
      expect(meta.subtitle.length).toBeGreaterThan(2);
      expect(meta.accentHex).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it("keeps midnight ambient and directional light bright enough for office displays", () => {
    const midnight = computeDayNightState(0, true);
    expect(midnight.label).toBe("Midnight");
    expect(midnight.ambientIntensity).toBeGreaterThanOrEqual(1.3);
    expect(midnight.dirIntensity).toBeGreaterThanOrEqual(2.0);
  });
});

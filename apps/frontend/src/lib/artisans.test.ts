import { describe, expect, it } from "vitest";
import { formatDistance } from "./artisans";

describe("formatDistance", () => {
  it("affiche les mètres sous 1 km, arrondis à 100 m (100 m au minimum)", () => {
    expect(formatDistance(0.84)).toBe("800 m");
    expect(formatDistance(0)).toBe("100 m");
  });

  it("affiche les kilomètres avec une décimale", () => {
    expect(formatDistance(1.2)).toBe("1,2 km");
    expect(formatDistance(12)).toBe("12 km");
  });

  it("signale une position approximative", () => {
    expect(formatDistance(1.2, true)).toBe("≈ 1,2 km");
  });
});

import { describe, expect, it } from "vitest";
import { barHeight, shorten } from "./stationScene";

describe("station scene helpers", () => {
  it("shortens long labels only", () => {
    expect(shorten("DNS", 10)).toBe("DNS");
    expect(shorten("Protokol Datagram Pengguna", 10)).toBe("Protokol…");
  });

  it("keeps bars visible and relative to the best member", () => {
    expect(barHeight(0, 0)).toBeCloseTo(0.08);
    expect(barHeight(10, 10)).toBeCloseTo(0.88);
    expect(barHeight(5, 10)).toBeLessThan(barHeight(10, 10));
  });
});

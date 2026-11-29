import { describe, expect, it } from "vitest";
import { suggestStudy } from "./recommend";

const gap = (topic: string, missRatePercent: number, membersMissed: number) => ({ topic, answered: 10, missed: Math.round(missRatePercent / 10), missRatePercent, membersMissed, reviewPages: [] });

describe("study suggestion", () => {
  it("picks the weakest topic and easier games when mostly wrong", () => {
    const result = suggestStudy([gap("DNS", 30, 1), gap("TCP", 70, 3)]);
    expect(result.topic).toBe("TCP");
    expect(result.gameTypes).toEqual(["mcq", "tf"]);
    expect(result.reason).toContain("70%");
  });

  it("asks for recall when partly wrong, and a mixed warm-up without data", () => {
    expect(suggestStudy([gap("DNS", 40, 2)]).gameTypes).toContain("fill");
    const empty = suggestStudy([gap("DNS", 0, 0)]);
    expect(empty.topic).toBeNull();
    expect(empty.gameTypes).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import { nextStreak, previousStudyDay, studyDay } from "../src/lib/streak.js";

describe("study streak days", () => {
  it("counts days in Jakarta time, so 06:00 WIB is already the new day", () => {
    // 23:30 UTC on 30 Nov is 06:30 WIB on 1 Dec
    expect(studyDay(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
    expect(previousStudyDay(new Date("2026-11-30T23:30:00Z"))).toBe("2026-11-30");
    expect(studyDay(new Date("2026-11-30T16:59:00Z"))).toBe("2026-11-30");
  });

  it("starts at one, keeps the count on the same day, grows the next day and restarts after a gap", () => {
    expect(nextStreak(undefined, "2026-12-01", "2026-11-30")).toBe(1);
    expect(nextStreak({ streak: 4, last_play_date: "2026-12-01" }, "2026-12-01", "2026-11-30")).toBe(4);
    expect(nextStreak({ streak: 4, last_play_date: "2026-11-30" }, "2026-12-01", "2026-11-30")).toBe(5);
    expect(nextStreak({ streak: 4, last_play_date: "2026-11-28" }, "2026-12-01", "2026-11-30")).toBe(1);
  });
});

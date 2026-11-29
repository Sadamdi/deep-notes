import { describe, expect, it } from "vitest";
import { settleWithin } from "../src/modules/play/planner.js";

const later = <T>(value: T, ms: number) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
const useful = (value: string[]) => value.length > 0;

describe("session building deadline", () => {
  it("keeps what is ready and drops a stuck round", async () => {
    const result = await settleWithin([later(["a"], 5), later(["stuck"], 2000), later([], 5)], useful, 80, 80);
    expect(result).toEqual([["a"]]);
  });

  it("waits a little longer when nothing useful is ready, then gives up", async () => {
    expect(await settleWithin([later(["late"], 60)], useful, 10, 200)).toEqual([["late"]]);
    expect(await settleWithin([later(["never"], 2000)], useful, 10, 30)).toEqual([]);
  });
});

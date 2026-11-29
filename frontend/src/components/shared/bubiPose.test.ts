import { describe, expect, it } from "vitest";
import { ANIMATIONS } from "@deep-notes/shared";
import { poseFor } from "./bubiPose";

describe("3D Bubi poses", () => {
  it("gives every clip finite values that differ from rest", () => {
    const rest = poseFor("idle", 0.4, 1);
    for (const clip of ANIMATIONS) {
      const pose = poseFor(clip, 0.4, 1);
      expect(Object.values(pose).every(Number.isFinite), clip).toBe(true);
      if (clip !== "idle") expect(pose, clip).not.toEqual(rest);
    }
  });

  it("returns to rest after a gesture", () => {
    expect(poseFor("wave", 5, 1)).toEqual(poseFor("idle", 0, 1));
  });
});

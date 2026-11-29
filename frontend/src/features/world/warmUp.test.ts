import { describe, expect, it } from "vitest";
import { explainRequestSchema } from "@deep-notes/shared";
import { warmUpQuestion } from "./WarmUp";

describe("warm-up question", () => {
  it("names the topic when there is one and always fits the explain contract", () => {
    expect(warmUpQuestion("  DNS ")).toContain("tentang DNS");
    expect(warmUpQuestion("")).toContain("dari materi ini");
    expect(explainRequestSchema.safeParse({ question: warmUpQuestion("x".repeat(120)), style: "friend", level: "simple" }).success).toBe(true);
  });
});

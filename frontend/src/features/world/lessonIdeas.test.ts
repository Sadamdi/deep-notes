import { describe, expect, it } from "vitest";
import { keyIdea } from "./lessonIdeas";

describe("keyIdea", () => {
  it("takes the subject of a definition", () => {
    expect(keyIdea("Topologi bintang adalah susunan jaringan dengan satu switch pusat. Semua kabel menuju ke sana.")).toBe("Topologi bintang");
  });
  it("drops filler words at the start and shortens long sentences", () => {
    expect(keyIdea("Nah, jadi semua perangkat terhubung ke switch pusat lewat kabel masing-masing.")).toBe("Semua perangkat terhubung ke switch pusat…");
  });
  it("skips a greeting sentence", () => {
    expect(keyIdea("Halo semuanya! Router adalah perangkat yang meneruskan paket.")).toBe("Router");
  });
  it("never returns an empty idea", () => {
    expect(keyIdea("Nah, ")).toBe("Ide penting");
  });
});

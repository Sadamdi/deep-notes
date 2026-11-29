import { describe, expect, it } from "vitest";
import { buddySceneFor } from "./BubiBuddy";

describe("Bubi buddy scenes", () => {
  it("covers the learning and workspace screens", () => {
    for (const path of ["/home", "/discover", "/workspaces", "/workspaces/new", "/workspaces/a", "/workspaces/a/team", "/workspaces/a/notes", "/workspaces/a/discussion", "/workspaces/a/visualization", "/workspaces/a/sources/b/map", "/profile", "/friends", "/studio", "/account"]) {
      expect(buddySceneFor(path), path).toBeDefined();
    }
  });

  it("stays away where a screen already has its own Bubi", () => {
    for (const path of ["/game", "/game/a", "/game/a/sessions/b", "/game/a/quizzes/c", "/workspaces/a/companion", "/workspaces/a/class", "/login"]) {
      expect(buddySceneFor(path), path).toBeUndefined();
    }
  });
});

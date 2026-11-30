import { describe, expect, it } from "vitest";
import { clampToRoom, nearestStation, OBSTACLES, pushOut, ROOM, standingPoint, stationHref, STATIONS, stationTurn } from "./worldLayout";

describe("workspace room layout", () => {
  it("lets every station be reached from its standing point", () => {
    for (const station of STATIONS) {
      const point = standingPoint(station);
      expect(nearestStation(point.x, point.z)?.key, station.key).toBe(station.key);
      expect(clampToRoom(point.x, point.z)).toEqual(point);
    }
  });

  it("keeps walkers inside and links to existing routes", () => {
    expect(clampToRoom(99, -99)).toEqual({ x: ROOM.halfWidth - 0.5, z: -ROOM.halfDepth + 0.5 });
    expect(nearestStation(0, 0)).toBeNull();
    expect(stationHref("n1", STATIONS.find((s) => s.key === "game")!)).toBe("/game/n1");
    expect(stationHref("n1", STATIONS[0]!)).toBe("/workspaces/n1");
  });
});

describe("solid furniture", () => {
  it("pushes a walker out of furniture but leaves standing points free", () => {
    // every piece of furniture: a walker dropped on it ends up outside, and pushing again changes nothing
    for (const station of STATIONS) {
      const pushed = pushOut(station.x + 0.2, station.z + 0.1, OBSTACLES);
      expect(Math.hypot(pushed.x - station.x, pushed.z - station.z), station.key).toBeGreaterThan(0.3);
      const again = pushOut(pushed.x, pushed.z, OBSTACLES);
      expect(Math.hypot(again.x - pushed.x, again.z - pushed.z), station.key).toBeLessThan(1e-6);
    }
    // the wide board blocks its far end too, not just its middle
    const board = STATIONS.find((station) => station.key === "class")!;
    const end = pushOut(board.x + 0.95 * Math.cos(stationTurn(board)), board.z - 0.95 * Math.sin(stationTurn(board)), OBSTACLES);
    expect(Math.hypot(end.x - board.x, end.z - board.z)).toBeGreaterThan(0.95);
    for (const station of STATIONS) {
      const point = standingPoint(station);
      expect(pushOut(point.x, point.z, OBSTACLES), station.key).toEqual(point);
    }
  });
});

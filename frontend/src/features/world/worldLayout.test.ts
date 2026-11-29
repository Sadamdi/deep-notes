import { describe, expect, it } from "vitest";
import { clampToRoom, nearestStation, ROOM, standingPoint, stationHref, STATIONS } from "./worldLayout";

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

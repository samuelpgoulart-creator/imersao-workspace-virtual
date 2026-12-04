import type { LayoutTemplate, Vec2 } from "@/domain/types";

import { hqDesks, imersaoHqScene, imersaoHqV1 } from "./imersao-hq-v1";
import { publicVisitLayout, publicVisitRooms } from "./imersao-public-visit";
import { isBlocked, roomAt } from "./navigation";
import type { SceneLayout } from "./scene-layout";

const rooms = imersaoHqV1.rooms.map((room, index) => {
  const interior = publicVisitRooms[index]!;
  return { ...room, area: interior.area, spawn: interior.spawn };
});

// Render names come from the public model; the authenticated room keeps its identity.
export const hqInteriorKeys = Object.fromEntries(
  rooms.map((room, index) => [room.key, publicVisitRooms[index]!.key]),
);

const layout: LayoutTemplate = {
  ...imersaoHqV1,
  rooms,
  bounds: publicVisitLayout.bounds,
  obstacles: publicVisitLayout.obstacles,
  entryPoints: publicVisitLayout.entryPoints,
};

const roomsByKey = new Map(rooms.map((room) => [room.key, room]));

const offsets = Array.from({ length: 11 }, (_, i) => (i - 5) * 0.4)
  .flatMap((x, _, list) => list.map((z) => ({ x, z })))
  .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));

function roomArrival(key: string, preferred: Vec2) {
  const room = roomsByKey.get(key)!;
  for (const offset of offsets) {
    const point = { x: preferred.x + offset.x, z: preferred.z + offset.z };
    if (roomAt(layout, point) === key && !isBlocked(layout, point)) return point;
  }
  return room.spawn;
}

const columnCounts: Readonly<Record<string, number>> = {
  sales: 3,
  administrative: 2,
  finance: 2,
  support: 2,
  projects: 8,
  legal: 2,
  research: 5,
};

const desks = hqDesks.map((desk) => {
  const { min, max } = roomsByKey.get(desk.sectorKey)!.area;
  const width = max.x - min.x;
  const depth = max.z - min.z;
  const columns = columnCounts[desk.sectorKey]!;
  const column = (desk.number - 1) % columns;
  const row = Math.floor((desk.number - 1) / columns);
  const centerX = (min.x + max.x) / 2;
  const centerZ = (min.z + max.z) / 2;
  const ratio = column / (columns - 1) - 0.5;
  const projects = desk.sectorKey === "projects";
  const research = desk.sectorKey === "research";
  const position = {
    x:
      centerX +
      (projects
        ? (column - 3.5) * width * 0.109 + (column >= 4 ? 0.25 : -0.25)
        : ratio * width * (research ? 0.76 : 0.52)),
    z: centerZ + depth * (research ? -0.14 + row * 0.38 : (projects ? -0.2 : -0.18) + row * 0.39),
  };
  return {
    ...desk,
    position,
    arrival: roomArrival(desk.sectorKey, { x: position.x, z: position.z + 2.25 }),
  };
});

const stationRooms = {
  "reception-info": "reception",
  "agent-projects": "projects",
  "agent-sales": "sales",
  "meeting-board": "meeting",
  "xr-station": "xr_lab",
  "lounge-board": "lounge",
} as const;

const stationAnchors: Readonly<Record<string, Vec2>> = {
  "reception-info": { x: -29.8, z: 16.9 },
  "agent-projects": { x: -12.5, z: 4.3 },
  "agent-sales": { x: -30.1, z: -14 },
  "meeting-board": { x: 15.5, z: 13.1 },
  "xr-station": { x: 29.9, z: 20 },
  "lounge-board": { x: 13.9, z: 30.1 },
};

export const imersaoHqRenovatedScene: SceneLayout = {
  ...imersaoHqScene,
  appearance: "imersao-renovated",
  layout: {
    ...layout,
    workstations: layout.workstations.map((station) => ({
      ...station,
      position: roomArrival(
        stationRooms[station.key as keyof typeof stationRooms],
        stationAnchors[station.key]!,
      ),
    })),
    callArrivals: { "booth-1": roomArrival("booths", { x: -13.52, z: 32.65 }) },
  },
  desks,
};

import type { Rect, Vec2 } from "@/domain/types";

export const visitAuditoriumKey = "area-18";
export const visitAuditoriumArea: Rect = { min: { x: -10, z: 40 }, max: { x: 10, z: 52 } };
export const interiorScale = 1 / 0.56;
const cut = 1.625;
const doorway = 1.57;
const rim = 0.18;

export type VisitWall = { from: Vec2; to: Vec2; high: boolean };

const edge = (from: Vec2, to: Vec2, high = false): VisitWall => ({ from, to, high });

export function visitRoomPolygon(area: Rect, auditorium = false): Vec2[] {
  const { min, max } = area;
  if (auditorium) {
    return [
      min,
      { x: max.x, z: min.z },
      { x: max.x, z: max.z - cut },
      { x: max.x - cut, z: max.z },
      { x: min.x + cut, z: max.z },
      { x: min.x, z: max.z - cut },
    ];
  }
  return [min, { x: max.x, z: min.z }, max, { x: min.x, z: max.z }];
}

export function visitRoomWalls(area: Rect, auditorium = false): VisitWall[] {
  const { min, max } = area;
  const cx = (min.x + max.x) / 2;
  if (auditorium) {
    const [frontLeft, frontRight, sideRight, backRight, backLeft, sideLeft] = visitRoomPolygon(area, true) as [Vec2, Vec2, Vec2, Vec2, Vec2, Vec2];
    return [
      edge(frontLeft, { x: cx - doorway, z: min.z }),
      edge({ x: cx + doorway, z: min.z }, frontRight),
      edge(frontRight, sideRight, true),
      edge(sideRight, backRight, true),
      edge(backRight, backLeft, true),
      edge(backLeft, sideLeft, true),
      edge(sideLeft, frontLeft),
    ];
  }
  return [
    edge(min, { x: max.x, z: min.z }, true),
    edge(min, { x: min.x, z: max.z }, true),
    edge({ x: max.x, z: min.z }, max),
    edge({ x: min.x, z: max.z }, { x: cx - 1.1, z: max.z }),
    edge({ x: cx + 1.1, z: max.z }, max),
  ];
}

export function visitAuditoriumObstacles(): Rect[] {
  const insideWalls = visitRoomWalls(visitAuditoriumArea, true).filter(
    ({ from, to }) => from.x === to.x || from.z === to.z,
  ).map(({ from, to }) => ({
    min: { x: Math.min(from.x, to.x) - rim, z: Math.min(from.z, to.z) - rim },
    max: { x: Math.max(from.x, to.x) + rim, z: Math.max(from.z, to.z) + rim },
  }));
  // Small rectangular steps cover the diagonal corners for the shared collision solver.
  const stairs = Array.from({ length: 12 }, (_, index) => {
    const z = visitAuditoriumArea.max.z - cut + index * cut / 12;
    const width = 10 - (index + 1) * cut / 12;
    return [
      { min: { x: -10 - rim, z }, max: { x: -width + rim, z: z + cut / 12 } },
      { min: { x: width - rim, z }, max: { x: 10 + rim, z: z + cut / 12 } },
    ];
  }).flat();
  return [...insideWalls, ...stairs];
}

import type { LayoutTemplate, Rect, Vec2 } from "@/domain/types";
import { visitAuditoriumArea, visitAuditoriumKey, visitAuditoriumObstacles } from "./imersao-visit-footprint";
import furnitureObstacles from "./imersao-visit-obstacles.json";
import { isBlocked } from "./navigation";
import publicHq from "./imersao-public-hq.json";

const names = [
  "Comercial", "Administrativo", "Financeiro", "Suporte técnico", "Projetos",
  "Jurídico e contábil", "Pesquisa e desenvolvimento", "Recepção", "Sala de diretoria A",
  "Sala de diretoria B", "Sala de reunião", "Espaço Maker", "Sala de reunião ampliada",
  "Cabines individuais", "Lounge", "Refeitório", "Sala de meditação", "Auditório",
  "Banheiros A", "Banheiros B",
];

const descriptions: Record<string, string> = {
  reception: "É por aqui que começa a visita à Sede Empresarial.",
  meeting: "Um espaço para apresentar projetos e conversar com parceiros.",
  lounge: "Um espaço para encontros e conversas informais.",
};

export type VisitRoom = LayoutTemplate["rooms"][number] & { description: string | undefined };

// Only public labels and geometry are included in this route.
const rooms: VisitRoom[] = publicHq.areas.map(({ key, area, spawn, kind }, index) => {
  const roomKey = key ?? `area-${index + 1}`;
  const auditorium = roomKey === visitAuditoriumKey;
  return {
    key: roomKey,
    name: names[index]!,
    kind: kind as VisitRoom["kind"],
    area: auditorium ? visitAuditoriumArea : area,
    spawn: auditorium ? { x: 0, z: 41.25 } : spawn ?? { x: (area.min.x + area.max.x) / 2, z: area.max.z - 1.5 },
    description: key ? descriptions[key] : undefined,
  };
});

const originalAuditorium = publicHq.areas[17]!.area;
const { min, max } = publicHq.bounds;
export const publicVisitBounds: Rect = { min, max: { ...max, z: visitAuditoriumArea.max.z + 0.65 } };
export const publicVisitExtension: Rect = {
  min: { x: visitAuditoriumArea.min.x - 0.35, z: max.z - 0.2 },
  max: { x: visitAuditoriumArea.max.x + 0.35, z: publicVisitBounds.max.z },
};

const baseLayout: LayoutTemplate = {
  schemaVersion: 1,
  templateKey: "public-visit",
  mode: "work",
  bounds: publicVisitBounds,
  entryPoints: [],
  rooms,
  obstacles: [
    ...publicHq.walls.filter((wall) => !(
      wall.min.x >= originalAuditorium.min.x && wall.max.x <= originalAuditorium.max.x &&
      wall.min.z >= originalAuditorium.min.z && wall.max.z <= originalAuditorium.max.z
    )),
    ...visitAuditoriumObstacles(),
    { min: { x: min.x, z: max.z }, max: { x: visitAuditoriumArea.min.x, z: publicVisitBounds.max.z } },
    { min: { x: visitAuditoriumArea.max.x, z: max.z }, max: publicVisitBounds.max },
    ...Object.values(furnitureObstacles).flat(),
  ],
  workstations: [],
};

function safeArrival({ spawn, area }: VisitRoom): Vec2 {
  if (!isBlocked(baseLayout, spawn)) return spawn;
  const offsets = [0, -0.6, 0.6, -1.2, 1.2];
  for (const z of offsets) {
    for (const x of offsets) {
      const point = { x: spawn.x + x, z: spawn.z + z };
      if (point.x > area.min.x && point.x < area.max.x && point.z > area.min.z && point.z < area.max.z &&
        !isBlocked(baseLayout, point)) return point;
    }
  }
  throw new Error("A área da visita precisa de uma chegada livre");
}

export const publicVisitRooms = rooms.map((room) => ({ ...room, spawn: safeArrival(room) }));

export const publicVisitHighlights = ["reception", "meeting", "lounge"].map(
  (key) => publicVisitRooms.find((room) => room.key === key)!,
);

export const visitReception = publicVisitHighlights[0]!;

export const publicVisitLayout: LayoutTemplate = {
  ...baseLayout,
  rooms: publicVisitRooms,
  entryPoints: [visitReception.spawn],
};

export type VisitDirection = "up" | "left" | "down" | "right";

export const visitKeys = new Map<string, VisitDirection>([
  ["KeyW", "up"], ["ArrowUp", "up"],
  ["KeyA", "left"], ["ArrowLeft", "left"],
  ["KeyS", "down"], ["ArrowDown", "down"],
  ["KeyD", "right"], ["ArrowRight", "right"],
]);

export type VisitWalk = {
  nudge?: VisitDirection;
  position: Vec2;
  direction: number;
  keyboard: Set<string>;
  touch: Map<number, VisitDirection>;
  requestFrame: () => void;
  onAreaChange: (key: string | null) => void;
};

export { publicHq };

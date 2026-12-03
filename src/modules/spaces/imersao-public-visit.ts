import type { LayoutTemplate, Rect, Vec2 } from "@/domain/types";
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
export const publicVisitRooms: VisitRoom[] = publicHq.areas.map(({ key, area, spawn, kind }, index) => ({
  key: key ?? `area-${index + 1}`,
  name: names[index]!,
  kind: kind as VisitRoom["kind"],
  area,
  spawn: spawn ?? { x: (area.min.x + area.max.x) / 2, z: area.max.z - 1.5 },
  description: key ? descriptions[key] : undefined,
}));

export const publicVisitHighlights = ["reception", "meeting", "lounge"].map(
  (key) => publicVisitRooms.find((room) => room.key === key)!,
);

export const visitReception = publicVisitHighlights[0]!;

const footprint = (x: number, z: number, halfWidth: number, halfDepth: number): Rect => ({
  min: { x: x - halfWidth, z: z - halfDepth },
  max: { x: x + halfWidth, z: z + halfDepth },
});

export const publicVisitLayout: LayoutTemplate = {
  schemaVersion: 1,
  templateKey: "public-visit",
  mode: "work",
  bounds: publicHq.bounds,
  entryPoints: [visitReception.spawn],
  rooms: publicVisitRooms,
  obstacles: [
    ...publicHq.walls,
    ...publicHq.furniture.map(({ rect }) => rect),
    ...publicHq.chairs.map(({ x, z }) => footprint(x, z, 0.325, 0.335)),
    ...publicHq.plants.map(([x, z]) => footprint(x!, z!, 0.32, 0.32)),
  ],
  workstations: [],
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

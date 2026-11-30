import { seatFootprint, type SceneSeat } from "./scene-layout";
import type { LayoutTemplate, Rect } from "@/domain/types";

const r = (x1: number, z1: number, x2: number, z2: number): Rect => ({
  min: { x: x1, z: z1 },
  max: { x: x2, z: z2 },
});

const T = 0.15; // half wall thickness

/** Low interior walls with door gaps. Kept separate so the scene can draw them as walls. */
export const officeWalls: readonly Rect[] = [
  // Horizontal wall z=2 between front rooms and back rooms; doors at x=-10, 0, 10
  r(-15, 2 - T, -11, 2 + T),
  r(-9, 2 - T, -1, 2 + T),
  r(1, 2 - T, 9, 2 + T),
  r(11, 2 - T, 15, 2 + T),
  // x=-5 reception | operations, door z 5..7
  r(-5 - T, 2 + T, -5 + T, 5),
  r(-5 - T, 7, -5 + T, 10),
  // x=5 operations | lounge, door z 5..7
  r(5 - T, 2 + T, 5 + T, 5),
  r(5 - T, 7, 5 + T, 10),
  // x=0 meeting | XR lab, door z -5..-3
  r(-T, -10, T, -5),
  r(-T, -3, T, 2 - T),
];

/** Furniture footprints (solid). */
export const officeFurniture: import("./scene-layout").SceneLayout["furniture"] = [
  { key: "reception-desk", kind: "desk", rect: r(-12, 7, -8, 8), height: 1 },
  { key: "ops-desk-1", kind: "desk", rect: r(-3, 4, -1, 5.5), height: 0.75 },
  { key: "ops-desk-2", kind: "desk", rect: r(1, 4, 3, 5.5), height: 0.75 },
  { key: "ops-desk-3", kind: "desk", rect: r(-3, 7, -1, 8.5), height: 0.75 },
  { key: "ops-desk-4", kind: "desk", rect: r(1, 7, 3, 8.5), height: 0.75 },
  { key: "lounge-sofa", kind: "sofa", rect: r(8, 8, 12, 9), height: 0.8 },
  { key: "lounge-table", kind: "table", rect: r(9, 5.5, 11, 6.5), height: 0.45 },
  { key: "meeting-table", kind: "table", rect: r(-11, -6, -4, -3), height: 0.75 },
  { key: "xr-platform", kind: "platform", rect: r(6, -7, 10, -3), height: 0.25 },
  { key: "xr-bench", kind: "bench", rect: r(2, -9, 4, -8), height: 0.45 },
];

export const officeSeats: readonly SceneSeat[] = [
  { x: -10, z: 8.8, furnitureKey: "reception-desk" },
  { x: -2, z: 3.2, furnitureKey: "ops-desk-1", facing: "south" },
  { x: 2, z: 3.2, furnitureKey: "ops-desk-2", facing: "south" },
  { x: -2, z: 9.25, furnitureKey: "ops-desk-3" },
  { x: 2, z: 9.25, furnitureKey: "ops-desk-4" },
  ...[-10, -7.5, -5].flatMap((x): SceneSeat[] => [
    { x, z: -6.8, furnitureKey: "meeting-table", facing: "south" },
    { x, z: -2.2, furnitureKey: "meeting-table" },
  ]),
  { x: 3, z: -7.2, furnitureKey: "xr-bench", kind: "stool" },
];

export const officeV1: LayoutTemplate = {
  schemaVersion: 1,
  templateKey: "office-v1",
  mode: "work",
  bounds: r(-15, -10, 15, 10),
  entryPoints: [{ x: -10, z: 4 }],
  rooms: [
    { key: "reception", name: "Recepção", kind: "reception", area: r(-15, 2, -5, 10), spawn: { x: -10, z: 4 } },
    { key: "operations", name: "Operação", kind: "operations", area: r(-5, 2, 5, 10), spawn: { x: 0, z: 6.2 } },
    { key: "lounge", name: "Lounge", kind: "lounge", area: r(5, 2, 15, 10), spawn: { x: 10, z: 4 } },
    { key: "meeting", name: "Reunião", kind: "meeting", area: r(-15, -10, 0, 2), spawn: { x: -7.5, z: -1 } },
    { key: "xr_lab", name: "Laboratório XR", kind: "xr_lab", area: r(0, -10, 15, 2), spawn: { x: 4, z: -1 } },
  ],
  obstacles: [...officeWalls, ...officeFurniture.map((f) => f.rect), ...officeSeats.map(seatFootprint)],
  workstations: [
    { key: "reception-info", label: "Balcão da recepção", kind: "info", position: { x: -10, z: 6.3 } },
    { key: "agent-projects", label: "Agente de Projetos", kind: "agent", position: { x: -4, z: 9.2 } },
    { key: "agent-sales", label: "Agente Comercial", kind: "agent", position: { x: 4, z: 9.2 } },
    { key: "meeting-board", label: "Quadro da reunião", kind: "content", position: { x: -7.5, z: -8.8 } },
    { key: "xr-station", label: "Estação XR", kind: "content", position: { x: 8, z: -1.6 } },
    { key: "lounge-board", label: "Mural do lounge", kind: "info", position: { x: 14, z: 4 } },
  ],
};

export const roomDescriptions: Record<string, string> = {
  reception: "Entrada do escritório e ponto de orientação.",
  operations: "Mesas de trabalho da equipe e estações dos agentes.",
  lounge: "Área de descanso e conversas informais.",
  meeting: "Sala com mesa para reuniões da equipe.",
  xr_lab: "Plataforma para testes de experiências imersivas.",
};

export const officeScene: import("./scene-layout").SceneLayout = {
  layout: officeV1,
  walls: officeWalls,
  furniture: officeFurniture,
  seats: officeSeats,
  plants: [[-14.3, 9.3], [14.3, 9.3], [-0.8, -9.3], [14.3, -9.3]],
};

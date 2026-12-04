import type { LayoutTemplate, Rect } from "@/domain/types";
import { seatFootprint, type SceneLayout, type SceneSeat } from "./scene-layout";

const r = (x1: number, z1: number, x2: number, z2: number): Rect => ({ min: { x: x1, z: z1 }, max: { x: x2, z: z2 } });
const T = 0.15;

export const teachingWalls: readonly Rect[] = [
  // x=3 main hall | group tables & lab; doors z 4..6 and z -6..-4
  r(3 - T, -10, 3 + T, -6),
  r(3 - T, -4, 3 + T, 4),
  r(3 - T, 6, 3 + T, 10),
  // z=0 group tables | lab; door x 8..10
  r(3 + T, -T, 8, T),
  r(10, -T, 15, T),
];

const desks = [-8, -4, -0.5].flatMap((x) =>
  [-6, -2, 2, 6].map((z, i) => ({ key: `desk-${x}-${i}`, kind: "desk" as const, rect: r(x, z, x + 1.5, z + 0.8), height: 0.75 })),
);

export const teachingFurniture: SceneLayout["furniture"] = [
  { key: "stage", kind: "platform", rect: r(-14.5, -3, -12.5, 3), height: 0.25 },
  { key: "teacher-desk", kind: "desk", rect: r(-11.5, -1, -10.5, 1), height: 0.9 },
  ...desks,
  { key: "group-a-table", kind: "table", rect: r(6, 2.5, 8, 4.5), height: 0.75 },
  { key: "group-b-table", kind: "table", rect: r(11, 6, 13, 8), height: 0.75 },
  { key: "lab-bench-1", kind: "bench", rect: r(5, -9, 9, -8), height: 0.9 },
  { key: "lab-bench-2", kind: "bench", rect: r(11, -9, 14, -8), height: 0.9 },
  { key: "lab-platform", kind: "platform", rect: r(10.5, -5, 13.5, -2), height: 0.25 },
];

const teachingSeats: readonly SceneSeat[] = [
  ...desks.map(({ key, rect }): SceneSeat => ({
    x: rect.max.x + 0.53,
    z: (rect.min.z + rect.max.z) / 2,
    furnitureKey: key,
    facing: "west",
  })),
  { x: 5.35, z: 3.5, furnitureKey: "group-a-table", facing: "east" },
  { x: 8.65, z: 3.5, furnitureKey: "group-a-table", facing: "west" },
  { x: 10.35, z: 7, furnitureKey: "group-b-table", facing: "east" },
  { x: 13.65, z: 7, furnitureKey: "group-b-table", facing: "west" },
];

export const teachingV1: LayoutTemplate = {
  schemaVersion: 1,
  templateKey: "teaching-v1",
  mode: "teaching",
  bounds: r(-15, -10, 15, 10),
  entryPoints: [{ x: -6, z: 8.6 }],
  rooms: [
    { key: "main_hall", name: "Sala principal", kind: "classroom", area: r(-15, -10, 3, 10), spawn: { x: -6, z: 8.6 } },
    { key: "group_tables", name: "Mesas de grupo", kind: "group_tables", area: r(3, 0, 15, 10), spawn: { x: 4.5, z: 2 } },
    { key: "lab", name: "Laboratório", kind: "lab", area: r(3, -10, 15, 0), spawn: { x: 4.5, z: -2 } },
  ],
  obstacles: [...teachingWalls, ...teachingFurniture.map((f) => f.rect), ...teachingSeats.map(seatFootprint)],
  workstations: [
    { key: "lesson-board", label: "Quadro da aula", kind: "content", position: { x: -11, z: 2.2 } },
    { key: "group-a", label: "Mesa do grupo A", kind: "info", position: { x: 7, z: 5.6 } },
    { key: "group-b", label: "Mesa do grupo B", kind: "info", position: { x: 12, z: 5.2 } },
    { key: "lab-bench", label: "Bancada do laboratório", kind: "content", position: { x: 7, z: -7.2 } },
  ],
};

export const teachingRoomDescriptions: Record<string, string> = {
  main_hall: "Palco do professor, quadro da aula e carteiras dos alunos.",
  group_tables: "Mesas para atividades em grupo (grupos ao vivo chegam na etapa 5B).",
  lab: "Bancadas e plataforma para práticas.",
};

export const teachingScene: SceneLayout = {
  layout: teachingV1,
  walls: teachingWalls,
  furniture: teachingFurniture,
  seats: teachingSeats,
  plants: [[-14.3, 9.3], [14.3, 9.3], [14.3, -9.3], [-14.3, -9.3]],
};

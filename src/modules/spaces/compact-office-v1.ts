import type { Rect } from "@/domain/types";
import { seatFootprint, type SceneLayout } from "./scene-layout";

const rect = (x1: number, z1: number, x2: number, z2: number): Rect => ({
  min: { x: x1, z: z1 },
  max: { x: x2, z: z2 },
});

const compactRooms = [
  {
    key: "reception",
    name: "Recepção",
    kind: "reception",
    area: rect(-10.5, -6.5, -3, 6.5),
    spawn: { x: -7.25, z: 3.5 },
    description: "Entrada do escritório e ponto de orientação.",
  },
  {
    key: "meeting",
    name: "Sala de reunião",
    kind: "meeting",
    area: rect(-2.5, -6.5, 10.5, -0.5),
    spawn: { x: 7.9, z: -2.5 },
    description: "Mesa para reuniões e apresentações.",
  },
  {
    key: "lounge",
    name: "Lounge",
    kind: "lounge",
    area: rect(-2.5, 0, 10.5, 6.5),
    spawn: { x: 1, z: 3.6 },
    description: "Espaço para conversas informais.",
  },
] as const;

const geometry = {
  walls: [
    rect(-10.7, -6.7, 10.7, -6.5),
    rect(-10.7, -6.7, -10.5, 6.7),
    rect(10.5, -6.7, 10.7, 6.7),
    rect(-10.7, 6.5, -8.6, 6.7),
    rect(-6.6, 6.5, 10.7, 6.7),
    rect(-2.85, -6.5, -2.65, -4.4),
    rect(-2.85, -2.55, -2.65, 2.2),
    rect(-2.85, 4, -2.65, 6.5),
    rect(-2.5, -0.35, 4.5, -0.15),
    rect(6.4, -0.35, 10.5, -0.15),
  ],
  furniture: [
    { key: "balcao", kind: "desk", rect: rect(-9.3, -2.3, -4.5, -1), height: 1.05 },
    { key: "mesa-reuniao", kind: "table", rect: rect(0.5, -4.6, 6.6, -2.85), height: 0.85 },
    { key: "sofa-costas", kind: "sofa", rect: rect(3, 5.55, 8.8, 6.05), height: 0.95 },
    { key: "sofa-assento", kind: "sofa", rect: rect(3, 4.7, 8.8, 5.55), height: 0.54 },
    { key: "mesa-lounge", kind: "table", rect: rect(4.1, 2.65, 7.7, 3.75), height: 0.52 },
    { key: "lounge-banco", kind: "bench", rect: rect(9, 2.6, 9.95, 4.1), height: 0.53 },
  ],
  plants: [[-9.3, -5.4], [-9.5, 5.35], [9.5, -5.55], [-1.6, 5.1], [9.45, 5.55]],
  seats: [1.5, 3.5, 5.5].flatMap((x) => [
    { x, z: -5.35, furnitureKey: "mesa-reuniao", facing: "south" },
    { x, z: -2.1, furnitureKey: "mesa-reuniao", facing: "north" },
  ]),
} satisfies Omit<SceneLayout, "layout">;

export const compactOfficeScene: SceneLayout = {
  ...geometry,
  layout: {
    schemaVersion: 1,
    templateKey: "compact-office-v1",
    mode: "work",
    bounds: rect(-11, -7, 11, 7),
    entryPoints: [compactRooms[0].spawn],
    rooms: compactRooms,
    obstacles: [...geometry.walls, ...geometry.furniture.map((item) => item.rect), ...geometry.seats.map(seatFootprint)],
    workstations: [],
  },
};

export const compactRoomDescriptions = Object.fromEntries(
  compactRooms.map((room) => [room.key, room.description]),
);

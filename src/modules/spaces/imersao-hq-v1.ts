import type { LayoutTemplate, Rect, Vec2 } from "@/domain/types";
import { sceneSeats, seatFootprint, type SceneLayout, type SceneSeat } from "./scene-layout";

const rect = (x: number, z: number, w: number, d: number): Rect => ({ min: { x, z }, max: { x: x + w, z: z + d } });
type HqRoom = LayoutTemplate["rooms"][number] & { description: string; expansion?: boolean };
const room = (key: string, name: string, kind: HqRoom["kind"], x: number, z: number, w: number, d: number, description: string, expansion = false): HqRoom => ({
  key, name, kind, area: rect(x, z, w, d), spawn: { x: x + w / 2, z: z + d - 1.5 }, description, expansion,
});

export const hqRooms: readonly HqRoom[] = [
  room("sales", "Comercial", "operations", -32, -24, 14, 12, "6 postos visuais."),
  room("administrative", "Administrativo", "operations", -16, -24, 14, 12, "4 postos visuais."),
  room("finance", "Financeiro", "operations", 0, -24, 14, 12, "4 postos visuais."),
  room("support", "Suporte técnico", "operations", 16, -24, 16, 12, "4 postos visuais."),
  room("projects", "Projetos", "operations", -32, -8, 22, 14, "16 postos visuais · 4 grupos de 4."),
  room("legal", "Jurídico/Contábil", "operations", -8, -8, 16, 14, "4 postos visuais."),
  room("research", "P&D", "xr_lab", 10, -8, 22, 14, "10 postos visuais · junto ao maker."),
  room("reception", "Recepção", "reception", -32, 10, 10, 14, "Entrada e orientação da Sede Empresarial."),
  room("samuel", "Sala de Samuel", "meeting", -20, 10, 10, 14, "Diretoria · chamada por entrada explícita."),
  room("gabriel", "Sala de Gabriel", "meeting", -8, 10, 10, 14, "Diretoria · chamada por entrada explícita."),
  room("meeting", "Reunião · 6 lugares", "meeting", 4, 10, 14, 14, "6 lugares visuais · chamada existente, por entrada explícita."),
  room("xr_lab", "Maker · hardware e satélites", "xr_lab", 20, 10, 12, 14, "Acabamento básico · ao lado de P&D.", true),
  room("meeting-12", "Reunião · 12 (expansão)", "meeting", -32, 28, 14, 8, "Expansão · capacidade não homologada.", true),
  room("booths", "Cabines individuais · 6", "lounge", -16, 28, 16, 8, "Cabine 1 no piloto: um ocupante do escritório e convidados autorizados. Outras cinco cenográficas.", true),
  room("lounge", "Lounge", "lounge", 2, 28, 14, 8, "Acabamento básico · mural e chamada existentes.", true),
  room("cafeteria", "Refeitório", "lounge", 18, 28, 14, 8, "Acabamento básico · sem novas funções.", true),
  room("meditation", "Meditação · 10 (expansão)", "lounge", -32, 40, 14, 5, "Expansão · meta visual de 10, sem novas funções.", true),
  room("auditorium", "Auditório (expansão)", "meeting", -16, 40, 32, 5, "Expansão · meta futura de 60, não homologada.", true),
  room("restrooms-a", "Banheiros · conjunto A", "lounge", 18, 40, 6, 5, "Cenográfico · sem chamada.", true),
  room("restrooms-b", "Banheiros · conjunto B", "lounge", 26, 40, 6, 5, "Cenográfico · sem chamada.", true),
];

export const hqSectors = [
  { key: "sales", count: 6, columns: 3 },
  { key: "administrative", count: 4, columns: 2 },
  { key: "projects", count: 16, columns: 8 },
  { key: "finance", count: 4, columns: 2 },
  { key: "support", count: 4, columns: 2 },
  { key: "research", count: 10, columns: 5 },
  { key: "legal", count: 4, columns: 2 },
] as const;

export interface VisualDesk { key: string; sectorKey: string; number: number; group: number; position: Vec2; arrival: Vec2 }
export const hqDesks: readonly VisualDesk[] = hqSectors.flatMap((sector) => {
  const area = hqRooms.find((r) => r.key === sector.key)?.area;
  if (!area) return [];
  const width = area.max.x - area.min.x;
  return Array.from({ length: sector.count }, (_, i) => {
    const column = i % sector.columns;
    const row = Math.floor(i / sector.columns);
    // Projects has four 2×2 groups, with a wider aisle between each group.
    const x = sector.key === "projects" ? area.min.x + 2 + column * 2.35 + Math.floor(column / 2) * 0.4 : area.min.x + (column + 0.5) * width / sector.columns;
    const z = area.min.z + 3 + row * 3.5;
    return { key: `${sector.key}-${String(i + 1).padStart(2, "0")}`, sectorKey: sector.key, number: i + 1, group: sector.key === "projects" ? Math.floor(column / 2) + 1 : 1, position: { x, z }, arrival: { x, z: z + 1.55 } };
  });
});

const furniture: SceneLayout["furniture"][number][] = hqDesks.map((d) => ({ key: d.key, kind: "desk", rect: rect(d.position.x - 0.8, d.position.z - 0.5, 1.6, 1), height: 0.75 }));
furniture.push(
  { key: "reception-desk", kind: "desk", rect: rect(-30, 14, 6, 1.4), height: 1 },
  { key: "samuel-desk", kind: "desk", rect: rect(-18, 14, 4, 1.5), height: 0.75 },
  { key: "gabriel-desk", kind: "desk", rect: rect(-6, 14, 4, 1.5), height: 0.75 },
  { key: "meeting-table", kind: "table", rect: rect(8, 15, 6, 2.2), height: 0.75 },
  { key: "maker-bench", kind: "bench", rect: rect(22, 13, 8, 1.2), height: 0.75 },
  { key: "lounge-sofa", kind: "sofa", rect: rect(4, 29.5, 8, 1.1), height: 0.65 },
  { key: "cafeteria-table", kind: "table", rect: rect(21, 30, 6, 1.5), height: 0.7 },
);
for (let i = 0; i < 6; i++) furniture.push({ key: `booth-${i + 1}`, kind: "bench", rect: rect(-15 + i * 2.5, 29, 1.5, 2), height: 1.1 });

export const hqMeetingSeats: readonly SceneSeat[] = Array.from({ length: 6 }, (_, i) => ({ x: 8.8 + (i % 3) * 2.1, z: i < 3 ? 14.1 : 18.1, furnitureKey: "meeting-table", facing: i < 3 ? "south" : "north" }));
export const hqSeats: readonly SceneSeat[] = [
  ...hqMeetingSeats,
  { x: -27, z: 13.2, furnitureKey: "reception-desk", facing: "south" },
  ...[{ key: "samuel-desk", x: -16 }, { key: "gabriel-desk", x: -4 }].flatMap(({key, x}): SceneSeat[] => [
    { x, z: 13.2, furnitureKey: key, facing: "south" },
    { x: x - 1, z: 16.3, furnitureKey: key },
    { x: x + 1, z: 16.3, furnitureKey: key },
  ]),
  ...[23, 26, 29].map((x): SceneSeat => ({ x, z: 15.05, furnitureKey: "maker-bench", kind: "stool" })),
  ...[22, 24, 26].flatMap((x): SceneSeat[] => [
    { x, z: 29.2, furnitureKey: "cafeteria-table", facing: "south" },
    { x, z: 32.3, furnitureKey: "cafeteria-table" },
  ]),
  ...Array.from({length: 6}, (_, i): SceneSeat => ({ x: -14.25 + i * 2.5, z: 31.8, furnitureKey: `booth-${i+1}` })),
];
const walls: Rect[] = hqRooms.flatMap((r) => {
  const { min, max } = r.area;
  const door = r.spawn.x;
  return [rect(min.x, min.z, max.x - min.x, 0.15), rect(min.x, min.z, 0.15, max.z - min.z), rect(max.x - 0.15, min.z, 0.15, max.z - min.z), rect(min.x, max.z - 0.15, door - min.x - 1.1, 0.15), rect(door + 1.1, max.z - 0.15, max.x - door - 1.1, 0.15)];
});

export const imersaoHqV1: LayoutTemplate = {
  schemaVersion: 1, templateKey: "imersao-hq-v1", mode: "work", bounds: rect(-34, -26, 68, 74),
  entryPoints: [{ x: -27, z: 22.5 }], rooms: hqRooms,
  obstacles: [...walls, ...furniture.map((f) => f.rect), ...sceneSeats({ desks: hqDesks, seats: hqSeats }).map(seatFootprint)],
  workstations: [
    { key: "reception-info", label: "Balcão da recepção", kind: "info", position: { x: -27, z: 17 } },
    { key: "agent-projects", label: "Agente de Projetos", kind: "agent", position: { x: -30, z: 3.5 } },
    { key: "agent-sales", label: "Agente Comercial", kind: "agent", position: { x: -30, z: -14 } },
    { key: "meeting-board", label: "Quadro da reunião", kind: "content", position: { x: 16, z: 20 } },
    { key: "xr-station", label: "Estação XR", kind: "content", position: { x: 30, z: 20 } },
    { key: "lounge-board", label: "Mural do lounge", kind: "info", position: { x: 14, z: 33 } },
  ],
};

export const imersaoHqScene: SceneLayout = { layout: imersaoHqV1, walls, furniture, plants: [[-33, 26], [33, 26]], desks: hqDesks, seats: hqSeats, label: "Sede Empresarial" };
export const hqRoomDescriptions = Object.fromEntries(hqRooms.map((r) => [r.key, r.description]));
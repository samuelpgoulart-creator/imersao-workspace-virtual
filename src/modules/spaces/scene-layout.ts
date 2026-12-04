import type { LayoutTemplate, Rect } from "@/domain/types";

export type FurnitureKind = "desk" | "sofa" | "table" | "platform" | "bench";

export interface SceneSeat {
  x: number;
  z: number;
  furnitureKey: string;
  facing?: "north" | "south" | "east" | "west";
  kind?: "chair" | "stool";
}

export const seatFootprint = (p: SceneSeat): Rect => ({ min: { x: p.x - 0.3, z: p.z - 0.3 }, max: { x: p.x + 0.3, z: p.z + 0.3 } });

/** What the 3D engine draws; rules (collision, rooms) come from `layout`. */
export interface SceneLayout {
  layout: LayoutTemplate;
  appearance?: "imersao-renovated";
  walls: readonly Rect[];
  furniture: readonly { key: string; kind: FurnitureKind; rect: Rect; height: number }[];
  plants: readonly (readonly [number, number])[];
  /** Visual only: desks/seats never grant membership or media capacity. */
  desks?: readonly { key: string; sectorKey: string; number: number; group: number; position: { x: number; z: number }; arrival: { x: number; z: number } }[];
  seats?: readonly SceneSeat[];
  label?: string;
}

/** Shared list for rendering AND collisions, without duplicate desk chairs. */
export function sceneSeats(scene: { desks?: SceneLayout["desks"]; seats?: SceneLayout["seats"] }): readonly SceneSeat[] {
  return [
    ...(scene.desks?.map((d) => ({ x: d.position.x, z: d.position.z + 0.8, furnitureKey: d.key, facing: "north" as const })) ?? []),
    ...(scene.seats ?? []),
  ];
}

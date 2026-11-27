import type { LayoutTemplate, Rect } from "@/domain/types";

export type FurnitureKind = "desk" | "sofa" | "table" | "platform" | "bench";

/** What the 3D engine draws; rules (collision, rooms) come from `layout`. */
export interface SceneLayout {
  layout: LayoutTemplate;
  walls: readonly Rect[];
  furniture: readonly { key: string; kind: FurnitureKind; rect: Rect; height: number }[];
  plants: readonly (readonly [number, number])[];
}

import type { Vec2 } from "@/domain/types";
import { compactOfficeScene, compactRoomDescriptions } from "@/modules/spaces/compact-office-v1";
import { imersaoHqRenovatedScene } from "@/modules/spaces/imersao-hq-renovated";
import { imersaoHqScene, hqRoomDescriptions } from "@/modules/spaces/imersao-hq-v1";
import { isBlocked, nearestStation, roomAt } from "@/modules/spaces/navigation";
import { HQ_WORKSPACE_ID, type OfficeLayoutKey } from "@/modules/spaces/office-configuration";
import { officeScene, roomDescriptions } from "@/modules/spaces/office-v1";
import { avatarState } from "./avatar-state";
import { getOfficeState, setOfficeState } from "./store";

export const officeLayouts = {
  "office-v1": { scene: officeScene, descriptions: roomDescriptions, name: "Essencial" },
  "imersao-hq-v1": { scene: imersaoHqScene, descriptions: hqRoomDescriptions, name: "Sede Empresarial" },
  "compact-office-v1": { scene: compactOfficeScene, descriptions: compactRoomDescriptions, name: "Compacta" },
} satisfies Record<OfficeLayoutKey, { scene: typeof compactOfficeScene; descriptions: Record<string, string>; name: string }>;
export type { OfficeLayoutKey } from "@/modules/spaces/office-configuration";
const renovatedHq = { ...officeLayouts["imersao-hq-v1"], scene: imersaoHqRenovatedScene };

export function officeLayoutFor(key: OfficeLayoutKey, workspaceId: string | null) {
  return key === "imersao-hq-v1" && workspaceId === HQ_WORKSPACE_ID ? renovatedHq : officeLayouts[key];
}

export function activeOfficeLayout() {
  const { layoutKey, layoutWorkspaceId } = getOfficeState();
  return officeLayoutFor(layoutKey, layoutWorkspaceId);
}

/** Arrival derives DOM state immediately, including when no Canvas/Stepper exists. */
export function arriveAt(position: Vec2): boolean {
  const layout = activeOfficeLayout().scene.layout;
  if (isBlocked(layout, position)) return false;
  avatarState.keys.clear();
  avatarState.position = { ...position };
  setOfficeState({ currentRoom: roomAt(layout, position), nearbyStation: nearestStation(layout, position), recenterTick: getOfficeState().recenterTick + 1, overview: false });
  return true;
}

/** Explicit per-browser selection; no name matching, permissions or shared backend changes. */
export function selectOfficeLayout(key: OfficeLayoutKey, workspaceId: string | null = null) {
  setOfficeState({ layoutKey: key, layoutWorkspaceId: workspaceId, openStation: null, sceneReady: false, overview: true });
  const entry = officeLayoutFor(key, workspaceId).scene.layout.entryPoints[0];
  if (entry) arriveAt(entry);
  setOfficeState({ overview: true });
}

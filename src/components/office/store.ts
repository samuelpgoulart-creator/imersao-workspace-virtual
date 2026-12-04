import { useSyncExternalStore } from "react";

import type { AvatarAppearance, PresenceStatus } from "@/domain/types";
import type { OfficeLayoutKey } from "@/modules/spaces/office-configuration";

export type Quality = "high" | "low";
export const ZOOM_MIN = 4;
export const ZOOM_MAX = 90;
export const ZOOM_DEFAULT = 42;

export interface LocalProfile {
  displayName: string;
  appearanceKey: string;
  appearance: AvatarAppearance;
  revision?: string;
}

export type ConnectionState = "connecting" | "online" | "reconnecting" | "offline";

export interface OnlinePerson {
  userId: string;
  displayName: string;
  appearanceKey: string;
  status: PresenceStatus;
  appearance?: AvatarAppearance;
  tabs: number;
  isSelf: boolean;
}

export interface OfficeState {
  layoutKey: OfficeLayoutKey;
  layoutWorkspaceId: string | null;
  overview: boolean;
  connection: ConnectionState;
  online: OnlinePerson[];
  profile: LocalProfile | null;
  status: PresenceStatus;
  reducedMotion: boolean;
  quality: Quality;
  showPerf: boolean;
  zoom: number;
  recenterTick: number;
  currentRoom: string | null;
  nearbyStation: string | null;
  openStation: string | null;
  sceneReady: boolean;
  fps: number | null;
  hydrated: boolean;
}

/** Only non-sensitive local preferences are persisted (the profile now lives in the backend). */
const STORAGE_KEY = "imersao-workspace:office-prefs:v2";
type Persisted = Pick<OfficeState, "status" | "reducedMotion" | "quality" | "showPerf">;

let state: OfficeState = {
  layoutKey: "office-v1",
  layoutWorkspaceId: null,
  overview: false,
  connection: "connecting",
  online: [],
  profile: null,
  status: "available",
  reducedMotion: false,
  quality: "high",
  showPerf: false,
  zoom: ZOOM_DEFAULT,
  recenterTick: 0,
  currentRoom: null,
  nearbyStation: null,
  openStation: null,
  sceneReady: false,
  fps: null,
  hydrated: false,
};

const listeners = new Set<() => void>();

export function getOfficeState(): OfficeState {
  return state;
}

export function setOfficeState(patch: Partial<OfficeState>) {
  state = { ...state, ...patch };
  if ("status" in patch || "reducedMotion" in patch || "quality" in patch || "showPerf" in patch) {
    persist();
  }
  listeners.forEach((l) => l());
}

function persist() {
  if (typeof window === "undefined" || !state.hydrated) return;
  const data: Persisted = {
    status: state.status,
    reducedMotion: state.reducedMotion,
    quality: state.quality,
    showPerf: state.showPerf,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage unavailable (private mode): preferences stay in memory only.
  }
}

/** Call once on the client (in an effect). */
export function hydrateOfficeState() {
  if (state.hydrated) return;
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let saved: Partial<Persisted> = {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) saved = JSON.parse(raw) as Partial<Persisted>;
  } catch {
    saved = {};
  }
  state = {
    ...state,
    status: saved.status ?? "available",
    reducedMotion: saved.reducedMotion ?? prefersReduced,
    quality: saved.quality ?? "high",
    showPerf: saved.showPerf ?? false,
    hydrated: true,
  };
  listeners.forEach((l) => l());
}

export function useOffice<T>(select: (s: OfficeState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
    () => select(state),
  );
}

export function clampZoom(z: number) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}

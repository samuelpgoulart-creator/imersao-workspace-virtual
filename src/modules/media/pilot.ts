/** Pilot call destinations; no visual room or seat count grants provider access. */
export const pilotCallRooms = [
  { key: "meeting", name: "Reunião · 6 lugares" },
  { key: "samuel", name: "Sala de Samuel" },
  { key: "gabriel", name: "Sala de Gabriel" },
  { key: "booth-1", name: "Cabine 1 · um ocupante do escritório" },
] as const;
export const CALL_HEARTBEAT_MS = 15_000;
export const CALL_ACCESS_MAX_AGE_MS = 45_000;
export const initialCallDevices = () => ({ microphone: false, camera: false });
export const accessIsFresh = (lastVerifiedAt: number, now: number) => now - lastVerifiedAt < CALL_ACCESS_MAX_AGE_MS;
import { nearestStation, roomAt, step } from "@/modules/spaces/navigation";
import { avatarState, readMoveInput } from "./avatar-state";
import { activeOfficeLayout, arriveAt } from "./layout-state";
import { getOfficeState, setOfficeState } from "./store";

/** Development-only observation, never auth, resource access or media actions. */
export const officeDebug = {
  render: { calls: 0, triangles: 0 },
  get state() {
    const s = getOfficeState();
    return { position: { ...avatarState.position }, keys: [...avatarState.keys], currentRoom: s.currentRoom, nearbyStation: s.nearbyStation, openStation: s.openStation, layoutKey: s.layoutKey, overview: s.overview, status: s.status, sceneReady: s.sceneReady, render: this.render };
  },
  goToRoom(key: string) {
    const r = activeOfficeLayout().scene.layout.rooms.find((r) => r.key === key);
    return r ? arriveAt(r.spawn) : false;
  },
};

export function installOfficeDebug(canMove: () => boolean) {
  if (!import.meta.env.DEV) return () => {};
  const debug = {
    get state() { return officeDebug.state; },
    goToRoom: officeDebug.goToRoom,
    sim(seconds: number) {
      const el = document.activeElement;
      const typing = el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
      if (!canMove() || typing || getOfficeState().openStation) return;
      const layout = activeOfficeLayout().scene.layout;
      for (let t = 0; t < Math.min(30, Math.max(0, seconds)); t += 1 / 60) avatarState.position = step(layout, avatarState.position, readMoveInput(), Math.min(1 / 60, seconds - t));
      setOfficeState({ currentRoom: roomAt(layout, avatarState.position), nearbyStation: nearestStation(layout, avatarState.position) });
    },
  };
  const target = window as Window & { __game?: typeof debug };
  target.__game = debug;
  const room = new URLSearchParams(window.location.search).get("room");
  if (room) debug.goToRoom(room);
  return () => { delete target.__game; };
}
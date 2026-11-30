import { MOVE_KEYS, avatarState } from "./avatar-state";
import { clampZoom, getOfficeState, setOfficeState } from "./store";

export function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** Dialogs own their keyboard; key release/blur always clear movement. */
export function installOfficeKeyboard(options: { canMove: () => boolean; isBusy: () => boolean; onInteract: (key: string) => void; onRecenter: () => void }) {
  const clear = () => avatarState.keys.clear();
  const down = (e: KeyboardEvent) => {
    if (e.defaultPrevented || options.isBusy() || isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest("[role='dialog'], button, summary, a, [role='button']")) return;
    const s = getOfficeState();
    if (s.openStation) return;
    if (MOVE_KEYS[e.code]) {
      if (!options.canMove()) return;
      avatarState.keys.add(e.code);
      if (e.code.startsWith("Arrow")) e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if ((e.code === "KeyE" || e.code === "Space") && s.nearbyStation) {
      e.preventDefault();
      clear();
      options.onInteract(s.nearbyStation);
    } else if (e.key === "+" || e.key === "=") setOfficeState({ overview: false, zoom: clampZoom(s.zoom * 1.15) });
    else if (e.key === "-") setOfficeState({ overview: false, zoom: clampZoom(s.zoom / 1.15) });
    else if (e.code === "KeyC") options.onRecenter();
    else if (e.code === "KeyM") setOfficeState({ overview: true, recenterTick: s.recenterTick + 1 });
  };
  const up = (e: KeyboardEvent) => avatarState.keys.delete(e.code);
  const focus = (e: FocusEvent) => { if (isTypingTarget(e.target)) clear(); };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", clear);
  document.addEventListener("focusin", focus);
  return () => {
    clear();
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", clear);
    document.removeEventListener("focusin", focus);
  };
}

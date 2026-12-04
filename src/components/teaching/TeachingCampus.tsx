import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Focus, Minus, Plus } from "lucide-react";
import { Component, Suspense, lazy, useEffect, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { officeV1 } from "@/modules/spaces/office-v1";
import { teachingRoomDescriptions, teachingScene, teachingV1 } from "@/modules/spaces/teaching-v1";

import { resolveAppearance } from "../office/appearances";
import { MOVE_KEYS, avatarState } from "../office/avatar-state";
import { clampZoom, getOfficeState, hydrateOfficeState, setOfficeState, useOffice, ZOOM_DEFAULT } from "../office/store";

const OfficeScene = lazy(() => import("../office/OfficeScene"));

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

const stationHint: Record<string, string> = {
  "lesson-board": "Abra Turmas para encontrar suas aulas.",
  "group-a": "Quando o professor ativar os grupos, acesse o seu pelo painel da aula ao vivo.",
  "group-b": "Quando o professor ativar os grupos, acesse o seu pelo painel da aula ao vivo.",
  "lab-bench": "Nenhum conteúdo de laboratório vinculado.",
};

const directions = [
  { code: "ArrowUp", label: "Andar para cima", icon: ArrowUp, position: "col-start-2" },
  { code: "ArrowLeft", label: "Andar para a esquerda", icon: ArrowLeft, position: "row-start-2" },
  { code: "ArrowDown", label: "Andar para baixo", icon: ArrowDown, position: "row-start-2" },
  { code: "ArrowRight", label: "Andar para a direita", icon: ArrowRight, position: "row-start-2" },
] as const;

interface CampusProps {
  displayName: string;
  appearanceKey: string;
  avatarConfig: unknown;
  visible: boolean;
  onWebGL: (available: boolean) => void;
  onFailure: (failed: boolean) => void;
}

export function TeachingCampus({ displayName, appearanceKey, avatarConfig, visible, onWebGL, onFailure }: CampusProps) {
  const room = useOffice((state) => state.currentRoom);
  const open = useOffice((state) => state.openStation);
  const ready = useOffice((state) => state.sceneReady);
  const zoom = useOffice((state) => state.zoom);

  useEffect(() => {
    hydrateOfficeState();
    avatarState.position = { ...teachingV1.entryPoints[0]! };
    setOfficeState({
      profile: { displayName, appearanceKey, appearance: resolveAppearance(appearanceKey, avatarConfig) },
      openStation: null,
      nearbyStation: null,
      currentRoom: null,
      sceneReady: false,
      online: [],
      zoom: ZOOM_DEFAULT,
    });
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      onWebGL(Boolean(gl));
    } catch {
      onWebGL(false);
    }
    return () => {
      avatarState.position = { ...officeV1.entryPoints[0]! };
      setOfficeState({ openStation: null, currentRoom: null, nearbyStation: null, sceneReady: false });
    };
  }, [displayName, appearanceKey, avatarConfig, onWebGL]);

  useEffect(() => {
    if (!visible) return;
    const down = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") setOfficeState({ openStation: null });
      if (MOVE_KEYS[event.code]) {
        avatarState.keys.add(event.code);
        if (event.code.startsWith("Arrow")) event.preventDefault();
      }
    };
    const up = (event: KeyboardEvent) => avatarState.keys.delete(event.code);
    const clear = () => avatarState.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      clear();
      setOfficeState({ openStation: null, sceneReady: false });
    };
  }, [visible]);

  const roomName = teachingV1.rooms.find((item) => item.key === room)?.name ?? "Corredor";
  const station = teachingV1.workstations.find((item) => item.key === open);

  if (!visible) return null;

  return (
    <div className="absolute inset-0 bg-[#15171b]" data-scene-ready={ready ? "true" : undefined}>
      <Boundary onError={() => onFailure(true)}>
        <Suspense fallback={<p role="status" className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Carregando campus…</p>}>
          <OfficeScene scene={teachingScene} onContextLost={() => onFailure(true)} />
        </Suspense>
      </Boundary>
      {ready && (
        <>
          <div className="office-surface absolute right-2 top-2 flex rounded-2xl p-1 sm:right-4 sm:top-3" role="group" aria-label="Câmera">
            <Button variant="ghost" size="icon" className="size-9 rounded-full" aria-label="Aproximar" onClick={() => setOfficeState({ zoom: clampZoom(zoom * 1.15) })}><Plus /></Button>
            <Button variant="ghost" size="icon" className="size-9 rounded-full" aria-label="Afastar" onClick={() => setOfficeState({ zoom: clampZoom(zoom / 1.15) })}><Minus /></Button>
            <Button variant="ghost" size="icon" className="size-9 rounded-full" aria-label="Recentralizar" onClick={() => setOfficeState({ zoom: ZOOM_DEFAULT, recenterTick: getOfficeState().recenterTick + 1 })}><Focus /></Button>
          </div>
          <div className="office-surface pointer-events-none absolute bottom-3 left-2 max-w-[calc(100%-10rem)] rounded-2xl px-3 py-2 sm:left-4 sm:max-w-72 sm:px-4">
            <p className="text-xs text-muted-foreground">Área atual</p>
            <p className="font-heading text-base font-semibold sm:text-lg">{roomName}</p>
            <p className="hidden text-xs text-muted-foreground [@media(pointer:fine)]:block">WASD ou setas para andar</p>
          </div>
          <div role="group" aria-label="Controles de movimento" className="office-surface absolute bottom-3 right-2 grid grid-cols-3 gap-0.5 rounded-2xl p-1 sm:right-4 [@media(pointer:fine)]:hidden">
            {directions.map(({ code, label, icon: Icon, position }) => (
              <button
                key={code}
                type="button"
                aria-label={label}
                className={"grid size-11 touch-none select-none place-items-center rounded-xl bg-secondary active:bg-primary/30 " + position}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  avatarState.keys.add(code);
                }}
                onLostPointerCapture={() => avatarState.keys.delete(code)}
                onContextMenu={(event) => event.preventDefault()}
              ><Icon aria-hidden="true" className="size-4" /></button>
            ))}
          </div>
        </>
      )}
      {station && (
        <div role="dialog" aria-label={station.label} className="office-surface absolute right-3 top-16 max-w-[calc(100%-1.5rem)] rounded-2xl p-3 text-sm sm:max-w-xs">
          <p className="font-semibold">{station.label}</p>
          <p className="mt-1 text-muted-foreground">{stationHint[station.key]}</p>
          <button type="button" className="mt-2 underline" onClick={() => setOfficeState({ openStation: null })}>Fechar</button>
        </div>
      )}
    </div>
  );
}

export function TeachingRooms({ onArrival }: { onArrival: () => void }) {
  const room = useOffice((state) => state.currentRoom);
  return (
    <ul className="grid gap-2">
      {teachingV1.rooms.map((item) => (
        <li key={item.key} className="rounded-xl border border-border p-2.5">
          <p className="font-medium">{item.name}</p>
          <p className="text-xs text-muted-foreground">{teachingRoomDescriptions[item.key]}</p>
          <button
            type="button"
            aria-pressed={room === item.key}
            className="mt-2 min-h-10 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-secondary aria-pressed:border-primary aria-pressed:text-primary"
            onClick={() => {
              avatarState.position = { ...item.spawn };
              setOfficeState({ currentRoom: item.key, openStation: null, recenterTick: getOfficeState().recenterTick + 1 });
              onArrival();
            }}
          >Ir para {item.name}</button>
        </li>
      ))}
    </ul>
  );
}

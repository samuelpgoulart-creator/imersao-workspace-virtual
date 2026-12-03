import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from "react";

import { officeV1 } from "@/modules/spaces/office-v1";
import { teachingRoomDescriptions, teachingScene, teachingV1 } from "@/modules/spaces/teaching-v1";

import { resolveAppearance } from "../office/appearances";
import { MOVE_KEYS, avatarState } from "../office/avatar-state";
import { hydrateOfficeState, setOfficeState, useOffice } from "../office/store";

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

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

const stationHint: Record<string, string> = {
  "lesson-board": "Use a lista de aulas no modo direto para abrir a aula selecionada.",
  "group-a": "Quando o professor ativar os grupos, acesse o seu pelo painel da aula ao vivo.",
  "group-b": "Quando o professor ativar os grupos, acesse o seu pelo painel da aula ao vivo.",
  "lab-bench": "Nenhum conteúdo de laboratório vinculado.",
};

/** 3D teaching template reusing the office engine; every action also exists in the DOM below it. */
export function TeachingCampus({ displayName, appearanceKey, avatarConfig }: { displayName: string; appearanceKey: string; avatarConfig?: unknown }) {
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [failed, setFailed] = useState(false);
  const room = useOffice((s) => s.currentRoom);
  const open = useOffice((s) => s.openStation);
  const near = useOffice((s) => s.nearbyStation);

  useEffect(() => {
    hydrateOfficeState();
    setOfficeState({ profile: { displayName, appearanceKey, appearance: resolveAppearance(appearanceKey, avatarConfig) }, openStation: null, online: [] });
    avatarState.position = { ...teachingV1.entryPoints[0]! };
    try {
      const c = document.createElement("canvas");
      setWebgl(Boolean(c.getContext("webgl2") ?? c.getContext("webgl")));
    } catch {
      setWebgl(false);
    }
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") setOfficeState({ openStation: null });
      if (MOVE_KEYS[e.code]) {
        avatarState.keys.add(e.code);
        if (e.code.startsWith("Arrow")) e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => avatarState.keys.delete(e.code);
    const blur = () => avatarState.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      avatarState.keys.clear();
      avatarState.position = { ...officeV1.entryPoints[0]! };
      setOfficeState({ openStation: null, currentRoom: null, nearbyStation: null, sceneReady: false });
    };
  }, [displayName, appearanceKey, avatarConfig]);

  const roomName = teachingV1.rooms.find((r) => r.key === room)?.name ?? "Corredor";
  const show = webgl === true && enabled && !failed;

  return (
    <section aria-labelledby="campus-h" className="rounded-lg border border-border">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-4 py-2">
        <h2 id="campus-h" className="min-w-0 truncate text-base">Campus 3D · {roomName}</h2>
        {webgl && (
          <button type="button" className="shrink-0 rounded-md border border-border px-2.5 py-1 text-sm" onClick={() => setEnabled((v) => !v)}>
            {enabled ? "Desativar 3D" : "Ativar 3D"}
          </button>
        )}
      </div>
      <div className="relative h-72">
        {webgl === false && <p className="p-4 text-sm text-muted-foreground">3D indisponível neste navegador. Use o modo direto abaixo.</p>}
        {webgl && !enabled && <p className="p-4 text-sm text-muted-foreground">Cena 3D desativada. O modo direto continua completo.</p>}
        {webgl && enabled && failed && (
          <p className="p-4 text-sm">
            A cena 3D não pôde ser exibida.{" "}
            <button type="button" className="underline" onClick={() => setFailed(false)}>Tentar de novo</button>
          </p>
        )}
        {show && (
          <Boundary onError={() => setFailed(true)}>
            <Suspense fallback={<p role="status" className="p-4 text-sm text-muted-foreground">Carregando campus…</p>}>
              <OfficeScene scene={teachingScene} onContextLost={() => setFailed(true)} />
            </Suspense>
          </Boundary>
        )}
        {show && open && (
          <div role="dialog" aria-label={teachingV1.workstations.find((w) => w.key === open)?.label} className="absolute right-3 top-3 max-w-xs rounded-md border border-border bg-card p-3 text-sm shadow-sm">
            <p className="font-semibold">{teachingV1.workstations.find((w) => w.key === open)?.label}</p>
            <p className="mt-1 text-muted-foreground">{stationHint[open]}</p>
            <button type="button" className="mt-2 underline" onClick={() => setOfficeState({ openStation: null })}>Fechar</button>
          </div>
        )}
      </div>
      <div className="border-t border-border px-4 py-3 text-sm">
        <p className="text-muted-foreground">WASD ou setas para andar{near ? ` · perto de: ${teachingV1.workstations.find((w) => w.key === near)?.label}` : ""}.</p>
        <ul className="mt-2 grid gap-2 sm:grid-cols-3">
          {teachingV1.rooms.map((r) => (
            <li key={r.key} className="rounded-md border border-border p-2">
              <p className="font-medium">{r.name}{room === r.key ? " (você está aqui)" : ""}</p>
              <p className="text-xs text-muted-foreground">{teachingRoomDescriptions[r.key]}</p>
              <button
                type="button"
                className="mt-1 underline"
                onClick={() => {
                  avatarState.position = { ...r.spawn };
                  setOfficeState({ currentRoom: r.key });
                }}
              >
                Ir para {r.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

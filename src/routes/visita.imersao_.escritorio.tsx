import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Map as MapIcon } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";

import { FloorPlan, LoadingScene, mapUrl, SceneBoundary } from "@/components/visit/VisitViewport";
import { publicVisitRooms, visitReception, visitKeys, type VisitRoom, type VisitWalk } from "@/modules/spaces/imersao-public-visit";

const VisitScene = lazy(() => import("@/components/visit/VisitScene"));

export const Route = createFileRoute("/visita/imersao_/escritorio")({
  head: () => ({ meta: [{ title: "Sede Empresarial · SmartPlace" }] }),
  component: PublicOffice,
});

const directions = [
  { key: "up", label: "Andar para cima", icon: ArrowUp, position: "col-start-2" },
  { key: "left", label: "Andar para a esquerda", icon: ArrowLeft, position: "row-start-2" },
  { key: "down", label: "Andar para baixo", icon: ArrowDown, position: "row-start-2" },
  { key: "right", label: "Andar para a direita", icon: ArrowRight, position: "row-start-2" },
] as const;

function PublicOffice() {
  const [area, setArea] = useState<string | null>(visitReception.key);
  const [showFloorPlan, setShowFloorPlan] = useState(false);
  const [walk] = useState<VisitWalk>(() => ({
    position: visitReception.spawn,
    direction: 0,
    keyboard: new Set(),
    touch: new Map(),
    requestFrame: () => {},
    onAreaChange: setArea,
  }));

  const showFallback = useCallback(() => setShowFloorPlan(true), []);

  useEffect(() => {
    if (showFloorPlan) return;
    const clear = () => { walk.keyboard.clear(); walk.touch.clear(); };
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input,select,textarea,[contenteditable]")) return;
      const code = event.code;
      if (!visitKeys.has(code)) return;
      event.preventDefault();
      walk.keyboard.add(code);
      walk.requestFrame();
    };
    const keyup = (event: KeyboardEvent) => { walk.keyboard.delete(event.code); };
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      clear();
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
    };
  }, [showFloorPlan, walk]);

  const selectRoom = (room: VisitRoom) => {
    walk.position = room.spawn;
    setArea(room.key);
    walk.requestFrame();
  };
  const selected = publicVisitRooms.find(({ key }) => key === area) ?? null;
  const plan = <FloorPlan selected={selected} />;

  return (
    <div className="public-visit min-h-dvh">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8">
        <img src="/smartplace-logo.png" width={1459} height={651} alt="SmartPlace" className="-my-2 -ml-3 w-33 sm:w-40" />
        <a href={mapUrl} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 bg-black/35 px-3 text-sm font-semibold hover:bg-white/10 sm:px-4">
          <ArrowLeft aria-hidden="true" className="size-4" /> Voltar ao mapa
        </a>
      </header>
      <main className="mx-auto max-w-7xl px-4 pb-6 sm:px-8">
        <h1 className="pt-2 text-2xl tracking-tight sm:text-4xl">Sede Empresarial</h1>
        <p className="mb-3 mt-1 text-sm text-white/80">
          {!showFloorPlan && <><span className="[@media(pointer:coarse)]:hidden">Ande com WASD ou com as setas. </span>
          <span className="hidden [@media(pointer:coarse)]:inline">Segure uma seta na tela para andar. </span></>}
          Escolha um ambiente para ir direto até ele.
        </p>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section aria-label="Escritório de demonstração" className="relative h-[56dvh] min-h-72 overflow-hidden rounded-2xl border border-white/15 bg-[#15171b] lg:h-[min(72dvh,48rem)]">
            {showFloorPlan ? plan : (
              <ClientOnly fallback={<LoadingScene />}>
                <SceneBoundary fallback={plan} onFailure={showFallback}>
                  <Suspense fallback={<LoadingScene />}>
                    <div className="absolute inset-0">
                      <VisitScene selected={selected ?? visitReception} activeRoom={area} onSelect={selectRoom} onContextLost={showFallback} walk={walk} />
                    </div>
                    <MovementPad walk={walk} />
                  </Suspense>
                </SceneBoundary>
              </ClientOnly>
            )}
            <div role="status" className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-1.5rem)] rounded-lg bg-black/80 px-3 py-2 text-sm font-semibold">
              {selected?.name ?? "Corredor"}
            </div>
          </section>
          <nav aria-label="Ambientes da Sede Empresarial" className="rounded-2xl border border-white/15 bg-card p-3 lg:h-[min(72dvh,48rem)] lg:min-h-72 lg:overflow-auto">
            <h2 className="mb-2 flex items-center gap-2 px-1 py-1 text-base"><MapIcon aria-hidden="true" className="size-4 text-primary" /> Ambientes</h2>
            <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
              {publicVisitRooms.map((room) => (
                <button key={room.key} type="button" aria-pressed={area === room.key} onClick={() => selectRoom(room)}
                  className="min-h-11 rounded-lg border border-white/10 px-2 py-1 text-left text-xs font-medium hover:bg-white/10 aria-pressed:border-primary aria-pressed:bg-primary/15 sm:text-sm">
                  {room.name}
                </button>
              ))}
            </div>
          </nav>
        </div>
      </main>
    </div>
  );
}

function MovementPad({ walk }: { walk: VisitWalk }) {
  return (
    <div role="group" aria-label="Controles de movimento" className="absolute bottom-3 left-3 grid grid-cols-3 gap-1 rounded-xl bg-black/70 p-1.5">
      {directions.map(({ key, label, icon: Icon, position }) => (
        <button key={key} type="button" aria-label={label}
          className={`grid size-11 touch-none select-none place-items-center rounded-md border border-white/20 bg-white/10 active:bg-white/30 ${position}`}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            walk.touch.set(event.pointerId, key);
            walk.requestFrame();
          }}
          onLostPointerCapture={(event) => { walk.touch.delete(event.pointerId); }}
          onContextMenu={(event) => event.preventDefault()}
          onClick={(event) => {
            if (event.detail === 0) {
              walk.nudge = key;
              walk.requestFrame();
            }
          }}>
          <Icon aria-hidden="true" className="size-5" />
        </button>
      ))}
    </div>
  );
}

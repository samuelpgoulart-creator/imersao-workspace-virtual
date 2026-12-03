import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { Armchair, ArrowLeft, ArrowRight, DoorOpen, Presentation } from "lucide-react";
import { Suspense, lazy, useCallback, useState } from "react";

import { publicVisitHighlights, type VisitRoom } from "@/modules/spaces/imersao-public-visit";
import { FloorPlan, LoadingScene, mapUrl, SceneBoundary } from "@/components/visit/VisitViewport";

const VisitScene = lazy(() => import("@/components/visit/VisitScene"));
const roomIcons = { reception: DoorOpen, meeting: Presentation, lounge: Armchair };


export const Route = createFileRoute("/visita/imersao")({
  head: () => ({
    meta: [
      { title: "Visita à Imersão Virtual · SmartPlace" },
      { name: "description", content: "Visite a Sede Empresarial da Imersão Virtual e explore seus ambientes com um avatar." },
    ],
  }),
  component: ImersaoVisit,
});

function ImersaoVisit() {
  const [selected, setSelected] = useState<VisitRoom>(publicVisitHighlights[0]!);
  const [showFloorPlan, setShowFloorPlan] = useState(false);
  const showFallback = useCallback(() => setShowFloorPlan(true), []);
  const plan = <FloorPlan selected={selected} />;

  return (
    <div className="public-visit min-h-dvh">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8">
        <img src="/smartplace-logo.png" width={1459} height={651} alt="SmartPlace" className="-my-2 -ml-3 h-auto w-33 sm:w-40" />
        <a href={mapUrl} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 bg-black/35 px-3 text-sm font-semibold hover:bg-white/10 sm:px-4">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Voltar ao mapa
        </a>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-8 sm:px-8 sm:pb-12">
        <div className="mb-4 space-y-2 pt-2 sm:mb-6 sm:pt-5">
          <h1 className="text-3xl leading-tight tracking-tight text-balance sm:text-5xl">Visita à Imersão Virtual</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">
            Conheça a Sede Empresarial da Imersão Virtual. Entre como visitante e explore os ambientes com seu avatar.
          </p>
          <Link to="/visita/imersao/escritorio" className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90 sm:w-auto">
            Entrar no escritório <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-5">
          <section aria-label="Planta do escritório de demonstração" className="relative min-h-64 overflow-hidden rounded-2xl border border-white/15 bg-[#15171b] sm:min-h-96 lg:min-h-[33rem]">
            {showFloorPlan ? plan : (
              <ClientOnly fallback={<LoadingScene />}>
                <div className="absolute inset-0">
                  <SceneBoundary fallback={plan}>
                    <Suspense fallback={<LoadingScene />}>
                      <VisitScene selected={selected} onSelect={(room) => { if (publicVisitHighlights.includes(room)) setSelected(room); }} onContextLost={showFallback} />
                    </Suspense>
                  </SceneBoundary>
                </div>
              </ClientOnly>
            )}
          </section>
          <div className="space-y-3 sm:space-y-4">
            <nav aria-label="Ambientes da visita" className="grid grid-cols-3 gap-2 lg:grid-cols-1">
              {publicVisitHighlights.map((room) => {
                const Icon = roomIcons[room.key as keyof typeof roomIcons];
                return (
                  <button
                    key={room.key}
                    type="button"
                    aria-pressed={room.key === selected.key}
                    onClick={() => setSelected(room)}
                    className="flex min-h-15 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-white/15 bg-card px-1.5 py-2 text-center text-xs font-semibold hover:bg-white/10 aria-pressed:border-primary aria-pressed:bg-primary/10 lg:min-h-14 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-left lg:text-sm"
                  >
                    <Icon aria-hidden="true" className="size-5 shrink-0" />
                    {room.name}
                  </button>
                );
              })}
            </nav>
            <section role="status" aria-live="polite" className="rounded-xl border border-white/15 bg-card px-4 py-3 sm:px-5 sm:py-4">
              <h2 className="mb-1 text-lg">{selected.name}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{selected.description}</p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

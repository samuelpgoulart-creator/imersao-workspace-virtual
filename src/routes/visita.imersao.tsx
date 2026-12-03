import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { Armchair, ArrowLeft, DoorOpen, Presentation } from "lucide-react";
import { Component, Suspense, lazy, useCallback, useState, type ReactNode } from "react";

import { publicHq, publicVisitRooms, type VisitRoom } from "@/modules/spaces/imersao-public-visit";
import { sceneMaterials } from "@/scene/tokens";

const VisitScene = lazy(() => import("@/components/visit/VisitScene"));
const roomIcons = { reception: DoorOpen, meeting: Presentation, lounge: Armchair };
const mapUrl = "https://inovap.imersaovirtual.com/";

export const Route = createFileRoute("/visita/imersao")({
  head: () => ({
    meta: [
      { title: "Visita à Imersão Virtual · SmartPlace" },
      { name: "description", content: "Explore a Recepção, a Sala de reunião e o Lounge de uma versão pública da Sede Empresarial da Imersão Virtual." },
    ],
  }),
  component: ImersaoVisit,
});

function ImersaoVisit() {
  const [selected, setSelected] = useState<VisitRoom>(publicVisitRooms[0]!);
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
            Explore a Sede Empresarial em uma visita de demonstração. Escolha um ambiente na lista ou toque na planta.
          </p>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-5">
          <section aria-label="Planta do escritório de demonstração" className="relative min-h-64 overflow-hidden rounded-2xl border border-white/15 bg-[#15171b] sm:min-h-96 lg:min-h-[33rem]">
            {showFloorPlan ? plan : (
              <ClientOnly fallback={<LoadingScene />}>
                <div className="absolute inset-0">
                  <SceneBoundary fallback={plan}>
                    <Suspense fallback={<LoadingScene />}>
                      <VisitScene selected={selected} onSelect={setSelected} onContextLost={showFallback} />
                    </Suspense>
                  </SceneBoundary>
                </div>
              </ClientOnly>
            )}
          </section>
          <div className="space-y-3 sm:space-y-4">
            <nav aria-label="Ambientes da visita" className="grid grid-cols-3 gap-2 lg:grid-cols-1">
              {publicVisitRooms.map((room) => {
                const Icon = roomIcons[room.key];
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

function LoadingScene() {
  return <p role="status" className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-muted-foreground">Carregando planta…</p>;
}

function FloorPlan({ selected }: { selected: VisitRoom }) {
  const { min, max } = publicHq.bounds;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
      <p className="text-sm text-muted-foreground">Planta em 2D</p>
      <svg
        role="img"
        aria-label={`Planta da Sede Empresarial com destaque para ${selected.name}`}
        viewBox={`${min.x} ${min.z} ${max.x - min.x} ${max.z - min.z}`}
        className="h-full max-h-[26rem] w-full"
      >
        {publicHq.areas.map(({ area, kind, key }) => (
          <rect
            key={area.min.x + ":" + area.min.z}
            x={area.min.x}
            y={area.min.z}
            width={area.max.x - area.min.x}
            height={area.max.z - area.min.z}
            fill={sceneMaterials.zones[kind as keyof typeof sceneMaterials.zones]}
            opacity={key && key === selected.key ? 1 : 0.55}
            stroke={key && key === selected.key ? "var(--brand-coral)" : "transparent"}
            strokeWidth={1}
          />
        ))}
      </svg>
    </div>
  );
}

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Suspense, lazy, useCallback, useState } from "react";

import { FloorPlan, LoadingScene, mapUrl, SceneBoundary } from "@/components/visit/VisitViewport";

const VisitScene = lazy(() => import("@/components/visit/VisitScene"));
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
  const [showFloorPlan, setShowFloorPlan] = useState(false);
  const showFallback = useCallback(() => setShowFloorPlan(true), []);
  const plan = <FloorPlan selected={null} />;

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
        <section
          aria-label="Planta do escritório de demonstração"
          className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-white/15 bg-[#15171b] sm:aspect-auto sm:h-[clamp(27rem,66dvh,49rem)]"
        >
          {showFloorPlan ? plan : (
            <ClientOnly fallback={<LoadingScene />}>
              <div className="absolute inset-0">
                <SceneBoundary fallback={plan}>
                  <Suspense fallback={<LoadingScene />}>
                    <VisitScene onContextLost={showFallback} />
                  </Suspense>
                </SceneBoundary>
              </div>
            </ClientOnly>
          )}
        </section>
      </main>
    </div>
  );
}

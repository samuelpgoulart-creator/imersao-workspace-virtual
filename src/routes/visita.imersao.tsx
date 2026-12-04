import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Suspense, lazy, useCallback, useState } from "react";

import { visitSearch } from "@/modules/spaces/imersao-public-visit";
import { FloorPlan, LoadingScene, SceneBoundary, VisitBackLink } from "@/components/visit/VisitViewport";

const VisitScene = lazy(() => import("@/components/visit/VisitScene"));
export const Route = createFileRoute("/visita/imersao")({
  validateSearch: visitSearch,
  head: () => ({
    meta: [
      { title: "Visita à Imersão Virtual · SmartPlace" },
      { name: "description", content: "Visite a Sede Empresarial da Imersão Virtual e explore seus ambientes com um avatar." },
    ],
  }),
  component: ImersaoVisit,
});

function ImersaoVisit() {
  const search = Route.useSearch();
  const [showFloorPlan, setShowFloorPlan] = useState(false);
  const showFallback = useCallback(() => setShowFloorPlan(true), []);
  const plan = <FloorPlan selected={null} />;

  return (
    <div className="public-visit min-h-dvh">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8">
        <img src="/smartplace-logo.png" width={1459} height={651} alt="SmartPlace" className="-my-2 -ml-3 h-auto w-33 sm:w-40" />
        <VisitBackLink home={search.origem === "smartplace"} />
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-8 sm:px-8 sm:pb-12">
        <div className="mb-4 space-y-2 pt-2 sm:mb-6 sm:pt-5">
          <h1 className="text-3xl leading-tight tracking-tight text-balance sm:text-5xl">Visita à Imersão Virtual</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">
            Conheça a Sede Empresarial da Imersão Virtual. Entre como visitante e explore os ambientes com seu avatar.
          </p>
          <Link to="/visita/imersao/escritorio" search={search} className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90 sm:w-auto">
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

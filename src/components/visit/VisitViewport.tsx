import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Component, type ReactNode } from "react";

import { publicVisitBounds, publicVisitRooms, type VisitRoom } from "@/modules/spaces/imersao-public-visit";
import { visitAuditoriumKey, visitRoomPolygon } from "@/modules/spaces/imersao-visit-footprint";
import { sceneMaterials } from "@/scene/tokens";

const mapUrl = "https://inovap.imersaovirtual.com/";

export function VisitBackLink({ home }: { home: boolean }) {
  const style = "inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/20 bg-black/45 px-3 text-sm font-semibold hover:bg-black/60 sm:px-4";
  const arrow = <ArrowLeft aria-hidden="true" className="size-4" />;
  return home ? (
    <Link to="/" className={style}>{arrow} Voltar ao início</Link>
  ) : (
    <a href={mapUrl} className={style}>{arrow} Voltar ao mapa</a>
  );
}
export function LoadingScene() {
  return <p role="status" className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-muted-foreground">Carregando planta…</p>;
}

export function FloorPlan({ selected }: { selected: VisitRoom | null }) {
  const { min, max } = publicVisitBounds;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
      <p className="text-sm text-muted-foreground">Planta em 2D</p>
      <svg
        role="img"
        aria-label={`Planta da Sede Empresarial ${selected ? "· " + selected.name : ""}`}
        viewBox={`${min.x} ${min.z} ${max.x - min.x} ${max.z - min.z}`}
        className="h-full min-h-0 w-full"
      >
        {publicVisitRooms.map(({ area, kind, key }) => (
          <polygon
            key={key}
            points={visitRoomPolygon(area, key === visitAuditoriumKey).map(({ x, z }) => `${x},${z}`).join(" ")}
            fill={sceneMaterials.zones[kind as keyof typeof sceneMaterials.zones]}
            opacity={!selected || key === selected.key ? 1 : 0.55}
            stroke={key === selected?.key ? "var(--brand-coral)" : "transparent"}
            strokeWidth={1}
          />
        ))}
      </svg>
    </div>
  );
}

export class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onFailure?: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch() { this.props.onFailure?.(); }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

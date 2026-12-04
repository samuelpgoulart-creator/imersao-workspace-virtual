import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { Component, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DoorOpen, Focus, Map, MessageSquare, Minus, Plus, PanelsTopLeft, Settings2, UsersRound, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StationPanel } from "./StationPanel";
import { installOfficeKeyboard } from "./office-keyboard";
import { callArrival } from "@/modules/spaces/call-arrival";

import { agentConnectionLabel, presenceStatusLabel } from "@/domain/labels";
import type { PresenceStatus } from "@/domain/types";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { isOfficeLayoutKey, resolveOfficeLayoutKey } from "@/modules/spaces/office-configuration";
import { pilotCallRooms } from "@/modules/media/pilot";
import {
  getActiveWorkspaceId,
  officeDefaultLayoutQuery,
  membersQuery,
  roleLabel,
  setActiveWorkspaceId,
  workspaceContextQuery,
  type WorkspaceContext,
} from "@/modules/organizations/workspaces";

import { resolveAppearance } from "./appearances";
import { AvatarEditor } from "./AvatarEditor";
import { compactAvatarName } from "@/modules/identity/avatar";
import { avatarState } from "./avatar-state";
import { activeOfficeLayout, arriveAt, officeLayoutFor, officeLayouts, selectOfficeLayout, type OfficeLayoutKey } from "./layout-state";
import { installOfficeDebug } from "./debug";
import { CallPanel } from "./CallPanel";
import { ProjectsAgentPanel } from "./ProjectsAgentPanel";
import { OfficeChat } from "./OfficeChat";
import { OfficeGuide } from "./OfficeGuide";
import { OfficeRoomSearch } from "./OfficeRoomSearch";
import { remoteLabelEls, remotes } from "./remote-state";
import { useOfficeRealtime } from "./use-office-realtime";
import { ZOOM_DEFAULT, clampZoom, getOfficeState, hydrateOfficeState, setOfficeState, useOffice, type ConnectionState, type Quality } from "./store";

const OfficeScene = lazy(() => import("./OfficeScene"));

const btn =
  "inline-flex items-center justify-center rounded-md border border-border bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground transition-colors hover:border-primary disabled:opacity-50";
const field = "rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground";

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}


function stationLabel(key: string) {
  return activeOfficeLayout().scene.layout.workstations.find((w) => w.key === key)?.label ?? key;
}
function roomName(key: string | null) {
  return activeOfficeLayout().scene.layout.rooms.find((r) => r.key === key)?.name ?? "Corredor";
}

function teleportToRoom(key: string) {
  const room = activeOfficeLayout().scene.layout.rooms.find((r) => r.key === key);
  if (!room) return;
  arriveAt(room.spawn);
}

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.error("Office scene failed", error);
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

const connectionLabel: Record<ConnectionState, string> = {
  connecting: "Conectando…",
  online: "Conectado",
  reconnecting: "Reconectando…",
  offline: "Sem conexão",
};

export function OfficeApp() {
  const { userId } = useRouteContext({ from: "/_authenticated" });
  const hydrated = useOffice((s) => s.hydrated);
  const profile = useOffice((s) => s.profile);
  const [activeId] = useState(() => getActiveWorkspaceId());
  useEffect(() => {
    hydrateOfficeState();
  }, []);

  // Membership is re-validated by the backend on load and every minute (removal ends access).
  const ctx = useQuery({ ...workspaceContextQuery(activeId ?? "none"), enabled: Boolean(activeId), refetchInterval: 60_000 });
  const officeDefault = useQuery({ ...officeDefaultLayoutQuery(activeId ?? "none"), enabled: Boolean(ctx.data) && !ctx.isError });
  const profileQ = useQuery({
    queryKey: ["profile", userId],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("display_name, appearance_key, avatar_config, updated_at").eq("id", userId).single();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    if (!profileQ.data) return;
    const row = profileQ.data;
    setOfficeState({ profile: { displayName: row.display_name, appearanceKey: row.appearance_key, appearance: resolveAppearance(row.appearance_key, row.avatar_config), revision: row.updated_at } });
  }, [profileQ.data]);

  if (!activeId || ctx.isError) {
    if (ctx.isError) setActiveWorkspaceId(null);
    return (
      <main className="mx-auto max-w-md px-6 py-16">
        <h1 className="text-2xl">{ctx.isError ? "Sem acesso a esta organização" : "Escolha uma organização"}</h1>
        <p className="mt-3 text-muted-foreground">
          {ctx.isError ? "Seu acesso foi removido ou a organização não existe mais." : "Para entrar no escritório, selecione a organização."}
        </p>
        <Link to="/organizacoes" className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">
          Ir para organizações
        </Link>
      </main>
    );
  }
  if (!hydrated || !ctx.data || !profile || officeDefault.isPending) {
    return (
      <p role="status" className="p-6 text-muted-foreground">
        {profileQ.isError ? friendlyError(profileQ.error) : "Carregando…"}
      </p>
    );
  }
  if (officeDefault.isError) {
    return (
      <p role="alert" className="p-6">
        Não foi possível carregar a planta.{" "}
        <button type="button" className="underline" onClick={() => void officeDefault.refetch()}>Tentar novamente</button>
      </p>
    );
  }
  return <OfficeShell key={ctx.data.workspaceId} ctx={ctx.data} userId={userId} defaultLayout={officeDefault.data ?? null} />;
}

function Header({ children, ctx, search }: { children: ReactNode; ctx: WorkspaceContext; search: ReactNode }) {
  const connection = useOffice((s) => s.connection);
  return (
    <header className="pointer-events-none relative z-30 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 p-2 pb-0 sm:p-4 sm:pb-0 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,29rem)_minmax(0,1fr)] lg:gap-4">
      <div className="office-surface pointer-events-auto col-start-1 row-start-1 flex min-w-0 items-center gap-3 rounded-2xl px-3 py-2 lg:w-fit lg:max-w-full lg:px-4">
        <div className="min-w-0">
          <Link to="/" className="block w-fit max-w-full rounded-sm">
            <img
              src="/smartplace-logo.png"
              width={1459}
              height={651}
              alt="SmartPlace"
              className="-my-2 -ml-2 h-auto w-24 max-w-full sm:-my-2.5 sm:-ml-3 sm:w-36"
            />
          </Link>
          <p className="truncate text-xs text-muted-foreground" title={ctx.name}>{ctx.name}</p>
        </div>
        <span role="status" className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground xl:inline-flex">
          <span aria-hidden="true" className={`size-1.5 rounded-full ${connection === "online" ? "bg-primary" : "bg-brand-gray"}`} />
          {connectionLabel[connection]}
        </span>
      </div>
      <div className="pointer-events-auto col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:self-center">{search}</div>
      <div className="office-surface pointer-events-auto col-start-2 row-start-1 flex items-center justify-self-end gap-1 rounded-2xl p-1.5 lg:col-start-3">
        {children}
      </div>
    </header>
  );
}

function OfficeShell({ ctx, userId, defaultLayout }: { ctx: WorkspaceContext; userId: string; defaultLayout: string | null }) {
  const qc = useQueryClient();
  const members = useQuery({ ...membersQuery(ctx.workspaceId), refetchInterval: 30_000 });
  const lastUnknownRefetch = useRef(0);
  const lastProfileRefetch = useRef(0);
  useOfficeRealtime({
    workspaceId: ctx.workspaceId,
    userId,
    members: members.data,
    onProfileChange: () => {
      if (Date.now() - lastProfileRefetch.current < 2000) return;
      lastProfileRefetch.current = Date.now();
      void qc.invalidateQueries({ queryKey: ["members", ctx.workspaceId] });
      void qc.invalidateQueries({ queryKey: ["profile", userId] });
    },
    onUnknownMember: () => {
      const now = Date.now();
      if (now - lastUnknownRefetch.current < 10_000) return;
      lastUnknownRefetch.current = now;
      void qc.invalidateQueries({ queryKey: ["members", ctx.workspaceId] });
    },
    onReconnect: () => { void qc.invalidateQueries({ queryKey: ["workspace-context", ctx.workspaceId] }); void qc.invalidateQueries({ queryKey: ["profile", userId] }); void qc.invalidateQueries({ queryKey: ["members", ctx.workspaceId] }); },
  });
  const [editing, setEditing] = useState(false);
  const editingRef = useRef(false);
  editingRef.current = editing;
  useEffect(() => { if (editing) avatarState.keys.clear(); }, [editing]);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [sceneEnabled, setSceneEnabled] = useState(true);
  const [section, setSection] = useState<OfficeSection>("map");
  const layoutKey = useOffice((s) => s.layoutKey);
  const selectedLayout = officeLayoutFor(layoutKey, ctx.workspaceId);
  const showSceneRef = useRef(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [sceneError, setSceneError] = useState<null | "crash" | "context">(null);
  const [sceneKey, setSceneKey] = useState(0);
  const sceneReady = useOffice((s) => s.sceneReady);
  const openStation = useOffice((s) => s.openStation);
  const currentRoom = useOffice((s) => s.currentRoom);
  const [callActive, setCallActive] = useState(false);
  const callActiveRef = useRef(false);
  const callExpandedRef = useRef(false);
  const guideOpenRef = useRef(false);
  const sceneWrapRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onGuideVisibilityChange = useCallback((open: boolean) => {
    guideOpenRef.current = open;
    if (open) avatarState.keys.clear();
  }, []);

  useEffect(() => setWebgl(hasWebGL()), []);
  useEffect(() => installOfficeDebug(() => showSceneRef.current), []);
  useLayoutEffect(() => {
    // A local choice is scoped to the validated workspace; it never changes organization data.
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(`imersao:office-layout:${ctx.workspaceId}`);
    } catch { /* Use the workspace default when local storage is unavailable. */ }
    selectOfficeLayout(resolveOfficeLayoutKey(ctx.workspaceId, defaultLayout, saved), ctx.workspaceId);
    return () => avatarState.keys.clear();
  }, [ctx.workspaceId, defaultLayout]);
  useEffect(() => {
    const visibility = () => {
      setPageVisible(!document.hidden);
      avatarState.keys.clear();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  function changeLayout(key: OfficeLayoutKey) {
    if (callActiveRef.current) return;
    selectOfficeLayout(key, ctx.workspaceId);
    try { window.localStorage.setItem(`imersao:office-layout:${ctx.workspaceId}`, key); } catch { /* In-memory selection remains usable. */ }
  }

  // The station dialog owns Escape, including while typing in its fields.
  useEffect(() => installOfficeKeyboard({
    canMove: () => showSceneRef.current,
    isBusy: () => editingRef.current || callExpandedRef.current || guideOpenRef.current,
    onInteract: (key) => {
      openerRef.current = document.activeElement as HTMLElement | null;
      setOfficeState({ openStation: key });
    },
    onRecenter: recenter,
  }), []);

  // Wheel zoom on the scene (non-passive so the page does not scroll).
  useEffect(() => {
    const el = sceneWrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      setOfficeState({ overview: false, zoom: clampZoom(getOfficeState().zoom * Math.exp(-dy * 0.0015)) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [webgl, sceneEnabled, sceneError]);

  useEffect(() => {
    if (openStation) avatarState.keys.clear();
  }, [openStation]);

  function closeStation() {
    avatarState.keys.clear();
    setOfficeState({ openStation: null });
  }

  function restoreStationFocus() {
    const opener = openerRef.current;
    openerRef.current = null;
    if (showSceneRef.current && sceneWrapRef.current) sceneWrapRef.current.focus({ preventScroll: true });
    else if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  }

  function recenter() {
    const s = getOfficeState();
    setOfficeState({ zoom: ZOOM_DEFAULT, overview: false, recenterTick: s.recenterTick + 1 });
  }

  function setMapEnabled(enabled: boolean) {
    avatarState.keys.clear();
    setOfficeState({ sceneReady: false });
    if (enabled && sceneError) {
      setSceneError(null);
      setSceneKey((key) => key + 1);
    }
    setSceneEnabled(enabled);
    if (enabled) setSection("map");
  }

  const showScene = webgl === true && sceneEnabled && !sceneError;
  showSceneRef.current = showScene && pageVisible;
  const showMapPanel = showScene || (webgl === null && sceneEnabled);
  const activeSection = section === "map" && !showMapPanel ? "rooms" : section;

  return (
    <div data-map={showMapPanel} className="office-shell relative isolate grid h-dvh min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
      {editing && <AvatarEditor userId={userId} allow3D={showScene} onClose={() => setEditing(false)} />}
      <Header
        ctx={ctx}
        search={
          <OfficeRoomSearch
            rooms={selectedLayout.scene.layout.rooms}
            onSelect={(key) => {
              teleportToRoom(key);
              setSection(showMapPanel ? "map" : "rooms");
            }}
          />
        }
      >
        <Toolbar
          layoutLocked={callActive}
          sceneEnabled={showMapPanel}
          onToggleScene={() => setMapEnabled(!showMapPanel)}
          showSceneToggle={webgl === true}
          onEdit={() => setEditing(true)}
          layoutKey={layoutKey}
          onLayoutChange={changeLayout}
        />
        <OfficeGuide key={userId} userId={userId} onVisibilityChange={onGuideVisibilityChange} />
      </Header>
      <main className="min-h-0 min-w-0">
        <section
          id="office-map"
          aria-label="Escritório 3D"
          className={`absolute inset-x-0 top-0 ${activeSection === "map" ? "bottom-0" : "bottom-[38%] lg:bottom-0"}`}
          hidden={!showMapPanel}
        >
          {webgl === null && <SceneNotice title="Preparando o mapa 3D…">Aguarde um momento.</SceneNotice>}
          {showScene && (
            <div ref={sceneWrapRef} tabIndex={0} aria-label="Mapa do escritório. WASD ou setas para andar; E ou espaço para abrir estação; Escape para fechar." className="absolute inset-0 outline-offset-[-3px]" data-scene-ready={sceneReady ? "true" : undefined} style={{ touchAction: "none" }}>
              <SceneBoundary key={sceneKey} onError={() => setSceneError("crash")}>
                <Suspense fallback={<SceneNotice title="Carregando escritório 3D…">Isso pode levar alguns segundos em conexões lentas.</SceneNotice>}>
                  <OfficeScene scene={selectedLayout.scene} paused={!pageVisible} onContextLost={() => setSceneError("context")} />
                </Suspense>
              </SceneBoundary>
              {!sceneReady && (
                <p role="status" className="absolute inset-x-0 bottom-1/3 mx-auto w-fit rounded-md bg-background/90 px-2 py-1 text-xs">
                  Carregando escritório 3D…
                </p>
              )}
              <AvatarLabel />
              <RemoteLabels />
            </div>
          )}
        </section>
        {openStation && (
          <StationPanel
            label={stationLabel(openStation)}
            stationKey={openStation}
            onClose={closeStation}
            onRestoreFocus={restoreStationFocus}
            agent={<ProjectsAgentPanel workspaceId={ctx.workspaceId} userId={userId} role={ctx.role} timeZone={ctx.timeZone} />}
          />
        )}
        <div className={`pointer-events-none relative flex h-full min-h-0 min-w-0 px-2 pt-2 sm:px-4 sm:pt-3 ${showMapPanel ? "justify-end" : "justify-center"}`}>
          <div className={`flex min-h-0 w-full flex-col gap-2 ${showMapPanel ? "items-end justify-between lg:w-[21rem] lg:justify-start" : "max-w-3xl"}`}>
            {showScene && sceneReady && <CameraControls onRecenter={recenter} />}
            <DirectMode
              section={activeSection}
              floating={showMapPanel}
              notice={
                sceneError ? (
                  <div role="status" className="mt-3 text-sm">
                    <p>A cena 3D foi interrompida. O Modo direto continua disponível.</p>
                    <Button variant="outline" size="sm" className="mt-2" onClick={() => setMapEnabled(true)}>
                      Tentar novamente
                    </Button>
                  </div>
                ) : webgl === false ? (
                  <p role="status" className="mt-3 text-sm">3D indisponível neste navegador.</p>
                ) : null
              }
              chat={<OfficeChat channelId={ctx.officeChannelId} userId={userId} members={members.data} timeZone={ctx.timeZone} />}
              role={ctx.role}
              calls={
                <CallPanel
                  workspaceId={ctx.workspaceId}
                  role={ctx.role}
                  defaultRoomKey={currentRoom ?? ""}
                  onActiveChange={(active) => {
                    callActiveRef.current = active;
                    setCallActive(active);
                  }}
                  onExpandedChange={(expanded) => {
                    callExpandedRef.current = expanded;
                    avatarState.keys.clear();
                  }}
                  onConnected={(key) => {
                    const position = callArrival(activeOfficeLayout().scene.layout, key);
                    return position ? arriveAt(position) : false;
                  }}
                  roomOptions={selectedLayout.scene.layout.templateKey === "imersao-hq-v1" ? pilotCallRooms : selectedLayout.scene.layout.rooms}
                />
              }
              onOpenStation={(key, opener) => {
                openerRef.current = opener;
                setOfficeState({ openStation: key });
              }}
            />
          </div>
        </div>
        {showScene && sceneReady && activeSection === "map" && <HudOverlay />}
      </main>
      <OfficeDock
        section={activeSection}
        canShowMap={showMapPanel}
        callActive={callActive}
        onSelect={setSection}
      />
    </div>
  );
}

function SceneNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status" className="flex h-full flex-col items-center justify-center p-6 text-center">
      <p className="font-heading text-lg font-semibold">{title}</p>
      <div className="mt-2 max-w-sm text-sm text-muted-foreground">{children}</div>
    </div>
  );
}

function AvatarLabel() {
  const profile = useOffice((s) => s.profile);
  const status = useOffice((s) => s.status);
  const ready = useOffice((s) => s.sceneReady);
  if (!ready) return null;
  return (
    <div
      ref={(el) => {
        avatarState.labelEl = el;
      }}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 max-w-[calc(100%-8px)] truncate rounded-md bg-background/90 px-2 py-1 text-xs font-medium text-foreground"
    >
      {compactAvatarName(profile?.displayName ?? "Pessoa")} · {presenceStatusLabel[status]}
    </div>
  );
}

function RemoteLabels() {
  const online = useOffice((s) => s.online);
  return (
    <>
      {online
        .filter((p) => !p.isSelf)
        .map((p) => (
          <div
            key={p.userId}
            ref={(el) => {
              if (el) remoteLabelEls.set(p.userId, el);
              else remoteLabelEls.delete(p.userId);
            }}
            aria-hidden="true"
            style={{ display: "none" }}
            className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-md bg-background/90 px-2 py-1 text-xs font-medium text-foreground"
          >
            {compactAvatarName(p.displayName)} · {presenceStatusLabel[p.status]}
          </div>
        ))}
    </>
  );
}

function HudOverlay() {
  const nearby = useOffice((s) => s.nearbyStation);
  const room = useOffice((s) => s.currentRoom);
  const showPerf = useOffice((s) => s.showPerf);
  const fps = useOffice((s) => s.fps);
  return (
    <div className="office-surface pointer-events-none absolute bottom-21 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded-2xl px-4 py-3 sm:bottom-24 sm:left-4 sm:max-w-72 sm:px-5">
      <p className="text-xs font-medium text-muted-foreground">Área atual</p>
      <p className="mt-1 font-heading text-xl font-semibold sm:text-2xl">{roomName(room)}</p>
      {nearby && (
        <p className="mt-1 text-xs text-muted-foreground">
          Perto: <strong>{stationLabel(nearby)}</strong> — tecle E para abrir
        </p>
      )}
      {showPerf && <p className="rounded-md bg-background/90 px-2 py-1">Medido agora: {fps ?? "…"} quadros/s</p>}
    </div>
  );
}

function CameraControls({ onRecenter }: { onRecenter: () => void }) {
  const zoom = useOffice((s) => s.zoom);
  return (
    <div className="office-surface pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-2xl p-1" role="group" aria-label="Câmera">
      <Button variant="ghost" size="icon" className="size-9 rounded-full" title="Aproximar (+)" onClick={() => setOfficeState({ overview: false, zoom: clampZoom(zoom * 1.15) })} aria-label="Aproximar"><Plus /></Button>
      <Button variant="ghost" size="icon" className="size-9 rounded-full" title="Afastar (−)" onClick={() => setOfficeState({ overview: false, zoom: clampZoom(zoom / 1.15) })} aria-label="Afastar"><Minus /></Button>
      <Button variant="ghost" size="icon" className="size-9 rounded-full" title="Recentralizar (C)" aria-label="Recentralizar" onClick={onRecenter}><Focus /></Button>
      <Button variant="ghost" size="icon" className="size-9 rounded-full" title="Enquadrar planta (M)" aria-label="Enquadrar planta" onClick={() => setOfficeState({ overview: true, recenterTick: getOfficeState().recenterTick + 1 })}><Map /></Button>
    </div>
  );
}

function Toolbar({
  sceneEnabled,
  onToggleScene,
  showSceneToggle,
  onEdit,
  layoutKey,
  onLayoutChange,
  layoutLocked,
}: {
  sceneEnabled: boolean;
  onToggleScene: () => void;
  showSceneToggle: boolean;
  onEdit: () => void;
  layoutKey: OfficeLayoutKey;
  onLayoutChange: (key: OfficeLayoutKey) => void;
  layoutLocked: boolean;
}) {
  const status = useOffice((s) => s.status);
  const reducedMotion = useOffice((s) => s.reducedMotion);
  const quality = useOffice((s) => s.quality);
  const showPerf = useOffice((s) => s.showPerf);
  return (
    <div className="flex shrink-0 items-center gap-1 text-sm">
      {showSceneToggle && (
        <Button type="button" variant={sceneEnabled ? "secondary" : "ghost"} size="sm" className="h-10 rounded-xl px-2 sm:px-3" aria-label="Mapa 3D" title="Mapa 3D" aria-controls="office-map" aria-pressed={sceneEnabled} onClick={onToggleScene}>
          <PanelsTopLeft aria-hidden="true" />
          <span className="sm:hidden">3D</span>
          <span className="hidden sm:inline">Mapa 3D</span>
        </Button>
      )}
      <details className="relative">
        <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-xl px-2.5 text-sm font-medium hover:bg-secondary [&::-webkit-details-marker]:hidden" aria-label="Preferências" title="Preferências">
          <Settings2 aria-hidden="true" className="size-4 shrink-0" />
          <span className="hidden xl:inline">Preferências</span>
        </summary>
        <div className="absolute right-0 z-30 mt-2 w-64 max-w-[calc(100vw-1rem)] space-y-3 rounded-xl border border-border bg-popover p-3 shadow-lg">
          <label className="flex items-center justify-between gap-2">
            Planta
            <select disabled={layoutLocked} title={layoutLocked ? "Saia ou cancele a chamada antes de trocar de planta." : undefined} aria-label="Planta do escritório" className={`${field} min-w-0`} value={layoutKey} onChange={(e) => {
              if (isOfficeLayoutKey(e.target.value)) onLayoutChange(e.target.value);
            }}>
              {(Object.keys(officeLayouts) as OfficeLayoutKey[]).map((key) => <option key={key} value={key}>{officeLayouts[key].name}</option>)}
            </select>
          </label>
          {layoutLocked && <p role="status" className="text-xs text-muted-foreground">Para trocar de planta, saia ou cancele a chamada.</p>}
          <label className="flex items-center justify-between gap-2">
            Status
            <select className={field} value={status} onChange={(e) => setOfficeState({ status: e.target.value as PresenceStatus })}>
              {(Object.keys(presenceStatusLabel) as PresenceStatus[]).map((key) => (
                <option key={key} value={key}>{presenceStatusLabel[key]}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-primary" checked={reducedMotion} onChange={(e) => setOfficeState({ reducedMotion: e.target.checked })} />
            Reduzir movimento
          </label>
          <label className="flex items-center justify-between gap-2">
            Qualidade
            <select className={field} value={quality} onChange={(e) => setOfficeState({ quality: e.target.value as Quality, sceneReady: false })}>
              <option value="high">Alta</option>
              <option value="low">Baixa (mais leve)</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-primary" checked={showPerf} onChange={(e) => setOfficeState({ showPerf: e.target.checked, fps: null })} />
            Mostrar desempenho
          </label>
          <button type="button" className={`${btn} w-full`} onClick={onEdit}>
            Editar avatar
          </button>
          <Link to="/organizacoes" className={`${btn} w-full`}>Organizações</Link>
        </div>
      </details>
    </div>
  );
}

function locatePerson(userId: string) {
  const r = remotes.get(userId);
  if (!r?.hasPosition) return false;
  const offsets = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
  ] as const;
  for (const [dx, dz] of offsets) {
    const p = { x: r.tx + dx, z: r.tz + dz };
    if (arriveAt(p)) {
      return true;
    }
  }
  return false;
}

function PeopleList() {
  const online = useOffice((s) => s.online);
  const connection = useOffice((s) => s.connection);
  const [note, setNote] = useState<string | null>(null);
  return (
    <section aria-labelledby="people-h" className="mt-5">
      <h3 id="people-h" className="text-base">Pessoas online</h3>
      {connection !== "online" && <p className="mt-1 text-xs text-muted-foreground">{connectionLabel[connection]} — a lista pode estar desatualizada.</p>}
      {note && <p role="status" className="mt-1 text-xs">{note}</p>}
      <ul className="mt-2 space-y-2">
        {online.length === 0 && <li className="text-sm text-muted-foreground">Ninguém conectado agora.</li>}
        {online.map((p) => (
          <li key={p.userId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border p-3">
            <div className="min-w-0">
              <p className="truncate font-medium">
                {p.displayName}
                {p.isSelf && <span className="font-normal text-muted-foreground"> (você)</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {presenceStatusLabel[p.status]}
                {p.tabs > 1 ? ` · ${p.tabs} abas` : ""}
              </p>
            </div>
            {!p.isSelf && (
              <button
                type="button"
                className={`${btn} shrink-0`}
                aria-label={`Ir até ${p.displayName}`}
                onClick={() => setNote(locatePerson(p.userId) ? `Você foi até ${p.displayName}.` : `Posição de ${p.displayName} ainda desconhecida.`)}
              >
                Ir até
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const officeSections = [
  { key: "map", label: "Mapa", Icon: Map },
  { key: "rooms", label: "Salas", Icon: DoorOpen },
  { key: "people", label: "Pessoas", Icon: UsersRound },
  { key: "chat", label: "Chat", Icon: MessageSquare },
  { key: "calls", label: "Chamadas", Icon: Video },
] as const;

type OfficeSection = (typeof officeSections)[number]["key"];

function OfficeDock({
  section,
  canShowMap,
  callActive,
  onSelect,
}: {
  section: OfficeSection;
  canShowMap: boolean;
  callActive: boolean;
  onSelect: (section: OfficeSection) => void;
}) {
  return (
    <nav aria-label="Navegação do escritório" className="office-surface relative z-20 mx-auto mt-2 mb-[max(0.5rem,env(safe-area-inset-bottom))] flex max-w-[calc(100%-1rem)] gap-0.5 rounded-2xl p-1 sm:mb-4 sm:gap-2 sm:p-2">
      {officeSections.filter(({ key }) => canShowMap || key !== "map").map(({ key, label, Icon }) => (
        <Button
          key={key}
          type="button"
          variant={section === key ? "secondary" : "ghost"}
          size="sm"
          className="relative h-auto min-h-12 min-w-0 flex-col gap-1 rounded-xl px-2 py-1.5 text-[0.68rem] aria-pressed:text-primary sm:min-h-11 sm:flex-row sm:gap-2 sm:px-4 sm:text-sm"
          aria-pressed={section === key}
          aria-controls={key === "map" ? "office-map" : `office-panel-${key}`}
          onClick={() => onSelect(key)}
        >
          <Icon aria-hidden="true" />
          {label}
          {key === "calls" && callActive && (
            <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" aria-label="Chamada em andamento" />
          )}
        </Button>
      ))}
    </nav>
  );
}

function DirectMode({
  section,
  floating,
  onOpenStation,
  chat,
  calls,
  role,
  notice,
}: {
  section: OfficeSection;
  floating: boolean;
  onOpenStation: (key: string, opener: HTMLElement) => void;
  chat: ReactNode;
  calls: ReactNode;
  role: WorkspaceContext["role"];
  notice: ReactNode;
}) {
  const currentRoom = useOffice((s) => s.currentRoom);
  const nearby = useOffice((s) => s.nearbyStation);
  const layoutKey = useOffice((s) => s.layoutKey);
  const layoutWorkspaceId = useOffice((s) => s.layoutWorkspaceId);
  const { scene, descriptions, name } = officeLayoutFor(layoutKey, layoutWorkspaceId);
  const officeV1 = scene.layout;
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [section]);
  return (
    <aside
      ref={panelRef}
      aria-label="Modo direto"
      hidden={section === "map"}
      className={`office-surface pointer-events-auto min-h-0 w-full overflow-y-auto overscroll-contain rounded-2xl ${floating ? "max-h-[44dvh] lg:max-h-[min(33rem,52dvh)]" : "flex-1"}`}
    >
      <div className="border-b border-border">
        <div className="mx-auto max-w-3xl px-3 pt-4 pb-3 sm:px-4">
          <h2 className="text-lg">Modo direto</h2>
          <p className="mt-1 text-xs text-muted-foreground">{name} · {roleLabel[role]}</p>
          <p aria-live="polite" className="mt-2 text-sm">Área: <strong>{roomName(currentRoom)}</strong></p>
        </div>
      </div>
      <div className="mx-auto max-w-3xl px-3 pb-4 sm:px-4">
      {notice}
      <section id="office-panel-calls" hidden={section !== "calls"} aria-labelledby="call-h" className="my-3 rounded-xl border border-border bg-background/50 p-3">
        <h3 id="call-h" className="mb-2 text-base">Chamada da sala</h3>
        {calls}
      </section>
      <div id="office-panel-rooms" hidden={section !== "rooms"}>
      <h3 className="mt-4 text-base">Áreas</h3>
      <ul className="mt-2 space-y-2">
        {officeV1.rooms.map((r) => {
          const here = currentRoom === r.key;
          return (
            <li key={r.key} className={`rounded-xl border bg-background/50 p-3 ${here ? "border-primary/60" : "border-border"}`}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <div className="min-w-0">
                  <p className="font-medium">
                    {r.name}
                    {here && <span className="ml-2 text-xs font-normal text-muted-foreground">(você está aqui)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">{descriptions[r.key]}</p>
                </div>
                <Button variant="outline" size="sm" className="min-h-9 shrink-0 rounded-full" disabled={here} onClick={() => teleportToRoom(r.key)} aria-label={`Ir para ${r.name}`}>
                  Ir
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {scene.desks && <details className="mt-5">
        <summary className="cursor-pointer font-heading text-base font-semibold">Postos de trabalho · {scene.desks.length}</summary>
        <p className="mt-1 text-xs text-muted-foreground">Postos visuais não alteram vagas contratadas.</p>
        {officeV1.rooms.filter((r) => scene.desks?.some((d) => d.sectorKey === r.key)).map((r) => <section key={r.key} className="mt-3">
          <h4 className="text-sm">{r.name}</h4>
          <ul className="mt-2 grid grid-cols-2 gap-2">
            {scene.desks?.filter((d) => d.sectorKey === r.key).map((d) => <li key={d.key}><Button variant="outline" size="sm" className="w-full" aria-label={`Ir para ${r.name}, posto ${d.number}`} onClick={() => arriveAt(d.arrival)}>Posto {String(d.number).padStart(2, "0")}{r.key === "projects" ? ` · G${d.group}` : ""}</Button></li>)}
          </ul>
        </section>)}
      </details>}

      <h3 className="mt-5 text-base">Estações</h3>
      <ul className="mt-2 space-y-2">
        {officeV1.workstations.map((w) => (
          <li key={w.key} className="rounded-md border border-border p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <div className="min-w-0">
                <p className="font-medium">{w.label}</p>
                <p className="text-xs text-muted-foreground">
                  {w.kind === "agent" ? `Agente de IA · ${w.key === "agent-projects" ? "Disponível" : agentConnectionLabel.not_connected}` : "Informação local"}
                  {nearby === w.key ? " · perto de você" : ""}
                </p>
              </div>
              <Button variant="outline" size="sm" className="shrink-0" onClick={(e) => onOpenStation(w.key, e.currentTarget)} aria-label={`Abrir ${w.label}`}>
                Abrir
              </Button>
            </div>
          </li>
        ))}
      </ul>
      </div>
      <div id="office-panel-people" hidden={section !== "people"}><PeopleList /></div>
      <div id="office-panel-chat" hidden={section !== "chat"}>{chat}</div>
      </div>
    </aside>
  );
}

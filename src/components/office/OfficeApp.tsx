import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { Component, Suspense, lazy, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { agentConnectionLabel, presenceStatusLabel } from "@/domain/labels";
import type { PresenceStatus } from "@/domain/types";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import {
  getActiveWorkspaceId,
  membersQuery,
  roleLabel,
  setActiveWorkspaceId,
  workspaceContextQuery,
  type WorkspaceContext,
} from "@/modules/organizations/workspaces";
import { isBlocked } from "@/modules/spaces/navigation";
import { officeV1, roomDescriptions } from "@/modules/spaces/office-v1";

import { appearancePresets, defaultAppearanceKey } from "./appearances";
import { MOVE_KEYS, avatarState } from "./avatar-state";
import { CallPanel } from "./CallPanel";
import { ProjectsAgentPanel } from "./ProjectsAgentPanel";
import { OfficeChat } from "./OfficeChat";
import { remoteLabelEls, remotes } from "./remote-state";
import { stationDetails } from "./station-content";
import { useOfficeRealtime } from "./use-office-realtime";
import { ZOOM_DEFAULT, clampZoom, getOfficeState, hydrateOfficeState, setOfficeState, useOffice, type ConnectionState, type Quality } from "./store";

const OfficeScene = lazy(() => import("./OfficeScene"));

const btn =
  "inline-flex items-center justify-center rounded-md border border-border bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground transition-colors hover:border-primary disabled:opacity-50";
const btnPrimary =
  "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90";
const field = "rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground";

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
}

function stationLabel(key: string) {
  return officeV1.workstations.find((w) => w.key === key)?.label ?? key;
}
function roomName(key: string | null) {
  return officeV1.rooms.find((r) => r.key === key)?.name ?? "Corredor";
}

function teleportToRoom(key: string) {
  const room = officeV1.rooms.find((r) => r.key === key);
  if (!room) return;
  avatarState.position = { ...room.spawn };
  setOfficeState({ currentRoom: key, recenterTick: getOfficeState().recenterTick + 1 });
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
  const profileQ = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("display_name, appearance_key").eq("id", userId).single();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    if (!profileQ.data) return;
    const preset = appearancePresets.find((p) => p.key === profileQ.data.appearance_key) ?? appearancePresets[0]!;
    setOfficeState({ profile: { displayName: profileQ.data.display_name, appearanceKey: preset.key, appearance: preset.appearance } });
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
  if (!hydrated || !ctx.data || !profile) {
    return (
      <p role="status" className="p-6 text-muted-foreground">
        {profileQ.isError ? friendlyError(profileQ.error) : "Carregando…"}
      </p>
    );
  }
  return <OfficeShell ctx={ctx.data} userId={userId} />;
}

function Header({ children, ctx }: { children?: ReactNode; ctx?: WorkspaceContext }) {
  const connection = useOffice((s) => s.connection);
  return (
    <header className="border-b border-border">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
        <p className="min-w-0 truncate">
          <Link to="/" className="font-heading font-semibold">
            Imersão Workspace
          </Link>
          <span className="text-muted-foreground"> · {ctx ? ctx.name : "Escritório"}</span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {children}
          {ctx && (
            <span role="status" className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {connectionLabel[connection]}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

function EntryForm({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const current = useOffice((s) => s.profile);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(current?.displayName ?? "");
  const [appearanceKey, setAppearanceKey] = useState(current?.appearanceKey ?? defaultAppearanceKey);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const displayName = name.trim();
    if (displayName.length < 1 || displayName.length > 40) {
      setError("Informe um nome com 1 a 40 caracteres.");
      return;
    }
    const preset = appearancePresets.find((p) => p.key === appearanceKey) ?? appearancePresets[0]!;
    setSaving(true);
    const { error: err } = await supabase.from("profiles").update({ display_name: displayName, appearance_key: preset.key }).eq("id", userId);
    setSaving(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    void qc.invalidateQueries({ queryKey: ["members"] });
    void qc.invalidateQueries({ queryKey: ["profile", userId] });
    setOfficeState({
      profile: { displayName, appearanceKey: preset.key, appearance: preset.appearance },
      recenterTick: getOfficeState().recenterTick + 1,
    });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-12">
        <h1 className="text-3xl">{current ? "Editar avatar" : "Entrar no escritório"}</h1>
        <p className="mt-2 text-muted-foreground">
          Seu nome e aparência ficam salvos na sua conta e aparecem para as pessoas da sua organização.
        </p>
        <form onSubmit={submit} className="mt-8 space-y-6" noValidate>
          <div>
            <label htmlFor="display-name" className="block font-medium">
              Seu nome
            </label>
            <input
              id="display-name"
              className={`${field} mt-2 w-full`}
              value={name}
              maxLength={40}
              autoComplete="nickname"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "name-error" : undefined}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            {error && (
              <p id="name-error" className="mt-2 text-sm text-primary">
                {error}
              </p>
            )}
          </div>
          <fieldset>
            <legend className="font-medium">Aparência</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {appearancePresets.map((p) => (
                <label
                  key={p.key}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 ${appearanceKey === p.key ? "border-primary" : "border-border"}`}
                >
                  <input type="radio" name="appearance" value={p.key} checked={appearanceKey === p.key} onChange={() => setAppearanceKey(p.key)} className="accent-primary" />
                  <span aria-hidden="true" className="size-4 shrink-0 rounded-full border border-border" style={{ backgroundColor: p.appearance.bodyColor }} />
                  <span>{p.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-3">
            <button type="submit" className={btnPrimary} disabled={saving}>
              {current ? "Salvar" : "Entrar no escritório"}
            </button>
            {current && (
              <button type="button" className={btn} onClick={() => setOfficeState({ profile: { ...current } })}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}

function OfficeShell({ ctx, userId }: { ctx: WorkspaceContext; userId: string }) {
  const qc = useQueryClient();
  const members = useQuery(membersQuery(ctx.workspaceId));
  const lastUnknownRefetch = useRef(0);
  useOfficeRealtime({
    workspaceId: ctx.workspaceId,
    userId,
    members: members.data,
    onUnknownMember: () => {
      const now = Date.now();
      if (now - lastUnknownRefetch.current < 10_000) return;
      lastUnknownRefetch.current = now;
      void qc.invalidateQueries({ queryKey: ["members", ctx.workspaceId] });
    },
    onReconnect: () => void qc.invalidateQueries({ queryKey: ["workspace-context", ctx.workspaceId] }),
  });
  const [editing, setEditing] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [sceneEnabled, setSceneEnabled] = useState(true);
  const [sceneError, setSceneError] = useState<null | "crash" | "context">(null);
  const [sceneKey, setSceneKey] = useState(0);
  const sceneReady = useOffice((s) => s.sceneReady);
  const openStation = useOffice((s) => s.openStation);
  const sceneWrapRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => setWebgl(hasWebGL()), []);

  // Keyboard: movement + shortcuts, never while typing.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const s = getOfficeState();
      if (e.key === "Escape" && s.openStation) {
        closeStation();
        return;
      }
      if (s.openStation) return;
      if (MOVE_KEYS[e.code]) {
        avatarState.keys.add(e.code);
        if (e.code.startsWith("Arrow")) e.preventDefault();
        return;
      }
      if (e.code === "KeyE" && s.nearbyStation) {
        openerRef.current = document.activeElement as HTMLElement | null;
        setOfficeState({ openStation: s.nearbyStation });
      } else if (e.key === "+" || e.key === "=") setOfficeState({ zoom: clampZoom(s.zoom * 1.15) });
      else if (e.key === "-") setOfficeState({ zoom: clampZoom(s.zoom / 1.15) });
      else if (e.code === "KeyC") recenter();
    };
    const up = (e: KeyboardEvent) => avatarState.keys.delete(e.code);
    const clear = () => avatarState.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    const onFocus = (e: FocusEvent) => {
      if (isTypingTarget(e.target)) clear();
    };
    document.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("focusin", onFocus);
    };
  }, []);

  // Wheel zoom on the scene (non-passive so the page does not scroll).
  useEffect(() => {
    const el = sceneWrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      setOfficeState({ zoom: clampZoom(getOfficeState().zoom * Math.exp(-dy * 0.0015)) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [webgl, sceneEnabled, sceneError]);

  useEffect(() => {
    if (openStation) avatarState.keys.clear();
  }, [openStation]);

  function closeStation() {
    setOfficeState({ openStation: null });
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener && document.contains(opener)) opener.focus();
  }

  function recenter() {
    const s = getOfficeState();
    setOfficeState({ zoom: ZOOM_DEFAULT, recenterTick: s.recenterTick + 1 });
  }

  if (editing) {
    return <EditAvatar userId={userId} onDone={() => setEditing(false)} />;
  }

  const showScene = webgl === true && sceneEnabled && !sceneError;

  return (
    <div className="flex h-dvh flex-col">
      <Header ctx={ctx}>
        <Link to="/organizacoes" className={`${btn} hidden sm:inline-flex`}>
          Organizações
        </Link>
        <button type="button" className={`${btn} hidden sm:inline-flex`} onClick={() => setEditing(true)}>
          Editar avatar
        </button>
      </Header>
      <Toolbar onRecenter={recenter} sceneEnabled={sceneEnabled} onToggleScene={() => setSceneEnabled((v) => !v)} showSceneToggle={webgl === true} onEdit={() => setEditing(true)} />
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,45dvh)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1">
        <section aria-label="Escritório 3D" className={`relative min-h-0 border-b border-border lg:border-b-0 lg:border-r ${showScene || webgl === null ? "" : "hidden lg:block"}`}>
          {webgl === false && (
            <SceneNotice title="3D indisponível neste navegador">
              Seu navegador ou dispositivo não oferece WebGL. Use o modo direto ao lado: todas as ações estão disponíveis por lá.
            </SceneNotice>
          )}
          {webgl && !sceneEnabled && <SceneNotice title="Cena 3D desativada">Você está usando somente o modo direto.</SceneNotice>}
          {webgl && sceneEnabled && sceneError && (
            <SceneNotice title={sceneError === "context" ? "A cena 3D foi interrompida" : "A cena 3D não pôde ser exibida"}>
              O modo direto continua funcionando.
              <button
                type="button"
                className={`${btn} mt-3`}
                onClick={() => {
                  setOfficeState({ sceneReady: false });
                  setSceneError(null);
                  setSceneKey((k) => k + 1);
                }}
              >
                Tentar novamente
              </button>
            </SceneNotice>
          )}
          {showScene && (
            <div ref={sceneWrapRef} className="absolute inset-0" data-scene-ready={sceneReady ? "true" : undefined} style={{ touchAction: "none" }}>
              <SceneBoundary key={sceneKey} onError={() => setSceneError("crash")}>
                <Suspense fallback={<SceneNotice title="Carregando escritório 3D…">Isso pode levar alguns segundos em conexões lentas.</SceneNotice>}>
                  <OfficeScene onContextLost={() => setSceneError("context")} />
                </Suspense>
              </SceneBoundary>
              {!sceneReady && (
                <p role="status" className="absolute left-3 top-3 rounded-md bg-background/90 px-2 py-1 text-xs">
                  Carregando escritório 3D…
                </p>
              )}
              <AvatarLabel />
              <RemoteLabels />
              <HudOverlay />
            </div>
          )}
        </section>
        <DirectMode
          chat={<OfficeChat channelId={ctx.officeChannelId} userId={userId} members={members.data} timeZone={ctx.timeZone} />}
          role={ctx.role}
          agent={<ProjectsAgentPanel workspaceId={ctx.workspaceId} userId={userId} role={ctx.role} timeZone={ctx.timeZone} />}
          calls={<CallPanel workspaceId={ctx.workspaceId} role={ctx.role} defaultRoomKey="meeting" />}
          onOpenStation={(key, opener) => {
          openerRef.current = opener;
          setOfficeState({ openStation: key });
        }} onCloseStation={closeStation} />
      </div>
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
      className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-md bg-background/90 px-2 py-1 text-xs font-medium text-foreground"
    >
      {profile?.displayName} · {presenceStatusLabel[status]}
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
            {p.displayName} · {presenceStatusLabel[p.status]}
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
    <div className="pointer-events-none absolute bottom-3 left-3 flex flex-col items-start gap-1 text-xs">
      <p className="rounded-md bg-background/90 px-2 py-1">
        Área: <strong>{roomName(room)}</strong>
      </p>
      {nearby && (
        <p className="rounded-md bg-background/90 px-2 py-1">
          Perto: <strong>{stationLabel(nearby)}</strong> — tecle E para abrir
        </p>
      )}
      <p className="hidden rounded-md bg-background/90 px-2 py-1 text-muted-foreground sm:block">WASD/setas andar · E abrir · +/− zoom · C recentralizar</p>
      {showPerf && <p className="rounded-md bg-background/90 px-2 py-1">Medido agora: {fps ?? "…"} quadros/s</p>}
    </div>
  );
}

function Toolbar({
  onRecenter,
  sceneEnabled,
  onToggleScene,
  showSceneToggle,
  onEdit,
}: {
  onRecenter: () => void;
  sceneEnabled: boolean;
  onToggleScene: () => void;
  showSceneToggle: boolean;
  onEdit: () => void;
}) {
  const status = useOffice((s) => s.status);
  const zoom = useOffice((s) => s.zoom);
  const reducedMotion = useOffice((s) => s.reducedMotion);
  const quality = useOffice((s) => s.quality);
  const showPerf = useOffice((s) => s.showPerf);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2 text-sm">
      <label className="flex items-center gap-2">
        Status
        <select className={field} value={status} onChange={(e) => setOfficeState({ status: e.target.value as PresenceStatus })}>
          {(Object.keys(presenceStatusLabel) as PresenceStatus[]).map((k) => (
            <option key={k} value={k}>
              {presenceStatusLabel[k]}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-1" role="group" aria-label="Câmera">
        <button type="button" className={btn} onClick={() => setOfficeState({ zoom: clampZoom(zoom * 1.15) })} aria-label="Aproximar">
          +
        </button>
        <button type="button" className={btn} onClick={() => setOfficeState({ zoom: clampZoom(zoom / 1.15) })} aria-label="Afastar">
          −
        </button>
        <button type="button" className={btn} onClick={onRecenter}>
          Recentralizar
        </button>
      </div>
      <details className="relative">
        <summary className={`${btn} cursor-pointer list-none`}>Preferências</summary>
        <div className="absolute left-0 z-30 mt-2 w-64 space-y-3 rounded-md border border-border bg-popover p-3 shadow-lg">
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
          {showSceneToggle && (
            <button type="button" className={`${btn} w-full`} onClick={onToggleScene}>
              {sceneEnabled ? "Desativar cena 3D" : "Ativar cena 3D"}
            </button>
          )}
          <button type="button" className={`${btn} w-full sm:hidden`} onClick={onEdit}>
            Editar avatar
          </button>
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
    if (!isBlocked(officeV1, p)) {
      avatarState.position = p;
      setOfficeState({ recenterTick: getOfficeState().recenterTick + 1 });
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

function DirectMode({
  onOpenStation,
  onCloseStation,
  chat,
  calls,
  agent,
  role,
}: {
  onOpenStation: (key: string, opener: HTMLElement) => void;
  onCloseStation: () => void;
  chat: ReactNode;
  calls: ReactNode;
  agent: ReactNode;
  role: WorkspaceContext["role"];
}) {
  const currentRoom = useOffice((s) => s.currentRoom);
  const openStation = useOffice((s) => s.openStation);
  const nearby = useOffice((s) => s.nearbyStation);
  return (
    <aside aria-label="Modo direto" className="min-h-0 overflow-y-auto p-4">
      <p className="sr-only" aria-live="polite">
        Você está em: {roomName(currentRoom)}
      </p>
      {openStation && <StationPanel stationKey={openStation} onClose={onCloseStation} agent={agent} />}
      <h2 className="text-lg">Modo direto</h2>
      <p className="mt-1 text-sm text-muted-foreground">Todas as ações do mapa, sem precisar andar. Seu papel: {roleLabel[role]}.</p>
      <PeopleList />
      <section aria-labelledby="call-h" className="mt-5">
        <h3 id="call-h" className="text-base">Chamada da sala</h3>
        <p className="mb-2 text-xs text-muted-foreground">Chamada explícita por sala, sem áudio por proximidade. Sem gravação ou transcrição.</p>
        {calls}
      </section>
      {chat}

      <h3 className="mt-5 text-base">Áreas</h3>
      <ul className="mt-2 space-y-2">
        {officeV1.rooms.map((r) => {
          const here = currentRoom === r.key;
          return (
            <li key={r.key} className={`rounded-md border p-3 ${here ? "border-primary" : "border-border"}`}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <div className="min-w-0">
                  <p className="font-medium">
                    {r.name}
                    {here && <span className="ml-2 text-xs font-normal text-muted-foreground">(você está aqui)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">{roomDescriptions[r.key]}</p>
                </div>
                <button type="button" className={`${btn} shrink-0`} disabled={here} onClick={() => teleportToRoom(r.key)} aria-label={`Ir para ${r.name}`}>
                  Ir
                </button>
              </div>
            </li>
          );
        })}
      </ul>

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
              <button type="button" className={`${btn} shrink-0`} onClick={(e) => onOpenStation(w.key, e.currentTarget)} aria-label={`Abrir ${w.label}`}>
                Abrir
              </button>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function StationPanel({ stationKey, onClose, agent }: { stationKey: string; onClose: () => void; agent: ReactNode }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), [stationKey]);
  const d = stationDetails(stationKey);
  return (
    <section role="region" aria-labelledby="station-title" className="mb-6 rounded-lg border border-primary bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <h2 id="station-title" ref={headingRef} tabIndex={-1} className="min-w-0 text-lg">
          {stationLabel(stationKey)}
        </h2>
        <button type="button" className={`${btn} shrink-0`} onClick={onClose}>
          Fechar
        </button>
      </div>
      {d.state && <p className="mt-2 inline-block rounded-md bg-secondary px-2 py-0.5 text-xs font-medium">{d.state}</p>}
      <p className="mt-2 text-sm">{d.summary}</p>
      <p className="mt-2 text-sm text-muted-foreground">{d.detail}</p>
      {stationKey === "agent-projects" && agent}
    </section>
  );
}

function EditAvatar({ onDone, userId }: { onDone: () => void; userId: string }) {
  const profile = useOffice((s) => s.profile);
  const first = useRef(profile);
  useEffect(() => {
    if (profile !== first.current) onDone();
  }, [profile, onDone]);
  return <EntryForm userId={userId} />;
}

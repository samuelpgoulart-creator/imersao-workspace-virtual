import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalVideoTrack, Participant, Room, Track } from "livekit-client";

import type { OrganizationRole } from "@/domain/types";
import { checkOfficeCallAccess, releaseOfficeCall, getCallSetupStatus, requestCallToken } from "@/lib/calls.functions";
import { requestLessonCallToken } from "@/lib/teaching.functions";
import { canShareScreen } from "@/modules/media/call-policy";
import { Button } from "@/components/ui/button";
import { accessIsFresh, CALL_HEARTBEAT_MS, initialCallDevices } from "@/modules/media/pilot";
import { officeV1 } from "@/modules/spaces/office-v1";

type Phase = "idle" | "preview" | "connecting" | "connected" | "reconnecting";

function describeMediaError(e: unknown): string {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Permissão negada para câmera/microfone. Libere o acesso nas configurações do navegador e tente de novo.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Dispositivo não encontrado. Verifique se está conectado.";
  if (name === "NotReadableError") return "O dispositivo está em uso por outro aplicativo.";
  return "Não foi possível acessar o dispositivo.";
}

const reasonText: Record<string, string> = {
  not_configured: "Chamadas com configuração pendente.",
  no_access: "Você não tem mais acesso a esta organização.",
  invalid_room: "Sala inválida.",
  session: "Sua sessão expirou. Entre novamente.",
  booth_occupied: "A cabine já tem um ocupante do escritório. Combine a troca e aguarde a saída.",
  booth_host_absent: "Aguarde o ocupante do escritório entrar na cabine.",
  booth_lease_expired: "A ocupação da cabine expirou. Entre novamente.",
  lesson_not_open: "A aula não está aberta.",
  lesson_not_live: "A aula ainda não começou ao vivo. Aguarde o professor.",
  not_admitted: "Aguarde a admissão pelo professor na sala de espera.",
  wrong_room: "Você foi movido para outra sala. Reconectando ao destino…",
  no_group: "Este grupo foi encerrado.",
};

function TrackView({ track, muted }: { track: Track; muted?: boolean }) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  if (track.kind === "audio") return <audio ref={ref} autoPlay muted={muted} />;
  return <video ref={ref} autoPlay playsInline muted className="h-full w-full rounded-md bg-muted object-contain" />;
}

interface Tile {
  key: string;
  name: string;
  isLocal: boolean;
  video?: Track;
  screen?: Track;
  audio?: Track;
  micOn: boolean;
  camOn: boolean;
  speaking: boolean;
}

function collectTiles(room: Room): Tile[] {
  const parts: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
  return parts.map((p) => {
    const t: Tile = { key: p.identity, name: p.name || "Pessoa", isLocal: p === room.localParticipant, micOn: p.isMicrophoneEnabled, camOn: p.isCameraEnabled, speaking: p.isSpeaking };
    for (const pub of p.trackPublications.values()) {
      const tr = pub.track;
      if (!tr || pub.isMuted) continue;
      if (pub.source === "camera") t.video = tr;
      else if (pub.source === "screen_share") t.screen = tr;
      else if (pub.source === "microphone" && !t.isLocal) t.audio = tr;
    }
    return t;
  });
}

/** Optional lesson mode: one server-derived room per lesson, token checked against class role and admission. */
export interface LessonCall {
  lessonId: string;
  title: string;
  canShare: boolean;
  /** null = plenary; otherwise the group room (authorized on the server). */
  groupId?: string | null;
  /** Connect immediately (mic/camera off) — used after a group transfer. */
  autoJoin?: boolean;
}

interface CallPanelProps {
  workspaceId: string;
  role: OrganizationRole;
  defaultRoomKey: string;
  lesson?: LessonCall;
  roomOptions?: readonly { key: string; name: string }[];
  /** Office-only: successful authorization/connection precedes visual arrival. */
  onConnected?: (roomKey: string) => boolean;
  onActiveChange?: (active: boolean) => void;
  onExpandedChange?: (expanded: boolean) => void;
}

export function CallPanel({ workspaceId, role, defaultRoomKey, lesson, roomOptions = officeV1.rooms, onConnected, onActiveChange, onExpandedChange }: CallPanelProps) {
  const statusFn = useServerFn(getCallSetupStatus);
  const officeTokenFn = useServerFn(requestCallToken);
  const checkAccessFn = useServerFn(checkOfficeCallAccess);
  const releaseFn = useServerFn(releaseOfficeCall);
  const lessonTokenFn = useServerFn(requestLessonCallToken);
  const tokenFn = (a: { data: { workspaceId: string; roomKey: string; sessionId: string } }) =>
    lesson ? lessonTokenFn({ data: { lessonId: lesson.lessonId, groupId: lesson.groupId ?? null } }) : officeTokenFn(a);
  const setup = useQuery({ queryKey: ["call-setup"], queryFn: () => statusFn(), staleTime: 60_000 });

  const validDefault = roomOptions.some((r) => r.key === defaultRoomKey) ? defaultRoomKey : "";
  const [roomKey, setRoomKey] = useState(validDefault);
  const chosenRoom = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const expandButton = useRef<HTMLButtonElement>(null);
  const callHeading = useRef<HTMLHeadingElement>(null);
  // Refs keep UI callbacks current without restarting a connection or heartbeat.
  const callbacks = useRef({ onConnected, onActiveChange, onExpandedChange });
  callbacks.current = { onConnected, onActiveChange, onExpandedChange };
  const [phase, setPhase] = useState<Phase>("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [devices, setDevices] = useState<{ audio: MediaDeviceInfo[]; video: MediaDeviceInfo[] }>({ audio: [], video: [] });
  const [micId, setMicId] = useState("");
  const [camId, setCamId] = useState("");
  const [previewCam, setPreviewCam] = useState<LocalVideoTrack | null>(null);
  const [wantMic, setWantMic] = useState(initialCallDevices().microphone);
  const [wantCam, setWantCam] = useState(initialCallDevices().camera);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [sharing, setSharing] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const previewRef = useRef<LocalVideoTrack | null>(null);
  const sessionRef = useRef<string>("");
  const generation = useRef(0);
  const [authorizedRole, setAuthorizedRole] = useState(role);
  const heartbeatRef = useRef(checkAccessFn);
  heartbeatRef.current = checkAccessFn;
  const releaseRef = useRef(releaseFn);
  releaseRef.current = releaseFn;
  const officeModeRef = useRef(!lesson);
  officeModeRef.current = !lesson;

  useEffect(() => {
    if (phase === "idle" && !chosenRoom.current && !lesson) setRoomKey(validDefault);
  }, [validDefault, phase, lesson]);
  useEffect(() => {
    callbacks.current.onActiveChange?.(phase !== "idle");
  }, [phase]);
  useEffect(() => {
    callbacks.current.onExpandedChange?.(expanded);
    if (expanded) callHeading.current?.focus({ preventScroll: true });
  }, [expanded]);
  useEffect(() => () => {
    callbacks.current.onActiveChange?.(false);
    callbacks.current.onExpandedChange?.(false);
  }, []);

  useEffect(() => {
    void import("livekit-client").then((lk) => setSupported(lk.isBrowserSupported()));
  }, []);

  const stopPreview = useCallback(() => {
    previewRef.current?.stop();
    previewRef.current = null;
    setPreviewCam(null);
  }, []);

  const leave = useCallback(async (note?: string) => {
    generation.current += 1;
    const room = roomRef.current;
    roomRef.current = null;
    if (room) await room.disconnect(true).catch(() => undefined); // stops and releases all local tracks
    if (officeModeRef.current && sessionRef.current) void releaseRef.current({ data: { workspaceId, sessionId: sessionRef.current } }).catch(() => undefined);
    stopPreview();
    setTiles([]);
    setSharing(false);
    setPhase("idle");
    chosenRoom.current = false;
    setExpanded(false);
    setWantMic(false);
    setWantCam(false);
    if (note) setMsg(note);
  }, [stopPreview, workspaceId]);

  // Leaving the office (or losing access, which unmounts this panel) releases devices.
  useEffect(() => () => {
    generation.current += 1;
    void roomRef.current?.disconnect(true);
    if (officeModeRef.current && sessionRef.current) void releaseRef.current({ data: { workspaceId, sessionId: sessionRef.current } }).catch(() => undefined);
    previewRef.current?.stop();
  }, [workspaceId]);

  useEffect(() => {
    if (phase !== "connecting") return;
    const timer = window.setTimeout(() => void leave("A conexão demorou demais. Tente novamente ou verifique sua rede."), 25_000);
    return () => window.clearTimeout(timer);
  }, [phase, leave]);

  // Revalidate active office calls independently of the visual office presence.
  useEffect(() => {
    if (lesson || (phase !== "connected" && phase !== "reconnecting")) return;
    let cancelled = false;
    let checking = false;
    let verifiedAt = Date.now();
    const verify = async () => {
      if (cancelled) return;
      if (!accessIsFresh(verifiedAt, Date.now())) {
        void leave("A chamada foi encerrada porque não foi possível confirmar seu acesso. Entre novamente.");
        return;
      }
      if (checking) return;
      checking = true;
      try {
        const result = await heartbeatRef.current({ data: { workspaceId, roomKey, sessionId: sessionRef.current } });
        if (cancelled) return;
        if (!result.ok) { void leave(reasonText[result.reason]); return; }
        verifiedAt = Date.now();
        setAuthorizedRole(result.role);
      } catch { /* Deadline below fails closed, including a request that never resolves. */ }
      finally { checking = false; }
    };
    void verify();
    const timer = window.setInterval(() => void verify(), CALL_HEARTBEAT_MS);
    const deadline = window.setInterval(() => {
      if (!accessIsFresh(verifiedAt, Date.now())) void leave("Sem confirmação de acesso. A chamada foi encerrada; tente entrar novamente.");
    }, 1000);
    window.addEventListener("online", verify);
    return () => { cancelled = true; window.clearInterval(timer); window.clearInterval(deadline); window.removeEventListener("online", verify); };
  }, [phase === "connected" || phase === "reconnecting", workspaceId, roomKey, lesson?.lessonId, leave]);

  // After a transfer the parent remounts this panel with the new destination: connect with devices off.
  const autoJoined = useRef(false);
  useEffect(() => {
    if (!lesson?.autoJoin || autoJoined.current || supported !== true || setup.data?.configured !== true) return;
    autoJoined.current = true;
    void join();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supported, setup.data?.configured]);

  const loadDevices = async () => {
    const lk = await import("livekit-client");
    const [audio, video] = await Promise.all([lk.Room.getLocalDevices("audioinput", false), lk.Room.getLocalDevices("videoinput", false)]);
    setDevices({ audio, video });
  };

  const openPreview = async () => {
    if (!lesson && !roomOptions.some((r) => r.key === roomKey)) return;
    callbacks.current.onActiveChange?.(true);
    if (!lesson) setExpanded(true);
    setMsg(null);
    setPhase("preview");
    setWantMic(false);
    setWantCam(false);
    stopPreview();
    try {
      await loadDevices();
    } catch (e) {
      setMsg(describeMediaError(e));
    }
  };

  const togglePreviewCam = async () => {
    setMsg(null);
    if (previewRef.current) {
      stopPreview();
      setWantCam(false);
      return;
    }
    try {
      const lk = await import("livekit-client");
      const attempt = generation.current;
      const t = await lk.createLocalVideoTrack(camId ? { deviceId: camId } : {});
      if (attempt !== generation.current) { t.stop(); return; }
      previewRef.current = t;
      setPreviewCam(t);
      setWantCam(true);
      await loadDevices(); // labels become available after permission
    } catch (e) {
      setMsg(describeMediaError(e));
    }
  };

  const join = async () => {
    setMsg(null);
    setPhase("connecting");
    const attempt = ++generation.current;
    const attemptSession = crypto.randomUUID();
    sessionRef.current = attemptSession;
    const res = await tokenFn({ data: { workspaceId, roomKey, sessionId: attemptSession } }).catch(() => null);
    if (attempt !== generation.current) {
      if (!lesson) void releaseRef.current({ data: { workspaceId, sessionId: attemptSession } }).catch(() => undefined);
      return;
    }
    if (!res || !res.ok) {
      setPhase("preview");
      setMsg(res ? reasonText[res.reason] ?? "Falha ao entrar." : "Falha de rede ao pedir acesso à chamada.");
      return;
    }
    const lk = await import("livekit-client");
    if (attempt !== generation.current) return;
    if ("role" in res) setAuthorizedRole(res.role);
    const room = new lk.Room({ adaptiveStream: true, dynacast: true, stopLocalTrackOnUnpublish: true });
    roomRef.current = room;
    const refresh = () => { if (roomRef.current === room) setTiles(collectTiles(room)); };
    room
      .on(lk.RoomEvent.ParticipantConnected, refresh)
      .on(lk.RoomEvent.ParticipantDisconnected, refresh)
      .on(lk.RoomEvent.TrackSubscribed, refresh)
      .on(lk.RoomEvent.TrackUnsubscribed, refresh)
      .on(lk.RoomEvent.TrackMuted, refresh)
      .on(lk.RoomEvent.TrackUnmuted, refresh)
      .on(lk.RoomEvent.LocalTrackPublished, refresh)
      .on(lk.RoomEvent.LocalTrackUnpublished, (pub) => {
        if (pub.source === lk.Track.Source.ScreenShare) setSharing(false);
        refresh();
      })
      .on(lk.RoomEvent.ActiveSpeakersChanged, refresh)
      .on(lk.RoomEvent.Reconnecting, () => { if (roomRef.current === room) setPhase("reconnecting"); })
      .on(lk.RoomEvent.Reconnected, () => {
        if (roomRef.current !== room) return;
        setPhase("connected");
        refresh();
      })
      .on(lk.RoomEvent.MediaDevicesError, (e) => setMsg(describeMediaError(e)))
      .on(lk.RoomEvent.Disconnected, (reason) => {
        if (roomRef.current !== room) return;
        const removed = reason === lk.DisconnectReason.PARTICIPANT_REMOVED;
        void leave(removed ? "Você foi removido da chamada por um administrador." : "Chamada encerrada (conexão perdida). Você pode entrar de novo.");
      });
    try {
      await room.connect(res.url, res.token, { autoSubscribe: true, websocketTimeout: 10_000, peerConnectionTimeout: 10_000 });
      if (attempt !== generation.current || roomRef.current !== room) { await room.disconnect(true); return; }
      stopPreview(); // release the preview device; the call opens its own track
      if (!lesson && callbacks.current.onConnected?.(roomKey) === false) {
        await leave("A sala não tem uma chegada válida nesta planta. A chamada foi encerrada; confira a planta antes de tentar novamente.");
        return;
      }
      setPhase("connected");
      if (micId) await room.switchActiveDevice("audioinput", micId).catch(() => undefined);
      if (camId) await room.switchActiveDevice("videoinput", camId).catch(() => undefined);
      if (attempt !== generation.current || roomRef.current !== room) return;
      if (wantMic) await room.localParticipant.setMicrophoneEnabled(true).catch((e: unknown) => setMsg(describeMediaError(e)));
      if (attempt !== generation.current || roomRef.current !== room) return;
      if (wantCam) await room.localParticipant.setCameraEnabled(true).catch((e: unknown) => setMsg(describeMediaError(e)));
      refresh();
    } catch {
      if (roomRef.current === room) roomRef.current = null;
      await room.disconnect(true);
      if (attempt !== generation.current) return;
      stopPreview();
      setWantMic(false);
      setWantCam(false);
      if (!lesson) void releaseRef.current({ data: { workspaceId, sessionId: sessionRef.current } }).catch(() => undefined);
      setPhase("preview");
      setMsg("Não foi possível conectar à chamada. Verifique sua rede e tente novamente.");
    }
  };

  const toggle = async (kind: "mic" | "cam" | "screen") => {
    const room = roomRef.current;
    if (!room || room.state !== "connected") return;
    setMsg(null);
    const lp = room.localParticipant;
    try {
      if (kind === "mic") await lp.setMicrophoneEnabled(!lp.isMicrophoneEnabled);
      if (kind === "cam") await lp.setCameraEnabled(!lp.isCameraEnabled);
      if (kind === "screen") {
        await lp.setScreenShareEnabled(!sharing);
        setSharing(!sharing);
      }
    } catch (e) {
      if (kind === "screen") setMsg("Compartilhamento de tela cancelado ou não permitido.");
      else setMsg(describeMediaError(e));
    }
    setTiles(collectTiles(room));
  };

  const roomName = lesson ? `Aula: ${lesson.title}` : roomOptions.find((r) => r.key === roomKey)?.name ?? roomKey;
  const me = tiles.find((t) => t.isLocal);

  if (setup.isPending) return <p role="status" className="text-sm text-muted-foreground">Verificando chamadas…</p>;
  if (setup.data && !setup.data.configured) {
    return (
      <div className="rounded-lg border border-dashed border-border p-3 text-sm">
        <p className="font-semibold">Chamadas: configuração pendente</p>
        <p className="mt-1 text-muted-foreground">O serviço de chamadas ainda não foi configurado. Escritório, presença e chat continuam funcionando.</p>
      </div>
    );
  }
  if (supported === false) {
    return <p role="alert" className="text-sm">Este navegador não suporta chamadas. Use uma versão recente do Chrome, Edge, Firefox ou Safari.</p>;
  }

  return (
    <div
      role={expanded ? "region" : undefined}
      aria-label={expanded ? "Chamada ampliada" : undefined}
      className={expanded ? "fixed inset-2 z-40 flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain rounded-lg border border-border bg-background p-4 shadow-2xl sm:inset-4" : "space-y-3 text-sm"}
      onKeyDown={(e) => {
        if (expanded && e.key === "Escape") {
          e.preventDefault(); e.stopPropagation(); setExpanded(false);
          expandButton.current?.focus({ preventScroll: true });
        }
      }}
    >
      {!lesson && phase !== "idle" && <div className="sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 bg-background pb-2">
        <h4 ref={callHeading} tabIndex={-1} className="font-semibold outline-none">Chamada · {roomName}</h4>
        <Button ref={expandButton} variant="outline" size="sm" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>{expanded ? "Voltar ao escritório" : "Ampliar chamada"}</Button>
      </div>}
      {phase === "idle" && (
        <div className="space-y-2">
          {lesson ? <p className="font-semibold">{roomName}</p> : <label className="block">
            <span className="text-muted-foreground">Sala da chamada</span>
            <select value={roomKey} onChange={(e) => { chosenRoom.current = true; setRoomKey(e.target.value); }} className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5">
              <option value="">Selecione uma sala</option>
              {roomOptions.map((r) => (
                <option key={r.key} value={r.key}>{r.name}</option>
              ))}
            </select>
          </label>}
          <Button type="button" disabled={supported !== true || (!lesson && !roomKey)} onClick={() => void openPreview()} className="rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground">
            Preparar chamada
          </Button>
        </div>
      )}

      {(phase === "preview" || phase === "connecting") && (
        <div className="space-y-2">
          <p className="font-semibold">Prévia — {roomName}</p>
          <div className="aspect-video w-full max-h-[40dvh] overflow-hidden rounded-md bg-muted">
            {previewCam ? <TrackView track={previewCam} muted /> : <p className="flex h-full items-center justify-center text-muted-foreground">Câmera desligada</p>}
          </div>
          <label className="block">
            <span className="text-muted-foreground">Microfone</span>
            <select value={micId} onChange={(e) => setMicId(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5">
              <option value="">Padrão do sistema</option>
              {devices.audio.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microfone ${i + 1}`}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-muted-foreground">Câmera</span>
            <select value={camId} onChange={(e) => { setCamId(e.target.value); if (previewRef.current) void previewRef.current.restartTrack({ deviceId: e.target.value }); }} className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5">
              <option value="">Padrão do sistema</option>
              {devices.video.map((d, i) => <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Câmera ${i + 1}`}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" type="button" aria-pressed={wantMic} onClick={() => setWantMic(!wantMic)} className="rounded-md border border-border px-3 py-1.5">
              Microfone ao entrar: {wantMic ? "ligado" : "desligado"}
            </Button>
            <Button variant="outline" type="button" aria-pressed={wantCam} onClick={() => void togglePreviewCam()} className="rounded-md border border-border px-3 py-1.5">
              Câmera: {wantCam ? "ligada" : "desligada"}
            </Button>
          </div>
          <div className="flex gap-2">
            <Button type="button" disabled={phase === "connecting"} onClick={() => void join()} className="rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground disabled:opacity-60">
              {phase === "connecting" ? "Entrando…" : "Entrar na chamada"}
            </Button>
            <Button variant="outline" type="button" onClick={() => void leave()} className="rounded-md border border-border px-3 py-1.5">Cancelar</Button>
          </div>
        </div>
      )}

      {(phase === "connected" || phase === "reconnecting") && (
        <div className={expanded ? "flex min-h-0 flex-1 flex-col gap-3" : "space-y-2"}>
          <p className="font-semibold">
            Em chamada — {roomName} · {tiles.length} {tiles.length === 1 ? "pessoa" : "pessoas"}
          </p>
          {phase === "reconnecting" && <p role="status" className="rounded-md border border-border px-2 py-1">Reconectando… a rede está instável.</p>}
          <ul className={expanded ? "grid min-h-0 flex-1 auto-rows-min gap-3 overflow-y-auto" : "grid gap-2"}
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))" }} aria-label="Participantes da chamada">
            {tiles.map((t) => (
              <li key={t.key} style={t.screen ? { gridColumn: "1 / -1" } : undefined} className={`min-w-0 overflow-hidden rounded-md border ${t.speaking ? "border-primary" : "border-border"}`}>
                <div className={`${expanded ? "max-h-[calc(100dvh-17rem)] min-h-36" : ""} aspect-video w-full bg-muted`}>
                  {t.screen ? <TrackView track={t.screen} /> : t.video ? <TrackView track={t.video} /> : <p className="flex h-full items-center justify-center text-muted-foreground">Sem vídeo</p>}
                </div>
                {t.audio && <TrackView track={t.audio} />}
                <p className="px-2 py-1 text-xs">
                  {t.name}{t.isLocal ? " (você)" : ""} · Mic {t.micOn ? "ligado" : "desligado"} · Câmera {t.camOn ? "ligada" : "desligada"}
                  {t.screen ? " · Compartilhando tela" : ""}{t.speaking ? " · Falando" : ""}
                </p>
              </li>
            ))}
          </ul>
          <div className="sticky bottom-0 flex shrink-0 flex-wrap gap-2 bg-background py-2">
            <Button variant="outline" type="button" aria-pressed={me?.micOn ?? false} onClick={() => void toggle("mic")} className="rounded-md border border-border px-3 py-1.5">
              {me?.micOn ? "Desligar microfone" : "Ligar microfone"}
            </Button>
            <Button variant="outline" type="button" aria-pressed={me?.camOn ?? false} onClick={() => void toggle("cam")} className="rounded-md border border-border px-3 py-1.5">
              {me?.camOn ? "Desligar câmera" : "Ligar câmera"}
            </Button>
            {(lesson ? lesson.canShare : canShareScreen(authorizedRole)) && (
              <Button variant="outline" type="button" aria-pressed={sharing} onClick={() => void toggle("screen")} className="rounded-md border border-border px-3 py-1.5">
                {sharing ? "Parar compartilhamento" : "Compartilhar tela"}
              </Button>
            )}
            <Button variant="destructive" type="button" onClick={() => void leave("Você saiu da chamada. Câmera e microfone liberados.")} className="rounded-md bg-destructive px-3 py-1.5 font-semibold text-destructive-foreground">
              Sair da chamada
            </Button>
          </div>
        </div>
      )}

      {msg && <p role="status" className="text-muted-foreground">{msg}</p>}
    </div>
  );
}

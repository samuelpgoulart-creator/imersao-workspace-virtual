import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import type { Member } from "@/modules/organizations/workspaces";
import { POSITION_EVENT, acceptPositionEvent, presenceIsFresh, presenceMetaSchema, shouldSend, type PresenceMeta } from "@/modules/presence/position";

import { avatarState } from "./avatar-state";
import { remotes, upsertRemoteTarget } from "./remote-state";
import { getOfficeState, setOfficeState, useOffice, type OnlinePerson } from "./store";

function randomSessionId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 16);
}

/**
 * Presence (who is online) + Broadcast (ephemeral positions) on the private topic ws:<id>:office.
 * Joining is authorized by the backend (realtime.messages policies → membership).
 * Payload identities are only shown when they match a current member AND that tab's presence entry.
 */
export function useOfficeRealtime(opts: {
  workspaceId: string;
  userId: string;
  members: Member[] | undefined;
  onUnknownMember: () => void;
  onReconnect: () => void;
  onProfileChange: () => void;
}) {
  const { workspaceId, userId } = opts;
  const membersRef = useRef<Map<string, Member>>(new Map());
  const cbRef = useRef(opts);
  cbRef.current = opts;
  const channelRef = useRef<RealtimeChannel | null>(null);
  const metaRef = useRef<PresenceMeta | null>(null);
  const forceSendRef = useRef(true);
  const status = useOffice((s) => s.status);
  const revision = useOffice((s) => s.profile?.revision);
  const recomputeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    membersRef.current = new Map((opts.members ?? []).map((m) => [m.userId, m]));
    recomputeRef.current?.();
  }, [opts.members]);

  useEffect(() => {
    let cancelled = false;
    let everSubscribed = false;
    const sessionId = randomSessionId();
    const seq = new Map<string, number>();
    const presenceBySession = new Map<string, PresenceMeta>();
    const revisions = new Map<string, string>();
    const legacyFirstSeen = new Map<string, number>();
    let mySeq = 0;
    let last: { x: number; z: number; h: number; at: number } | null = null;
    const initialRevision = getOfficeState().profile?.revision;
    metaRef.current = { user_id: userId, session_id: sessionId, status: getOfficeState().status, seen_at: Date.now(), ...(initialRevision ? { profile_revision: initialRevision } : {}) };
    setOfficeState({ connection: "connecting", online: [] });

    const recompute = (state: Record<string, unknown[]>) => {
      presenceBySession.clear();
      const byUser = new Map<string, { status: PresenceMeta["status"]; tabs: number }>();
      let unknown = false;
      for (const metas of Object.values(state)) {
        for (const raw of metas) {
          const parsed = presenceMetaSchema.safeParse(raw);
          if (!parsed.success) continue;
          const m = parsed.data;
          if (!legacyFirstSeen.has(m.session_id)) legacyFirstSeen.set(m.session_id, Date.now());
          const seenAt = m.seen_at ?? legacyFirstSeen.get(m.session_id) ?? 0;
          if (!presenceIsFresh(seenAt, Date.now())) continue;
          if (!membersRef.current.has(m.user_id)) {
            unknown = true;
            continue;
          }
          if (m.profile_revision && revisions.get(m.user_id) !== m.profile_revision) {
            const previous = revisions.get(m.user_id);
            revisions.set(m.user_id, m.profile_revision);
            if (previous !== undefined) cbRef.current.onProfileChange();
          }
          presenceBySession.set(m.session_id, m);
          const prev = byUser.get(m.user_id);
          byUser.set(m.user_id, { status: prev?.status ?? m.status, tabs: (prev?.tabs ?? 0) + 1 });
        }
      }
      if (unknown) cbRef.current.onUnknownMember();
      const online: OnlinePerson[] = [...byUser.entries()].flatMap(([uid, v]) => {
        const member = membersRef.current.get(uid);
        if (!member) return [];
        return [{ userId: uid, displayName: member.displayName, appearanceKey: member.appearanceKey, ...(member.appearance ? { appearance: member.appearance } : {}), status: v.status, tabs: v.tabs, isSelf: uid === userId }];
      });
      online.sort((a, b) => Number(b.isSelf) - Number(a.isSelf) || a.displayName.localeCompare(b.displayName, "pt-BR"));
      for (const uid of [...remotes.keys()]) if (!byUser.has(uid)) remotes.delete(uid);
      forceSendRef.current = true; // newcomers need our current position
      setOfficeState({ online });
    };
    recomputeRef.current = () => { const ch = channelRef.current; if (ch) recompute(ch.presenceState() as Record<string, unknown[]>); };

    void (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      const channel = supabase.channel(`ws:${workspaceId}:office`, {
        config: { private: true, presence: { key: sessionId }, broadcast: { self: false, ack: false } },
      });
      channelRef.current = channel;
      channel
        .on("presence", { event: "sync" }, () => recompute(channel.presenceState() as Record<string, unknown[]>))
        .on("broadcast", { event: POSITION_EVENT }, ({ payload }) => {
          const ev = acceptPositionEvent(payload, seq);
          if (!ev || ev.u === userId) return;
          const meta = presenceBySession.get(ev.s);
          if (!meta || meta.user_id !== ev.u || !membersRef.current.has(ev.u)) return;
          upsertRemoteTarget(ev.u, ev.x, ev.z, ev.h);
        })
        .subscribe((st) => {
          if (cancelled) return;
          if (st === "SUBSCRIBED") {
            setOfficeState({ connection: "online" });
            if (metaRef.current) void channel.track(metaRef.current);
            forceSendRef.current = true;
            if (everSubscribed) cbRef.current.onReconnect();
            everSubscribed = true;
          } else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") {
            remotes.clear();
            setOfficeState({ connection: navigator.onLine ? "reconnecting" : "offline", online: [] });
          }
        });
    })();

    const timer = window.setInterval(() => {
      const ch = channelRef.current;
      if (!ch || getOfficeState().connection !== "online") return;
      const pos = { x: avatarState.position.x, z: avatarState.position.z, h: avatarState.heading };
      const now = performance.now();
      if (forceSendRef.current || shouldSend(last, pos, now)) {
        if (forceSendRef.current && last && now - last.at < 125) return;
        forceSendRef.current = false;
        mySeq += 1;
        last = { ...pos, at: now };
        void ch.send({ type: "broadcast", event: POSITION_EVENT, payload: { s: sessionId, u: userId, q: mySeq, x: pos.x, z: pos.z, h: pos.h } });
      }
    }, 60);

    const heartbeat = window.setInterval(() => {
      const ch = channelRef.current;
      if (ch && getOfficeState().connection === "online" && metaRef.current) {
        metaRef.current = { ...metaRef.current, seen_at: Date.now() };
        void ch.track(metaRef.current);
      }
    }, 15_000);
    const prune = window.setInterval(() => {
      if (getOfficeState().connection === "online") recomputeRef.current?.();
    }, 5_000);
    const offline = () => { remotes.clear(); setOfficeState({ connection: "offline", online: [] }); };
    window.addEventListener("offline", offline);

    return () => {
      cancelled = true;
      recomputeRef.current = null;
      window.clearInterval(timer);
      window.clearInterval(heartbeat);
      window.clearInterval(prune);
      window.removeEventListener("offline", offline);
      const ch = channelRef.current;
      channelRef.current = null;
      if (ch) void supabase.removeChannel(ch);
      remotes.clear();
      setOfficeState({ online: [], connection: "offline" });
    };
  }, [workspaceId, userId]);

  // Status change: re-track presence on the same channel.
  useEffect(() => {
    if (!metaRef.current) return;
    metaRef.current = { ...metaRef.current, status, seen_at: Date.now(), ...(revision ? { profile_revision: revision } : {}) };
    const ch = channelRef.current;
    if (ch && getOfficeState().connection === "online") void ch.track(metaRef.current);
  }, [status, revision]);
}

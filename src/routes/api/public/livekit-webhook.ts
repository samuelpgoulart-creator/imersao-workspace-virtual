import { createFileRoute } from "@tanstack/react-router";

/**
 * LiveKit webhook: trusted presence events for lesson rooms. The signature (Authorization JWT with
 * body hash, signed with our API secret) is verified before anything is written; events are
 * deduplicated by event id inside record_presence_event.
 */
export const Route = createFileRoute("/api/public/livekit-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { readLiveKitConfig, verifyLiveKitWebhook } = await import("@/lib/calls.server");
        const cfg = readLiveKitConfig();
        if (!cfg) return new Response("not configured", { status: 503 });
        const body = await request.text();
        let event;
        try {
          event = await verifyLiveKitWebhook(cfg, body, request.headers.get("authorization"));
        } catch {
          return new Response("invalid signature", { status: 401 });
        }
        if (event.event !== "participant_joined" && event.event !== "participant_left") return Response.json({ ignored: true });
        const { parseLessonRoom } = await import("@/modules/media/call-policy");
        const room = event.room?.name ? parseLessonRoom(event.room.name) : null;
        const identity = event.participant?.identity ?? "";
        if (!room || !/^[0-9a-f-]{36}$/i.test(identity) || !event.id) return Response.json({ ignored: true });
        const at = new Date(Number(event.createdAt ?? 0) * 1000 || Date.now()).toISOString();
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.rpc("record_presence_event", {
          _event_id: event.id,
          _lesson: room.lessonId,
          _user: identity,
          _room: event.room!.name,
          _kind: event.event === "participant_joined" ? "joined" : "left",
          _at: at,
        });
        if (error) {
          console.error("presence event failed", error.message);
          return new Response("error", { status: 500 });
        }
        return Response.json({ ok: true });
      },
    },
  },
});

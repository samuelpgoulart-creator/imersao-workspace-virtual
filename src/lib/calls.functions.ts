import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OrganizationRole } from "@/domain/types";
import { isCallRoomKey } from "@/modules/media/call-policy";
import { ejectFromWorkspaceCalls, mintCallToken, readLiveKitConfig } from "./calls.server";

export const getCallSetupStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ configured: readLiveKitConfig() !== null }));

type TokenResult =
  | { ok: true; token: string; url: string; room: string; role: OrganizationRole }
  | { ok: false; reason: "not_configured" | "no_access" | "invalid_room" | "session" };

/**
 * Temporary call token. Checks: live session (auth server), membership + role in the
 * workspace (get_workspace_context runs with the caller's identity), and the room key
 * against the versioned layout. The provider room name is derived here, never by the client.
 */
export const requestCallToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: z.string().uuid(), roomKey: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }): Promise<TokenResult> => {
    const cfg = readLiveKitConfig();
    if (!cfg) return { ok: false, reason: "not_configured" };
    if (!isCallRoomKey(data.roomKey)) return { ok: false, reason: "invalid_room" };
    const { data: u, error: ue } = await context.supabase.auth.getUser();
    if (ue || !u.user || u.user.id !== context.userId) return { ok: false, reason: "session" };
    const { data: rows, error } = await context.supabase.rpc("get_workspace_context", { _ws: data.workspaceId });
    const row = rows?.[0];
    if (error || !row) return { ok: false, reason: "no_access" };
    const { data: prof } = await context.supabase.from("profiles").select("display_name").eq("id", context.userId).maybeSingle();
    const role = row.role as OrganizationRole;
    const t = await mintCallToken(cfg, {
      workspaceId: row.workspace_id,
      roomKey: data.roomKey,
      userId: context.userId,
      name: prof?.display_name ?? "Pessoa",
      role,
    });
    return { ok: true, ...t, role };
  });

/**
 * Removes a member (authorization stays in the remove_member RPC, run as the caller)
 * and then forcibly ejects them from every call room of that workspace.
 */
export const removeMemberAndEject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ membershipId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: m, error: me } = await context.supabase
      .from("memberships")
      .select("user_id, workspace_id")
      .eq("id", data.membershipId)
      .maybeSingle();
    if (me || !m) throw new Error("not_found");
    const { error } = await context.supabase.rpc("remove_member", { _membership_id: data.membershipId });
    if (error) throw new Error(error.message);
    const cfg = readLiveKitConfig();
    let ejected = 0;
    if (cfg) {
      try {
        ejected = await ejectFromWorkspaceCalls(cfg, m.workspace_id, m.user_id);
      } catch (e) {
        console.error("livekit eject failed", e);
      }
    }
    return { removed: true, ejectedFromCalls: ejected, callsConfigured: cfg !== null };
  });

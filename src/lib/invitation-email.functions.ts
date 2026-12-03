import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pilotCallRooms } from "@/modules/media/pilot";

export const sendInvitationEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({
    invitationId: z.string().uuid(),
    token: z.string().min(16).max(200).regex(/^[a-zA-Z0-9_-]+$/),
  }).parse(data))
  .handler(async ({ data, context }) => {
    // This lookup obeys the existing owner/admin invitation policy.
    const { data: visible, error: accessError } = await context.supabase.from("invitations")
      .select("workspace_id").eq("id", data.invitationId).maybeSingle();
    if (accessError || !visible) return "unavailable" as const;

    const { data: rows, error: workspaceError } = await context.supabase.rpc("get_workspace_context", {
      _ws: visible.workspace_id,
    });
    const workspace = rows?.[0];
    if (workspaceError || !workspace || (workspace.role !== "owner" && workspace.role !== "admin")) {
      return "unavailable" as const;
    }

    const { deliverInvitationEmail, readInvitationEmailConfig } = await import("./invitation-email.server");
    const config = readInvitationEmailConfig();
    if (!config) return "not_configured" as const;

    const { createHash } = await import("node:crypto");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const hash = createHash("sha256").update(data.token).digest("hex");
    // The hash is unavailable to browser clients. Match it after authorizing the workspace.
    const { data: invite, error } = await supabaseAdmin.from("invitations")
      .select("email,expires_at,max_uses,use_count,destination_room_key")
      .eq("id", data.invitationId)
      .eq("workspace_id", visible.workspace_id)
      .eq("token_hash", hash)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error || !invite || invite.use_count >= invite.max_uses) return "unavailable" as const;

    const room = pilotCallRooms.find(({ key }) => key === invite.destination_room_key);
    return deliverInvitationEmail(config, {
      id: data.invitationId,
      token: data.token,
      recipient: invite.email,
      workspaceName: workspace.name,
      destination: room ? "participar de uma chamada na sala " + room.name : "entrar no escritório virtual",
      expiresAt: invite.expires_at,
      timeZone: workspace.time_zone,
    });
  });

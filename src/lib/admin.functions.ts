import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { closeWorkspaceRooms, readLiveKitConfig } from "./calls.server";

/**
 * Platform operations. Every check runs in the database as the caller (has_role platform_admin,
 * owner checks); these functions add only the provider side effects (closing media rooms).
 */
export const provisionWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      name: z.string().min(1).max(120),
      template: z.enum(["work", "teaching", "hybrid"]),
      ownerEmail: z.string().email().max(254),
      timeZone: z.string().min(1).max(64),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("provision_workspace_with_compact_office", {
      _name: data.name, _template: data.template, _owner_email: data.ownerEmail, _time_zone: data.timeZone,
    });
    if (error) throw new Error(error.message);
    const row = rows?.[0];
    if (!row) throw new Error("forbidden");
    return { workspaceId: row.workspace_id, ownerToken: row.owner_token };
  });

/** Suspend/reactivate. Suspension cuts data access in the DB and closes every media room of the org. */
export const setWorkspaceStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: z.string().uuid(), status: z.enum(["active", "suspended"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_workspace_status", { _ws: data.workspaceId, _status: data.status });
    if (error) throw new Error(error.message);
    const cfg = readLiveKitConfig();
    const closed = cfg && data.status === "suspended" ? await closeWorkspaceRooms(cfg, data.workspaceId).catch(() => 0) : 0;
    return { ok: true, closedRooms: closed };
  });

/** Owner closure request: blocks access now; purge only after the retention window. */
export const requestClosure = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: z.string().uuid(), confirmName: z.string().min(1).max(120) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: purgeAfter, error } = await context.supabase.rpc("request_workspace_closure", { _ws: data.workspaceId, _confirm_name: data.confirmName });
    if (error) throw new Error(error.message);
    const cfg = readLiveKitConfig();
    if (cfg) await closeWorkspaceRooms(cfg, data.workspaceId).catch(() => 0);
    return { purgeAfter: purgeAfter as string };
  });

/** Authorized export (owner only, checked in export_workspace). Returned as JSON text for download. */
export const exportWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: json, error } = await context.supabase.rpc("export_workspace", { _ws: data.workspaceId });
    if (error) throw new Error(error.message);
    return { json: JSON.stringify(json, null, 2) };
  });

import { queryOptions } from "@tanstack/react-query";

import type { AvatarAppearance, OrganizationRole } from "@/domain/types";
import { resolveAppearance } from "@/components/office/appearances";
import { supabase } from "@/integrations/supabase/client";

/** Client hint only: the backend re-validates membership on every read (RLS + get_workspace_context). */
const ACTIVE_KEY = "imersao-workspace:active-workspace";
export const getActiveWorkspaceId = () => localStorage.getItem(ACTIVE_KEY);
export const setActiveWorkspaceId = (id: string | null) =>
  id ? localStorage.setItem(ACTIVE_KEY, id) : localStorage.removeItem(ACTIVE_KEY);

export const roleLabel: Record<OrganizationRole, string> = {
  owner: "Dono",
  admin: "Administrador",
  member: "Membro",
  guest: "Convidado",
};

export interface WorkspaceContext {
  workspaceId: string;
  name: string;
  timeZone: string;
  role: OrganizationRole;
  officeChannelId: string;
}

export const myWorkspacesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-workspaces", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("memberships")
        .select("role, workspace:workspaces(id, name)")
        .eq("user_id", userId);
      if (error) throw error;
      return (data ?? [])
        .filter((m) => m.workspace)
        .map((m) => ({ id: m.workspace!.id, name: m.workspace!.name, role: m.role as OrganizationRole }));
    },
  });

export const workspaceContextQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspace-context", workspaceId],
    queryFn: async (): Promise<WorkspaceContext> => {
      const { data, error } = await supabase.rpc("get_workspace_context", { _ws: workspaceId });
      if (error) throw error;
      const row = data?.[0];
      if (!row || !row.office_channel_id) throw new Error("not_a_member");
      return {
        workspaceId: row.workspace_id,
        name: row.name,
        timeZone: row.time_zone,
        role: row.role as OrganizationRole,
        officeChannelId: row.office_channel_id,
      };
    },
    retry: false,
  });

export const officeDefaultLayoutQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["office-default-layout", workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase.from("workspaces")
        .select("default_office_layout").eq("id", workspaceId).maybeSingle();
      if (error) throw error;
      return data?.default_office_layout ?? null;
    },
  });

export interface Member {
  membershipId: string;
  userId: string;
  role: OrganizationRole;
  displayName: string;
  appearanceKey: string;
  appearance?: AvatarAppearance;
}

export const membersQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["members", workspaceId],
    queryFn: async (): Promise<Member[]> => {
      const { data: ms, error } = await supabase.from("memberships").select("id, user_id, role").eq("workspace_id", workspaceId);
      if (error) throw error;
      const ids = (ms ?? []).map((m) => m.user_id);
      const { data: ps, error: pe } = ids.length
        ? await supabase.from("profiles").select("id, display_name, appearance_key, avatar_config").in("id", ids)
        : { data: [], error: null };
      if (pe) throw pe;
      const byId = new Map((ps ?? []).map((p) => [p.id, p]));
      return (ms ?? []).map((m) => ({
        membershipId: m.id,
        userId: m.user_id,
        role: m.role as OrganizationRole,
        displayName: byId.get(m.user_id)?.display_name ?? "Pessoa",
        appearanceKey: byId.get(m.user_id)?.appearance_key ?? "terracota",
        appearance: resolveAppearance(byId.get(m.user_id)?.appearance_key ?? "terracota", byId.get(m.user_id)?.avatar_config),
      }));
    },
  });

export const invitationsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["invitations", workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invitations")
        .select("id, email, role, expires_at, max_uses, use_count, revoked_at, created_at, destination_room_key, accepted_by")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

export function invitationState(inv: { expires_at: string; revoked_at: string | null; use_count: number; max_uses: number }, now = Date.now()) {
  if (inv.revoked_at) return "Revogado";
  if (inv.use_count >= inv.max_uses) return "Utilizado";
  if (new Date(inv.expires_at).getTime() <= now) return "Expirado";
  return "Ativo";
}

/** Mirrors the backend rule (set_member_role) so the UI only offers allowed changes. */
export function assignableRoles(caller: OrganizationRole, target: OrganizationRole, isSelf: boolean): OrganizationRole[] {
  if (isSelf || target === "owner") return [];
  if (caller === "owner") return ["admin", "member", "guest"];
  if (caller === "admin" && (target === "member" || target === "guest")) return ["member", "guest"];
  return [];
}

export function canRemove(caller: OrganizationRole, target: OrganizationRole, isSelf: boolean): boolean {
  if (isSelf || target === "owner") return false;
  return caller === "owner" || (caller === "admin" && (target === "member" || target === "guest"));
}

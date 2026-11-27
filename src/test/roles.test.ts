import { describe, expect, it } from "vitest";
import { assignableRoles, canRemove, invitationState } from "@/modules/organizations/workspaces";

describe("role rules (UI mirror of backend)", () => {
  it("nobody changes their own role or an owner's", () => {
    expect(assignableRoles("owner", "admin", true)).toEqual([]);
    expect(assignableRoles("owner", "owner", false)).toEqual([]);
  });
  it("admins only move members and guests between member and guest", () => {
    expect(assignableRoles("admin", "member", false)).toEqual(["member", "guest"]);
    expect(assignableRoles("admin", "admin", false)).toEqual([]);
    expect(assignableRoles("member", "guest", false)).toEqual([]);
  });
  it("removal follows the same hierarchy", () => {
    expect(canRemove("owner", "admin", false)).toBe(true);
    expect(canRemove("admin", "admin", false)).toBe(false);
    expect(canRemove("admin", "guest", false)).toBe(true);
    expect(canRemove("member", "guest", false)).toBe(false);
  });
  it("invitation state reflects revocation, use and expiry", () => {
    const now = Date.parse("2026-11-27T12:00:00Z");
    const base = { expires_at: "2026-11-28T12:00:00Z", revoked_at: null, use_count: 0, max_uses: 1 };
    expect(invitationState(base, now)).toBe("Ativo");
    expect(invitationState({ ...base, use_count: 1 }, now)).toBe("Utilizado");
    expect(invitationState({ ...base, expires_at: "2026-11-27T11:00:00Z" }, now)).toBe("Expirado");
    expect(invitationState({ ...base, revoked_at: "2026-11-27T10:00:00Z" }, now)).toBe("Revogado");
  });
});

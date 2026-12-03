import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorizedRow: vi.fn(),
  workspaceContext: vi.fn(),
  privateRow: vi.fn(),
  deliver: vi.fn(),
  privateFilters: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      inputValidator: () => ({ handler: (handler: unknown) => handler }),
    }),
  }),
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => {
      const query = {
        select: () => query,
        eq: (key: string, value: string) => { mocks.privateFilters(key, value); return query; },
        is: (key: string, value: null) => { mocks.privateFilters(key, value); return query; },
        gt: (key: string, value: string) => { mocks.privateFilters(key, value); return query; },
        maybeSingle: mocks.privateRow,
      };
      return query;
    },
  },
}));
vi.mock("@/lib/invitation-email.server", () => ({
  readInvitationEmailConfig: () => ({ apiKey: "test-key", from: "convites@imersaovirtual.com" }),
  deliverInvitationEmail: mocks.deliver,
}));

import { sendInvitationEmail } from "@/lib/invitation-email.functions";

const data = { invitationId: "test-id", token: "token-ficticio-12345" };
const context = {
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.authorizedRow }) }) }),
    rpc: mocks.workspaceContext,
  },
};
const workspace = { role: "admin", name: "Demonstração", time_zone: "America/Sao_Paulo" };
const invite = { email: "visitante@example.test", expires_at: "2026-12-04T16:30:00Z", max_uses: 1, use_count: 0, destination_room_key: null };
const send = () => (sendInvitationEmail as unknown as (args: { data: typeof data; context: typeof context }) => Promise<string>)({ data, context });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorizedRow.mockResolvedValue({ data: { workspace_id: "test-workspace" } });
  mocks.workspaceContext.mockResolvedValue({ data: [workspace] });
  mocks.privateRow.mockResolvedValue({ data: invite });
  mocks.deliver.mockResolvedValue("sent");
});

it("blocks non-admins before reading the private invitation", async () => {
  mocks.workspaceContext.mockResolvedValue({ data: [{ ...workspace, role: "member" }] });
  expect(await send()).toBe("unavailable");
  expect(mocks.privateRow).not.toHaveBeenCalled();
  expect(mocks.deliver).not.toHaveBeenCalled();
});

it("only sends the stored recipient for a valid token and available invitation", async () => {
  expect(await send()).toBe("sent");
  expect(mocks.privateFilters).toHaveBeenCalledWith("workspace_id", "test-workspace");
  expect(mocks.privateFilters).toHaveBeenCalledWith("token_hash", expect.stringMatching(/^[a-f0-9]{64}$/));
  expect(mocks.privateFilters).toHaveBeenCalledWith("revoked_at", null);
  expect(mocks.privateFilters).toHaveBeenCalledWith("expires_at", expect.any(String));
  expect(mocks.deliver).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    token: data.token,
    recipient: invite.email,
    workspaceName: workspace.name,
    expiresAt: invite.expires_at,
  }));

  mocks.deliver.mockClear();
  mocks.privateRow.mockResolvedValueOnce({ data: null });
  expect(await send()).toBe("unavailable");
  mocks.privateRow.mockResolvedValueOnce({ data: { ...invite, use_count: 1 } });
  expect(await send()).toBe("unavailable");
  expect(mocks.deliver).not.toHaveBeenCalled();
});

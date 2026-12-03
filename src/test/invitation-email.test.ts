import { afterEach, describe, expect, it, vi } from "vitest";

import { deliverInvitationEmail, readInvitationEmailConfig } from "@/lib/invitation-email.server";

const config = { apiKey: "test-key", from: "convites@avisos.imersaovirtual.com" };
const invite = {
  id: "00000000-0000-4000-8000-000000000001",
  token: "exemplo-ficticio-12345",
  recipient: "visitante@example.test",
  workspaceName: "<Demo>",
  destination: "entrar no escritório virtual",
  expiresAt: "2026-12-04T16:30:00Z",
  timeZone: "America/Sao_Paulo",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("e-mail de convite", () => {
  it("exige remetente do domínio da Imersão e credencial configurada", () => {
    vi.stubEnv("RESEND_API_KEY", config.apiKey);
    vi.stubEnv("SMARTPLACE_INVITE_FROM", "convites@imersaovirtual.com.example.test");
    expect(readInvitationEmailConfig()).toBeNull();
    vi.stubEnv("SMARTPLACE_INVITE_FROM", config.from);
    expect(readInvitationEmailConfig()).toEqual(config);
    vi.stubEnv("RESEND_API_KEY", "");
    expect(readInvitationEmailConfig()).toBeNull();
  });

  it("usa o domínio oficial, formata o vencimento e reutiliza a chave de envio", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json({ id: "mock-email-id" }));
    vi.stubGlobal("fetch", request);

    expect(await deliverInvitationEmail(config, invite)).toBe("sent");
    expect(await deliverInvitationEmail(config, invite)).toBe("sent");

    const [endpoint, options] = request.mock.calls[0]!;
    expect(endpoint).toBe("https://api.resend.com/emails");
    expect(options?.headers).toMatchObject({ "Idempotency-Key": "smartplace-invitation/" + invite.id });
    expect(request.mock.calls[1]?.[1]?.headers).toEqual(options?.headers);
    const message = JSON.parse(String(options?.body));
    expect(message.to).toEqual([invite.recipient]);
    expect(message.from).toBe("SmartPlace · Imersão Virtual <" + config.from + ">");
    expect(message.html).toContain("https://smartplace.imersaovirtual.com/convite/" + invite.token);
    expect(message.html).toContain("imersao-virtual-logo.png");
    expect(message.html).toContain("&lt;Demo&gt;");
    expect(message.text).toContain("13:30");
  });

  it("reporta falha de envio sem propagar a resposta do provedor", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("detalhe do provedor", { status: 403 })));
    expect(await deliverInvitationEmail(config, invite)).toBe("failed");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("falha de rede"); }));
    expect(await deliverInvitationEmail(config, invite)).toBe("failed");
  });
});

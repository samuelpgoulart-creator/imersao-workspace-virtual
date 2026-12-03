import { formatInTimeZone } from "@/lib/time";

export const smartplaceInviteOrigin = "https://smartplace.imersaovirtual.com";

type InvitationEmail = {
  id: string;
  token: string;
  recipient: string;
  workspaceName: string;
  destination: string;
  expiresAt: string;
  timeZone: string;
};

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);

export function readInvitationEmailConfig() {
  const apiKey = process.env["RESEND_API_KEY"]?.trim();
  const from = process.env["SMARTPLACE_INVITE_FROM"]?.trim();
  if (!apiKey || !from || !/^[\w.+-]+@(?:[a-z0-9-]+\.)*imersaovirtual\.com$/i.test(from)) return null;
  return { apiKey, from };
}

export async function deliverInvitationEmail(
  config: NonNullable<ReturnType<typeof readInvitationEmailConfig>>,
  invite: InvitationEmail,
): Promise<"sent" | "failed"> {
  const url = smartplaceInviteOrigin + "/convite/" + encodeURIComponent(invite.token);
  const expires = formatInTimeZone(invite.expiresAt, invite.timeZone, {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short",
  });
  const introduction = "Você recebeu um convite para " + invite.destination + " na organização " + invite.workspaceName + ".";
  const expiry = "Aceite até " + expires + " com o e-mail que recebeu esta mensagem.";
  const html = [
    '<div lang="pt-BR" style="max-width:560px;margin:auto;font:16px/1.55 Arial,sans-serif;color:#181818">',
    '<div style="background:#101010;padding:20px 24px"><img src="' + smartplaceInviteOrigin + '/imersao-virtual-logo.png" width="152" alt="Imersão Virtual" style="display:block;max-width:100%;height:auto"></div>',
    '<div style="padding:20px 24px"><h1 style="font-size:24px">Seu convite para o SmartPlace</h1>',
    "<p>" + escapeHtml(introduction) + "</p><p>" + escapeHtml(expiry) + "</p>",
    '<p><a href="' + escapeHtml(url) + '" style="display:inline-block;padding:12px 20px;background:#131313;color:#fff;border-radius:8px;text-decoration:none">Aceitar convite</a></p>',
    "<p>Equipe Imersão Virtual</p></div></div>",
  ].join("");
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.apiKey,
        "Content-Type": "application/json",
        "Idempotency-Key": "smartplace-invitation/" + invite.id,
      },
      body: JSON.stringify({
        from: "SmartPlace · Imersão Virtual <" + config.from + ">",
        to: [invite.recipient],
        reply_to: "contato@imersaovirtual.com",
        subject: "Seu convite para o SmartPlace",
        text: [introduction, expiry, "Aceitar convite: " + url, "Equipe Imersão Virtual"].join("\n\n"),
        html,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return "failed";
    const result: { id?: string } = await response.json();
    return result.id ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

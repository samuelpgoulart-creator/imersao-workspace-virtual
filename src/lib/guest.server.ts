import { createHash, randomBytes } from "node:crypto";

export type GuestEntryResult =
  | { ok: true; accessToken: string; refreshToken: string }
  | { ok: false; reason: "invalid" | "account_exists" | "unavailable" };

/**
 * Quick guest entry for call-only invitations: the private invite link is the
 * credential. Creates a confirmed account for the invited e-mail with a random
 * password (never returned) and opens a session. The normal accept_invitation
 * RPC still enforces scope, expiry, uses and workspace status afterwards.
 */
export async function enterAsGuest(token: string, name: string): Promise<GuestEntryResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data: inv } = await supabaseAdmin
    .from("invitations")
    .select("email, destination_room_key, revoked_at, expires_at, use_count, max_uses")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (
    !inv ||
    !inv.destination_room_key ||
    inv.revoked_at ||
    new Date(inv.expires_at).getTime() <= Date.now() ||
    inv.use_count >= inv.max_uses
  ) {
    return { ok: false, reason: "invalid" };
  }
  const password = randomBytes(24).toString("base64url");
  const { error: createError } = await supabaseAdmin.auth.admin.createUser({
    email: inv.email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (createError) {
    const exists = /already|registered|exists/i.test(createError.message);
    if (!exists) console.error("guest createUser failed", createError.message);
    return { ok: false, reason: exists ? "account_exists" : "unavailable" };
  }
  const { createClient } = await import("@supabase/supabase-js");
  const anon = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await anon.auth.signInWithPassword({ email: inv.email, password });
  if (error || !data.session) {
    console.error("guest sign-in failed", error?.message);
    return { ok: false, reason: "unavailable" };
  }
  return { ok: true, accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
}

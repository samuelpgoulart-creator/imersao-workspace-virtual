import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { BILLING_PLAN, MAX_SEATS, seatsValid } from "@/modules/operations/billing";
import { getOrCreateCustomer, readStripe, reconcileWorkspace, storedBilling } from "./billing.server";

const wsInput = z.object({ workspaceId: z.string().uuid() });

function appOrigin(): string {
  const o = getRequestHeader("origin") ?? "";
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o)) return o;
  const host = getRequestHeader("host") ?? "";
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) throw new Error("bad_origin");
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
}

/** Role comes from get_workspace_context run as the caller; workspace_id from the client is only a hint. */
async function callerRole(supabase: { rpc: (fn: "get_workspace_context", a: { _ws: string }) => PromiseLike<{ data: { role: string; name: string; workspace_id: string }[] | null; error: unknown }> }, ws: string) {
  const { data, error } = await supabase.rpc("get_workspace_context", { _ws: ws });
  const row = data?.[0];
  if (error || !row) return null;
  return row;
}

export type BillingView = {
  configured: boolean;
  webhookConfigured: boolean;
  canManage: boolean;
  members: number;
  subscription: null | {
    status: string;
    seats: number;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    graceUntil: string | null;
    suspendedByBilling: boolean;
    environment: string;
    syncedAt: string;
  };
};

export const getBillingStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => wsInput.parse(d))
  .handler(async ({ data, context }): Promise<BillingView> => {
    const ctx = await callerRole(context.supabase as never, data.workspaceId);
    if (!ctx || (ctx.role !== "owner" && ctx.role !== "admin")) throw new Error("forbidden");
    const { count } = await context.supabase.from("memberships").select("id", { count: "exact", head: true }).eq("workspace_id", data.workspaceId);
    const { data: row } = await context.supabase.from("billing_subscriptions").select("*").eq("workspace_id", data.workspaceId).maybeSingle();
    return {
      configured: readStripe() !== null,
      webhookConfigured: Boolean(process.env["STRIPE_WEBHOOK_SECRET"]),
      canManage: ctx.role === "owner",
      members: count ?? 0,
      subscription: row && row.stripe_subscription_id
        ? {
            status: row.status,
            seats: row.seats,
            currentPeriodEnd: row.current_period_end,
            cancelAtPeriodEnd: row.cancel_at_period_end,
            graceUntil: row.grace_until,
            suspendedByBilling: row.suspended_by_billing,
            environment: row.environment,
            syncedAt: row.synced_at,
          }
        : null,
    };
  });

/** Hosted Stripe Checkout. Only the owner; seats must cover current members. Plan changes later, by verified event. */
export const startCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => wsInput.extend({ seats: z.number().int().min(1).max(MAX_SEATS) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true; url: string } | { ok: false; reason: string }> => {
    const s = readStripe();
    if (!s) return { ok: false, reason: "not_configured" };
    const ctx = await callerRole(context.supabase as never, data.workspaceId);
    if (!ctx || ctx.role !== "owner") return { ok: false, reason: "forbidden" };
    const { count } = await context.supabase.from("memberships").select("id", { count: "exact", head: true }).eq("workspace_id", ctx.workspace_id);
    if (!seatsValid(data.seats, count ?? 0)) return { ok: false, reason: "seats_below_members" };
    const existing = await storedBilling(ctx.workspace_id);
    if (existing?.stripe_subscription_id && !["canceled", "incomplete_expired"].includes(existing.status)) {
      return { ok: false, reason: "already_subscribed" };
    }
    const { data: u } = await context.supabase.auth.getUser();
    try {
      const customer = await getOrCreateCustomer(s.stripe, s.env, ctx.workspace_id, ctx.name, u.user?.email ?? undefined);
      const origin = appOrigin();
      const session = await s.stripe.checkout.sessions.create({
        mode: "subscription",
        customer,
        client_reference_id: ctx.workspace_id,
        line_items: [{ price: BILLING_PLAN.priceId, quantity: data.seats }],
        subscription_data: { metadata: { workspace_id: ctx.workspace_id } },
        metadata: { workspace_id: ctx.workspace_id },
        locale: "pt-BR",
        success_url: `${origin}/organizacoes?assinatura=retorno`,
        cancel_url: `${origin}/organizacoes?assinatura=cancelada`,
      });
      if (!session.url) return { ok: false, reason: "provider_error" };
      return { ok: true, url: session.url };
    } catch (e) {
      console.error("stripe checkout failed", e instanceof Error ? e.message : "unknown");
      return { ok: false, reason: "provider_error" };
    }
  });

/** Stripe Customer Portal: change card, seats, see invoices, cancel. Owner only. */
export const openBillingPortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => wsInput.parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true; url: string } | { ok: false; reason: string }> => {
    const s = readStripe();
    if (!s) return { ok: false, reason: "not_configured" };
    const ctx = await callerRole(context.supabase as never, data.workspaceId);
    if (!ctx || ctx.role !== "owner") return { ok: false, reason: "forbidden" };
    const row = await storedBilling(ctx.workspace_id);
    if (!row) return { ok: false, reason: "no_customer" };
    try {
      const portal = await s.stripe.billingPortal.sessions.create({ customer: row.stripe_customer_id, return_url: `${appOrigin()}/organizacoes`, locale: "pt-BR" });
      return { ok: true, url: portal.url };
    } catch (e) {
      console.error("stripe portal failed", e instanceof Error ? e.message : "unknown");
      return { ok: false, reason: "portal_unavailable" };
    }
  });

/** Compares Stripe with the local plan and corrects from Stripe (audited). Owner/admin of the org. */
export const reconcileBilling = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => wsInput.parse(d))
  .handler(async ({ data, context }) => {
    const s = readStripe();
    if (!s) return { effect: "not_configured" };
    const ctx = await callerRole(context.supabase as never, data.workspaceId);
    if (!ctx || (ctx.role !== "owner" && ctx.role !== "admin")) throw new Error("forbidden");
    try {
      const r = await reconcileWorkspace(s.stripe, s.env, ctx.workspace_id);
      return { effect: r.effect };
    } catch (e) {
      console.error("stripe reconcile failed", e instanceof Error ? e.message : "unknown");
      return { effect: "provider_error" };
    }
  });

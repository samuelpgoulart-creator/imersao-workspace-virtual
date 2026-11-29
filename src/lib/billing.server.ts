import Stripe from "stripe";

import { BILLING_PLAN, GRACE_DAYS } from "@/modules/operations/billing";

/** Stripe access lives only here (server). The secret is read per request and never logged. */
export function readStripe(): { stripe: Stripe; env: "sandbox" | "live" } | null {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key) return null;
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  return { stripe, env: key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "sandbox" };
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function getOrCreateCustomer(stripe: Stripe, env: string, workspaceId: string, workspaceName: string, email: string | undefined) {
  const db = await admin();
  const { data: row } = await db.from("billing_subscriptions").select("stripe_customer_id").eq("workspace_id", workspaceId).maybeSingle();
  if (row?.stripe_customer_id) return row.stripe_customer_id;
  const customer = await stripe.customers.create(
    { name: workspaceName, ...(email ? { email } : {}), metadata: { workspace_id: workspaceId } },
    { idempotencyKey: `customer-${workspaceId}` },
  );
  const { error } = await db.rpc("billing_set_customer", { _ws: workspaceId, _env: env, _customer: customer.id });
  if (error) throw new Error("billing_store_failed");
  return customer.id;
}

export async function storedBilling(workspaceId: string) {
  const db = await admin();
  const { data } = await db.from("billing_subscriptions").select("*").eq("workspace_id", workspaceId).maybeSingle();
  return data;
}

/**
 * Reads the subscription from the Stripe API (source of truth) and applies it.
 * Re-reading makes duplicate and out-of-order webhooks converge on the provider's current state.
 */
export async function syncSubscription(stripe: Stripe, env: string, subscriptionId: string, source: "webhook" | "reconcile") {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const workspaceId = sub.metadata["workspace_id"];
  if (!workspaceId) return { workspaceId: null, effect: "ignored_no_workspace" };
  const item = sub.items.data.find((i) => i.price.id === BILLING_PLAN.priceId);
  if (!item) return { workspaceId, effect: "ignored_other_price" };
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const db = await admin();
  const { data, error } = await db.rpc("billing_apply_subscription", {
    _ws: workspaceId,
    _env: env,
    _customer: customer,
    _sub: sub.id,
    _status: sub.status,
    _seats: item.quantity ?? 0,
    _price: item.price.id,
    _period_end: (item.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null) as string,
    _cancel_at_end: sub.cancel_at_period_end,
    _source: source,
    _grace_days: GRACE_DAYS,
  });
  if (error) throw new Error(`apply_failed:${error.message}`);
  if ((data as { effect?: string } | null)?.effect === "suspended_delinquent") await closeRooms(workspaceId);
  return { workspaceId, effect: (data as { effect?: string } | null)?.effect ?? "none", detail: data };
}

/** Finds the customer's latest relevant subscription in Stripe and applies it. */
export async function reconcileWorkspace(stripe: Stripe, env: string, workspaceId: string) {
  const row = await storedBilling(workspaceId);
  if (!row) return { effect: "no_customer" };
  const list = await stripe.subscriptions.list({ customer: row.stripe_customer_id, status: "all", limit: 10 });
  const ours = list.data
    .filter((s) => s.metadata["workspace_id"] === workspaceId && s.items.data.some((i) => i.price.id === BILLING_PLAN.priceId))
    .sort((a, b) => b.created - a.created);
  const live = ours.find((s) => !["canceled", "incomplete_expired"].includes(s.status)) ?? ours[0];
  if (!live) return { effect: "no_subscription" };
  return syncSubscription(stripe, env, live.id, "reconcile");
}

export async function enforceGrace() {
  const db = await admin();
  const { data, error } = await db.rpc("billing_enforce_grace");
  if (error) throw new Error("grace_failed");
  return data ?? 0;
}

async function closeRooms(workspaceId: string) {
  const { closeWorkspaceRooms, readLiveKitConfig } = await import("./calls.server");
  const cfg = readLiveKitConfig();
  if (cfg) await closeWorkspaceRooms(cfg, workspaceId).catch(() => 0);
}

/** Subscription id referenced by a webhook event, for the types we act on. */
export function subscriptionIdOf(event: Stripe.Event): string | null {
  const o = event.data.object as unknown as Record<string, unknown>;
  switch (event.type) {
    case "checkout.session.completed":
      return typeof o["subscription"] === "string" ? (o["subscription"] as string) : null;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return typeof o["id"] === "string" ? (o["id"] as string) : null;
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.payment_succeeded": {
      const parent = o["parent"] as { subscription_details?: { subscription?: string | { id: string } } } | undefined;
      const s = parent?.subscription_details?.subscription ?? (o["subscription"] as string | { id: string } | undefined);
      return typeof s === "string" ? s : s?.id ?? null;
    }
    default:
      return null;
  }
}

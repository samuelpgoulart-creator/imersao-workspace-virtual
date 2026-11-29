import { createFileRoute } from "@tanstack/react-router";

/**
 * Stripe webhook. Signature (HMAC over the raw body + timestamp tolerance) is verified before
 * anything else; events are deduplicated by id; state is re-read from the Stripe API, so
 * duplicate or out-of-order deliveries converge on the provider's current subscription.
 */
export const Route = createFileRoute("/api/public/stripe-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["STRIPE_WEBHOOK_SECRET"];
        const { readStripe, subscriptionIdOf, syncSubscription } = await import("@/lib/billing.server");
        const s = readStripe();
        if (!secret || !s) return new Response("Not configured", { status: 503 });
        const signature = request.headers.get("stripe-signature");
        if (!signature) return new Response("Missing signature", { status: 400 });
        const body = await request.text();
        const Stripe = (await import("stripe")).default;
        let event;
        try {
          event = await s.stripe.webhooks.constructEventAsync(body, signature, secret, 300, Stripe.createSubtleCryptoProvider());
        } catch {
          return new Response("Invalid signature", { status: 400 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: fresh, error: recErr } = await supabaseAdmin.rpc("billing_record_event", { _event_id: event.id, _type: event.type });
        if (recErr) return new Response("Storage error", { status: 500 });
        if (!fresh) return Response.json({ received: true, duplicate: true });
        const subId = subscriptionIdOf(event);
        try {
          if (!subId) {
            await supabaseAdmin.rpc("billing_finish_event", { _event_id: event.id, _outcome: "ignored", _ws: null as unknown as string });
            return Response.json({ received: true, ignored: true });
          }
          const r = await syncSubscription(s.stripe, s.env, subId, "webhook");
          await supabaseAdmin.rpc("billing_finish_event", { _event_id: event.id, _outcome: r.effect, _ws: (r.workspaceId ?? null) as unknown as string });
          return Response.json({ received: true });
        } catch (e) {
          console.error("stripe webhook processing failed", event.type, e instanceof Error ? e.message : "unknown");
          await supabaseAdmin.rpc("billing_finish_event", { _event_id: event.id, _outcome: "error", _ws: null as unknown as string });
          return new Response("Processing error", { status: 500 });
        }
      },
    },
  },
});

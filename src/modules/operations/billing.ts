/**
 * Billing policy (Stripe, per member). Pure TS: shared by server functions, UI and tests.
 * The database applies the same rules in billing_apply_subscription; plan changes come only
 * from subscription state read from the Stripe API, never from the checkout return URL.
 */
export const BILLING_PLAN = {
  key: "stripe_per_member",
  label: "Imersão Virtual Workspace",
  productId: "prod_ViZ6UUA2oQSKox",
  priceId: "price_1Uh7ycFhxilbTdawSc83kib2",
  unitAmountCents: 3700,
  currency: "BRL",
  interval: "month",
} as const;

export const GRACE_DAYS = 7;
export const MAX_SEATS = 10000;

export type BillingStatus =
  | "none" | "incomplete" | "incomplete_expired" | "trialing" | "active"
  | "past_due" | "unpaid" | "canceled" | "paused";

export type PlanEffect = "plan_active" | "grace" | "plan_frozen" | "none";

export function planEffect(status: string): PlanEffect {
  if (status === "active" || status === "trialing") return "plan_active";
  if (status === "past_due" || status === "unpaid") return "grace";
  if (status === "canceled" || status === "incomplete_expired") return "plan_frozen";
  return "none";
}

/** Grace starts at the first failed renewal and is never extended by later failure events. */
export function graceUntil(now: Date, existing: Date | null): Date {
  return existing ?? new Date(now.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000);
}

export function graceExpired(now: Date, until: Date | null): boolean {
  return until !== null && now.getTime() >= until.getTime();
}

/** Seats must cover every current member (one seat = one member), within bounds. */
export function seatsValid(seats: number, members: number): boolean {
  return Number.isInteger(seats) && seats >= Math.max(1, members) && seats <= MAX_SEATS;
}

export function monthlyTotalCents(seats: number): number {
  return seats * BILLING_PLAN.unitAmountCents;
}

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export const billingStatusLabel: Record<string, string> = {
  none: "Sem assinatura",
  incomplete: "Pagamento pendente",
  incomplete_expired: "Pagamento não concluído",
  trialing: "Em teste",
  active: "Ativa",
  past_due: "Pagamento em atraso (carência)",
  unpaid: "Não paga",
  canceled: "Cancelada",
  paused: "Pausada",
};

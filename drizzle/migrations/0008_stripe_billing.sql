CREATE TABLE public.billing_subscriptions (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  stripe_customer_id text NOT NULL,
  stripe_subscription_id text UNIQUE,
  status text NOT NULL DEFAULT 'none',
  seats integer NOT NULL DEFAULT 0 CHECK (seats BETWEEN 0 AND 10000),
  price_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  grace_until timestamptz,
  suspended_by_billing boolean NOT NULL DEFAULT false,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.billing_subscriptions TO authenticated;
GRANT ALL ON public.billing_subscriptions TO service_role;
ALTER TABLE public.billing_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners admins operators read billing" ON public.billing_subscriptions FOR SELECT TO authenticated
  USING (public.is_workspace_admin(workspace_id) OR public.is_workspace_owner_any(workspace_id) OR public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE public.billing_events (
  event_id text PRIMARY KEY,
  type text NOT NULL,
  workspace_id uuid,
  outcome text NOT NULL DEFAULT 'processing',
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
GRANT SELECT ON public.billing_events TO authenticated;
GRANT ALL ON public.billing_events TO service_role;
ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read billing events" ON public.billing_events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'));

-- Returns true when the event must be processed (new, or a previous attempt failed).
CREATE OR REPLACE FUNCTION public.billing_record_event(_event_id text, _type text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n int;
BEGIN
  INSERT INTO billing_events (event_id, type) VALUES (_event_id, _type) ON CONFLICT (event_id) DO NOTHING;
  GET DIAGNOSTICS _n = ROW_COUNT;
  IF _n = 1 THEN RETURN true; END IF;
  UPDATE billing_events SET outcome = 'processing', received_at = now() WHERE event_id = _event_id AND outcome = 'error';
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n = 1;
END $$;

CREATE OR REPLACE FUNCTION public.billing_finish_event(_event_id text, _outcome text, _ws uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE billing_events SET outcome = _outcome, workspace_id = coalesce(_ws, workspace_id), processed_at = now() WHERE event_id = _event_id;
$$;

CREATE OR REPLACE FUNCTION public.billing_set_customer(_ws uuid, _env text, _customer text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO billing_subscriptions (workspace_id, environment, stripe_customer_id) VALUES (_ws, _env, _customer)
  ON CONFLICT (workspace_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id, environment = EXCLUDED.environment
  WHERE billing_subscriptions.stripe_subscription_id IS NULL;
END $$;

-- Applies the subscription state read from the Stripe API (never from the client or checkout return URL).
CREATE OR REPLACE FUNCTION public.billing_apply_subscription(
  _ws uuid, _env text, _customer text, _sub text, _status text, _seats integer, _price text,
  _period_end timestamptz, _cancel_at_end boolean, _source text, _grace_days integer DEFAULT 7
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _prev billing_subscriptions%ROWTYPE;
  _plan workspace_plans%ROWTYPE;
  _wstatus text;
  _grace timestamptz;
  _susp boolean;
  _members int;
  _effect text := 'none';
BEGIN
  SELECT status INTO _wstatus FROM workspaces WHERE id = _ws FOR UPDATE;
  IF _wstatus IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT * INTO _prev FROM billing_subscriptions WHERE workspace_id = _ws FOR UPDATE;
  IF FOUND AND _prev.stripe_customer_id <> _customer THEN RAISE EXCEPTION 'customer_mismatch'; END IF;
  SELECT * INTO _plan FROM workspace_plans WHERE workspace_id = _ws FOR UPDATE;
  _susp := coalesce(_prev.suspended_by_billing, false);
  _grace := _prev.grace_until;

  IF _status IN ('active','trialing') THEN
    _grace := NULL;
    UPDATE workspace_plans SET plan_key = 'stripe_per_member', max_members = greatest(_seats, 1), billing_note = 'Stripe', updated_at = now() WHERE workspace_id = _ws;
    _effect := 'plan_active';
    IF _susp AND _wstatus = 'suspended' THEN
      UPDATE workspaces SET status = 'active' WHERE id = _ws;
      _effect := 'reactivated';
    END IF;
    _susp := false;
  ELSIF _status IN ('past_due','unpaid') THEN
    _grace := coalesce(_grace, now() + make_interval(days => _grace_days));
    _effect := 'grace';
    IF now() >= _grace AND _wstatus = 'active' THEN
      UPDATE workspaces SET status = 'suspended' WHERE id = _ws;
      _susp := true;
      _effect := 'suspended_delinquent';
    END IF;
  ELSIF _status IN ('canceled','incomplete_expired') THEN
    _grace := NULL;
    SELECT count(*) INTO _members FROM memberships WHERE workspace_id = _ws;
    UPDATE workspace_plans SET plan_key = 'no_subscription', max_members = greatest(_members, 1), billing_note = 'Assinatura encerrada', updated_at = now() WHERE workspace_id = _ws;
    _effect := 'plan_frozen';
  END IF;

  INSERT INTO billing_subscriptions AS b (workspace_id, environment, stripe_customer_id, stripe_subscription_id, status, seats, price_id,
    current_period_end, cancel_at_period_end, grace_until, suspended_by_billing, synced_at)
  VALUES (_ws, _env, _customer, _sub, _status, _seats, _price, _period_end, _cancel_at_end, _grace, _susp, now())
  ON CONFLICT (workspace_id) DO UPDATE SET environment = EXCLUDED.environment, stripe_subscription_id = EXCLUDED.stripe_subscription_id,
    status = EXCLUDED.status, seats = EXCLUDED.seats, price_id = EXCLUDED.price_id, current_period_end = EXCLUDED.current_period_end,
    cancel_at_period_end = EXCLUDED.cancel_at_period_end, grace_until = EXCLUDED.grace_until,
    suspended_by_billing = EXCLUDED.suspended_by_billing, synced_at = now();

  INSERT INTO admin_audit (workspace_id, actor_id, action, detail) VALUES (_ws, '00000000-0000-0000-0000-000000000000', 'billing_' || _source,
    jsonb_build_object('status', _status, 'previous_status', _prev.status, 'seats', _seats, 'previous_max_members', _plan.max_members,
      'diverged', (_prev.status IS DISTINCT FROM _status) OR (_status IN ('active','trialing') AND _plan.max_members IS DISTINCT FROM _seats),
      'effect', _effect));
  RETURN jsonb_build_object('effect', _effect, 'previous_status', _prev.status, 'previous_max_members', _plan.max_members);
END $$;

-- Grace expiry sweep (for a scheduled caller): suspends delinquent orgs whose grace has ended.
CREATE OR REPLACE FUNCTION public.billing_enforce_grace() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r record; _n int := 0;
BEGIN
  FOR _r IN SELECT b.workspace_id FROM billing_subscriptions b JOIN workspaces w ON w.id = b.workspace_id
    WHERE b.status IN ('past_due','unpaid') AND b.grace_until <= now() AND w.status = 'active' FOR UPDATE OF b, w
  LOOP
    UPDATE workspaces SET status = 'suspended' WHERE id = _r.workspace_id;
    UPDATE billing_subscriptions SET suspended_by_billing = true WHERE workspace_id = _r.workspace_id;
    INSERT INTO admin_audit (workspace_id, actor_id, action, detail) VALUES (_r.workspace_id, '00000000-0000-0000-0000-000000000000', 'billing_grace_expired', '{}'::jsonb);
    _n := _n + 1;
  END LOOP;
  RETURN _n;
END $$;

REVOKE ALL ON FUNCTION public.billing_record_event(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.billing_finish_event(text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.billing_set_customer(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.billing_apply_subscription(uuid, text, text, text, text, integer, text, timestamptz, boolean, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.billing_enforce_grace() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_record_event(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.billing_finish_event(text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.billing_set_customer(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.billing_apply_subscription(uuid, text, text, text, text, integer, text, timestamptz, boolean, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.billing_enforce_grace() TO service_role;
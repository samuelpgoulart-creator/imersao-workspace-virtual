CREATE TYPE public.app_role AS ENUM ('platform_admin');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = _user_id AND role = _role)
$$;

ALTER TABLE public.workspaces ADD COLUMN template_key text NOT NULL DEFAULT 'custom';
ALTER TABLE public.workspaces ADD COLUMN enabled_modes text[] NOT NULL DEFAULT '{work,teaching}';
ALTER TABLE public.workspaces ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','offboarding','closed'));
ALTER TABLE public.workspaces ADD COLUMN display_name text CHECK (display_name IS NULL OR char_length(display_name) BETWEEN 1 AND 80);
ALTER TABLE public.workspaces ADD COLUMN accent_key text NOT NULL DEFAULT 'coral' CHECK (accent_key IN ('coral','roxo','cinza'));
ALTER TABLE public.workspaces ADD COLUMN closure_requested_at timestamptz;
ALTER TABLE public.workspaces ADD COLUMN purge_after timestamptz;
ALTER TABLE public.workspaces ADD CONSTRAINT workspaces_modes_valid CHECK (enabled_modes <@ ARRAY['work','teaching']::text[] AND cardinality(enabled_modes) >= 1);

CREATE TABLE public.workspace_plans (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  plan_key text NOT NULL DEFAULT 'pilot',
  max_members int NOT NULL DEFAULT 25 CHECK (max_members BETWEEN 1 AND 10000),
  max_classes int NOT NULL DEFAULT 5 CHECK (max_classes BETWEEN 0 AND 1000),
  agent_runs_month int NOT NULL DEFAULT 30 CHECK (agent_runs_month BETWEEN 0 AND 100000),
  billing_note text NOT NULL DEFAULT 'Cobrança manual' CHECK (char_length(billing_note) <= 500),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.workspace_plans (workspace_id) SELECT id FROM public.workspaces ON CONFLICT DO NOTHING;

CREATE TABLE public.admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid,
  actor_id uuid NOT NULL,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.workspace_plans, public.admin_audit TO authenticated;
GRANT ALL ON public.workspace_plans, public.admin_audit TO service_role;
ALTER TABLE public.workspace_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit ENABLE ROW LEVEL SECURITY;

-- Access now requires an active workspace (suspension/offboarding cut data, channels, media and AI).
CREATE OR REPLACE FUNCTION public.is_workspace_member(_ws uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  select exists (select 1 from public.memberships m join public.workspaces w on w.id = m.workspace_id
    where m.workspace_id = _ws and m.user_id = auth.uid() and w.status = 'active')
$$;
CREATE OR REPLACE FUNCTION public.is_workspace_worker(_ws uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
    WHERE m.workspace_id = _ws AND m.user_id = auth.uid() AND m.role <> 'guest' AND w.status = 'active')
$$;
CREATE OR REPLACE FUNCTION public.workspace_role_of(_ws uuid) RETURNS workspace_role
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  select m.role from public.memberships m join public.workspaces w on w.id = m.workspace_id
  where m.workspace_id = _ws and m.user_id = auth.uid() and w.status = 'active'
$$;
CREATE OR REPLACE FUNCTION public.is_workspace_admin(_ws uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
    WHERE m.workspace_id = _ws AND m.user_id = auth.uid() AND m.role IN ('owner','admin') AND w.status = 'active')
$$;
CREATE OR REPLACE FUNCTION public.class_role_of(_class uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT cm.role FROM class_members cm
  JOIN memberships m ON m.workspace_id = cm.workspace_id AND m.user_id = cm.user_id
  JOIN workspaces w ON w.id = cm.workspace_id AND w.status = 'active'
  WHERE cm.class_id = _class AND cm.user_id = auth.uid()
$$;
-- Raw owner check, valid in any non-closed state (export / cancel closure).
CREATE OR REPLACE FUNCTION public.is_workspace_owner_any(_ws uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
    WHERE m.workspace_id = _ws AND m.user_id = auth.uid() AND m.role = 'owner' AND w.status <> 'closed')
$$;

CREATE POLICY "Members or operators read plan" ON public.workspace_plans FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id) OR public.is_workspace_owner_any(workspace_id) OR public.has_role(auth.uid(), 'platform_admin'));
CREATE POLICY "Operators or owners read audit" ON public.admin_audit FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'platform_admin') OR (workspace_id IS NOT NULL AND public.is_workspace_owner_any(workspace_id)));
CREATE POLICY "Operators read all workspaces" ON public.workspaces FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'platform_admin') OR public.is_workspace_owner_any(id));

-- Limits enforced on the server
CREATE OR REPLACE FUNCTION public.accept_invitation(_token text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare _uid uuid := auth.uid(); _inv public.invitations%rowtype; _email text := lower(auth.jwt() ->> 'email'); _st text; _max int; _n int;
begin
  if _uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into _inv from public.invitations
    where token_hash = encode(extensions.digest(coalesce(_token, ''), 'sha256'), 'hex') for update;
  if not found or _inv.revoked_at is not null or _inv.expires_at <= now() or _inv.use_count >= _inv.max_uses then
    raise exception 'invalid_invitation' using errcode = '22023';
  end if;
  if _email is null or _email <> _inv.email then raise exception 'email_mismatch' using errcode = '42501'; end if;
  if exists (select 1 from public.memberships where workspace_id = _inv.workspace_id and user_id = _uid) then return _inv.workspace_id; end if;
  select status into _st from public.workspaces where id = _inv.workspace_id for update;
  if _st <> 'active' then raise exception 'workspace_inactive' using errcode = '42501'; end if;
  select coalesce(max_members, 25) into _max from public.workspace_plans where workspace_id = _inv.workspace_id;
  select count(*) into _n from public.memberships where workspace_id = _inv.workspace_id;
  if _n >= coalesce(_max, 25) then raise exception 'plan_limit_members' using errcode = '54000'; end if;
  insert into public.memberships (workspace_id, user_id, role) values (_inv.workspace_id, _uid, _inv.role);
  update public.invitations set use_count = use_count + 1 where id = _inv.id;
  return _inv.workspace_id;
end $function$;

CREATE OR REPLACE FUNCTION public.create_invitation(_ws uuid, _email text, _role workspace_role, _ttl_hours integer DEFAULT 168)
RETURNS TABLE(invitation_id uuid, token text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare _caller public.workspace_role := public.workspace_role_of(_ws); _token text; _id uuid; _recent integer; _max int; _n int;
begin
  if _caller is null or _caller not in ('owner', 'admin') then raise exception 'forbidden' using errcode = '42501'; end if;
  if _role = 'owner' or (_caller = 'admin' and _role = 'admin') then raise exception 'role_not_allowed' using errcode = '42501'; end if;
  if _ttl_hours < 1 or _ttl_hours > 720 then raise exception 'invalid_ttl' using errcode = '22023'; end if;
  select count(*) into _recent from public.invitations where workspace_id = _ws and created_at > now() - interval '24 hours';
  if _recent >= 50 then raise exception 'rate_limited' using errcode = '54000'; end if;
  select max_members into _max from public.workspace_plans where workspace_id = _ws;
  select count(*) into _n from public.memberships where workspace_id = _ws;
  if _n >= coalesce(_max, 25) then raise exception 'plan_limit_members' using errcode = '54000'; end if;
  _token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.invitations (workspace_id, email, role, token_hash, expires_at, created_by)
  values (_ws, lower(btrim(_email)), _role, encode(extensions.digest(_token, 'sha256'), 'hex'), now() + make_interval(hours => _ttl_hours), auth.uid())
  returning id into _id;
  return query select _id, _token;
end $function$;

CREATE OR REPLACE FUNCTION public.create_workspace(_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare _uid uuid := auth.uid(); _ws uuid; _count integer;
begin
  if _uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select count(*) into _count from public.workspaces where created_by = _uid;
  if _count >= 10 then raise exception 'workspace_limit' using errcode = '54000'; end if;
  insert into public.workspaces (name, created_by) values (btrim(_name), _uid) returning id into _ws;
  insert into public.memberships (workspace_id, user_id, role) values (_ws, _uid, 'owner');
  insert into public.chat_channels (workspace_id, key) values (_ws, 'office');
  insert into public.workspace_plans (workspace_id) values (_ws);
  return _ws;
end $function$;

CREATE OR REPLACE FUNCTION public.mode_enabled(_ws uuid, _mode text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM workspaces WHERE id = _ws AND _mode = ANY(enabled_modes))
$$;

CREATE OR REPLACE FUNCTION public.create_course(_ws uuid, _title text, _description text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT public.is_workspace_admin(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.mode_enabled(_ws, 'teaching') THEN RAISE EXCEPTION 'mode_disabled'; END IF;
  INSERT INTO courses (workspace_id, title, description, created_by) VALUES (_ws, btrim(_title), coalesce(btrim(_description), ''), auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.create_class(_course uuid, _name text, _time_zone text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid; _max int;
BEGIN
  SELECT workspace_id INTO _ws FROM courses WHERE id = _course;
  IF _ws IS NULL OR NOT public.is_workspace_admin(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.mode_enabled(_ws, 'teaching') THEN RAISE EXCEPTION 'mode_disabled'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = _time_zone) THEN RAISE EXCEPTION 'invalid_time_zone'; END IF;
  PERFORM 1 FROM workspaces WHERE id = _ws FOR UPDATE;
  SELECT max_classes INTO _max FROM workspace_plans WHERE workspace_id = _ws;
  IF (SELECT count(*) FROM classes WHERE workspace_id = _ws) >= coalesce(_max, 5) THEN RAISE EXCEPTION 'plan_limit_classes'; END IF;
  INSERT INTO classes (workspace_id, course_id, name, time_zone, created_by) VALUES (_ws, _course, btrim(_name), _time_zone, auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.enqueue_project_agent_run(_project uuid, _briefing text, _document_ids uuid[], _client_request_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid; _ok int; _month date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
BEGIN
  SELECT workspace_id INTO _ws FROM projects WHERE id = _project;
  IF _ws IS NULL OR NOT public.is_workspace_worker(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.mode_enabled(_ws, 'work') THEN RAISE EXCEPTION 'mode_disabled'; END IF;
  SELECT id INTO _id FROM agent_runs WHERE workspace_id = _ws AND requested_by = auth.uid() AND client_request_id = _client_request_id;
  IF _id IS NOT NULL THEN RETURN _id; END IF;
  _document_ids := coalesce(_document_ids, '{}');
  IF cardinality(_document_ids) > 10 THEN RAISE EXCEPTION 'too_many_documents'; END IF;
  IF (SELECT count(*) FROM project_documents WHERE id = ANY(_document_ids) AND project_id = _project AND workspace_id = _ws)
     <> cardinality(ARRAY(SELECT DISTINCT unnest(_document_ids))) THEN
    RAISE EXCEPTION 'document_not_accessible';
  END IF;
  INSERT INTO agent_quotas (workspace_id, runs_limit) VALUES (_ws, coalesce((SELECT agent_runs_month FROM workspace_plans WHERE workspace_id = _ws), 30)) ON CONFLICT DO NOTHING;
  UPDATE agent_quotas SET runs_limit = coalesce((SELECT agent_runs_month FROM workspace_plans WHERE workspace_id = _ws), runs_limit) WHERE workspace_id = _ws;
  UPDATE agent_quotas SET period_start = _month, runs_used = 0 WHERE workspace_id = _ws AND period_start < _month;
  UPDATE agent_quotas SET runs_used = runs_used + 1 WHERE workspace_id = _ws AND runs_used < runs_limit;
  GET DIAGNOSTICS _ok = ROW_COUNT;
  IF _ok = 0 THEN RAISE EXCEPTION 'quota_exceeded'; END IF;
  INSERT INTO agent_runs (workspace_id, project_id, requested_by, client_request_id, briefing, document_ids)
  VALUES (_ws, _project, auth.uid(), _client_request_id, _briefing, ARRAY(SELECT DISTINCT unnest(_document_ids)))
  RETURNING id INTO _id;
  RETURN _id;
END $$;

-- Platform operations (platform_admin only, audited)
CREATE OR REPLACE FUNCTION public._require_operator() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'platform_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.provision_workspace(_name text, _template text, _owner_email text, _time_zone text)
RETURNS TABLE(workspace_id uuid, owner_token text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE _ws uuid; _token text; _modes text[]; _members int; _classes int; _runs int;
BEGIN
  PERFORM public._require_operator();
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = _time_zone) THEN RAISE EXCEPTION 'invalid_time_zone'; END IF;
  CASE _template
    WHEN 'work' THEN _modes := '{work}'; _members := 25; _classes := 0; _runs := 30;
    WHEN 'teaching' THEN _modes := '{teaching}'; _members := 40; _classes := 5; _runs := 0;
    WHEN 'hybrid' THEN _modes := '{work,teaching}'; _members := 40; _classes := 5; _runs := 30;
    ELSE RAISE EXCEPTION 'invalid_template';
  END CASE;
  INSERT INTO workspaces (name, created_by, template_key, enabled_modes, time_zone) VALUES (btrim(_name), auth.uid(), _template, _modes, _time_zone) RETURNING id INTO _ws;
  INSERT INTO chat_channels (workspace_id, key) VALUES (_ws, 'office');
  INSERT INTO workspace_plans (workspace_id, max_members, max_classes, agent_runs_month) VALUES (_ws, _members, _classes, _runs);
  INSERT INTO agent_quotas (workspace_id, runs_limit) VALUES (_ws, _runs);
  _token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO invitations (workspace_id, email, role, token_hash, expires_at, created_by)
  VALUES (_ws, lower(btrim(_owner_email)), 'owner', encode(digest(_token, 'sha256'), 'hex'), now() + interval '7 days', auth.uid());
  INSERT INTO admin_audit (workspace_id, actor_id, action, detail) VALUES (_ws, auth.uid(), 'provision', jsonb_build_object('template', _template, 'owner_email', lower(btrim(_owner_email))));
  RETURN QUERY SELECT _ws, _token;
END $$;

CREATE OR REPLACE FUNCTION public.set_workspace_plan(_ws uuid, _members int, _classes int, _runs int, _modes text[], _note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._require_operator();
  UPDATE workspace_plans SET max_members = _members, max_classes = _classes, agent_runs_month = _runs, billing_note = coalesce(_note, ''), updated_at = now() WHERE workspace_id = _ws;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  UPDATE workspaces SET enabled_modes = _modes WHERE id = _ws;
  UPDATE agent_quotas SET runs_limit = _runs WHERE workspace_id = _ws;
  INSERT INTO admin_audit (workspace_id, actor_id, action, detail) VALUES (_ws, auth.uid(), 'set_plan', jsonb_build_object('members', _members, 'classes', _classes, 'runs', _runs, 'modes', _modes));
END $$;

CREATE OR REPLACE FUNCTION public.set_workspace_status(_ws uuid, _status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _cur text;
BEGIN
  PERFORM public._require_operator();
  SELECT status INTO _cur FROM workspaces WHERE id = _ws FOR UPDATE;
  IF _cur IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  IF _status NOT IN ('active','suspended') OR _cur = 'closed' THEN RAISE EXCEPTION 'invalid_transition'; END IF;
  UPDATE workspaces SET status = _status, closure_requested_at = CASE WHEN _status = 'active' THEN NULL ELSE closure_requested_at END,
    purge_after = CASE WHEN _status = 'active' THEN NULL ELSE purge_after END WHERE id = _ws;
  INSERT INTO admin_audit (workspace_id, actor_id, action, detail) VALUES (_ws, auth.uid(), 'set_status', jsonb_build_object('from', _cur, 'to', _status));
END $$;

-- Purge: only after the retention window; deletes the workspace and every row that cascades from it.
CREATE OR REPLACE FUNCTION public.purge_workspace(_ws uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _w workspaces%ROWTYPE;
BEGIN
  PERFORM public._require_operator();
  SELECT * INTO _w FROM workspaces WHERE id = _ws FOR UPDATE;
  IF _w.id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  IF _w.status <> 'offboarding' OR _w.purge_after IS NULL OR _w.purge_after > now() THEN RAISE EXCEPTION 'retention_not_elapsed'; END IF;
  INSERT INTO admin_audit (workspace_id, actor_id, action, detail) VALUES (NULL, auth.uid(), 'purge', jsonb_build_object('workspace_id', _ws, 'name', _w.name));
  DELETE FROM agent_usage WHERE workspace_id = _ws;
  DELETE FROM workspaces WHERE id = _ws;
END $$;

-- Owner self-service
CREATE OR REPLACE FUNCTION public.update_workspace_branding(_ws uuid, _display_name text, _accent text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.workspace_role_of(_ws) IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE workspaces SET display_name = nullif(btrim(_display_name), ''), accent_key = _accent WHERE id = _ws;
  INSERT INTO admin_audit (workspace_id, actor_id, action, detail) VALUES (_ws, auth.uid(), 'branding', jsonb_build_object('accent', _accent));
END $$;

CREATE OR REPLACE FUNCTION public.request_workspace_closure(_ws uuid, _confirm_name text) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _w workspaces%ROWTYPE;
BEGIN
  IF NOT public.is_workspace_owner_any(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO _w FROM workspaces WHERE id = _ws FOR UPDATE;
  IF _w.name <> btrim(_confirm_name) THEN RAISE EXCEPTION 'confirm_mismatch'; END IF;
  IF _w.status = 'offboarding' THEN RETURN _w.purge_after; END IF;
  UPDATE workspaces SET status = 'offboarding', closure_requested_at = now(), purge_after = now() + interval '30 days' WHERE id = _ws;
  UPDATE invitations SET revoked_at = now() WHERE workspace_id = _ws AND revoked_at IS NULL;
  INSERT INTO admin_audit (workspace_id, actor_id, action) VALUES (_ws, auth.uid(), 'closure_requested');
  RETURN now() + interval '30 days';
END $$;

CREATE OR REPLACE FUNCTION public.cancel_workspace_closure(_ws uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_workspace_owner_any(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE workspaces SET status = 'active', closure_requested_at = NULL, purge_after = NULL WHERE id = _ws AND status = 'offboarding';
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_transition'; END IF;
  INSERT INTO admin_audit (workspace_id, actor_id, action) VALUES (_ws, auth.uid(), 'closure_cancelled');
END $$;

-- Usage metering (counts derived from the data itself)
CREATE OR REPLACE FUNCTION public.workspace_usage(_ws uuid)
RETURNS TABLE(members int, max_members int, classes int, max_classes int, agent_runs_month int, agent_runs_limit int, agent_tokens_month bigint, messages_month int, lessons_month int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _m date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
BEGIN
  IF NOT (public.is_workspace_admin(_ws) OR public.is_workspace_owner_any(_ws) OR public.has_role(auth.uid(), 'platform_admin')) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT
    (SELECT count(*)::int FROM memberships WHERE workspace_id = _ws),
    (SELECT p.max_members FROM workspace_plans p WHERE p.workspace_id = _ws),
    (SELECT count(*)::int FROM classes WHERE workspace_id = _ws),
    (SELECT p.max_classes FROM workspace_plans p WHERE p.workspace_id = _ws),
    (SELECT count(*)::int FROM agent_runs WHERE workspace_id = _ws AND created_at >= _m),
    (SELECT p.agent_runs_month FROM workspace_plans p WHERE p.workspace_id = _ws),
    (SELECT coalesce(sum(input_tokens + output_tokens), 0)::bigint FROM agent_usage WHERE workspace_id = _ws AND created_at >= _m),
    (SELECT count(*)::int FROM messages WHERE workspace_id = _ws AND created_at >= _m) + (SELECT count(*)::int FROM lesson_messages WHERE workspace_id = _ws AND created_at >= _m),
    (SELECT count(*)::int FROM lessons WHERE workspace_id = _ws AND live_at >= _m);
END $$;

-- Authorized export (owner only). Excludes secrets: invitation token hashes and other organizations' data.
CREATE OR REPLACE FUNCTION public.export_workspace(_ws uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _r jsonb;
BEGIN
  IF NOT public.is_workspace_owner_any(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT jsonb_build_object(
    'format', 'imersao-workspace-export/v1',
    'exported_at', now(),
    'workspace', (SELECT to_jsonb(w) - 'created_by' FROM workspaces w WHERE id = _ws),
    'plan', (SELECT to_jsonb(p) FROM workspace_plans p WHERE workspace_id = _ws),
    'members', (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'display_name', pr.display_name, 'joined_at', m.created_at)), '[]') FROM memberships m LEFT JOIN profiles pr ON pr.id = m.user_id WHERE m.workspace_id = _ws),
    'invitations', (SELECT coalesce(jsonb_agg(to_jsonb(i) - 'token_hash'), '[]') FROM invitations i WHERE workspace_id = _ws),
    'office_messages', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM messages x WHERE workspace_id = _ws),
    'projects', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM projects x WHERE workspace_id = _ws),
    'project_documents', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM project_documents x WHERE workspace_id = _ws),
    'tasks', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM tasks x WHERE workspace_id = _ws),
    'agent_runs', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM agent_runs x WHERE workspace_id = _ws),
    'agent_usage', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM agent_usage x WHERE workspace_id = _ws),
    'courses', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM courses x WHERE workspace_id = _ws),
    'classes', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM classes x WHERE workspace_id = _ws),
    'class_members', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM class_members x WHERE workspace_id = _ws),
    'lessons', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM lessons x WHERE workspace_id = _ws),
    'lesson_materials', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM lesson_materials x WHERE workspace_id = _ws),
    'lesson_activities', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM lesson_activities x WHERE workspace_id = _ws),
    'activity_submissions', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM activity_submissions x WHERE workspace_id = _ws),
    'lesson_attendance', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM lesson_attendance x WHERE workspace_id = _ws),
    'lesson_messages', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM lesson_messages x WHERE workspace_id = _ws),
    'lesson_polls', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM lesson_polls x WHERE workspace_id = _ws),
    'lesson_poll_votes', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM lesson_poll_votes x WHERE workspace_id = _ws),
    'lesson_presence_intervals', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM lesson_presence_intervals x WHERE workspace_id = _ws),
    'admin_audit', (SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]') FROM admin_audit x WHERE workspace_id = _ws)
  ) INTO _r;
  INSERT INTO admin_audit (workspace_id, actor_id, action) VALUES (_ws, auth.uid(), 'export');
  RETURN _r;
END $$;

REVOKE ALL ON FUNCTION public._require_operator(), public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
REVOKE ALL ON FUNCTION public._require_operator() FROM authenticated;
REVOKE ALL ON FUNCTION public.is_workspace_owner_any(uuid), public.mode_enabled(uuid,text), public.provision_workspace(text,text,text,text), public.set_workspace_plan(uuid,int,int,int,text[],text),
  public.set_workspace_status(uuid,text), public.purge_workspace(uuid), public.update_workspace_branding(uuid,text,text), public.request_workspace_closure(uuid,text),
  public.cancel_workspace_closure(uuid), public.workspace_usage(uuid), public.export_workspace(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_owner_any(uuid), public.mode_enabled(uuid,text), public.provision_workspace(text,text,text,text), public.set_workspace_plan(uuid,int,int,int,text[],text),
  public.set_workspace_status(uuid,text), public.purge_workspace(uuid), public.update_workspace_branding(uuid,text,text), public.request_workspace_closure(uuid,text),
  public.cancel_workspace_closure(uuid), public.workspace_usage(uuid), public.export_workspace(uuid) TO authenticated;
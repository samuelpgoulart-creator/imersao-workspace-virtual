
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id)
);
CREATE TABLE public.project_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 20000),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, workspace_id) REFERENCES public.projects(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id uuid NOT NULL,
  agent_key text NOT NULL DEFAULT 'projects' CHECK (agent_key = 'projects'),
  requested_by uuid NOT NULL,
  client_request_id uuid NOT NULL,
  briefing text NOT NULL CHECK (char_length(briefing) BETWEEN 10 AND 8000),
  document_ids uuid[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','succeeded','failed','cancelled')),
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 3,
  lease_until timestamptz,
  model text,
  result jsonb,
  result_version int NOT NULL DEFAULT 0,
  error text,
  approved_by uuid,
  approved_version int,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  UNIQUE (workspace_id, requested_by, client_request_id),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (project_id, workspace_id) REFERENCES public.projects(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','done')),
  assignee_id uuid,
  due_date date,
  source_run_id uuid,
  source_item_key text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, workspace_id) REFERENCES public.projects(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (source_run_id, workspace_id) REFERENCES public.agent_runs(id, workspace_id),
  UNIQUE (source_run_id, source_item_key)
);
CREATE TABLE public.agent_quotas (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  period_start date NOT NULL DEFAULT date_trunc('month', now() AT TIME ZONE 'UTC')::date,
  runs_used int NOT NULL DEFAULT 0 CHECK (runs_used >= 0),
  runs_limit int NOT NULL DEFAULT 30 CHECK (runs_limit >= 0)
);
CREATE TABLE public.agent_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  run_id uuid NOT NULL,
  user_id uuid NOT NULL,
  model text NOT NULL,
  attempt int NOT NULL,
  outcome text NOT NULL,
  input_tokens int NOT NULL DEFAULT 0,
  output_tokens int NOT NULL DEFAULT 0,
  duration_ms int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (run_id, workspace_id) REFERENCES public.agent_runs(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX ON public.agent_runs (status, lease_until);
CREATE INDEX ON public.tasks (project_id);

GRANT SELECT ON public.projects, public.project_documents, public.agent_runs, public.tasks, public.agent_quotas, public.agent_usage TO authenticated;
GRANT ALL ON public.projects, public.project_documents, public.agent_runs, public.tasks, public.agent_quotas, public.agent_usage TO service_role;

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_quotas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_usage ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_workspace_worker(_ws uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM memberships WHERE workspace_id = _ws AND user_id = auth.uid() AND role <> 'guest')
$$;

CREATE POLICY "Workers read projects" ON public.projects FOR SELECT TO authenticated USING (public.is_workspace_worker(workspace_id));
CREATE POLICY "Workers read documents" ON public.project_documents FOR SELECT TO authenticated USING (public.is_workspace_worker(workspace_id));
CREATE POLICY "Workers read runs" ON public.agent_runs FOR SELECT TO authenticated USING (public.is_workspace_worker(workspace_id));
CREATE POLICY "Workers read tasks" ON public.tasks FOR SELECT TO authenticated USING (public.is_workspace_worker(workspace_id));
CREATE POLICY "Workers read quota" ON public.agent_quotas FOR SELECT TO authenticated USING (public.is_workspace_worker(workspace_id));
CREATE POLICY "Admins read usage" ON public.agent_usage FOR SELECT TO authenticated USING (public.workspace_role_of(workspace_id) IN ('owner','admin') OR user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.create_project(_ws uuid, _name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT public.is_workspace_worker(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO projects (workspace_id, name, created_by) VALUES (_ws, btrim(_name), auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.add_project_document(_project uuid, _title text, _body text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM projects WHERE id = _project;
  IF _ws IS NULL OR NOT public.is_workspace_worker(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO project_documents (workspace_id, project_id, title, body, created_by)
  VALUES (_ws, _project, btrim(_title), _body, auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.create_task(_project uuid, _title text, _assignee uuid, _due date) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM projects WHERE id = _project;
  IF _ws IS NULL OR NOT public.is_workspace_worker(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _assignee IS NOT NULL AND NOT EXISTS (SELECT 1 FROM memberships WHERE workspace_id = _ws AND user_id = _assignee) THEN
    RAISE EXCEPTION 'invalid_assignee';
  END IF;
  INSERT INTO tasks (workspace_id, project_id, title, assignee_id, due_date, created_by)
  VALUES (_ws, _project, btrim(_title), _assignee, _due, auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.set_task_status(_task uuid, _status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM tasks WHERE id = _task;
  IF _ws IS NULL OR NOT public.is_workspace_worker(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE tasks SET status = _status WHERE id = _task;
END $$;

-- Enqueue: idempotent on client_request_id, validates documents belong to the same project, reserves quota atomically.
CREATE OR REPLACE FUNCTION public.enqueue_project_agent_run(_project uuid, _briefing text, _document_ids uuid[], _client_request_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid; _ok int; _month date := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
BEGIN
  SELECT workspace_id INTO _ws FROM projects WHERE id = _project;
  IF _ws IS NULL OR NOT public.is_workspace_worker(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT id INTO _id FROM agent_runs WHERE workspace_id = _ws AND requested_by = auth.uid() AND client_request_id = _client_request_id;
  IF _id IS NOT NULL THEN RETURN _id; END IF;
  _document_ids := coalesce(_document_ids, '{}');
  IF cardinality(_document_ids) > 10 THEN RAISE EXCEPTION 'too_many_documents'; END IF;
  IF (SELECT count(*) FROM project_documents WHERE id = ANY(_document_ids) AND project_id = _project AND workspace_id = _ws)
     <> cardinality(ARRAY(SELECT DISTINCT unnest(_document_ids))) THEN
    RAISE EXCEPTION 'document_not_accessible';
  END IF;
  INSERT INTO agent_quotas (workspace_id) VALUES (_ws) ON CONFLICT DO NOTHING;
  UPDATE agent_quotas SET period_start = _month, runs_used = 0 WHERE workspace_id = _ws AND period_start < _month;
  UPDATE agent_quotas SET runs_used = runs_used + 1 WHERE workspace_id = _ws AND runs_used < runs_limit;
  GET DIAGNOSTICS _ok = ROW_COUNT;
  IF _ok = 0 THEN RAISE EXCEPTION 'quota_exceeded'; END IF;
  INSERT INTO agent_runs (workspace_id, project_id, requested_by, client_request_id, briefing, document_ids)
  VALUES (_ws, _project, auth.uid(), _client_request_id, _briefing, ARRAY(SELECT DISTINCT unnest(_document_ids)))
  RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_agent_run(_run uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r agent_runs;
BEGIN
  SELECT * INTO r FROM agent_runs WHERE id = _run;
  IF r.id IS NULL OR NOT (r.requested_by = auth.uid() OR public.workspace_role_of(r.workspace_id) IN ('owner','admin')) THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE agent_runs SET status = 'cancelled', finished_at = now(), lease_until = NULL WHERE id = _run AND status IN ('queued','running');
END $$;

-- Approve: bound to result_version and to an authorized user; idempotent (unique source_run_id+item_key).
CREATE OR REPLACE FUNCTION public.approve_agent_run(_run uuid, _version int, _items jsonb) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r agent_runs; it jsonb; _assignee uuid; _due date; _n int := 0; _c int;
BEGIN
  SELECT * INTO r FROM agent_runs WHERE id = _run FOR UPDATE;
  IF r.id IS NULL OR NOT public.is_workspace_worker(r.workspace_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT (r.requested_by = auth.uid() OR public.workspace_role_of(r.workspace_id) IN ('owner','admin')) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF r.status <> 'succeeded' THEN RAISE EXCEPTION 'not_ready'; END IF;
  IF r.result_version <> _version THEN RAISE EXCEPTION 'stale_version'; END IF;
  IF r.approved_version IS NOT NULL THEN
    IF r.approved_version = _version THEN RETURN 0; END IF;
    RAISE EXCEPTION 'stale_version';
  END IF;
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) > 30 THEN RAISE EXCEPTION 'invalid_items'; END IF;
  FOR it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r.result->'tasks') t WHERE t->>'key' = it->>'key') THEN RAISE EXCEPTION 'invalid_items'; END IF;
    _assignee := NULLIF(it->>'assigneeId','')::uuid;
    IF _assignee IS NOT NULL AND NOT EXISTS (SELECT 1 FROM memberships WHERE workspace_id = r.workspace_id AND user_id = _assignee) THEN
      RAISE EXCEPTION 'invalid_assignee';
    END IF;
    _due := NULLIF(it->>'dueDate','')::date;
    INSERT INTO tasks (workspace_id, project_id, title, description, assignee_id, due_date, source_run_id, source_item_key, created_by)
    VALUES (r.workspace_id, r.project_id, left(btrim(it->>'title'), 200), left(coalesce(it->>'description',''), 2000), _assignee, _due, r.id, it->>'key', auth.uid())
    ON CONFLICT (source_run_id, source_item_key) DO NOTHING;
    GET DIAGNOSTICS _c = ROW_COUNT; _n := _n + _c;
  END LOOP;
  UPDATE agent_runs SET approved_by = auth.uid(), approved_version = _version, approved_at = now() WHERE id = _run;
  RETURN _n;
END $$;

-- Worker-only (service_role): claim with lease, complete, fail.
CREATE OR REPLACE FUNCTION public.claim_agent_run(_run uuid, _lease_seconds int) RETURNS SETOF public.agent_runs
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE agent_runs SET status = 'running', attempts = attempts + 1, started_at = coalesce(started_at, now()),
    lease_until = now() + make_interval(secs => _lease_seconds)
  WHERE id = _run AND attempts < max_attempts
    AND (status = 'queued' OR (status = 'running' AND lease_until < now()))
  RETURNING *;
$$;

CREATE OR REPLACE FUNCTION public.complete_agent_run(_run uuid, _attempt int, _model text, _result jsonb, _in int, _out int, _ms int) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r agent_runs;
BEGIN
  SELECT * INTO r FROM agent_runs WHERE id = _run FOR UPDATE;
  INSERT INTO agent_usage (workspace_id, run_id, user_id, model, attempt, outcome, input_tokens, output_tokens, duration_ms)
  VALUES (r.workspace_id, r.id, r.requested_by, _model, _attempt, CASE WHEN r.status = 'running' AND r.attempts = _attempt THEN 'succeeded' ELSE 'discarded' END, _in, _out, _ms);
  IF r.status <> 'running' OR r.attempts <> _attempt THEN RETURN false; END IF;
  UPDATE agent_runs SET status = 'succeeded', model = _model, result = _result, result_version = result_version + 1,
    error = NULL, lease_until = NULL, finished_at = now() WHERE id = _run;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.fail_agent_run(_run uuid, _attempt int, _model text, _error text, _retryable boolean, _in int, _out int, _ms int) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r agent_runs; _next text;
BEGIN
  SELECT * INTO r FROM agent_runs WHERE id = _run FOR UPDATE;
  INSERT INTO agent_usage (workspace_id, run_id, user_id, model, attempt, outcome, input_tokens, output_tokens, duration_ms)
  VALUES (r.workspace_id, r.id, r.requested_by, _model, _attempt, 'failed:' || left(_error, 60), _in, _out, _ms);
  IF r.status <> 'running' OR r.attempts <> _attempt THEN RETURN r.status; END IF;
  _next := CASE WHEN _retryable AND r.attempts < r.max_attempts THEN 'queued' ELSE 'failed' END;
  UPDATE agent_runs SET status = _next, error = left(_error, 300), lease_until = NULL,
    finished_at = CASE WHEN _next = 'failed' THEN now() ELSE NULL END WHERE id = _run;
  RETURN _next;
END $$;

REVOKE ALL ON FUNCTION public.claim_agent_run(uuid,int), public.complete_agent_run(uuid,int,text,jsonb,int,int,int), public.fail_agent_run(uuid,int,text,text,boolean,int,int,int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_agent_run(uuid,int), public.complete_agent_run(uuid,int,text,jsonb,int,int,int), public.fail_agent_run(uuid,int,text,text,boolean,int,int,int) TO service_role;
REVOKE ALL ON FUNCTION public.create_project(uuid,text), public.add_project_document(uuid,text,text), public.create_task(uuid,text,uuid,date), public.set_task_status(uuid,text), public.enqueue_project_agent_run(uuid,text,uuid[],uuid), public.cancel_agent_run(uuid), public.approve_agent_run(uuid,int,jsonb), public.is_workspace_worker(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_project(uuid,text), public.add_project_document(uuid,text,text), public.create_task(uuid,text,uuid,date), public.set_task_status(uuid,text), public.enqueue_project_agent_run(uuid,text,uuid[],uuid), public.cancel_agent_run(uuid), public.approve_agent_run(uuid,int,jsonb), public.is_workspace_worker(uuid) TO authenticated;

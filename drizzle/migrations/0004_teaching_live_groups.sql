ALTER TABLE public.lessons ADD COLUMN chat_mode text NOT NULL DEFAULT 'all' CHECK (chat_mode IN ('all','teachers','off'));
ALTER TABLE public.lessons ADD COLUMN groups_active boolean NOT NULL DEFAULT false;

CREATE TABLE public.lesson_stage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('presenter','speaker')),
  granted_by uuid NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid,
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX lesson_stage_active ON public.lesson_stage (lesson_id, user_id) WHERE revoked_at IS NULL;
CREATE TABLE public.lesson_hands (
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  user_id uuid NOT NULL,
  raised_at timestamptz,
  raise_count int NOT NULL DEFAULT 0,
  PRIMARY KEY (lesson_id, user_id),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  UNIQUE (id, lesson_id),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_group_members (
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  group_id uuid NOT NULL,
  user_id uuid NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lesson_id, user_id),
  FOREIGN KEY (group_id, lesson_id) REFERENCES public.lesson_groups(id, lesson_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  group_id uuid,
  author_id uuid NOT NULL,
  client_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (author_id, client_id),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (group_id, lesson_id) REFERENCES public.lesson_groups(id, lesson_id) ON DELETE CASCADE
);
CREATE INDEX ON public.lesson_messages (lesson_id, created_at);
CREATE TABLE public.lesson_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  question text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 300),
  options text[] NOT NULL CHECK (array_length(options, 1) BETWEEN 2 AND 6),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_poll_votes (
  workspace_id uuid NOT NULL,
  poll_id uuid NOT NULL,
  user_id uuid NOT NULL,
  option_index int NOT NULL CHECK (option_index >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id),
  FOREIGN KEY (poll_id, workspace_id) REFERENCES public.lesson_polls(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_presence_events (
  event_id text PRIMARY KEY,
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  user_id uuid NOT NULL,
  room text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('joined','left')),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_presence_intervals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  user_id uuid NOT NULL,
  room text NOT NULL,
  joined_at timestamptz NOT NULL,
  left_at timestamptz,
  source text NOT NULL DEFAULT 'provider' CHECK (source IN ('provider','correction')),
  superseded_by uuid,
  corrected_by uuid,
  correction_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (left_at IS NULL OR left_at >= joined_at),
  CHECK (source = 'provider' OR (corrected_by IS NOT NULL AND char_length(correction_reason) BETWEEN 3 AND 500)),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX ON public.lesson_presence_intervals (lesson_id, user_id);

GRANT SELECT ON public.lesson_stage, public.lesson_hands, public.lesson_groups, public.lesson_group_members, public.lesson_messages, public.lesson_polls, public.lesson_poll_votes, public.lesson_presence_intervals TO authenticated;
GRANT ALL ON public.lesson_stage, public.lesson_hands, public.lesson_groups, public.lesson_group_members, public.lesson_messages, public.lesson_polls, public.lesson_poll_votes, public.lesson_presence_events, public.lesson_presence_intervals TO service_role;
ALTER TABLE public.lesson_stage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_hands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_presence_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_presence_intervals ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.lesson_group_of(_lesson uuid, _user uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT gm.group_id FROM lesson_group_members gm JOIN lesson_groups g ON g.id = gm.group_id
  WHERE gm.lesson_id = _lesson AND gm.user_id = _user AND g.closed_at IS NULL
$$;

CREATE POLICY "Class reads stage" ON public.lesson_stage FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR public.student_sees_lesson(lesson_id));
CREATE POLICY "Class reads hands" ON public.lesson_hands FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR public.student_sees_lesson(lesson_id));
CREATE POLICY "Class reads groups" ON public.lesson_groups FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR public.student_sees_lesson(lesson_id));
CREATE POLICY "Teacher or self reads group membership" ON public.lesson_group_members FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR (user_id = auth.uid() AND public.student_sees_lesson(lesson_id)));
CREATE POLICY "Plenary or own group messages" ON public.lesson_messages FOR SELECT TO authenticated USING (
  public.lesson_class_role(lesson_id) = 'teacher'
  OR (public.student_sees_lesson(lesson_id) AND (group_id IS NULL OR group_id = public.lesson_group_of(lesson_id, auth.uid()))));
CREATE POLICY "Class reads polls" ON public.lesson_polls FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR public.student_sees_lesson(lesson_id));
CREATE POLICY "Teacher, own vote or closed results" ON public.lesson_poll_votes FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM lesson_polls p WHERE p.id = poll_id AND (public.lesson_class_role(p.lesson_id) = 'teacher'
    OR (public.student_sees_lesson(p.lesson_id) AND (user_id = auth.uid() OR p.status = 'closed')))));
CREATE POLICY "Teacher or self reads presence" ON public.lesson_presence_intervals FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR (user_id = auth.uid() AND public.student_sees_lesson(lesson_id)));

CREATE OR REPLACE FUNCTION public._require_teacher(_lesson uuid) RETURNS lessons
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons%ROWTYPE;
BEGIN
  SELECT * INTO _l FROM lessons WHERE id = _lesson;
  IF _l.id IS NULL OR public.class_role_of(_l.class_id) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN _l;
END $$;

CREATE OR REPLACE FUNCTION public.set_lesson_chat_mode(_lesson uuid, _mode text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._require_teacher(_lesson);
  IF _mode NOT IN ('all','teachers','off') THEN RAISE EXCEPTION 'invalid_mode'; END IF;
  UPDATE lessons SET chat_mode = _mode WHERE id = _lesson;
END $$;

CREATE OR REPLACE FUNCTION public.set_hand(_lesson uuid, _raised boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons%ROWTYPE;
BEGIN
  SELECT * INTO _l FROM lessons WHERE id = _lesson;
  IF _l.id IS NULL OR public.class_role_of(_l.class_id) IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _l.status <> 'live' THEN RAISE EXCEPTION 'lesson_not_live'; END IF;
  INSERT INTO lesson_hands (workspace_id, lesson_id, user_id, raised_at, raise_count)
  VALUES (_l.workspace_id, _lesson, auth.uid(), CASE WHEN _raised THEN now() END, CASE WHEN _raised THEN 1 ELSE 0 END)
  ON CONFLICT (lesson_id, user_id) DO UPDATE SET
    raise_count = lesson_hands.raise_count + CASE WHEN _raised AND lesson_hands.raised_at IS NULL THEN 1 ELSE 0 END,
    raised_at = CASE WHEN _raised THEN coalesce(lesson_hands.raised_at, now()) ELSE NULL END;
END $$;

-- Grant / revoke stage permission. Never turns devices on: it only allows or suspends publishing.
CREATE OR REPLACE FUNCTION public.set_stage(_lesson uuid, _user uuid, _kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons;
BEGIN
  _l := public._require_teacher(_lesson);
  IF _l.status <> 'live' THEN RAISE EXCEPTION 'lesson_not_live'; END IF;
  IF _kind IS NOT NULL AND _kind NOT IN ('presenter','speaker') THEN RAISE EXCEPTION 'invalid_kind'; END IF;
  UPDATE lesson_stage SET revoked_at = now(), revoked_by = auth.uid() WHERE lesson_id = _lesson AND user_id = _user AND revoked_at IS NULL;
  IF _kind IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM lesson_attendance WHERE lesson_id = _lesson AND user_id = _user AND status = 'admitted') THEN RAISE EXCEPTION 'not_admitted'; END IF;
    INSERT INTO lesson_stage (workspace_id, lesson_id, user_id, kind, granted_by) VALUES (_l.workspace_id, _lesson, _user, _kind, auth.uid());
    UPDATE lesson_hands SET raised_at = NULL WHERE lesson_id = _lesson AND user_id = _user;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.send_lesson_message(_lesson uuid, _group uuid, _client_id uuid, _body text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons%ROWTYPE; _r text; _id uuid; _clean text;
BEGIN
  SELECT * INTO _l FROM lessons WHERE id = _lesson;
  _r := CASE WHEN _l.id IS NULL THEN NULL ELSE public.class_role_of(_l.class_id) END;
  IF _r IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _l.status NOT IN ('open','live') THEN RAISE EXCEPTION 'lesson_not_open'; END IF;
  IF _r = 'student' THEN
    IF NOT EXISTS (SELECT 1 FROM lesson_attendance WHERE lesson_id = _lesson AND user_id = auth.uid() AND status = 'admitted') THEN RAISE EXCEPTION 'not_admitted'; END IF;
    IF _group IS NULL AND _l.chat_mode <> 'all' THEN RAISE EXCEPTION 'chat_closed'; END IF;
    IF _group IS NOT NULL AND _group IS DISTINCT FROM public.lesson_group_of(_lesson, auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  ELSIF _group IS NOT NULL AND NOT EXISTS (SELECT 1 FROM lesson_groups WHERE id = _group AND lesson_id = _lesson AND closed_at IS NULL) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF _l.chat_mode = 'off' AND _r = 'student' THEN RAISE EXCEPTION 'chat_closed'; END IF;
  _clean := btrim(regexp_replace(coalesce(_body, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'));
  IF char_length(_clean) = 0 THEN RAISE EXCEPTION 'empty_message'; END IF;
  IF (SELECT count(*) FROM lesson_messages WHERE author_id = auth.uid() AND created_at > now() - interval '10 seconds') >= 10 THEN RAISE EXCEPTION 'rate_limited'; END IF;
  INSERT INTO lesson_messages (workspace_id, lesson_id, group_id, author_id, client_id, body)
  VALUES (_l.workspace_id, _lesson, _group, auth.uid(), _client_id, left(_clean, 2000))
  ON CONFLICT (author_id, client_id) DO NOTHING RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.create_lesson_poll(_lesson uuid, _question text, _options text[]) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons; _id uuid;
BEGIN
  _l := public._require_teacher(_lesson);
  IF _l.status NOT IN ('open','live') THEN RAISE EXCEPTION 'lesson_not_open'; END IF;
  INSERT INTO lesson_polls (workspace_id, lesson_id, question, options, created_by)
  VALUES (_l.workspace_id, _lesson, btrim(_question), (SELECT array_agg(btrim(o)) FROM unnest(_options) o WHERE btrim(o) <> ''), auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.close_lesson_poll(_poll uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _lesson uuid;
BEGIN
  SELECT lesson_id INTO _lesson FROM lesson_polls WHERE id = _poll;
  IF _lesson IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  PERFORM public._require_teacher(_lesson);
  UPDATE lesson_polls SET status = 'closed' WHERE id = _poll;
END $$;

CREATE OR REPLACE FUNCTION public.vote_lesson_poll(_poll uuid, _option int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _p lesson_polls%ROWTYPE;
BEGIN
  SELECT * INTO _p FROM lesson_polls WHERE id = _poll;
  IF _p.id IS NULL OR public.lesson_class_role(_p.lesson_id) IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _p.status <> 'open' THEN RAISE EXCEPTION 'poll_closed'; END IF;
  IF _option < 0 OR _option >= array_length(_p.options, 1) THEN RAISE EXCEPTION 'invalid_option'; END IF;
  IF NOT EXISTS (SELECT 1 FROM lesson_attendance WHERE lesson_id = _p.lesson_id AND user_id = auth.uid() AND status = 'admitted') THEN RAISE EXCEPTION 'not_admitted'; END IF;
  INSERT INTO lesson_poll_votes (workspace_id, poll_id, user_id, option_index) VALUES (_p.workspace_id, _poll, auth.uid(), _option)
  ON CONFLICT (poll_id, user_id) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.start_lesson_groups(_lesson uuid, _names text[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons; _n text;
BEGIN
  _l := public._require_teacher(_lesson);
  IF _l.status <> 'live' THEN RAISE EXCEPTION 'lesson_not_live'; END IF;
  IF _l.groups_active THEN RAISE EXCEPTION 'groups_active'; END IF;
  IF coalesce(array_length(_names, 1), 0) NOT BETWEEN 1 AND 12 THEN RAISE EXCEPTION 'invalid_groups'; END IF;
  DELETE FROM lesson_group_members WHERE lesson_id = _lesson;
  FOREACH _n IN ARRAY _names LOOP
    INSERT INTO lesson_groups (workspace_id, lesson_id, name) VALUES (_l.workspace_id, _lesson, btrim(_n));
  END LOOP;
  UPDATE lessons SET groups_active = true WHERE id = _lesson;
END $$;

-- Returns the previous group (or NULL = plenary) so the server can eject from that media room.
CREATE OR REPLACE FUNCTION public.assign_lesson_group(_lesson uuid, _user uuid, _group uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons; _prev uuid;
BEGIN
  _l := public._require_teacher(_lesson);
  IF NOT _l.groups_active THEN RAISE EXCEPTION 'groups_inactive'; END IF;
  IF NOT EXISTS (SELECT 1 FROM class_members WHERE class_id = _l.class_id AND user_id = _user AND role = 'student') THEN RAISE EXCEPTION 'not_enrolled'; END IF;
  _prev := public.lesson_group_of(_lesson, _user);
  IF _group IS NULL THEN
    DELETE FROM lesson_group_members WHERE lesson_id = _lesson AND user_id = _user;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM lesson_groups WHERE id = _group AND lesson_id = _lesson AND closed_at IS NULL) THEN RAISE EXCEPTION 'forbidden'; END IF;
    INSERT INTO lesson_group_members (workspace_id, lesson_id, group_id, user_id) VALUES (_l.workspace_id, _lesson, _group, _user)
    ON CONFLICT (lesson_id, user_id) DO UPDATE SET group_id = EXCLUDED.group_id, assigned_at = now();
  END IF;
  RETURN _prev;
END $$;

CREATE OR REPLACE FUNCTION public.end_lesson_groups(_lesson uuid) RETURNS uuid[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ids uuid[];
BEGIN
  PERFORM public._require_teacher(_lesson);
  SELECT coalesce(array_agg(id), '{}') INTO _ids FROM lesson_groups WHERE lesson_id = _lesson AND closed_at IS NULL;
  UPDATE lesson_groups SET closed_at = now() WHERE lesson_id = _lesson AND closed_at IS NULL;
  DELETE FROM lesson_group_members WHERE lesson_id = _lesson;
  UPDATE lessons SET groups_active = false WHERE id = _lesson;
  RETURN _ids;
END $$;

-- Media access per target room (NULL = plenary). Server-side truth for tokens.
CREATE OR REPLACE FUNCTION public.lesson_room_access(_lesson uuid, _group uuid)
RETURNS TABLE(workspace_id uuid, class_role text, allowed boolean, reason text, can_publish boolean, can_screen boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons%ROWTYPE; _r text; _att text; _stage text; _mine uuid;
BEGIN
  SELECT * INTO _l FROM lessons WHERE id = _lesson;
  _r := CASE WHEN _l.id IS NULL THEN NULL ELSE public.class_role_of(_l.class_id) END;
  IF _r IS NULL THEN RETURN QUERY SELECT NULL::uuid, NULL::text, false, 'no_access', false, false; RETURN; END IF;
  IF _group IS NOT NULL AND NOT EXISTS (SELECT 1 FROM lesson_groups g WHERE g.id = _group AND g.lesson_id = _lesson AND g.closed_at IS NULL) THEN
    RETURN QUERY SELECT _l.workspace_id, _r, false, 'no_group', false, false; RETURN;
  END IF;
  IF _r = 'teacher' THEN
    IF _l.status NOT IN ('open','live') THEN RETURN QUERY SELECT _l.workspace_id, _r, false, 'lesson_not_open', false, false; RETURN; END IF;
    RETURN QUERY SELECT _l.workspace_id, _r, true, 'ok', true, true; RETURN;
  END IF;
  IF _l.status <> 'live' THEN RETURN QUERY SELECT _l.workspace_id, _r, false, 'lesson_not_live', false, false; RETURN; END IF;
  SELECT a.status INTO _att FROM lesson_attendance a WHERE a.lesson_id = _lesson AND a.user_id = auth.uid();
  IF _att IS DISTINCT FROM 'admitted' THEN RETURN QUERY SELECT _l.workspace_id, _r, false, 'not_admitted', false, false; RETURN; END IF;
  _mine := public.lesson_group_of(_lesson, auth.uid());
  IF _group IS NOT NULL THEN
    IF _group IS DISTINCT FROM _mine THEN RETURN QUERY SELECT _l.workspace_id, _r, false, 'wrong_room', false, false; RETURN; END IF;
    RETURN QUERY SELECT _l.workspace_id, _r, true, 'ok', true, false; RETURN;
  END IF;
  IF _mine IS NOT NULL THEN RETURN QUERY SELECT _l.workspace_id, _r, false, 'wrong_room', false, false; RETURN; END IF;
  SELECT s.kind INTO _stage FROM lesson_stage s WHERE s.lesson_id = _lesson AND s.user_id = auth.uid() AND s.revoked_at IS NULL;
  RETURN QUERY SELECT _l.workspace_id, _r, true, 'ok', _stage IS NOT NULL, _stage = 'presenter';
END $$;

-- Audited presence correction: original rows are kept and marked superseded.
CREATE OR REPLACE FUNCTION public.correct_presence(_lesson uuid, _user uuid, _joined timestamptz, _left timestamptz, _reason text, _supersedes uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons; _id uuid;
BEGIN
  _l := public._require_teacher(_lesson);
  IF char_length(btrim(coalesce(_reason, ''))) < 3 THEN RAISE EXCEPTION 'reason_required'; END IF;
  IF _left IS NOT NULL AND _left < _joined THEN RAISE EXCEPTION 'invalid_schedule'; END IF;
  IF NOT EXISTS (SELECT 1 FROM class_members WHERE class_id = _l.class_id AND user_id = _user AND role = 'student') THEN RAISE EXCEPTION 'not_enrolled'; END IF;
  INSERT INTO lesson_presence_intervals (workspace_id, lesson_id, user_id, room, joined_at, left_at, source, corrected_by, correction_reason)
  VALUES (_l.workspace_id, _lesson, _user, 'correction', _joined, _left, 'correction', auth.uid(), btrim(_reason)) RETURNING id INTO _id;
  IF _supersedes IS NOT NULL THEN
    UPDATE lesson_presence_intervals SET superseded_by = _id WHERE id = _supersedes AND lesson_id = _lesson AND user_id = _user AND superseded_by IS NULL;
  END IF;
  RETURN _id;
END $$;

-- Provider webhook ingestion (service role only). Idempotent by event id.
CREATE OR REPLACE FUNCTION public.record_presence_event(_event_id text, _lesson uuid, _user uuid, _room text, _kind text, _at timestamptz) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _open uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM lessons WHERE id = _lesson;
  IF _ws IS NULL THEN RETURN false; END IF;
  INSERT INTO lesson_presence_events (event_id, workspace_id, lesson_id, user_id, room, kind, occurred_at)
  VALUES (_event_id, _ws, _lesson, _user, _room, _kind, _at) ON CONFLICT (event_id) DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT id INTO _open FROM lesson_presence_intervals WHERE lesson_id = _lesson AND user_id = _user AND room = _room AND left_at IS NULL AND source = 'provider' ORDER BY joined_at DESC LIMIT 1;
  IF _kind = 'joined' THEN
    IF _open IS NULL THEN
      INSERT INTO lesson_presence_intervals (workspace_id, lesson_id, user_id, room, joined_at) VALUES (_ws, _lesson, _user, _room, _at);
    END IF;
  ELSIF _open IS NOT NULL THEN
    UPDATE lesson_presence_intervals SET left_at = greatest(_at, joined_at) WHERE id = _open;
  END IF;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.record_presence_event(text,uuid,uuid,text,text,timestamptz), public._require_teacher(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_presence_event(text,uuid,uuid,text,text,timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.lesson_group_of(uuid,uuid), public.set_lesson_chat_mode(uuid,text), public.set_hand(uuid,boolean), public.set_stage(uuid,uuid,text),
  public.send_lesson_message(uuid,uuid,uuid,text), public.create_lesson_poll(uuid,text,text[]), public.close_lesson_poll(uuid), public.vote_lesson_poll(uuid,int),
  public.start_lesson_groups(uuid,text[]), public.assign_lesson_group(uuid,uuid,uuid), public.end_lesson_groups(uuid), public.lesson_room_access(uuid,uuid),
  public.correct_presence(uuid,uuid,timestamptz,timestamptz,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_group_of(uuid,uuid), public.set_lesson_chat_mode(uuid,text), public.set_hand(uuid,boolean), public.set_stage(uuid,uuid,text),
  public.send_lesson_message(uuid,uuid,uuid,text), public.create_lesson_poll(uuid,text,text[]), public.close_lesson_poll(uuid), public.vote_lesson_poll(uuid,int),
  public.start_lesson_groups(uuid,text[]), public.assign_lesson_group(uuid,uuid,uuid), public.end_lesson_groups(uuid), public.lesson_room_access(uuid,uuid),
  public.correct_presence(uuid,uuid,timestamptz,timestamptz,text,uuid) TO authenticated;
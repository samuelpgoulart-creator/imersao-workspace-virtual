CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id)
);
CREATE TABLE public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  course_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  time_zone text NOT NULL DEFAULT 'America/Sao_Paulo',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (course_id, workspace_id) REFERENCES public.courses(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.class_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  class_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('teacher','student')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, user_id),
  FOREIGN KEY (class_id, workspace_id) REFERENCES public.classes(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  class_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  starts_at timestamptz,
  ends_at timestamptz,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','open','live','ended')),
  admission_mode text NOT NULL DEFAULT 'waiting_room' CHECK (admission_mode IN ('waiting_room','direct')),
  late_join boolean NOT NULL DEFAULT true,
  opened_at timestamptz,
  live_at timestamptz,
  ended_at timestamptz,
  status_changed_by uuid,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (class_id, workspace_id) REFERENCES public.classes(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 20000),
  released_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  prompt text NOT NULL CHECK (char_length(prompt) BETWEEN 1 AND 4000),
  released_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.activity_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  activity_id uuid NOT NULL,
  student_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 10000),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  feedback text CHECK (feedback IS NULL OR char_length(feedback) BETWEEN 1 AND 4000),
  feedback_by uuid,
  feedback_at timestamptz,
  UNIQUE (activity_id, student_id),
  FOREIGN KEY (activity_id, workspace_id) REFERENCES public.lesson_activities(id, workspace_id) ON DELETE CASCADE
);
CREATE TABLE public.lesson_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  user_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('waiting','admitted','denied')),
  invited_by uuid,
  requested_at timestamptz,
  admitted_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lesson_id, user_id),
  FOREIGN KEY (lesson_id, workspace_id) REFERENCES public.lessons(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX ON public.classes (course_id);
CREATE INDEX ON public.class_members (user_id);
CREATE INDEX ON public.lessons (class_id);
CREATE INDEX ON public.lesson_materials (lesson_id);
CREATE INDEX ON public.lesson_activities (lesson_id);
CREATE INDEX ON public.lesson_attendance (lesson_id);

GRANT SELECT ON public.courses, public.classes, public.class_members, public.lessons, public.lesson_materials, public.lesson_activities, public.activity_submissions, public.lesson_attendance TO authenticated;
GRANT ALL ON public.courses, public.classes, public.class_members, public.lessons, public.lesson_materials, public.lesson_activities, public.activity_submissions, public.lesson_attendance TO service_role;

ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_attendance ENABLE ROW LEVEL SECURITY;

-- Helpers (class roles require a live workspace membership; admin role never implies teacher)
CREATE OR REPLACE FUNCTION public.is_workspace_admin(_ws uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM memberships WHERE workspace_id = _ws AND user_id = auth.uid() AND role IN ('owner','admin'))
$$;
CREATE OR REPLACE FUNCTION public.class_role_of(_class uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT cm.role FROM class_members cm
  JOIN memberships m ON m.workspace_id = cm.workspace_id AND m.user_id = cm.user_id
  WHERE cm.class_id = _class AND cm.user_id = auth.uid()
$$;
CREATE OR REPLACE FUNCTION public.lesson_class_role(_lesson uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.class_role_of(l.class_id) FROM lessons l WHERE l.id = _lesson
$$;
CREATE OR REPLACE FUNCTION public.student_sees_lesson(_lesson uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM lessons l WHERE l.id = _lesson AND l.status <> 'draft' AND public.class_role_of(l.class_id) = 'student')
$$;
CREATE OR REPLACE FUNCTION public.can_see_course(_course uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM courses c WHERE c.id = _course AND public.is_workspace_admin(c.workspace_id))
      OR EXISTS (SELECT 1 FROM classes k WHERE k.course_id = _course AND public.class_role_of(k.id) IS NOT NULL)
$$;

CREATE POLICY "Admins or class members read courses" ON public.courses FOR SELECT TO authenticated USING (public.can_see_course(id));
CREATE POLICY "Admins or class members read classes" ON public.classes FOR SELECT TO authenticated USING (public.is_workspace_admin(workspace_id) OR public.class_role_of(id) IS NOT NULL);
CREATE POLICY "Admins, teachers or self read enrollments" ON public.class_members FOR SELECT TO authenticated USING (public.is_workspace_admin(workspace_id) OR public.class_role_of(class_id) = 'teacher' OR (user_id = auth.uid() AND public.class_role_of(class_id) IS NOT NULL));
CREATE POLICY "Read lessons by class role" ON public.lessons FOR SELECT TO authenticated USING (public.is_workspace_admin(workspace_id) OR public.class_role_of(class_id) = 'teacher' OR (status <> 'draft' AND public.class_role_of(class_id) = 'student'));
CREATE POLICY "Teachers or students read released materials" ON public.lesson_materials FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR (released_at IS NOT NULL AND public.student_sees_lesson(lesson_id)));
CREATE POLICY "Teachers or students read released activities" ON public.lesson_activities FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR (released_at IS NOT NULL AND public.student_sees_lesson(lesson_id)));
CREATE POLICY "Teachers or author read submissions" ON public.activity_submissions FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM lesson_activities a WHERE a.id = activity_id AND public.lesson_class_role(a.lesson_id) = 'teacher')
  OR (student_id = auth.uid() AND EXISTS (SELECT 1 FROM lesson_activities a WHERE a.id = activity_id AND public.student_sees_lesson(a.lesson_id))));
CREATE POLICY "Teachers or self read attendance" ON public.lesson_attendance FOR SELECT TO authenticated USING (public.lesson_class_role(lesson_id) = 'teacher' OR (user_id = auth.uid() AND public.student_sees_lesson(lesson_id)));

-- Structure (institutional admins)
CREATE OR REPLACE FUNCTION public.create_course(_ws uuid, _title text, _description text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT public.is_workspace_admin(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO courses (workspace_id, title, description, created_by) VALUES (_ws, btrim(_title), coalesce(btrim(_description), ''), auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.create_class(_course uuid, _name text, _time_zone text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM courses WHERE id = _course;
  IF _ws IS NULL OR NOT public.is_workspace_admin(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = _time_zone) THEN RAISE EXCEPTION 'invalid_time_zone'; END IF;
  INSERT INTO classes (workspace_id, course_id, name, time_zone, created_by) VALUES (_ws, _course, btrim(_name), _time_zone, auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.set_class_member(_class uuid, _user uuid, _role text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _wrole workspace_role; _id uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM classes WHERE id = _class;
  IF _ws IS NULL OR NOT public.is_workspace_admin(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _role NOT IN ('teacher','student') THEN RAISE EXCEPTION 'invalid_role'; END IF;
  SELECT role INTO _wrole FROM memberships WHERE workspace_id = _ws AND user_id = _user;
  IF _wrole IS NULL THEN RAISE EXCEPTION 'not_a_member'; END IF;
  IF _role = 'teacher' AND _wrole = 'guest' THEN RAISE EXCEPTION 'role_not_allowed'; END IF;
  INSERT INTO class_members (workspace_id, class_id, user_id, role) VALUES (_ws, _class, _user, _role)
  ON CONFLICT (class_id, user_id) DO UPDATE SET role = EXCLUDED.role RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.remove_class_member(_class uuid, _user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM classes WHERE id = _class;
  IF _ws IS NULL OR NOT public.is_workspace_admin(_ws) THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM class_members WHERE class_id = _class AND user_id = _user;
  DELETE FROM lesson_attendance la USING lessons l WHERE la.lesson_id = l.id AND l.class_id = _class AND la.user_id = _user;
END $$;

-- Teaching (assigned teachers only)
CREATE OR REPLACE FUNCTION public.create_lesson(_class uuid, _title text, _description text, _starts timestamptz, _ends timestamptz) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM classes WHERE id = _class;
  IF _ws IS NULL OR public.class_role_of(_class) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _starts IS NOT NULL AND _ends IS NOT NULL AND _ends <= _starts THEN RAISE EXCEPTION 'invalid_schedule'; END IF;
  INSERT INTO lessons (workspace_id, class_id, title, description, starts_at, ends_at, created_by)
  VALUES (_ws, _class, btrim(_title), coalesce(btrim(_description), ''), _starts, _ends, auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.update_lesson_settings(_lesson uuid, _starts timestamptz, _ends timestamptz, _admission text, _late_join boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _st text;
BEGIN
  IF public.lesson_class_role(_lesson) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT status INTO _st FROM lessons WHERE id = _lesson;
  IF _st = 'ended' THEN RAISE EXCEPTION 'lesson_ended'; END IF;
  IF _admission NOT IN ('waiting_room','direct') THEN RAISE EXCEPTION 'invalid_admission'; END IF;
  IF _starts IS NOT NULL AND _ends IS NOT NULL AND _ends <= _starts THEN RAISE EXCEPTION 'invalid_schedule'; END IF;
  IF _starts IS NULL AND _st <> 'draft' THEN RAISE EXCEPTION 'invalid_schedule'; END IF;
  UPDATE lessons SET starts_at = _starts, ends_at = _ends, admission_mode = _admission, late_join = _late_join WHERE id = _lesson;
END $$;

-- State machine: server time only; the client never supplies timestamps.
CREATE OR REPLACE FUNCTION public.set_lesson_status(_lesson uuid, _to text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons%ROWTYPE;
BEGIN
  IF public.lesson_class_role(_lesson) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO _l FROM lessons WHERE id = _lesson FOR UPDATE;
  IF _l.status = _to THEN RETURN _to; END IF; -- idempotent
  IF NOT ((_l.status = 'draft' AND _to = 'scheduled')
       OR (_l.status = 'scheduled' AND _to IN ('draft','open'))
       OR (_l.status = 'open' AND _to IN ('scheduled','live','ended'))
       OR (_l.status = 'live' AND _to = 'ended')) THEN
    RAISE EXCEPTION 'invalid_transition';
  END IF;
  IF _to = 'scheduled' AND _l.starts_at IS NULL THEN RAISE EXCEPTION 'invalid_schedule'; END IF;
  UPDATE lessons SET status = _to, status_changed_by = auth.uid(),
    opened_at = CASE WHEN _to = 'open' THEN now() ELSE opened_at END,
    live_at = CASE WHEN _to = 'live' THEN now() ELSE live_at END,
    ended_at = CASE WHEN _to = 'ended' THEN now() ELSE ended_at END
  WHERE id = _lesson;
  RETURN _to;
END $$;

CREATE OR REPLACE FUNCTION public.add_lesson_material(_lesson uuid, _title text, _body text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid;
BEGIN
  IF public.lesson_class_role(_lesson) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT workspace_id INTO _ws FROM lessons WHERE id = _lesson;
  INSERT INTO lesson_materials (workspace_id, lesson_id, title, body, created_by) VALUES (_ws, _lesson, btrim(_title), _body, auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.add_lesson_activity(_lesson uuid, _prompt text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _id uuid;
BEGIN
  IF public.lesson_class_role(_lesson) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT workspace_id INTO _ws FROM lessons WHERE id = _lesson;
  INSERT INTO lesson_activities (workspace_id, lesson_id, prompt, created_by) VALUES (_ws, _lesson, btrim(_prompt), auth.uid()) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.set_content_released(_kind text, _id uuid, _released boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _lesson uuid;
BEGIN
  IF _kind = 'material' THEN SELECT lesson_id INTO _lesson FROM lesson_materials WHERE id = _id;
  ELSIF _kind = 'activity' THEN SELECT lesson_id INTO _lesson FROM lesson_activities WHERE id = _id;
  ELSE RAISE EXCEPTION 'invalid_kind'; END IF;
  IF _lesson IS NULL OR public.lesson_class_role(_lesson) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _kind = 'material' THEN
    UPDATE lesson_materials SET released_at = CASE WHEN _released THEN coalesce(released_at, now()) ELSE NULL END WHERE id = _id;
  ELSE
    UPDATE lesson_activities SET released_at = CASE WHEN _released THEN coalesce(released_at, now()) ELSE NULL END WHERE id = _id;
  END IF;
END $$;

-- Students
CREATE OR REPLACE FUNCTION public.submit_activity_answer(_activity uuid, _body text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _a lesson_activities%ROWTYPE; _st text; _id uuid; _fb timestamptz;
BEGIN
  SELECT * INTO _a FROM lesson_activities WHERE id = _activity;
  IF _a.id IS NULL OR _a.released_at IS NULL OR public.lesson_class_role(_a.lesson_id) IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT status INTO _st FROM lessons WHERE id = _a.lesson_id;
  IF _st NOT IN ('open','live') THEN RAISE EXCEPTION 'lesson_not_open'; END IF;
  IF char_length(btrim(coalesce(_body, ''))) = 0 THEN RAISE EXCEPTION 'empty_message'; END IF;
  SELECT feedback_at INTO _fb FROM activity_submissions WHERE activity_id = _activity AND student_id = auth.uid();
  IF _fb IS NOT NULL THEN RAISE EXCEPTION 'already_reviewed'; END IF;
  INSERT INTO activity_submissions (workspace_id, activity_id, student_id, body)
  VALUES (_a.workspace_id, _activity, auth.uid(), btrim(_body))
  ON CONFLICT (activity_id, student_id) DO UPDATE SET body = EXCLUDED.body, updated_at = now()
  RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.give_submission_feedback(_submission uuid, _feedback text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _lesson uuid;
BEGIN
  SELECT a.lesson_id INTO _lesson FROM activity_submissions s JOIN lesson_activities a ON a.id = s.activity_id WHERE s.id = _submission;
  IF _lesson IS NULL OR public.lesson_class_role(_lesson) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF char_length(btrim(coalesce(_feedback, ''))) = 0 THEN RAISE EXCEPTION 'empty_message'; END IF;
  UPDATE activity_submissions SET feedback = btrim(_feedback), feedback_by = auth.uid(), feedback_at = now() WHERE id = _submission;
END $$;

-- Waiting room, invitation, late entry and reconnection
CREATE OR REPLACE FUNCTION public.request_lesson_entry(_lesson uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons%ROWTYPE; _cur text; _new text;
BEGIN
  SELECT * INTO _l FROM lessons WHERE id = _lesson;
  IF _l.id IS NULL OR public.class_role_of(_l.class_id) IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _l.status NOT IN ('open','live') THEN RAISE EXCEPTION 'lesson_not_open'; END IF;
  SELECT status INTO _cur FROM lesson_attendance WHERE lesson_id = _lesson AND user_id = auth.uid();
  IF _cur = 'admitted' THEN
    UPDATE lesson_attendance SET last_seen_at = now() WHERE lesson_id = _lesson AND user_id = auth.uid();
    RETURN 'admitted'; -- reconnection keeps admission
  END IF;
  IF _cur = 'denied' THEN RETURN 'denied'; END IF;
  IF _l.status = 'live' AND NOT _l.late_join THEN RAISE EXCEPTION 'late_entry_closed'; END IF;
  _new := CASE WHEN _l.admission_mode = 'direct' THEN 'admitted' ELSE 'waiting' END;
  INSERT INTO lesson_attendance (workspace_id, lesson_id, user_id, status, requested_at, admitted_at)
  VALUES (_l.workspace_id, _lesson, auth.uid(), _new, now(), CASE WHEN _new = 'admitted' THEN now() END)
  ON CONFLICT (lesson_id, user_id) DO UPDATE SET status = EXCLUDED.status, requested_at = now(), admitted_at = EXCLUDED.admitted_at, last_seen_at = now();
  RETURN _new;
END $$;

CREATE OR REPLACE FUNCTION public.set_lesson_admission(_lesson uuid, _user uuid, _status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons%ROWTYPE;
BEGIN
  SELECT * INTO _l FROM lessons WHERE id = _lesson;
  IF _l.id IS NULL OR public.class_role_of(_l.class_id) IS DISTINCT FROM 'teacher' THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _status NOT IN ('admitted','denied','waiting') THEN RAISE EXCEPTION 'invalid_status'; END IF;
  IF _l.status = 'ended' THEN RAISE EXCEPTION 'lesson_ended'; END IF;
  IF NOT EXISTS (SELECT 1 FROM class_members WHERE class_id = _l.class_id AND user_id = _user AND role = 'student') THEN RAISE EXCEPTION 'not_enrolled'; END IF;
  INSERT INTO lesson_attendance (workspace_id, lesson_id, user_id, status, invited_by, admitted_at)
  VALUES (_l.workspace_id, _lesson, _user, _status, auth.uid(), CASE WHEN _status = 'admitted' THEN now() END)
  ON CONFLICT (lesson_id, user_id) DO UPDATE SET status = EXCLUDED.status,
    invited_by = CASE WHEN lesson_attendance.requested_at IS NULL THEN auth.uid() ELSE lesson_attendance.invited_by END,
    admitted_at = CASE WHEN EXCLUDED.status = 'admitted' THEN coalesce(lesson_attendance.admitted_at, now()) ELSE NULL END;
END $$;

-- Call access (used by the token endpoint, run as the caller)
CREATE OR REPLACE FUNCTION public.lesson_call_access(_lesson uuid) RETURNS TABLE(workspace_id uuid, class_role text, allowed boolean, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _l lessons%ROWTYPE; _r text; _att text;
BEGIN
  SELECT * INTO _l FROM lessons WHERE id = _lesson;
  _r := CASE WHEN _l.id IS NULL THEN NULL ELSE public.class_role_of(_l.class_id) END;
  IF _r IS NULL THEN RETURN QUERY SELECT NULL::uuid, NULL::text, false, 'no_access'; RETURN; END IF;
  IF _r = 'teacher' THEN
    RETURN QUERY SELECT _l.workspace_id, _r, _l.status IN ('open','live'), CASE WHEN _l.status IN ('open','live') THEN 'ok' ELSE 'lesson_not_open' END; RETURN;
  END IF;
  SELECT status INTO _att FROM lesson_attendance WHERE lesson_id = _lesson AND user_id = auth.uid();
  IF _l.status <> 'live' THEN RETURN QUERY SELECT _l.workspace_id, _r, false, 'lesson_not_live'; RETURN; END IF;
  IF _att IS DISTINCT FROM 'admitted' THEN RETURN QUERY SELECT _l.workspace_id, _r, false, 'not_admitted'; RETURN; END IF;
  RETURN QUERY SELECT _l.workspace_id, _r, true, 'ok';
END $$;

REVOKE ALL ON FUNCTION public.is_workspace_admin(uuid), public.class_role_of(uuid), public.lesson_class_role(uuid), public.student_sees_lesson(uuid), public.can_see_course(uuid),
  public.create_course(uuid,text,text), public.create_class(uuid,text,text), public.set_class_member(uuid,uuid,text), public.remove_class_member(uuid,uuid),
  public.create_lesson(uuid,text,text,timestamptz,timestamptz), public.update_lesson_settings(uuid,timestamptz,timestamptz,text,boolean), public.set_lesson_status(uuid,text),
  public.add_lesson_material(uuid,text,text), public.add_lesson_activity(uuid,text), public.set_content_released(text,uuid,boolean),
  public.submit_activity_answer(uuid,text), public.give_submission_feedback(uuid,text), public.request_lesson_entry(uuid), public.set_lesson_admission(uuid,uuid,text), public.lesson_call_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_admin(uuid), public.class_role_of(uuid), public.lesson_class_role(uuid), public.student_sees_lesson(uuid), public.can_see_course(uuid),
  public.create_course(uuid,text,text), public.create_class(uuid,text,text), public.set_class_member(uuid,uuid,text), public.remove_class_member(uuid,uuid),
  public.create_lesson(uuid,text,text,timestamptz,timestamptz), public.update_lesson_settings(uuid,timestamptz,timestamptz,text,boolean), public.set_lesson_status(uuid,text),
  public.add_lesson_material(uuid,text,text), public.add_lesson_activity(uuid,text), public.set_content_released(text,uuid,boolean),
  public.submit_activity_answer(uuid,text), public.give_submission_feedback(uuid,text), public.request_lesson_entry(uuid), public.set_lesson_admission(uuid,uuid,text), public.lesson_call_access(uuid) TO authenticated;
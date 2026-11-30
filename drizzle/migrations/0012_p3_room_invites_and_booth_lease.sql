ALTER TABLE public.invitations ADD COLUMN destination_room_key text, ADD COLUMN accepted_by uuid;
ALTER TABLE public.invitations ADD CONSTRAINT invitations_call_destination CHECK (destination_room_key IS NULL OR (destination_room_key IN ('meeting','samuel','gabriel','booth-1') AND role = 'guest'));
GRANT SELECT (destination_room_key, accepted_by) ON public.invitations TO authenticated;
CREATE TABLE public.office_booth_occupancy (
 workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, session_id uuid NOT NULL, expires_at timestamptz NOT NULL
);
GRANT SELECT ON public.office_booth_occupancy TO authenticated;
GRANT ALL ON public.office_booth_occupancy TO service_role;
ALTER TABLE public.office_booth_occupancy ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read booth occupancy" ON public.office_booth_occupancy FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));

CREATE OR REPLACE FUNCTION public.create_room_invitation(_ws uuid, _email text, _room text, _ttl_hours integer DEFAULT 24)
RETURNS TABLE(invitation_id uuid, token text) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE _caller public.workspace_role := public.workspace_role_of(_ws); _id uuid; _token text;
BEGIN
 IF _caller IS NULL OR _caller NOT IN ('owner','admin') THEN RAISE EXCEPTION 'forbidden' USING errcode='42501'; END IF;
 IF _room IS NULL OR _room NOT IN ('meeting','samuel','gabriel','booth-1') OR NOT public.mode_enabled(_ws,'work') THEN RAISE EXCEPTION 'invalid_room' USING errcode='22023'; END IF;
 IF _ttl_hours IS NULL OR _ttl_hours NOT BETWEEN 1 AND 720 OR _email IS NULL OR btrim(_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'invalid_invitation' USING errcode='22023'; END IF;
 IF (SELECT count(*) FROM public.invitations WHERE workspace_id=_ws AND created_at>now()-interval '24 hours')>=50 THEN RAISE EXCEPTION 'rate_limited' USING errcode='54000'; END IF;
 _token := encode(extensions.gen_random_bytes(24),'hex');
 INSERT INTO public.invitations(workspace_id,email,role,token_hash,expires_at,created_by,destination_room_key)
 VALUES(_ws,lower(btrim(_email)),'guest',encode(extensions.digest(_token,'sha256'),'hex'),now()+make_interval(hours=>_ttl_hours),auth.uid(),_room) RETURNING id INTO _id;
 RETURN QUERY SELECT _id,_token;
END $$;

CREATE OR REPLACE FUNCTION public.accept_invitation(_token text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE _uid uuid:=auth.uid(); _inv public.invitations%rowtype; _email text:=lower(auth.jwt()->>'email'); _st text; _max int; _n int;
BEGIN
 IF _uid IS NULL THEN RAISE EXCEPTION 'not_authenticated' USING errcode='42501'; END IF;
 SELECT * INTO _inv FROM public.invitations WHERE token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex') FOR UPDATE;
 IF NOT FOUND OR _inv.revoked_at IS NOT NULL OR _inv.expires_at<=now() THEN RAISE EXCEPTION 'invalid_invitation' USING errcode='22023'; END IF;
 IF _email IS NULL OR _email<>_inv.email THEN RAISE EXCEPTION 'email_mismatch' USING errcode='42501'; END IF;
 SELECT status INTO _st FROM public.workspaces WHERE id=_inv.workspace_id FOR UPDATE;
 IF _st<>'active' THEN RAISE EXCEPTION 'workspace_inactive' USING errcode='42501'; END IF;
 IF _inv.destination_room_key IS NOT NULL THEN
  IF NOT public.mode_enabled(_inv.workspace_id,'work') THEN RAISE EXCEPTION 'mode_disabled' USING errcode='42501'; END IF;
  IF _inv.accepted_by=_uid THEN RETURN _inv.workspace_id; END IF;
  IF _inv.use_count>=_inv.max_uses THEN RAISE EXCEPTION 'invalid_invitation' USING errcode='22023'; END IF;
  UPDATE public.invitations SET accepted_by=_uid,use_count=use_count+1 WHERE id=_inv.id;
  RETURN _inv.workspace_id;
 END IF;
 IF _inv.use_count>=_inv.max_uses THEN RAISE EXCEPTION 'invalid_invitation' USING errcode='22023'; END IF;
 IF EXISTS(SELECT 1 FROM public.memberships WHERE workspace_id=_inv.workspace_id AND user_id=_uid) THEN RETURN _inv.workspace_id; END IF;
 SELECT coalesce(max_members,25) INTO _max FROM public.workspace_plans WHERE workspace_id=_inv.workspace_id;
 SELECT count(*) INTO _n FROM public.memberships WHERE workspace_id=_inv.workspace_id;
 IF _n>=coalesce(_max,25) THEN RAISE EXCEPTION 'plan_limit_members' USING errcode='54000'; END IF;
 INSERT INTO public.memberships(workspace_id,user_id,role) VALUES(_inv.workspace_id,_uid,_inv.role);
 UPDATE public.invitations SET use_count=use_count+1 WHERE id=_inv.id;
 RETURN _inv.workspace_id;
END $$;

CREATE OR REPLACE FUNCTION public.my_invitation_destination(_token text)
RETURNS TABLE(workspace_id uuid,room_key text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT i.workspace_id,i.destination_room_key FROM public.invitations i JOIN public.workspaces w ON w.id=i.workspace_id
 WHERE i.token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex')
 AND i.email=lower(auth.jwt()->>'email') AND auth.uid() IS NOT NULL
 AND i.revoked_at IS NULL AND i.expires_at>now() AND w.status='active'
 AND (i.use_count<i.max_uses OR i.accepted_by=auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.office_call_access(_ws uuid,_room text,_session uuid,_claim boolean DEFAULT false)
RETURNS TABLE(call_role public.workspace_role,external_guest boolean) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE _role public.workspace_role; _external boolean:=false; _holder public.office_booth_occupancy%rowtype;
BEGIN
 IF auth.uid() IS NULL OR _session IS NULL OR _room IS NULL OR _room NOT IN ('reception','operations','meeting','xr_lab','lounge','samuel','gabriel','booth-1') THEN RAISE EXCEPTION 'invalid_room' USING errcode='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.workspaces WHERE id=_ws AND status='active') OR NOT public.mode_enabled(_ws,'work') THEN RAISE EXCEPTION 'no_access' USING errcode='42501'; END IF;
 _role:=public.workspace_role_of(_ws);
 IF _role IS NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.invitations WHERE workspace_id=_ws AND accepted_by=auth.uid() AND destination_room_key=_room AND revoked_at IS NULL AND expires_at>now()) THEN RAISE EXCEPTION 'no_access' USING errcode='42501'; END IF;
  _role:='guest'; _external:=true;
 END IF;
 IF _room='booth-1' THEN
  -- Serializes only current occupancy, never creates future bookings.
  PERFORM 1 FROM public.workspaces WHERE id=_ws FOR UPDATE;
  SELECT * INTO _holder FROM public.office_booth_occupancy WHERE workspace_id=_ws;
  IF _external THEN
   IF _holder.expires_at IS NULL OR _holder.expires_at<=now() OR NOT EXISTS(SELECT 1 FROM public.memberships WHERE workspace_id=_ws AND user_id=_holder.user_id) THEN RAISE EXCEPTION 'booth_host_absent' USING errcode='42501'; END IF;
  ELSE
   IF _holder.expires_at>now() AND (_holder.user_id<>auth.uid() OR _holder.session_id<>_session) THEN RAISE EXCEPTION 'booth_occupied' USING errcode='42501'; END IF;
   IF NOT _claim AND (_holder.expires_at IS NULL OR _holder.expires_at<=now() OR _holder.session_id<>_session OR _holder.user_id<>auth.uid()) THEN RAISE EXCEPTION 'booth_lease_expired' USING errcode='42501'; END IF;
   INSERT INTO public.office_booth_occupancy VALUES(_ws,auth.uid(),_session,now()+interval '45 seconds')
   ON CONFLICT(workspace_id) DO UPDATE SET user_id=excluded.user_id,session_id=excluded.session_id,expires_at=excluded.expires_at;
  END IF;
 END IF;
 RETURN QUERY SELECT _role,_external;
END $$;

CREATE OR REPLACE FUNCTION public.release_office_booth(_ws uuid,_session uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 DELETE FROM public.office_booth_occupancy WHERE workspace_id=_ws AND user_id=auth.uid() AND session_id=_session;
$$;
REVOKE ALL ON FUNCTION public.create_room_invitation(uuid,text,text,integer),public.my_invitation_destination(text),public.office_call_access(uuid,text,uuid,boolean),public.release_office_booth(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_room_invitation(uuid,text,text,integer),public.my_invitation_destination(text),public.office_call_access(uuid,text,uuid,boolean),public.release_office_booth(uuid,uuid) TO authenticated;
COMMENT ON TABLE public.office_booth_occupancy IS 'P3 current call occupancy only; expired rows do not occupy a booth. Not reservations or physical avatar authorization.';
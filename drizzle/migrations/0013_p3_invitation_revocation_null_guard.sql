CREATE OR REPLACE FUNCTION public.revoke_invitation(_invitation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE _ws uuid; _caller public.workspace_role;
BEGIN
 SELECT workspace_id INTO _ws FROM public.invitations WHERE id=_invitation_id;
 _caller:=public.workspace_role_of(_ws);
 IF _ws IS NULL OR _caller IS NULL OR _caller NOT IN ('owner','admin') THEN RAISE EXCEPTION 'forbidden' USING errcode='42501'; END IF;
 UPDATE public.invitations SET revoked_at=now() WHERE id=_invitation_id AND revoked_at IS NULL;
END $$;
CREATE OR REPLACE FUNCTION public.my_invitation_destination(_token text)
RETURNS TABLE(workspace_id uuid,room_key text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
SELECT i.workspace_id,i.destination_room_key FROM public.invitations i JOIN public.workspaces w ON w.id=i.workspace_id
WHERE i.token_hash=encode(extensions.digest(coalesce(_token,''),'sha256'),'hex')
AND i.email=lower(auth.jwt()->>'email') AND auth.uid() IS NOT NULL
AND i.revoked_at IS NULL AND i.expires_at>now() AND w.status='active'
AND (i.use_count<i.max_uses OR i.accepted_by=auth.uid() OR (i.destination_room_key IS NULL AND EXISTS(SELECT 1 FROM public.memberships m WHERE m.workspace_id=i.workspace_id AND m.user_id=auth.uid())));
$$;
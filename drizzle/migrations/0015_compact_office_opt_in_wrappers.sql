ALTER TABLE public.workspaces
  ADD COLUMN default_office_layout text NULL,
  ADD CONSTRAINT workspaces_default_office_layout_check
    CHECK (default_office_layout IS NULL OR default_office_layout = 'compact-office-v1');

CREATE FUNCTION public.create_workspace_with_compact_office(_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  _ws uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  _ws := public.create_workspace(_name);
  UPDATE public.workspaces AS w
    SET default_office_layout = 'compact-office-v1'
    WHERE w.id = _ws;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'workspace_not_created';
  END IF;
  RETURN _ws;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.create_workspace_with_compact_office(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_workspace_with_compact_office(text) TO authenticated;

CREATE FUNCTION public.provision_workspace_with_compact_office(
  _name text, _template text, _owner_email text, _time_zone text
)
RETURNS TABLE(workspace_id uuid, owner_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  _ws uuid;
  _token text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT p.workspace_id, p.owner_token INTO STRICT _ws, _token
    FROM public.provision_workspace(_name, _template, _owner_email, _time_zone) AS p;
  IF _template IN ('work', 'hybrid') THEN
    UPDATE public.workspaces AS w
      SET default_office_layout = 'compact-office-v1'
      WHERE w.id = _ws;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'workspace_not_created';
    END IF;
  END IF;
  RETURN QUERY SELECT _ws, _token;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.provision_workspace_with_compact_office(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.provision_workspace_with_compact_office(text, text, text, text) TO authenticated;
ALTER TABLE public.profiles ADD COLUMN avatar_config jsonb;
CREATE OR REPLACE FUNCTION public.validate_avatar_config(_config jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$
SELECT _config IS NULL OR (jsonb_typeof(_config)='object' AND _config->'version'='1'::jsonb AND (_config->>'palette') IN ('terracota','oceano','floresta','ameixa','areia','grafite') AND (_config->>'skin') IN ('light','medium','tan','deep') AND (_config->>'hair') IN ('none','short','bob','bun') AND (_config->>'hairColor') IN ('black','brown','blond','red') AND (_config->>'outfit') IN ('shirt','jacket') AND (_config->>'accessory') IN ('none','glasses') AND _config - ARRAY['version','palette','skin','hair','hairColor','outfit','accessory'] = '{}'::jsonb AND _config ?& ARRAY['version','palette','skin','hair','hairColor','outfit','accessory']);
$$;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_avatar_config_valid CHECK (public.validate_avatar_config(avatar_config));
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
CREATE OR REPLACE FUNCTION public.save_my_avatar(_display_name text, _config jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _uid uuid := auth.uid(); _row public.profiles;
BEGIN
 IF _uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
 IF _config IS NULL OR NOT COALESCE(public.validate_avatar_config(_config),false) THEN RAISE EXCEPTION 'invalid_avatar'; END IF;
 _display_name := btrim(_display_name);
 IF _display_name IS NULL OR length(_display_name) NOT BETWEEN 1 AND 40 OR _display_name ~ '[<>[:cntrl:]]' THEN RAISE EXCEPTION 'invalid_display_name'; END IF;
 UPDATE public.profiles SET display_name=_display_name, appearance_key=_config->>'palette', avatar_config=_config, updated_at=clock_timestamp() WHERE id=_uid RETURNING * INTO _row;
 IF NOT FOUND THEN RAISE EXCEPTION 'profile_missing'; END IF;
 RETURN jsonb_build_object('display_name',_row.display_name,'appearance_key',_row.appearance_key,'avatar_config',_row.avatar_config,'updated_at',_row.updated_at);
END;
$$;
REVOKE ALL ON FUNCTION public.save_my_avatar(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_avatar(text,jsonb) TO authenticated;
COMMENT ON COLUMN public.profiles.avatar_config IS 'P2 versioned allowlisted appearance; null preserves legacy palette; not permissions.';
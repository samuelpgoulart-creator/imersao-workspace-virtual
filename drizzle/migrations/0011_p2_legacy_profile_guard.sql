CREATE OR REPLACE FUNCTION public.guard_avatar_profile_update() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF length(btrim(NEW.display_name)) NOT BETWEEN 1 AND 40 OR NEW.display_name ~ '[<>[:cntrl:]]' THEN RAISE EXCEPTION 'invalid_display_name'; END IF;
 IF NEW.appearance_key NOT IN ('terracota','oceano','floresta','ameixa','areia','grafite') THEN RAISE EXCEPTION 'invalid_palette'; END IF;
 IF NOT public.validate_avatar_config(NEW.avatar_config) THEN RAISE EXCEPTION 'invalid_avatar'; END IF;
 IF NEW.avatar_config IS NOT NULL AND NEW.avatar_config->>'palette' <> NEW.appearance_key THEN NEW.avatar_config := jsonb_set(NEW.avatar_config,'{palette}',to_jsonb(NEW.appearance_key)); END IF;
 NEW.updated_at := clock_timestamp();
 RETURN NEW;
END;
$$;
CREATE TRIGGER guard_avatar_profile_update BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_avatar_profile_update();
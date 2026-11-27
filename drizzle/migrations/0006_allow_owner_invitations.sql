ALTER TABLE public.invitations DROP CONSTRAINT invitations_role_check;
ALTER TABLE public.invitations ADD CONSTRAINT invitations_role_check CHECK (role IN ('owner','admin','member','guest'));
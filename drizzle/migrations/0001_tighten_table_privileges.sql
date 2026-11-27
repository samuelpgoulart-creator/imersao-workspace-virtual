
revoke all on public.profiles, public.workspaces, public.memberships, public.invitations, public.chat_channels, public.messages from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, appearance_key) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant select on public.memberships to authenticated;
grant select (id, workspace_id, email, role, expires_at, max_uses, use_count, created_by, revoked_at, created_at) on public.invitations to authenticated;
grant select on public.chat_channels to authenticated;
grant select on public.messages to authenticated;
grant insert (workspace_id, channel_id, client_id, body) on public.messages to authenticated;

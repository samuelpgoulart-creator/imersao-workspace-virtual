
create extension if not exists pgcrypto with schema extensions;

create type public.workspace_role as enum ('owner', 'admin', 'member', 'guest');

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  appearance_key text not null default 'terracota' check (appearance_key ~ '^[a-z]{2,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant update (display_name, appearance_key) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- WORKSPACES
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  time_zone text not null default 'America/Sao_Paulo',
  created_by uuid not null,
  created_at timestamptz not null default now()
);
grant select on public.workspaces to authenticated;
grant all on public.workspaces to service_role;
alter table public.workspaces enable row level security;

-- MEMBERSHIPS (roles per workspace; never editable by the member)
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null,
  role public.workspace_role not null default 'member',
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);
grant select on public.memberships to authenticated;
grant all on public.memberships to service_role;
alter table public.memberships enable row level security;

-- INVITATIONS (only a hash of the token is stored)
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.workspace_role not null check (role <> 'owner'),
  token_hash text not null unique,
  expires_at timestamptz not null,
  max_uses integer not null default 1 check (max_uses between 1 and 50),
  use_count integer not null default 0 check (use_count >= 0),
  created_by uuid not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_workspace_id_idx on public.invitations (workspace_id);
grant select (id, workspace_id, email, role, expires_at, max_uses, use_count, created_by, revoked_at, created_at) on public.invitations to authenticated;
grant all on public.invitations to service_role;
alter table public.invitations enable row level security;

-- CHAT
create table public.chat_channels (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9-]{1,40}$'),
  created_at timestamptz not null default now(),
  unique (workspace_id, key),
  unique (id, workspace_id)
);
grant select on public.chat_channels to authenticated;
grant all on public.chat_channels to service_role;
alter table public.chat_channels enable row level security;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  channel_id uuid not null,
  author_id uuid not null default auth.uid(),
  client_id uuid not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (channel_id, workspace_id) references public.chat_channels (id, workspace_id) on delete cascade,
  unique (author_id, client_id)
);
create index messages_channel_created_idx on public.messages (channel_id, created_at desc, id desc);
create index messages_workspace_id_idx on public.messages (workspace_id);
grant select on public.messages to authenticated;
grant insert (workspace_id, channel_id, client_id, body) on public.messages to authenticated;
grant all on public.messages to service_role;
alter table public.messages enable row level security;

-- HELPERS (security definer avoids RLS recursion on memberships)
create or replace function public.is_workspace_member(_ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.workspace_id = _ws and m.user_id = auth.uid())
$$;

create or replace function public.workspace_role_of(_ws uuid)
returns public.workspace_role language sql stable security definer set search_path = '' as $$
  select m.role from public.memberships m where m.workspace_id = _ws and m.user_id = auth.uid()
$$;

create or replace function public.shares_workspace(_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships a join public.memberships b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and b.user_id = _other
  )
$$;

create or replace function public.can_access_realtime_topic(_topic text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare _m text[];
begin
  _m := regexp_match(_topic, '^ws:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):office$');
  if _m is null then return false; end if;
  return public.is_workspace_member((_m[1])::uuid);
end $$;

revoke execute on function public.is_workspace_member(uuid), public.workspace_role_of(uuid), public.shares_workspace(uuid), public.can_access_realtime_topic(text) from public, anon;
grant execute on function public.is_workspace_member(uuid), public.workspace_role_of(uuid), public.shares_workspace(uuid), public.can_access_realtime_topic(text) to authenticated;

-- POLICIES
create policy "Read own or co-member profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_workspace(id));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "Members read their workspaces" on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));

create policy "Members read memberships of their workspaces" on public.memberships for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "Owners and admins read invitations" on public.invitations for select to authenticated
  using (public.workspace_role_of(workspace_id) in ('owner', 'admin'));

create policy "Members read channels" on public.chat_channels for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "Members read messages" on public.messages for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "Members write own messages" on public.messages for insert to authenticated
  with check (author_id = auth.uid() and public.is_workspace_member(workspace_id));

-- MESSAGE SANITIZATION + RATE LIMIT
create or replace function public.messages_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare _recent integer;
begin
  new.author_id := auth.uid();
  new.created_at := now();
  new.body := btrim(regexp_replace(new.body, '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'));
  if char_length(new.body) = 0 then
    raise exception 'empty_message' using errcode = '22023';
  end if;
  select count(*) into _recent from public.messages
    where author_id = new.author_id and created_at > now() - interval '10 seconds';
  if _recent >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger messages_before_insert before insert on public.messages
  for each row execute function public.messages_before_insert();

-- PROFILE ON SIGNUP
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare _name text;
begin
  _name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Pessoa'
  );
  insert into public.profiles (id, display_name) values (new.id, left(_name, 40))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- RPCs: every privileged change goes through these, with identity from auth.uid()
create or replace function public.create_workspace(_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare _uid uuid := auth.uid(); _ws uuid; _count integer;
begin
  if _uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select count(*) into _count from public.workspaces where created_by = _uid;
  if _count >= 10 then raise exception 'workspace_limit' using errcode = '54000'; end if;
  insert into public.workspaces (name, created_by) values (btrim(_name), _uid) returning id into _ws;
  insert into public.memberships (workspace_id, user_id, role) values (_ws, _uid, 'owner');
  insert into public.chat_channels (workspace_id, key) values (_ws, 'office');
  return _ws;
end $$;

create or replace function public.get_workspace_context(_ws uuid)
returns table (workspace_id uuid, name text, time_zone text, role public.workspace_role, office_channel_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_workspace_member(_ws) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return query
    select w.id, w.name, w.time_zone, m.role, c.id
    from public.workspaces w
    join public.memberships m on m.workspace_id = w.id and m.user_id = auth.uid()
    left join public.chat_channels c on c.workspace_id = w.id and c.key = 'office'
    where w.id = _ws;
end $$;

create or replace function public.create_invitation(_ws uuid, _email text, _role public.workspace_role, _ttl_hours integer default 168)
returns table (invitation_id uuid, token text)
language plpgsql security definer set search_path = '' as $$
declare _caller public.workspace_role := public.workspace_role_of(_ws); _token text; _id uuid; _recent integer;
begin
  if _caller is null or _caller not in ('owner', 'admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if _role = 'owner' or (_caller = 'admin' and _role = 'admin') then
    raise exception 'role_not_allowed' using errcode = '42501';
  end if;
  if _ttl_hours < 1 or _ttl_hours > 720 then
    raise exception 'invalid_ttl' using errcode = '22023';
  end if;
  select count(*) into _recent from public.invitations
    where workspace_id = _ws and created_at > now() - interval '24 hours';
  if _recent >= 50 then raise exception 'rate_limited' using errcode = '54000'; end if;
  _token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.invitations (workspace_id, email, role, token_hash, expires_at, created_by)
  values (_ws, lower(btrim(_email)), _role, encode(extensions.digest(_token, 'sha256'), 'hex'),
          now() + make_interval(hours => _ttl_hours), auth.uid())
  returning id into _id;
  return query select _id, _token;
end $$;

create or replace function public.revoke_invitation(_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare _ws uuid;
begin
  select workspace_id into _ws from public.invitations where id = _invitation_id;
  if _ws is null or public.workspace_role_of(_ws) not in ('owner', 'admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.invitations set revoked_at = now() where id = _invitation_id and revoked_at is null;
end $$;

create or replace function public.accept_invitation(_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare _uid uuid := auth.uid(); _inv public.invitations%rowtype; _email text := lower(auth.jwt() ->> 'email');
begin
  if _uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into _inv from public.invitations
    where token_hash = encode(extensions.digest(coalesce(_token, ''), 'sha256'), 'hex')
    for update;
  if not found or _inv.revoked_at is not null or _inv.expires_at <= now() or _inv.use_count >= _inv.max_uses then
    raise exception 'invalid_invitation' using errcode = '22023';
  end if;
  if _email is null or _email <> _inv.email then
    raise exception 'email_mismatch' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships where workspace_id = _inv.workspace_id and user_id = _uid) then
    return _inv.workspace_id;
  end if;
  insert into public.memberships (workspace_id, user_id, role) values (_inv.workspace_id, _uid, _inv.role);
  update public.invitations set use_count = use_count + 1 where id = _inv.id;
  return _inv.workspace_id;
end $$;

create or replace function public.set_member_role(_membership_id uuid, _role public.workspace_role)
returns void language plpgsql security definer set search_path = '' as $$
declare _t public.memberships%rowtype; _caller public.workspace_role;
begin
  select * into _t from public.memberships where id = _membership_id for update;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
  _caller := public.workspace_role_of(_t.workspace_id);
  if _caller is null or _t.user_id = auth.uid() or _t.role = 'owner' or _role = 'owner' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if _caller = 'owner' then
    null;
  elsif _caller = 'admin' and _t.role in ('member', 'guest') and _role in ('member', 'guest') then
    null;
  else
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.memberships set role = _role where id = _membership_id;
end $$;

create or replace function public.remove_member(_membership_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare _t public.memberships%rowtype; _caller public.workspace_role;
begin
  select * into _t from public.memberships where id = _membership_id for update;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
  _caller := public.workspace_role_of(_t.workspace_id);
  if _caller is null or _t.user_id = auth.uid() or _t.role = 'owner' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not (_caller = 'owner' or (_caller = 'admin' and _t.role in ('member', 'guest'))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.memberships where id = _membership_id;
end $$;

create or replace function public.leave_workspace(_ws uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.workspace_role_of(_ws) is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if public.workspace_role_of(_ws) = 'owner' then raise exception 'owner_cannot_leave' using errcode = '42501'; end if;
  delete from public.memberships where workspace_id = _ws and user_id = auth.uid();
end $$;

create or replace function public.send_message(_channel_id uuid, _client_id uuid, _body text)
returns setof public.messages language plpgsql security invoker set search_path = '' as $$
declare _ws uuid;
begin
  select workspace_id into _ws from public.chat_channels where id = _channel_id;
  if _ws is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    insert into public.messages (workspace_id, channel_id, client_id, body)
    values (_ws, _channel_id, _client_id, _body)
    on conflict (author_id, client_id) do nothing
    returning *;
  if not found then
    return query select * from public.messages where author_id = auth.uid() and client_id = _client_id;
  end if;
end $$;

revoke execute on function public.create_workspace(text), public.get_workspace_context(uuid),
  public.create_invitation(uuid, text, public.workspace_role, integer), public.revoke_invitation(uuid),
  public.accept_invitation(text), public.set_member_role(uuid, public.workspace_role), public.remove_member(uuid),
  public.leave_workspace(uuid), public.send_message(uuid, uuid, text), public.messages_before_insert(), public.handle_new_user()
  from public, anon;
grant execute on function public.create_workspace(text), public.get_workspace_context(uuid),
  public.create_invitation(uuid, text, public.workspace_role, integer), public.revoke_invitation(uuid),
  public.accept_invitation(text), public.set_member_role(uuid, public.workspace_role), public.remove_member(uuid),
  public.leave_workspace(uuid), public.send_message(uuid, uuid, text)
  to authenticated;

-- REALTIME: chat rows (RLS-filtered per subscriber) + private office topics
alter publication supabase_realtime add table public.messages;

create policy "Members receive office presence and broadcast" on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and public.can_access_realtime_topic(realtime.topic()));
create policy "Members send office presence and broadcast" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and public.can_access_realtime_topic(realtime.topic()));

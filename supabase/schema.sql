-- SuperBaby — banco no Supabase (projeto Claude_Projects).
-- Uma conta por bebê (nome do bebê + senha), compartilhada pelos pais.
-- Tabelas sem políticas de RLS: o acesso é só pelas funções superbaby_* (security definer), que exigem o token de sessão.

create table public.superbaby_accounts (
  id uuid primary key default gen_random_uuid(),
  login text not null unique,
  display_name text not null,
  pass_hash text not null,
  failed int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
comment on table public.superbaby_accounts is 'SuperBaby: conta compartilhada por bebê (login = nome do bebê). Acesso só pelas funções superbaby_*.';

create table public.superbaby_sessions (
  token_hash text primary key,
  account_id uuid not null references public.superbaby_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '180 days'
);
create index superbaby_sessions_account_idx on public.superbaby_sessions(account_id);
comment on table public.superbaby_sessions is 'SuperBaby: sessões de aparelhos conectados.';

create table public.superbaby_items (
  account_id uuid not null references public.superbaby_accounts(id) on delete cascade,
  kind text not null,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (account_id, kind, id)
);
create index superbaby_items_sync_idx on public.superbaby_items(account_id, updated_at);
comment on table public.superbaby_items is 'SuperBaby: registros sincronizados (perfil, medidas, vacinas, exames, lembretes, marcos, atividades).';

create table public.superbaby_photos (
  account_id uuid not null references public.superbaby_accounts(id) on delete cascade,
  hash text not null,
  data text not null,
  created_at timestamptz not null default now(),
  primary key (account_id, hash)
);
comment on table public.superbaby_photos is 'SuperBaby: fotos (JPEG em data URL) referenciadas pelos registros.';

alter table public.superbaby_accounts enable row level security;
alter table public.superbaby_sessions enable row level security;
alter table public.superbaby_items enable row level security;
alter table public.superbaby_photos enable row level security;

create or replace function public.superbaby_norm(p text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g'));
$$;

create or replace function public.superbaby_new_session(p_account uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare tok text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from public.superbaby_sessions where expires_at < now();
  insert into public.superbaby_sessions(token_hash, account_id)
    values (encode(extensions.digest(tok, 'sha256'), 'hex'), p_account);
  return tok;
end $$;

create or replace function public.superbaby_auth(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare acc uuid;
begin
  update public.superbaby_sessions s set expires_at = now() + interval '180 days'
    where s.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and s.expires_at > now()
    returning s.account_id into acc;
  if acc is null then raise exception 'Sessão expirada. Entre novamente.' using errcode = '28000'; end if;
  return acc;
end $$;

create or replace function public.superbaby_signup(p_name text, p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acc public.superbaby_accounts;
begin
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Informe o nome do bebê'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'A senha precisa ter pelo menos 6 caracteres'; end if;
  if exists (select 1 from public.superbaby_accounts where login = public.superbaby_norm(p_name)) then
    raise exception 'Já existe uma conta com esse nome. Use nome e sobrenome (ex.: Alice Souza).';
  end if;
  insert into public.superbaby_accounts(login, display_name, pass_hash)
    values (public.superbaby_norm(p_name), regexp_replace(trim(p_name), '\s+', ' ', 'g'), extensions.crypt(p_password, extensions.gen_salt('bf', 8)))
    returning * into acc;
  return jsonb_build_object('token', public.superbaby_new_session(acc.id), 'name', acc.display_name);
end $$;

create or replace function public.superbaby_login(p_name text, p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acc public.superbaby_accounts;
begin
  select * into acc from public.superbaby_accounts where login = public.superbaby_norm(p_name);
  if not found then raise exception 'Nome do bebê ou senha incorretos'; end if;
  if acc.locked_until is not null and acc.locked_until > now() then
    raise exception 'Muitas tentativas erradas. Tente de novo em 15 minutos.';
  end if;
  if acc.pass_hash <> extensions.crypt(coalesce(p_password, ''), acc.pass_hash) then
    update public.superbaby_accounts
      set failed = case when failed + 1 >= 8 then 0 else failed + 1 end,
          locked_until = case when failed + 1 >= 8 then now() + interval '15 minutes' else locked_until end
      where id = acc.id;
    raise exception 'Nome do bebê ou senha incorretos';
  end if;
  update public.superbaby_accounts set failed = 0, locked_until = null where id = acc.id;
  return jsonb_build_object('token', public.superbaby_new_session(acc.id), 'name', acc.display_name);
end $$;

create or replace function public.superbaby_logout(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.superbaby_sessions where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

create or replace function public.superbaby_change_password(p_token text, p_old text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare acc uuid := public.superbaby_auth(p_token); h text;
begin
  select pass_hash into h from public.superbaby_accounts where id = acc;
  if h <> extensions.crypt(coalesce(p_old, ''), h) then raise exception 'Senha atual incorreta'; end if;
  if length(coalesce(p_new, '')) < 6 then raise exception 'A nova senha precisa ter pelo menos 6 caracteres'; end if;
  update public.superbaby_accounts set pass_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 8)) where id = acc;
end $$;

-- Envia registros alterados: [{kind,id,data,deleted}]
create or replace function public.superbaby_push(p_token text, p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare acc uuid := public.superbaby_auth(p_token); it jsonb;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 2000 then raise exception 'lote inválido'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    insert into public.superbaby_items as t (account_id, kind, id, data, deleted, updated_at)
    values (acc, left(it ->> 'kind', 40), left(it ->> 'id', 200), it -> 'data', coalesce((it ->> 'deleted')::boolean, false), clock_timestamp())
    on conflict (account_id, kind, id) do update
      set data = excluded.data, deleted = excluded.deleted, updated_at = clock_timestamp();
  end loop;
end $$;

-- Recebe registros alterados desde p_since (null = tudo)
create or replace function public.superbaby_pull(p_token text, p_since timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acc uuid := public.superbaby_auth(p_token); res jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'id', id, 'data', data, 'deleted', deleted, 'at', updated_at) order by updated_at), '[]'::jsonb)
    into res from public.superbaby_items
    where account_id = acc and (p_since is null or updated_at > p_since);
  return jsonb_build_object('now', clock_timestamp(), 'items', res,
    'name', (select display_name from public.superbaby_accounts where id = acc));
end $$;

create or replace function public.superbaby_photo_missing(p_token text, p_hashes text[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare acc uuid := public.superbaby_auth(p_token);
begin
  return coalesce((select array_agg(h) from unnest(p_hashes) h
    where not exists (select 1 from public.superbaby_photos p where p.account_id = acc and p.hash = h)), '{}');
end $$;

create or replace function public.superbaby_photo_put(p_token text, p_hash text, p_data text) returns void
language plpgsql security definer set search_path = '' as $$
declare acc uuid := public.superbaby_auth(p_token);
begin
  if length(p_data) > 4000000 or p_data not like 'data:image/%' then raise exception 'foto inválida'; end if;
  insert into public.superbaby_photos(account_id, hash, data) values (acc, left(p_hash, 64), p_data)
    on conflict do nothing;
end $$;

create or replace function public.superbaby_photo_get(p_token text, p_hashes text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acc uuid := public.superbaby_auth(p_token);
begin
  return coalesce((select jsonb_object_agg(hash, data) from public.superbaby_photos
    where account_id = acc and hash = any(p_hashes)), '{}'::jsonb);
end $$;

-- Permissões: só as funções da API ficam abertas (o app usa a chave pública)
revoke execute on function public.superbaby_new_session(uuid), public.superbaby_auth(text) from public, anon, authenticated;
revoke execute on function public.superbaby_signup(text, text), public.superbaby_login(text, text), public.superbaby_logout(text),
  public.superbaby_change_password(text, text, text), public.superbaby_push(text, jsonb), public.superbaby_pull(text, timestamptz),
  public.superbaby_photo_missing(text, text[]), public.superbaby_photo_put(text, text, text), public.superbaby_photo_get(text, text[]) from public;
grant execute on function public.superbaby_signup(text, text), public.superbaby_login(text, text), public.superbaby_logout(text),
  public.superbaby_change_password(text, text, text), public.superbaby_push(text, jsonb), public.superbaby_pull(text, timestamptz),
  public.superbaby_photo_missing(text, text[]), public.superbaby_photo_put(text, text, text), public.superbaby_photo_get(text, text[]) to anon, authenticated;

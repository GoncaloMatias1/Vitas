-- Esquema da base de dados da Vitas (Supabase / Postgres).
-- Corre isto no SQL Editor de um projeto novo.

-- 1. Dados de cada utilizador: uma linha por conta, com tudo em JSON.
create table public.user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;
grant select, insert, update, delete on public.user_data to authenticated;

-- Cada pessoa só consegue ler e alterar a sua própria linha.
create policy "ver os meus dados" on public.user_data
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "criar os meus dados" on public.user_data
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "editar os meus dados" on public.user_data
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "apagar os meus dados" on public.user_data
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 2. Função mínima usada pelo workflow .github/workflows/keepalive.yml
--    para o projeto não ser pausado por inatividade. Não lê dados de ninguém.
create or replace function public.ping()
returns text
language sql
stable
set search_path = ''
as $$ select 'pong'::text $$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

-- 3. Amigos ------------------------------------------------------------

-- Perfis públicos: nome de utilizador para os amigos te encontrarem.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  display_name text check (display_name is null or char_length(display_name) <= 40),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
grant select, insert, update, delete on public.profiles to authenticated;
create policy "ver perfis" on public.profiles for select to authenticated using (true);
create policy "criar o meu perfil" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "editar o meu perfil" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "apagar o meu perfil" on public.profiles for delete to authenticated using ((select auth.uid()) = id);

-- Pedidos de amizade (pending) e amizades (accepted). Só quem recebe pode aceitar.
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references auth.users(id) on delete cascade,
  addressee uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester <> addressee)
);
create unique index friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee on public.friendships (addressee);
alter table public.friendships enable row level security;
grant select, insert, update, delete on public.friendships to authenticated;
create policy "ver os meus pedidos" on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester, addressee));
create policy "enviar pedido" on public.friendships for insert to authenticated
  with check ((select auth.uid()) = requester and status = 'pending');
create policy "aceitar pedido" on public.friendships for update to authenticated
  using ((select auth.uid()) = addressee) with check ((select auth.uid()) = addressee and status = 'accepted');
create policy "remover amizade" on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));

-- Função usada pelas regras, num esquema privado (fora da API).
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
create or replace function private.are_friends(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  )
$$;
revoke all on function private.are_friends(uuid, uuid) from public, anon;
grant execute on function private.are_friends(uuid, uuid) to authenticated;

-- O que cada pessoa escolhe partilhar de cada carro. Só o dono e os amigos leem.
create table public.shared_cars (
  owner_id uuid not null references auth.users(id) on delete cascade,
  car_id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner_id, car_id)
);
alter table public.shared_cars enable row level security;
grant select, insert, update, delete on public.shared_cars to authenticated;
create policy "ver carros partilhados" on public.shared_cars for select to authenticated
  using ((select auth.uid()) = owner_id or private.are_friends(owner_id, (select auth.uid())));
create policy "partilhar os meus carros" on public.shared_cars for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy "atualizar os meus carros" on public.shared_cars for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "deixar de partilhar" on public.shared_cars for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- 4. Limites ------------------------------------------------------------
-- Impede que alguém encha a base de dados com dados gigantes.
alter table public.user_data
  add constraint user_data_tamanho check (pg_column_size(data) <= 3000000);
alter table public.shared_cars
  add constraint shared_cars_tamanho check (pg_column_size(data) <= 300000),
  add constraint shared_cars_id check (char_length(car_id) <= 64);

-- 5. Apagar conta (RGPD) -----------------------------------------------
-- Apaga o utilizador; os dados, o perfil, as amizades e os carros partilhados
-- vão em cascata.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sem sessão iniciada';
  end if;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 6. Perfis privados ---------------------------------------------------
-- Só vês o teu perfil e os de quem tem pedido ou amizade contigo.
-- Para adicionar alguém procura-se pelo nome de utilizador exato.
drop policy if exists "ver perfis" on public.profiles;
create policy "ver perfis de quem conheço" on public.profiles for select to authenticated
  using (
    (select auth.uid()) = id
    or exists (
      select 1 from public.friendships f
      where (f.requester = (select auth.uid()) and f.addressee = profiles.id)
         or (f.addressee = (select auth.uid()) and f.requester = profiles.id)
    )
  );

create or replace function public.find_profile(uname text)
returns table (id uuid, username text, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.display_name
  from public.profiles p
  where p.username = lower(trim(uname))
  limit 1
$$;
revoke all on function public.find_profile(text) from public, anon;
grant execute on function public.find_profile(text) to authenticated;

-- 7. Privilégios mínimos -------------------------------------------------
-- Os papéis da API só têm o que precisam (sem TRUNCATE, que ignora o RLS).
revoke truncate, trigger, references on public.user_data, public.profiles, public.friendships, public.shared_cars from anon, authenticated;
revoke all on public.user_data, public.profiles, public.friendships, public.shared_cars from anon;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

-- 8. Carro de família -------------------------------------------------
-- Um carro partilhado com edição: o dono e os membros (amigos) registam
-- abastecimentos, manutenções, etc. no mesmo carro.
create table public.family_cars (
  car_id text primary key check (char_length(car_id) <= 64),
  owner_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) <= 2000000),
  updated_at timestamptz not null default now()
);
create table public.family_members (
  car_id text not null references public.family_cars(car_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (car_id, user_id)
);
create index family_members_user on public.family_members (user_id);
create index family_cars_owner on public.family_cars (owner_id);

create or replace function private.can_use_family_car(cid text, uid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.family_cars f where f.car_id = cid and f.owner_id = uid)
      or exists (select 1 from public.family_members m where m.car_id = cid and m.user_id = uid)
$$;
revoke all on function private.can_use_family_car(text, uuid) from public, anon;
grant execute on function private.can_use_family_car(text, uuid) to authenticated;

alter table public.family_cars enable row level security;
alter table public.family_members enable row level security;
revoke all on public.family_cars, public.family_members from anon, authenticated;
grant select, insert, delete on public.family_cars to authenticated;
grant update (data, updated_at) on public.family_cars to authenticated;
grant select, insert, delete on public.family_members to authenticated;

create policy "ver carros de família" on public.family_cars for select to authenticated
  using (private.can_use_family_car(car_id, (select auth.uid())));
create policy "criar carro de família" on public.family_cars for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "editar carro de família" on public.family_cars for update to authenticated
  using (private.can_use_family_car(car_id, (select auth.uid())))
  with check (private.can_use_family_car(car_id, (select auth.uid())));
create policy "deixar de partilhar carro de família" on public.family_cars for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "ver membros" on public.family_members for select to authenticated
  using (user_id = (select auth.uid()) or private.can_use_family_car(car_id, (select auth.uid())));
create policy "convidar amigo" on public.family_members for insert to authenticated
  with check (
    exists (select 1 from public.family_cars f where f.car_id = family_members.car_id and f.owner_id = (select auth.uid()))
    and user_id <> (select auth.uid())
    and private.are_friends((select auth.uid()), user_id)
  );
create policy "sair ou remover membro" on public.family_members for delete to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.family_cars f where f.car_id = family_members.car_id and f.owner_id = (select auth.uid()))
  );

-- 9. Fotos das faturas (Storage) ---------------------------------------
-- Caminho: <id do utilizador>/<id do carro>/<ficheiro>.jpg
-- Só o próprio vê e apaga as suas; num carro de família, os membros também veem.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('faturas', 'faturas', false, 3145728, array['image/jpeg'])
on conflict (id) do nothing;

create policy "faturas: ver" on storage.objects for select to authenticated
  using (bucket_id = 'faturas' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or private.can_use_family_car((storage.foldername(name))[2], (select auth.uid()))
  ));
create policy "faturas: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'faturas' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "faturas: apagar" on storage.objects for delete to authenticated
  using (bucket_id = 'faturas' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 10. Partilha individual (3.6) ------------------------------------------
-- Cada carro pode ter uma partilha para todos os amigos (audience = 'all')
-- e partilhas próprias para amigos concretos (audience = id do amigo).
-- Quem tem partilha própria só vê essa (e uma partilha própria com
-- {"hidden": true} quer dizer que esse amigo não vê o carro).
alter table public.shared_cars add column if not exists audience text not null default 'all';
alter table public.shared_cars drop constraint if exists shared_cars_pkey;
alter table public.shared_cars add primary key (owner_id, car_id, audience);
alter table public.shared_cars
  add constraint shared_cars_audience check (audience = 'all' or audience ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
create or replace function private.has_own_share(o uuid, cid text, uid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.shared_cars s where s.owner_id = o and s.car_id = cid and s.audience = uid::text) $$;
revoke all on function private.has_own_share(uuid, text, uuid) from public, anon;
grant execute on function private.has_own_share(uuid, text, uuid) to authenticated;
drop policy if exists "ver carros partilhados" on public.shared_cars;
create policy "ver carros partilhados" on public.shared_cars for select to authenticated
  using (
    (select auth.uid()) = owner_id
    or (
      private.are_friends(owner_id, (select auth.uid()))
      and (
        audience = (select auth.uid())::text
        or (audience = 'all' and not private.has_own_share(owner_id, car_id, (select auth.uid())))
      )
    )
  );

-- 11. Verificação em dois passos (3.6.1) ---------------------------------
-- Quem ligou a verificação em dois passos (app de autenticação) só consegue
-- ler ou mudar dados depois de pôr o código: sessão com aal2.
-- Quem não a ligou continua a funcionar como antes.
create or replace function private.mfa_ok()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((select auth.jwt()->>'aal'), '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
$$;
revoke all on function private.mfa_ok() from public, anon;
grant execute on function private.mfa_ok() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['user_data','profiles','friendships','shared_cars','family_cars','family_members'] loop
    execute format('drop policy if exists "dois passos" on public.%I', t);
    execute format('create policy "dois passos" on public.%I as restrictive for all to authenticated using (private.mfa_ok()) with check (private.mfa_ok())', t);
  end loop;
end $$;

drop policy if exists "faturas: dois passos" on storage.objects;
create policy "faturas: dois passos" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'faturas' or private.mfa_ok())
  with check (bucket_id <> 'faturas' or private.mfa_ok());

create or replace function public.find_profile(uname text)
returns table(id uuid, username text, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.display_name
  from public.profiles p
  where p.username = lower(trim(uname)) and private.mfa_ok()
  limit 1
$$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sem sessão iniciada';
  end if;
  if not private.mfa_ok() then
    raise exception 'Confirma primeiro o código da verificação em dois passos';
  end if;
  delete from auth.users where id = uid;
end;
$$;

-- 12. Amizades e carros de família à prova de abusos (5.3.1) ---------------
-- Quem recebe um pedido só o pode aceitar. Não pode trocar as pessoas do pedido.
revoke update on public.friendships from authenticated;
grant update (status) on public.friendships to authenticated;

-- Um carro só pode passar a carro de família pela mão do dono: se já está na
-- conta de outra pessoa, ou se é ela que o partilha, o pedido é recusado.
create or replace function private.car_of_someone_else(cid text, uid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.shared_cars s where s.car_id = cid and s.owner_id <> uid)
      or exists (select 1 from public.user_data u
                 where u.user_id <> uid and u.data->'cars' @> jsonb_build_array(jsonb_build_object('id', cid)))
$$;
revoke all on function private.car_of_someone_else(text, uuid) from public, anon;
grant execute on function private.car_of_someone_else(text, uuid) to authenticated;
drop policy if exists "criar carro de família" on public.family_cars;
create policy "criar carro de família" on public.family_cars for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and not private.car_of_someone_else(car_id, (select auth.uid()))
  );

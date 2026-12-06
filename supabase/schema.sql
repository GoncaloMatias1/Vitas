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
as $$ select 'pong'::text $$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

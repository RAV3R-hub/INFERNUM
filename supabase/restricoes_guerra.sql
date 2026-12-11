-- =====================================================================
--  Restrições de escalação na Guerra (Dezembro/2026)
--  O líder e os oficiais marcam em quais categorias da Guerra um membro
--  não deve jogar (Exaltação, Eminência, Renome ou Orgulho), com motivo e
--  data de fim opcionais.
--  Na montagem dos times a restrição só gera um AVISO: o oficial ainda pode
--  escalar o membro manualmente. O "Sugerir times" respeita a restrição.
--  Quem vê: só o líder e os oficiais. Quem edita: o líder sempre; oficiais
--  conforme a permissão "Montar times" (teams_build).
--  Só ADICIONA uma tabela nova. Nenhum dado existente é alterado ou
--  apagado. Pode ser executado de novo.
-- =====================================================================

create table if not exists public.war_restrictions (
  member_id  uuid not null references public.profiles(id) on delete cascade,
  war_group  text not null check (war_group in ('Exaltação', 'Eminência', 'Renome', 'Orgulho')),
  reason     text check (reason is null or char_length(reason) <= 200),
  until      date,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (member_id, war_group)
);

alter table public.war_restrictions enable row level security;

drop policy if exists "war_restrictions_select" on public.war_restrictions;
create policy "war_restrictions_select" on public.war_restrictions
  for select to authenticated using (public.is_officer());

drop policy if exists "war_restrictions_insert" on public.war_restrictions;
create policy "war_restrictions_insert" on public.war_restrictions
  for insert to authenticated with check (public.officer_can('teams_build'));

drop policy if exists "war_restrictions_update" on public.war_restrictions;
create policy "war_restrictions_update" on public.war_restrictions
  for update to authenticated using (public.officer_can('teams_build')) with check (public.officer_can('teams_build'));

drop policy if exists "war_restrictions_delete" on public.war_restrictions;
create policy "war_restrictions_delete" on public.war_restrictions
  for delete to authenticated using (public.officer_can('teams_build'));

grant select, insert, update, delete on public.war_restrictions to authenticated;

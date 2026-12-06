-- =====================================================================
--  Inteligência (Dezembro/2026)
--  Área da staff (líder e oficiais) com os dados extraídos do jogo:
--  servidores, capturas (uma por dump importado), personagens de cada
--  captura, codinomes dos clãs, alianças e os clãs de cada aliança.
--  Não tem ligação com membros, eventos ou times do site.
--  O ID do personagem nunca é gravado: o site guarda só uma "impressão"
--  (SHA-256) dele, que serve para reconhecer o mesmo personagem entre
--  capturas, inclusive quando ele troca de nome ou de clã.
--  Só ADICIONA tabelas e funções. Nenhum dado existente é alterado ou
--  apagado. Pode ser executado de novo.
-- =====================================================================

create table if not exists public.intel_servers (
  id         bigint generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.intel_snapshots (
  id          bigint generated always as identity primary key,
  server_id   bigint not null references public.intel_servers(id) on delete cascade,
  captured_on date not null,
  source      text check (char_length(source) <= 200),
  chars       integer not null default 0,
  complete    boolean not null default false,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists intel_snapshots_server_idx on public.intel_snapshots (server_id, captured_on);

create table if not exists public.intel_chars (
  id          bigint generated always as identity primary key,
  snapshot_id bigint not null references public.intel_snapshots(id) on delete cascade,
  char_key    text not null check (char_length(char_key) between 8 and 64),
  name        text not null check (char_length(name) between 1 and 60),
  clan_id     text check (char_length(clan_id) <= 40),
  clan_name   text check (char_length(clan_name) <= 60),
  class       smallint check (class between 1 and 10),
  level       smallint check (level between 0 and 100),
  paragon     integer check (paragon >= 0),
  resonance   integer check (resonance >= 0),
  combat      integer check (combat >= 0),
  last_seen   timestamptz,
  unique (snapshot_id, char_key)
);
-- PvP (Campo de Batalha): guardado desde já para as visões de PvP que virão.
-- rank/rank_value/pvp_score vêm da ficha do personagem; o resto, do ranking por classe.
alter table public.intel_chars add column if not exists pvp_rank        smallint check (pvp_rank >= 0);
alter table public.intel_chars add column if not exists pvp_rank_value  integer  check (pvp_rank_value >= 0);
alter table public.intel_chars add column if not exists pvp_score       integer  check (pvp_score >= 0);
alter table public.intel_chars add column if not exists pvp_class       smallint check (pvp_class between 1 and 10);
alter table public.intel_chars add column if not exists pvp_position    integer  check (pvp_position >= 0);
alter table public.intel_chars add column if not exists pvp_points      integer  check (pvp_points >= 0);
alter table public.intel_chars add column if not exists pvp_tier        text     check (char_length(pvp_tier) <= 30);
alter table public.intel_chars add column if not exists pvp_matches_min integer  check (pvp_matches_min >= 0);
alter table public.intel_chars add column if not exists pvp_matches     integer  check (pvp_matches >= 0);
alter table public.intel_chars add column if not exists pvp_winrate     numeric(5,1) check (pvp_winrate between 0 and 100);
alter table public.intel_chars add column if not exists pvp_updated     timestamptz;
create index if not exists intel_chars_key_idx on public.intel_chars (char_key);
create index if not exists intel_chars_clan_idx on public.intel_chars (snapshot_id, clan_id);

-- Codinome do clã (servidor + ID do clã no jogo): nome fácil de digitar na busca,
-- porque muitos clãs usam símbolos e letras especiais no nome.
create table if not exists public.intel_clan_aliases (
  id         bigint generated always as identity primary key,
  server_id  bigint not null references public.intel_servers(id) on delete cascade,
  clan_id    text not null check (char_length(clan_id) between 1 and 40),
  alias      text not null check (char_length(alias) between 1 and 30),
  updated_at timestamptz not null default now(),
  unique (server_id, clan_id)
);

create table if not exists public.intel_alliances (
  id         bigint generated always as identity primary key,
  name       text not null check (char_length(name) between 1 and 40),
  color      text not null default '#c9a04a' check (color ~ '^#[0-9a-fA-F]{6}$'),
  note       text check (char_length(note) <= 300),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Um clã (servidor + ID do clã no jogo) fica em uma aliança só.
-- Uma aliança pode ter clãs de servidores diferentes.
create table if not exists public.intel_alliance_clans (
  id          bigint generated always as identity primary key,
  alliance_id bigint not null references public.intel_alliances(id) on delete cascade,
  server_id   bigint not null references public.intel_servers(id) on delete cascade,
  clan_id     text not null check (char_length(clan_id) between 1 and 40),
  clan_name   text check (char_length(clan_name) <= 60),
  unique (server_id, clan_id)
);

alter table public.intel_servers        enable row level security;
alter table public.intel_snapshots      enable row level security;
alter table public.intel_chars          enable row level security;
alter table public.intel_clan_aliases   enable row level security;
alter table public.intel_alliances      enable row level security;
alter table public.intel_alliance_clans enable row level security;
-- Ver: só a staff. Escrever: só pelas funções abaixo.
drop policy if exists "intel_servers_select" on public.intel_servers;
create policy "intel_servers_select" on public.intel_servers for select to authenticated using (public.is_officer());
drop policy if exists "intel_snapshots_select" on public.intel_snapshots;
create policy "intel_snapshots_select" on public.intel_snapshots for select to authenticated using (public.is_officer());
drop policy if exists "intel_chars_select" on public.intel_chars;
create policy "intel_chars_select" on public.intel_chars for select to authenticated using (public.is_officer());
drop policy if exists "intel_clan_aliases_select" on public.intel_clan_aliases;
create policy "intel_clan_aliases_select" on public.intel_clan_aliases for select to authenticated using (public.is_officer());
drop policy if exists "intel_alliances_select" on public.intel_alliances;
create policy "intel_alliances_select" on public.intel_alliances for select to authenticated using (public.is_officer());
drop policy if exists "intel_alliance_clans_select" on public.intel_alliance_clans;
create policy "intel_alliance_clans_select" on public.intel_alliance_clans for select to authenticated using (public.is_officer());

create or replace function public.intel_guard() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_officer() then raise exception 'Só oficiais e o líder usam a Inteligência' using errcode = '42501'; end if;
end $$;

-- Servidores: cadastrados pela staff (Malah, Mega e os próximos)
create or replace function public.intel_add_server(p_name text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_name text := left(trim(p_name), 40);
begin
  perform public.intel_guard();
  if nullif(v_name, '') is null then raise exception 'Informe o nome do servidor'; end if;
  select id into v_id from public.intel_servers where lower(name) = lower(v_name);
  if v_id is not null then return v_id; end if;
  insert into public.intel_servers (name) values (v_name) returning id into v_id;
  return v_id;
end $$;

-- Importação em três passos (a planilha de um servidor passa de mil linhas):
-- 1) cria a captura, 2) envia os personagens em partes, 3) marca como completa.
create or replace function public.intel_create_snapshot(p_server_id bigint, p_captured_on date, p_source text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public.intel_guard();
  if not exists (select 1 from public.intel_servers where id = p_server_id) then raise exception 'Servidor não encontrado'; end if;
  if p_captured_on is null or p_captured_on > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Data do dump inválida'; end if;
  insert into public.intel_snapshots (server_id, captured_on, source)
  values (p_server_id, p_captured_on, left(nullif(trim(p_source), ''), 200))
  returning id into v_id;
  return v_id;
end $$;

-- p_chars = [{char_key, name, clan_id, clan_name, class, level, paragon, resonance, combat, last_seen}]
create or replace function public.intel_add_chars(p_snapshot_id bigint, p_chars jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  perform public.intel_guard();
  if not exists (select 1 from public.intel_snapshots where id = p_snapshot_id and not complete) then
    raise exception 'Captura não encontrada ou já concluída';
  end if;
  if p_chars is null or jsonb_typeof(p_chars) <> 'array' then raise exception 'Lista de personagens inválida'; end if;
  if jsonb_array_length(p_chars) > 1000 then raise exception 'Envie no máximo 1000 personagens por vez'; end if;
  insert into public.intel_chars (snapshot_id, char_key, name, clan_id, clan_name, class, level, paragon, resonance, combat, last_seen,
         pvp_rank, pvp_rank_value, pvp_score, pvp_class, pvp_position, pvp_points, pvp_tier, pvp_matches_min, pvp_matches, pvp_winrate, pvp_updated)
  select p_snapshot_id, c->>'char_key', left(trim(c->>'name'), 60),
         left(nullif(trim(c->>'clan_id'), ''), 40), left(nullif(trim(c->>'clan_name'), ''), 60),
         nullif(c->>'class', '')::smallint, nullif(c->>'level', '')::smallint, nullif(c->>'paragon', '')::int,
         nullif(c->>'resonance', '')::int, nullif(c->>'combat', '')::int, nullif(c->>'last_seen', '')::timestamptz,
         nullif(c->>'pvp_rank', '')::smallint, nullif(c->>'pvp_rank_value', '')::int, nullif(c->>'pvp_score', '')::int,
         nullif(c->>'pvp_class', '')::smallint, nullif(c->>'pvp_position', '')::int, nullif(c->>'pvp_points', '')::int,
         left(nullif(trim(c->>'pvp_tier'), ''), 30), nullif(c->>'pvp_matches_min', '')::int, nullif(c->>'pvp_matches', '')::int,
         nullif(c->>'pvp_winrate', '')::numeric, nullif(c->>'pvp_updated', '')::timestamptz
  from jsonb_array_elements(p_chars) c
  where nullif(trim(c->>'name'), '') is not null and nullif(c->>'char_key', '') is not null
  on conflict (snapshot_id, char_key) do nothing;
  get diagnostics v_n = row_count;
  update public.intel_snapshots set chars = chars + v_n where id = p_snapshot_id;
  return v_n;
end $$;

create or replace function public.intel_finish_snapshot(p_snapshot_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.intel_guard();
  update public.intel_snapshots set complete = true where id = p_snapshot_id;
end $$;

create or replace function public.intel_delete_snapshot(p_snapshot_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.intel_guard();
  delete from public.intel_snapshots where id = p_snapshot_id;
end $$;

-- Codinome do clã (texto vazio apaga)
create or replace function public.intel_set_clan_alias(p_server_id bigint, p_clan_id text, p_alias text) returns void
language plpgsql security definer set search_path = public as $$
declare v_alias text := left(trim(p_alias), 30);
begin
  perform public.intel_guard();
  if nullif(trim(p_clan_id), '') is null then raise exception 'Clã sem ID'; end if;
  if nullif(v_alias, '') is null then
    delete from public.intel_clan_aliases where server_id = p_server_id and clan_id = p_clan_id;
    return;
  end if;
  insert into public.intel_clan_aliases (server_id, clan_id, alias) values (p_server_id, p_clan_id, v_alias)
  on conflict (server_id, clan_id) do update set alias = excluded.alias, updated_at = now();
end $$;

-- Alianças
create or replace function public.intel_save_alliance(p_id bigint, p_name text, p_color text, p_note text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public.intel_guard();
  if nullif(trim(p_name), '') is null then raise exception 'Informe o nome da aliança'; end if;
  if p_id is null then
    insert into public.intel_alliances (name, color, note)
    values (left(trim(p_name), 40), coalesce(p_color, '#c9a04a'), left(nullif(trim(p_note), ''), 300))
    returning id into v_id;
  else
    update public.intel_alliances set name = left(trim(p_name), 40), color = coalesce(p_color, color), note = left(nullif(trim(p_note), ''), 300)
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Aliança não encontrada'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.intel_delete_alliance(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.intel_guard();
  delete from public.intel_alliances where id = p_id;
end $$;

-- Coloca o clã na aliança (ou tira, com p_alliance_id nulo). Se já estava em outra, muda.
create or replace function public.intel_set_clan_alliance(p_server_id bigint, p_clan_id text, p_clan_name text, p_alliance_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.intel_guard();
  if nullif(trim(p_clan_id), '') is null then raise exception 'Clã sem ID'; end if;
  if p_alliance_id is null then
    delete from public.intel_alliance_clans where server_id = p_server_id and clan_id = p_clan_id;
    return;
  end if;
  insert into public.intel_alliance_clans (alliance_id, server_id, clan_id, clan_name)
  values (p_alliance_id, p_server_id, p_clan_id, left(nullif(trim(p_clan_name), ''), 60))
  on conflict (server_id, clan_id) do update set alliance_id = excluded.alliance_id, clan_name = excluded.clan_name;
end $$;

revoke all on function public.intel_guard() from public, anon;
revoke all on function public.intel_add_server(text) from public, anon;
revoke all on function public.intel_create_snapshot(bigint, date, text) from public, anon;
revoke all on function public.intel_add_chars(bigint, jsonb) from public, anon;
revoke all on function public.intel_finish_snapshot(bigint) from public, anon;
revoke all on function public.intel_delete_snapshot(bigint) from public, anon;
revoke all on function public.intel_set_clan_alias(bigint, text, text) from public, anon;
revoke all on function public.intel_save_alliance(bigint, text, text, text) from public, anon;
revoke all on function public.intel_delete_alliance(bigint) from public, anon;
revoke all on function public.intel_set_clan_alliance(bigint, text, text, bigint) from public, anon;
grant execute on function public.intel_guard() to authenticated;
grant execute on function public.intel_add_server(text) to authenticated;
grant execute on function public.intel_create_snapshot(bigint, date, text) to authenticated;
grant execute on function public.intel_add_chars(bigint, jsonb) to authenticated;
grant execute on function public.intel_finish_snapshot(bigint) to authenticated;
grant execute on function public.intel_delete_snapshot(bigint) to authenticated;
grant execute on function public.intel_set_clan_alias(bigint, text, text) to authenticated;
grant execute on function public.intel_save_alliance(bigint, text, text, text) to authenticated;
grant execute on function public.intel_delete_alliance(bigint) to authenticated;
grant execute on function public.intel_set_clan_alliance(bigint, text, text, bigint) to authenticated;

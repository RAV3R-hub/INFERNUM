-- =====================================================================
--  Inteligência: complementos da ficha do personagem (Dezembro/2026)
--  A staff completa à mão o que o dump não traz (taxa de combate, Ressonância
--  real de quem tirou as gemas, Armadura, Perfurar Armadura, Potência,
--  Resistência e uma observação). Os dados dos dumps não são alterados:
--  os complementos ficam numa tabela própria, pela "impressão" (char_key)
--  do personagem, e cada mudança fica registrada com quem fez e quando.
--  Só ADICIONA tabelas e funções. Pode ser executado de novo.
--  Requer o arquivo inteligencia.sql (funções is_officer e intel_guard).
-- =====================================================================

create table if not exists public.intel_char_edits (
  char_key        text primary key check (char_length(char_key) between 16 and 80),
  resonance       integer check (resonance between 0 and 100000),
  paragon         integer check (paragon between 0 and 100000),
  combat          integer check (combat between 0 and 10000000),
  armor           integer check (armor between 0 and 10000000),
  armor_pen       integer check (armor_pen between 0 and 10000000),
  potency         integer check (potency between 0 and 10000000),
  resistance      integer check (resistance between 0 and 10000000),
  note            text check (char_length(note) <= 500),
  updated_by      uuid references public.profiles(id) on delete set null,
  updated_by_name text check (char_length(updated_by_name) <= 60),
  updated_at      timestamptz not null default now()
);

-- Cada salvamento: o que mudou (campo → [antes, depois]), quem e quando
create table if not exists public.intel_char_edit_log (
  id              bigint generated always as identity primary key,
  char_key        text not null check (char_length(char_key) between 16 and 80),
  changes         jsonb not null,
  changed_by      uuid references public.profiles(id) on delete set null,
  changed_by_name text check (char_length(changed_by_name) <= 60),
  changed_at      timestamptz not null default now()
);
create index if not exists intel_char_edit_log_key_idx on public.intel_char_edit_log (char_key, changed_at desc);

alter table public.intel_char_edits    enable row level security;
alter table public.intel_char_edit_log enable row level security;
-- Ver: só a staff. Escrever: só pela função abaixo.
drop policy if exists "intel_char_edits_select" on public.intel_char_edits;
create policy "intel_char_edits_select" on public.intel_char_edits for select to authenticated using (public.is_officer());
drop policy if exists "intel_char_edit_log_select" on public.intel_char_edit_log;
create policy "intel_char_edit_log_select" on public.intel_char_edit_log for select to authenticated using (public.is_officer());

-- Salva os complementos de um personagem. p_data traz todos os campos; vazio/nulo apaga o campo.
-- Sem nenhum campo preenchido, a linha sai da tabela (o registro da mudança fica).
create or replace function public.intel_save_char_edit(p_char_key text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_old  public.intel_char_edits;
  v_new  public.intel_char_edits;
  v_name text;
  v_chg  jsonb := '{}'::jsonb;
  f      text;
  num    constant text[] := array['resonance', 'paragon', 'combat', 'armor', 'armor_pen', 'potency', 'resistance'];
begin
  perform public.intel_guard();
  if p_char_key is null or char_length(p_char_key) not between 16 and 80 then raise exception 'Personagem inválido'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'Dados inválidos'; end if;
  select coalesce(nullif(trim(game_name), ''), nullif(trim(discord_name), ''), 'Staff') into v_name from public.profiles where id = auth.uid();
  select * into v_old from public.intel_char_edits where char_key = p_char_key;

  v_new.char_key   := p_char_key;
  v_new.resonance  := nullif(p_data->>'resonance', '')::integer;
  v_new.paragon    := nullif(p_data->>'paragon', '')::integer;
  v_new.combat     := nullif(p_data->>'combat', '')::integer;
  v_new.armor      := nullif(p_data->>'armor', '')::integer;
  v_new.armor_pen  := nullif(p_data->>'armor_pen', '')::integer;
  v_new.potency    := nullif(p_data->>'potency', '')::integer;
  v_new.resistance := nullif(p_data->>'resistance', '')::integer;
  v_new.note       := left(nullif(trim(p_data->>'note'), ''), 500);

  foreach f in array num || array['note'] loop
    if (to_jsonb(v_old)->f) is distinct from (to_jsonb(v_new)->f)
       and not (coalesce(to_jsonb(v_old)->f, 'null'::jsonb) = 'null'::jsonb and coalesce(to_jsonb(v_new)->f, 'null'::jsonb) = 'null'::jsonb) then
      v_chg := v_chg || jsonb_build_object(f, jsonb_build_array(to_jsonb(v_old)->f, to_jsonb(v_new)->f));
    end if;
  end loop;
  if v_chg = '{}'::jsonb then return; end if;

  if v_new.resonance is null and v_new.paragon is null and v_new.combat is null and v_new.armor is null and v_new.armor_pen is null
     and v_new.potency is null and v_new.resistance is null and v_new.note is null then
    delete from public.intel_char_edits where char_key = p_char_key;
  else
    insert into public.intel_char_edits (char_key, resonance, paragon, combat, armor, armor_pen, potency, resistance, note, updated_by, updated_by_name, updated_at)
    values (p_char_key, v_new.resonance, v_new.paragon, v_new.combat, v_new.armor, v_new.armor_pen, v_new.potency, v_new.resistance, v_new.note, auth.uid(), left(v_name, 60), now())
    on conflict (char_key) do update set resonance = excluded.resonance, paragon = excluded.paragon, combat = excluded.combat, armor = excluded.armor,
      armor_pen = excluded.armor_pen, potency = excluded.potency, resistance = excluded.resistance, note = excluded.note,
      updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name, updated_at = now();
  end if;
  insert into public.intel_char_edit_log (char_key, changes, changed_by, changed_by_name) values (p_char_key, v_chg, auth.uid(), left(v_name, 60));
end $$;

revoke all on function public.intel_save_char_edit(text, jsonb) from public, anon;
grant execute on function public.intel_save_char_edit(text, jsonb) to authenticated;

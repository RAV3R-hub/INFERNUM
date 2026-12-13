-- =====================================================================
--  Inteligência: ligação dos personagens com membros e Clãs rivais (Dezembro/2026)
--  Os dumps identificam o personagem pelo ID do jogo; o perfil dos membros
--  e as leituras de Clãs rivais só têm o nome. O site liga sozinho quando o
--  nome bate no mesmo clã e sugere os casos duvidosos. O que a staff confirma
--  ("é este") ou descarta ("não é") fica nesta tabela.
--  Também passa a guardar a data de cada campo editado na ficha, para valer
--  sempre o valor mais recente entre a edição, o perfil do membro e a leitura.
--  Só ADICIONA tabelas, colunas e funções. Pode ser executado de novo.
--  Requer inteligencia.sql e inteligencia_fichas.sql.
-- =====================================================================

create table if not exists public.intel_char_links (
  id              bigint generated always as identity primary key,
  char_key        text not null check (char_length(char_key) between 16 and 80),
  source          text not null check (source in ('member', 'rival')),
  member_id       uuid references public.profiles(id) on delete cascade,
  rival_clan      text check (char_length(rival_clan) <= 60),
  rival_name      text check (char_length(rival_name) <= 60),
  status          text not null check (status in ('linked', 'rejected')),
  created_by      uuid references public.profiles(id) on delete set null,
  created_by_name text check (char_length(created_by_name) <= 60),
  created_at      timestamptz not null default now(),
  check ((source = 'member' and member_id is not null and rival_name is null and rival_clan is null)
      or (source = 'rival' and member_id is null and rival_name is not null and rival_clan is not null))
);
create index if not exists intel_char_links_key_idx on public.intel_char_links (char_key);

alter table public.intel_char_links enable row level security;
drop policy if exists "intel_char_links_select" on public.intel_char_links;
create policy "intel_char_links_select" on public.intel_char_links for select to authenticated using (public.is_officer());

-- p_status: 'linked' (é este), 'rejected' (não é) ou 'none' (desfaz a decisão sobre este par)
-- Um personagem fica ligado a um membro e a um jogador de leitura, no máximo; e cada um deles a um personagem só.
create or replace function public.intel_set_char_link(p_char_key text, p_source text, p_member_id uuid, p_rival_clan text, p_rival_name text, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_clan text := left(nullif(trim(p_rival_clan), ''), 60);
  v_rn   text := left(nullif(trim(p_rival_name), ''), 60);
begin
  perform public.intel_guard();
  if p_char_key is null or char_length(p_char_key) not between 16 and 80 then raise exception 'Personagem inválido'; end if;
  if p_source not in ('member', 'rival') then raise exception 'Fonte inválida'; end if;
  if p_status not in ('linked', 'rejected', 'none') then raise exception 'Situação inválida'; end if;
  if p_source = 'member' and p_member_id is null then raise exception 'Informe o membro'; end if;
  if p_source = 'rival' and (v_clan is null or v_rn is null) then raise exception 'Informe o clã e o nome da leitura'; end if;
  select coalesce(nullif(trim(game_name), ''), nullif(trim(discord_name), ''), 'Staff') into v_name from public.profiles where id = auth.uid();

  -- decisão anterior sobre o mesmo par
  delete from public.intel_char_links
   where char_key = p_char_key and source = p_source
     and member_id is not distinct from (case when p_source = 'member' then p_member_id end)
     and rival_clan is not distinct from (case when p_source = 'rival' then v_clan end)
     and rival_name is not distinct from (case when p_source = 'rival' then v_rn end);
  if p_status = 'linked' then
    -- o personagem deixa a ligação anterior desta fonte, e o membro/jogador deixa outro personagem
    delete from public.intel_char_links where source = p_source and status = 'linked'
       and (char_key = p_char_key
         or (p_source = 'member' and member_id = p_member_id)
         or (p_source = 'rival' and rival_clan = v_clan and rival_name = v_rn));
  end if;
  if p_status <> 'none' then
    insert into public.intel_char_links (char_key, source, member_id, rival_clan, rival_name, status, created_by, created_by_name)
    values (p_char_key, p_source, case when p_source = 'member' then p_member_id end, case when p_source = 'rival' then v_clan end,
            case when p_source = 'rival' then v_rn end, p_status, auth.uid(), left(v_name, 60));
  end if;
end $$;

revoke all on function public.intel_set_char_link(text, text, uuid, text, text, text) from public, anon;
grant execute on function public.intel_set_char_link(text, text, uuid, text, text, text) to authenticated;

-- Data de cada campo editado na ficha (campo → quando foi alterado)
alter table public.intel_char_edits add column if not exists field_at jsonb not null default '{}'::jsonb;

-- Versão nova do salvamento da ficha: igual à anterior, e grava a data dos campos alterados
create or replace function public.intel_save_char_edit(p_char_key text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_old  public.intel_char_edits;
  v_new  public.intel_char_edits;
  v_name text;
  v_chg  jsonb := '{}'::jsonb;
  v_at   jsonb := '{}'::jsonb;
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
    if coalesce(to_jsonb(v_old)->f, 'null'::jsonb) is distinct from coalesce(to_jsonb(v_new)->f, 'null'::jsonb) then
      v_chg := v_chg || jsonb_build_object(f, jsonb_build_array(to_jsonb(v_old)->f, to_jsonb(v_new)->f));
      if f = any(num) then v_at := v_at || jsonb_build_object(f, now()); end if;
    end if;
  end loop;
  if v_chg = '{}'::jsonb then return; end if;

  if v_new.resonance is null and v_new.paragon is null and v_new.combat is null and v_new.armor is null and v_new.armor_pen is null
     and v_new.potency is null and v_new.resistance is null and v_new.note is null then
    delete from public.intel_char_edits where char_key = p_char_key;
  else
    insert into public.intel_char_edits (char_key, resonance, paragon, combat, armor, armor_pen, potency, resistance, note, updated_by, updated_by_name, updated_at, field_at)
    values (p_char_key, v_new.resonance, v_new.paragon, v_new.combat, v_new.armor, v_new.armor_pen, v_new.potency, v_new.resistance, v_new.note, auth.uid(), left(v_name, 60), now(), v_at)
    on conflict (char_key) do update set resonance = excluded.resonance, paragon = excluded.paragon, combat = excluded.combat, armor = excluded.armor,
      armor_pen = excluded.armor_pen, potency = excluded.potency, resistance = excluded.resistance, note = excluded.note,
      updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name, updated_at = now(),
      field_at = coalesce(public.intel_char_edits.field_at, '{}'::jsonb) || excluded.field_at;
  end if;
  insert into public.intel_char_edit_log (char_key, changes, changed_by, changed_by_name) values (p_char_key, v_chg, auth.uid(), left(v_name, 60));
end $$;

revoke all on function public.intel_save_char_edit(text, jsonb) from public, anon;
grant execute on function public.intel_save_char_edit(text, jsonb) to authenticated;

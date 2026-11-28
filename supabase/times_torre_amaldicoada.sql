-- Torre Amaldiçoada no formato "Outros": até 10 membros por time.
-- Os demais eventos (e a Torre no formato Guerra) continuam com 8.
-- Só substitui a função do gatilho team_slot_check; nenhuma tabela é alterada.
-- Rodar uma vez em: Supabase → SQL Editor → colar tudo → Run.

create or replace function public.team_slot_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_max int := 8;
begin
  if not exists (select 1 from public.rsvps
                 where event_id = new.event_id and user_id = new.user_id and going) then
    raise exception 'Este membro não confirmou presença no evento';
  end if;

  select case when e.team_format = 'rito' and lower(t.name) = 'torre amaldiçoada' then 10 else 8 end
    into v_max
    from public.events e join public.event_types t on t.id = e.type_id
   where e.id = new.event_id;
  v_max := coalesce(v_max, 8);

  if (select count(*) from public.team_slots
      where event_id = new.event_id and team = new.team and user_id <> new.user_id) >= v_max then
    raise exception 'O time % já tem % membros', new.team, v_max;
  end if;
  return new;
end $$;

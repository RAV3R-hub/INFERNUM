(() => {
  'use strict';

  const CFG = window.CLAN_CONFIG || {};
  // "?demo" no endereço força o modo demonstração (dados fictícios), útil para testar sem mexer no banco real
  const DEMO = new URLSearchParams(location.search).has('demo') || !CFG.supabaseUrl || !CFG.supabaseAnonKey;

  const ROLE_LABEL = { pending: 'Aguardando aprovação', member: 'Membro', officer: 'Oficial', leader: 'Líder', former: 'Ex-membro' };
  const ROLE_ORDER = { leader: 0, officer: 1, member: 2, pending: 3, former: 4 };
  const ACTIVE_ROLES = ['member', 'officer', 'leader'];

  const CLASSES = [
    { key: 'dh', label: 'DH', short: 'DH', color: '#7cb342' },
    { key: 'cruzado', label: 'Cruzado', short: 'CRU', color: '#e0b84a' },
    { key: 'mago', label: 'Mago', short: 'MAG', color: '#5aa0e6' },
    { key: 'bk', label: 'BK', short: 'BK', color: '#e0524a' },
    { key: 'monge', label: 'Monge', short: 'MON', color: '#f39c4a' },
    { key: 'druida', label: 'Druida', short: 'DRU', color: '#4caf8a' },
    { key: 'barbaro', label: 'Bárbaro', short: 'BAR', color: '#c58a55' },
    { key: 'necromante', label: 'Necromante', short: 'NEC', color: '#a493e0' },
    { key: 'bruxo', label: 'Bruxo', short: 'BRX', color: '#d16ba5' },
    { key: 'tempest', label: 'Tempest', short: 'TMP', color: '#3fc1c9' },
  ];
  const CLASS = Object.fromEntries(CLASSES.map((c) => [c.key, c]));
  const ATTRS = [
    { key: 'armor', label: 'Armadura', short: 'ARM' },
    { key: 'armor_pen', label: 'Perfurar Armadura', short: 'PEN' },
    { key: 'potency', label: 'Potência', short: 'POT' },
    { key: 'resistance', label: 'Resistência', short: 'RES' },
    { key: 'resonance', label: 'Ressonância', short: 'RSN' },
  ];
  const BUILD_KEYS = ['char_class', ...ATTRS.map((a) => a.key)];

  const TEAM_SIZE = 8;
  const TEAM_SIZE_TOWER = 10; // Torre Amaldiçoada no formato Outros: até 10 por time
  const RITE_MAX = 10;
  const WAR_GROUPS = ['Exaltação', 'Eminência', 'Renome', 'Orgulho'];
  const FORMAT_LABEL = { guerra: 'Guerra', rito: 'Outros' };
  const TEAM_NAME_MAX = 30;

  // Recrutamentos: membros procurando gente para Grupo Guerreiro, PvP etc.
  const RECRUIT_ON = true;
  const RECRUIT_CATS = [
    { key: 'pvp', label: 'Evento PvP', icon: '⚔️' },
    { key: 'warband', label: 'Grupo Guerreiro', icon: '🛡️' },
    { key: 'other', label: 'Outro', icon: '📣' },
  ];
  const RECRUIT_CAT = Object.fromEntries(RECRUIT_CATS.map((c) => [c.key, c]));
  const RECRUIT_STATUS = { pending: 'Aguardando aprovação', open: 'Aberto', closed: 'Encerrado', rejected: 'Recusado' };

  // Tickets: membros falam com a liderança (podem ser anônimos)
  const TICKETS_ON = true;
  const TICKET_CATS = [
    { key: 'suggestion', label: 'Sugestão', icon: '💡' },
    { key: 'improvement', label: 'Melhorias', icon: '🛠️' },
    { key: 'report', label: 'Reclamação / Denúncia', icon: '🚩' },
    { key: 'question', label: 'Dúvida', icon: '❓' },
    { key: 'site', label: 'Problema no site', icon: '🐞' },
    { key: 'other', label: 'Outros', icon: '📝' },
  ];
  const TICKET_CAT = Object.fromEntries(TICKET_CATS.map((c) => [c.key, c]));
  const TICKET_STATUS = { open: 'Aberto', progress: 'Em atendimento', resolved: 'Resolvido' };
  const TICKET_MAX_IMAGES = 3;

  // Sugestões no campo "título" — o oficial pode digitar qualquer outro nome.
  const EVENT_SUGGESTIONS = [
    'Guerra das Sombras', 'Rito do Exílio', 'Portões Demoníacos', 'Assalto ao Cofre',
    'Arena Ancestral', 'Pesadelo Ancestral', 'Carruagem Assombrada', 'Torre Amaldiçoada',
    'Raid do clã', 'Reunião do clã',
  ];
  // Eventos que começaram há menos disso ainda aparecem em "Próximos" (com o selo "Agora");
  // depois passam sozinhos para "Passados".
  const STILL_UPCOMING_MS = 20 * 60 * 1000;
  const PAST_PAGE = 40; // eventos passados por página (o resto vem em "Carregar mais antigos")
  // Prazo para responder (minutos antes do início). null = sem prazo.
  const RSVP_CLOSE_OPTIONS = [[null, 'Sem prazo'], [30, '30 min antes'], [60, '1h antes'], [120, '2h antes'], [180, '3h antes'],
    [360, '6h antes'], [720, '12h antes'], [1440, '1 dia antes']];
  const DEFAULT_RSVP_CLOSE = 120;

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj?.[k] ?? null]));

  // Texto sem acentos/maiúsculas, para comparar nomes
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  // Sugere o tipo pelo nome do evento (ex.: "Guerra das Sombras – final" → Guerra das Sombras; senão, Outros)
  function guessTypeId(title, types) {
    const t = norm(title);
    if (!t) return null;
    const other = types.find((x) => norm(x.name) === 'outros');
    const hit = types.find((x) => x !== other && t.includes(norm(x.name).split(' ')[0]));
    return (hit || other)?.id ?? null;
  }

  const state = { user: null, me: null, members: [], types: [] };

  // =====================================================================
  //  Acesso aos dados: Supabase (real) ou memória (demonstração)
  // =====================================================================

  // Nome parcial para a tela de login ("Sangrento" → "Sa******o"); igual à função login_lookup do banco
  const maskName = (s) => String(s || '').split(' ').filter(Boolean).map((w) => {
    const c = [...w];
    if (c.length <= 2) return c[0] + '*'.repeat(c.length - 1);
    if (c.length <= 4) return c[0] + '*'.repeat(c.length - 2) + c[c.length - 1];
    return c.slice(0, 2).join('') + '*'.repeat(c.length - 3) + c[c.length - 1];
  }).join(' ');

  // Datas "AAAA-MM-DD" no horário do aparelho (o clã joga no horário de Brasília)
  const localDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const fmtDay2 = (s) => (s ? s.split('-').reverse().slice(0, 2).join('/') : '');
  const fmtDay3 = (s) => (s ? s.split('-').reverse().join('/') : '');

  // O que o membro comum recebe do perfil dos outros (igual à visão "member_directory" do banco)
  // Resultado da guerra: só os campos esperados, já limpos
  function cleanResult(o) {
    const n = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.min(1e9, Math.trunc(Number(v)))));
    const t = (v, max) => { const x = String(v ?? '').trim().slice(0, max); return x || null; };
    return { outcome: o?.outcome === 'loss' ? 'loss' : 'win', opponent: t(o?.opponent, 60), score_us: n(o?.score_us), score_them: n(o?.score_them), notes: t(o?.notes, 1000) };
  }
  const scoreText = (r) => (r.score_us == null && r.score_them == null ? '' : `${r.score_us ?? '–'} × ${r.score_them ?? '–'}`);
  const directoryRow = (p) => ({
    id: p.id, discord_name: p.discord_name, game_name: p.game_name, role: p.role, managed: !!p.managed,
    char_class: p.char_class, armor: p.armor, armor_pen: p.armor_pen, potency: p.potency, resistance: p.resistance, resonance: p.resonance,
    avatar_url: p.avatar_hidden ? null : p.avatar_url, custom_avatar_url: p.avatar_hidden ? null : p.custom_avatar_url, avatar_hidden: !!p.avatar_hidden,
    pilot_only: !!p.pilot_only,
  });

  function supabaseApi() {
    const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
      auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true },
    });
    const ok = ({ data, error }) => { if (error) throw error; return data; };
    const full = '*, rsvps(*), team_slots(user_id, team), attendance(user_id, present)';
    // Tickets visíveis para mim, com links temporários para as imagens
    async function listTickets() {
      const rows = ok(await sb.rpc('list_tickets')) || [];
      const paths = [...new Set(rows.flatMap((t) => (t.messages || []).flatMap((m) => m.images || [])))];
      let urls = {};
      if (paths.length) {
        const { data, error } = await sb.storage.from('tickets').createSignedUrls(paths, 3600);
        if (!error) urls = Object.fromEntries((data || []).map((d) => [d.path, d.signedUrl]));
      }
      rows.forEach((t) => (t.messages || []).forEach((m) => { m.images = (m.images || []).map((p) => urls[p]).filter(Boolean); }));
      return rows;
    }
    return {
      async currentUser() { const { data } = await sb.auth.getSession(); return data.session?.user ?? null; },
      onAuthChange(cb) { sb.auth.onAuthStateChange((evt, s) => { if (evt === 'SIGNED_IN' || evt === 'SIGNED_OUT') cb(s?.user ?? null); }); },
      signIn() { return sb.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname } }); },
      // Segunda opção: código por e-mail (só para contas que já existem; o e-mail é o mesmo da conta do Discord)
      // Nome do perfil ligado a este e-mail (ou null se não existir conta)
      async lookupEmail(email) { return ok(await sb.rpc('login_lookup', { p_email: email })) || null; },
      // create = conta nova (fica aguardando aprovação); name vai para o perfil criado
      async sendEmailCode(email, create = false, name = null) {
        ok(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: !!create, ...(create && name ? { data: { name } } : {}) } }));
      },
      async verifyEmailCode(email, token) { ok(await sb.auth.verifyOtp({ email, token, type: 'email' })); },
      signOut() { return sb.auth.signOut(); },
      async myProfile() { return ok(await sb.from('profiles').select('*').eq('id', state.user.id).maybeSingle()); },
      // Oficiais e líder leem a tabela completa. O membro comum recebe completos só o próprio perfil e as
      // contas que pilota; dos outros, a visão limitada "member_directory" (só membros ativos, sem data de
      // cadastro e sem a foto que a pessoa removeu). Se o SQL novo ainda não rodou, a visão falha e fica o de antes.
      async members() {
        const rows = ok(await sb.from('profiles').select('*'));
        if (['officer', 'leader'].includes(state.me?.role)) return rows;
        const dir = await sb.from('member_directory').select('*');
        if (dir.error) return rows;
        const ids = new Set(rows.map((r) => r.id));
        return rows.concat((dir.data || []).filter((r) => !ids.has(r.id)));
      },
      // Pedido de piloto (membro comum): busca uma conta pelo nick
      async findAccounts(q) { return ok(await sb.rpc('find_accounts', { p_q: q })) || []; },
      async myPhone() { return ok(await sb.from('member_contacts').select('phone').eq('user_id', state.user.id).maybeSingle())?.phone ?? ''; },
      async contacts() { return ok(await sb.from('member_contacts').select('user_id, phone')); },
      async syncDiscord() { ok(await sb.rpc('sync_discord_profile')); },
      async eventTypes() { return ok(await sb.from('event_types').select('*').eq('active', true).order('sort_order').order('name')); },
      async profileHistory() { return ok(await sb.from('profile_history').select('*').order('changed_at', { ascending: false }).limit(5000)); },
      // Medalhas de todos os membros ativos (o banco calcula; a frequência detalhada continua privada)
      async badges() { return ok(await sb.rpc('member_badges')) || []; },
      // Ausências: a pessoa, quem pilota a conta e a liderança veem (com o motivo)
      async absences() { return ok(await sb.from('absences').select('*').order('starts_on', { ascending: false }).limit(500)); },
      // Configurações do membro (null = SQL ainda não rodado)
      async memberSettings(userId) {
        const r = await sb.from('member_settings').select('*').eq('user_id', userId).maybeSingle();
        return r.error ? null : r.data || { user_id: userId, auto_war: false, auto_war_discord: null, auto_vigil: false, auto_vigil_discord: null, auto_rite: false, auto_rite_discord: null };
      },
      async saveMemberSettings(userId, o) {
        return ok(await sb.rpc('save_member_settings', { p_user: userId, p_war: !!o.auto_war, p_war_discord: o.auto_war_discord ?? null,
          p_vigil: !!o.auto_vigil, p_vigil_discord: o.auto_vigil_discord ?? null, p_rite: !!o.auto_rite, p_rite_discord: o.auto_rite_discord ?? null }));
      },
      // Lembretes na agenda (null = SQL ainda não rodado)
      async memberCalendar(userId) {
        const r = await sb.from('member_calendar').select('*').eq('user_id', userId).maybeSingle();
        return r.error ? null : r.data || { user_id: userId, token: null, cal_war: false, war_alarm: 0, cal_vigil: false, vigil_alarm: 0, cal_rite: false, rite_alarm: 0,
          cal_vault: false, vault_slot: 'both', vault_alarm: 0, cal_assembly: false, assembly_slot: 'both', assembly_alarm: 0 };
      },
      async saveMemberCalendar(userId, o) {
        return ok(await sb.rpc('save_member_calendar', { p_user: userId, p: o }));
      },
      async saveAbsence(userId, start, end, reason) { return ok(await sb.rpc('save_absence', { p_user: userId, p_start: start, p_end: end, p_reason: reason })); },
      async deleteAbsence(id) { ok(await sb.rpc('delete_absence', { p_id: id })); },
      // Pedidos para sair do clã (a pessoa, quem pilota a conta e a liderança veem)
      async leaves() { return ok(await sb.from('leave_requests').select('*').order('requested_at', { ascending: false }).limit(300)); },
      async requestLeave(userId, reason) { return ok(await sb.rpc('request_leave', { p_user: userId, p_reason: reason })); },
      async cancelLeave(id) { ok(await sb.rpc('cancel_leave', { p_id: id })); },
      async decideLeave(id, approve, note) { ok(await sb.rpc('decide_leave', { p_id: id, p_approve: !!approve, p_note: note || null })); },
      // Resultado da guerra: todos os membros veem; as observações só a liderança
      async eventResult(id) {
        const r = await sb.from('event_results').select('*').eq('event_id', id).maybeSingle();
        if (r.error || !r.data) return null; // sem resultado (ou SQL novo ainda não rodado)
        if (isOfficer()) {
          const n = await sb.from('event_result_notes').select('notes').eq('event_id', id).maybeSingle();
          r.data.notes = n.data?.notes || '';
        }
        return r.data;
      },
      // Resultados de vários eventos de uma vez (lista de eventos)
      async eventResults(ids) {
        if (!ids.length) return [];
        const r = await sb.from('event_results').select('*').in('event_id', ids);
        if (r.error) return []; // SQL novo ainda não rodado
        if (isOfficer() && r.data.length) {
          const n = await sb.from('event_result_notes').select('event_id, notes').in('event_id', r.data.map((x) => x.event_id));
          const by = Object.fromEntries((n.data || []).map((x) => [x.event_id, x.notes]));
          r.data.forEach((x) => { x.notes = by[x.event_id] || ''; });
        }
        return r.data;
      },
      async opponents() {
        const r = await sb.from('event_results').select('opponent').not('opponent', 'is', null).order('updated_at', { ascending: false }).limit(300);
        return r.error ? [] : [...new Set(r.data.map((x) => x.opponent))];
      },
      async saveResult(eventId, o) {
        ok(await sb.rpc('save_event_result', { p_event: eventId, p_outcome: o.outcome, p_opponent: o.opponent || null, p_us: o.score_us ?? null, p_them: o.score_them ?? null, p_notes: o.notes || null }));
      },
      async deleteResult(eventId) { ok(await sb.rpc('delete_event_result', { p_event: eventId })); },
      // Ciclos do jogo (Sombras / Imortal), cadastrados pela liderança
      async cycles() {
        const r = await sb.from('clan_cycles').select('*').order('starts_on');
        return r.error ? [] : r.data; // SQL novo ainda não rodado
      },
      async saveCycle(o) { ok(await sb.rpc('save_cycle', { p_id: o.id ?? null, p_starts_on: o.starts_on, p_side: o.side })); },
      async deleteCycle(id) { ok(await sb.rpc('delete_cycle', { p_id: id })); },
      // Clãs rivais: leituras das planilhas de mapeamento (Scout) importadas pela liderança
      async rivals() {
        const s = await sb.from('rival_scans').select('*').order('scanned_on').order('id');
        if (s.error) return null; // SQL novo ainda não rodado
        const players = [];
        for (let from = 0; ; from += 1000) {
          const r = await sb.from('rival_players').select('*').order('id').range(from, from + 999);
          if (r.error) return null;
          players.push(...r.data);
          if (r.data.length < 1000) break;
        }
        const log = await sb.from('rival_scan_log').select('*').order('created_at', { ascending: false }).limit(300);
        return { scans: s.data, players, log: log.error ? [] : log.data };
      },
      // Atributos dos rivais (leitura mais recente de cada clã), sem nomes, para o perfil
      async serverPool() {
        const r = await sb.rpc('rival_server_pool');
        return r.error ? null : r.data; // null = SQL ainda não rodado
      },
      async importRivalScan(o) {
        const r = await sb.rpc('import_rival_scan', { p_clan_name: o.clan_name, p_clan_number: o.clan_number ?? null,
          p_scanned_on: o.scanned_on, p_source: o.source || null, p_players: o.players });
        ok(r);
        return r.data;
      },
      async deleteRivalScan(id) { ok(await sb.rpc('delete_rival_scan', { p_id: id })); },
      // Inteligência (staff): servidores, capturas dos dumps, codinomes e alianças
      async intel() {
        const [sv, sn, al, ac, ca] = await Promise.all([
          sb.from('intel_servers').select('*').order('name'),
          sb.from('intel_snapshots').select('*').order('captured_on').order('id'),
          sb.from('intel_alliances').select('*').order('name'),
          sb.from('intel_alliance_clans').select('*'),
          sb.from('intel_clan_aliases').select('*'),
        ]);
        // Tabela inexistente = SQL novo ainda não rodado (null). Outro erro (rede, sessão) sobe para a tela oferecer "Tentar de novo"
        if (sv.error) { if (sv.error.code === '42P01' || sv.error.code === 'PGRST205' || /does not exist|could not find the table/i.test(sv.error.message || '')) return null; throw sv.error; }
        const bad = [sn, al, ac, ca].find((r) => r.error);
        if (bad) throw bad.error;
        // Complementos das fichas (inteligencia_fichas.sql): sem a tabela, a Inteligência funciona e só a edição fica indisponível
        const ed = await sb.from('intel_char_edits').select('*');
        if (ed.error && !(ed.error.code === '42P01' || ed.error.code === 'PGRST205' || /does not exist|could not find the table/i.test(ed.error.message || ''))) throw ed.error;
        return { servers: sv.data, snapshots: sn.data || [], alliances: al.data || [], allianceClans: ac.data || [], aliases: ca.data || [], edits: ed.error ? [] : ed.data || [], editsOff: !!ed.error };
      },
      async intelSaveCharEdit(key, data) { ok(await sb.rpc('intel_save_char_edit', { p_char_key: key, p_data: data })); },
      async intelCharEdit(key) { const r = await sb.from('intel_char_edits').select('*').eq('char_key', key).maybeSingle(); ok(r); return r.data; },
      async intelCharLog(key) { return ok(await sb.from('intel_char_edit_log').select('*').eq('char_key', key).order('changed_at', { ascending: false }).limit(30)); },
      // Ligações dos personagens com membros e leituras de rivais (inteligencia_ligacoes.sql). Sem a tabela: null
      async intelLinks() {
        const r = await sb.from('intel_char_links').select('*');
        if (r.error) { if (r.error.code === '42P01' || r.error.code === 'PGRST205' || /does not exist|could not find the table/i.test(r.error.message || '')) return null; throw r.error; }
        return r.data || [];
      },
      async intelSetLink(key, o) {
        ok(await sb.rpc('intel_set_char_link', { p_char_key: key, p_source: o.source, p_member_id: o.member_id || null, p_rival_clan: o.rival_clan || null, p_rival_name: o.rival_name || null, p_status: o.status }));
      },
      async intelChars(snapshotId) {
        const out = [];
        for (let from = 0; ; from += 1000) {
          const r = ok(await sb.from('intel_chars').select('char_key,name,clan_id,clan_name,class,level,paragon,resonance,combat,last_seen,pvp_rank,pvp_rank_value,pvp_score,pvp_class,pvp_position,pvp_points,pvp_tier,pvp_matches_min,pvp_matches,pvp_winrate,pvp_updated')
            .eq('snapshot_id', snapshotId).order('id').range(from, from + 999));
          out.push(...r);
          if (r.length < 1000) break;
        }
        return out;
      },
      async intelAddServer(name) { const r = await sb.rpc('intel_add_server', { p_name: name }); ok(r); return r.data; },
      // Cria a captura, manda os personagens em partes de 1000 e só então marca como completa
      async intelImport(o, onProgress) {
        const c = await sb.rpc('intel_create_snapshot', { p_server_id: o.server_id, p_captured_on: o.captured_on, p_source: o.source || null });
        ok(c);
        const id = c.data;
        try {
          for (let i = 0; i < o.chars.length; i += 1000) {
            ok(await sb.rpc('intel_add_chars', { p_snapshot_id: id, p_chars: o.chars.slice(i, i + 1000) }));
            onProgress?.(Math.min(i + 1000, o.chars.length), o.chars.length);
          }
          ok(await sb.rpc('intel_finish_snapshot', { p_snapshot_id: id }));
        } catch (e) {
          await sb.rpc('intel_delete_snapshot', { p_snapshot_id: id }); // não deixa captura pela metade
          throw e;
        }
        return id;
      },
      async intelDeleteSnapshot(id) { ok(await sb.rpc('intel_delete_snapshot', { p_snapshot_id: id })); },
      async intelSetClanAlias(serverId, clanId, alias) { ok(await sb.rpc('intel_set_clan_alias', { p_server_id: serverId, p_clan_id: clanId, p_alias: alias || '' })); },
      async intelSaveAlliance(o) {
        const r = await sb.rpc('intel_save_alliance', { p_id: o.id ?? null, p_name: o.name, p_color: o.color, p_note: o.note || null });
        ok(r);
        return r.data;
      },
      async intelDeleteAlliance(id) { ok(await sb.rpc('intel_delete_alliance', { p_id: id })); },
      async intelSetClanAlliance(serverId, clanId, clanName, allianceId) {
        ok(await sb.rpc('intel_set_clan_alliance', { p_server_id: serverId, p_clan_id: clanId, p_clan_name: clanName || null, p_alliance_id: allianceId ?? null }));
      },
      async saveProfile(fields, phone) {
        ok(await sb.from('profiles').update(fields).eq('id', state.user.id));
        if (phone !== undefined) ok(await sb.from('member_contacts').upsert({ user_id: state.user.id, phone: phone || null }));
      },
      // Passados vêm em páginas de PAST_PAGE; "before" pede os anteriores ao último carregado
      async events(past, before) {
        const cut = new Date(Date.now() - STILL_UPCOMING_MS).toISOString();
        const q = sb.from('events').select(full);
        return ok(await (past
          ? q.lt('starts_at', before || cut).order('starts_at', { ascending: false }).limit(PAST_PAGE)
          : q.gte('starts_at', cut).order('starts_at')));
      },
      // Sininho: eventos recentes que já saíram da lista de próximos, só com o necessário para saber se falta registrar presença
      async pendingAttendance(sinceIso) {
        const cut = new Date(Date.now() - STILL_UPCOMING_MS).toISOString();
        return ok(await sb.from('events').select('id,title,starts_at,attendance(user_id)').gte('starts_at', sinceIso).lt('starts_at', cut)
          .order('starts_at', { ascending: false }).limit(1, { referencedTable: 'attendance' }));
      },
      async event(id) { return ok(await sb.from('events').select(full).eq('id', id).maybeSingle()); },
      // Eventos que já começaram, para o painel de frequência
      async history(sinceIso) {
        let q = sb.from('events').select('id, title, type_id, starts_at, rsvps(user_id, going), attendance(user_id, present), team_slots(user_id, team)')
          .lte('starts_at', new Date().toISOString()).order('starts_at', { ascending: false }).limit(500);
        if (sinceIso) q = q.gte('starts_at', sinceIso);
        return ok(await q);
      },
      async createEvents(rows) { return ok(await sb.from('events').insert(rows).select('id')); },
      async notes() { return ok(await sb.from('member_notes').select('*').order('created_at', { ascending: false })); },
      async addNote(memberId, body) { ok(await sb.from('member_notes').insert({ member_id: memberId, body })); },
      async deleteNote(id) { ok(await sb.from('member_notes').delete().eq('id', id)); },
      // Restrições de escalação na Guerra (só oficiais e líder)
      async warRestrictions() { return ok(await sb.from('war_restrictions').select('*')); },
      async saveWarRestrictions(memberId, rows) {
        ok(await sb.from('war_restrictions').delete().eq('member_id', memberId));
        if (rows.length) ok(await sb.from('war_restrictions').insert(rows.map((r) => ({ member_id: memberId, war_group: r.war_group, reason: r.reason || null, until: r.until || null }))));
      },
      // Pedidos de saída (depois do prazo ou com os times travados)
      async requestWithdrawal(eventId, reason, accountId) { ok(await sb.rpc('request_withdrawal', { p_event: eventId, p_reason: reason, p_user: accountId || state.user.id })); },
      async cancelWithdrawal(eventId, accountId) { ok(await sb.rpc('cancel_withdrawal', { p_event: eventId, p_user: accountId || state.user.id })); },
      async resolveWithdrawal(eventId, userId, accept) { ok(await sb.rpc('resolve_withdrawal', { p_event: eventId, p_user: userId, p_accept: accept })); },
      async staffSetRsvp(eventId, userId, status) { ok(await sb.rpc('staff_set_rsvp', { p_event: eventId, p_user: userId, p_status: status })); },
      async updateEvent(id, row) { ok(await sb.from('events').update(row).eq('id', id)); },
      async deleteEvent(id) { ok(await sb.from('events').delete().eq('id', id)); },
      // accountId = conta do jogo que está respondendo (a própria ou uma conta pilotada)
      async setRsvp(eventId, going, build, accountId) {
        ok(await sb.from('rsvps').upsert({ event_id: eventId, user_id: accountId || state.user.id, going, updated_at: new Date().toISOString(), ...(build || {}) }));
      },
      async clearRsvp(eventId, accountId) { ok(await sb.from('rsvps').delete().eq('event_id', eventId).eq('user_id', accountId || state.user.id)); },
      async saveBuild(accountId, build) { ok(await sb.from('profiles').update(build).eq('id', accountId)); },
      // ----- Contas pilotadas -----
      async pilots() { return ok(await sb.from('account_pilots').select('*')); },
      async createPilotedAccount(gameName, b) {
        return ok(await sb.rpc('create_piloted_account', {
          p_game_name: gameName, p_char_class: b.char_class, p_armor: b.armor, p_armor_pen: b.armor_pen,
          p_potency: b.potency, p_resistance: b.resistance, p_resonance: b.resonance,
        }));
      },
      async requestPilotAccess(accountId, reason) { ok(await sb.rpc('request_pilot_access', { p_account: accountId, p_reason: reason || '' })); },
      async decidePilotAccess(accountId, pilotId, approve) { ok(await sb.rpc('decide_pilot_access', { p_account: accountId, p_pilot: pilotId, p_approve: approve })); },
      async removePilot(accountId, pilotId) { ok(await sb.rpc('remove_pilot', { p_account: accountId, p_pilot: pilotId })); },
      async addPilot(accountId, pilotId) { ok(await sb.rpc('add_pilot', { p_account: accountId, p_pilot: pilotId })); },
      async setRole(userId, role) { ok(await sb.rpc('set_member_role', { target: userId, new_role: role })); },
      async removeMember(userId, reason, withManaged) { ok(await sb.rpc('remove_member', { target: userId, reason: reason || '', with_managed: !!withManaged })); },
      async renameMember(userId, name) { ok(await sb.rpc('set_member_name', { p_user: userId, p_name: name })); },
      async setAlias(userId, alias) { ok(await sb.rpc('set_member_alias', { p_user: userId, p_alias: alias })); },
      async setPilotOnly(userId, value) { ok(await sb.rpc('set_pilot_only', { p_user: userId, p_value: !!value })); },
      // Só o líder: altera classe e atributos de outra conta (o dono recebe um aviso)
      async leaderSetBuild(userId, b) {
        ok(await sb.rpc('leader_set_build', { p_user: userId, p_char_class: b.char_class, p_armor: b.armor, p_armor_pen: b.armor_pen,
          p_potency: b.potency, p_resistance: b.resistance, p_resonance: b.resonance }));
      },
      async myNotices(ids) {
        if (!ids.length) return [];
        return ok(await sb.from('member_notices').select('*').is('seen_at', null).in('user_id', ids).order('created_at', { ascending: false }));
      },
      async ackNotices(ids) { ok(await sb.rpc('ack_member_notices', { p_ids: ids })); },
      async requestRejoin() { ok(await sb.rpc('request_rejoin')); },
      // ----- Malah News (imagens no bucket privado "news") -----
      async news() {
        const rows = ok(await sb.from('news_posts').select('*').order('published_at', { ascending: false }).limit(60));
        if (!rows.length) return rows;
        const { data, error } = await sb.storage.from('news').createSignedUrls(rows.map((r) => r.image_path), 3600);
        if (error) throw error;
        const urls = Object.fromEntries((data || []).map((d) => [d.path, d.signedUrl]));
        rows.forEach((r) => { r.image_url = urls[r.image_path] || null; });
        return rows;
      },
      async latestNewsAt() {
        const rows = ok(await sb.from('news_posts').select('published_at').order('published_at', { ascending: false }).limit(1));
        return rows[0]?.published_at || null;
      },
      async uploadNewsImage(file) {
        const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/gif': 'gif' }[file.type] || 'jpg';
        const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from('news').upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        return path;
      },
      async createNewsFromPath({ image_path, title, caption }) {
        const { error } = await sb.from('news_posts').insert({ title, caption: caption || null, image_path });
        if (error) throw error;
      },
      async removeNewsImage(path) { if (path) await sb.storage.from('news').remove([path]); },
      async createNews({ file, title, caption }) {
        const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/gif': 'gif' }[file.type] || 'jpg';
        const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from('news').upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        const { error } = await sb.from('news_posts').insert({ title, caption: caption || null, image_path: path });
        if (error) { await sb.storage.from('news').remove([path]); throw error; }
      },
      // ----- Recrutamentos (regras garantidas pelas funções do banco) -----
      async recruitments() { return ok(await sb.from('recruitments').select('*, applications:recruit_applications(*)').order('created_at', { ascending: false }).limit(300)); },
      async recruitment(id) { return ok(await sb.from('recruitments').select('*, applications:recruit_applications(*)').eq('id', id).maybeSingle()); },
      async createRecruit(row) { return ok(await sb.rpc('create_recruit', { p: row })); },
      async updateRecruit(id, row) { ok(await sb.rpc('update_recruit', { p_id: id, p: row })); },
      async deleteRecruit(id) { ok(await sb.rpc('delete_recruit', { p_id: id })); },
      async decideRecruit(id, approve, note) { ok(await sb.rpc('decide_recruit', { p_id: id, p_approve: !!approve, p_note: note || null })); },
      async closeRecruit(id, reopen = false) { ok(await sb.rpc('close_recruit', { p_id: id, p_reopen: !!reopen })); },
      async applyRecruit(id) { ok(await sb.rpc('apply_recruit', { p_id: id })); },
      async withdrawRecruit(id) { ok(await sb.rpc('withdraw_recruit', { p_id: id })); },
      async decideApplication(id, userId, status) { ok(await sb.rpc('decide_application', { p_id: id, p_user: userId, p_status: status })); },
      // ----- Tickets (o banco esconde o autor dos anônimos; imagens no bucket privado "tickets") -----
      async tickets() { return listTickets(); },
      async ticket(id) { return (await listTickets()).find((t) => t.id === id) || null; },
      async uploadTicketImage(file) {
        const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/gif': 'gif' }[file.type] || 'jpg';
        // o caminho não leva o id de quem enviou (para não revelar autores anônimos)
        const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from('tickets').upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        return path;
      },
      async createTicket({ title, category, anonymous, body, images }) {
        return ok(await sb.rpc('create_ticket', { p_title: title, p_category: category, p_anonymous: !!anonymous, p_body: body, p_images: images || [] }));
      },
      async postTicketMessage(id, { body, internal, images }) {
        ok(await sb.rpc('post_ticket_message', { p_ticket: id, p_body: body || '', p_internal: !!internal, p_images: images || [] }));
      },
      async setTicketStatus(id, status) { ok(await sb.rpc('set_ticket_status', { p_ticket: id, p_status: status })); },
      async assignTicket(id, userId) { ok(await sb.rpc('assign_ticket', { p_ticket: id, p_user: userId || null })); },
      async revealTicketAuthor(id) { return ok(await sb.rpc('reveal_ticket_author', { p_ticket: id })); },
      // ----- Configurações do líder -----
      async perms() { return ok(await sb.from('officer_permissions').select('perm_key, mode')); },
      async setPerm(key, mode) { ok(await sb.from('officer_permissions').upsert({ perm_key: key, mode, updated_by: state.user.id, updated_at: new Date().toISOString() })); },
      async resetPerms() { ok(await sb.from('officer_permissions').delete().neq('perm_key', '')); },
      async requests() { return ok(await sb.from('officer_requests').select('*').order('requested_at', { ascending: false }).limit(100)); },
      async createRequest(r) { ok(await sb.from('officer_requests').insert(r)); },
      async decideRequest(id, status, note, summary) {
        ok(await sb.from('officer_requests').update({ status, note: note ? String(note).slice(0, 300) : null, decided_by: state.user.id, decided_at: new Date().toISOString(), ...(summary ? { summary: summary.slice(0, 500) } : {}) })
          .eq('id', id).eq('status', 'pending'));
      },
      async updateNews(id, fields) { ok(await sb.from('news_posts').update({ ...fields, edited_at: new Date().toISOString() }).eq('id', id)); },
      async deleteNews(post) {
        ok(await sb.from('news_posts').delete().eq('id', post.id));
        await sb.storage.from('news').remove([post.image_path]);
      },
      async membershipLog(userId) {
        let q = sb.from('membership_log').select('*').order('changed_at', { ascending: false });
        if (userId) q = q.eq('user_id', userId);
        return ok(await q);
      },
      async assign(eventId, userId, team) { ok(await sb.from('team_slots').upsert({ event_id: eventId, user_id: userId, team })); },
      async unassign(eventId, userId) { ok(await sb.from('team_slots').delete().eq('event_id', eventId).eq('user_id', userId)); },
      async removeTeams(eventId, teams) {
        let q = sb.from('team_slots').delete().eq('event_id', eventId);
        if (teams) q = q.in('team', teams);
        ok(await q);
      },
      async saveTeams(eventId, slots) { ok(await sb.rpc('save_teams', { p_event: eventId, p_slots: slots })); },
      // Histórico de alterações do evento e das salas (só líder e oficiais)
      async eventLog(eventId) {
        return ok(await sb.from('event_log').select('*').eq('event_id', eventId)
          .order('at', { ascending: false }).order('id', { ascending: false }).limit(300));
      },
      async renameTeam(eventId, index, name) { ok(await sb.rpc('rename_team', { p_event: eventId, p_index: index + 1, p_name: name })); },
      // Foto de perfil: blob = nova foto; null + hidden = sem foto; null sem hidden = volta a do Discord
      async setAvatar(blob, hidden = false) {
        const uid = state.user.id;
        const old = state.me?.custom_avatar_url;
        let url = null;
        if (blob) {
          const path = `${uid}/${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
          const up = await sb.storage.from('avatars').upload(path, blob, { contentType: blob.type, upsert: false });
          if (up.error) throw up.error;
          url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
        }
        const { error } = await sb.from('profiles').update({ custom_avatar_url: url, avatar_hidden: !blob && hidden }).eq('id', uid);
        if (error) { if (url) await sb.storage.from('avatars').remove([url.split('/avatars/').pop()]); throw error; }
        const oldPath = old?.includes('/avatars/') ? old.split('/avatars/').pop() : null;
        if (oldPath) await sb.storage.from('avatars').remove([oldPath]);
        return url;
      },
      async saveAttendance(eventId, rows) {
        ok(await sb.from('attendance').upsert(rows.map((r) => ({ event_id: eventId, user_id: r.user_id, present: r.present }))));
      },
    };
  }

  function demoApi() {
    // Gerador pseudoaleatório fixo, para os dados de demonstração serem sempre os mesmos
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const between = (a, b) => Math.round(a + rnd() * (b - a));
    const randomBuild = () => ({
      char_class: CLASSES[Math.floor(rnd() * CLASSES.length)].key,
      armor: between(1500, 4500), armor_pen: between(1500, 4500), potency: between(2500, 6500),
      resistance: between(1500, 4000), resonance: between(1000, 5500),
    });
    const day = (d, h, m = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.toISOString(); };
    const NICKS = ['Corvo', 'Lâmina', 'Sombra', 'Fênix', 'Trovão', 'Lobo', 'Cinza', 'Ferro', 'Rúnico', 'Vento', 'Brasa', 'Gelo',
      'Espectro', 'Falcão', 'Titã', 'Raio', 'Névoa', 'Aço', 'Víbora', 'Eco', 'Abismo', 'Órion', 'Kraken', 'Zênite', 'Ônix',
      'Rubi', 'Jade', 'Ártico', 'Magma', 'Cobalto', 'Pantera', 'Granito', 'Furacão', 'Lótus', 'Escorpião', 'Basalto'];
    const longAgo = '2025-01-01T00:00:00Z';

    const db = {
      profiles: [
        { id: 'u0', discord_name: 'Você (demo)', game_name: 'Sangrento', role: 'leader', created_at: longAgo, ...randomBuild() },
        ...NICKS.map((n, i) => ({
          id: `u${i + 1}`, discord_name: `${n.toLowerCase()}_br`, game_name: n, role: i === 0 ? 'officer' : 'member',
          created_at: i === NICKS.length - 1 ? day(-4, 12) : ({ 30: day(-118, 20), 31: day(-74, 20), 32: day(-41, 20), 33: day(-14, 20) })[i] || longAgo, ...randomBuild(),
        })),
        { id: 'p1', discord_name: 'novato123', game_name: null, role: 'pending', created_at: day(-1, 12) },
        // Nick difícil de digitar, com codinome dado pela liderança (só para as buscas)
        { id: 'c1', discord_name: 'xx77', game_name: '藍月ღ✧', alias: 'Lua Azul', role: 'member', created_at: longAgo, ...randomBuild() },
        { id: 'f1', discord_name: 'desertor_br', game_name: 'Desertor', role: 'former', created_at: longAgo, ...randomBuild() },
        { id: 'f2', discord_name: 'errante_br', game_name: 'Errante', role: 'former', created_at: day(-125, 20), ...randomBuild() },
        { id: 'f3', discord_name: 'sussurro_br', game_name: 'Sussurro', role: 'former', created_at: longAgo, ...randomBuild() },
        // Conta sem login, pilotada pelo usuário da demonstração
        { id: 'm1', discord_name: '', game_name: 'Ceifador', role: 'member', managed: true, created_at: day(-30, 20), ...randomBuild() },
        // Cadastro só piloto: existe apenas para responder pela conta do Brasa
        { id: 'pl1', discord_name: 'navegante_br', game_name: 'Navegante', role: 'member', pilot_only: true, created_at: day(-12, 20) },
      ],
      contacts: [{ user_id: 'u1', phone: '(11) 98765-4321' }, { user_id: 'u3', phone: '(21) 99876-5432' }],
      events: [
        { id: 1, title: 'Guerra das Sombras', description: 'Todos online 15 min antes. Tragam poções!', starts_at: day(1, 20, 30), team_format: 'guerra', team_count: 10, rsvp_close_minutes: 120, teams_locked: true },
        { id: 2, title: 'Portões Demoníacos', description: '', starts_at: day(2, 21), team_format: null, team_count: 10 },
        { id: 3, title: 'Rito do Exílio', description: 'Defesa do trono.', starts_at: day(4, 20), team_format: 'rito', team_count: 4, rsvp_close_minutes: 8640 },
      ],
      rsvps: [],
      slots: [],
      attendance: [],
      history: [],
      absences: [],
      results: [],
      resultNotes: [],
      nextId: 100,
    };
    const profile = (id) => db.profiles.find((p) => p.id === id);
    const answer = (eventId, userId, going) => db.rsvps.push({
      event_id: eventId, user_id: userId, going, discord: going ? rnd() < 0.7 : null, ...(going ? pick(profile(userId), BUILD_KEYS) : {}),
    });
    // Alguns exemplos de histórico de alterações
    const u2 = profile('u2'); const u5 = profile('u5');
    db.history.push(
      { id: 1, user_id: 'u2', changed_at: day(-40, 18), changes: { game_name: ['Navalha', 'Lâmina'] } },
      { id: 2, user_id: 'u2', changed_at: day(-6, 19), changes: { potency: [u2.potency - 640, u2.potency], resonance: [u2.resonance - 210, u2.resonance] } },
      { id: 3, user_id: 'u5', changed_at: day(-12, 21), changes: { char_class: [u5.char_class === 'dh' ? 'mago' : 'dh', u5.char_class], discord_name: ['trovao_antigo', u5.discord_name] } },
    );
    // Evolução de Ressonância nos últimos meses (alimenta os gráficos de Estatísticas)
    // Sua conta na demonstração: evolução mais completa (alimenta o gráfico "Evolução do personagem")
    {
      const me0 = profile('u0');
      const chain = (key, steps) => {
        let v = me0[key];
        steps.forEach(([d, gain]) => { db.history.push({ id: db.history.length + 1, user_id: 'u0', changed_at: day(d, 21), changes: { [key]: [v - gain, v] } }); v -= gain; });
      };
      chain('resonance', [[-3, 120], [-14, 210], [-33, 90], [-51, 260], [-78, 180], [-110, 150]]);
      chain('armor', [[-14, 180], [-51, 320], [-95, 240]]);
      chain('potency', [[-33, 150]]);
    }
    db.profiles.filter((p) => p.resonance && p.role !== 'pending' && p.id !== 'u2' && p.id !== 'u0').forEach((p) => {
      let v = p.resonance;
      for (let k = 1; k <= 3; k++) {
        if (rnd() < 0.3) continue;
        const gain = 40 + Math.floor(rnd() * 260);
        db.history.push({ id: db.history.length + 1, user_id: p.id, changed_at: day(-(k - 1) * 28 - 1 - Math.floor(rnd() * 25), 20), changes: { resonance: [v - gain, v] } });
        v -= gain;
      }
    });
    // Exemplos de anotações internas
    db.notes = [
      { id: 900, member_id: 'u5', author_id: 'u1', body: 'Avisou que troca de turno no trabalho às quintas; pode chegar atrasado na Guerra.', created_at: day(-3, 22) },
      { id: 901, member_id: 'u2', author_id: 'u0', body: 'Ótimo shotcaller. Considerar para liderar uma sala de Exaltação.', created_at: day(-10, 21) },
    ];
    // Exemplo de restrição na Guerra
    db.warRestrictions = [
      { member_id: db.profiles[14].id, war_group: 'Exaltação', reason: 'Ainda sem força para Exaltação', until: null, created_by: 'u0', created_at: day(-2, 21) },
    ];
    // Malah News: uma edição de exemplo (imagem desenhada aqui mesmo, sem arquivos externos)
    const demoNewsSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1100" viewBox="0 0 800 1100">
      <rect width="800" height="1100" fill="#efe1c2"/><rect x="20" y="20" width="760" height="1060" fill="none" stroke="#5a2a12" stroke-width="6"/>
      <text x="400" y="120" font-family="Georgia,serif" font-size="84" font-weight="700" text-anchor="middle" fill="#2a0d07">MALAH NEWS</text>
      <text x="400" y="170" font-family="Georgia,serif" font-size="22" text-anchor="middle" fill="#6b3b1a">EDIÇÃO DE DEMONSTRAÇÃO</text>
      <line x1="60" y1="200" x2="740" y2="200" stroke="#5a2a12" stroke-width="3"/>
      <text x="400" y="320" font-family="Georgia,serif" font-size="96" font-weight="700" text-anchor="middle" fill="#9b1b10">INFERNUM</text>
      <text x="400" y="390" font-family="Georgia,serif" font-size="36" text-anchor="middle" fill="#2a0d07">VENCE MAIS UMA GUERRA!</text>
      <rect x="80" y="440" width="640" height="420" fill="#d9c49a" stroke="#5a2a12" stroke-width="3"/>
      <text x="400" y="670" font-family="Georgia,serif" font-size="30" text-anchor="middle" fill="#5a2a12">(aqui vai a sua arte)</text>
      <text x="400" y="960" font-family="Georgia,serif" font-size="30" font-weight="700" text-anchor="middle" fill="#2a0d07">LEIA HOJE. RIA AMANHÃ. CHORE NA GUERRA.</text>
    </svg>`;
    db.news = [{ id: 950, title: 'Malah News — edição de exemplo', caption: 'Assim aparecem as edições: clique na imagem para abrir no tamanho original.', image_path: 'demo',
      image_url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(demoNewsSvg)}`, author_id: 'u1', published_at: day(-1, 19), edited_at: null }];

    // Histórico no clã (entradas, aprovações, promoções e saídas)
    db.mlog = [];
    const addLog = (user_id, from_role, to_role, at, changed_by = null, reason = null) =>
      db.mlog.push({ id: db.mlog.length + 1, user_id, from_role, to_role, changed_by, reason, changed_at: at });
    db.profiles.forEach((p, i) => {
      const t0 = Date.parse(p.created_at);
      addLog(p.id, null, 'pending', new Date(t0).toISOString(), null, 'Primeiro acesso ao site');
      if (p.role !== 'pending') addLog(p.id, 'pending', 'member', new Date(t0 + 3600e3).toISOString(), p.id === 'u0' ? null : p.id === 'u1' ? 'u0' : ['u0', 'u1'][i % 2]);
    });
    addLog('u0', 'member', 'leader', new Date(Date.parse(longAgo) + 7200e3).toISOString(), null, null);
    addLog('u1', 'member', 'officer', day(-90, 20), 'u0');
    addLog('f1', 'member', 'former', day(-20, 21), 'u0', 'Inativo há 2 meses');
    addLog('f2', 'member', 'former', day(-48, 21), 'u1', 'Mudou de clã');
    addLog('f3', 'member', 'former', day(-9, 21), 'u0', 'Pediu para sair do clã: vai parar de jogar');
    // Pilotos: você pilota o "Ceifador" (sem login) e a conta do Rúnico; o Brasa pediu para pilotar a sua
    db.perms = {};
    db.requests = [];
    // Pedido para sair do clã esperando a liderança
    db.leaves = [{ id: 700, user_id: 'u9', reason: 'Vou dar um tempo do jogo por causa dos estudos.', requested_by: 'u9', requested_at: day(-1, 22), status: 'pending', decided_by: null, decided_at: null, note: null }];
    db.pilots = [
      { account_id: 'm1', pilot_id: 'u0', status: 'approved', reason: null, requested_at: day(-30, 20), decided_at: day(-30, 20), decided_by: 'u0' },
      { account_id: 'u12', pilot_id: 'u0', status: 'approved', reason: 'Jogo na conta dele nas Guerras', requested_at: day(-15, 20), decided_at: day(-15, 21), decided_by: 'u12' },
      { account_id: 'u0', pilot_id: 'u8', status: 'pending', reason: 'Posso jogar na sua conta quando você viajar', requested_at: day(-1, 18), decided_at: null, decided_by: null },
      { account_id: 'u11', pilot_id: 'pl1', status: 'approved', reason: null, requested_at: day(-12, 20), decided_at: day(-12, 21), decided_by: 'u11' },
    ];
    answer(1, 'm1', true);
    db.profiles.slice(1, 31).forEach((p, i) => answer(1, p.id, i % 7 !== 3));
    db.profiles.slice(5, 26).forEach((p, i) => answer(3, p.id, i % 5 !== 0));
    db.profiles.slice(2, 6).forEach((p, i) => answer(2, p.id, i !== 1));
    // Alguns já distribuídos na Guerra
    db.rsvps.filter((r) => r.event_id === 1 && r.going).slice(0, 11)
      .forEach((r, i) => db.slots.push({ event_id: 1, user_id: r.user_id, team: i < 8 ? 'Exaltação 1' : 'Exaltação 2' }));
    // Exemplo: na Guerra (times travados) um membro escalado pediu para sair
    Object.assign(db.rsvps.find((r) => r.event_id === 1 && r.user_id === db.slots[2].user_id),
      { withdraw_reason: 'Viagem de trabalho de última hora', withdraw_requested_at: new Date(Date.now() - 2 * 3600e3).toISOString() });

    // Histórico: 10 eventos passados, com presença registrada (exceto o mais recente)
    const pastTitles = ['Guerra das Sombras', 'Rito do Exílio', 'Vigília', 'Portões Demoníacos'];
    const reliability = Object.fromEntries(db.profiles.map((p) => [p.id, 0.35 + rnd() * 0.65]));
    for (let w = 1; w <= 10; w++) {
      const id = 10 + w;
      const starts = day(-3 * w + 1, 21);
      db.events.push({ id, title: pastTitles[w % 4], description: '', starts_at: starts, team_format: null, team_count: 10 });
      db.profiles.filter((p) => p.role !== 'pending' && Date.parse(p.created_at) < Date.parse(starts)).forEach((p) => {
        const rel = reliability[p.id];
        const x = rnd();
        const going = x < rel ? true : x < rel + 0.15 ? false : null;
        if (going !== null) answer(id, p.id, going);
        if (w === 1) return; // presença ainda não registrada
        const present = going === true ? rnd() < 0.5 + rel / 2 : going === false ? rnd() < 0.05 : rnd() < rel / 3;
        db.attendance.push({ event_id: id, user_id: p.id, present });
      });
    }

    // Guerras semanais dos últimos ciclos (painel da liderança), com presença e resultado
    const RIVALS = ['Legião Sombria', 'Os Imortais', 'Filhos de Lilith', 'Horda Rubra', 'Clã do Dragão'];
    for (let w = 0; w < 19; w++) {
      const id = 40 + w;
      const starts = day(-7 * w - 5, 20, 30);
      db.events.push({ id, title: 'Guerra de Clãs', description: '', starts_at: starts, team_format: null, team_count: 10 });
      let present = 0, total = 0;
      db.profiles.filter((p) => p.role !== 'pending' && Date.parse(p.created_at) < Date.parse(starts)).forEach((p) => {
        const rel = reliability[p.id];
        const x = rnd();
        const going = x < rel ? true : x < rel + 0.15 ? false : null;
        if (going !== null) answer(id, p.id, going);
        const was = going === true ? rnd() < 0.5 + rel / 2 : going === false ? rnd() < 0.05 : rnd() < rel / 3;
        db.attendance.push({ event_id: id, user_id: p.id, present: was });
        total++; if (was) present++;
      });
      const win = rnd() < 0.15 + present / Math.max(1, total);
      const us = win ? 4 + Math.floor(rnd() * 4) : Math.floor(rnd() * 4);
      const them = win ? Math.floor(rnd() * us) : us + 1 + Math.floor(rnd() * 4);
      db.results.push({ event_id: id, outcome: win ? 'win' : 'loss', opponent: RIVALS[Math.floor(rnd() * RIVALS.length)], score_us: us, score_them: them, updated_by: 'u0', updated_at: starts });
    }
    // Inteligência: dois servidores, duas capturas cada; entre elas alguns personagens trocam de clã
    {
      const I = db.intel = { servers: [{ id: 1, name: 'Malah' }, { id: 2, name: 'Mega' }], snapshots: [], chars: {}, aliases: [], alliances: [], allianceClans: [] };
      const pickCh = (s, n) => Array.from({ length: n }, () => s[Math.floor(rnd() * s.length)]).join('');
      const SY = ['ka', 'zor', 'mi', 'rax', 'el', 'dun', 'vy', 'tho', 'ga', 'lis', 'mor', 'qu', 'ne', 'ash', 'ty', 'bri', 'on', 'ul'];
      const nm = () => { let n = ''; const k = 2 + Math.floor(rnd() * 2); for (let i = 0; i < k; i++) n += SY[Math.floor(rnd() * SY.length)]; return n[0].toUpperCase() + n.slice(1) + (rnd() < 0.2 ? Math.floor(rnd() * 99) : ''); };
      const LIST = {
        1: [['INFERNUM', 1, 96], ['꧁Ⓡ𝔢𝔦𝔫𝔬꧂', 1.15, 100], ['么LOBOS么', 0.9, 88], ['† ΛЯCΛ †', 1.05, 97], ['ŦØŘŦ€', 0.8, 74], ['Aurora', 0.7, 61], ['Vanguarda', 0.95, 92], ['✦Eclipse✦', 1.1, 99], ['ᗪᗩᖇK', 0.6, 45], ['Corvos', 0.85, 80]],
        2: [['༺ŞØĿ༻', 1.2, 100], ['Ragnarök', 1, 95], ['么KAOS么', 0.9, 90], ['Lótus', 0.75, 70], ['ΣPICOS', 1.05, 98], ['Sentinelas', 0.65, 58], ['Valhalla', 0.95, 93]],
      };
      const capDay = (d) => localDay(new Date(Date.now() + d * 86400000));
      const seen = (d) => { const r = rnd(); const ago = r < 0.7 ? rnd() * 3 : r < 0.9 ? 3 + rnd() * 27 : 30 + rnd() * 200; return new Date(Date.now() + (d - ago) * 86400000).toISOString(); };
      const clanIds = {};
      Object.entries(LIST).forEach(([sidS, list]) => {
        const sid = Number(sidS);
        const clans = list.map(([name, f, n]) => ({ id: pickCh('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', 16), name, f, n }));
        clans.forEach((c) => { clanIds[`${sid}:${c.name}`] = c.id; });
        const mk = (c) => {
          const f = c ? c.f : 0.55; const b = 0.45 + rnd() * 1.1;
          const res = Math.round(Math.max(150, 2700 * f * b));
          return { char_key: pickCh('0123456789abcdef', 32), name: nm(), clan_id: c?.id || null, clan_name: c?.name || null, class: 1 + Math.floor(rnd() * 10),
            level: 60, paragon: Math.round(1100 + 1700 * f * b), resonance: res, combat: rnd() < 0.3 ? null : Math.round(res * 7 + 21000 * f) };
        };
        const roster = [];
        clans.forEach((c) => { for (let i = 0; i < c.n; i++) roster.push(mk(c)); });
        for (let i = 0; i < 70; i++) roster.push(mk(null));
        const s1 = db.nextId++; const s2 = db.nextId++;
        I.chars[s1] = roster.map((c) => ({ ...c, last_seen: seen(-19) }));
        const next = [];
        roster.forEach((c) => {
          const r = rnd();
          if (r < 0.03) return; // não apareceu na captura nova
          const x = { ...c, resonance: Math.round(c.resonance * (1 + rnd() * 0.05)), last_seen: seen(-4) };
          if (r < 0.10 && c.clan_id) { const to = clans[Math.floor(rnd() * clans.length)]; if (to.id !== c.clan_id) Object.assign(x, { clan_id: to.id, clan_name: to.name }); }
          else if (r < 0.13 && c.clan_id) Object.assign(x, { clan_id: null, clan_name: null });
          else if (r < 0.16 && !c.clan_id) { const to = clans[Math.floor(rnd() * clans.length)]; Object.assign(x, { clan_id: to.id, clan_name: to.name }); }
          if (rnd() < 0.015) x.name = nm();
          next.push(x);
        });
        for (let i = 0; i < 25; i++) next.push({ ...mk(clans[Math.floor(rnd() * clans.length)]), last_seen: seen(-4) });
        if (sid === 1) next.splice(0, next.length, ...next.filter((c) => c.clan_name !== 'Aurora')); // clã que não veio no dump novo
        I.chars[s2] = next;
        I.snapshots.push({ id: s1, server_id: sid, captured_on: capDay(-19), source: 'personagens-unificada.csv', chars: I.chars[s1].length, complete: true, created_by: 'u0', created_at: new Date(Date.now() - 18 * 86400000).toISOString() });
        I.snapshots.push({ id: s2, server_id: sid, captured_on: capDay(-4), source: 'personagens-unificada.csv', chars: next.length, complete: true, created_by: 'u2', created_at: new Date(Date.now() - 3 * 86400000).toISOString() });
      });
      // Quatro personagens do Mega migraram para o Malah (o jogo mantém o ID); um deles trocou de nome
      {
        const [, m2, g1, g2] = I.snapshots.map((x) => x.id);
        const goes = ['INFERNUM', '✦Eclipse✦', 'INFERNUM', null];
        I.chars[g1].filter((c) => c.clan_id).filter((c, i) => i % 97 === 5).slice(0, 4).forEach((c, i) => {
          I.chars[g2] = I.chars[g2].filter((x) => x.char_key !== c.char_key);
          I.chars[m2].push({ ...c, clan_id: goes[i] ? clanIds[`1:${goes[i]}`] : null, clan_name: goes[i], name: i === 1 ? `${c.name}X` : c.name, last_seen: new Date(Date.now() - 4.5 * 86400000).toISOString() });
        });
        I.snapshots.forEach((x) => { x.chars = I.chars[x.id].length; });
      }
      // Ranking PvP do dump mais recente: até 100 por classe em cada servidor, puxado pela Ressonância com um tanto de sorte
      [I.snapshots[1], I.snapshots[3]].forEach((snap) => {
        const by = {};
        I.chars[snap.id].filter((c) => c.level >= 60 && rnd() < 0.6).forEach((c) => { (by[c.class] ||= []).push({ c, k: c.resonance * (0.55 + rnd() * 0.9) }); });
        Object.values(by).forEach((arr) => {
          const top = arr.sort((a, b) => b.k - a.k).slice(0, 40 + Math.floor(rnd() * 61));
          let pts = 4200 + Math.floor(rnd() * 3200);
          top.forEach(({ c }, i) => {
            if (i) pts = Math.max(400, pts - Math.floor(10 + rnd() * (i < 10 ? 260 : 60)));
            const tier = pts >= 3000 ? 'Lenda' : `${['Bronze', 'Prata', 'Ouro'][Math.floor(pts / 1000)]} ${['I', 'II', 'III', 'IV', 'V'][Math.floor((pts % 1000) / 200)]}`;
            Object.assign(c, { pvp_class: c.class, pvp_position: i + 1, pvp_points: pts, pvp_tier: tier, pvp_matches: 8 + Math.floor(rnd() * 180),
              pvp_winrate: Math.round(1000 * Math.min(0.95, 0.35 + (pts / 8000) * 0.5 + rnd() * 0.15)) / 10, pvp_updated: new Date(Date.now() - (4 + rnd()) * 86400000).toISOString() });
            if (rnd() < 0.04) c.class = 1 + Math.floor(rnd() * 10); // trocou de classe depois de entrar no ranking
          });
        });
        // Alguns dos melhores no PvP tiraram as gemas: a Ressonância do dump novo cai muito
        I.chars[snap.id].filter((c) => c.pvp_position && c.pvp_position <= 3 && c.clan_id).slice(0, 4).forEach((c) => { c.resonance = [0, 105, 255, 1000][Math.floor(rnd() * 4)]; });
      });
      [[1, '꧁Ⓡ𝔢𝔦𝔫𝔬꧂', 'Reino'], [1, '† ΛЯCΛ †', 'Arca'], [1, '么LOBOS么', 'Lobos'], [2, '么KAOS么', 'Kaos'], [2, '༺ŞØĿ༻', 'Sol']]
        .forEach(([sid, name, alias]) => I.aliases.push({ id: db.nextId++, server_id: sid, clan_id: clanIds[`${sid}:${name}`], alias }));
      const A1 = db.nextId++; const A2 = db.nextId++;
      I.alliances.push({ id: A1, name: 'Pacto Rubro', color: '#c0392b', note: 'Nossa aliança. Ragnarök entrou na última temporada.' },
        { id: A2, name: 'Coroa de Ferro', color: '#3f7fd1', note: null });
      [[A1, 1, 'INFERNUM'], [A1, 1, 'Corvos'], [A1, 1, 'Vanguarda'], [A1, 2, 'Ragnarök'], [A2, 1, '꧁Ⓡ𝔢𝔦𝔫𝔬꧂'], [A2, 1, '✦Eclipse✦'], [A2, 2, '༺ŞØĿ༻'], [A2, 2, 'ΣPICOS']]
        .forEach(([aid, sid, name]) => I.allianceClans.push({ id: db.nextId++, alliance_id: aid, server_id: sid, clan_id: clanIds[`${sid}:${name}`], clan_name: name }));
    }
    // Ciclos cadastrados pela liderança (o jogo alterna Sombras e Imortal)
    const ymd =(d) => { const x = new Date(Date.now() + d * 86400000); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return localDay(x); }; // segunda-feira daquela semana
    db.cycles = [
      { id: 600, starts_on: ymd(-135), side: 'immortal' }, { id: 601, starts_on: ymd(-96), side: 'shadows' },
      { id: 602, starts_on: ymd(-54), side: 'immortal' }, { id: 603, starts_on: ymd(-19), side: 'shadows' },
    ];
    // Clãs rivais mapeados pela liderança (planilha Scout); a Legião Sombria tem duas leituras
    db.rivalScans = []; db.rivalPlayers = []; db.rivalLog = [
      { id: 899, scan_id: 799, action: 'import', clan_name: 'Os Imortais', scanned_on: localDay(new Date(Date.now() - 9 * 86400000)), players: 97, actor_clan: 'FOR HONOR', actor_name: 'Valkyria', created_at: day(-9, 21) },
      { id: 898, scan_id: 799, action: 'delete', clan_name: 'Os Imortais', scanned_on: localDay(new Date(Date.now() - 9 * 86400000)), players: 97, actor_clan: 'INFERNUM', actor_name: 'Sangrento', created_at: day(-7, 10) }];
    const SYL = ['ka', 'zor', 'mi', 'rax', 'el', 'dun', 'vy', 'tho', 'ga', 'lis', 'mor', 'qu', 'ne', 'ash', 'ty'];
    const rivalName = () => { let n = ''; const k = 2 + Math.floor(rnd() * 2); for (let i = 0; i < k; i++) n += SYL[Math.floor(rnd() * SYL.length)]; return n[0].toUpperCase() + n.slice(1); };
    const scanDay = (d) => localDay(new Date(Date.now() + d * 86400000));
    [['Legião Sombria', 1104410, 0.8, 92], ['Os Imortais', 1105522, 0.7, 96], ['Filhos de Lilith', 1106633, 0.6, 85]].forEach(([clan, num, f, n], ci) => {
      const roster = Array.from({ length: n }, () => {
        const tank = rnd() < 0.25; const b = 0.75 + rnd() * 0.6;
        return { name: rivalName(), armor: Math.round((tank ? 8200 : 5000) * b * f), armor_pen: Math.round((tank ? 4800 : 6900) * b * f),
          potency: Math.round((tank ? 3900 : 5200) * b * f), resistance: Math.round((tank ? 7400 : 4900) * b * f), resonance: Math.round(3900 * b * f) };
      });
      const reads = ci === 0 ? [-40, -6] : [-6];
      reads.forEach((d, ri) => {
        const id = 700 + ci * 10 + ri;
        db.rivalScans.push({ id, clan_name: clan, clan_number: num, scanned_on: scanDay(d), source: `scout ${scanDay(d)}.mkv`, created_by: 'u0', created_at: day(d, 20), imported_by: ci === 0 && ri === 0 ? 'FOR HONOR' : 'INFERNUM', imported_by_name: ci === 0 && ri === 0 ? 'Valkyria' : 'Sangrento' });
        db.rivalLog.push({ id: 900 + id, scan_id: id, action: 'import', clan_name: clan, scanned_on: scanDay(d), players: n,
          actor_clan: ci === 0 && ri === 0 ? 'FOR HONOR' : 'INFERNUM', actor_name: ci === 0 && ri === 0 ? 'Valkyria' : 'Sangrento', created_at: day(d, 20) });
        const grow = reads.length > 1 && ri === 0 ? 0.93 : 1;
        roster.forEach((r, i) => db.rivalPlayers.push({ id: 7000 + id * 200 + i, scan_id: id, ...r,
          ...Object.fromEntries(ATTRS.map((a) => [a.key, Math.round(r[a.key] * grow)])), note: i === 3 ? 'conferir: Armadura' : null }));
      });
    });
    // Inteligência › Ligações: personagens do INFERNUM com o nick dos membros, e uma leitura do clã Lobos
    if (db.intel?.snapshots?.length) {
      const I = db.intel; const o1 = I.snapshots[0].id; const n1 = I.snapshots[1].id;
      const ren = (key, name) => [o1, n1].forEach((sid) => I.chars[sid].forEach((c) => { if (c.char_key === key) c.name = name; }));
      const ours = I.chars[n1].filter((c) => c.clan_name === 'INFERNUM');
      ['Sangrento', 'Corvo', 'Lamina', '乡Fênix乡', 'Trovão', 'Cinza', 'Ferro', 'VENTO', 'Brasa', 'Gelo', 'Espectro', 'Falcão', 'Sombra77', 'LoboMau', 'Titã', 'Raio']
        .forEach((n, i) => { if (ours[i]) ren(ours[i].char_key, n); });
      const van = I.chars[n1].find((c) => c.clan_name === 'Vanguarda');
      if (van) ren(van.char_key, 'Rúnico'); // mesmo nome de um membro, em outro clã
      const id = 790;
      db.rivalScans.push({ id, clan_name: 'LOBOS', clan_number: 1107744, scanned_on: scanDay(-8), source: `scout ${scanDay(-8)}.mkv`, created_by: 'u0', created_at: day(-8, 20), imported_by: 'INFERNUM', imported_by_name: 'Sangrento' });
      db.rivalLog.push({ id: 990, scan_id: id, action: 'import', clan_name: 'LOBOS', scanned_on: scanDay(-8), players: 0, actor_clan: 'INFERNUM', actor_name: 'Sangrento', created_at: day(-8, 20) });
      I.chars[n1].filter((c) => c.clan_name === '么LOBOS么').forEach((c, i) => {
        // a leitura da tela erra alguns nomes: minúsculas, uma letra trocada, lixo
        const name = i % 11 === 3 ? c.name.toLowerCase() : i % 13 === 5 ? `${c.name.slice(0, -1)}${c.name.slice(-1) === 'q' ? 'g' : 'q'}` : i % 17 === 7 ? `#${'ILNMW'[i % 5]}${i}` : c.name;
        const tank = rnd() < 0.25; const b = 0.75 + rnd() * 0.6;
        db.rivalPlayers.push({ id: 9000 + i, scan_id: id, name, armor: Math.round((tank ? 7400 : 4600) * b), armor_pen: Math.round((tank ? 4300 : 6300) * b),
          potency: Math.round((tank ? 3500 : 4700) * b), resistance: Math.round((tank ? 6700 : 4400) * b), resonance: c.resonance, note: null });
      });
      db.rivalLog[db.rivalLog.length - 1].players = db.rivalPlayers.filter((x) => x.scan_id === id).length;
    }

    // Resultados de duas Guerras passadas (as observações só a liderança vê)
    db.results.push(
      { event_id: 14, outcome: 'win', opponent: 'Legião Sombria', score_us: 5, score_them: 3, updated_by: 'u1', updated_at: day(-8, 23) },
      { event_id: 18, outcome: 'loss', opponent: 'Os Imortais', score_us: 2, score_them: 6, updated_by: 'u0', updated_at: day(-20, 23) },
      // Torre: vence quem chega a 1500 pontos (placar em outra escala, por isso as Estatísticas separam por tipo)
      { event_id: 12, outcome: 'win', opponent: 'Legião Sombria', score_us: 1500, score_them: 1120, updated_by: 'u1', updated_at: day(-10, 23) });
    db.resultNotes.push({ event_id: 18, notes: 'Faltaram healers no segundo round. Reforçar a escalação dos Cruzados.' });

    // Um evento passado com times no formato "Outros", com um time renomeado e você escalado
    Object.assign(db.events.find((e) => e.id === 12), { title: 'Torre Amaldiçoada', team_format: 'rito', team_count: 3, team_names: ['Revenge', null, null] });
    if (!db.rsvps.some((r) => r.event_id === 12 && r.user_id === 'u0')) answer(12, 'u0', true);
    Object.assign(db.rsvps.find((r) => r.event_id === 12 && r.user_id === 'u0'), { going: true, ...pick(profile('u0'), BUILD_KEYS) });
    db.rsvps.filter((r) => r.event_id === 12 && r.going).sort((a, b) => (a.user_id === 'u0' ? -1 : b.user_id === 'u0' ? 1 : 0)).slice(0, 20)
      .forEach((r, i) => db.slots.push({ event_id: 12, user_id: r.user_id, team: ['Revenge', 'Time 2', 'Time 3'][Math.floor(i / 8)] }));

    // Recrutamentos de exemplo
    db.recruits = [
      { id: 700, title: 'Grupo Guerreiro para a temporada', category: 'warband', description: 'Grupo fixo para jogar à noite (20h–23h). Precisamos de gente ativa e com Discord.',
        slots: 7, activity_at: null, deadline_at: day(5, 23, 59), wanted: { cruzado: 1, monge: 1 }, created_by: 'u3', created_at: day(-2, 19),
        status: 'open', decided_by: 'u1', decided_at: day(-2, 20), note: null, closed_by: null, closed_at: null },
      { id: 701, title: 'Time PvP — Evento global', category: 'pvp', description: 'Fechando o time para o evento global de fim de semana. Treino na sexta às 21h.',
        slots: 4, activity_at: day(3, 21), deadline_at: day(2, 20), wanted: { bk: 1, tempest: 1 }, created_by: 'u0', created_at: day(-1, 18),
        status: 'open', decided_by: 'u0', decided_at: day(-1, 18), note: null, closed_by: null, closed_at: null },
      { id: 702, title: 'Grupo para Fendas Desafiadoras', category: 'other', description: 'Subir Fendas Desafiadoras juntos todo dia depois da Vigília.',
        slots: 3, activity_at: null, deadline_at: null, wanted: {}, created_by: 'u7', created_at: day(-1, 9),
        status: 'pending', decided_by: null, decided_at: null, note: null, closed_by: null, closed_at: null },
      { id: 703, title: 'Grupo Guerreiro — madrugada', category: 'warband', description: 'Para quem joga depois da meia-noite.',
        slots: 7, activity_at: null, deadline_at: null, wanted: {}, created_by: 'u2', created_at: day(-20, 22),
        status: 'closed', decided_by: 'u0', decided_at: day(-20, 23), note: null, closed_by: 'u2', closed_at: day(-12, 10) },
    ];
    db.applications = [];
    const apply = (rid, uid, status, d = -1) => db.applications.push({ recruit_id: rid, user_id: uid, status, applied_at: day(d, 10 + (db.applications.length % 9)), decided_at: status === 'applied' ? null : day(d, 22) });
    ['u4', 'u6', 'u9', 'u11'].forEach((u, i) => apply(700, u, i < 3 ? 'accepted' : 'applied'));
    ['u14', 'u15'].forEach((u) => apply(700, u, 'applied'));
    apply(700, 'u16', 'declined');
    ['u5', 'u8', 'u10', 'u13', 'u17'].forEach((u, i) => apply(701, u, i === 0 ? 'accepted' : 'applied', 0));
    ['u18', 'u19', 'u20', 'u21', 'u22', 'u23', 'u24'].forEach((u) => apply(703, u, 'accepted', -15));
    // O que cada um pode ver (igual às regras do banco): abertos para todos; pendentes, recusados e encerrados só para quem criou e os oficiais
    const listRecruits = () => db.recruits
      .filter((r) => r.status === 'open' || r.created_by === state.user.id || isOfficer())
      .map((r) => ({ ...r, wanted: { ...r.wanted }, applications: db.applications
        // "Não selecionados": só a própria pessoa, quem criou e os oficiais
        .filter((a) => a.recruit_id === r.id && (a.status !== 'declined' || a.user_id === state.user.id || r.created_by === state.user.id || isOfficer()))
        .map((a) => ({ ...a })) }));

    // Tickets de exemplo
    const bugSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#1a0f0b"/><rect x="40" y="40" width="560" height="280" rx="12" fill="#2a1a14" stroke="#e0524a" stroke-width="3"/><text x="320" y="170" font-family="Arial" font-size="28" fill="#ffc9c0" text-anchor="middle">Erro ao confirmar presença</text><text x="320" y="215" font-family="Arial" font-size="18" fill="#cdbdb2" text-anchor="middle">(print de exemplo)</text></svg>`;
    const bugImg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(bugSvg)}`;
    // Aviso: a liderança alterou seus atributos
    db.notices = [{ id: 1, user_id: 'u0', kind: 'build_changed', changes: { resonance: [3520, 3397], potency: [3400, 3342] }, created_by: 'u1', created_at: day(-1, 18), seen_at: null }];
    db.tickets = [
      { id: 800, title: 'Evento de treino PvP às quartas', category: 'suggestion', anonymous: false, author_id: 'u4', status: 'open', assigned_to: null, created_at: day(-1, 21) },
      { id: 801, title: 'Botão de confirmar presença travou', category: 'site', anonymous: true, author_id: 'u0', status: 'progress', assigned_to: 'u1', created_at: day(-3, 22) },
      { id: 802, title: 'Comportamento na última Guerra', category: 'report', anonymous: true, author_id: 'u9', status: 'open', assigned_to: null, created_at: day(-1, 23) },
      { id: 803, title: 'Como funciona o Rito do Exílio?', category: 'question', anonymous: false, author_id: 'u6', status: 'resolved', assigned_to: 'u0', created_at: day(-9, 19) },
      { id: 804, title: 'Troca de horário da Vigília', category: 'question', anonymous: false, author_id: 'u0', status: 'resolved', assigned_to: 'u1', created_at: day(-2, 19) },
    ];
    db.tmsgs = [
      { id: 1, ticket_id: 800, author_id: 'u4', body: 'Que tal um treino PvP toda quarta às 21h? Ajudaria muito o pessoal novo.', internal: false, images: [], created_at: day(-1, 21) },
      { id: 2, ticket_id: 801, author_id: 'u0', body: 'Quando clico em "Vou" aparece um erro e nada acontece. Segue o print.', internal: false, images: [bugImg], created_at: day(-3, 22) },
      { id: 3, ticket_id: 801, author_id: 'u1', body: 'Obrigado pelo aviso! Já estamos vendo. Isso aconteceu no celular ou no computador?', internal: false, images: [], created_at: day(-2, 10) },
      { id: 4, ticket_id: 801, author_id: 'u1', body: 'Parece ser o mesmo erro que o Lobo relatou no Discord.', internal: true, images: [], created_at: day(-2, 10, 5) },
      { id: 5, ticket_id: 802, author_id: 'u9', body: 'Um membro ficou xingando o time inteiro no Discord durante a Guerra. Não quero me expor.', internal: false, images: [], created_at: day(-1, 23) },
      { id: 6, ticket_id: 803, author_id: 'u6', body: 'Sou novo no clã. Como funciona o Rito do Exílio?', internal: false, images: [], created_at: day(-9, 19) },
      { id: 7, ticket_id: 803, author_id: 'u0', body: 'Bem-vindo! É a disputa pelo trono entre os clãs vencedores. Confirme presença no evento que montamos os times.', internal: false, images: [], created_at: day(-9, 21) },
      { id: 8, ticket_id: 803, author_id: 'u6', body: 'Entendi, valeu!', internal: false, images: [], created_at: day(-8, 12) },
      { id: 9, ticket_id: 804, author_id: 'u0', body: 'Dá para passar a Vigília para as 21h no domingo?', internal: false, images: [], created_at: day(-2, 19) },
      { id: 10, ticket_id: 804, author_id: 'u1', body: 'Feito! A Vigília de domingo agora começa às 21h.', internal: false, images: [], created_at: day(-1, 9) },
    ];
    // Histórico de status (quem encerrou, reabriu ou pôs em atendimento)
    db.tlog = [
      { ticket_id: 801, at: day(-2, 10), actor: 'u1', by_author: false, from_status: 'open', to_status: 'progress' },
      { ticket_id: 803, at: day(-9, 21), actor: 'u0', by_author: false, from_status: 'open', to_status: 'progress' },
      { ticket_id: 803, at: day(-8, 12, 2), actor: 'u6', by_author: true, from_status: 'progress', to_status: 'resolved' },
      { ticket_id: 804, at: day(-1, 9, 1), actor: 'u1', by_author: false, from_status: 'open', to_status: 'resolved' },
    ];
    const tlogStatus = (t, to) => {
      if (t.status === to) return;
      db.tlog.push({ ticket_id: t.id, at: new Date().toISOString(), actor: state.user.id, by_author: t.author_id === state.user.id, from_status: t.status, to_status: to });
      t.status = to;
    };
    // Quem atende pode ver este ticket? (igual às regras do banco)
    const staffSeesTicket = (t) => isOfficer() && (isLeader()
      || (permMode('ticket_view') !== 'deny' && (t.category !== 'report' || permMode('ticket_reports') !== 'deny')));
    const isStaffOn = (t) => t.author_id !== state.user.id && staffSeesTicket(t);
    // O autor de um ticket anônimo nunca sai do "banco" para quem atende
    const listTickets = () => db.tickets
      .filter((t) => t.author_id === state.user.id || staffSeesTicket(t))
      .map((t) => {
        const mine = t.author_id === state.user.id;
        const hide = t.anonymous && !mine;
        return {
          ...t, mine, author_id: hide ? null : t.author_id,
          messages: db.tmsgs.filter((m) => m.ticket_id === t.id && (!m.internal || !mine))
            .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
            .map((m) => ({ ...m, images: [...m.images], from_author: m.author_id === t.author_id, author_id: hide && m.author_id === t.author_id ? null : m.author_id })),
          log: db.tlog.filter((l) => l.ticket_id === t.id).map(({ ticket_id, ...l }) => ({ ...l, actor: hide && l.by_author ? null : l.actor })),
        };
      });
    const ticketRow = (id) => db.tickets.find((t) => t.id === id);

    // Tipos de evento (no site real vêm da tabela event_types)
    db.types = [
      { id: 1, name: 'Guerra das Sombras', sort_order: 10, active: true },
      { id: 2, name: 'Vigília', sort_order: 20, active: true },
      { id: 3, name: 'Rito do Exílio', sort_order: 30, active: true },
      { id: 5, name: 'Torre Amaldiçoada', sort_order: 40, active: true },
      { id: 4, name: 'Outros', sort_order: 999, active: true },
    ];
    db.events.forEach((e) => { e.type_id = guessTypeId(e.title, db.types); });

    // Posso agir por esta conta? (a minha, ou sou piloto aprovado dela) — igual à regra do banco
    const canActAsDemo = (acct) => acct === state.user?.id
      || (ACTIVE_ROLES.includes(profile(state.user?.id)?.role)
          && db.pilots.some((p) => p.account_id === acct && p.pilot_id === state.user.id && p.status === 'approved'));
    // Igual ao gatilho do banco (rsvp_perfil_atual.sql): quem muda classe ou atributos tem a "foto" da resposta
    // atualizada nos eventos que ainda não começaram; nos que já começaram fica o que estava
    const followProfile = (p) => {
      const now = Date.now();
      db.rsvps.filter((r) => r.user_id === p.id && r.going && Date.parse(db.events.find((e) => e.id === r.event_id)?.starts_at || 0) > now)
        .forEach((r) => Object.assign(r, pick(p, BUILD_KEYS)));
    };

    // Simula as regras do banco: membro comum só recebe os times e presenças das contas que controla
    const attach = (e) => {
      const officer = isOfficer();
      const slots = db.slots.filter((s) => s.event_id === e.id);
      const myTeams = new Set(slots.filter((s) => canActAsDemo(s.user_id)).map((s) => s.team));
      const teammate = (u) => slots.some((s) => s.user_id === u && myTeams.has(s.team));
      return {
        ...e,
        rsvps: db.rsvps.filter((r) => r.event_id === e.id && (officer || canActAsDemo(r.user_id) || teammate(r.user_id))).map((r) => ({ ...r })),
        team_slots: slots.filter((s) => officer || myTeams.has(s.team)).map((s) => ({ user_id: s.user_id, team: s.team })),
        attendance: db.attendance.filter((a) => a.event_id === e.id && (officer || canActAsDemo(a.user_id))).map((a) => ({ user_id: a.user_id, present: a.present })),
      };
    };
    // Histórico de alterações dos eventos (mesmas regras dos gatilhos do banco)
    db.elog = [];
    const elog = (event_id, kind, room = null, detail = {}, at = new Date().toISOString(), actor = state.user?.id ?? null) =>
      db.elog.push({ id: db.elog.length + 1, event_id, at, actor, kind, room, detail });
    const demoTeamSize = (eventId) => { const e = db.events.find((x) => x.id === eventId); return e?.team_format === 'rito' && norm(db.types.find((t) => t.id === e?.type_id)?.name) === 'torre amaldicoada' ? TEAM_SIZE_TOWER : TEAM_SIZE; };
    const slotsOf = (eventId) => db.slots.filter((s) => s.event_id === eventId).map((s) => ({ user_id: s.user_id, team: s.team }));
    const logRoomDiff = (eventId, before, after, extra = {}) => {
      const key = (s) => `${s.team}|${s.user_id}`;
      const added = after.filter((s) => !before.some((o) => key(o) === key(s)));
      const removed = before.filter((s) => !after.some((n) => key(n) === key(s)));
      [...new Set([...added, ...removed].map((s) => s.team))].forEach((room) => elog(eventId, 'room', room, {
        added: added.filter((s) => s.team === room).map((s) => s.user_id),
        removed: removed.filter((s) => s.team === room).map((s) => s.user_id), ...extra }));
    };
    const logEventUpdate = (e, row) => {
      const d = {};
      if ('title' in row && row.title !== e.title) d.title = [e.title, row.title];
      if ('description' in row && (row.description || null) !== (e.description || null)) d.description = true;
      if ('starts_at' in row && Date.parse(row.starts_at) !== Date.parse(e.starts_at)) d.starts_at = [e.starts_at, row.starts_at];
      if ('type_id' in row && (row.type_id ?? null) !== (e.type_id ?? null)) d.type_id = [e.type_id ?? null, row.type_id ?? null];
      if ('rsvp_close_minutes' in row && (row.rsvp_close_minutes ?? null) !== (e.rsvp_close_minutes ?? null)) d.rsvp_close_minutes = [e.rsvp_close_minutes ?? null, row.rsvp_close_minutes ?? null];
      if (Object.keys(d).length) elog(e.id, 'edit', null, d);
      const fmt = 'team_format' in row ? row.team_format : e.team_format;
      const cnt = 'team_count' in row ? row.team_count : e.team_count;
      if (fmt !== e.team_format || cnt !== e.team_count) elog(e.id, 'format', null, { format: [e.team_format ?? null, fmt ?? null], count: [e.team_count, cnt] });
      if ('teams_locked' in row && !!row.teams_locked !== !!e.teams_locked) elog(e.id, row.teams_locked ? 'lock' : 'unlock');
    };
    // Saída de sala fora do painel ("Não vou", saída aceita): auto = a pessoa não vai mais
    const dropSlot = (eventId, userId) => {
      const before = slotsOf(eventId);
      db.slots = db.slots.filter((s) => !(s.event_id === eventId && s.user_id === userId));
      logRoomDiff(eventId, before, slotsOf(eventId), { auto: !db.rsvps.some((r) => r.event_id === eventId && r.user_id === userId && r.going) });
    };
    // Exemplos na Guerra das Sombras de amanhã
    {
      const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
      const inRoom = (t) => db.slots.filter((s) => s.event_id === 1 && s.team === t).map((s) => s.user_id);
      elog(1, 'created', null, {}, ago(72), 'u1');
      elog(1, 'format', null, { format: [null, 'guerra'], count: [10, 10] }, ago(31), 'u1');
      elog(1, 'room', 'Exaltação 1', { added: inRoom('Exaltação 1'), removed: [] }, ago(30), 'u1');
      elog(1, 'edit', null, { description: true }, ago(20), 'u1');
      elog(1, 'room', 'Exaltação 2', { added: inRoom('Exaltação 2'), removed: [] }, ago(6), 'u0');
      elog(1, 'room', 'Exaltação 1', { added: [], removed: ['u30'] }, ago(6), 'u0');
      elog(1, 'lock', null, {}, ago(5), 'u0');
    }
    // Ausência: eventos futuros do período viram "Não vou" (igual à função apply_absence do banco)
    const absenceCovers = (a, ev) => { const d = localDay(new Date(ev.starts_at)); return d >= a.starts_on && d <= a.ends_on; };
    function dropOwnFuture(uid) {
      const future = (r) => r.user_id === uid && Date.parse(db.events.find((e) => e.id === r.event_id)?.starts_at || 0) > Date.now();
      db.rsvps.filter(future).forEach((r) => dropSlot(r.event_id, uid));
      db.rsvps = db.rsvps.filter((r) => !future(r));
    }
    function applyAbsenceDemo(a, events = db.events) {
      let n = 0;
      if (profile(a.user_id)?.pilot_only) return 0; // igual ao banco: só piloto não tem resposta própria
      events.filter((e) => Date.parse(e.starts_at) > Date.now() && absenceCovers(a, e)).forEach((e) => {
        const r = db.rsvps.find((x) => x.event_id === e.id && x.user_id === a.user_id);
        if (!r) { db.rsvps.push({ event_id: e.id, user_id: a.user_id, going: false, absence_id: a.id }); n++; }
        else if (r.going) { Object.assign(r, { going: false, discord: null, absence_id: a.id, withdraw_reason: null, withdraw_requested_at: null }); dropSlot(e.id, a.user_id); n++; }
      });
      return n;
    }
    // Confirmação automática (Guerras / Vigílias), igual ao banco: só eventos futuros sem resposta e sem ausência
    db.memberSettings = {};
    db.memberCalendar = {};
    const demoToken = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
    function applyAutoDemo(uid, events = db.events, isNew = false) {
      const s = db.memberSettings[uid];
      const p = profile(uid);
      if (!s || !(s.auto_war || s.auto_vigil || s.auto_rite) || !p || !ACTIVE_ROLES.includes(p.role) || p.pilot_only) return 0;
      // Resposta do Discord para o tipo do evento, ou null quando a conta não quer confirmar esse tipo
      const dcFor = (e) => {
        const t = norm(db.types.find((x) => x.id === e.type_id)?.name);
        const k = t.startsWith('guerra') ? 'war' : t.startsWith('vigilia') ? 'vigil' : t.startsWith('rito') ? 'rite' : null;
        return k && s[`auto_${k}`] ? s[`auto_${k}_discord`] : null;
      };
      let n = 0;
      events.filter((e) => Date.parse(e.starts_at) > Date.now() && dcFor(e) != null
        && (isNew || !e.rsvp_close_minutes || Date.parse(e.starts_at) - e.rsvp_close_minutes * 60000 > Date.now())
        && !db.rsvps.some((r) => r.event_id === e.id && r.user_id === uid)
        && !db.absences.some((a) => a.user_id === uid && absenceCovers(a, e))).forEach((e) => {
        db.rsvps.push({ event_id: e.id, user_id: uid, going: true, discord: dcFor(e), auto: true, answered_by: null, ...pick(p, BUILD_KEYS) });
        n++;
      });
      return n;
    }
    // Exemplo: Trovão está viajando
    {
      const a = { id: db.nextId++, user_id: 'u5', starts_on: localDay(new Date(Date.now() - 2 * 86400000)), ends_on: localDay(new Date(Date.now() + 9 * 86400000)), reason: 'Viagem a trabalho, sem internet boa', created_by: 'u5', created_at: new Date().toISOString() };
      db.absences.push(a); applyAbsenceDemo(a);
    }
    let user = null;
    let listener = () => {};
    let demoSignup = null;
    return {
      async currentUser() { return user; },
      onAuthChange(cb) { listener = cb; },
      async signIn() { user = { id: 'u0' }; listener(user); },
      // Na demonstração, "sangrento@exemplo.com" é a conta do líder; qualquer outro e-mail é conta nova
      async lookupEmail(email) { return email === 'sangrento@exemplo.com' ? maskName(displayName(profile('u0'))) : null; },
      async sendEmailCode(email, create = false, name = null) {
        if (!/@/.test(email)) throw new Error('E-mail inválido');
        demoSignup = create ? { email, name } : null;
      },
      async verifyEmailCode(email, token) {
        if (token !== '123456') throw new Error('Código inválido ou expirado (na demonstração, use 123456)');
        if (demoSignup) {
          const id = `e${db.nextId++}`;
          db.profiles.push({ id, discord_name: demoSignup.name || 'Sem nome', game_name: null, role: 'pending', created_at: new Date().toISOString() });
          user = { id, email }; demoSignup = null;
        } else user = { id: 'u0', email };
        listener(user);
      },
      async signOut() { user = null; listener(null); },
      async myProfile() { return { ...profile(state.user.id) }; },
      async members() {
        if (isOfficer()) return db.profiles.map((p) => ({ ...p }));
        // Igual às regras do banco para o membro comum
        return db.profiles.filter((p) => canActAsDemo(p.id) || ACTIVE_ROLES.includes(p.role))
          .map((p) => (canActAsDemo(p.id) ? { ...p } : directoryRow(p)));
      },
      async findAccounts(q) {
        const s = String(q || '').trim().toLowerCase();
        if (!isMember() || s.length < 3) return [];
        return db.profiles.filter((p) => ['member', 'officer', 'leader'].includes(p.role) && p.id !== state.user.id && !p.pilot_only
          && (norm(displayName(p)).includes(norm(s)) || norm(p.alias).includes(norm(s))))
          .sort(byName).slice(0, 8).map((p) => ({ id: p.id, game_name: displayName(p), char_class: p.char_class }));
      },
      async myPhone() { return db.contacts.find((c) => c.user_id === state.user.id)?.phone ?? ''; },
      async contacts() { return db.contacts.map((c) => ({ ...c })); },
      async syncDiscord() { /* no modo demonstração não há Discord */ },
      async eventTypes() { return db.types.filter((t) => t.active).sort((a, b) => a.sort_order - b.sort_order).map((t) => ({ ...t })); },
      // Só na demonstração: permite ver o site como líder, oficial ou membro comum
      async demoSetRole(role) {
        const p = profile(state.user.id);
        p.role = role === 'pilot' ? 'member' : role;
        p.pilot_only = role === 'pilot';
        if (p.pilot_only) dropOwnFuture(p.id);
      },
      async profileHistory() { return db.history.filter((h) => isOfficer() || canActAsDemo(h.user_id)).map((h) => ({ ...h })); },
      async saveProfile(fields, phone) {
        // Mesmo comportamento do gatilho do banco: registra o que mudou
        const p = profile(state.user.id);
        const tracked = ['discord_name', 'game_name', ...BUILD_KEYS];
        const changes = {};
        tracked.filter((k) => k in fields).forEach((k) => { if ((p[k] ?? null) !== (fields[k] ?? null)) changes[k] = [p[k] ?? null, fields[k] ?? null]; });
        if (Object.keys(changes).length) db.history.push({ id: db.history.length + 1, user_id: p.id, changed_at: new Date().toISOString(), changes });
        Object.assign(p, fields);
        followProfile(p);
        if (phone !== undefined) {
          db.contacts = db.contacts.filter((c) => c.user_id !== state.user.id);
          db.contacts.push({ user_id: state.user.id, phone: phone || null });
        }
      },
      async events(past, before) {
        const cut = past && before ? Date.parse(before) : Date.now() - STILL_UPCOMING_MS;
        const list = db.events
          .filter((e) => (past ? Date.parse(e.starts_at) < cut : Date.parse(e.starts_at) >= cut))
          .sort((a, b) => (past ? -1 : 1) * (Date.parse(a.starts_at) - Date.parse(b.starts_at)));
        return (past ? list.slice(0, PAST_PAGE) : list).map(attach);
      },
      async pendingAttendance(sinceIso) {
        const since = Date.parse(sinceIso);
        const cut = Date.now() - STILL_UPCOMING_MS;
        return db.events.filter((e) => Date.parse(e.starts_at) >= since && Date.parse(e.starts_at) < cut).map(attach);
      },
      async event(id) { const e = db.events.find((x) => x.id === id); return e ? attach(e) : null; },
      // Igual à função member_badges do banco
      async badges() {
        const now = Date.now();
        const monKey = (t) => { const d = new Date(t); return d.getFullYear() * 12 + d.getMonth(); };
        const reg = db.events.filter((e) => Date.parse(e.starts_at) <= now && db.attendance.some((a) => a.event_id === e.id))
          .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
        return db.profiles.filter((p) => ACTIVE_ROLES.includes(p.role)).map((p) => {
          const joined = Date.parse(p.created_at || 0) || 0;
          const hist = reg.filter((e) => Date.parse(e.starts_at) >= joined)
            .map((e) => ({ e, t: Date.parse(e.starts_at), was: db.attendance.some((a) => a.event_id === e.id && a.user_id === p.id && a.present) }))
            // ausência programada (sem presença) não conta como falta
            .filter((h) => h.was || !db.rsvps.some((r) => r.event_id === h.e.id && r.user_id === p.id && r.absence_id));
          let streak = 0;
          for (const h of hist) { if (h.was) streak++; else break; }
          const months = {};
          hist.forEach((h) => { const m = (months[monKey(h.t)] ||= { n: 0, all: true }); m.n++; if (!h.was) m.all = false; });
          const perfect = Object.entries(months).filter(([k, m]) => Number(k) < monKey(now) && m.n >= 4 && m.all).length;
          const first = db.history.filter((h) => h.user_id === p.id && typeof h.changes?.resonance?.[0] === 'number')
            .sort((a, b) => Date.parse(a.changed_at) - Date.parse(b.changed_at))[0];
          return { user_id: p.id, streak, perfect_months: perfect, res_gain: first ? Math.max(0, (p.resonance || 0) - first.changes.resonance[0]) : 0 };
        });
      },
      async history(sinceIso) {
        const since = sinceIso ? Date.parse(sinceIso) : -Infinity;
        return db.events.filter((e) => Date.parse(e.starts_at) <= Date.now() && Date.parse(e.starts_at) >= since)
          .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at)).map(attach);
      },
      async createEvents(rows) {
        return rows.map((r) => {
          const e = { id: db.nextId++, team_format: null, team_count: 10, ...r }; db.events.push(e); elog(e.id, 'created');
          db.absences.forEach((a) => applyAbsenceDemo(a, [e]));
          Object.keys(db.memberSettings).forEach((uid) => applyAutoDemo(uid, [e], true));
          return { id: e.id };
        });
      },
      async memberSettings(userId) {
        if (!(canActAsDemo(userId) || isOfficer())) return null;
        return { user_id: userId, auto_war: false, auto_war_discord: null, auto_vigil: false, auto_vigil_discord: null, auto_rite: false, auto_rite_discord: null, ...(db.memberSettings[userId] || {}) };
      },
      async saveMemberSettings(userId, o) {
        if (!canActAsDemo(userId)) throw new Error('Você não pode mudar as configurações desta conta');
        if (['war', 'vigil', 'rite'].some((k) => o[`auto_${k}`] && o[`auto_${k}_discord`] == null)) throw new Error('Diga se vai estar no Discord em cada tipo de evento marcado');
        db.memberSettings[userId] = { auto_war: !!o.auto_war, auto_war_discord: o.auto_war_discord ?? null, auto_vigil: !!o.auto_vigil, auto_vigil_discord: o.auto_vigil_discord ?? null, auto_rite: !!o.auto_rite, auto_rite_discord: o.auto_rite_discord ?? null };
        return applyAutoDemo(userId);
      },
      async memberCalendar(userId) {
        if (!canActAsDemo(userId)) return null;
        return { user_id: userId, token: null, cal_war: false, war_alarm: 0, cal_vigil: false, vigil_alarm: 0, cal_rite: false, rite_alarm: 0,
          cal_vault: false, vault_slot: 'both', vault_alarm: 0, cal_assembly: false, assembly_slot: 'both', assembly_alarm: 0, ...(db.memberCalendar[userId] || {}) };
      },
      async saveMemberCalendar(userId, o) {
        if (!canActAsDemo(userId)) throw new Error('Você não pode mudar as configurações desta conta');
        if (![o.war_alarm, o.vigil_alarm, o.rite_alarm, o.vault_alarm ?? 0, o.assembly_alarm ?? 0].every((v) => [0, 15, 30, 60, 120].includes(v))) throw new Error('Antecedência do lembrete inválida');
        const cur = db.memberCalendar[userId] || { token: demoToken() };
        db.memberCalendar[userId] = { ...cur, cal_war: !!o.cal_war, war_alarm: o.war_alarm, ...o };
        return db.memberCalendar[userId].token;
      },
      async absences() { return db.absences.filter((a) => isOfficer() || canActAsDemo(a.user_id)).map((a) => ({ ...a })); },
      async saveAbsence(userId, start, end, reason) {
        if (!(canActAsDemo(userId) || isOfficer())) throw new Error('Você não pode programar ausência para esta conta');
        if (!start || !end || end < start) throw new Error('Confira as datas da ausência');
        if (start < localDay()) throw new Error('A ausência não pode começar antes de hoje');
        if ((Date.parse(end) - Date.parse(start)) / 86400000 > 180) throw new Error('A ausência pode ter no máximo 180 dias');
        if (!String(reason || '').trim()) throw new Error('Informe o motivo da ausência');
        if (db.absences.some((a) => a.user_id === userId && a.starts_on <= end && a.ends_on >= start)) throw new Error('Já existe uma ausência neste período');
        const a = { id: db.nextId++, user_id: userId, starts_on: start, ends_on: end, reason: String(reason).trim().slice(0, 300), created_by: state.user.id, created_at: new Date().toISOString() };
        db.absences.push(a);
        return { id: a.id, changed: applyAbsenceDemo(a) };
      },
      async deleteAbsence(id) {
        const a = db.absences.find((x) => x.id === id);
        if (!a) return;
        if (!(canActAsDemo(a.user_id) || isOfficer())) throw new Error('Sem permissão para cancelar esta ausência');
        const today = localDay();
        const ongoing = a.starts_on <= today;
        // Encerrar: libera os eventos depois de hoje. Cancelar (ainda não começou): libera todos.
        const freed = new Set(db.events.filter((e) => Date.parse(e.starts_at) > Date.now() && (!ongoing || localDay(new Date(e.starts_at)) > today)).map((e) => e.id));
        db.rsvps = db.rsvps.filter((r) => !(r.absence_id === id && !r.going && freed.has(r.event_id)));
        if (ongoing) a.ends_on = today;
        else db.absences = db.absences.filter((x) => x.id !== id);
      },
      async leaves() { return db.leaves.filter((l) => isOfficer() || canActAsDemo(l.user_id)).map((l) => ({ ...l })); },
      async requestLeave(userId, reason) {
        if (!canActAsDemo(userId)) throw new Error('Você não pode pedir a saída desta conta');
        const p = profile(userId);
        if (p.role === 'leader') throw new Error('O líder não pode sair do clã por aqui');
        if (!['member', 'officer'].includes(p.role)) throw new Error('Esta conta não está ativa no clã');
        if (!String(reason || '').trim()) throw new Error('Informe o motivo da saída');
        if (db.leaves.some((l) => l.user_id === userId && l.status === 'pending')) throw new Error('Já existe um pedido de saída em aberto para esta conta');
        const l = { id: db.nextId++, user_id: userId, reason: String(reason).trim().slice(0, 300), requested_by: state.user.id, requested_at: new Date().toISOString(), status: 'pending', decided_by: null, decided_at: null, note: null };
        db.leaves.unshift(l);
        return l.id;
      },
      async cancelLeave(id) {
        const l = db.leaves.find((x) => x.id === id);
        if (!l || l.status !== 'pending') throw new Error('Este pedido não está mais em aberto');
        if (!canActAsDemo(l.user_id)) throw new Error('Sem permissão');
        Object.assign(l, { status: 'cancelled', decided_by: state.user.id, decided_at: new Date().toISOString() });
      },
      async decideLeave(id, approve, note) {
        const l = db.leaves.find((x) => x.id === id);
        if (!l || l.status !== 'pending') throw new Error('Este pedido já foi decidido');
        if (canActAsDemo(l.user_id)) throw new Error('Você não pode decidir o pedido da sua própria conta');
        const p = profile(l.user_id);
        const me = profile(state.user.id).role;
        if (!(me === 'leader' || (me === 'officer' && ['member', 'former'].includes(p.role)))) throw new Error('Sem permissão para decidir este pedido');
        if (approve && p.role !== 'former') {
          db.mlog.push({ id: db.mlog.length + 1, user_id: p.id, from_role: p.role, to_role: 'former', changed_by: state.user.id, reason: `Pediu para sair do clã: ${l.reason}`.slice(0, 300), changed_at: new Date().toISOString() });
          p.role = 'former';
          const future = new Set(db.events.filter((e) => Date.parse(e.starts_at) > Date.now()).map((e) => e.id));
          db.rsvps = db.rsvps.filter((r) => !(r.user_id === p.id && future.has(r.event_id)));
          db.slots = db.slots.filter((s) => !(s.user_id === p.id && future.has(s.event_id)));
          db.contacts = db.contacts.filter((c) => c.user_id !== p.id);
          db.pilots = db.pilots.filter((x) => x.pilot_id !== p.id);
        }
        Object.assign(l, { status: approve ? 'approved' : 'rejected', decided_by: state.user.id, decided_at: new Date().toISOString(), note: String(note || '').trim().slice(0, 300) || null });
      },
      async eventResult(id) {
        const r = db.results.find((x) => x.event_id === id);
        if (!r) return null;
        return isOfficer() ? { ...r, notes: db.resultNotes.find((n) => n.event_id === id)?.notes || '' } : { ...r };
      },
      async eventResults(ids) {
        const out = [];
        for (const id of ids) { const r = await this.eventResult(id); if (r) out.push(r); }
        return out;
      },
      async cycles() { return isOfficer() ? db.cycles.map((c) => ({ ...c })).sort((a, b) => a.starts_on.localeCompare(b.starts_on)) : []; },
      async saveCycle(o) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder gerenciam os ciclos');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(o.starts_on || '')) throw new Error('Informe a data de início do ciclo');
        if (!['shadows', 'immortal'].includes(o.side)) throw new Error('Escolha o lado do ciclo');
        if (o.starts_on > localDay()) throw new Error('O ciclo não pode começar no futuro');
        if (new Date(`${o.starts_on}T12:00:00`).getDay() !== 1) throw new Error('O ciclo sempre começa numa segunda-feira');
        if (db.cycles.some((c) => c.starts_on === o.starts_on && c.id !== o.id)) throw new Error('Já existe um ciclo começando nesta data');
        const c = o.id ? db.cycles.find((x) => x.id === o.id) : null;
        if (c) Object.assign(c, { starts_on: o.starts_on, side: o.side });
        else db.cycles.push({ id: db.nextId++, starts_on: o.starts_on, side: o.side, created_by: state.user.id, created_at: new Date().toISOString() });
      },
      async deleteCycle(id) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder gerenciam os ciclos');
        db.cycles = db.cycles.filter((c) => c.id !== id);
      },
      async rivals() {
        if (!isOfficer()) return { scans: [], players: [] };
        return { scans: db.rivalScans.map((x) => ({ ...x })), players: db.rivalPlayers.map((x) => ({ ...x })),
          log: db.rivalLog.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => ({ ...x })) };
      },
      async serverPool() {
        const us = { clan_name: 'INFERNUM', clan_number: null };
        const last = groupClans(db.rivalScans.filter((s) => !sameClan(s, us)))
          .map((g) => g.scans.reduce((b, s) => (s.scanned_on > b.scanned_on || (s.scanned_on === b.scanned_on && s.id > b.id) ? s : b)).id);
        return db.rivalPlayers.filter((p) => last.includes(p.scan_id))
          .map((p) => ({ scan_id: p.scan_id, ...pick(p, ATTRS.map((a) => a.key)) }));
      },
      async importRivalScan(o) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder importam clãs rivais');
        if (!String(o.clan_name || '').trim()) throw new Error('Informe o nome do clã');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(o.scanned_on || '') || o.scanned_on > localDay()) throw new Error('Data da leitura inválida');
        if (!o.players?.length || o.players.length > 150) throw new Error('A leitura precisa ter de 1 a 150 jogadores');
        const id = db.nextId++;
        db.rivalScans.push({ id, clan_name: String(o.clan_name).trim().slice(0, 60), clan_number: o.clan_number ?? null, scanned_on: o.scanned_on,
          source: o.source || null, created_by: state.user.id, created_at: new Date().toISOString(), imported_by: 'INFERNUM' });
        o.players.forEach((pl) => db.rivalPlayers.push({ id: db.nextId++, scan_id: id, ...pl }));
        db.rivalLog.push({ id: db.nextId++, scan_id: id, action: 'import', clan_name: String(o.clan_name).trim(), scanned_on: o.scanned_on,
          players: o.players.length, actor_clan: 'INFERNUM', actor_name: displayName(state.me), created_at: new Date().toISOString() });
        return id;
      },
      async deleteRivalScan(id) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder apagam leituras');
        const sc = db.rivalScans.find((x) => x.id === id);
        if (sc) db.rivalLog.push({ id: db.nextId++, scan_id: id, action: 'delete', clan_name: sc.clan_name, scanned_on: sc.scanned_on,
          players: db.rivalPlayers.filter((x) => x.scan_id === id).length, actor_clan: 'INFERNUM', actor_name: displayName(state.me), created_at: new Date().toISOString() });
        db.rivalScans = db.rivalScans.filter((x) => x.id !== id);
        db.rivalPlayers = db.rivalPlayers.filter((x) => x.scan_id !== id);
      },
      async intel() {
        if (!isOfficer()) throw new Error('Só oficiais e o líder usam a Inteligência');
        const I = db.intel;
        return { servers: I.servers.map((x) => ({ ...x })), snapshots: I.snapshots.map((x) => ({ ...x })), alliances: I.alliances.map((x) => ({ ...x })),
          allianceClans: I.allianceClans.map((x) => ({ ...x })), aliases: I.aliases.map((x) => ({ ...x })), edits: (I.edits ||= []).map((x) => ({ ...x })), editsOff: false };
      },
      async intelSaveCharEdit(key, data) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder usam a Inteligência');
        const I = db.intel; I.edits ||= []; I.editLog ||= [];
        const old = I.edits.find((x) => x.char_key === key) || {};
        const F = ['resonance', 'paragon', 'combat', 'armor', 'armor_pen', 'potency', 'resistance'];
        const nw = { char_key: key };
        F.forEach((f) => { const v = data[f] === '' || data[f] == null ? null : Math.round(Number(data[f])); nw[f] = Number.isFinite(v) ? v : null; });
        nw.note = String(data.note || '').trim().slice(0, 500) || null;
        const chg = {};
        [...F, 'note'].forEach((f) => { if ((old[f] ?? null) !== nw[f]) chg[f] = [old[f] ?? null, nw[f]]; });
        if (!Object.keys(chg).length) return;
        const who = displayName(state.me);
        I.edits = I.edits.filter((x) => x.char_key !== key);
        const now = new Date().toISOString();
        const fieldAt = { ...(old.field_at || {}), ...Object.fromEntries(F.filter((f) => chg[f]).map((f) => [f, now])) };
        if ([...F, 'note'].some((f) => nw[f] != null)) I.edits.push({ ...nw, updated_by: state.user.id, updated_by_name: who, updated_at: now, field_at: fieldAt });
        I.editLog.unshift({ id: db.nextId++, char_key: key, changes: chg, changed_by: state.user.id, changed_by_name: who, changed_at: new Date().toISOString() });
      },
      async intelCharEdit(key) { const e = (db.intel.edits || []).find((x) => x.char_key === key); return e ? { ...e } : null; },
      async intelCharLog(key) { return (db.intel.editLog || []).filter((x) => x.char_key === key).map((x) => ({ ...x })); },
      async intelLinks() { if (!isOfficer()) throw new Error('Só oficiais e o líder usam a Inteligência'); return (db.intel.links ||= []).map((x) => ({ ...x })); },
      async intelSetLink(key, o) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder usam a Inteligência');
        const isM = o.source === 'member';
        const m = isM ? o.member_id : null; const cl = isM ? null : String(o.rival_clan || '').trim().slice(0, 60); const rn = isM ? null : String(o.rival_name || '').trim().slice(0, 60);
        let L = (db.intel.links ||= []);
        L = L.filter((x) => !(x.char_key === key && x.source === o.source && (x.member_id ?? null) === m && (x.rival_clan ?? null) === cl && (x.rival_name ?? null) === rn));
        if (o.status === 'linked') L = L.filter((x) => !(x.source === o.source && x.status === 'linked' && (x.char_key === key || (isM && x.member_id === m) || (!isM && x.rival_clan === cl && x.rival_name === rn))));
        if (o.status !== 'none') L.push({ id: db.nextId++, char_key: key, source: o.source, member_id: m, rival_clan: cl, rival_name: rn, status: o.status, created_by: state.user.id, created_by_name: displayName(state.me), created_at: new Date().toISOString() });
        db.intel.links = L;
      },
      async intelChars(snapshotId) { return (db.intel.chars[snapshotId] || []).map((x) => ({ ...x })); },
      async intelAddServer(name) {
        const n = String(name || '').trim().slice(0, 40);
        if (!n) throw new Error('Informe o nome do servidor');
        const have = db.intel.servers.find((s) => norm(s.name) === norm(n));
        if (have) return have.id;
        const id = db.nextId++;
        db.intel.servers.push({ id, name: n });
        return id;
      },
      async intelImport(o, onProgress) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(o.captured_on || '') || o.captured_on > localDay()) throw new Error('Data do dump inválida');
        const id = db.nextId++;
        for (let i = 0; i < o.chars.length; i += 1000) { await new Promise((r) => setTimeout(r, 120)); onProgress?.(Math.min(i + 1000, o.chars.length), o.chars.length); }
        db.intel.chars[id] = o.chars.map((c) => ({ ...c }));
        db.intel.snapshots.push({ id, server_id: o.server_id, captured_on: o.captured_on, source: o.source || null, chars: o.chars.length, complete: true, created_by: state.user.id, created_at: new Date().toISOString() });
        return id;
      },
      async intelDeleteSnapshot(id) { db.intel.snapshots = db.intel.snapshots.filter((s) => s.id !== id); delete db.intel.chars[id]; },
      async intelSetClanAlias(serverId, clanId, alias) {
        const a = String(alias || '').trim().slice(0, 30);
        db.intel.aliases = db.intel.aliases.filter((x) => !(x.server_id === serverId && x.clan_id === clanId));
        if (a) db.intel.aliases.push({ id: db.nextId++, server_id: serverId, clan_id: clanId, alias: a });
      },
      async intelSaveAlliance(o) {
        if (!String(o.name || '').trim()) throw new Error('Informe o nome da aliança');
        const row = { name: String(o.name).trim().slice(0, 40), color: o.color || '#c9a04a', note: String(o.note || '').trim().slice(0, 300) || null };
        if (o.id) { Object.assign(db.intel.alliances.find((x) => x.id === o.id) || {}, row); return o.id; }
        const id = db.nextId++;
        db.intel.alliances.push({ id, ...row });
        return id;
      },
      async intelDeleteAlliance(id) {
        db.intel.alliances = db.intel.alliances.filter((x) => x.id !== id);
        db.intel.allianceClans = db.intel.allianceClans.filter((x) => x.alliance_id !== id);
      },
      async intelSetClanAlliance(serverId, clanId, clanName, allianceId) {
        db.intel.allianceClans = db.intel.allianceClans.filter((x) => !(x.server_id === serverId && x.clan_id === clanId));
        if (allianceId) db.intel.allianceClans.push({ id: db.nextId++, alliance_id: allianceId, server_id: serverId, clan_id: clanId, clan_name: clanName || null });
      },
      async opponents() {
        return [...new Set(db.results.slice().sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).map((r) => r.opponent).filter(Boolean))];
      },
      async saveResult(eventId, o) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder registram resultados');
        const ev = db.events.find((e) => e.id === eventId);
        if (!ev || Date.parse(ev.starts_at) > Date.now()) throw new Error('O resultado só pode ser registrado depois que o evento começar');
        const row = cleanResult(o);
        db.results = db.results.filter((r) => r.event_id !== eventId);
        db.results.push({ event_id: eventId, outcome: row.outcome, opponent: row.opponent, score_us: row.score_us, score_them: row.score_them, updated_by: state.user.id, updated_at: new Date().toISOString() });
        db.resultNotes = db.resultNotes.filter((n) => n.event_id !== eventId);
        if (row.notes) db.resultNotes.push({ event_id: eventId, notes: row.notes });
      },
      async deleteResult(eventId) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder alteram resultados');
        db.results = db.results.filter((r) => r.event_id !== eventId);
        db.resultNotes = db.resultNotes.filter((n) => n.event_id !== eventId);
      },
      async notes() { return isOfficer() ? db.notes.filter((n) => !canActAsDemo(n.member_id)).map((n) => ({ ...n })) : []; },
      async addNote(memberId, body) { db.notes.unshift({ id: db.nextId++, member_id: memberId, author_id: state.user.id, body, created_at: new Date().toISOString() }); },
      async deleteNote(id) { db.notes = db.notes.filter((n) => n.id !== id); },
      async warRestrictions() { return isOfficer() ? db.warRestrictions.map((r) => ({ ...r })) : []; },
      async saveWarRestrictions(memberId, rows) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder alteram restrições');
        db.warRestrictions = db.warRestrictions.filter((r) => r.member_id !== memberId)
          .concat(rows.map((r) => ({ member_id: memberId, war_group: r.war_group, reason: r.reason || null, until: r.until || null, created_by: state.user.id, created_at: new Date().toISOString() })));
      },
      async requestWithdrawal(eventId, reason, accountId) {
        const acct = accountId || state.user.id;
        if (!canActAsDemo(acct)) throw new Error('Você não pode responder por esta conta');
        const r = db.rsvps.find((x) => x.event_id === eventId && x.user_id === acct && x.going);
        if (!r) throw new Error('Esta conta não está confirmada neste evento');
        r.withdraw_reason = reason || 'Sem motivo informado';
        r.withdraw_requested_at = new Date().toISOString();
      },
      async cancelWithdrawal(eventId, accountId) {
        const r = db.rsvps.find((x) => x.event_id === eventId && x.user_id === (accountId || state.user.id));
        if (r) { r.withdraw_reason = null; r.withdraw_requested_at = null; }
      },
      // ----- Contas pilotadas (demonstração) -----
      async pilots() {
        return db.pilots.filter((p) => isOfficer() || p.pilot_id === state.user.id || p.account_id === state.user.id).map((p) => ({ ...p }));
      },
      async saveBuild(accountId, build) {
        if (!canActAsDemo(accountId)) throw new Error('Você não pode alterar esta conta');
        Object.assign(profile(accountId), build);
        followProfile(profile(accountId));
      },
      async createPilotedAccount(gameName, b) {
        if (!isMember()) throw new Error('Só membros aprovados podem cadastrar contas pilotadas');
        const id = `m${db.nextId++}`;
        const now = new Date().toISOString();
        db.profiles.push({ id, discord_name: '', game_name: gameName, role: 'pending', managed: true, created_at: now, ...b });
        db.mlog.push({ id: db.mlog.length + 1, user_id: id, from_role: null, to_role: 'pending', changed_by: state.user.id, reason: `Conta pilotada cadastrada por ${displayName(profile(state.user.id))}`, changed_at: now });
        db.pilots.push({ account_id: id, pilot_id: state.user.id, status: 'approved', reason: null, requested_at: now, decided_at: now, decided_by: state.user.id });
        return id;
      },
      async requestPilotAccess(accountId, reason) {
        if (accountId === state.user.id) throw new Error('Esta já é a sua conta');
        if (profile(accountId)?.pilot_only) throw new Error('Esta pessoa está cadastrada só como piloto (não tem conta própria no jogo para ser pilotada)');
        if (db.pilots.some((p) => p.account_id === accountId && p.pilot_id === state.user.id && p.status === 'approved')) throw new Error('Você já pilota esta conta');
        db.pilots = db.pilots.filter((p) => !(p.account_id === accountId && p.pilot_id === state.user.id));
        db.pilots.push({ account_id: accountId, pilot_id: state.user.id, status: 'pending', reason: reason || null, requested_at: new Date().toISOString(), decided_at: null, decided_by: null });
      },
      async decidePilotAccess(accountId, pilotId, approve) {
        if (!(accountId === state.user.id || isOfficer())) throw new Error('Só o dono da conta ou um oficial pode decidir este pedido');
        const row = db.pilots.find((p) => p.account_id === accountId && p.pilot_id === pilotId);
        if (!row) return;
        if (approve) Object.assign(row, { status: 'approved', decided_at: new Date().toISOString(), decided_by: state.user.id });
        else db.pilots = db.pilots.filter((p) => p !== row);
      },
      async removePilot(accountId, pilotId) {
        if (!(accountId === state.user.id || pilotId === state.user.id || isOfficer())) throw new Error('Sem permissão para tirar este piloto');
        db.pilots = db.pilots.filter((p) => !(p.account_id === accountId && p.pilot_id === pilotId));
      },
      async addPilot(accountId, pilotId) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder podem adicionar pilotos');
        if (profile(accountId)?.pilot_only) throw new Error('Esta pessoa está cadastrada só como piloto (não tem conta própria no jogo para ser pilotada)');
        db.pilots = db.pilots.filter((p) => !(p.account_id === accountId && p.pilot_id === pilotId));
        db.pilots.push({ account_id: accountId, pilot_id: pilotId, status: 'approved', reason: null, requested_at: new Date().toISOString(), decided_at: new Date().toISOString(), decided_by: state.user.id });
      },
      async staffSetRsvp(eventId, userId, status) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder podem mudar a resposta de outro membro');
        if (!['going', 'not_going', 'none'].includes(status)) throw new Error('Opção inválida');
        const e = db.events.find((x) => x.id === eventId);
        if (!e) throw new Error('Evento não encontrado');
        if (Date.parse(e.starts_at) < Date.now() - 20 * 60000) throw new Error('Este evento já terminou: use “Registrar presença”');
        const p = profile(userId);
        if (!p || !ACTIVE_ROLES.includes(p.role)) throw new Error('Esta pessoa não está ativa no clã');
        if (p.pilot_only) throw new Error('Esta pessoa é só piloto: mova a conta que ela pilota');
        let r = db.rsvps.find((x) => x.event_id === eventId && x.user_id === userId);
        const from = !r ? 'none' : r.going ? 'going' : 'not_going';
        if (from === status) return;
        const go = status === 'going';
        if (status === 'none') db.rsvps = db.rsvps.filter((x) => x !== r);
        else {
          if (!r) { r = { event_id: eventId, user_id: userId }; db.rsvps.push(r); }
          Object.assign(r, { going: go, discord: null, auto: false, answered_by: state.user.id, withdraw_reason: null, withdraw_requested_at: null }, go ? { ...pick(p, BUILD_KEYS), absence_id: null } : {});
        }
        if (!go) dropSlot(eventId, userId);
        elog(eventId, 'rsvp', null, { user: userId, from, to: status });
      },
      async resolveWithdrawal(eventId, userId, accept) {
        if (!isOfficer()) throw new Error('Sem permissão');
        const r = db.rsvps.find((x) => x.event_id === eventId && x.user_id === userId);
        if (!r) return;
        if (accept) { r.going = false; r.discord = null; dropSlot(eventId, userId); }
        r.withdraw_reason = null; r.withdraw_requested_at = null;
      },
      async updateEvent(id, row) {
        const e = db.events.find((x) => x.id === id);
        const typeChanged = 'type_id' in row && (row.type_id ?? null) !== (e.type_id ?? null);
        logEventUpdate(e, row); Object.assign(e, row);
        // Tipo trocado: a presença automática acompanha (igual ao banco)
        if (typeChanged) {
          db.rsvps = db.rsvps.filter((r) => !(r.event_id === id && r.auto && r.going && db.memberSettings[r.user_id]));
          Object.keys(db.memberSettings).forEach((uid) => applyAutoDemo(uid, [e], true));
        }
      },
      async eventLog(eventId) {
        if (!isOfficer()) return [];
        return db.elog.filter((x) => x.event_id === eventId)
          .sort((a, b) => (Date.parse(b.at) - Date.parse(a.at)) || (b.id - a.id))
          .map((x) => ({ ...x, detail: JSON.parse(JSON.stringify(x.detail)) }));
      },
      async deleteEvent(id) {
        db.events = db.events.filter((e) => e.id !== id);
        db.rsvps = db.rsvps.filter((r) => r.event_id !== id);
        db.slots = db.slots.filter((s) => s.event_id !== id);
        db.attendance = db.attendance.filter((a) => a.event_id !== id);
        db.elog = db.elog.filter((x) => x.event_id !== id);
      },
      async setRsvp(eventId, going, build, accountId) {
        const acct = accountId || state.user.id;
        if (!canActAsDemo(acct)) throw new Error('Você não pode responder por esta conta');
        if (profile(acct)?.pilot_only) throw new Error('Você está cadastrado só como piloto: escolha a conta que você pilota em “Respondendo como”');
        let r = db.rsvps.find((x) => x.event_id === eventId && x.user_id === acct);
        if (!r) { r = { event_id: eventId, user_id: acct }; db.rsvps.push(r); }
        Object.assign(r, { going, answered_by: state.user.id, auto: false }, build || {});
        if (going) r.absence_id = null;
        if (!going) dropSlot(eventId, acct);
      },
      async clearRsvp(eventId, accountId) {
        const acct = accountId || state.user.id;
        db.rsvps = db.rsvps.filter((x) => !(x.event_id === eventId && x.user_id === acct));
        dropSlot(eventId, acct);
      },
      async setRole(userId, role) {
        if (userId === state.user.id) throw new Error('Você não pode alterar o próprio cargo');
        const p = profile(userId);
        db.mlog.push({ id: db.mlog.length + 1, user_id: userId, from_role: p.role, to_role: role, changed_by: state.user.id, reason: null, changed_at: new Date().toISOString() });
        p.role = role;
      },
      async leaderSetBuild(userId, b) {
        if (profile(state.user.id).role !== 'leader') throw new Error('Só o líder pode alterar os atributos de outras contas');
        const p = profile(userId);
        if (!p) throw new Error('Conta não encontrada');
        const changes = {};
        BUILD_KEYS.forEach((k) => { if ((p[k] ?? null) !== (b[k] ?? null)) changes[k] = [p[k] ?? null, b[k] ?? null]; });
        if (!Object.keys(changes).length) return;
        const now = new Date().toISOString();
        db.history.push({ id: db.history.length + 1, user_id: p.id, changed_by: state.user.id, changed_at: now, changes });
        Object.assign(p, pick(b, BUILD_KEYS));
        followProfile(p);
        if (p.id !== state.user.id) db.notices.push({ id: db.notices.length + 1, user_id: p.id, kind: 'build_changed', changes, created_by: state.user.id, created_at: now, seen_at: null });
      },
      async myNotices(ids) { return db.notices.filter((n) => !n.seen_at && ids.includes(n.user_id)).map((n) => ({ ...n })); },
      async ackNotices(ids) { db.notices.filter((n) => ids.includes(n.id) && canActAsDemo(n.user_id)).forEach((n) => { n.seen_at = new Date().toISOString(); }); },
      // Oficiais e líder trocam o nick (nome do personagem); vai para o histórico com quem trocou
      async renameMember(userId, name) {
        const p = profile(userId);
        const me = profile(state.user.id).role;
        const v = String(name || '').trim();
        if (!p) throw new Error('Membro não encontrado');
        if (!v) throw new Error('Escreva o nick');
        if (v.length > 40) throw new Error('O nick pode ter no máximo 40 caracteres');
        if (me !== 'leader' && me !== 'officer') throw new Error('Só oficiais e o líder podem editar o nick dos membros');
        if (me === 'officer' && userId !== state.user.id && !['pending', 'member', 'former'].includes(p.role)) throw new Error('Só o líder pode editar o nick de oficiais e do líder');
        if ((p.game_name || null) !== v) db.history.push({ id: db.history.length + 1, user_id: p.id, changed_by: state.user.id, changed_at: new Date().toISOString(), changes: { game_name: [p.game_name || null, v] } });
        p.game_name = v;
      },
      // Codinome: nome simplificado, só para as buscas (oficiais e líder)
      async setAlias(userId, alias) {
        const p = profile(userId);
        const me = profile(state.user.id).role;
        const v = String(alias || '').trim() || null;
        if (!p) throw new Error('Membro não encontrado');
        if (v && v.length > 40) throw new Error('O codinome pode ter no máximo 40 caracteres');
        if (me !== 'leader' && me !== 'officer') throw new Error('Só oficiais e o líder podem editar o codinome');
        if (me === 'officer' && userId !== state.user.id && !['pending', 'member', 'former'].includes(p.role)) throw new Error('Só o líder pode editar o codinome de oficiais e do líder');
        if ((p.alias || null) !== v) db.history.push({ id: db.history.length + 1, user_id: p.id, changed_by: state.user.id, changed_at: new Date().toISOString(), changes: { alias: [p.alias || null, v] } });
        p.alias = v;
      },
      // Só piloto (oficiais e líder): igual a set_pilot_only do banco
      async setPilotOnly(userId, value) {
        const p = profile(userId);
        const me = profile(state.user.id).role;
        const v = !!value;
        if (me !== 'leader' && me !== 'officer') throw new Error('Só oficiais e o líder podem marcar quem é só piloto');
        if (!p) throw new Error('Membro não encontrado');
        if (userId === state.user.id) throw new Error('Peça a outro oficial ou ao líder para alterar o seu cadastro');
        if (p.managed) throw new Error('Conta sem login é uma conta do jogo: não pode ser só piloto');
        if (me === 'officer' && !['pending', 'member'].includes(p.role)) throw new Error('Só o líder pode alterar o cadastro de oficiais e do líder');
        if (!!p.pilot_only === v) return;
        p.pilot_only = v;
        if (v) { dropOwnFuture(p.id); db.pilots = db.pilots.filter((x) => x.account_id !== p.id); }
        db.history.push({ id: db.history.length + 1, user_id: p.id, changed_by: state.user.id, changed_at: new Date().toISOString(), changes: { pilot_only: [!v, v] } });
      },
      async removeMember(userId, reason, withManaged) {
        const p = profile(userId);
        const me = profile(state.user.id).role;
        if (userId === state.user.id) throw new Error('Você não pode remover a si mesmo');
        if (p.role === 'former') throw new Error('Esta pessoa já é ex-membro');
        if (!(me === 'leader' || (me === 'officer' && ['pending', 'member'].includes(p.role)))) throw new Error('Sem permissão para remover esta pessoa');
        db.mlog.push({ id: db.mlog.length + 1, user_id: userId, from_role: p.role, to_role: 'former', changed_by: state.user.id, reason: reason || null, changed_at: new Date().toISOString() });
        p.role = 'former';
        const future = new Set(db.events.filter((e) => Date.parse(e.starts_at) > Date.now()).map((e) => e.id));
        db.rsvps = db.rsvps.filter((r) => !(r.user_id === userId && future.has(r.event_id)));
        db.slots = db.slots.filter((s) => !(s.user_id === userId && future.has(s.event_id)));
        db.contacts = db.contacts.filter((c) => c.user_id !== userId);
        if (withManaged) {
          // contas sem login que só esta pessoa pilotava saem junto
          db.pilots.filter((x) => x.pilot_id === userId && x.status === 'approved').forEach((x) => {
            const acc = profile(x.account_id);
            const others = db.pilots.some((y) => y.account_id === acc.id && y.pilot_id !== userId && y.status === 'approved');
            if (acc.managed && acc.role !== 'former' && !others) {
              db.mlog.push({ id: db.mlog.length + 1, user_id: acc.id, from_role: acc.role, to_role: 'former', changed_by: state.user.id, reason: 'Removida junto com o piloto', changed_at: new Date().toISOString() });
              acc.role = 'former';
            }
          });
        }
        db.pilots = db.pilots.filter((x) => x.pilot_id !== userId); // quem sai deixa de pilotar
      },
      async requestRejoin() {
        const p = profile(state.user.id);
        if (p.role !== 'former') throw new Error('Você não é ex-membro');
        db.mlog.push({ id: db.mlog.length + 1, user_id: p.id, from_role: 'former', to_role: 'pending', changed_by: p.id, reason: 'Pediu para voltar ao clã', changed_at: new Date().toISOString() });
        p.role = 'pending';
      },
      // Malah News na demonstração: imagens ficam só na memória do navegador
      async news() { return db.news.slice().sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at)).map((n) => ({ ...n })); },
      async latestNewsAt() { return db.news.reduce((m, n) => (!m || n.published_at > m ? n.published_at : m), null); },
      async createNews({ file, title, caption }) {
        if (!isOfficer()) throw new Error('Só oficiais e o líder podem publicar');
        db.news.push({ id: db.nextId++, title, caption: caption || null, image_path: 'demo', image_url: URL.createObjectURL(file), author_id: state.user.id, published_at: new Date().toISOString(), edited_at: null });
      },
      async updateNews(id, fields) { Object.assign(db.news.find((n) => n.id === id), fields, { edited_at: new Date().toISOString() }); },
      async uploadNewsImage(file) { return URL.createObjectURL(file); },
      async createNewsFromPath({ image_path, title, caption }) {
        db.news.push({ id: db.nextId++, title, caption: caption || null, image_path, image_url: image_path, author_id: state.user.id, published_at: new Date().toISOString(), edited_at: null });
      },
      async removeNewsImage() { /* na demonstração a imagem fica só na memória */ },
      // ----- Configurações do líder (na memória) -----
      async perms() { return isOfficer() ? Object.entries(db.perms).map(([perm_key, mode]) => ({ perm_key, mode })) : []; },
      async setPerm(key, mode) { if (!isLeader()) throw new Error('Só o líder altera as configurações'); db.perms[key] = mode; },
      async resetPerms() { if (!isLeader()) throw new Error('Só o líder altera as configurações'); db.perms = {}; },
      async requests() { return db.requests.filter((r) => isLeader() || r.requested_by === state.user.id).map((r) => ({ ...r })); },
      async createRequest(r) {
        if (state.me?.role !== 'officer' || db.perms[r.perm_key] !== 'approval') throw new Error('Esta ação não está marcada para aprovação');
        db.requests.unshift({ id: db.nextId++, ...r, requested_by: state.user.id, requested_at: new Date().toISOString(), status: 'pending', decided_by: null, decided_at: null, note: null });
      },
      async decideRequest(id, status, note, summary) {
        if (!isLeader()) throw new Error('Só o líder decide');
        const r = db.requests.find((x) => x.id === id && x.status === 'pending');
        if (r) Object.assign(r, { status, note: note || null, decided_by: state.user.id, decided_at: new Date().toISOString(), ...(summary ? { summary } : {}) });
      },
      async deleteNews(post) { db.news = db.news.filter((n) => n.id !== post.id); },
      // ----- Tickets (mesmas regras que o banco terá) -----
      async tickets() { return listTickets(); },
      async ticket(id) { return listTickets().find((t) => t.id === id) || null; },
      async uploadTicketImage(file) { return URL.createObjectURL(file); },
      async createTicket({ title, category, anonymous, body, images }) {
        if (!isMember()) throw new Error('Só membros do clã podem abrir tickets');
        const now = new Date().toISOString();
        const t = { id: db.nextId++, title, category, anonymous: !!anonymous, author_id: state.user.id, status: 'open', assigned_to: null, created_at: now };
        db.tickets.push(t);
        db.tmsgs.push({ id: db.nextId++, ticket_id: t.id, author_id: state.user.id, body, internal: false, images: images || [], created_at: now });
        return t.id;
      },
      async postTicketMessage(id, { body, internal, images }) {
        const t = ticketRow(id);
        if (!t) throw new Error('Este ticket não existe mais');
        const mine = t.author_id === state.user.id;
        if (!mine && !isStaffOn(t)) throw new Error('Sem permissão para responder este ticket');
        if (internal && mine) throw new Error('Notas internas são só para quem atende');
        db.tmsgs.push({ id: db.nextId++, ticket_id: id, author_id: state.user.id, body, internal: !!internal, images: images || [], created_at: new Date().toISOString() });
        // Membro escrevendo num ticket resolvido reabre; resposta de quem atende põe "Em andamento"
        if (mine && t.status === 'resolved') tlogStatus(t, 'open');
        if (!mine && !internal && t.status === 'open') tlogStatus(t, 'progress');
      },
      async setTicketStatus(id, status) {
        const t = ticketRow(id);
        if (!t) throw new Error('Este ticket não existe mais');
        const mine = t.author_id === state.user.id;
        if (!mine && !isStaffOn(t)) throw new Error('Sem permissão');
        if (mine && !['open', 'resolved'].includes(status)) throw new Error('Você só pode resolver ou reabrir o seu ticket');
        tlogStatus(t, status);
      },
      async assignTicket(id, userId) {
        const t = ticketRow(id);
        if (!t || !isStaffOn(t)) throw new Error('Sem permissão');
        t.assigned_to = userId || null;
        if (userId && t.status === 'open') tlogStatus(t, 'progress'); // assumiu = Em atendimento
      },
      async revealTicketAuthor(id) {
        if (!isLeader()) throw new Error('Só o líder pode ver o autor de um ticket anônimo');
        return ticketRow(id)?.author_id || null;
      },
      // ----- Recrutamentos (mesmas regras que o banco terá) -----
      async recruitments() { return listRecruits(); },
      async recruitment(id) { return listRecruits().find((r) => r.id === id) || null; },
      async createRecruit(row) {
        if (!isMember()) throw new Error('Só membros do clã podem criar recrutamentos');
        const now = new Date().toISOString();
        // O líder publica direto; os demais passam pela aprovação de um oficial ou do líder
        const direct = isLeader();
        const r = { id: db.nextId++, ...row, created_by: state.user.id, created_at: now, status: direct ? 'open' : 'pending',
          decided_by: direct ? state.user.id : null, decided_at: direct ? now : null, note: null, closed_by: null, closed_at: null };
        db.recruits.push(r);
        return { id: r.id, status: r.status };
      },
      async updateRecruit(id, row) {
        const r = db.recruits.find((x) => x.id === id);
        if (!r) throw new Error('O recrutamento não existe mais');
        if (r.created_by !== state.user.id && !isOfficer()) throw new Error('Só quem criou pode editar');
        const accepted = db.applications.filter((a) => a.recruit_id === id && a.status === 'accepted').length;
        if (row.slots != null && row.slots < accepted) throw new Error(`Já há ${accepted} aceitos; as vagas não podem ser menos que isso`);
        Object.assign(r, row);
        // Recusado e corrigido por quem criou: volta para a fila de aprovação
        if (r.status === 'rejected' && r.created_by === state.user.id) Object.assign(r, { status: 'pending', note: null, decided_by: null, decided_at: null });
      },
      async deleteRecruit(id) {
        const r = db.recruits.find((x) => x.id === id);
        if (r && r.created_by !== state.user.id && !isOfficer()) throw new Error('Só quem criou pode apagar');
        db.recruits = db.recruits.filter((x) => x.id !== id);
        db.applications = db.applications.filter((a) => a.recruit_id !== id);
      },
      async decideRecruit(id, approve, note) {
        const r = db.recruits.find((x) => x.id === id);
        if (!r || r.status !== 'pending') throw new Error('Este recrutamento não está aguardando aprovação');
        if (!isOfficer()) throw new Error('Só oficiais e o líder aprovam recrutamentos');
        if (r.created_by === state.user.id && !isLeader()) throw new Error('Você não pode aprovar o próprio recrutamento');
        Object.assign(r, { status: approve ? 'open' : 'rejected', decided_by: state.user.id, decided_at: new Date().toISOString(), note: approve ? null : (note || null) });
      },
      async closeRecruit(id, reopen = false) {
        const r = db.recruits.find((x) => x.id === id);
        if (!r) throw new Error('O recrutamento não existe mais');
        if (r.created_by !== state.user.id && !isOfficer()) throw new Error('Só quem criou pode encerrar');
        if (reopen) Object.assign(r, { status: 'open', closed_by: null, closed_at: null });
        else Object.assign(r, { status: 'closed', closed_by: state.user.id, closed_at: new Date().toISOString() });
      },
      async applyRecruit(id) {
        const r = db.recruits.find((x) => x.id === id);
        if (!r || r.status !== 'open') throw new Error('Este recrutamento não está aberto');
        if (r.created_by === state.user.id) throw new Error('Você criou este recrutamento');
        db.applications = db.applications.filter((a) => !(a.recruit_id === id && a.user_id === state.user.id));
        db.applications.push({ recruit_id: id, user_id: state.user.id, status: 'applied', applied_at: new Date().toISOString(), decided_at: null });
      },
      async withdrawRecruit(id) { db.applications = db.applications.filter((a) => !(a.recruit_id === id && a.user_id === state.user.id)); },
      async decideApplication(id, userId, status) {
        const r = db.recruits.find((x) => x.id === id);
        if (!r || r.created_by !== state.user.id) throw new Error('Só quem criou o recrutamento escolhe os participantes');
        const a = db.applications.find((x) => x.recruit_id === id && x.user_id === userId);
        if (!a) throw new Error('Esta candidatura não existe mais');
        if (status === 'accepted' && a.status !== 'accepted' && db.applications.filter((x) => x.recruit_id === id && x.status === 'accepted').length >= r.slots) throw new Error('Todas as vagas já foram preenchidas');
        Object.assign(a, { status, decided_at: status === 'applied' ? null : new Date().toISOString() });
      },
      async membershipLog(userId) {
        return db.mlog.filter((h) => (!userId || h.user_id === userId) && (isOfficer() || canActAsDemo(h.user_id)))
          .sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at)).map((h) => ({ ...h }));
      },
      async assign(eventId, userId, team) {
        if (!db.rsvps.some((r) => r.event_id === eventId && r.user_id === userId && r.going)) throw new Error('Este membro não confirmou presença no evento');
        if (db.slots.filter((s) => s.event_id === eventId && s.team === team && s.user_id !== userId).length >= demoTeamSize(eventId)) throw new Error(`O time ${team} já tem ${demoTeamSize(eventId)} membros`);
        dropSlot(eventId, userId);
        db.slots.push({ event_id: eventId, user_id: userId, team });
      },
      async unassign(eventId, userId) { dropSlot(eventId, userId); },
      async removeTeams(eventId, teams) {
        const before = slotsOf(eventId);
        db.slots = db.slots.filter((s) => !(s.event_id === eventId && (!teams || teams.includes(s.team))));
        logRoomDiff(eventId, before, slotsOf(eventId), { auto: false });
      },
      // Mesmas regras da função rename_team do banco
      async renameTeam(eventId, index, name) {
        const e = db.events.find((x) => x.id === eventId);
        if (e.team_format !== 'rito') throw new Error('Só é possível renomear times no formato Outros');
        const clean = String(name || '').trim();
        if (clean.length > TEAM_NAME_MAX) throw new Error(`O nome do time pode ter até ${TEAM_NAME_MAX} caracteres`);
        const oldName = customTeamName(e, index);
        const names = Array.from({ length: RITE_MAX }, (_, i) => e.team_names?.[i] ?? null);
        names[index] = clean || null;
        const next = { ...e, team_names: names };
        const newName = customTeamName(next, index);
        if (teamNames(next).some((t, i) => i !== index && norm(t) === norm(newName))) throw new Error('Já existe um time com esse nome');
        e.team_names = names;
        db.slots.forEach((s) => { if (s.event_id === eventId && s.team === oldName) s.team = newName; });
        if (oldName !== newName) elog(eventId, 'rename', newName, { from: oldName, to: newName });
      },
      async setAvatar(blob, hidden = false) {
        const p = profile(state.user.id);
        p.custom_avatar_url = blob ? URL.createObjectURL(blob) : null;
        p.avatar_hidden = !blob && hidden;
        return p.custom_avatar_url;
      },
      async saveTeams(eventId, slots) {
        const count = {};
        slots.forEach((s) => {
          if (!db.rsvps.some((r) => r.event_id === eventId && r.user_id === s.user_id && r.going)) throw new Error('Um dos membros não confirmou presença no evento');
          count[s.team] = (count[s.team] || 0) + 1;
          if (count[s.team] > demoTeamSize(eventId)) throw new Error(`O time ${s.team} passou de ${demoTeamSize(eventId)} membros`);
        });
        const before = slotsOf(eventId);
        db.slots = db.slots.filter((s) => s.event_id !== eventId).concat(slots.map((s) => ({ event_id: eventId, user_id: s.user_id, team: s.team })));
        logRoomDiff(eventId, before, slotsOf(eventId));
      },
      async saveAttendance(eventId, rows) {
        rows.forEach((r) => {
          db.attendance = db.attendance.filter((a) => !(a.event_id === eventId && a.user_id === r.user_id));
          db.attendance.push({ event_id: eventId, user_id: r.user_id, present: r.present });
        });
      },
    };
  }

  // =====================================================================
  //  Configurações do líder: permissões dos oficiais
  //  Para cada função o líder escolhe: Permitido, Precisa de aprovação ou Bloqueado.
  //  O site esconde/segura as ações e o banco (gatilhos) garante a regra.
  // =====================================================================
  const PERMS = [
    { group: 'Eventos', items: [
      { key: 'event_create', label: 'Criar e repetir eventos', approval: true },
      { key: 'event_edit', label: 'Editar eventos', approval: true },
      { key: 'event_delete', label: 'Apagar eventos', approval: true },
      { key: 'results', label: 'Registrar resultados', desc: 'Vitória ou derrota, clã adversário, placar e observações', approval: true },
    ] },
    { group: 'Times e presença', items: [
      { key: 'teams_build', label: 'Montar e revisar times', desc: 'Formato, sugestão, renomear e salvar os times' },
      { key: 'teams_lock', label: 'Travar e destravar times' },
      { key: 'withdraw_decide', label: 'Decidir pedidos de saída' },
      { key: 'rsvp_manage', label: 'Mover membros entre as listas', desc: 'Na página do evento: passar alguém para Vou, Não vou ou Sem resposta (fica no histórico do evento)' },
      { key: 'attendance', label: 'Registrar presença real' },
    ] },
    { group: 'Membros', items: [
      { key: 'member_approve', label: 'Aprovar novos membros', approval: true },
      { key: 'member_remove', label: 'Remover ou recusar membros', approval: true },
      { key: 'leave_approve', label: 'Aprovar saída do clã', desc: 'Pedidos de membros que querem sair do clã (o de oficiais fica com o líder)', approval: true },
      { key: 'member_rename', label: 'Editar o nick dos membros', desc: 'Trocar o nome do personagem de membros e de quem aguarda aprovação', approval: true },
      { key: 'member_alias', label: 'Editar o codinome dos membros', desc: 'Nome simplificado que não aparece no site e serve só para achar o membro nas buscas', approval: true },
      { key: 'pilots', label: 'Gerenciar pilotos de contas', desc: 'Aprovar pedidos de piloto e adicionar pilotos' },
      { key: 'notes', label: 'Anotações internas', desc: 'Ver e escrever anotações sobre os membros' },
      { key: 'view_phone', label: 'Ver telefones' },
      { key: 'stats', label: 'Ver Estatísticas do clã', desc: 'Só esconde na tela' },
      { key: 'csv', label: 'Exportar lista em CSV', desc: 'Só esconde na tela' },
      { key: 'freq_view', label: 'Ver o painel de Frequência', desc: 'Só esconde na tela' },
    ] },
    { group: 'Estatísticas', items: [
      { key: 'panel_view', label: 'Ver o menu Estatísticas', desc: 'Ícone 📊 ao lado do sininho, com os indicadores por ciclo (só esconde na tela)' },
      { key: 'cycles', label: 'Gerenciar ciclos', desc: 'Cadastrar, editar e apagar os ciclos (Sombras / Imortal)', approval: true },
    ] },
    { group: 'Clãs rivais', items: [
      { key: 'rivals_view', label: 'Ver os clãs rivais', desc: 'Estatísticas dos outros clãs, no menu 📊 (só esconde na tela)' },
      { key: 'rivals_import', label: 'Importar e apagar leituras', desc: 'Enviar a planilha de mapeamento (Scout) e apagar leituras' },
    ] },
    { group: 'Malah News', items: [
      { key: 'news_publish', label: 'Publicar e editar edições', approval: true },
      { key: 'news_delete', label: 'Apagar edições', approval: true },
    ] },
    ...(RECRUIT_ON ? [{ group: 'Recrutamentos', items: [
      { key: 'recruit_approve', label: 'Aprovar recrutamentos', desc: 'Aprovar ou recusar recrutamentos criados pelos membros', approval: true },
      { key: 'recruit_close', label: 'Encerrar recrutamentos', desc: 'Encerrar ou reabrir recrutamentos de outros membros', approval: true },
      { key: 'recruit_edit', label: 'Editar recrutamentos', desc: 'Alterar recrutamentos de outros membros', approval: true },
      { key: 'recruit_delete', label: 'Apagar recrutamentos', desc: 'Apagar recrutamentos de outros membros', approval: true },
    ] }] : []),
    ...(TICKETS_ON ? [{ group: 'Tickets', items: [
      { key: 'ticket_view', label: 'Ver tickets', desc: 'Se bloqueado, o oficial só vê os próprios tickets na Central de Atendimento' },
      { key: 'ticket_reply', label: 'Responder tickets', desc: 'Responder, escrever notas internas e assumir tickets' },
      { key: 'ticket_resolve', label: 'Resolver tickets', desc: 'Mudar o status (Em andamento, Resolvido ou reabrir)' },
      { key: 'ticket_reports', label: 'Ver denúncias', desc: 'Se bloqueado, os tickets de Reclamação / Denúncia ficam só com o líder' },
    ] }] : []),
  ];
  const PERM_BY_KEY = Object.fromEntries(PERMS.flatMap((g) => g.items).map((p) => [p.key, p]));
  const PERM_MODES = [['allow', 'Permitido'], ['approval', 'Precisa de aprovação'], ['deny', 'Bloqueado']];
  // settings: modo de cada função; requests: pedidos que eu posso ver (líder: todos; oficial: os meus)
  const perms = { settings: {}, requests: [], ready: false };
  const isLeader = () => state.me?.role === 'leader';
  const permMode = (key) => perms.settings[key] || 'allow';
  // O oficial (ou o líder) pode ver/usar esta função?
  const can = (key) => isOfficer() && (isLeader() || permMode(key) !== 'deny');
  const pendingRequests = () => perms.requests.filter((r) => r.status === 'pending');
  class PendingApproval extends Error {}

  // Qual permissão cada operação usa, e como descrevê-la para o líder
  const nameOf = (id) => displayName(memberById(id));
  const GATED = {
    createEvents: (raw, rows) => ['event_create', `Criar o evento “${rows[0]?.title}” em ${fmtShortDate(rows[0]?.starts_at)} às ${fmtTime(rows[0]?.starts_at)}${rows.length > 1 ? ` (repetindo por ${rows.length} semanas)` : ''}`],
    updateEvent: async (raw, id, row) => {
      if ('teams_locked' in row) return ['teams_lock'];
      if ('team_format' in row || 'team_count' in row || 'team_names' in row) return ['teams_build'];
      const ev = await raw.event(id);
      if (!ev) throw new Error('O evento não existe mais');
      return ['event_edit', `Editar o evento “${ev.title}”${row.title && row.title !== ev.title ? ` (novo nome: “${row.title}”)` : ''}${row.starts_at && Date.parse(row.starts_at) !== Date.parse(ev.starts_at) ? ` · nova data ${fmtShortDate(row.starts_at)} às ${fmtTime(row.starts_at)}` : ''}`];
    },
    deleteEvent: async (raw, id) => {
      const ev = await raw.event(id);
      if (!ev) throw new Error('O evento não existe mais');
      return ['event_delete', `Apagar o evento “${ev.title}” de ${fmtShortDate(ev.starts_at)}`];
    },
    saveResult: async (raw, id, o) => {
      const ev = await raw.event(id);
      if (!ev) throw new Error('O evento não existe mais');
      const r = cleanResult(o);
      return ['results', `Registrar ${r.outcome === 'win' ? 'vitória' : 'derrota'} no evento “${ev.title}” de ${fmtShortDate(ev.starts_at)}${r.opponent ? ` contra ${r.opponent}` : ''}${scoreText(r) ? ` · placar ${scoreText(r)}` : ''}`];
    },
    deleteResult: async (raw, id) => {
      const ev = await raw.event(id);
      if (!ev) throw new Error('O evento não existe mais');
      return ['results', `Tirar o resultado do evento “${ev.title}” de ${fmtShortDate(ev.starts_at)}`];
    },
    decideLeave: async (raw, id, approve, note) => {
      const l = (await raw.leaves()).find((x) => x.id === id);
      if (!l || l.status !== 'pending') throw new Error('Este pedido já foi decidido');
      return ['leave_approve', `${approve ? 'Aprovar' : 'Recusar'} a saída do clã de ${nameOf(l.user_id)} · motivo: “${l.reason}”${note ? ` · observação: “${note}”` : ''}`];
    },
    saveTeams: () => ['teams_build'],
    saveWarRestrictions: () => ['teams_build'],
    renameTeam: () => ['teams_build'],
    removeTeams: () => ['teams_build'],
    saveAttendance: () => ['attendance'],
    resolveWithdrawal: () => ['withdraw_decide'],
    setRole: (raw, id, role) => (role === 'member' && memberById(id)?.role === 'pending' ? ['member_approve', `Aprovar ${nameOf(id)} como membro do clã`] : null),
    removeMember: (raw, id, reason) => ['member_remove', `${memberById(id)?.role === 'pending' ? 'Recusar a entrada de' : 'Remover do clã'} ${nameOf(id)}${reason ? ` · motivo: “${reason}”` : ''}`],
    saveCycle: (raw, o) => ['cycles', `${o?.id ? 'Editar o' : 'Cadastrar um'} ciclo ${o?.side === 'immortal' ? 'Imortal' : 'das Sombras'} começando em ${String(o?.starts_on || '').split('-').reverse().join('/')}`],
    deleteCycle: () => ['cycles', 'Apagar um ciclo'],
    importRivalScan: (raw, o) => ['rivals_import', `Importar a leitura do clã ${o?.clan_name || ''}`],
    deleteRivalScan: () => ['rivals_import', 'Apagar uma leitura de clã rival'],
    renameMember: (raw, id, name) => (id === state.user.id ? null : ['member_rename', `Trocar o nick de ${nameOf(id)} para “${String(name || '').trim()}”`]),
    setAlias: (raw, id, alias) => (id === state.user.id ? null : ['member_alias', String(alias || '').trim()
      ? `Definir o codinome de ${nameOf(id)} como “${String(alias).trim()}”` : `Apagar o codinome de ${nameOf(id)}`]),
    addNote: () => ['notes'],
    addPilot: () => ['pilots'],
    decidePilotAccess: (raw, acc) => (acc === state.user.id ? null : ['pilots']),
    createNews: (raw, o) => ['news_publish', `Publicar a edição “${o.title}” na Malah News`],
    createNewsFromPath: (raw, o) => ['news_publish', `Publicar a edição “${o.title}” na Malah News`],
    updateNews: (raw, id, f) => ['news_publish', `Editar a edição “${f.title}” da Malah News`],
    deleteNews: (raw, post) => ['news_delete', `Apagar a edição “${post.title}” da Malah News`],
    // Recrutamentos: a permissão só vale quando o oficial mexe no recrutamento de outra pessoa
    decideRecruit: (raw, id, approve, note) => recruitGate(raw, id, 'recruit_approve', (r) => `${approve ? 'Aprovar' : 'Recusar'} o recrutamento “${r.title}” de ${nameOf(r.created_by)}${!approve && note ? ` · motivo: “${note}”` : ''}`),
    closeRecruit: (raw, id, reopen) => recruitGate(raw, id, 'recruit_close', (r) => `${reopen ? 'Reabrir' : 'Encerrar'} o recrutamento “${r.title}” de ${nameOf(r.created_by)}`),
    updateRecruit: (raw, id, row) => recruitGate(raw, id, 'recruit_edit', (r) => `Editar o recrutamento “${r.title}” de ${nameOf(r.created_by)}${row?.title && row.title !== r.title ? ` (novo título: “${row.title}”)` : ''}`),
    deleteRecruit: (raw, id) => recruitGate(raw, id, 'recruit_delete', (r) => `Apagar o recrutamento “${r.title}” de ${nameOf(r.created_by)}`),
    // Tickets: só vale para quem atende (no próprio ticket, o oficial é um membro como os outros)
    postTicketMessage: (raw, id) => ticketGate(raw, id, 'ticket_reply'),
    assignTicket: (raw, id) => ticketGate(raw, id, 'ticket_reply'),
    setTicketStatus: (raw, id) => ticketGate(raw, id, 'ticket_resolve'),
  };
  async function ticketGate(raw, id, key) {
    const t = await raw.ticket(id);
    if (!t) throw new Error('Este ticket não existe mais');
    return t.mine ? null : [key, ''];
  }
  async function recruitGate(raw, id, key, text) {
    const r = await raw.recruitment(id);
    if (!r) throw new Error('O recrutamento não existe mais');
    return r.created_by === state.user.id ? null : [key, text(r)];
  }
  // Para ir para a fila de aprovação, a operação precisa virar dados (JSON)
  const PREPARE = {
    createNews: async (raw, o) => ['createNewsFromPath', [{ image_path: await raw.uploadNewsImage(o.file), title: o.title, caption: o.caption || null }]],
    deleteNews: (raw, post) => ['deleteNews', [{ id: post.id, image_path: post.image_path, title: post.title }]],
  };
  // Ao aprovar, o site só executa operações conhecidas e só com os campos esperados
  const only = (obj, keys) => Object.fromEntries(keys.filter((k) => obj && k in obj).map((k) => [k, obj[k]]));
  const SANITIZE = {
    createEvents: ([rows]) => [(rows || []).slice(0, 12).map((r) => only(r, ['title', 'description', 'type_id', 'rsvp_close_minutes', 'starts_at', 'team_format', 'team_count', 'team_names']))],
    updateEvent: ([id, row]) => [Number(id), only(row, ['title', 'description', 'type_id', 'rsvp_close_minutes', 'starts_at'])],
    deleteEvent: ([id]) => [Number(id)],
    setRole: ([id]) => [String(id), 'member'],
    removeMember: ([id, reason, withManaged]) => [String(id), String(reason || '').slice(0, 300), !!withManaged],
    renameMember: ([id, name]) => [String(id), String(name || '').trim().slice(0, 40)],
    saveCycle: ([o]) => [{ id: o?.id ? Number(o.id) : null, starts_on: String(o?.starts_on || '').slice(0, 10), side: o?.side === 'immortal' ? 'immortal' : 'shadows' }],
    deleteCycle: ([id]) => [Number(id)],
    setAlias: ([id, alias]) => [String(id), String(alias || '').trim().slice(0, 40)],
    createNewsFromPath: ([o]) => [{ image_path: String(o?.image_path || ''), title: String(o?.title || ''), caption: o?.caption ? String(o.caption) : null }],
    updateNews: ([id, f]) => [Number(id), { title: String(f?.title || ''), caption: f?.caption ? String(f.caption) : null }],
    deleteNews: ([p]) => [{ id: Number(p?.id), image_path: String(p?.image_path || ''), title: String(p?.title || '') }],
    decideRecruit: ([id, approve, note]) => [Number(id), !!approve, note ? String(note).slice(0, 300) : null],
    closeRecruit: ([id, reopen]) => [Number(id), !!reopen],
    updateRecruit: ([id, row]) => [Number(id), cleanRecruitRow(row)],
    deleteRecruit: ([id]) => [Number(id)],
    saveResult: ([id, o]) => [Number(id), cleanResult(o)],
    decideLeave: ([id, approve, note]) => [Number(id), !!approve, note ? String(note).slice(0, 300) : null],
    deleteResult: ([id]) => [Number(id)],
  };
  let RAW = null; // operações sem a checagem de permissão (o líder usa ao aprovar)
  function withPermissions(raw) {
    RAW = raw;
    const wrapped = { ...raw };
    Object.entries(GATED).forEach(([name, describe]) => {
      if (!raw[name]) return;
      wrapped[name] = async (...args) => {
        if (!isOfficer() || isLeader()) return raw[name](...args);
        const g = await describe(raw, ...args);
        if (!g) return raw[name](...args);
        const [key, text] = g;
        const mode = permMode(key);
        if (mode === 'deny') throw new Error(`O líder bloqueou esta ação para oficiais (${PERM_BY_KEY[key].label})`);
        if (mode === 'approval' && PERM_BY_KEY[key].approval) {
          const [method, margs] = PREPARE[name] ? await PREPARE[name](raw, ...args) : [name, args];
          await raw.createRequest({ perm_key: key, method, args: JSON.parse(JSON.stringify(margs)), summary: text.slice(0, 500) });
          throw new PendingApproval(text);
        }
        return raw[name](...args);
      };
    });
    return wrapped;
  }
  // Carrega as regras (oficiais e líder). Se o SQL novo ainda não foi rodado, tudo fica "Permitido".
  async function loadPerms() {
    if (!isOfficer()) { perms.settings = {}; perms.requests = []; return; }
    try {
      const [rows, reqs] = await Promise.all([RAW.perms(), RAW.requests()]);
      perms.settings = Object.fromEntries(rows.map((r) => [r.perm_key, r.mode]));
      perms.requests = reqs;
      perms.ready = true;
    } catch (e) {
      console.warn('Configurações do líder indisponíveis (rode o SQL novo no Supabase)', e);
      perms.settings = {}; perms.requests = []; perms.ready = false;
    }
  }
  // O líder confere o pedido de novo (com os dados atuais) antes de executar
  async function checkRequest(r) {
    const san = SANITIZE[r.method];
    if (!san || !GATED[r.method]) throw new Error('Operação desconhecida');
    const args = san(Array.isArray(r.args) ? r.args : []);
    const g = await GATED[r.method](RAW, ...args);
    if (!g || g[0] !== r.perm_key) throw new Error('O pedido não confere mais com a situação atual');
    return { args, text: g[1] };
  }

  // Depois de qualquer ação que muda dados, o sininho recalcula as pendências
  const MUTATES = /^(set|clear|request|cancel|decide|create|update|delete|save|post|assign|close|reopen|apply|withdraw|remove|approve|reject|add|record|mark|reveal|lock|unlock|leave(?!s$)|join|publish)/; // "leaves" só lê os pedidos de saída
  function withBellRefresh(raw) {
    const out = {};
    Object.keys(raw).forEach((k) => {
      out[k] = typeof raw[k] !== 'function' ? raw[k]
        : !MUTATES.test(k) ? raw[k].bind(raw)
        : async (...a) => { const r = await raw[k](...a); refreshBellSoon(); return r; };
    });
    return out;
  }
  const api = withBellRefresh(withPermissions(DEMO ? demoApi() : supabaseApi()));
  if (DEMO) window.__demo = { state, api, actingId: () => actingId(), myAccounts: () => myAccounts() }; // ajuda nos testes (só na demonstração)

  // =====================================================================
  //  Utilidades de interface
  // =====================================================================

  const isMember = () => ['member', 'officer', 'leader'].includes(state.me?.role);
  const isOfficer = () => ['officer', 'leader'].includes(state.me?.role);
  // Quem é "só piloto" não conta como membro: fica fora do rank de força, da frequência, das contagens e das listas dos eventos
  const activeMembers = () => state.members.filter((m) => ACTIVE_ROLES.includes(m.role) && !m.pilot_only);
  // Todos os ativos, inclusive quem é só piloto (para escolher pilotos de uma conta)
  const activePeople = () => state.members.filter((m) => ACTIVE_ROLES.includes(m.role));
  const DEMO_ROLE_LABEL = (r) => (r === 'pilot' ? 'Só piloto' : ROLE_LABEL[r]);

  // ---------- Contas pilotadas ----------
  // state.pilots = vínculos (conta ↔ piloto) que eu posso ver; state.acting = conta que está respondendo agora
  const memberById = (id) => state.members.find((m) => m.id === id);
  const approvedPilotIds = (accountId) => (state.pilots || []).filter((p) => p.account_id === accountId && p.status === 'approved').map((p) => p.pilot_id);
  const pilotedByMe = () => (state.pilots || []).filter((p) => p.pilot_id === state.user?.id && p.status === 'approved').map((p) => p.account_id);
  const canActAs = (id) => id === state.user?.id || pilotedByMe().includes(id);
  // Contas pelas quais posso responder agora: a minha + as contas pilotadas que estão ativas no clã
  const myAccounts = () => [state.me, ...pilotedByMe().map(memberById).filter((m) => m && ACTIVE_ROLES.includes(m.role))].filter(Boolean);
  // Contas pelas quais respondo aos eventos: quem é só piloto responde apenas pelas contas que pilota
  const answerAccounts = () => myAccounts().filter((a) => !(a.id === state.user?.id && state.me?.pilot_only));
  const actingId = () => { const accs = answerAccounts(); return accs.some((a) => a.id === state.acting) ? state.acting : (accs[0]?.id || state.user?.id); };
  const pilotOnlyMe = () => !!state.me?.pilot_only && actingId() === state.user?.id;
  const actingProfile = () => memberById(actingId()) || state.me;
  // Quem controla cada conta: o dono (se tiver login) e os pilotos aprovados
  const controllersOf = (m) => [...(m && !m.managed ? [m.id] : []), ...approvedPilotIds(m?.id)];
  function pilotLabel(m) {
    if (m?.pilot_only) {
      const accs = (state.pilots || []).filter((p) => p.pilot_id === m.id && p.status === 'approved').map((p) => displayName(memberById(p.account_id))).filter(Boolean);
      return `<span class="pilot-tag" title="Cadastro só para responder pelas contas que pilota: não conta como membro">🧑‍✈️ só piloto${accs.length ? ` · pilota ${esc(accs.join(', '))}` : ''}</span>`;
    }
    const names = approvedPilotIds(m.id).map((id) => displayName(memberById(id))).filter(Boolean);
    if (!names.length) return m.managed ? '<span class="pilot-tag warn" title="Esta conta não tem piloto">🧑‍✈️ sem piloto</span>' : '';
    return `<span class="pilot-tag" title="Pode ser respondida por: ${esc(names.join(', '))}">🧑‍✈️ pilotada por ${esc(names.join(', '))}</span>`;
  }
  function setActing(id) {
    state.acting = id;
    try { localStorage.setItem(`acting-${state.user.id}`, id); } catch { /* ignora */ }
  }
  const displayName = (p) => p?.game_name || p?.discord_name || 'Desconhecido';
  const hasBuild = (b) => !!b?.char_class && ATTRS.every((a) => Number.isFinite(b[a.key]));
  const fmtNum = (n) => (Number.isFinite(n) ? n.toLocaleString('pt-BR') : '—');
  const byName = (a, b) => displayName(a).localeCompare(displayName(b), 'pt-BR');

  // Classe/atributos confirmados no evento; se não houver, os do perfil.
  function buildFor(rsvp, profile) { return hasBuild(rsvp) ? pick(rsvp, BUILD_KEYS) : pick(profile, BUILD_KEYS); }

  function avatar(p, cls = '') {
    // Foto enviada pelo site > foto do Discord; "avatar_hidden" = o membro removeu a foto
    const url = p?.avatar_hidden ? null : (p?.custom_avatar_url || p?.avatar_url);
    if (url) return `<img class="avatar ${cls}" src="${esc(url)}" alt="" loading="lazy">`;
    return `<span class="avatar ${cls}" aria-hidden="true">${esc(displayName(p).charAt(0).toUpperCase())}</span>`;
  }
  function classTag(key) {
    const c = CLASS[key];
    return c ? `<span class="cls" style="--c:${c.color}" title="${esc(c.label)}">${esc(c.short)}</span>` : '<span class="cls none" title="Sem classe">?</span>';
  }
  function statsLine(b) {
    return ATTRS.map((a) => `<span title="${esc(a.label)}">${a.short} <b>${fmtNum(b?.[a.key])}</b></span>`).join('');
  }
  const dcIcon = '<span class="dc" title="Vai usar o Discord neste evento">🎧</span>';
  function personLine(p, build, discord, note) {
    const sub = [p.managed ? 'conta sem login' : (p.game_name ? p.discord_name : ''), note].filter(Boolean).join(' · ');
    return `<li>${avatar(p)}<span class="name">${esc(displayName(p))}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${discord ? dcIcon : ''}${build?.char_class ? classTag(build.char_class) : ''}</li>`;
  }

  const fmtTime = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const fmtDay = (iso) => {
    const s = new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  const fmtShortDate = (iso) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const fmtShortWeekday = (iso) => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  const dayKey = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const toLocalInput = (iso) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  function relativeDay(iso) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const d = new Date(iso); d.setHours(0, 0, 0, 0);
    const diff = Math.round((d - today) / 86400000);
    return diff === 0 ? 'Hoje' : diff === 1 ? 'Amanhã' : diff === -1 ? 'Ontem' : null;
  }
  const isOpen = (ev) => Date.parse(ev.starts_at) > Date.now() - STILL_UPCOMING_MS;
  const typeName = (id) => state.types.find((t) => t.id === id)?.name || '';
  // Vagas por time: Torre Amaldiçoada no formato Outros tem 10; o resto, 8
  const teamSize = (ev) => (ev?.team_format === 'rito' && norm(typeName(ev?.type_id)) === 'torre amaldicoada' ? TEAM_SIZE_TOWER : TEAM_SIZE);
  const hasStarted = (ev) => Date.parse(ev.starts_at) <= Date.now();

  // Formato "Outros": o oficial pode renomear cada time (ex.: "Time 1" → "Revenge"). Vazio = nome padrão.
  const customTeamName = (ev, i) => (ev.team_names?.[i] || '').trim() || `Time ${i + 1}`;
  function teamNames(ev) {
    if (ev.team_format === 'guerra') return WAR_GROUPS.flatMap((g) => [1, 2, 3].map((n) => `${g} ${n}`));
    if (ev.team_format === 'rito') return Array.from({ length: ev.team_count || RITE_MAX }, (_, i) => customTeamName(ev, i));
    return [];
  }

  let toastTimer;
  // action (opcional) = { label, run }: um botão no aviso, como "Desfazer"
  function toast(msg, isErr = false, action = null) {
    const t = $('#toast');
    t.textContent = msg;
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
      b.addEventListener('click', () => { clearTimeout(toastTimer); t.className = 'toast'; action.run(); }, { once: true });
      t.append(' ', b);
    }
    t.className = `toast show${isErr ? ' err' : ''}${action ? ' has-act' : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'toast'; }, action ? 8000 : 3500);
  }
  function fail(err) {
    // Ação que precisa do líder: não é erro, foi enviada para aprovação
    if (err instanceof PendingApproval) {
      if (dlg.open) dlg.close();
      toast('⏳ Enviado para aprovação do líder. Acompanhe em “Solicitações”.');
      renderHeader(currentRouteKey());
      return;
    }
    console.error(err);
    const blocked = String(err?.message || '').match(/^O líder não permite esta ação para oficiais \(([a-z_]+)\)/);
    if (blocked) { toast(`O líder bloqueou esta ação para oficiais (${PERM_BY_KEY[blocked[1]]?.label || blocked[1]})`, true); return; }
    toast(err?.message ? `Erro: ${err.message}` : 'Algo deu errado.', true);
  }

  const dlg = $('#dlg');
  const TOUCH = window.matchMedia?.('(pointer: coarse)').matches ?? false; // celular/tablet
  function openDialog(html, onReady) {
    dlg.innerHTML = `<button type="button" class="dlg-x" data-close aria-label="Fechar">✕</button>${html}`;
    if (!dlg.open) dlg.showModal();
    // No celular, não abre o teclado nem o calendário sozinho: o navegador foca o primeiro campo ao abrir
    if (TOUCH && dlg.contains(document.activeElement)) document.activeElement.blur();
    dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dlg.close()));
    onReady?.(dlg);
  }
  function confirmDialog(text, okLabel = 'Confirmar') { return confirmDialogHtml(`<p>${esc(text)}</p>`, okLabel); }
  // Igual ao confirmDialog, com conteúdo HTML já montado (e escapado) por quem chama
  function confirmDialogHtml(html, okLabel = 'Confirmar') {
    return new Promise((resolve) => {
      let answered = false;
      openDialog(`${html}<div class="row end"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="ok">${esc(okLabel)}</button></div>`, (d) => {
        $('#ok', d).addEventListener('click', () => { answered = true; dlg.close(); resolve(true); });
        dlg.addEventListener('close', () => { if (!answered) resolve(false); }, { once: true });
      });
    });
  }
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); return; } catch { /* tenta o jeito antigo abaixo */ }
    // Sem permissão para a área de transferência: copia por um campo de texto temporário
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    if (ok) toast(msg); else toast('Não foi possível copiar', true);
  }

  // Só o líder altera classe e atributos de outras contas (o dono da conta é avisado)
  const canLeaderBuild = (m) => isLeader() && !!m && m.id !== state.user.id && m.role !== 'former';
  // Um só botão "✎ Editar" (perfil e lista de membros): nick, codinome e, só para o líder, classe e atributos
  // Só piloto: oficiais (permissão "Gerenciar pilotos") para membros e quem aguarda aprovação; o líder para todos (menos ele mesmo)
  const canPilotOnly = (m) => !!m && isOfficer() && m.id !== state.user.id && !m.managed && m.role !== 'former'
    && (isLeader() || (can('pilots') && ['pending', 'member'].includes(m.role)));
  const canEditMember = (m) => canRename(m) || canAlias(m) || canLeaderBuild(m) || canPilotOnly(m);
  function openMemberEdit(m, after) {
    const name = esc(displayName(m));
    const rn = canRename(m);
    const al = canAlias(m);
    const lb = canLeaderBuild(m) && !m.pilot_only;
    const po = canPilotOnly(m);
    const who = m.managed ? 'Quem pilota esta conta' : `<b>${name}</b>`;
    openDialog(`
      <form id="me-form" class="stack">
        <h2>Editar · ${name}</h2>
        ${rn ? `<div class="field">
          <label for="me-nick">Nick / nome do personagem</label>
          <input id="me-nick" maxlength="40" required value="${esc(m.game_name || '')}" placeholder="${esc(m.discord_name || 'Nome no jogo')}">
          <small class="muted">Nome que aparece no site${m.discord_name ? ` (Discord: ${esc(m.discord_name)})` : ''}.</small>
        </div>` : ''}
        ${al ? `<div class="field">
          <label for="me-alias">🏷️ Codinome</label>
          <input id="me-alias" maxlength="40" value="${esc(m.alias || '')}" placeholder="Ex.: Lua Azul" autocomplete="off">
          <small class="muted">Nome simplificado só para as buscas (nick com símbolos ou letras chinesas). Não aparece no site.</small>
        </div>` : ''}
        ${po ? `<div class="field">
          <label class="radio"><input type="checkbox" id="me-pilot-only" ${m.pilot_only ? 'checked' : ''}> 🧑‍✈️ <b>Só piloto</b></label>
        </div>` : ''}
        ${lb ? `${buildFields(pick(m, BUILD_KEYS), false)}
          <p class="lb-warn small" style="margin:0">⚠️ Classe e atributos: só o líder altera. Se mudar algum, ${who} recebe o aviso “Seus atributos foram alterados pela liderança, entrar em contato com a staff.”</p>` : ''}
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`, (d) => {
      $('#me-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        const nick = rn ? $('#me-nick', d).value.trim() : null;
        const alias = al ? $('#me-alias', d).value.trim() : null;
        const b = lb ? readBuild(d) : null;
        const poVal = po ? $('#me-pilot-only', d).checked : null;
        if (rn && !nick) { toast('Escreva o nick', true); return; }
        const nickCh = rn && nick !== (m.game_name || '');
        const aliasCh = al && alias !== (m.alias || '');
        const buildCh = lb && BUILD_KEYS.some((k) => (m[k] ?? null) !== (b[k] ?? null));
        const poCh = po && poVal !== !!m.pilot_only;
        if (!nickCh && !aliasCh && !buildCh && !poCh) { dlg.close(); return; }
        submit.disabled = true;
        const done = [];
        try {
          if (nickCh) { await api.renameMember(m.id, nick); m.game_name = nick; done.push('nick'); }
          if (aliasCh) { await api.setAlias(m.id, alias); m.alias = alias || null; done.push('codinome'); }
          if (buildCh) {
            await api.leaderSetBuild(m.id, b);
            const mm = memberById(m.id);
            if (mm) Object.assign(mm, b);
            Object.assign(m, b);
            done.push('atributos');
          }
          if (poCh) {
            await api.setPilotOnly(m.id, poVal);
            const mm = memberById(m.id);
            if (mm) mm.pilot_only = poVal;
            m.pilot_only = poVal;
            done.push('cadastro');
          }
          dlg.close();
          const what = done.length > 1 ? `${done.slice(0, -1).join(', ')} e ${done.at(-1)}` : done[0];
          toast(`${what[0].toUpperCase()}${what.slice(1)} de ${displayName(m)} ${done.length > 1 || done[0] === 'atributos' ? 'salvos' : 'salvo'}.${buildCh ? ` ${m.managed ? 'Quem pilota a conta' : 'O membro'} foi avisado.` : ''}${poCh ? (poVal ? ' Agora é só piloto: não conta como membro.' : ' Voltou a contar como membro.') : ''}`);
          await after?.();
        } catch (err) {
          fail(err); submit.disabled = false;
          if (done.length) await after?.(); // o que já foi salvo aparece na tela
        }
      });
    });
  }

  // Campos de classe e atributos (usados no perfil e na confirmação de presença)
  function buildFields(b, required) {
    const req = required ? 'required' : '';
    return `
      <div class="field">
        <label for="b-class">Classe</label>
        <select id="b-class" ${req}>
          <option value="" disabled hidden ${b?.char_class ? '' : 'selected'}>Selecione sua classe…</option>
          ${CLASSES.map((c) => `<option value="${c.key}" ${b?.char_class === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
        </select>
      </div>
      <div class="attrs">
        ${ATTRS.map((a) => `<div class="field"><label for="b-${a.key}">${a.label}</label>
          <input id="b-${a.key}" type="number" min="0" max="1000000" step="1" inputmode="numeric" ${req} value="${b?.[a.key] ?? ''}"></div>`).join('')}
      </div>`;
  }
  function readBuild(d) {
    const out = { char_class: $('#b-class', d).value || null };
    ATTRS.forEach((a) => { const v = $(`#b-${a.key}`, d).value.trim(); out[a.key] = v === '' ? null : Math.max(0, parseInt(v, 10)); });
    return out;
  }

  // =====================================================================
  //  Cabeçalho
  // =====================================================================

  const main = $('#app');
  const loading = () => { main.innerHTML = '<div class="spinner" aria-label="Carregando"></div>'; };

  let demoBannerOff = false; // demonstração: faixa escondida até recarregar a página (prints)
  function renderHeader(currentKey) {
    $('#clan-name').textContent = CFG.clanName || 'Clã';
    document.title = `${CFG.clanName || 'Clã'} · Eventos`;
    const banner = $('#demo-banner');
    banner.hidden = !DEMO || demoBannerOff;
    if (DEMO && !demoBannerOff) {
      banner.innerHTML = `Modo demonstração: dados fictícios, nada é salvo.${state.me ? `
        <label class="demo-role">Ver como
          <select id="demo-role" class="inline">${['leader', 'officer', 'member', 'pilot', 'former'].map((r) => `<option value="${r}" ${(state.me.pilot_only ? r === 'pilot' : state.me.role === r) ? 'selected' : ''}>${DEMO_ROLE_LABEL(r)}</option>`).join('')}</select>
        </label>` : ''}
        <button type="button" class="demo-x" id="demo-x" title="Esconder esta faixa (para tirar prints). Volta ao recarregar a página." aria-label="Esconder a faixa da demonstração">✕</button>`;
      $('#demo-x').addEventListener('click', () => { demoBannerOff = true; banner.hidden = true; });
      $('#demo-role')?.addEventListener('change', async (e) => {
        await api.demoSetRole(e.target.value);
        await boot();
        toast(`Agora você está vendo o site como ${DEMO_ROLE_LABEL(e.target.value)}`);
      });
    }
    main.classList.toggle('wide', currentKey === 'teams' || currentKey === 'freq' || currentKey === 'intel');

    // Botão flutuante da Central de Atendimento (membros: os meus tickets; liderança: aba Atendimento)
    let fab = $('#help-fab');
    if (!fab) {
      fab = document.createElement('a');
      fab.id = 'help-fab';
      fab.className = 'help-fab';
      fab.innerHTML = '<span class="help-fab-icon" aria-hidden="true">💬</span><span class="help-fab-label">Central de Atendimento</span>';
      document.body.appendChild(fab);
    }
    fab.hidden = !(TICKETS_ON && memberUI()) || currentKey === 'teams';
    fab.href = supportOn() ? '#/atendimento' : '#/tickets';
    fab.title = supportOn() ? 'Central de Atendimento: tickets dos membros' : 'Central de Atendimento: fale com a liderança';
    fab.setAttribute('aria-label', 'Central de Atendimento');
    fab.classList.toggle('active', ['tickets', 'support'].includes(currentKey));
    document.body.classList.toggle('has-fab', !fab.hidden);

    const nav = $('#nav');
    if (memberUI()) {
      const links = [['#/', 'Próximos', 'upcoming'], ['#/passados', 'Passados', 'past'], ['#/news', 'Malah News', 'news'], ['#/patch', 'Patch notes', 'patch']];
      if (RECRUIT_ON) links.push(['#/recrutamentos', 'Recrutamentos', 'recruits']);
      if (isOfficer()) links.push(['#/membros', 'Membros', 'members']);
      if (can('freq_view')) links.push(['#/frequencia', 'Frequência', 'freq']);
      links.push(['#/perfil', 'Meu perfil', 'profile'], ['#/utils', 'Utils', 'utils']);
      if (!isLeader() && isOfficer()) links.push(['#/solicitacoes', 'Solicitações', 'requests']);
      // Os contadores ficam no sininho (ao lado da foto), não no menu
      nav.innerHTML = links.map(([href, label, key]) => `<a href="${href}" class="${currentKey === key ? 'active' : ''}">${label}</a>`).join('');
      // No celular o menu desliza para o lado: deixa a aba atual à vista
      const act = nav.querySelector("a.active");
      if (act && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = act.offsetLeft - (nav.clientWidth - act.offsetWidth) / 2;
    } else nav.innerHTML = '';

    const box = $('#userbox');
    if (state.me) {
      const accounts = memberUI() ? answerAccounts() : [];
      box.innerHTML = `${accounts.length > 1 || (state.me.pilot_only && accounts.length) ? `<label class="acting" title="Escolha a conta do jogo pela qual você está respondendo">
          <span>Respondendo como</span>
          <select id="acting-select" class="inline">${accounts.map((a) => `<option value="${esc(a.id)}" ${a.id === actingId() ? 'selected' : ''}>${esc(displayName(a))}${a.id === state.user.id ? ' (você)' : ' 🧑‍✈️'}</option>`).join('')}</select>
        </label>` : ''}
        ${memberUI() ? '<div class="bell-wrap" id="bell-wrap"></div>' : ''}
        ${memberUI() && (can('panel_view') || can('rivals_view') || isOfficer()) ? `<a class="gear${currentKey === 'panel' || currentKey === 'rivals' || currentKey === 'intel' ? ' active' : ''}" href="${can('panel_view') ? '#/estatisticas' : can('rivals_view') ? '#/rivais' : '#/inteligencia'}" title="Estatísticas" aria-label="Estatísticas"><span aria-hidden="true">📊</span></a>` : ''}
        ${isLeader() ? `<a class="gear${currentKey === 'config' ? ' active' : ''}" href="#/config" title="Configurações" aria-label="Configurações"><span aria-hidden="true">⚙️</span></a>` : ''}
        <button class="who" id="btn-profile" title="Meu perfil">${avatar(state.me)}<span class="label">${esc(displayName(state.me))}</span></button>
        <button class="btn ghost small" id="btn-logout">Sair</button>`;
      $('#acting-select')?.addEventListener('change', (e) => {
        setActing(e.target.value);
        toast(`Agora você está respondendo como ${displayName(actingProfile())}`);
        route();
      });
      $('#btn-profile').addEventListener('click', () => openProfile());
      renderBell();
      $('#btn-logout').addEventListener('click', () => api.signOut().catch(fail));
    } else box.innerHTML = '';
  }

  // =====================================================================
  //  Telas
  // =====================================================================

  // Navegador de dentro de outro app (WhatsApp, Instagram, Discord...): o login do Discord costuma travar
  const UA = navigator.userAgent || '';
  const IN_APP = /WhatsApp|FBAN|FBAV|FB_IAB|Instagram|Discord|Telegram|Line\/|; wv\)/i.test(UA);
  const IS_ANDROID = /Android/i.test(UA);
  const IS_IOS = /iPhone|iPad|iPod/i.test(UA) || (/Macintosh/i.test(UA) && navigator.maxTouchPoints > 1); // iPad novo se apresenta como Mac
  // Voltou do Discord mas o login não terminou neste navegador?
  let loginFailed = false;
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('error') || q.has('error_description')) loginFailed = true;
  } catch { /* ignora */ }
  const EMAIL_ERR = (e) => {
    const m = String(e?.message || e || '');
    if (/signups? not allowed|user not found|not allowed for otp/i.test(m)) return 'Não foi possível entrar com este e-mail. Confira o endereço ou crie uma conta nova.';
    if (/rate|seconds|too many|security purposes/i.test(m)) return 'Aguarde um minuto antes de pedir outro código.';
    if (/expired|invalid|token/i.test(m)) return 'Código inválido ou expirado. Confira ou peça um novo.';
    return m || 'Não foi possível continuar. Tente de novo.';
  };

  function viewLogin() {
    // Saiu da conta: os avisos da conta anterior não ficam na tela de login
    $('#bn-notice')?.remove(); $('#tk-notice')?.remove();
    // Chegou com ?code= e mesmo assim caiu no login: o Discord devolveu para outro navegador
    try { if (new URLSearchParams(location.search).has('code')) loginFailed = true; } catch { /* ignora */ }
    if (loginFailed) {
      try {
        const q = new URLSearchParams(location.search);
        ['code', 'error', 'error_code', 'error_description', 'state'].forEach((k) => q.delete(k));
        const rest = q.toString().replace(/=(&|$)/g, '$1');
        history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
      } catch { /* ignora */ }
    }
    const here = location.origin + location.pathname;
    const chrome = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
    main.innerHTML = `<div class="hero">
      <svg class="emblem hero-emblem" viewBox="0 0 64 64" aria-hidden="true"><use href="#emblem"></use></svg>
      <h1 class="wordmark big">${esc(CFG.clanName || 'Clã')}</h1>
      ${CFG.tagline ? `<p class="tagline">${esc(CFG.tagline)}</p>` : ''}
      <div class="divider" aria-hidden="true"></div>
      ${IN_APP ? `<div class="login-warn">
        <b>⚠️ Você abriu o site dentro de outro aplicativo</b>
        <span>O login com Discord pode travar aqui. Abra o site no navegador do celular${IS_ANDROID ? '' : ' (toque em ⋯ ou no ícone de compartilhar e escolha “Abrir no Safari”)'} ou entre com código por e-mail.</span>
        <div class="row" style="justify-content:center">
          ${IS_ANDROID ? `<a class="btn small primary" href="${esc(chrome)}">Abrir no Chrome</a>` : ''}
          <button class="btn small" id="btn-copy-link" type="button">Copiar link do site</button>
        </div>
      </div>` : ''}
      ${loginFailed ? `<div class="login-warn">
        <b>⚠️ O login com Discord não terminou</b>
        <span>Isso acontece quando o Discord devolve você para um navegador diferente do que começou. Tente de novo pelo Chrome/Safari ou entre com código por e-mail.</span>
      </div>` : ''}
      <p>Entre com sua conta do Discord para ver os eventos da semana e confirmar presença.</p>
      <button class="btn discord" id="btn-login">Entrar com Discord</button>
      <div class="login-alt">
        <button class="linklike" id="btn-email-login" type="button">Problemas com o Discord? <b>Entrar com código por e-mail</b></button>
        <form class="login-email card" id="login-email" hidden novalidate>
          <div class="le-step" data-step="email">
            <label for="le-email">Seu e-mail</label>
            <input id="le-email" type="email" autocomplete="email" inputmode="email" placeholder="voce@exemplo.com">
            <button class="btn primary le-wide" id="le-next" type="submit">Continuar</button>
          </div>
          <div class="le-step" data-step="found" hidden>
            <p class="le-who">Você está entrando como<br><b id="le-name"></b></p>
            <p class="muted small" style="margin:0 0 10px;text-align:center">Vamos enviar um código para <b class="le-to"></b>.</p>
            <div class="row" style="justify-content:center">
              <button class="btn primary" id="le-confirm" type="button">Sim, enviar código</button>
              <button class="btn ghost small" data-le-back type="button">Não sou eu</button>
            </div>
          </div>
          <div class="le-step" data-step="new" hidden>
            <div class="le-info">O e-mail <b class="le-to"></b> não está associado a nenhuma conta do clã.<br>Quer criar uma conta nova? Preencha seu perfil:</div>
            <div class="field">
              <label for="f-game">Nome do personagem</label>
              <input id="f-game" maxlength="40" placeholder="Seu nome no jogo" autocomplete="nickname">
            </div>
            <div class="field">
              <label for="f-phone">Telefone <span class="muted small">(opcional, só oficiais e o líder veem)</span></label>
              <input id="f-phone" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" placeholder="(11) 91234-5678">
            </div>
            ${buildFields(null, false)}
            <p class="muted small" style="margin:4px 0 10px">Sua conta vai aguardar a aprovação de um oficial ou do líder. Você pode completar ou mudar o perfil depois.</p>
            <div class="row" style="justify-content:center">
              <button class="btn primary" id="le-create" type="button">Criar conta e enviar código</button>
              <button class="btn ghost small" data-le-back type="button">Voltar</button>
            </div>
          </div>
          <div class="le-step" data-step="code" hidden>
            <p class="small" style="margin:0 0 8px">Enviamos um código para <b class="le-to"></b>. Confira também o spam.</p>
            <label for="le-code">Código</label>
            <input id="le-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456">
            <div class="row" style="justify-content:center">
              <button class="btn primary" id="le-verify" type="button">Entrar</button>
              <button class="btn ghost small" data-le-back type="button">Trocar e-mail</button>
            </div>
          </div>
          <p class="le-msg small" id="le-msg" hidden></p>
        </form>
      </div>
    </div>`;
    $('#btn-login').addEventListener('click', () => {
      try { sessionStorage.setItem('after-login', location.hash); } catch { /* ignora */ }
      api.signIn().catch(fail);
    });
    $('#btn-copy-link')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(here); toast('Link copiado! Cole no navegador do celular.'); } catch { prompt('Copie o link:', here); }
    });
    const form = $('#login-email');
    const msg = (text, bad = true) => { const m = $('#le-msg'); m.hidden = !text; m.textContent = text || ''; m.classList.toggle('bad', bad); };
    let email = '';
    const FOCUS = { email: '#le-email', new: '#f-game', code: '#le-code' };
    const step = (name) => {
      form.querySelectorAll('.le-step').forEach((s) => { s.hidden = s.dataset.step !== name; });
      form.querySelectorAll('.le-to').forEach((s) => { s.textContent = email; });
      msg('');
      if (FOCUS[name]) $(FOCUS[name]).focus();
    };
    $('#btn-email-login').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) $('#le-email').focus(); });
    // 1) E-mail → procura a conta
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if ($('[data-step="email"]').hidden) return;
      email = $('#le-email').value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg('Digite um e-mail válido.'); return; }
      const b = $('#le-next'); b.disabled = true; msg('');
      try {
        const name = await api.lookupEmail(email);
        if (name) { $('#le-name').textContent = name; step('found'); } else step('new');
      } catch (err) { msg(EMAIL_ERR(err)); } finally { b.disabled = false; }
    });
    const send = async (b, create, name) => {
      b.disabled = true; msg('');
      try {
        try { sessionStorage.setItem('after-login', location.hash); } catch { /* ignora */ }
        await api.sendEmailCode(email, create, name);
        step('code');
      } catch (err) { msg(EMAIL_ERR(err)); } finally { b.disabled = false; }
    };
    // 2a) Conta encontrada → confirma e envia o código
    $('#le-confirm').addEventListener('click', (e) => send(e.currentTarget, false));
    // 2b) Conta nova → perfil preenchido agora, salvo logo depois do primeiro acesso
    $('#le-create').addEventListener('click', (e) => {
      const game = $('#f-game').value.trim();
      if (!game) { msg('Informe o nome do seu personagem.'); $('#f-game').focus(); return; }
      try { sessionStorage.setItem('signup-profile', JSON.stringify({ email, fields: { game_name: game, ...readBuild(form) }, phone: $('#f-phone').value.trim() })); } catch { /* ignora */ }
      send(e.currentTarget, true, game);
    });
    form.querySelectorAll('[data-le-back]').forEach((b) => b.addEventListener('click', () => { $('#le-code').value = ''; step('email'); }));
    const verify = async () => {
      const code = $('#le-code').value.replace(/\D/g, '');
      if (code.length < 6) { msg('Digite o código que chegou no seu e-mail.'); return; }
      const b = $('#le-verify'); b.disabled = true; msg('');
      try { await api.verifyEmailCode(email, code); } catch (err) { msg(EMAIL_ERR(err)); b.disabled = false; }
    };
    $('#le-verify').addEventListener('click', verify);
    $('#le-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); verify(); } });
  }

  function viewPending() {
    main.innerHTML = `<div class="hero">
      <span class="sigil">⏳</span>
      <h1>Aguardando aprovação</h1>
      <p>Olá, <strong>${esc(displayName(state.me))}</strong>! Seu acesso precisa ser aprovado por um oficial ou pelo líder do clã. Enquanto isso, preencha seu perfil com sua classe e atributos.</p>
      <div class="row" style="justify-content:center">
        <button class="btn primary" id="btn-pf">Preencher perfil</button>
        <button class="btn" id="btn-recheck">Verificar de novo</button>
      </div>
    </div>`;
    $('#btn-pf').addEventListener('click', () => openProfile());
    $('#btn-recheck').addEventListener('click', () => boot());
  }

  // Quem foi removido do clã: pode pedir para voltar
  function viewFormer() {
    main.innerHTML = `<div class="hero">
      <span class="sigil">🚪</span>
      <h1>Você não faz mais parte do clã</h1>
      <p>Olá, <strong>${esc(displayName(state.me))}</strong>. Seu acesso ao ${esc(CFG.clanName || 'clã')} foi encerrado.
        Se quiser voltar, envie um pedido: ele aparece para os oficiais em “Aguardando aprovação”.</p>
      <div class="row" style="justify-content:center">
        <button class="btn primary" id="btn-rejoin">Pedir para voltar</button>
        <button class="btn ghost" id="btn-out">Sair</button>
      </div>
    </div>`;
    $('#btn-rejoin').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { await api.requestRejoin(); toast('Pedido enviado! Aguarde a aprovação de um oficial.'); await boot(); } catch (err) { fail(err); e.target.disabled = false; }
    });
    $('#btn-out').addEventListener('click', () => api.signOut().catch(fail));
  }

  // Pediu para sair do clã: mesma tela de ex-membro enquanto a liderança decide
  function viewLeaving() {
    const l = myLeave();
    main.innerHTML = `<div class="hero">
      <span class="sigil">🚪</span>
      <h1>Você pediu para sair do clã</h1>
      <p>Olá, <strong>${esc(displayName(state.me))}</strong>. Seu pedido foi enviado em ${new Date(l.requested_at).toLocaleDateString('pt-BR')} e está com a liderança.
        Você não tem mais acesso ao site do ${esc(CFG.clanName || 'clã')}.</p>
      <div class="row" style="justify-content:center">
        <button class="btn" id="btn-leave-undo">Desistir do pedido</button>
        <button class="btn ghost" id="btn-out">Sair</button>
      </div>
    </div>`;
    $('#btn-leave-undo').addEventListener('click', async (e) => {
      if (!(await confirmDialog('Desistir do pedido e continuar no clã?', 'Desistir do pedido'))) return;
      e.target.disabled = true;
      try { await api.cancelLeave(l.id); toast('Pedido cancelado. Bem-vindo de volta!'); await loadLeaves(); await route(); } catch (err) { fail(err); e.target.disabled = false; }
    });
    $('#btn-out').addEventListener('click', () => api.signOut().catch(fail));
  }

  // Descrição de uma mudança de cargo no histórico do clã
  function roleChangeLabel(h) {
    const f = h.from_role; const t = h.to_role;
    if (!f) return t === 'pending' ? 'Entrou no site (aguardando aprovação)' : `Registro inicial: ${ROLE_LABEL[t] || t}`;
    if (t === 'former') return f === 'pending' ? 'Pedido de entrada recusado' : /^Pediu para sair do clã/.test(h.reason || '') ? 'Saiu do clã (pedido aprovado)' : 'Removido do clã';
    if (f === 'former' && t === 'pending') return 'Pediu para voltar ao clã';
    if (f === 'former') return `Readmitido como ${ROLE_LABEL[t] || t}`;
    if (f === 'pending' && t === 'member') return 'Aprovado no clã';
    const rank = { member: 1, officer: 2, leader: 3 };
    if (rank[f] && rank[t]) return rank[t] > rank[f] ? `Promovido a ${ROLE_LABEL[t]}` : `Passou a ${ROLE_LABEL[t]}`;
    return `Cargo: ${ROLE_LABEL[f] || f} → ${ROLE_LABEL[t] || t}`;
  }

  function membershipCard(entries, members) {
    const byId = Object.fromEntries(members.map((m) => [m.id, m]));
    const auto = /^(Primeiro acesso|Registro inicial)/;
    const items = entries.map((h) => `<div class="hist-item${h.to_role === 'former' ? ' out' : ''}">
        <div class="hist-date">${new Date(h.changed_at).toLocaleDateString('pt-BR')} · ${fmtTime(h.changed_at)}</div>
        <div>${esc(roleChangeLabel(h))}${h.changed_by && byId[h.changed_by] && h.changed_by !== h.user_id ? ` <span class="muted small">por ${esc(displayName(byId[h.changed_by]))}</span>` : ''}</div>
        ${h.reason && !auto.test(h.reason) ? `<div class="muted small">“${esc(h.reason)}”</div>` : ''}
      </div>`).join('');
    return `<div class="card member-log"><h2>🛡 Histórico no clã</h2><div class="hist">${items || '<p class="muted">Nenhum registro.</p>'}</div></div>`;
  }

  // Remover do clã (ou recusar quem está aguardando aprovação)
  function openRemoveDialog(m, after) {
    const reject = m.role === 'pending';
    const name = esc(displayName(m));
    // Contas sem login em que esta pessoa é o único piloto
    const soloManaged = (state.pilots || []).filter((p) => p.pilot_id === m.id && p.status === 'approved')
      .map((p) => memberById(p.account_id))
      .filter((a) => a && a.managed && a.role !== 'former' && approvedPilotIds(a.id).length === 1);
    openDialog(`
      <form id="rm-form" class="stack">
        <h2>${reject ? 'Recusar entrada' : 'Remover do clã'}</h2>
        <p class="small" style="margin:0">${reject ? `<b>${name}</b> sai da lista de aprovação` : `<b>${name}</b> perde o acesso ao site e vai para a lista de <b>Ex-membros</b>`}.
          O histórico (presenças, alterações e anotações) é mantido. Se a pessoa entrar de novo no site, poderá pedir para voltar.</p>
        ${reject ? '' : '<p class="muted small" style="margin:0">As respostas e vagas em times de eventos futuros são apagadas, e o telefone é descartado.</p>'}
        ${soloManaged.length ? `<label class="radio"><input type="checkbox" id="rm-managed" checked>
          Remover também as contas sem login que só ${name} pilota: <b>${soloManaged.map((a) => esc(displayName(a))).join(', ')}</b></label>` : ''}
        <div class="field">
          <label for="rm-reason">Motivo <span class="muted small">(opcional, fica no histórico)</span></label>
          <textarea id="rm-reason" maxlength="300" placeholder="Ex.: conta de teste, inativo há 2 meses…"></textarea>
        </div>
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">${reject ? 'Recusar' : 'Remover do clã'}</button>
        </div>
      </form>`, (d) => {
      $('#rm-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try {
          await api.removeMember(m.id, $('#rm-reason', d).value.trim(), !!$('#rm-managed', d)?.checked);
          dlg.close();
          toast(reject ? 'Pedido recusado' : `${displayName(m)} foi removido do clã`);
          await after();
        } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  function counts(ev) {
    const yes = ev.rsvps.filter((r) => r.going).length;
    const no = ev.rsvps.filter((r) => !r.going).length;
    const total = activeMembers().length;
    const responded = new Set(ev.rsvps.map((r) => r.user_id));
    const pending = activeMembers().filter((m) => !responded.has(m.id)).length;
    return { yes, no, pending, total };
  }
  // Resposta e time da conta que está respondendo agora (a própria ou uma conta pilotada)
  const myRsvp = (ev) => ev.rsvps.find((r) => r.user_id === actingId());
  const myTeam = (ev) => ev.team_slots?.find((s) => s.user_id === actingId())?.team;

  // Prazo de resposta e times travados
  const rsvpDeadline = (ev) => (ev.rsvp_close_minutes == null ? null : new Date(Date.parse(ev.starts_at) - ev.rsvp_close_minutes * 60000));
  const rsvpOpen = (ev) => { const d = rsvpDeadline(ev); return isOpen(ev) && (!d || Date.now() < d.getTime()); };
  const lockedForMe = (ev) => !!ev.teams_locked && !!myTeam(ev);
  const canChangeRsvp = (ev) => isOfficer() || (rsvpOpen(ev) && !lockedForMe(ev));
  const fmtDeadline = (d) => `${fmtShortWeekday(d.toISOString())} ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${fmtTime(d.toISOString())}`;
  function deadlineTag(ev) {
    const d = rsvpDeadline(ev);
    if (!d || !isOpen(ev)) return '';
    return rsvpOpen(ev)
      ? `<span class="deadline" title="Prazo para responder">⏳ Responda até ${esc(fmtDeadline(d))}</span>`
      : '<span class="deadline closed">⛔ Respostas encerradas</span>';
  }

  function rsvpButtons(ev) {
    // Só piloto sem conta pilotada aprovada: não responde com a própria conta
    if (pilotOnlyMe()) return '<div class="rsvp-locked"><span class="muted small">🧑‍✈️ Só piloto: responda pela conta que você pilota (peça acesso em Meu perfil)</span></div>';
    const html = rsvpButtonsRaw(ev);
    const mine = myRsvp(ev);
    // aviso dentro do mesmo bloco dos botões
    return mine && !mine.going && mine.absence_id
      ? html.replace(/<\/div>\s*$/, '<div class="abs-note" title="Você pode trocar para “Vou” se for participar">✈️ Ausência programada</div></div>') : html;
  }
  function rsvpButtonsRaw(ev) {
    const mine = myRsvp(ev);
    if (!canChangeRsvp(ev)) {
      // "Respostas encerradas" já aparece no aviso do prazo: não repete aqui
      const why = !rsvpOpen(ev) ? (rsvpDeadline(ev) ? '' : 'Respostas encerradas') : '🔒 Times travados';
      const sep = why ? ' · ' : '';
      if (mine?.going) {
        return mine.withdraw_requested_at
          ? `<div class="rsvp-locked"><span class="c-gold small">⏳ Pedido de saída enviado</span>
              <button class="btn small ghost" data-cancel-wd="${ev.id}">Cancelar pedido</button></div>`
          : `<div class="rsvp-locked"><span class="c-yes small">✔ Você vai${sep}${why}</span>
              <button class="btn small ghost danger" data-withdraw="${ev.id}">Não vou poder ir…</button></div>`;
      }
      return `<div class="rsvp-locked"><span class="muted small">${mine ? '✖ Não vou' : 'Sem resposta'}${sep}${why}</span></div>`;
    }
    const a = mine?.going;
    return `<div class="actions">
      <button class="btn small yes ${a === true ? 'on' : ''}" data-rsvp="${ev.id}" data-going="1" aria-pressed="${a === true}" title="${a === true ? 'Ver ou corrigir classe e atributos' : 'Confirmar presença'}">✔ Vou</button>
      <button class="btn small no ${a === false ? 'on' : ''}" data-rsvp="${ev.id}" data-going="0" aria-pressed="${a === false}">✖ Não vou</button>
    </div>`;
  }

  // Página do evento: faixa "Sua resposta" com o estado em palavras e os dois botões grandes
  function rsvpStrip(ev) {
    const mine = myRsvp(ev);
    const team = myTeam(ev);
    const d = rsvpDeadline(ev);
    const other = actingId() !== state.user?.id ? displayName(memberById(actingId())) : '';
    let title = 'Sua resposta';
    let detail = '';
    let cls = '';
    if (!pilotOnlyMe() && canChangeRsvp(ev)) {
      if (!mine) {
        title = other ? `${other} ainda não respondeu` : 'Você ainda não respondeu';
        detail = d && rsvpOpen(ev) ? `Responda até ${fmtDeadline(d)}` : '';
        cls = 'todo';
      } else if (mine.going) {
        title = other ? `${other} vai` : 'Você vai';
        detail = team ? `Time ${team}` : 'Ainda sem time';
        cls = 'yes';
      } else {
        title = other ? `${other} não vai` : 'Você não vai';
        detail = 'Mudou de ideia? Toque em “Vou”.';
        cls = 'no';
      }
    }
    return `<section class="rsvp-strip ${cls}" aria-labelledby="rsvp-h">
      <div class="rsvp-state"><h2 id="rsvp-h">${esc(title)}</h2>${detail ? `<span class="small">${esc(detail)}</span>` : ''}</div>
      ${rsvpButtons(ev)}
    </section>`;
  }

  // Selo do resultado na lista de eventos
  function resultBadge(r) {
    const win = r.outcome === 'win';
    const sc = scoreText(r);
    return `<div class="res-line ${win ? 'win' : 'loss'}">${win ? '🏆' : '💀'} <b>${win ? 'Vitória' : 'Derrota'}</b>${r.opponent ? ` contra <b>${esc(r.opponent)}</b>` : ''}${sc ? ` <span class="res-sc">${sc}</span>` : ''}</div>`;
  }
  // Evento passado (oficiais): quem foi de fato, pela presença registrada; sem registro, quantos confirmaram
  function pastCounts(ev) {
    const att = ev.attendance || [];
    if (!att.length) {
      const yes = ev.rsvps.filter((r) => r.going).length;
      return `<div class="counts"><span class="c-yes">✔ ${yes} ${yes === 1 ? 'confirmou' : 'confirmaram'}</span><span class="muted">presença ainda não registrada</span></div>`;
    }
    const present = att.filter((a) => a.present).length;
    const noShow = ev.rsvps.filter((r) => r.going && !att.some((a) => a.user_id === r.user_id && a.present)).length;
    return `<div class="counts"><span class="c-yes">✔ ${present} ${present === 1 ? 'foi' : 'foram'}</span>${noShow ? `<span class="c-no">✖ ${noShow} ${noShow === 1 ? 'confirmou e faltou' : 'confirmaram e faltaram'}</span>` : ''}</div>`;
  }
  // Evento passado: a participação da conta que está respondendo (a própria ou a pilotada)
  function pastMine(ev) {
    const id = actingId();
    const acct = memberById(id);
    if (acct?.created_at && Date.parse(acct.created_at) > Date.parse(ev.starts_at)) return '';
    const who = id !== state.user?.id ? displayName(acct) : '';
    const say = (you, them) => (who ? them.replace('{n}', who) : you);
    const r = myRsvp(ev);
    const a = (ev.attendance || []).find((x) => x.user_id === id);
    let cls = 'muted';
    let txt;
    if (a) {
      if (a.present) { cls = 'c-yes'; txt = say('✔ Você compareceu', '✔ {n} compareceu'); }
      else if (r?.going) { cls = 'c-no'; txt = say('✖ Você faltou (tinha confirmado)', '✖ {n} faltou (tinha confirmado)'); }
      else txt = say('Você não foi', '{n} não foi');
    } else if (r?.going) txt = say('Você confirmou presença', '{n} confirmou presença');
    else if (r) txt = say('Você avisou que não ia', '{n} avisou que não ia');
    else txt = say('Você não respondeu', '{n} não respondeu');
    return `<div class="past-mine ${cls}">${esc(txt)}</div>`;
  }
  function eventCard(ev) {
    const c = counts(ev);
    const rel = relativeDay(ev.starts_at);
    const live = hasStarted(ev) && isOpen(ev);
    const past = !isOpen(ev);
    const pct = (n) => (c.total ? (100 * n) / c.total : 0);
    const team = myTeam(ev);
    const needsAttendance = can('attendance') && hasStarted(ev) && !ev.attendance?.length;
    // Evento passado: o título é o único link para o detalhe; sem resultado carregado (falha), não oferece registrar
    const resultBtn = can('results') && hasStarted(ev) && ev.result !== undefined
      ? `<button class="btn small ghost" type="button" data-result="${ev.id}">${ev.result ? '✏️ Editar resultado' : '🏆 Registrar resultado'}</button>` : '';
    const foot = past
      ? `<a class="btn small ghost" href="#/evento/${ev.id}">🔎 <span class="lg-only">Detalhar evento</span><span class="sm-only">Detalhes</span></a>${needsAttendance ? `<a class="btn small primary" href="#/evento/${ev.id}">📋 Registrar presença</a>` : ''}${resultBtn}`
      : `<a class="btn small ghost" href="#/evento/${ev.id}">🔎 <span class="lg-only">Detalhar evento</span><span class="sm-only">Detalhes</span></a>${calBtn(ev)}${accsBtn(ev)}${resultBtn}`;
    return `<div class="card event${past ? ' past' : ''}">
      <div class="time">${fmtTime(ev.starts_at)}<small>${esc(fmtShortWeekday(ev.starts_at))}</small></div>
      <div>
        <a class="title" href="#/evento/${ev.id}">${esc(ev.title)}</a>
        ${live ? '<span class="badge">Agora</span>' : rel === 'Hoje' ? '<span class="badge gold">Hoje</span>' : ''}
        ${team ? `<span class="badge teamtag">Seu time: ${esc(team)}</span>` : ''}
        ${ev.teams_locked && isOpen(ev) ? '<span class="badge lock" title="Times travados">🔒 Times travados</span>' : ''}
        ${isOfficer() && ev.rsvps.some((r) => r.going && r.withdraw_requested_at) ? `<span class="badge warn">⚠ ${ev.rsvps.filter((r) => r.going && r.withdraw_requested_at).length} pedido(s) de saída</span>` : ''}
        ${deadlineTag(ev) ? `<div>${deadlineTag(ev)}</div>` : ''}
        ${needsAttendance && !past ? '<span class="badge warn">Registrar presença</span>' : ''}
        ${ev.result ? resultBadge(ev.result) : ''}
        ${past ? pastMine(ev) : ''}
        ${ev.description ? `<div class="desc">${esc(ev.description)}</div>` : ''}
        ${!isOfficer() ? '' : past ? pastCounts(ev) : `<div class="counts"><span class="c-yes">✔ ${c.yes} vão</span><span class="c-no">✖ ${c.no} não vão</span><span class="muted">${c.pending} sem resposta</span></div>
        <div class="bar"><span class="y" style="width:${pct(c.yes)}%"></span><span class="n" style="width:${pct(c.no)}%"></span></div>`}
        ${foot ? `<div class="ev-foot">${foot}</div>` : ''}
      </div>
      ${isOpen(ev) ? rsvpButtons(ev) : ''}
    </div>`;
  }

  // Confirmação de presença: o membro confirma (ou corrige) classe e atributos
  function openRsvpDialog(ev, after) {
    const mine = myRsvp(ev);
    const already = mine?.going === true;
    const acct = actingProfile();
    const piloting = acct.id !== state.user.id;
    const initial = already && hasBuild(mine) ? pick(mine, BUILD_KEYS) : pick(acct, BUILD_KEYS);
    // Discord: se já respondeu, mantém; senão, sugere a última escolha feita neste navegador
    let dcInit = already ? (mine?.discord ?? null) : null;
    if (dcInit === null) { try { const v = localStorage.getItem('last-discord'); dcInit = v === null ? null : v === '1'; } catch { /* ignora */ } }
    openDialog(`
      <form id="rsvp-form" class="stack">
        <h2>${already ? 'Sua presença está confirmada' : 'Confirmar presença'}</h2>
        <p class="muted" style="margin:0">${esc(ev.title)} · ${esc(fmtDay(ev.starts_at))} às ${fmtTime(ev.starts_at)}</p>
        ${piloting ? `<p class="piloting-note">🧑‍✈️ Respondendo pela conta <b>${esc(displayName(acct))}</b></p>` : ''}
        <p style="margin:0">Confira ${piloting ? 'a classe e os atributos desta conta' : 'sua classe e seus atributos'} para este evento. Se algo mudou, corrija aqui (o perfil da conta também será atualizado).</p>
        ${buildFields(initial, true)}
        <fieldset class="discord-q">
          <legend>Vai usar o Discord neste evento?</legend>
          <label class="radio"><input type="radio" name="discord" value="1" required ${dcInit === true ? 'checked' : ''}> 🎧 Sim, vou estar no Discord</label>
          <label class="radio"><input type="radio" name="discord" value="0" ${dcInit === false ? 'checked' : ''}> Não vou usar o Discord</label>
        </fieldset>
        <div class="row end">
          ${already ? '<button type="button" class="btn ghost danger" id="btn-unrsvp">Remover presença</button><span class="spacer"></span>' : ''}
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">${already ? 'Salvar' : '✔ Confirmar presença'}</button>
        </div>
      </form>`, (d) => {
      $('#rsvp-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        const build = readBuild(d);
        const discord = d.querySelector('input[name="discord"]:checked')?.value === '1';
        try { localStorage.setItem('last-discord', discord ? '1' : '0'); } catch { /* ignora */ }
        submit.disabled = true;
        try {
          await api.saveBuild(acct.id, build);
          await api.setRsvp(ev.id, true, { ...build, discord }, acct.id);
          if (!piloting) Object.assign(state.me, build);
          const m = memberById(acct.id);
          if (m) Object.assign(m, build);
          dlg.close();
          toast(already ? 'Dados atualizados' : 'Presença confirmada!');
          await after();
        } catch (err) { fail(err); submit.disabled = false; }
      });
      $('#btn-unrsvp', d)?.addEventListener('click', async () => {
        const team = myTeam(ev);
        if (team && !(await confirmDialog(`Você está no time ${team}. Ao remover a presença, você sai do time. Continuar?`, 'Remover'))) return;
        dlg.close();
        try { await api.clearRsvp(ev.id, actingId()); toast('Presença removida'); await after(); } catch (err) { fail(err); }
      });
    });
  }

  // Pedido de saída: quando o membro não pode mais mudar a resposta sozinho
  function openWithdrawDialog(ev, after) {
    const team = myTeam(ev);
    openDialog(`
      <form id="wd-form" class="stack">
        <h2>Não vou poder ir</h2>
        <p class="muted" style="margin:0">${esc(ev.title)} · ${esc(fmtDay(ev.starts_at))} às ${fmtTime(ev.starts_at)}</p>
        <p class="small" style="margin:0">${!rsvpOpen(ev) ? 'O prazo de resposta já encerrou' : 'Os times já foram travados'}${team ? ` e você está no time <b>${esc(team)}</b>` : ''}.
          Seu pedido vai para os oficiais, que decidem se aceitam a saída.</p>
        <div class="field">
          <label for="wd-reason">Motivo <span class="muted small">(ajuda o oficial a reorganizar)</span></label>
          <textarea id="wd-reason" maxlength="300" placeholder="Ex.: surgiu um compromisso, internet caiu…"></textarea>
        </div>
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Enviar pedido</button>
        </div>
      </form>`, (d) => {
      $('#wd-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try {
          await api.requestWithdrawal(ev.id, $('#wd-reason', d).value.trim(), actingId());
          dlg.close();
          toast('Pedido enviado aos oficiais');
          await after();
        } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  // ---------- Minhas contas: responder de uma vez por todas as contas que a pessoa pilota ----------
  const accRsvp = (ev, id) => ev.rsvps.find((r) => r.user_id === id);
  const accTeam = (ev, id) => ev.team_slots?.find((s) => s.user_id === id)?.team;
  const accCanChange = (ev, id) => isOfficer() || (rsvpOpen(ev) && !(ev.teams_locked && accTeam(ev, id)));
  function accsBtn(ev) {
    const accs = answerAccounts();
    if (accs.length < 2 || !isOpen(ev)) return '';
    const done = accs.filter((a) => accRsvp(ev, a.id)).length;
    return ` <button class="btn small ghost" type="button" data-accs="${ev.id}" title="Responder por todas as contas que você pilota">👥 Minhas contas <span class="accs-n">${done}/${accs.length}</span></button>`;
  }
  function openAccountsDialog(evId, after) {
    let changed = false;
    let armed = null; // conta que está em um time: o "Não vou" pede um segundo clique
    let dc = false;
    try { dc = localStorage.getItem('last-discord') === '1'; } catch { /* ignora */ }
    const draw = async () => {
      const ev = await api.event(evId);
      if (!ev) { dlg.close(); return; }
      const accs = answerAccounts();
      const ready = (a) => accCanChange(ev, a.id) && !accRsvp(ev, a.id)?.going && hasBuild(a);
      const pendingGo = accs.filter(ready).length;
      const rows = accs.map((a) => {
        const r = accRsvp(ev, a.id);
        const team = accTeam(ev, a.id);
        const st = r?.going ? '<span class="c-yes">✔ vai</span>'
          : r ? `<span class="c-no">✖ não vai</span>${r.absence_id ? ' <span class="muted small">✈️ ausência</span>' : ''}`
            : '<span class="muted">sem resposta</span>';
        const id = esc(a.id);
        const btns = !accCanChange(ev, a.id)
          ? `<span class="muted small">${!rsvpOpen(ev) ? 'Respostas encerradas' : '🔒 Times travados'}</span>`
          : `<button class="btn small yes ${r?.going ? 'on' : ''}" data-acc-go="${id}" ${r?.going || !hasBuild(a) ? 'disabled' : ''}
               title="${hasBuild(a) ? 'Confirmar presença com a classe e os atributos do perfil' : 'Esta conta está sem classe ou atributos: complete o perfil dela'}">✔ Vou</button>
             <button class="btn small no ${r && !r.going ? 'on' : ''}" data-acc-no="${id}" ${r && !r.going ? 'disabled' : ''}>${armed === a.id ? `Sair do ${esc(team)}?` : '✖ Não vou'}</button>`;
        return `<li class="acc-row">
          <div class="acc-who"><b>${esc(displayName(a))}</b>${a.id === state.user.id ? ' <span class="muted small">(você)</span>' : ''}
            ${team ? ` <span class="badge teamtag">${esc(team)}</span>` : ''}
            <div class="small">${st}${!hasBuild(a) ? ' <span class="c-gold small">· sem classe no perfil</span>' : ''}</div></div>
          <div class="acc-btns">${btns}</div>
        </li>`;
      }).join('');
      openDialog(`
        <div class="stack accs-dlg">
          <h2>👥 Minhas contas</h2>
          <p class="muted" style="margin:0">${esc(ev.title)} · ${esc(fmtDay(ev.starts_at))} às ${fmtTime(ev.starts_at)}</p>
          <div class="row accs-top">
            <label class="check"><input type="checkbox" id="acc-dc" ${dc ? 'checked' : ''}> 🎧 Vou estar no Discord</label>
            <span class="spacer"></span>
            <button class="btn small primary" type="button" id="acc-all" ${pendingGo ? '' : 'disabled'}>✔ Todas vão${pendingGo ? ` (${pendingGo})` : ''}</button>
          </div>
          <ul class="accs-list">${rows}</ul>
          <p class="muted small" style="margin:0">“Vou” usa a classe e os atributos salvos no perfil de cada conta. Para corrigir, escolha a conta em “Respondendo como”.</p>
          <div class="row end"><button type="button" class="btn ghost" data-close>Fechar</button></div>
        </div>`, (d) => {
        $('#acc-dc', d).addEventListener('change', (e) => {
          dc = e.target.checked;
          try { localStorage.setItem('last-discord', dc ? '1' : '0'); } catch { /* ignora */ }
        });
        const run = async (fn, msg) => {
          d.querySelectorAll('.accs-dlg button').forEach((x) => { x.disabled = true; });
          try { await fn(); changed = true; if (msg) toast(msg); } catch (err) { fail(err); }
          await draw();
        };
        const goRow = (a) => api.setRsvp(evId, true, { ...pick(a, BUILD_KEYS), discord: dc }, a.id);
        $('#acc-all', d).addEventListener('click', () => run(async () => {
          for (const a of accs.filter(ready)) await goRow(a);
        }, `Presença confirmada em ${pendingGo} conta${pendingGo === 1 ? '' : 's'}`));
        d.querySelectorAll('[data-acc-go]').forEach((b) => b.addEventListener('click', () => {
          const a = accs.find((x) => x.id === b.dataset.accGo);
          armed = null;
          if (a) run(() => goRow(a), `${displayName(a)}: presença confirmada`);
        }));
        d.querySelectorAll('[data-acc-no]').forEach((b) => b.addEventListener('click', () => {
          const a = accs.find((x) => x.id === b.dataset.accNo);
          if (!a) return;
          if (accTeam(ev, a.id) && armed !== a.id) { armed = a.id; draw(); return; }
          armed = null;
          run(() => api.setRsvp(evId, false, null, a.id), `${displayName(a)}: ausência registrada`);
        }));
      });
    };
    dlg.addEventListener('close', () => { if (changed) after(); }, { once: true });
    draw();
  }

  // ---------- Adicionar à agenda ----------
  // Aparece nos eventos futuros em que a conta escolhida respondeu "Vou"
  const CAL_MINUTES = 15;
  const calBtn = (ev) => (isOpen(ev) && !hasStarted(ev) && myRsvp(ev)?.going
    ? ` <button class="btn small ghost" type="button" data-cal="${ev.id}" title="Colocar este evento na sua agenda" aria-label="Adicionar à Agenda">📅<span class="cal-label"> Adicionar à Agenda</span><span class="cal-short"> Lembrete</span></button>` : '');
  function calInfo(ev) {
    const start = new Date(ev.starts_at);
    const end = new Date(start.getTime() + CAL_MINUTES * 60000);
    const url = `${location.origin}${location.pathname}#/evento/${ev.id}`;
    const team = myTeam(ev);
    const details = [ev.description || '', team ? `Seu time: ${team}` : '', `Detalhes e times: ${url}`].filter(Boolean).join('\n\n');
    return { start, end, url, details, title: `${ev.title} · ${CFG.clanName || 'Clã'}` };
  }
  const calStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  function googleCalUrl(ev) {
    const c = calInfo(ev);
    const q = new URLSearchParams({ action: 'TEMPLATE', text: c.title, dates: `${calStamp(c.start)}/${calStamp(c.end)}`, details: c.details });
    return `https://calendar.google.com/calendar/render?${q}`;
  }
  function icsText(ev) {
    const c = calInfo(ev);
    // texto no formato .ics: escapa \ ; , e quebras de linha
    const e = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//INFERNUM//Eventos//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT', `UID:infernum-evento-${ev.id}@${location.host || 'infernum'}`, `DTSTAMP:${calStamp(new Date())}`,
      `DTSTART:${calStamp(c.start)}`, `DTEND:${calStamp(c.end)}`, `SUMMARY:${e(c.title)}`, `DESCRIPTION:${e(c.details)}`, `URL:${c.url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e(c.title)}`, 'TRIGGER:-PT30M', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }
  function openCalendar(ev) {
    openDialog(`
      <h2>📅 Adicionar à agenda</h2>
      <p class="muted small" style="margin:0 0 12px"><b>${esc(ev.title)}</b> · ${esc(fmtDay(ev.starts_at))} às ${fmtTime(ev.starts_at)}</p>
      <div class="stack cal-opts">
        <a class="btn" href="${esc(googleCalUrl(ev))}" target="_blank" rel="noopener">Google Agenda</a>
        <button class="btn" type="button" id="cal-ics">Celular / Outlook</button>
      </div>
      <div class="row end" style="margin-top:12px"><button class="btn ghost" data-close>Fechar</button></div>`, (d) => {
      $('#cal-ics', d).addEventListener('click', () => {
        const blob = new Blob([icsText(ev)], { type: 'text/calendar;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `infernum-evento-${ev.id}.ics`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast('Abra o arquivo baixado para salvar na agenda');
      });
    });
  }

  function bindRsvp(root, events, rerender) {
    root.querySelectorAll('[data-accs]').forEach((b) => b.addEventListener('click', () => openAccountsDialog(Number(b.dataset.accs), rerender)));
    root.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => {
      const ev = events.find((x) => x.id === Number(b.dataset.cal));
      if (ev) openCalendar(ev);
    }));
    root.querySelectorAll('[data-withdraw]').forEach((b) => b.addEventListener('click', () => {
      const ev = events.find((x) => x.id === Number(b.dataset.withdraw));
      if (ev) openWithdrawDialog(ev, rerender);
    }));
    root.querySelectorAll('[data-cancel-wd]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('Cancelar o pedido de saída? Você continua confirmado no evento.', 'Cancelar pedido'))) return;
      try { await api.cancelWithdrawal(Number(b.dataset.cancelWd), actingId()); toast('Pedido cancelado'); await rerender(); } catch (e) { fail(e); }
    }));
    root.querySelectorAll('[data-rsvp]').forEach((b) => b.addEventListener('click', async () => {
      const ev = events.find((x) => x.id === Number(b.dataset.rsvp));
      if (!ev) return;
      if (b.dataset.going === '1') { openRsvpDialog(ev, rerender); return; }
      // "Não vou" já marcado: tocar de novo não muda nada (para trocar, toca em "Vou")
      if (b.classList.contains('on')) return;
      const team = myTeam(ev);
      if (team && !(await confirmDialog(`Você está no time ${team}. Ao marcar “Não vou”, você sai do time. Continuar?`, 'Não vou'))) return;
      root.querySelectorAll(`[data-rsvp="${ev.id}"]`).forEach((x) => { x.disabled = true; });
      try {
        await api.setRsvp(ev.id, false, null, actingId()); toast('Ausência registrada');
        await rerender();
      } catch (e) { fail(e); root.querySelectorAll(`[data-rsvp="${ev.id}"]`).forEach((x) => { x.disabled = false; }); }
    }));
  }

  function groupByDay(events) {
    let last = null;
    return events.map((ev) => {
      const k = dayKey(ev.starts_at);
      const rel = relativeDay(ev.starts_at);
      // Dia como título: quem usa leitor de tela pula de dia em dia
      const head = k !== last ? `<h2 class="day-label">${esc(rel ? `${rel} · ` : '')}${esc(fmtDay(ev.starts_at))}</h2>` : '';
      last = k;
      return head + eventCard(ev);
    }).join('');
  }

  let eventsTimer = null;
  async function viewEvents(past) {
    clearTimeout(eventsTimer);
    loading();
    const events = !past && state.upFresh ? state.bellUp : await api.events(past);
    state.upFresh = false;
    // Resultado das guerras: só para eventos que já começaram.
    // Se falhar, o resultado fica "desconhecido" (undefined) e a página avisa, em vez de parecer que não há resultado.
    let resultsFailed = false;
    const loadResults = async (list) => {
      const started = list.filter(hasStarted).map((e) => e.id);
      const results = started.length ? await api.eventResults(started).catch((e) => { console.warn('resultados', e); resultsFailed = true; return null; }) : [];
      const resBy = Object.fromEntries((results || []).map((r) => [r.event_id, r]));
      list.forEach((e) => { e.result = results ? resBy[e.id] || null : undefined; });
    };
    await loadResults(events);
    if (past) { viewPast(events, loadResults, () => resultsFailed); return; }
    // Quem está com a lista aberta vê o selo "Agora" aparecer no início e o evento
    // sair para "Passados" 20 min depois, sem recarregar a página
    if (!past) {
      const now = Date.now();
      const next = Math.min(...events.flatMap((ev) => [Date.parse(ev.starts_at), Date.parse(ev.starts_at) + STILL_UPCOMING_MS]).filter((t) => t > now));
      const wait = next - now;
      const key = currentRouteKey();
      const refresh = () => {
        if (currentRouteKey() !== key) return;
        if ($('#dlg').open) { eventsTimer = setTimeout(refresh, 30000); return; }
        route();
      };
      if (Number.isFinite(wait) && wait < 2 * 86400e3) eventsTimer = setTimeout(refresh, wait + 1500);
    }
    const head = `<div class="page-head"><h1>${past ? 'Eventos passados' : 'Próximos eventos'}</h1>
      ${can('event_create') && !past ? '<button class="btn primary" id="btn-new">+ Novo evento</button>' : ''}</div>`;
    const body = events.length
      ? groupByDay(events)
      : `<div class="card empty">${past ? 'Nenhum evento passado ainda.' : 'Nenhum evento agendado.'}${can('event_create') && !past ? '<br><br>Crie o primeiro em “+ Novo evento”.' : ''}</div>`;
    main.innerHTML = head + body;
    $('#btn-new')?.addEventListener('click', () => openEventForm());
    main.querySelectorAll('[data-result]').forEach((b) => b.addEventListener('click', () => {
      const ev = events.find((e) => e.id === Number(b.dataset.result));
      if (ev) openResultDialog(ev, ev.result, () => viewEvents(past));
    }));
    bindRsvp(main, events, () => viewEvents(past));
  }

  // ---------- Passados: filtros, busca e "Carregar mais antigos" ----------
  const PF = { f: 'all', q: '' };
  const evText = (e) => norm(`${typeName(e.type_id) || ''} ${e.title}`);
  const isWarEvent = (e) => evText(e).includes('guerra');
  const isVigil = (e) => evText(e).includes('vigilia');
  const pastPending = (e) => can('attendance') && hasStarted(e) && !e.attendance?.length;
  function viewPast(events, loadResults, failed) {
    let more = events.length >= PAST_PAGE;
    const filters = () => [['all', 'Todos'], ['war', 'Guerras'], ['vigil', 'Vigília'], ['win', 'Vitórias'], ['loss', 'Derrotas'], ...(can('attendance') ? [['pending', 'Sem presença']] : [])];
    if (!filters().some(([k]) => k === PF.f)) PF.f = 'all';
    const byFilter = (e, f) => f === 'all' || (f === 'war' && isWarEvent(e)) || (f === 'vigil' && isVigil(e)) ||(f === 'win' && e.result?.outcome === 'win')
      || (f === 'loss' && e.result?.outcome === 'loss') || (f === 'pending' && pastPending(e));
    const byText = (e) => !PF.q.trim() || norm([e.title, typeName(e.type_id), e.result?.opponent].filter(Boolean).join(' ')).includes(norm(PF.q.trim()));
    const filtered = () => PF.f !== 'all' || PF.q.trim();

    main.innerHTML = `<div class="page-head"><h1>Eventos passados</h1></div>
      <div class="past-tools">
        <div class="rv-seg past-seg" role="group" aria-label="Filtrar eventos passados"></div>
        <input type="search" id="past-q" placeholder="Buscar por evento ou adversário" aria-label="Buscar por evento ou adversário" value="${esc(PF.q)}" autocomplete="off">
      </div>
      <div id="past-warn"></div>
      <p class="muted small past-count" id="past-count" aria-live="polite"></p>
      <div id="past-list"></div>
      <div class="past-more" id="past-more"></div>`;

    const draw = () => {
      // Botões de filtro com a contagem de cada um (Sem presença mostra o que falta registrar)
      $('.past-seg').innerHTML = filters().map(([k, label]) => {
        const n = k === 'all' ? 0 : events.filter((e) => byFilter(e, k)).length;
        return `<button type="button" data-pf="${k}" aria-pressed="${PF.f === k}">${label}${k !== 'all' ? ` <span class="pf-n">${n}</span>` : ''}</button>`;
      }).join('');
      main.querySelectorAll('[data-pf]').forEach((b) => b.addEventListener('click', () => { PF.f = b.dataset.pf; draw(); }));
      $('#past-warn').innerHTML = failed()
        ? '<div class="card past-fail" role="alert">⚠ Não foi possível carregar os resultados das guerras. <button type="button" class="link-btn" id="past-retry">Tentar de novo</button></div>' : '';
      $('#past-retry')?.addEventListener('click', () => route());
      const list = events.filter((e) => byFilter(e, PF.f) && byText(e));
      $('#past-count').textContent = filtered() ? `Mostrando ${list.length} de ${events.length} ${events.length === 1 ? 'evento carregado' : 'eventos carregados'}` : '';
      $('#past-list').innerHTML = list.length
        ? groupByDay(list)
        : events.length
          ? '<div class="card empty">Nenhum evento passado com esse filtro. <button type="button" class="link-btn" id="past-clear">Limpar filtro</button></div>'
          : '<div class="card empty">Nenhum evento passado ainda. Os eventos aparecem aqui 20 minutos depois do horário de início.</div>';
      $('#past-clear')?.addEventListener('click', () => { PF.f = 'all'; PF.q = ''; $('#past-q').value = ''; draw(); });
      $('#past-more').innerHTML = more
        ? `<button type="button" class="btn" id="past-load">Carregar mais antigos</button>${filtered() ? '<p class="muted small">O filtro vale só para os eventos já carregados.</p>' : ''}`
        : events.length ? '<p class="muted small">Esses são todos os eventos passados.</p>' : '';
      $('#past-load')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true; btn.textContent = 'Carregando…';
        try {
          const older = await api.events(true, events[events.length - 1].starts_at);
          await loadResults(older);
          events.push(...older);
          more = older.length >= PAST_PAGE;
          draw();
        } catch (err) { fail(err); btn.disabled = false; btn.textContent = 'Carregar mais antigos'; }
      });
      main.querySelectorAll('[data-result]').forEach((b) => b.addEventListener('click', () => {
        const ev = events.find((x) => x.id === Number(b.dataset.result));
        if (ev) openResultDialog(ev, ev.result, () => viewEvents(true));
      }));
      bindRsvp($('#past-list'), events, () => viewEvents(true));
    };
    $('#past-q').addEventListener('input', (e) => { PF.q = e.target.value; draw(); });
    draw();
  }

  // ---------- Times: blocos compartilhados ----------

  // Lista de quem confirmou presença, já com classe/atributos do evento
  function goingPeople(ev) {
    const byId = Object.fromEntries(state.members.map((m) => [m.id, m]));
    return ev.rsvps.filter((r) => r.going && byId[r.user_id]).map((r) => {
      const p = byId[r.user_id];
      return { id: p.id, name: displayName(p), profile: p, build: buildFor(r, p), discord: !!r.discord, wd: r.withdraw_requested_at ? (r.withdraw_reason || 'Sem motivo') : null };
    });
  }

  // Restrições de escalação na Guerra: só valem as que não passaram da data de fim
  const restrActive = (r) => !r.until || r.until >= localDay();
  const groupOfRoom = (team) => WAR_GROUPS.find((g) => String(team || '').startsWith(`${g} `)) || null;
  const restrFor = (uid) => (T.restr || []).filter((r) => r.member_id === uid);
  const restrIn = (uid, team) => { const g = groupOfRoom(team); return g ? restrFor(uid).find((r) => r.war_group === g) || null : null; };
  const restrText = (r) => `${r.war_group}${r.reason ? `: ${r.reason}` : ''}${r.until ? ` (até ${r.until.split('-').reverse().join('/')})` : ''}`;

  // bare = só nome e classe (sem atributos), usado na visão do membro e na opção "Ocultar"
  function chip(p, { draggable = false, removable = false, selected = false, compact = false, bare = false, medals = false, restr = false, room = null } = {}) {
    const mine = p.id === actingId();
    const who = `${p.name} · ${CLASS[p.build.char_class]?.label || 'sem classe'}`;
    // Oficiais e líder veem os 5 atributos (também nos times); a dica (title) repete os nomes completos
    const full = ATTRS.map((a) => `${a.label}: ${fmtNum(p.build[a.key])}`).join('\n');
    const stats = bare ? '' : statsLine(p.build);
    // Na montagem, o chip tem um botão por dentro (o × fica ao lado, nunca dentro dele)
    const tag = draggable ? 'span' : 'div';
    const short = `${p.name}, ${CLASS[p.build.char_class]?.label || 'sem classe'}, Ressonância ${Number.isFinite(p.build.resonance) ? fmtNum(p.build.resonance) : 'não informada'}`;
    const rs = restr && T.ev?.team_format === 'guerra' ? restrFor(p.id) : [];
    const rsHere = room ? rs.find((r) => r.war_group === groupOfRoom(room)) : null;
    return `<div class="chip${selected ? ' sel' : ''}${mine ? ' mine' : ''}${compact ? ' compact' : ''}${bare ? ' bare' : ''}${rsHere ? ' restricted-here' : ''}" data-uid="${esc(p.id)}" title="${esc(bare ? who : `${who}\n${full}`)}" ${draggable ? 'draggable="true"' : ''}>
      ${draggable ? `<button type="button" class="chip-main" aria-pressed="${selected}" aria-label="${esc(short)}">` : ''}${classTag(p.build.char_class)}
      <${tag} class="chip-body"><${tag} class="chip-name">${esc(p.name)}${medals ? medalsHtml(p.id) : ''}${p.discord ? ` ${dcIcon}` : ''}${p.wd && isOfficer() ? ` <span class="wd-flag" title="Pediu para sair: ${esc(p.wd)}">⚠</span>` : ''}${rs.length ? ` <span class="rs-flag${rsHere ? ' here' : ''}" title="${esc(`Restrição na Guerra · ${rs.map(restrText).join(' · ')}`)}">🚫${compact ? '' : ` ${esc(rs.map((r) => r.war_group).join(', '))}`}</span>` : ''}${isOfficer() && approvedPilotIds(p.id).length ? ` <span class="pilot-flag" title="Pilotada por ${esc(approvedPilotIds(p.id).map((i) => displayName(memberById(i))).join(', '))}">🧑‍✈️</span>` : ''}</${tag}>${bare ? `<${tag} class="chip-class">${esc(CLASS[p.build.char_class]?.label || 'Sem classe')}</${tag}>` : `<${tag} class="chip-stats">${stats}</${tag}>`}</${tag}>${draggable && selected ? '<span class="chip-selmark" aria-hidden="true">✓ Selecionado</span>' : ''}${draggable ? '</button>' : ''}
      ${removable ? `<button class="chip-x" data-unassign="${esc(p.id)}" title="Tirar do time" aria-label="Tirar ${esc(p.name)} do time">×</button>` : ''}
    </div>`;
  }

  function avg(people, key) {
    const vals = people.map((p) => p.build[key]).filter(Number.isFinite);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }
  function total(people, key) {
    const vals = people.map((p) => p.build[key]).filter(Number.isFinite);
    return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
  }
  // Preferência "Média", "Totalizador" ou "Ocultar" nos times (fica lembrada neste navegador)
  let aggPref = 'avg';
  try { const v = localStorage.getItem('team-agg'); aggPref = v === 'sum' || v === 'hide' ? v : 'avg'; } catch { /* ignora */ }
  const aggMode = () => aggPref;
  function setAggMode(v) { aggPref = v; try { localStorage.setItem('team-agg', v); } catch { /* ignora */ } }

  function teamFoot(people) {
    const sum = aggMode() === 'sum';
    return `<div class="team-foot"><div class="avg-title">${sum ? 'Total do time' : 'Média do time'}</div><div class="avg-grid">
      ${ATTRS.map((a) => `<span title="${esc(a.label)} (${sum ? 'soma' : 'média'})"><small>${a.short}</small><b>${fmtNum(sum ? total(people, a.key) : avg(people, a.key))}</b></span>`).join('')}
    </div></div>`;
  }

  // Última alteração de cada sala feita pela staff (o histórico vem do mais novo para o mais antigo)
  function lastRoomEdits(log) {
    const out = {};
    (log || []).forEach((x) => {
      if ((x.kind === 'room' || x.kind === 'rename') && x.room && !out[x.room] && ['officer', 'leader'].includes(memberById(x.actor)?.role)) out[x.room] = x;
    });
    return out;
  }
  const editTag = (x) => (x ? `<div class="team-edit" title="Último oficial ou líder a alterar esta sala">✎ ${esc(nameOf(x.actor))} · ${esc(fmtShortDate(x.at))} ${esc(fmtTime(x.at))}</div>` : '');

  function teamCard(name, people, { editable = false, sel = null, showFoot = true, bare = false, renameIndex = null, edits = null, size = TEAM_SIZE, hTag = 'strong' } = {}) {
    const hide = bare || aggMode() === 'hide';
    const mineHere = people.some((p) => p.id === actingId());
    const full = people.length >= size;
    const free = Math.max(0, size - people.length);
    const empties = editable && free ? `<div class="slot-empty">+ ${free} ${free === 1 ? 'vaga' : 'vagas'}</div>` : '';
    const selHere = sel && people.some((p) => p.id === sel);
    const selName = sel ? T.people.find((p) => p.id === sel)?.name : '';
    const put = editable && sel ? (selHere ? '<span class="team-put is-here">Está aqui</span>'
      : full ? `<button type="button" class="team-put" aria-disabled="true" aria-label="${esc(name)} está cheio (${people.length}/${size})">Cheio</button>`
        : `<button type="button" class="team-put" data-put="${esc(name)}" aria-label="Colocar ${esc(selName)} em ${esc(name)} (${people.length}/${size})">Colocar aqui</button>`) : '';
    return `<div class="team${mineHere ? ' mine' : ''}${full ? ' full' : ''}${editable && sel && !full && !selHere ? ' target' : ''}" data-team="${esc(name)}">
      <div class="team-head"><${hTag} class="team-name">${esc(name)}</${hTag}>${renameIndex !== null ? `<button type="button" class="team-rename" data-rename="${renameIndex}" title="Renomear este time" aria-label="Renomear ${esc(name)}">✏️</button>` : ''}<span class="muted small team-count">${people.some((p) => p.discord) ? `<span class="dc-count" title="Integrantes no Discord">🎧 ${people.filter((p) => p.discord).length}</span> · ` : ''}${people.length}/${size}${editable && full ? ' · cheio' : ''}</span>${put}</div>
      ${edits ? editTag(edits[name]) : ''}
      <div class="team-slots">${people.map((p) => chip(p, { draggable: editable, removable: editable, selected: sel === p.id, compact: true, bare: hide, medals: true, restr: editable, room: name })).join('')}${empties}</div>
      ${people.length && showFoot && !hide ? teamFoot(people) : ''}
    </div>`;
  }

  function teamsHtml(ev, people, slots, opts = {}) {
    opts = { size: teamSize(ev), ...opts };
    // Montagem: cada time do maior para o menor em Ressonância. Página do evento: agrupado por classe.
    const res = (p) => (Number.isFinite(p.build?.resonance) ? p.build.resonance : -1);
    const clsName = (p) => CLASS[p.build?.char_class]?.label || '';
    const order = opts.editable
      ? (a, b) => res(b) - res(a) || a.name.localeCompare(b.name, 'pt-BR')
      : (a, b) => (!clsName(a) !== !clsName(b) ? (clsName(a) ? -1 : 1) : clsName(a).localeCompare(clsName(b), 'pt-BR'))
        || res(b) - res(a) || a.name.localeCompare(b.name, 'pt-BR');
    const byTeam = (t) => people.filter((p) => slots.get(p.id) === t).sort(order);
    if (ev.team_format === 'guerra') {
      // Na montagem: categoria em h2 e sala em h3 (a página tem h1)
      const gh = opts.editable ? 'h2' : 'h3';
      return WAR_GROUPS.map((g) => `<div class="team-group"><${gh}>${esc(g)}</${gh}><div class="teams-grid g3">
        ${[1, 2, 3].map((n) => teamCard(`${g} ${n}`, byTeam(`${g} ${n}`), { ...opts, hTag: opts.editable ? 'h3' : 'strong' })).join('')}</div></div>`).join('');
    }
    const names = teamNames(ev);
    const shown = names.map((t, i) => [t, i]).filter(([t]) => opts.editable || byTeam(t).length);
    return `<div class="teams-grid">${shown.map(([t, i]) => teamCard(t, byTeam(t), { ...opts, renameIndex: opts.renamable ? i : null, hTag: opts.editable ? 'h2' : 'strong' })).join('')}</div>`;
  }

  // Texto para colar no grupo do WhatsApp: um nome por linha, com um ponto (•) na frente
  function teamsText(ev, people, slots) {
    const lines = [`*${ev.title}*`, `${fmtDay(ev.starts_at)} às ${fmtTime(ev.starts_at)}`];
    const block = (title, ps) => { lines.push('', `*${title}* (${ps.length})`, ...ps.map((p) => `• ${p.name}`)); };
    teamNames(ev).forEach((t) => {
      const ps = people.filter((p) => slots.get(p.id) === t);
      if (ps.length) block(t, ps);
    });
    const out = people.filter((p) => !slots.has(p.id));
    if (out.length) block('Sem time', out);
    return lines.join('\n');
  }

  // ---------- Histórico de alterações do evento (líder e oficiais) ----------
  const closeLabel = (m) => RSVP_CLOSE_OPTIONS.find(([v]) => v === (m ?? null))?.[1] || (m == null ? 'Sem prazo' : `${m} min antes`);
  const whenLabel = (iso) => `${fmtShortDate(iso)} ${fmtTime(iso)}`;
  function eventLogLine(x) {
    const d = x.detail || {};
    const who = (ids) => ids.map((u) => `<b>${esc(nameOf(u))}</b>`).join(', ');
    if (x.kind === 'created') return '🆕 Criou o evento';
    if (x.kind === 'lock') return '🔒 Travou os times';
    if (x.kind === 'unlock') return '🔓 Destravou os times';
    if (x.kind === 'rename') return `✏️ Renomeou o time <b>${esc(d.from)}</b> para <b>${esc(d.to)}</b>`;
    if (x.kind === 'format') {
      const [fo, fn] = d.format || []; const [, cn] = d.count || [];
      return `⚔ Formato dos times: ${esc(FORMAT_LABEL[fo] || 'nenhum')} → <b>${esc(FORMAT_LABEL[fn] || 'nenhum')}</b>${fn === 'rito' && cn ? ` (${cn} times)` : ''}`;
    }
    if (x.kind === 'edit') {
      const parts = [];
      if (d.title) parts.push(`nome “${esc(d.title[0])}” → “${esc(d.title[1])}”`);
      if (d.starts_at) parts.push(`data ${esc(whenLabel(d.starts_at[0]))} → ${esc(whenLabel(d.starts_at[1]))}`);
      if (d.type_id) parts.push(`tipo ${esc(typeName(d.type_id[0]) || '—')} → ${esc(typeName(d.type_id[1]) || '—')}`);
      if (d.rsvp_close_minutes) parts.push(`prazo para responder ${esc(closeLabel(d.rsvp_close_minutes[0]))} → ${esc(closeLabel(d.rsvp_close_minutes[1]))}`);
      if (d.description) parts.push('descrição');
      return `📝 Editou o evento: ${parts.join(' · ')}`;
    }
    if (x.kind === 'rsvp') {
      const L = { going: '<span class="c-yes">Vou</span>', not_going: '<span class="c-no">Não vou</span>', none: 'Sem resposta' };
      return `✋ Moveu <b>${esc(nameOf(d.user))}</b> de ${L[d.from] || esc(d.from)} para <b>${L[d.to] || esc(d.to)}</b>`;
    }
    if (x.kind === 'room') {
      const bits = [];
      if (d.added?.length) bits.push(`<span class="c-yes">entrou</span> ${who(d.added)}`);
      if (d.removed?.length) bits.push(`<span class="c-no">saiu</span> ${who(d.removed)}`);
      return `🛡 <b>${esc(x.room)}</b>: ${bits.join(' · ')}${d.auto ? ' <span class="muted">(marcou “Não vou” ou teve a saída aceita)</span>' : ''}`;
    }
    return esc(x.kind);
  }
  function openEventLog(ev, log) {
    // Junta o que a mesma pessoa fez no mesmo momento (ex.: salvar várias salas de uma vez)
    const blocks = [];
    (log || []).forEach((x) => {
      const last = blocks[blocks.length - 1];
      if (last && last.actor === x.actor && Math.abs(Date.parse(last.at) - Date.parse(x.at)) < 5000) last.items.push(x);
      else blocks.push({ actor: x.actor, at: x.at, items: [x] });
    });
    const actorLabel = (id) => {
      if (!id) return '<b>Sistema</b>';
      const p = memberById(id);
      return `<b>${esc(nameOf(id))}</b>${p ? ` <span class="muted small">(${esc(ROLE_LABEL[p.role] || p.role)})</span>` : ''}`;
    };
    openDialog(`<div class="stack ev-log">
        <h2>🕘 Histórico de alterações</h2>
        <p class="muted small" style="margin:0">${esc(ev.title)} · ${esc(fmtDay(ev.starts_at))}. Quem alterou o evento, as respostas e cada sala, do mais recente para o mais antigo.</p>
        ${blocks.length ? `<div class="ev-log-list">${blocks.map((b) => `<div class="ev-log-item">
            <div class="ev-log-head">${actorLabel(b.actor)} <span class="muted small">· ${esc(fmtWhen(b.at))}</span></div>
            <ul>${b.items.map((x) => `<li>${eventLogLine(x)}</li>`).join('')}</ul>
          </div>`).join('')}</div>`
          : '<p class="muted">Nenhuma alteração registrada ainda. O histórico conta a partir de quando ele foi ativado no site.</p>'}
        <div class="row end"><button type="button" class="btn ghost" data-close>Fechar</button></div>
      </div>`, () => {});
  }

  // ---------- Detalhe do evento ----------

  // Resultado da guerra na página do evento (todos veem; observações só a liderança)
  function resultCard(ev, r) {
    const canEdit = can('results') && hasStarted(ev);
    if (!r) {
      return canEdit ? `<div class="card result-card empty-res row">
          <span>⚔ Como foi? Registre o resultado deste evento.</span>
          <span class="spacer"></span><button class="btn small primary" id="btn-result">🏆 Registrar resultado</button></div>` : '';
    }
    const win = r.outcome === 'win';
    const hasScore = r.score_us != null || r.score_them != null;
    return `<div class="card result-card ${win ? 'win' : 'loss'}">
        <div class="row">
          <span class="res-icon" aria-hidden="true">${win ? '🏆' : '💀'}</span>
          <div class="spacer">
            <div class="res-title"><b>${win ? 'Vitória' : 'Derrota'}</b>${r.opponent ? ` <span class="muted">contra</span> <b>${esc(r.opponent)}</b>` : ''}</div>
            ${hasScore ? `<div class="res-score"><span>INFERNUM</span> <b>${r.score_us ?? '–'}</b> <span class="muted">×</span> <b>${r.score_them ?? '–'}</b> <span>${esc(r.opponent || 'Adversário')}</span></div>` : ''}
          </div>
          ${canEdit ? '<button class="btn small" id="btn-result">Editar resultado</button>' : ''}
        </div>
        ${isOfficer() && r.notes ? `<div class="res-notes"><span class="muted small">📝 Observações · só a liderança vê</span><div style="white-space:pre-line">${esc(r.notes)}</div></div>` : ''}
      </div>`;
  }

  async function openResultDialog(ev, r, reload) {
    const names = await api.opponents().catch(() => []);
    const outcome = r?.outcome || '';
    openDialog(`
      <form id="res-form" class="stack">
        <h2>🏆 Resultado · ${esc(ev.title)}</h2>
        <p class="muted small" style="margin:0">${esc(fmtDay(ev.starts_at))} · ${fmtTime(ev.starts_at)}</p>
        <div class="seg res-outcome" role="radiogroup" aria-label="Resultado">
          <label class="${outcome === 'win' ? 'on' : ''}"><input type="radio" name="res-out" value="win" ${outcome === 'win' ? 'checked' : ''}> 🏆 Vitória</label>
          <label class="${outcome === 'loss' ? 'on' : ''}"><input type="radio" name="res-out" value="loss" ${outcome === 'loss' ? 'checked' : ''}> 💀 Derrota</label>
        </div>
        <div class="field">
          <label for="res-opp">Clã adversário <span class="muted small">(opcional)</span></label>
          <input id="res-opp" maxlength="60" list="res-opp-list" value="${esc(r?.opponent || '')}" placeholder="Nome do clã" autocomplete="off">
          <datalist id="res-opp-list">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
        </div>
        <div class="field">
          <label>Placar <span class="muted small">(opcional)</span></label>
          <div class="row res-score-in">
            <input type="number" id="res-us" min="0" step="1" inputmode="numeric" placeholder="Nós" aria-label="Pontos do INFERNUM" value="${r?.score_us ?? ''}">
            <span class="muted">×</span>
            <input type="number" id="res-them" min="0" step="1" inputmode="numeric" placeholder="Eles" aria-label="Pontos do adversário" value="${r?.score_them ?? ''}">
          </div>
        </div>
        <div class="field">
          <label for="res-notes">Observações <span class="muted small">(opcional; só a liderança vê)</span></label>
          <textarea id="res-notes" maxlength="1000" placeholder="O que funcionou, o que melhorar…">${esc(r?.notes || '')}</textarea>
        </div>
        <p class="le-msg small bad" id="res-msg" hidden></p>
        <div class="row end">
          ${r ? '<button type="button" class="btn ghost danger" id="res-del">Tirar resultado</button><span class="spacer"></span>' : ''}
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`, (d) => {
      const msg = (t) => { const m = $('#res-msg', d); m.hidden = !t; m.textContent = t || ''; };
      d.querySelectorAll('input[name=res-out]').forEach((i) => i.addEventListener('change', () => {
        d.querySelectorAll('.res-outcome label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
      }));
      $('#res-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const out = d.querySelector('input[name=res-out]:checked')?.value;
        if (!out) { msg('Escolha Vitória ou Derrota.'); return; }
        const us = $('#res-us', d).value; const them = $('#res-them', d).value;
        if ([us, them].some((v) => v !== '' && !(Number(v) >= 0 && Number.isInteger(Number(v))))) { msg('O placar precisa ser um número inteiro (0 ou mais).'); return; }
        const b = $('button[type=submit]', d); b.disabled = true; msg('');
        try {
          await api.saveResult(ev.id, { outcome: out, opponent: $('#res-opp', d).value, score_us: us, score_them: them, notes: $('#res-notes', d).value });
          dlg.close(); toast('Resultado salvo'); await reload();
        } catch (err) { b.disabled = false; if (err instanceof PendingApproval) fail(err); else msg(err?.message || String(err)); }
      });
      $('#res-del', d)?.addEventListener('click', async () => {
        dlg.close();
        if (!(await confirmDialog('Tirar o resultado deste evento? As observações também saem.', 'Tirar resultado'))) return;
        try { await api.deleteResult(ev.id); toast('Resultado removido'); await reload(); } catch (err) { fail(err); }
      });
    });
  }

  async function viewEvent(id) {
    loading();
    const [ev, result] = await Promise.all([api.event(id), api.eventResult(id).catch(() => null)]);
    if (!ev) { main.innerHTML = '<div class="card empty">Evento não encontrado (talvez tenha sido apagado).<br><br><a href="#/">Voltar</a></div>'; return; }
    const byId = Object.fromEntries(state.members.map((m) => [m.id, m]));
    const sortX = (a, b) => byName(a.p, b.p);
    const withP = (r) => ({ p: byId[r.user_id], r });
    const yes = ev.rsvps.filter((r) => r.going).map(withP).filter((x) => x.p).sort(sortX);
    const no = ev.rsvps.filter((r) => !r.going).map(withP).filter((x) => x.p).sort(sortX);
    const responded = new Set(ev.rsvps.map((r) => r.user_id));
    const none = activeMembers().filter((m) => !responded.has(m.id)).map((p) => ({ p })).sort(sortX);
    const onDiscord = yes.filter((x) => x.r.discord);
    // Liderança move o membro entre as listas (evento ainda não terminou)
    const canMove = can('rsvp_manage') && isOpen(ev);
    const moveBtn = (p) => (canMove ? `<button type="button" class="btn small ghost mv-btn" data-move="${esc(p.id)}" title="Mover ${esc(displayName(p))} para outra lista" aria-label="Mover ${esc(displayName(p))} para outra lista">⇄</button>` : '');
    const list = (arr, withClass) => (arr.length
      ? `<ul class="people">${arr.map((x) => {
        // Quando um piloto respondeu pela conta, mostra quem foi
        const by = x.r?.answered_by && x.r.answered_by !== x.p.id ? memberById(x.r.answered_by) : null;
        const note = x.r?.absence_id && !x.r.going ? '✈️ ausência programada' : x.r?.auto && x.r.going ? '🤖 confirmação automática' : by ? `respondido por ${displayName(by)}` : '';
        const line = personLine(x.p, withClass ? buildFor(x.r, x.p) : null, withClass && x.r?.discord, note).replace(/<\/li>$/, `${moveBtn(x.p)}</li>`);
        // Evento encerrado: escalado que não compareceu fica em vermelho, com a palavra "faltou"
        return absentSet.has(x.p.id) ? line.replace(/^<li>/, '<li class="noshow">').replace(/<\/li>$/, `<span class="noshow-tag">faltou</span></li>`) : line;
      }).join('')}</ul>`
      : '<p class="muted small">Ninguém</p>');

    const slots = new Map((ev.team_slots || []).map((s) => [s.user_id, s.team]));
    const people = goingPeople(ev);
    const officer = isOfficer();
    const mine = myTeam(ev);
    // Oficiais veem todos os times; membro comum vê só o próprio (sem totais e sem copiar)
    const showTeams = officer ? ev.team_format && slots.size > 0 : !!mine;
    // Histórico de alterações (líder e oficiais): quem mexeu em cada sala por último
    const log = officer ? await api.eventLog(ev.id).catch((e) => { console.warn('histórico do evento', e); return []; }) : [];
    const edits = lastRoomEdits(log);

    const finished = !isOpen(ev);
    // Evento encerrado com presença registrada: quem estava escalado e não compareceu.
    // Escalado = quem estava num time; se o evento não teve times, quem confirmou "Vou".
    const attRecorded = officer && finished && (ev.attendance || []).length > 0;
    const presentIds = new Set((ev.attendance || []).filter((a) => a.present).map((a) => a.user_id));
    const scaledIds = slots.size ? [...slots.keys()].filter((u) => byId[u]) : yes.map((x) => x.p.id);
    const absentIds = attRecorded ? scaledIds.filter((u) => !presentIds.has(u)) : [];
    const absentSet = new Set(absentIds);
    const absLegend = absentIds.length
      ? `<p class="noshow-legend"><span class="noshow-dot" aria-hidden="true"></span><b>${absentIds.length}</b> ${absentIds.length === 1 ? 'escalado não compareceu' : 'escalados não compareceram'} (em vermelho)</p>`
      : '';
    // Marca os escalados que faltaram nos cartões dos times (também depois de trocar Média/Totalizador)
    const markAbsentChips = () => main.querySelectorAll('#ev-teams .chip[data-uid], .teams-grid .chip[data-uid]').forEach((c) => {
      if (!absentSet.has(c.dataset.uid) || c.classList.contains('noshow')) return;
      c.classList.add('noshow');
      c.querySelector('.chip-name')?.insertAdjacentHTML('beforeend', ' <span class="noshow-tag">faltou</span>');
    });
    // Depois do evento (oficiais): um bloco com os passos na ordem, 1 presença e 2 resultado.
    // Só o próximo passo pendente fica em destaque.
    let afterBox = '';
    const canAtt = can('attendance') && hasStarted(ev);
    const canRes = can('results') && hasStarted(ev) && !result;
    if (canAtt || canRes) {
      const att = ev.attendance || [];
      const attDone = att.length > 0;
      const steps = [];
      if (canAtt) {
        if (attDone) {
          const present = att.filter((a) => a.present).length;
          const noShow = yes.filter((x) => !att.find((a) => a.user_id === x.p.id && a.present)).length;
          steps.push(`<li class="done"><span class="step-n" aria-hidden="true">✔</span>
            <span class="step-txt">Presença registrada: <b class="c-yes">${present}</b> compareceram${noShow ? ` · <b class="c-no">${noShow}</b> confirmaram e faltaram` : ''}</span>
            <button class="btn small ghost" id="btn-attend">Editar presença</button></li>`);
        } else {
          steps.push(`<li><span class="step-n" aria-hidden="true">1</span>
            <span class="step-txt">Registre quem realmente compareceu. É isso que calcula a frequência.</span>
            <button class="btn small primary" id="btn-attend">📋 Registrar presença</button></li>`);
        }
      }
      if (canRes) {
        steps.push(`<li><span class="step-n" aria-hidden="true">${canAtt ? 2 : 1}</span>
          <span class="step-txt">Registre o resultado: vitória ou derrota, contra quem e o placar.</span>
          <button class="btn small ${!canAtt || attDone ? 'primary' : ''}" id="btn-result">🏆 Registrar resultado</button></li>`);
      }
      afterBox = `<section class="card after-ev" aria-labelledby="after-h">
          <h2 id="after-h">Depois do evento</h2>
          <p class="muted small">${finished ? 'O evento terminou.' : 'O evento já começou.'}${steps.length > 1 && !attDone ? ' Comece pela presença.' : ''}</p>
          <ol class="after-steps">${steps.join('')}</ol>
        </section>`;
    }

    // Pedidos de saída (oficiais e líder decidem)
    const requests = can('withdraw_decide') ? ev.rsvps.filter((r) => r.going && r.withdraw_requested_at).map(withP).filter((x) => x.p) : [];
    const wdBox = requests.length ? `<div class="card withdraw-box">
        <h2>⚠ Pedidos de saída (${requests.length})</h2>
        ${requests.map(({ p, r }) => `<div class="wd-row">
          ${avatar(p)}
          <div class="wd-info"><b>${esc(displayName(p))}</b>${slots.get(p.id) ? ` <span class="muted small">· 🛡 ${esc(slots.get(p.id))}</span>` : ''}
            <div class="muted small">“${esc(r.withdraw_reason || 'Sem motivo informado')}” · ${new Date(r.withdraw_requested_at).toLocaleDateString('pt-BR')} ${fmtTime(r.withdraw_requested_at)}</div></div>
          <button class="btn small danger" data-wd-accept="${esc(p.id)}" title="Marca como “Não vou” e tira do time">Aceitar saída</button>
          <button class="btn small ghost" data-wd-keep="${esc(p.id)}" title="Recusa o pedido; o membro continua confirmado">Manter</button>
        </div>`).join('')}
      </div>` : '';

    const resultBox = result ? resultCard(ev, result) : '';
    // A faixa de resposta já diz o time de quem vai; o cartão do time aparece quando ela não diz
    const stripShowsTeam = isOpen(ev) && !pilotOnlyMe() && canChangeRsvp(ev) && !!myRsvp(ev)?.going;
    // Quem ainda não respondeu vê o prazo na faixa de resposta: o cabeçalho não repete
    const stripShowsDeadline = isOpen(ev) && !pilotOnlyMe() && canChangeRsvp(ev) && !myRsvp(ev) && rsvpOpen(ev) && !!rsvpDeadline(ev);
    const dl = stripShowsDeadline ? '' : deadlineTag(ev);
    // Oficial: fora "Montar times" e "Copiar lista", as ações ficam no menu "Mais" (Apagar separado no fim)
    const moreItems = isOfficer() ? [
      '<button class="btn small ghost" id="btn-history" role="menuitem" title="Quem alterou o evento e cada sala">🕘 Histórico de alterações</button>',
      finished ? '<button class="btn small ghost" id="btn-copy-abs" role="menuitem" title="Copia quem estava escalado e não compareceu, pronto para o Discord">📋 Copiar ausências</button>' : '',
      can('event_edit') ? '<button class="btn small ghost" id="btn-edit" role="menuitem">✏️ Editar evento</button>' : '',
      can('event_create') ? '<button class="btn small ghost" id="btn-dup" role="menuitem">🔁 Repetir na próxima semana</button>' : '',
      can('event_delete') ? '<hr class="menu-sep"><button class="btn small ghost danger" id="btn-del" role="menuitem">🗑 Apagar evento</button>' : '',
    ].join('') : '';
    main.innerHTML = `
      <p class="ev-back"><a href="${finished ? '#/passados' : '#/'}" class="small">← Voltar${finished ? ' aos eventos passados' : ''}</a></p>
      <div class="card stack">
        <div class="row ev-head">
          <div class="spacer">
            <h1>${esc(ev.title)}</h1>
            <div class="muted">${esc(fmtDay(ev.starts_at))} · ${fmtTime(ev.starts_at)}${typeName(ev.type_id) && norm(typeName(ev.type_id)) !== norm(ev.title) ? ` · <span class="type-tag">${esc(typeName(ev.type_id))}</span>` : ''}</div>
            ${(dl || ev.teams_locked) ? `<div class="row" style="gap:8px;margin-top:6px">${dl}${ev.teams_locked && isOpen(ev) ? '<span class="badge lock">🔒 Times travados</span>' : ''}</div>` : ''}
          </div>
          ${isOpen(ev) ? '' : '<span class="muted small">Evento encerrado</span>'}
        </div>
        ${isOpen(ev) ? rsvpStrip(ev) : ''}
        ${ev.description ? `<div class="desc" style="white-space:pre-line">${esc(ev.description)}</div>` : ''}
        <div class="row ev-actions">
          <button class="btn small ghost" id="btn-copy">🔗 Copiar link</button>${calBtn(ev)}
          ${isOfficer() ? `<button class="btn small ghost" id="btn-copy-list">📋 Copiar lista</button>
            <span class="spacer"></span>
            ${can('teams_build') ? `<a class="btn small ${finished ? '' : 'primary'}" id="btn-teams" href="#/evento/${ev.id}/times">⚔ ${finished ? 'Revisar times' : 'Montar times'}</a>` : ''}
            <details class="tm-more ev-more">
              <summary class="btn small" aria-label="Mais ações do evento">Mais ▾</summary>
              <div class="tm-menu" role="menu">${moreItems}</div>
            </details>` : ''}
        </div>
      </div>
      ${resultBox}
      ${afterBox}
      ${wdBox}
      ${myTeam(ev) && !stripShowsTeam ? `<div class="card my-team row">
          <span class="my-team-icon" aria-hidden="true">🛡</span>
          <span>Você está no time <b>${esc(myTeam(ev))}</b>${ev.team_format ? ` <span class="muted">· ${FORMAT_LABEL[ev.team_format]}</span>` : ''}</span>
        </div>` : ''}
      ${absLegend}
      ${!showTeams ? '' : officer
        ? `<div class="section-head"><h2>Times · ${FORMAT_LABEL[ev.team_format]}</h2>
            <div class="seg" role="group" aria-label="Mostrar nos times">
              <button class="${aggMode() === 'avg' ? 'on' : ''}" data-agg="avg" aria-pressed="${aggMode() === 'avg'}" title="Média dos atributos de cada time">Média</button>
              <button class="${aggMode() === 'sum' ? 'on' : ''}" data-agg="sum" aria-pressed="${aggMode() === 'sum'}" title="Soma dos atributos de cada time">Totalizador</button>
              <button class="${aggMode() === 'hide' ? 'on' : ''}" data-agg="hide" aria-pressed="${aggMode() === 'hide'}" title="Mostrar só nome e classe de cada membro">Ocultar</button>
            </div>
            <button class="btn small ghost" id="btn-copy-teams">📋 Copiar times</button></div>
          <div id="ev-teams">${teamsHtml(ev, people, slots, { edits })}</div>`
        : `<div class="section-head"><h2>Seu time</h2></div>
          <div class="teams-grid single">${teamCard(mine, people.filter((p) => slots.get(p.id) === mine), { showFoot: false, bare: true, size: teamSize(ev) })}</div>`}
      ${officer ? `<div class="lists">
        <div class="card"><h3 class="c-yes">✔ Vão (${yes.length})</h3>
          ${yes.length ? `<div class="muted small dc-sum">🎧 ${onDiscord.length} no Discord · ${yes.length - onDiscord.length} sem Discord</div>` : ''}
          ${list(yes, true)}</div>
        <div class="card"><h3 class="c-no">✖ Não vão (${no.length})</h3>${list(no)}</div>
        <div class="card"><h3 class="muted">… Sem resposta (${none.length})</h3>${list(none)}</div>
      </div>` : ''}`;

    bindRsvp(main, [ev], () => viewEvent(id));
    markAbsentChips();
    $('#btn-copy-abs')?.addEventListener('click', () => {
      if (!(ev.attendance || []).length) { toast('Registre a presença primeiro para saber quem faltou', true); return; }
      if (!absentIds.length) { toast('Todos os escalados compareceram'); return; }
      const order = slots.size ? teamNames(ev) : [];
      const rows = absentIds.map((u) => ({ name: displayName(byId[u]), team: slots.get(u) || '' }))
        .sort((a, b) => (order.indexOf(a.team) - order.indexOf(b.team)) || a.name.localeCompare(b.name, 'pt-BR'));
      const text = [`**Ausências · ${ev.title}** (${fmtDay(ev.starts_at)})`,
        `${rows.length} ${rows.length === 1 ? 'escalado não compareceu' : 'escalados não compareceram'}:`,
        ...rows.map((r) => `• ${r.name}${r.team ? ` (${r.team})` : ''}`)].join('\n');
      copy(text, 'Ausências copiadas — cole no Discord');
    });
    // Menu "Mais": fecha ao clicar fora, ao escolher uma ação ou com Esc (o foco volta ao botão)
    const more = main.querySelector('.ev-more');
    if (more) {
      more.querySelectorAll('.tm-menu .btn').forEach((b) => b.addEventListener('click', () => more.removeAttribute('open')));
      more.addEventListener('keydown', (e) => { if (e.key === 'Escape' && more.open) { more.removeAttribute('open'); more.querySelector('summary').focus(); } });
      const away = (e) => { if (!document.body.contains(more)) { document.removeEventListener('click', away); return; } if (more.open && !more.contains(e.target)) more.removeAttribute('open'); };
      document.addEventListener('click', away);
    }
    $('#btn-copy').addEventListener('click', () => copy(location.href, 'Link copiado'));
    $('#btn-copy-teams')?.addEventListener('click', () => copy(teamsText(ev, people, slots), 'Times copiados — é só colar no WhatsApp'));
    $('#btn-history')?.addEventListener('click', () => openEventLog(ev, log));
    const resolve = async (uid, accept) => {
      const p = state.members.find((m) => m.id === uid);
      const msg = accept
        ? `Aceitar a saída de ${displayName(p)}? Ele passa para “Não vou”${slots.get(uid) ? ` e sai do time ${slots.get(uid)}` : ''}.`
        : `Manter ${displayName(p)} confirmado e recusar o pedido de saída?`;
      if (!(await confirmDialog(msg, accept ? 'Aceitar saída' : 'Manter'))) return;
      try { await api.resolveWithdrawal(ev.id, uid, accept); toast(accept ? 'Saída aceita' : 'Pedido recusado'); await viewEvent(id); } catch (e) { fail(e); }
    };
    main.querySelectorAll('[data-wd-accept]').forEach((b) => b.addEventListener('click', () => resolve(b.dataset.wdAccept, true)));
    const MV = { going: '✔ Vou', not_going: '✖ Não vou', none: 'Sem resposta' };
    const MV_TXT = { going: 'Vou', not_going: 'Não vou', none: 'Sem resposta' };
    main.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => {
      const uid = b.dataset.move;
      const p = memberById(uid);
      const r = ev.rsvps.find((x) => x.user_id === uid);
      const from = !r ? 'none' : r.going ? 'going' : 'not_going';
      const team = slots.get(uid);
      openDialog(`<div class="stack">
          <h2>Mover ${esc(displayName(p))}</h2>
          <p class="muted small" style="margin:0">Hoje em: <b>${MV_TXT[from]}</b>${from === 'going' && team ? ` · no time ${esc(team)}` : ''}</p>
          <div class="row" style="gap:8px;flex-wrap:wrap">${Object.keys(MV).filter((k) => k !== from).map((k) => `<button type="button" class="btn ${k === 'going' ? 'yes' : k === 'not_going' ? 'no' : 'ghost'}" data-to="${k}">${MV[k]}</button>`).join('')}</div>
          <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button></div>
        </div>`, (d) => {
        d.querySelectorAll('[data-to]').forEach((t) => t.addEventListener('click', async () => {
          d.querySelectorAll('[data-to]').forEach((x) => { x.disabled = true; });
          try {
            await api.staffSetRsvp(ev.id, uid, t.dataset.to);
            dlg.close();
            toast(`${displayName(p)} agora está em “${MV_TXT[t.dataset.to]}”`);
            await viewEvent(id);
          } catch (err) { fail(err); d.querySelectorAll('[data-to]').forEach((x) => { x.disabled = false; }); }
        }));
      });
    }));
    main.querySelectorAll('[data-wd-keep]').forEach((b) => b.addEventListener('click', () => resolve(b.dataset.wdKeep, false)));
    // Média / Totalizador (oficiais): redesenha só os times, sem recarregar a página
    main.querySelectorAll('[data-agg]').forEach((b) => b.addEventListener('click', () => {
      setAggMode(b.dataset.agg);
      $('#ev-teams').innerHTML = teamsHtml(ev, people, slots, { edits });
      main.querySelectorAll('[data-agg]').forEach((x) => { x.classList.toggle('on', x.dataset.agg === aggMode()); x.setAttribute('aria-pressed', x.dataset.agg === aggMode()); });
      markAbsentChips();
    }));
    $('#btn-attend')?.addEventListener('click', () => openAttendanceDialog(ev, () => viewEvent(id)));
    $('#btn-result')?.addEventListener('click', () => openResultDialog(ev, result, () => viewEvent(id)));
    if (isOfficer()) {
      $('#btn-copy-list').addEventListener('click', () => {
        const names = (arr) => arr.map((x) => displayName(x.p)).join(', ') || '—';
        const text = `**${ev.title}** — ${fmtDay(ev.starts_at)} às ${fmtTime(ev.starts_at)}\n`
          + `✔ Vão (${yes.length}): ${names(yes)}\n🎧 No Discord (${onDiscord.length}): ${names(onDiscord)}\n`
          + `✖ Não vão (${no.length}): ${names(no)}\n… Sem resposta (${none.length}): ${names(none)}`;
        copy(text, 'Lista copiada — cole no Discord');
      });
      $('#btn-edit')?.addEventListener('click', () => openEventForm(ev));
      // Evento já finalizado: avisa antes de abrir a revisão dos times
      $('#btn-teams')?.addEventListener('click', async (e) => {
        if (!finished) return;
        e.preventDefault();
        if (await confirmDialog('Atenção: este evento já foi finalizado. Você está revisando os times de um evento encerrado; as mudanças alteram o histórico de quem participou de cada time. Continuar?', 'Revisar times')) {
          location.hash = `#/evento/${ev.id}/times`;
        }
      });
      $('#btn-dup')?.addEventListener('click', async () => {
        const d = new Date(ev.starts_at); d.setDate(d.getDate() + 7);
        main.querySelector('.ev-more')?.removeAttribute('open');
        if (!(await confirmDialog(`Criar “${ev.title}” para ${fmtDay(d.toISOString())} às ${fmtTime(d.toISOString())}?`, 'Criar evento'))) return;
        try {
          await api.createEvents([{ title: ev.title, description: ev.description || null, type_id: ev.type_id ?? null, rsvp_close_minutes: ev.rsvp_close_minutes ?? null, starts_at: d.toISOString(), team_format: ev.team_format, team_count: ev.team_count, ...(ev.team_names?.some(Boolean) ? { team_names: ev.team_names } : {}) }]);
          toast(`Criado para ${d.toLocaleDateString('pt-BR')}`);
        } catch (e) { fail(e); }
      });
      $('#btn-del')?.addEventListener('click', async () => {
        if (!(await confirmDialog(`Apagar “${ev.title}”? As respostas, os times e a presença também serão apagados.`, 'Apagar'))) return;
        try { await api.deleteEvent(ev.id); toast('Evento apagado'); location.hash = '#/'; } catch (e) { fail(e); }
      });
    }
  }

  // ---------- Registro de presença real ----------

  function openAttendanceDialog(ev, after) {
    const rsvp = Object.fromEntries(ev.rsvps.map((r) => [r.user_id, r.going]));
    const att = Object.fromEntries((ev.attendance || []).map((a) => [a.user_id, a.present]));
    const recorded = (ev.attendance || []).length > 0;
    const order = (m) => (rsvp[m.id] === true ? 0 : rsvp[m.id] === undefined ? 1 : 2);
    const members = activeMembers().slice().sort((a, b) => order(a) - order(b) || byName(a, b));
    const initial = (m) => (recorded ? att[m.id] === true : rsvp[m.id] === true);
    const tag = (m) => (rsvp[m.id] === true ? '<span class="c-yes small">confirmou</span>'
      : rsvp[m.id] === false ? '<span class="c-no small">disse que não ia</span>' : '<span class="muted small">sem resposta</span>');

    openDialog(`
      <form id="att-form" class="stack">
        <h2>Presença · ${esc(ev.title)}</h2>
        <p class="muted small" style="margin:0">${esc(fmtDay(ev.starts_at))} às ${fmtTime(ev.starts_at)}. Marque quem <b>realmente compareceu</b>.
          ${recorded ? '' : 'Já deixamos marcado quem confirmou “Vou”; desmarque quem faltou.'}</p>
        <div class="row">
          <input type="search" id="att-search" placeholder="Buscar membro…" style="flex:1;min-width:160px">
          <button type="button" class="btn small ghost" id="att-going">Marcar quem confirmou</button>
          <button type="button" class="btn small ghost" id="att-none">Desmarcar todos</button>
        </div>
        <div class="attend-list">
          ${members.map((m) => `<label class="attend-row" data-name="${esc(memberSearchText(m))}">
            <input type="checkbox" value="${esc(m.id)}" ${initial(m) ? 'checked' : ''}>
            ${avatar(m)}<span class="name">${esc(displayName(m))}</span>${tag(m)}</label>`).join('')}
        </div>
        <div class="row end">
          <span class="muted small" id="att-count"></span><span class="spacer"></span>
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Salvar presença</button>
        </div>
      </form>`, (d) => {
      const boxes = [...d.querySelectorAll('.attend-row input')];
      const updateCount = () => { $('#att-count', d).textContent = `${boxes.filter((b) => b.checked).length} de ${boxes.length} presentes`; };
      boxes.forEach((b) => b.addEventListener('change', updateCount));
      updateCount();
      $('#att-going', d).addEventListener('click', () => { boxes.forEach((b) => { b.checked = rsvp[b.value] === true; }); updateCount(); });
      $('#att-none', d).addEventListener('click', () => { boxes.forEach((b) => { b.checked = false; }); updateCount(); });
      $('#att-search', d).addEventListener('input', (e) => {
        const q = norm(e.target.value);
        d.querySelectorAll('.attend-row').forEach((r) => { r.hidden = q && !r.dataset.name.includes(q); });
      });
      $('#att-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try {
          await api.saveAttendance(ev.id, boxes.map((b) => ({ user_id: b.value, present: b.checked })));
          dlg.close();
          toast('Presença salva');
          await after();
        } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  // ---------- Painel de frequência (oficiais e líder) ----------

  // type: '' = todos, 'none' = eventos sem tipo, ou o id do tipo
  const F = { days: 30, type: '', sort: 'pct', dir: 1 };
  let FQ_DATA = null; // { days, all }: trocar o tipo ou a ordem não busca de novo
  const FQ_MIN = 3; // com menos eventos contados, o percentual ainda diz pouco
  const FQ_SORT_ICON = '<svg class="fq-sort-ic" viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M2 4l3-3 3 3M2 6l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function computeFrequency(events, members) {
    return members.map((m) => {
      const joined = Date.parse(m.created_at || 0) || 0;
      const row = { m, total: 0, present: 0, confirmed: 0, noShow: 0, declined: 0, noAnswer: 0, away: 0, last: null, history: [] };
      events.forEach((ev) => {
        if (!ev.attendance.length || Date.parse(ev.starts_at) < joined) return;
        const was = ev.attendance.some((a) => a.user_id === m.id && a.present);
        const r = ev.rsvps.find((x) => x.user_id === m.id);
        if (r?.absence_id && !was) { row.away++; row.history.push({ ev, away: true }); return; } // ausência programada: fica fora da frequência
        row.total++;
        if (was) { row.present++; if (!row.last) row.last = ev.starts_at; }
        if (r?.going) row.confirmed++;
        if (r?.going && !was) row.noShow++;
        if (r && !r.going) row.declined++;
        if (!r) row.noAnswer++;
        row.history.push({ ev, was, r });
      });
      row.pct = row.total ? row.present / row.total : null;
      return row;
    });
  }

  // keep = redesenha a partir dos dados já carregados, mantendo rolagem e foco
  async function viewFrequency(keep) {
    if (!can('freq_view')) { location.hash = '#/'; return; }
    const page = main.querySelector('.fq-page');
    if (!keep || !page || !FQ_DATA || FQ_DATA.days !== F.days) {
      // Trocar o período mantém a tela antiga, esmaecida, até os dados novos chegarem
      if (keep && page) { page.setAttribute('aria-busy', 'true'); page.classList.add('is-busy'); } else { keep = false; loading(); }
      const since = F.days ? new Date(Date.now() - F.days * 86400000).toISOString() : null;
      try {
        FQ_DATA = { days: F.days, all: await api.history(since) };
      } catch (err) {
        main.innerHTML = `<div class="card empty">Não foi possível carregar a frequência${err?.message ? ` (${esc(err.message)})` : ''}.<br><br><button type="button" class="btn" id="fq-retry">Tentar de novo</button></div>`;
        $('#fq-retry').addEventListener('click', () => viewFrequency());
        return;
      }
      if (!location.hash.startsWith('#/frequencia')) return; // saiu da página enquanto carregava
    }
    const all = FQ_DATA.all;
    const hasUntyped = all.some((e) => !e.type_id);
    if (F.type === 'none' && !hasUntyped) F.type = '';
    // Torre Amaldiçoada não cabe o clã inteiro: fica fora de "Todos os tipos" (só aparece filtrando por ela)
    const outOfFreq = (e) => norm(typeName(e.type_id)) === 'torre amaldicoada';
    const events = all.filter((e) => (!F.type ? !outOfFreq(e) : F.type === 'none' ? !e.type_id : e.type_id === Number(F.type)));
    const regCount = (id) => all.filter((e) => e.type_id === id && e.attendance.length).length;
    const filterLabel = !F.type ? 'todos os eventos' : F.type === 'none' ? 'eventos sem tipo' : typeName(Number(F.type));
    const period = F.days ? `últimos ${F.days} dias` : 'todo o histórico';
    const withAtt = events.filter((e) => e.attendance.length);
    const missing = events.filter((e) => !e.attendance.length);
    const rows = computeFrequency(events, activeMembers());
    const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;

    const dir = F.dir;
    const val = (r) => ({
      name: displayName(r.m).toLowerCase(), pct: r.pct ?? -1, present: r.present, total: r.total,
      noShow: r.noShow, noAnswer: r.noAnswer, last: r.last ? Date.parse(r.last) : 0,
    }[F.sort]);
    rows.sort((a, b) => {
      // Quem ainda não tem eventos contados vai sempre para o fim
      if (!a.total !== !b.total) return a.total ? -1 : 1;
      const x = val(a); const y = val(b);
      const c = typeof x === 'string' ? x.localeCompare(y, 'pt-BR') : x - y;
      return (dir * c) || byName(a.m, b.m);
    });

    const counted = rows.filter((r) => r.total);
    const solid = counted.filter((r) => r.total >= FQ_MIN);
    const avgPct = counted.length ? counted.reduce((s, r) => s + r.pct, 0) / counted.length : null;
    const low = solid.filter((r) => r.pct < 0.5).length;
    const totalNoShow = rows.reduce((s, r) => s + r.noShow, 0);
    // Quem cobrar: abaixo de 50% ou que confirmou e faltou 2+ vezes, com pelo menos FQ_MIN eventos contados
    const due = solid.filter((r) => r.pct < 0.5 || r.noShow >= 2)
      .sort((a, b) => a.pct - b.pct || b.noShow - a.noShow || byName(a.m, b.m));
    const few = (r) => r.total > 0 && r.total < FQ_MIN;
    const pctClass = (p, r) => (p == null || (r && few(r)) ? 'muted' : p >= 0.75 ? 'c-yes' : p >= 0.5 ? 'c-gold' : 'c-no');
    const pctText = (p) => (p == null ? '—' : `${Math.round(p * 100)}%`);
    const dueWhy = (r) => [r.pct < 0.5 ? `faltou ${r.total - r.present} de ${r.total}` : '', r.noShow ? `confirmou e faltou ${r.noShow}x` : ''].filter(Boolean).join(' · ');
    const th = (key, label, cls = '') => `<th scope="col" role="columnheader" class="${cls}" aria-sort="${F.sort === key ? (F.dir === 1 ? 'ascending' : 'descending') : 'none'}">
      <button type="button" class="th-sort" data-sort="${key}">${label}${FQ_SORT_ICON}</button></th>`;

    // Últimos 8 eventos com presença registrada, do mais antigo ao mais recente
    const recent = withAtt.slice(0, 8).reverse();
    const dotKind = (h) => (!h ? 'na' : h.away ? 'away' : h.was ? 'yes' : h.r?.going ? 'noshow' : 'no');
    const DOT_WHY = { na: 'ainda não era membro', away: 'ausência programada', yes: 'presente', noshow: 'confirmou e faltou', no: 'faltou' };
    const dots = (r) => recent.map((ev) => {
      const h = r.history.find((x) => x.ev.id === ev.id);
      const k = dotKind(h);
      const why = k === 'no' ? (h.r ? 'avisou que não ia' : 'faltou sem responder') : DOT_WHY[k];
      return `<span class="dot ${k}" aria-hidden="true" title="${esc(ev.title)} ${fmtShortDate(ev.starts_at)}: ${why}">${k === 'na' ? '–' : ''}</span>`;
    }).join('');
    const dotsLabel = (r) => {
      const n = {};
      recent.forEach((ev) => { const k = dotKind(r.history.find((x) => x.ev.id === ev.id)); n[k] = (n[k] || 0) + 1; });
      const parts = ['yes', 'noshow', 'no', 'away', 'na'].filter((k) => n[k]).map((k) => `${n[k]} ${DOT_WHY[k]}`);
      return `Últimos ${pl(recent.length, 'evento', 'eventos')}: ${parts.join(', ')}`;
    };

    // Ordenar no celular e em telas médias (a tabela vira cartões e o cabeçalho some)
    const SORTS = [['pct:1', 'Frequência (menor primeiro)'], ['pct:-1', 'Frequência (maior primeiro)'], ['name:1', 'Nome'],
      ['noShow:-1', 'Confirmou e faltou (mais vezes)'], ['noAnswer:-1', 'Sem resposta (mais vezes)'], ['present:-1', 'Presenças (mais)'], ['last:-1', 'Última presença (mais recente)']];
    const curSort = `${F.sort}:${F.dir}`;
    const SORT_NAME = { name: 'Nome', pct: 'Frequência', present: 'Presenças', noShow: 'Confirmou e faltou', noAnswer: 'Sem resposta', last: 'Última presença' };
    const sortOpts = [...SORTS, ...(SORTS.some(([v]) => v === curSort) ? [] : [[curSort, `${SORT_NAME[F.sort]} (${F.dir === 1 ? 'crescente' : 'decrescente'})`]])];

    const y = scrollY;
    const ae = document.activeElement;
    const focusSel = !keep || !main.contains(ae) ? null : ae.dataset?.sort ? `[data-sort="${ae.dataset.sort}"]` : ae.dataset?.fqDays != null ? `[data-fq-days="${ae.dataset.fqDays}"]` : ae.id ? `#${ae.id}` : null;

    main.innerHTML = `<div class="fq-page">
      <header class="pn-head">
        <div class="pn-title">
          <span class="pn-seal">${LOCK_ICON}Área restrita · líder e oficiais</span>
          <h1>Frequência</h1>
        </div>
        <p class="mb-kpis">
          <span><b>${withAtt.length}</b>${missing.length ? ` de ${withAtt.length + missing.length}` : ''} ${withAtt.length === 1 && !missing.length ? 'evento registrado' : 'eventos registrados'}</span>
          <span><b class="${pctClass(avgPct)}">${pctText(avgPct)}</b> frequência média</span>
          <span><b class="${low ? 'c-no' : ''}">${low}</b> abaixo de 50%</span>
          <span><b class="${totalNoShow ? 'c-gold' : ''}">${totalNoShow}</b> ${totalNoShow === 1 ? 'vez' : 'vezes'} que alguém confirmou e faltou</span>
        </p>
        <div class="pn-actions">
          <button type="button" class="btn" id="f-copy" title="Copia a frequência de todos, da menor para a maior, formatada para o Discord">Copiar frequência</button>
        </div>
      </header>
      <div class="fq-filters">
        <div class="rv-seg" role="group" aria-label="Período">
          ${[[30, '30 dias'], [60, '60 dias'], [90, '90 dias'], [0, 'Todo o histórico']].map(([v, l]) => `<button type="button" data-fq-days="${v}" aria-pressed="${F.days === v}">${l}</button>`).join('')}
        </div>
          <select class="inline" id="fq-type" aria-label="Tipo de evento">
            <option value="">Todos os tipos${all.some(outOfFreq) ? ' (sem Torre Amaldiçoada)' : ''}</option>
            ${state.types.map((t) => `<option value="${t.id}" ${F.type === String(t.id) ? 'selected' : ''}>${esc(t.name)} (${pl(regCount(t.id), 'registrado', 'registrados')})</option>`).join('')}
            ${hasUntyped ? `<option value="none" ${F.type === 'none' ? 'selected' : ''}>Sem tipo</option>` : ''}
          </select>
      </div>

      ${missing.length ? `<div class="card attend-sum warn">
        <b>${missing.length === 1 ? '1 evento sem presença registrada' : `${missing.length} eventos sem presença registrada`}</b> (não ${missing.length === 1 ? 'entra' : 'entram'} na conta):
        ${missing.map((e) => `<a href="#/evento/${e.id}">${esc(e.title)} ${fmtShortDate(e.starts_at)}</a>`).join(' · ')}
      </div>` : ''}

      ${withAtt.length ? `
      <section class="fq-sec" aria-labelledby="fq-due-h">
        <div class="fq-sec-head">
          <h2 id="fq-due-h">Quem cobrar${due.length ? ` <span class="muted">(${due.length})</span>` : ''}</h2>
          ${due.length ? '<button type="button" class="btn small" id="fq-copy-due">Copiar lista para o Discord</button>' : ''}
        </div>
        <div class="card fq-due">
        <p class="muted small">Abaixo de 50% de frequência ou que confirmaram e faltaram 2 vezes ou mais, contando só quem tem pelo menos ${FQ_MIN} eventos registrados.</p>
        ${withAtt.length < FQ_MIN ? `<p class="fq-note">Só ${pl(withAtt.length, 'evento registrado', 'eventos registrados')} neste filtro: ainda é cedo para cobrar alguém. Aumente o período ou escolha outro tipo.</p>`
          : due.length ? `<ul class="fq-due-list">${due.map((r) => `<li>${avatar(r.m)}<a class="member-link" href="#/membro/${encodeURIComponent(r.m.id)}">${esc(displayName(r.m))}</a>
            <b class="${pctClass(r.pct)}">${pctText(r.pct)}</b><span class="muted small">${dueWhy(r)}</span></li>`).join('')}</ul>`
          : '<p class="fq-note">Ninguém para cobrar neste período.</p>'}
        </div>
      </section>

      <section class="fq-sec" aria-labelledby="fq-all-h">
      <div class="fq-sec-head"><h2 id="fq-all-h">Todos os membros <span class="muted">(${rows.length})</span></h2></div>

      <p class="muted small fq-legend">Últimos eventos, do mais antigo ao mais recente:
        <span><span class="dot yes" aria-hidden="true"></span> presente</span>
        <span><span class="dot noshow" aria-hidden="true"></span> confirmou e faltou</span>
        <span><span class="dot no" aria-hidden="true"></span> faltou (avisou ou não respondeu)</span>
        <span><span class="dot away" aria-hidden="true"></span> ausência programada</span>
        <span><span class="dot na" aria-hidden="true">–</span> ainda não era membro</span>
        <span class="fq-rule">Só contam eventos com presença registrada e posteriores à entrada de cada membro. Ausências programadas ficam fora da conta.</span></p>

      <label class="fq-sort-sel"><span class="muted small">Ordenar por</span>
        <select id="fq-sort-sel" class="inline">${sortOpts.map(([v, l]) => `<option value="${v}" ${v === curSort ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </label>
      <div class="card table-wrap fq-wrap">
        <table class="freq" role="table">
          <caption class="sr">Frequência de cada membro ativo (${esc(filterLabel)}, ${period}). Os botões do cabeçalho ordenam a lista.</caption>
          <thead role="rowgroup"><tr role="row">
            ${th('name', 'Membro')}
            ${th('pct', 'Frequência')}
            ${th('present', 'Presenças', 'num')}
            ${th('noShow', 'Confirmou e faltou', 'num')}
            ${th('noAnswer', 'Sem resposta', 'num')}
            <th scope="col" role="columnheader"><span class="th-label">Últimos eventos</span></th>
            ${th('last', 'Última presença')}
          </tr></thead>
          <tbody role="rowgroup">
            ${rows.map((r) => `<tr role="row">
              <th scope="row" role="rowheader" class="fq-c-name"><div class="fq-who">${avatar(r.m)}<span class="name"><a class="member-link" href="#/membro/${encodeURIComponent(r.m.id)}">${esc(displayName(r.m))}</a>${medalsHtml(r.m.id)}${r.m.char_class ? ` ${classTag(r.m.char_class)}` : ''}</span></div></th>
              <td role="cell" class="fq-c-pct"><div class="pct"><b class="${pctClass(r.pct, r)}">${pctText(r.pct)}</b><span class="pct-bar"><span class="${pctClass(r.pct, r)}" style="width:${Math.round((r.pct || 0) * 100)}%"></span></span></div>${few(r) ? '<small class="muted fq-few">poucos eventos</small>' : !r.total && r.away ? '<small class="muted fq-few">só ausências programadas</small>' : ''}</td>
              <td role="cell" class="num" data-l="Presenças">${r.present}<span class="muted">/${r.total}</span></td>
              <td role="cell" class="num ${r.noShow ? 'c-gold' : 'muted'}" data-l="Confirmou e faltou">${r.noShow}</td>
              <td role="cell" class="num ${r.noAnswer ? '' : 'muted'}" data-l="Sem resposta">${r.noAnswer}</td>
              <td role="cell" class="fq-c-dots"><div class="dots" role="img" aria-label="${esc(dotsLabel(r))}">${dots(r)}</div></td>
              <td role="cell" class="muted small fq-c-last" data-l="Última presença">${r.last ? fmtShortDate(r.last) : '—'}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      </section>`
      : '<div class="card empty">Nenhum evento com presença registrada neste período.<br><br>Abra um evento que já aconteceu e clique em “Registrar presença”.</div>'}
    </div>`;

    if (keep) {
      scrollTo(0, y);
      if (focusSel) main.querySelector(focusSel)?.focus({ preventScroll: true });
    }

    main.querySelectorAll('[data-fq-days]').forEach((b) => b.addEventListener('click', () => {
      if (F.days === Number(b.dataset.fqDays)) return;
      F.days = Number(b.dataset.fqDays);
      viewFrequency(true);
    }));
    $('#fq-type').addEventListener('change', (e) => { F.type = e.target.value; viewFrequency(true); });
    $('#fq-sort-sel')?.addEventListener('change', (e) => {
      const [k, d] = e.target.value.split(':');
      F.sort = k; F.dir = Number(d);
      viewFrequency(true);
    });
    main.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.sort;
      // Frequência e nome começam do menor; os demais, do maior. Clicar de novo inverte.
      if (F.sort === k) F.dir *= -1; else { F.sort = k; F.dir = k === 'name' || k === 'pct' ? 1 : -1; }
      viewFrequency(true);
    }));
    const head = `${filterLabel}, ${period}, ${pl(withAtt.length, 'evento', 'eventos')}`;
    const line = (r) => `${displayName(r.m)}: ${pctText(r.pct)} (${r.present}/${r.total})${r.noShow ? ` · confirmou e faltou ${r.noShow}x` : ''}`;
    $('#f-copy').addEventListener('click', () => {
      const list = counted.slice().sort((a, b) => a.pct - b.pct || byName(a.m, b.m));
      copy([`**Frequência (${head})**`, ...list.map(line)].join('\n'), 'Frequência copiada');
    });
    $('#fq-copy-due')?.addEventListener('click', () => {
      copy([`**Frequência: quem cobrar (${head})**`, ...due.map(line)].join('\n'), 'Lista de cobrança copiada');
    });
  }

  // ---------- Painel de montagem de times ----------

  // slots = rascunho atual; orig = o que está salvo no banco
  const T = { ev: null, people: [], slots: new Map(), orig: new Map(), sel: null, sort: 'resonance', cls: '', focus: null, flash: null, adv: false, q: '', min: {} };

  // ---------- Filtro avançado da lista "Sem time": nome e mínimo de cada atributo ----------
  const advActive = () => (T.q.trim() ? 1 : 0) + ATTRS.filter((a) => T.min[a.key] > 0).length;
  const advMatch = (p) => (!T.q.trim() || norm(p.name).includes(norm(T.q)))
    && ATTRS.every((a) => !(T.min[a.key] > 0) || (Number(p.build[a.key]) || 0) >= T.min[a.key]);
  function advFilterHtml() {
    const n = advActive();
    return `<button type="button" class="link-btn pool-adv-toggle" id="pool-adv-toggle" aria-expanded="${T.adv}" aria-controls="pool-adv">Filtro avançado${n ? ` (${n})` : ''}</button>
      <div class="pool-adv" id="pool-adv" ${T.adv ? '' : 'hidden'}>
        <input type="search" id="adv-q" placeholder="Nome do membro" aria-label="Buscar pelo nome do membro" value="${esc(T.q)}" autocomplete="off">
        <div class="adv-min" role="group" aria-label="Valor mínimo de cada atributo">
          ${ATTRS.map((a) => `<label title="${esc(a.label)} mínima"><span>${a.short} mín.</span><input type="text" inputmode="numeric" data-min="${a.key}" value="${T.min[a.key] ? fmtNum(T.min[a.key]) : ''}" placeholder="—" aria-label="${esc(a.label)} mínima"></label>`).join('')}
        </div>
        <div class="adv-foot"><span class="muted small" id="adv-count" aria-live="polite"></span><button type="button" class="link-btn" id="adv-clear" ${n ? '' : 'hidden'}>Limpar filtro</button></div>
      </div>`;
  }
  // Esconde/mostra os membros da lista sem redesenhar a página (o campo não perde o foco)
  function applyAdvFilter() {
    const list = main.querySelector('#pool .pool-list');
    if (!list) return;
    const byId = new Map(T.people.map((p) => [p.id, p]));
    const chips = [...list.querySelectorAll('.chip[data-uid]')];
    let shown = 0;
    chips.forEach((c) => { const ok = advMatch(byId.get(c.dataset.uid)); c.hidden = !ok; if (ok) shown++; });
    const n = advActive();
    let empty = list.querySelector('.adv-empty');
    if (n && chips.length && !shown) {
      if (!empty) { empty = document.createElement('p'); empty.className = 'muted small center adv-empty'; list.append(empty); }
      empty.textContent = 'Ninguém da lista atende a esse filtro.';
    } else empty?.remove();
    const cnt = $('#adv-count');
    if (cnt) cnt.textContent = n ? `Mostrando ${shown} de ${chips.length}` : '';
    // Com filtro (classe ou avançado), o título diz quantos aparecem do total sem time
    const total = T.people.filter((p) => !T.slots.has(p.id)).length;
    const h = $('#pool-h');
    if (h) h.textContent = (T.cls || n) && shown !== total ? `Sem time (${shown} de ${total})` : `Sem time (${total})`;
    const tg = $('#pool-adv-toggle');
    if (tg) tg.textContent = `Filtro avançado${n ? ` (${n})` : ''}`;
    $('#adv-clear')?.toggleAttribute('hidden', !n);
  }
  function bindAdvFilter() {
    $('#pool-adv-toggle')?.addEventListener('click', () => {
      T.adv = !T.adv;
      $('#pool-adv').hidden = !T.adv;
      $('#pool-adv-toggle').setAttribute('aria-expanded', T.adv);
      if (T.adv) $('#adv-q').focus();
    });
    $('#adv-q')?.addEventListener('input', (e) => { T.q = e.target.value; applyAdvFilter(); });
    main.querySelectorAll('[data-min]').forEach((inp) => inp.addEventListener('input', () => {
      const v = Number(inp.value.replace(/\D/g, ''));
      T.min[inp.dataset.min] = v > 0 ? v : 0;
      applyAdvFilter();
    }));
    $('#adv-clear')?.addEventListener('click', () => {
      T.q = ''; T.min = {};
      $('#adv-q').value = '';
      main.querySelectorAll('[data-min]').forEach((i) => { i.value = ''; });
      applyAdvFilter();
      $('#adv-q').focus();
    });
  }

  // Alerta: a mesma pessoa controla 2+ contas confirmadas neste evento (dono e/ou piloto)
  function samePilotGroups() {
    const byPerson = new Map();
    T.people.forEach((p) => controllersOf(p.profile).forEach((c) => {
      if (!byPerson.has(c)) byPerson.set(c, []);
      byPerson.get(c).push(p);
    }));
    return [...byPerson].filter(([, accs]) => accs.length > 1);
  }
  function samePilotBanner() {
    const n = samePilotGroups().length;
    if (!n) return '';
    return `<button type="button" class="tm-flag warn tm-flag-btn" id="btn-same-pilot" aria-haspopup="dialog">🧑‍✈️ ${n} ${n === 1 ? 'piloto' : 'pilotos'} em mais de uma conta</button>`;
  }
  // Janela com cada piloto e as contas confirmadas dele, na ordem dos times
  function openSamePilotDialog() {
    const order = teamNames(T.ev);
    const pos = (a) => (T.slots.has(a.id) ? order.indexOf(T.slots.get(a.id)) : 999);
    const groups = samePilotGroups().map(([c, accs]) => [c, accs.slice().sort((a, b) => pos(a) - pos(b) || a.name.localeCompare(b.name, 'pt-BR'))])
      .sort((a, b) => b[1].length - a[1].length);
    openDialog(`
      <div class="stack sp-dlg">
        <h2>🧑‍✈️ Mesmo piloto em mais de uma conta</h2>
        <p class="muted small" style="margin:0">Estas contas confirmadas são jogadas pela mesma pessoa. Confira se ela consegue jogar com todas ao mesmo tempo.</p>
        ${groups.map(([c, accs]) => {
          const rooms = new Set(accs.map((a) => T.slots.get(a.id)).filter(Boolean)).size;
          const out = accs.filter((a) => !T.slots.has(a.id)).length;
          return `<section class="sp-group">
            <h3>${esc(displayName(memberById(c)))} <span class="muted small">· ${accs.length} contas${rooms ? ` em ${rooms} ${rooms === 1 ? 'time' : 'times'}` : ''}${out ? ` · ${out} sem time` : ''}</span></h3>
            <ul class="sp-list">${accs.map((a) => `<li>${classTag(a.build.char_class)}<span class="sp-name">${esc(a.name)}</span>${T.slots.has(a.id) ? `<span class="sp-team">${esc(T.slots.get(a.id))}</span>` : '<span class="sp-team none">Sem time</span>'}</li>`).join('')}</ul>
          </section>`;
        }).join('')}
        <div class="row end"><button type="button" class="btn primary" data-close>Entendi</button></div>
      </div>`);
  }

  async function viewTeams(id) {
    if (!can('teams_build')) { location.hash = `#/evento/${id}`; return; }
    loading();
    const ev = await api.event(id);
    if (!ev) { main.innerHTML = '<div class="card empty">Evento não encontrado.<br><br><a href="#/">Voltar</a></div>'; return; }
    // Outro evento: os filtros da lista "Sem time" começam limpos (no mesmo evento, continuam como estavam)
    if (T.ev?.id !== ev.id) { T.cls = ''; T.q = ''; T.min = {}; T.adv = false; }
    T.ev = ev;
    state.pilots = await api.pilots().catch(() => state.pilots || []);
    T.people = goingPeople(ev);
    T.slots = new Map((ev.team_slots || []).map((s) => [s.user_id, s.team]));
    T.orig = new Map(T.slots);
    T.sel = null;
    T.log = await api.eventLog(id).catch((e) => { console.warn('histórico do evento', e); return []; });
    T.restr = (await api.warRestrictions().catch(() => [])).filter(restrActive); // sem o SQL novo: nenhuma restrição
    renderTeams();
  }

  function sortedPool() {
    const pool = T.people.filter((p) => !T.slots.has(p.id) && (!T.cls || p.build.char_class === T.cls));
    const n = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
    if (T.sort === 'name') return pool.sort(n);
    if (T.sort === 'class') return pool.sort((a, b) => (a.build.char_class || 'zz').localeCompare(b.build.char_class || 'zz') || n(a, b));
    return pool.sort((a, b) => (b.build[T.sort] ?? -1) - (a.build[T.sort] ?? -1));
  }

  function classSummary() {
    const n = (k) => T.people.filter((p) => p.build.char_class === k).length;
    const parts = CLASSES.filter((c) => n(c.key)).map((c) => `<span>${classTag(c.key)} ${n(c.key)}</span>`);
    return parts.length ? `<div class="class-sum small">${parts.join('')}</div>` : '';
  }

  function renderTeams() {
    const { ev } = T;
    const assigned = T.people.filter((p) => T.slots.has(p.id)).length;
    const pool = sortedPool();
    const capacity = teamNames(ev).length * teamSize(ev);
    const finished = !isOpen(ev);

    const free = Math.max(0, capacity - assigned);
    const nWd = T.people.filter((p) => p.wd).length;
    const unassigned = T.people.length - assigned;
    const flags = [
      samePilotBanner(),
      ev.teams_locked ? '<details class="tm-flag"><summary>🔒 Times travados</summary><div>Quem está escalado não consegue sair sozinho: precisa enviar um pedido de saída, que aparece na página do evento. Você continua podendo editar os times.</div></details>' : '',
      (() => { const bad = ev.team_format === 'guerra' ? T.people.filter((p) => restrIn(p.id, T.slots.get(p.id))) : [];
        return bad.length ? `<details class="tm-flag warn"><summary>🚫 ${bad.length} ${bad.length === 1 ? 'membro escalado' : 'membros escalados'} contra uma restrição</summary><div>${bad.map((p) => `<b>${esc(p.name)}</b> em ${esc(T.slots.get(p.id))} · ${esc(restrText(restrIn(p.id, T.slots.get(p.id))))}`).join('<br>')}<br>A restrição é só um aviso: dá para manter se for necessário.</div></details>` : ''; })(),
      nWd ? `<details class="tm-flag warn"><summary>⚠ ${nWd} ${nWd === 1 ? 'pedido de saída' : 'pedidos de saída'}</summary><div>${nWd === 1 ? '1 membro pediu' : `${nWd} membros pediram`} para sair. Decida na <a href="#/evento/${ev.id}">página do evento</a>.</div></details>` : '',
    ].filter(Boolean).join('');
    const head = `
      <p class="tm-back"><a href="#/evento/${ev.id}">← Voltar ao evento</a></p>
      ${finished ? '<div class="lock-banner warn finished-banner">⚠ <b>Evento já finalizado.</b> Você está revisando os times de um evento encerrado. O que for salvo aqui altera o histórico de quem participou de cada time.</div>' : ''}
      <header class="pn-head tm-head">
        <div class="pn-title">
          <span class="pn-seal">${LOCK_ICON}Área restrita · líder e oficiais</span>
          <h1>${finished ? 'Revisar times' : 'Times'} · ${esc(ev.title)}</h1>
          <span class="muted small">${esc(fmtDay(ev.starts_at))} · ${fmtTime(ev.starts_at)}</span>
        </div>
        <p class="mb-kpis">
          <span><b>${T.people.length}</b> ${T.people.length === 1 ? 'confirmado' : 'confirmados'}</span>
          ${ev.team_format ? `<span><b>${assigned}</b> em times</span>
          <span class="${unassigned ? 'mb-kpi-todo' : ''}"><b>${unassigned}</b> sem time</span>
          <span><b>${free}</b> ${free === 1 ? 'vaga livre' : 'vagas livres'}</span>` : ''}
        </p>
        ${ev.team_format ? `<div class="pn-actions">
          <button type="button" class="btn small primary" id="btn-suggest" title="Monta uma sugestão de times pela Ressonância">✨ Sugerir times</button>
          <button type="button" class="btn small" id="btn-copy-teams">📋 Copiar times</button>
          ${can('teams_lock') ? `<button type="button" class="btn small ${ev.teams_locked ? 'locked' : ''}" id="btn-lock" aria-pressed="${!!ev.teams_locked}" title="${ev.teams_locked ? 'Destravar: membros voltam a poder sair sozinhos' : 'Travar: quem está escalado só sai pedindo ao oficial'}">${ev.teams_locked ? '🔒 Travados' : '🔓 Travar times'}</button>` : ''}
          <button type="button" class="btn small ghost danger" id="btn-clear" title="Tira todos os membros dos times (só vale depois de salvar)">Limpar</button>
        </div>` : ''}
      </header>
      ${ev.team_format ? `<div class="tm-tools">
        <div class="tm-format">
          <span class="muted small" id="tm-fmt-l">Formato:</span>
          <div class="rv-seg" role="group" aria-labelledby="tm-fmt-l">
            <button type="button" data-format="guerra" aria-pressed="${ev.team_format === 'guerra'}">Guerra</button>
            <button type="button" data-format="rito" aria-pressed="${ev.team_format === 'rito'}">Outros</button>
          </div>
          ${ev.team_format === 'rito' ? `<label class="inline-label muted small">Times
            <select class="inline" id="rite-count">${Array.from({ length: RITE_MAX }, (_, i) => i + 1).map((n) => `<option ${n === (ev.team_count || RITE_MAX) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
          <span class="muted small">${teamNames(ev).length} ${teamNames(ev).length === 1 ? 'time' : 'times'} de ${teamSize(ev)}</span>
        </div>
        <div class="tm-view">
          <span class="muted small" id="tm-view-l">Nos times:</span>
          <div class="rv-seg" role="group" aria-labelledby="tm-view-l">
            <button type="button" data-agg="avg" aria-pressed="${aggMode() === 'avg'}" title="Média dos atributos de cada time">Média</button>
            <button type="button" data-agg="sum" aria-pressed="${aggMode() === 'sum'}" title="Soma dos atributos de cada time">Totalizador</button>
            <button type="button" data-agg="hide" aria-pressed="${aggMode() === 'hide'}" title="Mostrar só nome e classe de cada membro">Ocultar</button>
          </div>
        </div>
        ${flags ? `<div class="tm-flags">${flags}</div>` : ''}
      </div>
      ${saveBar()}` : ''}`;

    if (!ev.team_format) {
      main.innerHTML = `<div class="tm-page">${head}<div class="card empty">
        <p>Escolha o formato dos times para este evento:</p>
        <div class="row" style="justify-content:center;gap:16px;margin-top:12px">
          <button class="btn primary big" data-format="guerra">Guerra<small>12 times · Exaltação, Eminência, Renome, Orgulho</small></button>
          <button class="btn primary big" data-format="rito">Outros<small>até 10 times · nomes editáveis</small></button>
        </div></div></div>`;
      bindTeamControls();
      return;
    }

    main.innerHTML = `<div class="tm-page">${head}
      <p class="muted small hint">Clique em um membro e depois em <b>Colocar aqui</b> no time (ou arraste). Esc solta a seleção. Para tirar do time, use o × ou arraste de volta para a lista.${ev.team_format === 'rito' ? ' Para renomear um time (ex.: “Revenge”), clique no ✏️ ao lado do nome.' : ''}</p>
      <div class="tb">
        <aside class="pool card${T.sel && T.slots.has(T.sel) ? ' target' : ''}" id="pool" aria-labelledby="pool-h">
          <div class="pool-head">
            <h2 id="pool-h" class="pool-title">Sem time (${T.people.length - assigned})</h2>
            <div class="row">
              <select class="inline" id="pool-sort" aria-label="Ordenar">
                ${ATTRS.map((a) => `<option value="${a.key}" ${T.sort === a.key ? 'selected' : ''}>${a.label}</option>`).join('')}
                <option value="class" ${T.sort === 'class' ? 'selected' : ''}>Classe</option>
                <option value="name" ${T.sort === 'name' ? 'selected' : ''}>Nome</option>
              </select>
              <select class="inline" id="pool-class" aria-label="Filtrar classe">
                <option value="">Classe: todas</option>
                ${CLASSES.map((c) => `<option value="${c.key}" ${T.cls === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
              </select>
            </div>
            ${advFilterHtml()}
          </div>
          <div class="pool-list">
            ${pool.map((p) => chip(p, { draggable: true, selected: T.sel === p.id, medals: true, restr: true })).join('')
              || `<p class="muted small center">${!T.people.length ? 'Ninguém confirmou presença ainda.' : T.cls && T.people.length > assigned ? `Ninguém de ${esc(CLASS[T.cls]?.label || 'esta classe')} sem time.` : 'Todos os confirmados já estão em times.'}</p>`}
          </div>
          ${classSummary()}
        </aside>
        <section class="teams-area" aria-label="Times">${teamsHtml(ev, T.people, T.slots, { editable: true, sel: T.sel, renamable: ev.team_format === 'rito', edits: lastRoomEdits(T.log) })}</section>
      </div>${selBar()}</div>`;
    main.querySelector('.tm-page').classList.toggle('has-sel', !!T.sel);
    // Destaca quem foi movido e ainda não foi salvo; quem acabou de entrar pisca uma vez
    main.querySelectorAll('.chip[data-uid]').forEach((c) => {
      if ((T.orig.get(c.dataset.uid) ?? null) !== (T.slots.get(c.dataset.uid) ?? null)) c.classList.add('changed');
      if (T.flash && c.dataset.uid === T.flash) c.classList.add('just-in');
    });
    T.flash = null;
    bindTeamControls();
    applyAdvFilter();
    if (T.focus) { main.querySelector(T.focus)?.focus({ preventScroll: true }); T.focus = null; }
  }

  // ---------- Sugestão automática de times ----------
  // A força de cada membro é a Ressonância. Os mais fortes vão para as salas mais altas,
  // e as salas de uma mesma categoria (ex.: Exaltação 1, 2 e 3) ficam equilibradas entre si.

  const SUGGEST_MODES = {
    exaltacao: {
      label: 'Foco Exaltação',
      desc: 'Os mais fortes preenchem as 3 salas de Exaltação; depois Eminência, Renome e Orgulho.',
      rooms: { 'Exaltação': [1, 2, 3], 'Eminência': [1, 2, 3], 'Renome': [1, 2, 3], 'Orgulho': [1, 2, 3] },
    },
    '2x2': {
      label: 'Foco 2/2',
      desc: 'Exaltação 1 e 2 com os mais fortes (Exaltação 3 vazia). Eminência 1 e 2 em seguida (Eminência 3 vazia). Renome e Orgulho completas.',
      rooms: { 'Exaltação': [1, 2], 'Eminência': [1, 2], 'Renome': [1, 2, 3], 'Orgulho': [1, 2, 3] },
    },
    '1exaltacao': {
      label: 'Foco 1 Exaltação',
      desc: 'Os mais fortes só na Exaltação 1 (Exaltação 2 e 3 vazias). Eminência, Renome e Orgulho completas, sempre os mais fortes nas salas mais altas.',
      rooms: { 'Exaltação': [1], 'Eminência': [1, 2, 3], 'Renome': [1, 2, 3], 'Orgulho': [1, 2, 3] },
    },
    equilibrado: {
      label: 'Equilibrado',
      desc: 'Distribui os confirmados entre os times, deixando a Ressonância dos times o mais parecida possível.',
    },
  };

  const resOf = (p) => (Number.isFinite(p.build.resonance) ? p.build.resonance : 0);

  // Divide um grupo (já ordenado do mais forte para o mais fraco) entre salas de mesmo peso,
  // com quantidades iguais (diferença máxima de 1) e somas de Ressonância equilibradas.
  function balanceInto(roomCount, chunk) {
    const size = Array.from({ length: roomCount }, (_, r) => Math.floor(chunk.length / roomCount) + (r < chunk.length % roomCount ? 1 : 0));
    const groups = Array.from({ length: roomCount }, () => []);
    const sum = Array(roomCount).fill(0);
    for (const p of chunk) {
      let best = -1;
      for (let r = 0; r < roomCount; r++) if (groups[r].length < size[r] && (best < 0 || sum[r] < sum[best])) best = r;
      groups[best].push(p); sum[best] += resOf(p);
    }
    // Ajuste fino: troca membros entre a sala mais forte e a mais fraca enquanto reduzir a diferença
    for (let it = 0; it < 500; it++) {
      let hi = 0; let lo = 0;
      for (let r = 1; r < roomCount; r++) { if (sum[r] > sum[hi]) hi = r; if (sum[r] < sum[lo]) lo = r; }
      const diff = sum[hi] - sum[lo];
      if (diff <= 0) break;
      let swap = null; let bestNew = diff;
      for (const a of groups[hi]) {
        for (const b of groups[lo]) {
          const d = resOf(a) - resOf(b);
          if (d > 0 && Math.abs(diff - 2 * d) < bestNew) { bestNew = Math.abs(diff - 2 * d); swap = [a, b, d]; }
        }
      }
      if (!swap) break;
      const [a, b, d] = swap;
      groups[hi][groups[hi].indexOf(a)] = b; groups[lo][groups[lo].indexOf(b)] = a;
      sum[hi] -= d; sum[lo] += d;
    }
    return groups;
  }

  function suggestTeams(modeKey) {
    const pool = [...T.people].sort((a, b) => resOf(b) - resOf(a) || a.name.localeCompare(b.name, 'pt-BR'));
    let tiers;
    if (modeKey === 'equilibrado') {
      const names = teamNames(T.ev);
      tiers = [names.slice(0, Math.max(1, Math.min(names.length, Math.ceil(pool.length / teamSize(T.ev)))))];
    } else {
      const m = SUGGEST_MODES[modeKey].rooms;
      tiers = WAR_GROUPS.map((g) => m[g].map((n) => `${g} ${n}`));
    }
    // Na Guerra, quem tem restrição numa categoria é pulado nela e entra na próxima permitida
    const slots = new Map();
    let rest = pool;
    for (const rooms of tiers) {
      if (!rest.length) break;
      const g = modeKey === 'equilibrado' ? null : groupOfRoom(rooms[0]);
      const ok = rest.filter((p) => !g || !restrFor(p.id).some((r) => r.war_group === g));
      const chunk = ok.slice(0, rooms.length * teamSize(T.ev));
      const taken = new Set(chunk.map((p) => p.id));
      rest = rest.filter((p) => !taken.has(p.id));
      balanceInto(rooms.length, chunk).forEach((members, r) => members.forEach((p) => slots.set(p.id, rooms[r])));
    }
    return { slots, left: rest.length, noRes: pool.filter((p) => !Number.isFinite(p.build.resonance)).length };
  }

  function openSuggestDialog() {
    const war = T.ev.team_format === 'guerra';
    const modes = war ? ['exaltacao', '2x2', '1exaltacao'] : ['equilibrado'];
    const capacity = (k) => (k === 'equilibrado' ? teamNames(T.ev).length : Object.values(SUGGEST_MODES[k].rooms).flat().length) * teamSize(T.ev);
    openDialog(`
      <form id="sg-form" class="stack">
        <h2>✨ Sugerir times</h2>
        <p class="muted small" style="margin:0">${T.people.length} confirmados. A força de cada membro é a <b>Ressonância</b>.
          ${war ? 'Os mais fortes vão para as salas mais altas, e as salas da mesma categoria ficam equilibradas entre si.' : ''}</p>
        <div class="sg-modes">
          ${modes.map((k, i) => `<label class="sg-mode">
            <input type="radio" name="mode" value="${k}" ${i === 0 ? 'checked' : ''}>
            <span><b>${SUGGEST_MODES[k].label}</b> <span class="muted small">· ${capacity(k)} vagas</span><br><span class="muted small">${SUGGEST_MODES[k].desc}</span></span>
          </label>`).join('')}
        </div>
        <p class="small" style="margin:0">${T.slots.size ? '⚠ A sugestão substitui a distribuição atual do rascunho. ' : ''}Nada é salvo até você revisar e clicar em <b>💾 Salvar</b>.</p>
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Aplicar sugestão</button>
        </div>
      </form>`, (d) => {
      $('#sg-form', d).addEventListener('submit', (e) => {
        e.preventDefault();
        const mode = d.querySelector('input[name="mode"]:checked').value;
        const { slots, left, noRes } = suggestTeams(mode);
        T.slots = slots;
        T.sel = null;
        dlg.close();
        renderTeams();
        const rooms = new Set(slots.values()).size;
        toast(`${SUGGEST_MODES[mode].label}: ${slots.size} membros em ${rooms} salas${left ? ` · ${left} sem vaga` : ''}${noRes ? ` · ${noRes} sem Ressonância informada` : ''}. Revise e salve.`);
      });
    });
  }

  function saveBar() {
    const n = dirtyCount();
    return `<div class="savebar${n ? ' dirty' : ''}">
      <span>${n
        ? `⚠ <b>${n}</b> ${n === 1 ? 'alteração não salva' : 'alterações não salvas'}.<span class="sb-more"> Os membros só veem os times depois de salvar.</span>`
        : '✔ Tudo salvo. Os membros já veem estes times.'}</span>
      <span class="spacer"></span>
      <button class="btn small ghost" id="btn-discard" ${n ? '' : 'disabled'}>Descartar</button>
      <button class="btn small primary" id="btn-save" ${n ? '' : 'disabled'}>💾 Salvar</button>
    </div>`;
  }

  // Celular: com um membro selecionado, uma faixa presa embaixo escolhe o time sem rolar a página até ele
  function selBar() {
    const p = T.sel && T.people.find((x) => x.id === T.sel);
    if (!p) return '';
    const size = teamSize(T.ev);
    const count = (t) => [...T.slots.values()].filter((x) => x === t).length;
    const here = T.slots.get(p.id);
    const opt = (t) => {
      const n = count(t);
      return `<option value="${esc(t)}" ${t === here || n >= size ? 'disabled' : ''}>${esc(t)} (${n}/${size})${t === here ? ' · está aqui' : n >= size ? ' · cheio' : ''}</option>`;
    };
    const names = teamNames(T.ev);
    const groups = T.ev.team_format === 'guerra'
      ? [...new Set(names.map((t) => t.replace(/\s+\d+$/, '')))].map((g) => `<optgroup label="${esc(g)}">${names.filter((t) => t.replace(/\s+\d+$/, '') === g).map(opt).join('')}</optgroup>`).join('')
      : names.map(opt).join('');
    return `<div class="tm-selbar" role="region" aria-label="Membro selecionado">
      <span class="tm-selbar-who"><small>Selecionado</small><b>${esc(p.name)}</b></span>
      <select class="inline" id="sel-put" aria-label="Colocar ${esc(p.name)} em">
        <option value="" selected disabled>Colocar em…</option>
        ${here ? '<option value="__pool">Sem time (tirar do time)</option>' : ''}
        ${groups}
      </select>
      <button type="button" class="btn small ghost" id="sel-cancel" aria-label="Soltar ${esc(p.name)}">×</button>
    </div>`;
  }

  function dirtyCount() {
    if (!T.ev) return 0;
    const ids = new Set([...T.orig.keys(), ...T.slots.keys()]);
    return [...ids].filter((u) => T.orig.get(u) !== T.slots.get(u)).length;
  }
  const teamsDirty = () => dirtyCount() > 0;

  async function saveTeams() {
    const btn = $('#btn-save');
    if (btn) btn.disabled = true;
    try {
      // Confere se outro oficial salvou mudanças enquanto você editava
      const fresh = await api.event(T.ev.id);
      const server = new Map((fresh.team_slots || []).map((s) => [s.user_id, s.team]));
      const same = server.size === T.orig.size && [...server].every(([u, t]) => T.orig.get(u) === t);
      let who = 'Outro oficial';
      if (!same) {
        const last = (await api.eventLog(T.ev.id).catch(() => [])).find((x) => x.kind === 'room' && x.actor && x.actor !== state.user.id);
        if (last) who = `${nameOf(last.actor)} (às ${fmtTime(last.at)})`;
      }
      if (!same && !(await confirmDialog(`${who} alterou estes times depois que você abriu a página. Salvar agora vai substituir essas alterações. Continuar?`, 'Substituir'))) {
        renderTeams(); return;
      }
      // Quem desmarcou presença nesse meio-tempo fica de fora
      const going = new Set(fresh.rsvps.filter((r) => r.going).map((r) => r.user_id));
      const slots = [...T.slots].filter(([u]) => going.has(u)).map(([user_id, team]) => ({ user_id, team }));
      const dropped = T.slots.size - slots.length;
      await api.saveTeams(T.ev.id, slots);
      toast(dropped ? `Times salvos. ${dropped} membro(s) desmarcaram presença e saíram dos times.` : 'Times salvos!');
      await viewTeams(T.ev.id);
    } catch (e) { fail(e); renderTeams(); }
  }

  // As mudanças ficam só no rascunho até clicar em "Salvar"
  const chipFocus = (uid) => `.chip[data-uid="${CSS.escape(uid)}"] .chip-main`;
  // Região "ao vivo" fora do conteúdo que é redesenhado, para o leitor de tela ouvir cada movimento
  function teamsSay(msg) {
    let el = document.getElementById('tm-live');
    if (!el) { el = document.createElement('p'); el.id = 'tm-live'; el.className = 'sr'; el.setAttribute('aria-live', 'polite'); document.body.append(el); }
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 30);
  }
  function assign(uid, team) {
    if (T.slots.get(uid) === team) { T.sel = null; T.focus = chipFocus(uid); renderTeams(); return; }
    const count = [...T.slots.values()].filter((t) => t === team).length;
    if (count >= teamSize(T.ev)) { toast(`${team} já está completo (${count}/${teamSize(T.ev)})`, true); return; }
    T.slots.set(uid, team);
    T.sel = null;
    T.flash = uid;
    T.focus = chipFocus(uid);
    renderTeams();
    teamsSay(`${T.people.find((p) => p.id === uid)?.name || 'Membro'} em ${team} (${count + 1}/${teamSize(T.ev)}). Ainda não salvo.`);
    const rr = T.ev.team_format === 'guerra' ? restrIn(uid, team) : null;
    if (rr) toast(`Atenção: ${T.people.find((p) => p.id === uid)?.name || 'este membro'} tem restrição em ${restrText(rr)}`, true);
  }
  function unassign(uid) {
    if (!T.slots.has(uid)) return;
    T.slots.delete(uid);
    T.sel = null;
    T.flash = uid;
    T.focus = chipFocus(uid);
    renderTeams();
    teamsSay(`${T.people.find((p) => p.id === uid)?.name || 'Membro'} voltou para Sem time. Ainda não salvo.`);
  }
  // Esc solta o membro selecionado
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !T.sel || !main.querySelector('.tm-page') || document.querySelector('dialog[open]')) return;
    const uid = T.sel;
    T.sel = null; T.focus = chipFocus(uid);
    renderTeams();
  });

  // Formato "Outros": renomear um time (vale na hora; quem está no time continua nele)
  function openRenameTeam(index) {
    if (teamsDirty()) { toast('Salve ou descarte as alterações antes de renomear um time', true); return; }
    const current = customTeamName(T.ev, index);
    openDialog(`
      <form id="rn-form" class="stack">
        <h2>Renomear time</h2>
        <div class="field">
          <label for="rn-name">Nome do time</label>
          <input id="rn-name" maxlength="${TEAM_NAME_MAX}" value="${esc(T.ev.team_names?.[index] || '')}" placeholder="Time ${index + 1}" autocomplete="off">
          <div class="muted small field-hint">Ex.: o nome de um clã, como “Revenge”. Deixe vazio para voltar a “Time ${index + 1}”. Até ${TEAM_NAME_MAX} caracteres.</div>
        </div>
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Salvar nome</button>
        </div>
      </form>`, (d) => {
      const input = $('#rn-name', d);
      input.focus(); input.select();
      $('#rn-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = input.value.trim();
        const next = customTeamName({ team_names: Object.assign([], T.ev.team_names, { [index]: name || null }) }, index);
        if (next === current) { dlg.close(); return; }
        if (teamNames(T.ev).some((t, i) => i !== index && norm(t) === norm(next))) { toast('Já existe um time com esse nome', true); return; }
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try {
          await api.renameTeam(T.ev.id, index, name);
          dlg.close();
          toast(`Time renomeado para “${next}”`);
          await viewTeams(T.ev.id);
        } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  async function changeFormat(format, count) {
    const ev = T.ev;
    const newCount = count ?? ev.team_count ?? RITE_MAX;
    if (format === ev.team_format && newCount === ev.team_count) return;
    if (teamsDirty()) {
      if (!(await confirmDialog('Você tem alterações não salvas nos times. Mudar o formato ou a quantidade de times descarta essas alterações. Continuar?', 'Continuar'))) { renderTeams(); return; }
      T.slots = new Map(T.orig);
    }
    let drop = null; // null = apagar todos
    if (format === ev.team_format) {
      const keep = new Set(teamNames({ ...ev, team_count: newCount }));
      drop = teamNames(ev).filter((t) => !keep.has(t));
      const affected = [...T.slots.values()].filter((t) => drop.includes(t)).length;
      if (affected && !(await confirmDialog(`${affected} membro(s) estão nos times que serão removidos e voltarão para “Sem time”. Continuar?`, 'Continuar'))) { renderTeams(); return; }
    } else if (T.slots.size && !(await confirmDialog(`Trocar para ${FORMAT_LABEL[format]} desfaz os times atuais (${T.slots.size} membros voltam para “Sem time”). Continuar?`, 'Trocar'))) {
      renderTeams(); return;
    }
    try {
      if (drop === null) { if (T.slots.size) await api.removeTeams(ev.id, null); } else if (drop.length) await api.removeTeams(ev.id, drop);
      await api.updateEvent(ev.id, { team_format: format, team_count: newCount, ...(format !== ev.team_format && ev.team_names ? { team_names: null } : {}) });
      await viewTeams(ev.id);
    } catch (e) { fail(e); }
  }

  function bindTeamControls() {
    main.querySelectorAll('[data-format]').forEach((b) => b.addEventListener('click', () => changeFormat(b.dataset.format)));
    $('#rite-count')?.addEventListener('change', (e) => changeFormat('rito', Number(e.target.value)));
    $('#pool-sort')?.addEventListener('change', (e) => { T.sort = e.target.value; renderTeams(); });
    $('#pool-class')?.addEventListener('change', (e) => { T.cls = e.target.value; renderTeams(); });
    bindAdvFilter();
    $('#btn-copy-teams')?.addEventListener('click', () => copy(teamsText(T.ev, T.people, T.slots), 'Times copiados — é só colar no WhatsApp'));
    $('#btn-clear')?.addEventListener('click', async () => {
      if (!T.slots.size) { toast('Ninguém está em time ainda'); return; }
      if (!(await confirmDialog('Tirar todos os membros dos times? (Só vale depois de clicar em Salvar.)', 'Limpar'))) return;
      T.slots.clear(); T.sel = null; renderTeams();
    });
    $('#btn-save')?.addEventListener('click', saveTeams);
    main.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openRenameTeam(Number(b.dataset.rename)); }));
    $('#btn-suggest')?.addEventListener('click', openSuggestDialog);
    $('#btn-same-pilot')?.addEventListener('click', openSamePilotDialog);
    $('#btn-lock')?.addEventListener('click', async () => {
      if (teamsDirty()) { toast('Salve ou descarte as alterações antes de travar/destravar os times', true); return; }
      const lock = !T.ev.teams_locked;
      const msg = lock
        ? 'Travar os times? Quem está escalado não poderá mais sair sozinho: terá que enviar um pedido de saída para os oficiais.'
        : 'Destravar os times? Os membros escalados voltam a poder mudar a resposta sozinhos (se o prazo ainda estiver aberto).';
      if (!(await confirmDialog(msg, lock ? 'Travar' : 'Destravar'))) return;
      try { await api.updateEvent(T.ev.id, { teams_locked: lock }); toast(lock ? 'Times travados' : 'Times destravados'); await viewTeams(T.ev.id); } catch (e) { fail(e); }
    });
    $('#btn-discard')?.addEventListener('click', async () => {
      if (!(await confirmDialog('Descartar as alterações e voltar aos times salvos?', 'Descartar'))) return;
      T.slots = new Map(T.orig); T.sel = null; renderTeams();
    });
    main.querySelectorAll('[data-agg]').forEach((b) => b.addEventListener('click', () => { setAggMode(b.dataset.agg); renderTeams(); }));

    // Clique: seleciona um membro; depois clique no time para colocá-lo lá
    main.querySelectorAll('.chip[data-uid]').forEach((c) => {
      // O botão interno recebe Enter e Espaço; o clique em qualquer parte do chip vale o mesmo
      const toggle = (e) => {
        if (e.target.closest('[data-unassign]')) return;
        e.stopPropagation();
        T.sel = T.sel === c.dataset.uid ? null : c.dataset.uid;
        T.focus = chipFocus(c.dataset.uid);
        renderTeams();
        if (T.sel) teamsSay(`${T.people.find((p) => p.id === T.sel)?.name || 'Membro'} selecionado. Escolha o time em “Colocar aqui”.`);
      };
      c.addEventListener('click', toggle);
      c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', c.dataset.uid); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
      c.addEventListener('dragend', () => c.classList.remove('dragging'));
    });
    main.querySelectorAll('[data-unassign]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); unassign(b.dataset.unassign); }));

    main.querySelectorAll('[data-put]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); if (T.sel) assign(T.sel, b.dataset.put); }));
    // Faixa do celular: a escolha leva o membro direto, e um aviso confirma onde ele ficou
    $('#sel-put')?.addEventListener('change', (e) => {
      const uid = T.sel;
      const name = T.people.find((p) => p.id === uid)?.name || 'Membro';
      if (!uid || !e.target.value) return;
      if (e.target.value === '__pool') { unassign(uid); toast(`${name} voltou para Sem time`); return; }
      const team = e.target.value;
      assign(uid, team);
      if (T.slots.get(uid) === team) toast(`${name} em ${team} (${[...T.slots.values()].filter((t) => t === team).length}/${teamSize(T.ev)})`);
    });
    $('#sel-cancel')?.addEventListener('click', () => { const uid = T.sel; T.sel = null; T.focus = chipFocus(uid); renderTeams(); });
    main.querySelectorAll('.team-put[aria-disabled="true"]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); toast(`${b.closest('.team').dataset.team} já está completo`, true); }));
    main.querySelectorAll('.team[data-team]').forEach((t) => {
      t.addEventListener('click', () => { if (T.sel && !t.classList.contains('full')) assign(T.sel, t.dataset.team); });
      t.addEventListener('dragover', (e) => { e.preventDefault(); t.classList.add('over'); });
      t.addEventListener('dragleave', () => t.classList.remove('over'));
      t.addEventListener('drop', (e) => { e.preventDefault(); t.classList.remove('over'); const uid = e.dataTransfer.getData('text/plain'); if (uid) assign(uid, t.dataset.team); });
    });
    const pool = $('#pool');
    if (pool) {
      pool.addEventListener('click', () => { if (T.sel && T.slots.has(T.sel)) unassign(T.sel); });
      pool.addEventListener('dragover', (e) => { e.preventDefault(); pool.classList.add('over'); });
      pool.addEventListener('dragleave', () => pool.classList.remove('over'));
      pool.addEventListener('drop', (e) => { e.preventDefault(); pool.classList.remove('over'); const uid = e.dataTransfer.getData('text/plain'); if (uid) unassign(uid); });
    }
  }

  // ---------- Membros ----------

  // ---------- Histórico de alterações ----------

  const FIELD_LABEL = {
    game_name: 'Nome do personagem', discord_name: 'Nome no Discord', char_class: 'Classe', alias: 'Codinome', pilot_only: 'Tipo de cadastro',
    ...Object.fromEntries(ATTRS.map((a) => [a.key, a.label])),
  };
  const isAttr = (f) => ATTRS.some((a) => a.key === f);
  function fmtField(f, v) {
    if (f === 'pilot_only') return v ? 'Só piloto' : 'Membro';
    if (v === null || v === undefined || v === '') return '—';
    if (f === 'char_class') return CLASS[v]?.label || String(v);
    if (isAttr(f)) return fmtNum(Number(v));
    return String(v);
  }

  function histItemsHtml(entries) {
    // O codinome não aparece para o membro comum
    const fields = Object.keys(FIELD_LABEL).filter((f) => f !== 'alias' || isOfficer());
    return entries.slice().sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at)).map((h) => {
      if (!fields.some((f) => h.changes?.[f])) return '';
      const lines = fields.filter((f) => h.changes?.[f]).map((f) => {
        const [o, n] = h.changes[f];
        const delta = isAttr(f) && o !== null && n !== null ? Number(n) - Number(o) : null;
        const deltaTxt = delta ? ` <span class="${delta > 0 ? 'c-yes' : 'c-no'} small">(${delta > 0 ? '+' : ''}${fmtNum(delta)})</span>` : '';
        return `<li><span class="muted">${FIELD_LABEL[f]}:</span> <s>${esc(fmtField(f, o))}</s> → <b>${esc(fmtField(f, n))}</b>${deltaTxt}</li>`;
      }).join('');
      // Alteração feita por outra pessoa (ex.: oficial trocou o nick): mostra quem
      const by = h.changed_by && h.changed_by !== h.user_id ? ` · por ${esc(nameOf(h.changed_by))}` : '';
      return `<div class="hist-item"><div class="hist-date">${esc(new Date(h.changed_at).toLocaleDateString('pt-BR'))} · ${fmtTime(h.changed_at)}${by}</div><ul>${lines}</ul></div>`;
    }).join('');
  }

  // ---------- Editar o nick de um membro (oficiais e líder) ----------
  // Oficial: membros, quem aguarda aprovação e ex-membros. Líder: qualquer um. O próprio nick: em "Editar perfil".
  const canRename = (m) => !!m && m.id !== state.user.id
    && (isLeader() || (can('member_rename') && ['pending', 'member', 'former'].includes(m.role)));

  // ---------- Codinome (oficiais e líder) ----------
  // Nome simplificado só para as buscas. Oficial: o próprio e o de membros, de quem aguarda aprovação e ex-membros.
  const canAlias = (m) => !!m && isOfficer()
    && (isLeader() || (can('member_alias') && (m.id === state.user.id || ['pending', 'member', 'former'].includes(m.role))));
  // Texto usado nas buscas de membros (sem acentos e sem maiúsculas)
  const memberSearchText = (m, extra = []) => norm([displayName(m), m.discord_name, m.alias, ...extra].filter(Boolean).join(' '));
  // ---------- Minhas configurações (a minha conta ou uma conta que eu pilote) ----------
  // Uma linha por tipo de evento: presença automática (com o Discord) e lembrete na agenda (com a antecedência)
  const AUTO_TYPES = [
    { key: 'war', label: '⚔️ Guerras das Sombras' },
    { key: 'vigil', label: '🌙 Vigílias' },
    { key: 'rite', label: '🔥 Ritos do Exílio' },
  ];
  // Eventos do jogo: só lembrete na agenda (sem presença), de segunda a sábado, nos horários escolhidos
  const GAME_REMINDERS = [
    { key: 'vault', label: '💰 Cofre', game: true },
    { key: 'assembly', label: '🏛️ Assembleia', note: 'Só no ciclo das Sombras', game: true },
  ];
  const CAL_KEYS = [...AUTO_TYPES, ...GAME_REMINDERS];
  const CAL_SLOTS = [['both', '12h e 19h'], ['12', 'Só 12h'], ['19', 'Só 19h']];
  const CAL_ALARMS = [[0, 'Na hora'], [15, '15 min antes'], [30, '30 min antes'], [60, '1 h antes'], [120, '2 h antes']];
  const CAL_FEED = `${CFG.supabaseUrl || 'https://exemplo.supabase.co'}/functions/v1/agenda`;
  async function viewMySettings(accountId) {
    const id = accountId || state.user.id;
    const accs = myAccounts();
    const acc = accs.find((a) => a.id === id);
    if (!acc) { location.hash = '#/minhas-configuracoes'; return; }
    loading();
    const self = id === state.user.id;
    const [s, cal] = await Promise.all([api.memberSettings(id), api.memberCalendar(id).catch(() => null)]);
    const back = self ? '<a href="#/perfil" class="small">← Meu perfil</a>' : `<a href="#/membro/${encodeURIComponent(id)}" class="small">← Perfil de ${esc(displayName(acc))}</a>`;
    const picker = accs.length > 1 ? `<select class="inline" id="ms-acc" aria-label="Conta">
        ${accs.map((a) => `<option value="${esc(a.id)}" ${a.id === id ? 'selected' : ''}>${esc(displayName(a))}${a.id === state.user.id ? ' (você)' : ''}</option>`).join('')}
      </select>` : '';
    const head = `<p>${back}</p><div class="page-head"><h1>${self ? 'Minhas configurações' : 'Configurações da conta'}</h1>${picker}</div>`;
    const bindPicker = () => $('#ms-acc')?.addEventListener('change', (e) => {
      location.hash = e.target.value === state.user.id ? '#/minhas-configuracoes' : `#/minhas-configuracoes/${encodeURIComponent(e.target.value)}`;
    });
    if (!s) {
      main.innerHTML = `${head}<div class="card empty">As configurações ainda não estão ativas no banco. Rode o arquivo <code>supabase/configuracoes_membro.sql</code> no Supabase.</div>`;
      bindPicker(); return;
    }
    const dcOpt = (k, v, label) => `<label class="radio"><input type="radio" name="ms-${k}-dc" value="${v ? 1 : 0}" ${s[`auto_${k}_discord`] === v ? 'checked' : ''}> ${label}</label>`;
    const autoCell = (t) => `<div class="ms-cell">
        <span class="ms-cell-head">✅ Presença automática</span>
        <label class="radio"><input type="checkbox" id="ms-${t.key}" ${s[`auto_${t.key}`] ? 'checked' : ''}> Confirmar</label>
        <div class="ms-dc${s[`auto_${t.key}`] ? '' : ' off'}" id="ms-${t.key}-dc">${dcOpt(t.key, true, '🎧 Com Discord')}${dcOpt(t.key, false, 'Sem Discord')}</div>
      </div>`;
    const calCell = (t) => (cal ? `<div class="ms-cell">
        <span class="ms-cell-head">📅 Lembrete na agenda</span>
        <label class="radio"><input type="checkbox" id="mc-${t.key}" ${cal[`cal_${t.key}`] ? 'checked' : ''}> Lembrar</label>
        ${t.game ? `<select class="inline" id="mc-${t.key}-slot" aria-label="Horário" ${cal[`cal_${t.key}`] ? '' : 'disabled'}>
          ${CAL_SLOTS.map(([v, l]) => `<option value="${v}" ${(cal[`${t.key}_slot`] || 'both') === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>` : ''}
        <select class="inline" id="mc-${t.key}-alarm" aria-label="Quando avisar" ${cal[`cal_${t.key}`] ? '' : 'disabled'}>
          ${CAL_ALARMS.map(([v, l]) => `<option value="${v}" ${(cal[`${t.key}_alarm`] ?? 0) === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>` : '');
    main.innerHTML = `${head}
      <form class="card ms-card" id="ms">
        <div class="ms-grid${cal ? '' : ' one'}">
          <div class="ms-th"></div><div class="ms-th">✅ Presença automática</div>${cal ? '<div class="ms-th">📅 Lembrete na agenda</div>' : ''}
          ${AUTO_TYPES.map((t) => `<div class="ms-ev">${t.label}</div>${autoCell(t)}${calCell(t)}`).join('')}
          ${cal ? GAME_REMINDERS.map((g) => `<div class="ms-ev"><span>${g.label}${g.note ? `<small class="muted">${g.note}</small>` : ''}</span></div><div class="ms-cell ms-na"><span class="muted">—</span></div>${calCell(g)}`).join('') : ''}
        </div>
        <div class="row end"><button type="submit" class="btn primary">Salvar</button></div>
      </form>`;
    bindPicker();
    AUTO_TYPES.forEach((t) => {
      $(`#ms-${t.key}`).addEventListener('change', (e) => { $(`#ms-${t.key}-dc`).classList.toggle('off', !e.target.checked); });
    });
    CAL_KEYS.forEach((t) => $(`#mc-${t.key}`)?.addEventListener('change', (e) => {
      [$(`#mc-${t.key}-alarm`), $(`#mc-${t.key}-slot`)].forEach((el) => { if (el) el.disabled = !e.target.checked; });
    }));
    // Ao salvar com algum lembrete ligado, já adiciona a agenda neste aparelho (uma vez por aparelho e conta):
    // iPhone/iPad abre o Calendário; computador abre o Google Agenda; Android explica o caminho pelo computador
    // (o Google só aceita adicionar pelo computador). Depois disso, mudanças chegam sozinhas pela própria agenda.
    const addedKey = `agenda-added:${id}`;
    const wasAdded = () => { try { return localStorage.getItem(addedKey) === '1'; } catch { return false; } };
    const markAdded = () => { try { localStorage.setItem(addedKey, '1'); } catch { /* sem armazenamento: pode perguntar de novo */ } };
    function addToCalendar() {
      if (!cal?.token || !CAL_KEYS.some((t) => cal[`cal_${t.key}`]) || wasAdded()) return;
      const webcal = `${CAL_FEED}?t=${cal.token}`.replace(/^https?:/, 'webcal:');
      const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
      markAdded();
      if (IS_IOS) { location.href = webcal; return; }
      if (IS_ANDROID) {
        openDialog(`<div class="stack">
          <h2>📅 Agenda no Android</h2>
          <p style="margin:0">No Android, o Google Agenda só deixa adicionar a agenda do clã pelo <b>computador</b>:
            abra <b>infernumcla.com.br</b> no computador, vá em <b>Minhas configurações</b> e clique em <b>Salvar</b>.</p>
          <p class="muted small" style="margin:0">Use a mesma conta Google do celular: a agenda INFERNUM aparece sozinha no Android.</p>
          <div class="row end"><button type="button" class="btn primary" data-close>Entendi</button></div>
        </div>`);
        return;
      }
      const w = window.open(google, '_blank');
      if (w) { w.opener = null; return; }
      // Bloqueador de janelas: oferece o link
      openDialog(`<div class="stack">
        <h2>📅 Adicionar à agenda</h2>
        <p style="margin:0">Abra o Google Agenda para confirmar a agenda do clã. Depois, ajuste o aviso em Configurações → INFERNUM → Notificações.</p>
        <div class="row end"><a class="btn primary" href="${esc(google)}" target="_blank" rel="noopener" data-close>Abrir o Google Agenda</a></div>
      </div>`);
    }
    $('#ms').addEventListener('submit', async (e) => {
      e.preventDefault();
      const o = {};
      const c = {};
      for (const t of AUTO_TYPES) {
        const on = $(`#ms-${t.key}`).checked;
        const dc = $(`input[name="ms-${t.key}-dc"]:checked`);
        if (on && !dc) { toast(`${t.label.replace(/^\S+\s/, '')}: escolha com ou sem Discord`, true); return; }
        o[`auto_${t.key}`] = on;
        o[`auto_${t.key}_discord`] = dc ? dc.value === '1' : null;
      }
      if (cal) {
        for (const t of CAL_KEYS) {
          c[`cal_${t.key}`] = $(`#mc-${t.key}`).checked;
          c[`${t.key}_alarm`] = Number($(`#mc-${t.key}-alarm`).value);
          if (t.game) c[`${t.key}_slot`] = $(`#mc-${t.key}-slot`).value;
        }
      }
      const btn = e.submitter || $('#ms button[type=submit]');
      btn.disabled = true;
      try {
        const [n, token] = await Promise.all([api.saveMemberSettings(id, o), cal ? api.saveMemberCalendar(id, c) : null]);
        if (cal) Object.assign(cal, c, { token });
        toast(n ? `Configurações salvas · presença confirmada em ${n} ${n === 1 ? 'evento já agendado' : 'eventos já agendados'}` : 'Configurações salvas');
        addToCalendar();
      } catch (err) { fail(err); }
      btn.disabled = false;
    });
  }

  function openAliasDialog(m, after) {
    openDialog(`<form id="al" class="stack">
      <h2>🏷️ Codinome</h2>
      <p class="muted small" style="margin:0">Nome simplificado para achar <b>${esc(displayName(m))}</b> nas buscas, por exemplo quando o nick tem símbolos ou letras chinesas.
        Não aparece no site. A troca fica no histórico do membro, com o seu nome.</p>
      <div class="field">
        <label for="al-name">Codinome</label>
        <input id="al-name" maxlength="40" value="${esc(m.alias || '')}" placeholder="Ex.: Lua Azul" autocomplete="off">
      </div>
      <div class="row end">
        <button type="button" class="btn ghost" data-close>Cancelar</button>
        <button type="submit" class="btn primary">Salvar</button>
      </div>
    </form>`, (d) => {
      const input = $('#al-name', d);
      input.focus(); input.select();
      $('#al', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (v === (m.alias || '')) { dlg.close(); return; }
        const btn = $('button[type=submit]', d);
        btn.disabled = true;
        try {
          await api.setAlias(m.id, v);
          dlg.close();
          toast(v ? `Codinome salvo: “${v}”` : 'Codinome apagado');
          await after?.();
        } catch (err) { fail(err); btn.disabled = false; }
      });
    });
  }

  function openHistory(m, entries) {
    const items = histItemsHtml(entries);
    openDialog(`<div class="stack">
      <h2>Histórico · ${esc(displayName(m))}</h2>
      <div class="hist">${items || '<p class="muted">Nenhuma alteração registrada.</p>'}</div>
      <div class="row end"><button class="btn primary" data-close>Fechar</button></div></div>`);
  }

  // ---------- Exportação CSV (separado por ";", abre direto no Excel) ----------

  function csvCell(v) {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // evita que o Excel interprete o texto como fórmula
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  async function exportMembersCsv(phones) {
    const days = 90;
    const events = await api.history(new Date(Date.now() - days * 86400000).toISOString());
    const freq = Object.fromEntries(computeFrequency(events, activeMembers()).map((r) => [r.m.id, r]));
    const header = ['Personagem', 'Discord', 'Cargo', 'Classe', ...ATTRS.map((a) => a.label), 'Telefone',
      `Frequência ${days} dias`, 'Presenças', 'Eventos contados', 'Confirmou e faltou', 'Sem resposta', 'Membro desde'];
    const rows = state.members.filter((m) => m.role !== 'former')
      .sort((a, b) => (ROLE_ORDER[a.role] - ROLE_ORDER[b.role]) || byName(a, b))
      .map((m) => {
        const f = freq[m.id];
        return [m.game_name || '', m.discord_name || '', ROLE_LABEL[m.role], CLASS[m.char_class]?.label || '',
          ...ATTRS.map((a) => m[a.key] ?? ''), phones[m.id] || '',
          f?.total ? `${Math.round(f.pct * 100)}%` : '', f?.total ? f.present : '', f?.total ?? '', f?.total ? f.noShow : '', f?.total ? f.noAnswer : '',
          m.created_at ? new Date(m.created_at).toLocaleDateString('pt-BR') : ''];
      });
    const csv = `﻿${[header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    const d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = `membros-${(CFG.clanName || 'cla').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(`${rows.length} membros exportados`);
  }

  // ---------- Malah News ----------

  // Aviso de edição nova no menu: compara com a última edição vista neste navegador
  function hasUnreadNews() {
    if (!state.latestNews) return false;
    try { return (localStorage.getItem('news-seen') || '') < state.latestNews; } catch { return false; }
  }
  function markNewsSeen() {
    try { if (state.latestNews) localStorage.setItem('news-seen', state.latestNews); } catch { /* ignora */ }
  }

  // Reduz imagens muito grandes antes do envio (economiza espaço; GIF fica como está para manter a animação)
  // Toda imagem é redesenhada antes do envio: isso reduz o tamanho e APAGA os metadados
  // da foto (EXIF: localização GPS, modelo do celular, data), inclusive em tickets anônimos.
  async function prepareImage(file) {
    const MAX_W = 2000;
    if (file.type === 'image/gif') return file; // GIF não guarda localização; redesenhar perderia a animação
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) throw new Error('Não foi possível ler esta imagem. Use uma imagem JPG, PNG ou WebP.');
    const scale = Math.min(1, MAX_W / img.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const toBlob = (type, q) => new Promise((r) => canvas.toBlob(r, type, q));
    let blob = await toBlob('image/webp', 0.9);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.9); // navegadores sem WebP
    if (!blob) throw new Error('Não foi possível preparar esta imagem para envio.');
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], `imagem.${ext}`, { type: blob.type });
  }

  async function viewNews() {
    loading();
    const posts = await api.news();
    if (posts[0]) { state.latestNews = posts[0].published_at; markNewsSeen(); renderHeader('news'); }
    const byId = Object.fromEntries(state.members.map((m) => [m.id, m]));
    const officer = can('news_publish');
    const canDel = can('news_delete');
    main.innerHTML = `
      <div class="page-head">
        <h1>Malah News</h1>
        ${officer ? '<button class="btn primary" id="btn-new-news">+ Nova edição</button>' : ''}
      </div>
      ${posts.length ? posts.map((p, i) => `<article class="card news-post${i === 0 ? ' latest' : ''}">
          <div class="news-head">
            <div class="spacer">
              <h2>${esc(p.title)}${i === 0 ? ' <span class="badge gold">Mais recente</span>' : ''}</h2>
              <div class="muted small">${esc(fmtDay(p.published_at))} · ${fmtTime(p.published_at)}${byId[p.author_id] ? ` · por ${esc(displayName(byId[p.author_id]))}` : ''}${p.edited_at ? ' · editado' : ''}</div>
            </div>
            ${officer ? `<button class="btn small ghost" data-news-edit="${p.id}">Editar</button>` : ''}
            ${canDel ? `<button class="btn small ghost danger" data-news-del="${p.id}">Apagar</button>` : ''}
          </div>
          ${p.image_url
            ? `<a class="news-img" href="${esc(p.image_url)}" target="_blank" rel="noopener" title="Abrir no tamanho original">
                <img src="${esc(p.image_url)}" alt="${esc(p.title)}" loading="${i < 2 ? 'eager' : 'lazy'}"></a>`
            : '<p class="muted">Imagem indisponível.</p>'}
          ${p.caption ? `<p class="news-caption">${esc(p.caption)}</p>` : ''}
        </article>`).join('')
        : `<div class="card empty">Nenhuma edição publicada ainda.${officer ? '<br><br>Publique a primeira em “+ Nova edição”.' : ''}</div>`}`;

    $('#btn-new-news')?.addEventListener('click', () => openNewsForm());
    main.querySelectorAll('[data-news-edit]').forEach((b) => b.addEventListener('click', () => openNewsForm(posts.find((p) => p.id === Number(b.dataset.newsEdit)))));
    main.querySelectorAll('[data-news-del]').forEach((b) => b.addEventListener('click', async () => {
      const post = posts.find((p) => p.id === Number(b.dataset.newsDel));
      if (!(await confirmDialog(`Apagar a edição “${post.title}”? A imagem também será apagada.`, 'Apagar'))) return;
      try { await api.deleteNews(post); toast('Edição apagada'); state.latestNews = await api.latestNewsAt().catch(() => null); await viewNews(); } catch (e) { fail(e); }
    }));
  }

  // ----- Patch notes: resumos em português, com as imagens e vídeos originais da Blizzard (patchnotes.json) -----
  let PATCHES = null;
  async function loadPatches() {
    if (PATCHES) return PATCHES;
    const r = await fetch('patchnotes.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('Não foi possível carregar os patch notes.');
    const list = await r.json();
    PATCHES = (Array.isArray(list) ? list : []).sort((a, b) => String(b.published).localeCompare(String(a.published)));
    return PATCHES;
  }
  // Só aceita imagens e vídeos dos endereços da Blizzard e do YouTube
  const patchImgOk = (u) => /^https:\/\/bnetcmsus-a\.akamaihd\.net\//.test(String(u || '')) || /^img\/patch\/[\w-]+\/[\w-]+\.(webp|png|jpg|gif)$/.test(String(u || ''));
  const patchInline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const patchDate = (d) => (d ? fmtDay3(d) : '');
  function patchBlock(b) {
    if (b.h) return `<h2>${esc(b.h)}</h2>`;
    if (b.h3) return `<h3>${esc(b.h3)}</h3>`;
    if (b.p) return `<p>${patchInline(b.p)}</p>`;
    // Item da lista: texto, ou { li: texto, ul: [subitens] } para uma sublista embaixo
    const patchLi = (li) => (li && typeof li === 'object' ? `<li>${patchInline(li.li || '')}${Array.isArray(li.ul) && li.ul.length ? `<ul>${li.ul.map((s) => `<li>${patchInline(s)}</li>`).join('')}</ul>` : ''}</li>` : `<li>${patchInline(li)}</li>`);
    if (b.ul) return `<ul>${b.ul.map(patchLi).join('')}</ul>`;
    if (b.img && patchImgOk(b.img)) return `<figure class="pt-fig${b.w === 'narrow' ? ' pt-fig-narrow' : b.w === 'small' ? ' pt-fig-small' : ''}"><a href="${esc(b.img)}" target="_blank" rel="noopener" title="Abrir no tamanho original"><img src="${esc(b.img)}" alt="${esc(b.alt || '')}" loading="lazy" decoding="async"></a></figure>`;
    if (b.video && /^[\w-]{6,20}$/.test(b.video)) return `<div class="pt-video"><iframe src="https://www.youtube-nocookie.com/embed/${b.video}" title="${esc(b.title || 'Vídeo')}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    return '';
  }
  async function viewPatch(id) {
    loading();
    const list = await loadPatches();
    const credit = (p) => `<p class="pt-credit muted small">Resumo em português feito pelo INFERNUM. Textos originais, imagens e vídeos © Blizzard Entertainment. <a href="${esc(p.source)}" target="_blank" rel="noopener">Ler o artigo completo em inglês</a>${(p.extra || []).filter((x) => /^https:\/\//.test(x.url || '')).map((x) => ` · <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label || 'Outra fonte')}</a>`).join('')}</p>`;
    if (id) {
      const p = list.find((x) => x.id === id);
      if (!p) { main.innerHTML = '<div class="page-head"><h1>Patch notes</h1></div><div class="card empty">Patch não encontrado. <a href="#/patch">Ver todos</a></div>'; return; }
      main.innerHTML = `
        <a class="pt-back" href="#/patch">← Todos os patch notes</a>
        <article class="pt-article">
          ${patchImgOk(p.cover) ? `<img class="pt-cover" src="${esc(p.cover)}" alt="">` : ''}
          <header class="pt-head">
            <div class="muted small">${p.kind ? `<span class="badge gold">${esc(p.kind)}</span> ` : ''}${esc(patchDate(p.published))}</div>
            <h1>${esc(p.title)}</h1>
          </header>
          <div class="pt-body">${(p.blocks || []).map(patchBlock).join('')}</div>
          ${credit(p)}
        </article>`;
      window.scrollTo(0, 0);
      return;
    }
    main.innerHTML = `
      <div class="page-head"><h1>Patch notes</h1></div>
      ${list.length ? `<div class="pt-list">${list.map((p, i) => `<a class="card pt-card${i === 0 ? ' latest' : ''}" href="#/patch/${esc(p.id)}">
          ${patchImgOk(p.cover) ? `<img src="${esc(p.cover)}" alt="" loading="${i < 2 ? 'eager' : 'lazy'}">` : ''}
          <div class="pt-card-txt">
            <div class="muted small">${p.kind ? `<span class="badge gold">${esc(p.kind)}</span> ` : ''}${esc(patchDate(p.published))}</div>
            <h2>${esc(p.title)}</h2>
            ${p.summary ? `<p class="muted">${esc(p.summary)}</p>` : ''}
          </div></a>`).join('')}</div>` : '<div class="card empty">Nenhum patch publicado ainda.</div>'}`;
  }

  // Nova edição (com imagem) ou edição do título/legenda de uma existente
  function openNewsForm(post) {
    const editing = !!post;
    const today = new Date().toLocaleDateString('pt-BR');
    openDialog(`
      <form id="news-form" class="stack">
        <h2>${editing ? 'Editar edição' : 'Nova edição do Malah News'}</h2>
        ${editing ? '' : `<div class="field">
          <label for="news-file">Imagem</label>
          <input id="news-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required>
          <div class="muted small field-hint">PNG, JPG, WEBP ou GIF. Imagens muito grandes são otimizadas automaticamente.</div>
          <img id="news-preview" class="news-preview" alt="" hidden>
        </div>`}
        <div class="field">
          <label for="news-title">Título</label>
          <input id="news-title" maxlength="120" required value="${esc(post?.title || `Malah News — ${today}`)}">
        </div>
        <div class="field">
          <label for="news-caption">Legenda <span class="muted small">(opcional)</span></label>
          <textarea id="news-caption" maxlength="2000" placeholder="Um resumo ou comentário sobre a edição…">${esc(post?.caption || '')}</textarea>
        </div>
        <div class="row end">
          <span class="muted small" id="news-status"></span><span class="spacer"></span>
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">${editing ? 'Salvar' : 'Publicar'}</button>
        </div>
      </form>`, (d) => {
      const fileIn = $('#news-file', d);
      fileIn?.addEventListener('change', () => {
        const f = fileIn.files[0];
        const prev = $('#news-preview', d);
        if (prev.src) URL.revokeObjectURL(prev.src);
        if (f) { prev.src = URL.createObjectURL(f); prev.hidden = false; } else prev.hidden = true;
      });
      $('#news-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        const status = $('#news-status', d);
        const title = $('#news-title', d).value.trim();
        const caption = $('#news-caption', d).value.trim();
        if (!title) return;
        submit.disabled = true;
        try {
          if (editing) {
            await api.updateNews(post.id, { title, caption: caption || null });
            toast('Edição atualizada');
          } else {
            const raw = fileIn.files[0];
            if (!raw) { submit.disabled = false; return; }
            status.textContent = 'Preparando imagem…';
            const file = await prepareImage(raw);
            if (file.size > 10 * 1024 * 1024) throw new Error('A imagem passa de 10 MB mesmo depois de otimizada. Use uma imagem menor.');
            status.textContent = 'Enviando…';
            await api.createNews({ file, title, caption });
            state.latestNews = await api.latestNewsAt().catch(() => null);
            toast('Edição publicada!');
          }
          dlg.close();
          await viewNews();
        } catch (err) { fail(err); status.textContent = ''; submit.disabled = false; }
      });
    });
  }

  // =====================================================================
  //  Recrutamentos: membros procurando gente para Grupo Guerreiro, PvP etc.
  //  O membro cria → oficial/líder aprova → candidatos se inscrevem → o criador escolhe.
  // =====================================================================
  state.recruits = [];
  async function loadRecruits() {
    if (!RECRUIT_ON || !isMember()) { state.recruits = []; return; }
    try { state.recruits = await api.recruitments(); } catch (e) { console.warn('recrutamentos', e); state.recruits = []; }
  }
  const recruitApps = (r, status) => (r.applications || []).filter((a) => !status || a.status === status);
  const myApplication = (r) => (r.applications || []).find((a) => a.user_id === state.user.id);
  const isMyRecruit = (r) => r.created_by === state.user.id;
  // Posso fazer isto neste recrutamento? (quem criou sempre; oficiais conforme as Configurações do líder)
  const canOnRecruit = (r, key) => isMyRecruit(r) || can(key);
  const canApproveRecruit = (r) => r.status === 'pending' && (isLeader() || (!isMyRecruit(r) && can('recruit_approve')));
  // Contador no menu: recrutamentos para eu aprovar + candidatos novos nos meus recrutamentos abertos
  function recruitBadge() {
    return (state.recruits || []).reduce((n, r) => n + (canApproveRecruit(r) && !isMyRecruit(r) ? 1 : 0)
      + (isMyRecruit(r) && r.status === 'open' ? recruitApps(r, 'applied').length : 0), 0);
  }
  // Só os campos conhecidos e dentro dos limites (usado no formulário e ao aprovar pedidos)
  function cleanRecruitRow(row) {
    const iso = (v) => (v && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null);
    const wanted = {};
    Object.entries(row?.wanted || {}).forEach(([k, n]) => { const v = Math.min(50, Math.max(0, parseInt(n, 10) || 0)); if (CLASS[k] && v) wanted[k] = v; });
    return {
      title: String(row?.title || '').trim().slice(0, 80),
      category: RECRUIT_CAT[row?.category] ? row.category : 'other',
      description: String(row?.description || '').trim().slice(0, 1000) || null,
      slots: Math.min(50, Math.max(1, parseInt(row?.slots, 10) || 1)),
      activity_at: iso(row?.activity_at),
      deadline_at: iso(row?.deadline_at),
      wanted,
    };
  }
  const fmtWhenShort = (iso) => `${fmtShortWeekday(iso)} ${fmtShortDate(iso)} às ${fmtTime(iso)}`;
  function recruitPerson(id) {
    const p = memberById(id);
    return p ? { id: p.id, name: displayName(p), profile: p, build: pick(p, BUILD_KEYS), discord: false } : null;
  }
  // "Procura: 1/2 CRU · 0/1 MON" (aceitos / pedidos de cada classe)
  function wantedLine(r, withAccepted = true) {
    const acc = recruitApps(r, 'accepted').map((a) => memberById(a.user_id)?.char_class);
    const parts = Object.entries(r.wanted || {}).filter(([, n]) => n > 0)
      .map(([k, n]) => `<span class="rc-want">${withAccepted ? `<b>${acc.filter((c) => c === k).length}/${n}</b>` : `${n}×`} ${classTag(k)}</span>`);
    return parts.length ? `<span class="rc-want-list">Procura: ${parts.join('')}</span>` : '';
  }
  function recruitBadges(r) {
    const acc = recruitApps(r, 'accepted').length;
    const mine = myApplication(r);
    const fresh = isMyRecruit(r) && r.status === 'open' ? recruitApps(r, 'applied').length : 0;
    return [
      `<span class="badge rc-cat cat-${esc(r.category)}">${esc(RECRUIT_CAT[r.category]?.label || 'Outro')}</span>`,
      r.status === 'pending' ? '<span class="badge warn">Aguardando aprovação</span>' : '',
      r.status === 'rejected' ? '<span class="badge rc-rejected">Recusado</span>' : '',
      r.status === 'closed' ? '<span class="badge rc-closed">Encerrado</span>' : '',
      r.status === 'open' && acc >= r.slots ? '<span class="badge gold">Completo</span>' : '',
      isMyRecruit(r) ? '<span class="badge rc-mine">Seu recrutamento</span>' : '',
      fresh ? `<span class="badge warn">${fresh} candidato${fresh > 1 ? 's' : ''} aguardando</span>` : '',
      mine?.status === 'applied' ? '<span class="badge rc-mine">Você se candidatou</span>' : '',
      mine?.status === 'accepted' ? '<span class="badge rc-ok">✔ Você foi aceito</span>' : '',
      mine?.status === 'declined' ? '<span class="badge rc-closed">Não selecionado</span>' : '',
    ].join('');
  }
  function recruitMeta(r) {
    const acc = recruitApps(r, 'accepted').length;
    const late = r.deadline_at && Date.parse(r.deadline_at) < Date.now();
    return `<div class="rc-meta">
      <span title="Aceitos / vagas">👥 <b>${acc}/${r.slots}</b> vaga${r.slots > 1 ? 's' : ''}</span>
      ${r.activity_at ? `<span title="Data da atividade">📅 ${esc(fmtWhenShort(r.activity_at))}</span>` : ''}
      ${r.deadline_at ? `<span title="Prazo de inscrição (informativo)" class="${late ? 'muted' : ''}">⏳ Inscrições até ${esc(fmtWhenShort(r.deadline_at))}${late ? ' (prazo passou)' : ''}</span>` : ''}
      ${wantedLine(r)}
    </div>`;
  }
  function recruitCard(r) {
    const cat = RECRUIT_CAT[r.category] || RECRUIT_CAT.other;
    return `<div class="card recruit cat-${esc(r.category)}">
      <div class="rc-icon" aria-hidden="true">${cat.icon}</div>
      <div class="rc-body">
        <a class="title" href="#/recrutamento/${r.id}">${esc(r.title)}</a>
        <div class="rc-badges">${recruitBadges(r)}</div>
        <div class="muted small">Criado por <b>${esc(nameOf(r.created_by))}</b> · ${esc(fmtShortDate(r.created_at))}</div>
        ${recruitMeta(r)}
        ${r.description ? `<div class="desc">${esc(r.description)}</div>` : ''}
        <div class="ev-foot"><a class="btn small ghost" href="#/recrutamento/${r.id}">🔎 Ver recrutamento</a></div>
      </div>
    </div>`;
  }

  let recruitFilter = '';
  async function viewRecruits() {
    renderHeader('recruits');
    const list = state.recruits.filter((r) => !recruitFilter || r.category === recruitFilter);
    const byNew = (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at);
    const waiting = list.filter((r) => r.status === 'pending' || (r.status === 'rejected' && isMyRecruit(r))).sort(byNew);
    const open = list.filter((r) => r.status === 'open').sort(byNew);
    const closed = list.filter((r) => r.status === 'closed').sort((a, b) => Date.parse(b.closed_at || b.created_at) - Date.parse(a.closed_at || a.created_at)).slice(0, 10);
    main.innerHTML = `
      <div class="page-head"><h1>Recrutamentos</h1><button class="btn primary" id="btn-new-rc">+ Novo recrutamento</button></div>
      <p class="muted small">Procurando gente para um Grupo Guerreiro, um time PvP ou outra atividade? Crie um recrutamento: ele aparece para todos depois que um oficial ou o líder aprovar. Os candidatos aparecem com classe e atributos do perfil, e quem criou escolhe quem entra.</p>
      <div class="seg rc-filter rc-cats" role="group" aria-label="Filtrar por categoria">
        <button class="${recruitFilter ? '' : 'on'}" data-rc-cat="">Todos</button>
        ${RECRUIT_CATS.map((c) => `<button class="${recruitFilter === c.key ? 'on' : ''}" data-rc-cat="${c.key}">${c.icon} ${esc(c.label)}</button>`).join('')}
      </div>
      ${waiting.length ? `<div class="section-head"><h2>Aguardando aprovação</h2></div>${waiting.map(recruitCard).join('')}` : ''}
      <div class="section-head"><h2>Abertos</h2></div>
      ${open.length ? open.map(recruitCard).join('') : '<div class="card empty">Nenhum recrutamento aberto agora.<br><br>Crie um em “+ Novo recrutamento”.</div>'}
      ${closed.length ? `<div class="section-head"><h2>Encerrados</h2></div>${closed.map(recruitCard).join('')}` : ''}`;
    $('#btn-new-rc').addEventListener('click', () => openRecruitForm());
    main.querySelectorAll('[data-rc-cat]').forEach((b) => b.addEventListener('click', () => { recruitFilter = b.dataset.rcCat; viewRecruits(); }));
  }

  async function viewRecruit(id) {
    const r = state.recruits.find((x) => x.id === id);
    renderHeader('recruits');
    if (!r) {
      main.innerHTML = '<p><a href="#/recrutamentos" class="small">← Recrutamentos</a></p><div class="card empty">Recrutamento não encontrado (pode ter sido apagado).</div>';
      return;
    }
    const mine = isMyRecruit(r);
    const app = myApplication(r);
    const acc = recruitApps(r, 'accepted');
    const cands = recruitApps(r, 'applied').sort((a, b) => Date.parse(a.applied_at) - Date.parse(b.applied_at));
    const declined = recruitApps(r, 'declined');
    const full = acc.length >= r.slots;
    const wanted = new Set(Object.keys(r.wanted || {}));
    const cat = RECRUIT_CAT[r.category] || RECRUIT_CAT.other;
    const person = (a, buttons) => {
      const p = recruitPerson(a.user_id);
      if (!p) return '';
      const want = wanted.has(p.build.char_class);
      return `<div class="rc-person${want ? ' want' : ''}">${chip(p)}
        <div class="rc-act">${want ? '<span class="rc-want-flag" title="Classe que o recrutamento procura">★ classe procurada</span>' : ''}
          <span class="muted small">${esc(fmtShortDate(a.applied_at))}</span>${buttons || ''}</div></div>`;
    };
    const btn = (attr, uid, label, cls = 'ghost') => `<button class="btn small ${cls}" ${attr}="${esc(uid)}">${label}</button>`;
    const decided = r.decided_by && r.decided_by !== r.created_by && r.status !== 'pending'
      ? `${r.status === 'rejected' ? 'Recusado' : 'Aprovado'} por ${esc(nameOf(r.decided_by))} em ${esc(fmtShortDate(r.decided_at))}` : '';

    const actions = [];
    if (r.status === 'open' && !mine) {
      if (!app) actions.push(`<button class="btn primary" id="rc-apply">🙋 Quero participar</button>`);
      else if (app.status === 'applied') actions.push(`<button class="btn ghost" id="rc-withdraw">Desistir da candidatura</button>`);
      else if (app.status === 'accepted') actions.push(`<button class="btn ghost danger" id="rc-withdraw">Sair do grupo</button>`);
    }
    if (canApproveRecruit(r)) actions.push('<button class="btn primary" id="rc-approve">✔ Aprovar</button>', '<button class="btn ghost danger" id="rc-reject">Recusar</button>');
    if (['open', 'pending', 'rejected'].includes(r.status) && canOnRecruit(r, 'recruit_edit')) actions.push('<button class="btn ghost" id="rc-edit">Editar</button>');
    if (r.status === 'open' && canOnRecruit(r, 'recruit_close')) actions.push('<button class="btn ghost" id="rc-close">Encerrar recrutamento</button>');
    if (r.status === 'closed' && canOnRecruit(r, 'recruit_close')) actions.push('<button class="btn ghost" id="rc-reopen">Reabrir</button>');
    if (canOnRecruit(r, 'recruit_delete')) actions.push('<button class="btn ghost danger" id="rc-delete">Apagar</button>');

    main.innerHTML = `
      <p><a href="#/recrutamentos" class="small">← Recrutamentos</a></p>
      <div class="page-head"><h1>${cat.icon} ${esc(r.title)}</h1></div>
      <div class="card rc-detail">
        <div class="rc-badges">${recruitBadges(r)}</div>
        <div class="muted small">Criado por <b>${esc(nameOf(r.created_by))}</b> em ${esc(fmtShortDate(r.created_at))}${decided ? ` · ${decided}` : ''}${r.status === 'closed' && r.closed_by ? ` · encerrado por ${esc(nameOf(r.closed_by))} em ${esc(fmtShortDate(r.closed_at))}` : ''}</div>
        ${recruitMeta(r)}
        ${r.description ? `<p class="rc-desc">${esc(r.description)}</p>` : ''}
        ${r.status === 'pending' ? `<p class="small rc-note">⏳ ${mine ? 'Seu recrutamento está aguardando a aprovação de um oficial ou do líder. Ninguém vê ele ainda.' : 'Este recrutamento só aparece para os membros depois de aprovado.'}</p>` : ''}
        ${r.status === 'rejected' ? `<p class="small rc-note bad">✖ Recusado${r.note ? `: “${esc(r.note)}”` : ''}. Você pode editar e enviar de novo, ou apagar.</p>` : ''}
        ${app?.status === 'declined' ? '<p class="small rc-note">Você não foi selecionado desta vez.</p>' : ''}
        ${r.status === 'open' && full && !mine && !app ? '<p class="small rc-note">As vagas estão preenchidas, mas você ainda pode se candidatar: se alguém sair, quem criou pode chamar você.</p>' : ''}
        ${actions.length ? `<div class="row rc-actions">${actions.join('')}</div>` : ''}
      </div>

      <div class="section-head"><h2>Participantes aceitos <span class="muted">${acc.length}/${r.slots}</span></h2></div>
      <div class="card rc-people">${acc.length ? acc.map((a) => person(a, mine && r.status === 'open' ? btn('data-rc-undo', a.user_id, 'Remover') : '')).join('') : '<p class="muted small" style="margin:0">Ninguém aceito ainda.</p>'}</div>

      ${r.status !== 'pending' && r.status !== 'rejected' ? `<div class="section-head"><h2>Candidatos <span class="muted">${cands.length}</span></h2></div>
      <div class="card rc-people">${cands.length ? cands.map((a) => person(a, mine && r.status === 'open'
        ? `${btn('data-rc-decline', a.user_id, 'Recusar', 'ghost danger')}${full ? '<button class="btn small ghost" disabled title="Todas as vagas estão preenchidas. Tire alguém ou aumente as vagas em Editar.">Aceitar</button>' : btn('data-rc-accept', a.user_id, 'Aceitar', 'primary')}` : '')).join('')
        : '<p class="muted small" style="margin:0">Nenhum candidato aguardando.</p>'}</div>` : ''}

      ${declined.length && (mine || isOfficer()) ? `<div class="section-head"><h2>Não selecionados <span class="muted">${declined.length}</span></h2></div>
      <div class="card rc-people">${declined.map((a) => person(a, mine && r.status === 'open' ? btn('data-rc-undo', a.user_id, 'Voltar para candidatos') : '')).join('')}</div>` : ''}`;

    const refresh = () => route();
    const run = async (fn, msg) => { try { await fn(); if (msg) toast(msg); } catch (e) { fail(e); } await refresh(); };

    $('#rc-apply')?.addEventListener('click', async () => {
      if (!hasBuild(state.me)) {
        if (await confirmDialog('Para se candidatar, preencha primeiro sua classe e seus atributos no perfil: é isso que quem criou o recrutamento vai ver.', 'Abrir meu perfil')) openProfile();
        return;
      }
      const me = recruitPerson(state.me.id) || { id: state.me.id, name: displayName(state.me), profile: state.me, build: pick(state.me, BUILD_KEYS), discord: false };
      if (!(await confirmDialogHtml(`<div class="stack"><h2>Candidatar-se</h2>
        <p style="margin:0">Você vai se candidatar a <b>${esc(r.title)}</b> e aparecer assim:</p>${chip(me)}
        <p class="muted small" style="margin:0">Se algo mudou, atualize o perfil antes.</p></div>`, 'Candidatar'))) return;
      run(() => api.applyRecruit(r.id), 'Candidatura enviada! Agora é só aguardar quem criou o recrutamento.');
    });
    $('#rc-withdraw')?.addEventListener('click', async () => {
      if (!(await confirmDialog(app?.status === 'accepted' ? 'Sair do grupo? Sua vaga fica livre para outra pessoa.' : 'Desistir da candidatura?', app?.status === 'accepted' ? 'Sair' : 'Desistir'))) return;
      run(() => api.withdrawRecruit(r.id), app?.status === 'accepted' ? 'Você saiu do grupo' : 'Candidatura retirada');
    });
    $('#rc-approve')?.addEventListener('click', () => run(() => api.decideRecruit(r.id, true), 'Recrutamento aprovado: já aparece para todos'));
    $('#rc-reject')?.addEventListener('click', () => openRecruitReject(r));
    $('#rc-edit')?.addEventListener('click', () => openRecruitForm(r));
    $('#rc-close')?.addEventListener('click', async () => {
      if (!(await confirmDialog(`Encerrar “${r.title}”? Ninguém mais poderá se candidatar. ${mine ? 'Você' : 'Quem criou'} pode reabrir depois.`, 'Encerrar'))) return;
      run(() => api.closeRecruit(r.id, false), 'Recrutamento encerrado');
    });
    $('#rc-reopen')?.addEventListener('click', () => run(() => api.closeRecruit(r.id, true), 'Recrutamento reaberto'));
    $('#rc-delete')?.addEventListener('click', async () => {
      if (!(await confirmDialog(`Apagar “${r.title}” e todas as candidaturas? Isso não pode ser desfeito.`, 'Apagar'))) return;
      try { await api.deleteRecruit(r.id); toast('Recrutamento apagado'); location.hash = '#/recrutamentos'; } catch (e) { fail(e); }
    });
    const decide = (attr, status, msg) => main.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener('click', () =>
      run(() => api.decideApplication(r.id, b.getAttribute(attr), status), msg)));
    decide('data-rc-accept', 'accepted', 'Candidato aceito');
    decide('data-rc-decline', 'declined', 'Candidato recusado');
    decide('data-rc-undo', 'applied', 'Voltou para a lista de candidatos');
  }

  function openRecruitReject(r) {
    openDialog(`<form id="rcr-form" class="stack">
        <h2>Recusar recrutamento</h2>
        <p class="muted small" style="margin:0">“${esc(r.title)}” de ${esc(nameOf(r.created_by))}</p>
        <div class="field"><label for="rcr-note">Motivo <span class="muted small">(opcional, quem criou vê)</span></label>
          <textarea id="rcr-note" maxlength="300" placeholder="Ex.: já existe um recrutamento igual aberto"></textarea></div>
        <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn danger">Recusar</button></div>
      </form>`, (d) => {
      $('#rcr-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try {
          await api.decideRecruit(r.id, false, $('#rcr-note', d).value.trim() || null);
          dlg.close();
          toast('Recrutamento recusado');
          await route();
        } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  function openRecruitForm(r) {
    const editing = !!r;
    const v = r || { category: 'warband', slots: 7, wanted: {} };
    openDialog(`
      <form id="rc-form" class="stack">
        <h2>${editing ? 'Editar recrutamento' : 'Novo recrutamento'}</h2>
        ${!editing && !isLeader() ? '<p class="muted small" style="margin:0">Depois de criado, o recrutamento passa pela aprovação de um oficial ou do líder antes de aparecer para todos.</p>' : ''}
        <div class="field"><label for="rc-title">Título</label>
          <input id="rc-title" maxlength="80" required placeholder="Ex.: Procuro 7 para Grupo Guerreiro" value="${esc(v.title || '')}"></div>
        <div class="row rc-form-row">
          <div class="field spacer"><label for="rc-cat">Categoria</label>
            <select id="rc-cat" required>${RECRUIT_CATS.map((c) => `<option value="${c.key}" ${v.category === c.key ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}</select></div>
          <div class="field"><label for="rc-slots">Vagas</label>
            <input id="rc-slots" type="number" min="1" max="50" step="1" required value="${esc(v.slots)}" style="width:90px"></div>
        </div>
        <div class="field"><label for="rc-desc">Descrição <span class="muted small">(opcional)</span></label>
          <textarea id="rc-desc" maxlength="1000" placeholder="Horários, o que o grupo vai fazer, se precisa de Discord…">${esc(v.description || '')}</textarea></div>
        <div class="row rc-form-row">
          <div class="field spacer"><label for="rc-when">Data e hora da atividade <span class="muted small">(opcional)</span></label>
            <input id="rc-when" type="datetime-local" value="${v.activity_at ? toLocalInput(v.activity_at) : ''}"></div>
          <div class="field spacer"><label for="rc-deadline">Prazo de inscrição <span class="muted small">(opcional)</span></label>
            <input id="rc-deadline" type="datetime-local" value="${v.deadline_at ? toLocalInput(v.deadline_at) : ''}"></div>
        </div>
        <fieldset class="rc-classes">
          <legend>Classes procuradas <span class="muted small">(opcional: quantas de cada; qualquer classe pode se candidatar)</span></legend>
          <div class="rc-class-grid">${CLASSES.map((c) => `<label>${classTag(c.key)}<span>${esc(c.label)}</span>
            <input type="number" min="0" max="50" step="1" inputmode="numeric" data-want="${c.key}" value="${v.wanted?.[c.key] || ''}" placeholder="0" aria-label="${esc(c.label)}"></label>`).join('')}</div>
        </fieldset>
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">${editing ? 'Salvar' : isLeader() ? 'Publicar' : 'Enviar para aprovação'}</button>
        </div>
      </form>`, (d) => {
      $('#rc-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const wanted = {};
        d.querySelectorAll('[data-want]').forEach((i) => { wanted[i.dataset.want] = i.value; });
        const row = cleanRecruitRow({
          title: $('#rc-title', d).value, category: $('#rc-cat', d).value, description: $('#rc-desc', d).value,
          slots: $('#rc-slots', d).value, activity_at: $('#rc-when', d).value, deadline_at: $('#rc-deadline', d).value, wanted,
        });
        if (!row.title) return;
        const asked = Object.values(row.wanted).reduce((a, b) => a + b, 0);
        if (asked > row.slots) { toast(`As classes procuradas somam ${asked}, mais que as ${row.slots} vagas`, true); return; }
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try {
          if (editing) {
            await api.updateRecruit(r.id, row);
            dlg.close();
            toast('Recrutamento atualizado');
            await route();
          } else {
            const res = await api.createRecruit(row);
            dlg.close();
            toast(res.status === 'open' ? 'Recrutamento publicado!' : 'Recrutamento enviado! Ele aparece para todos depois que um oficial ou o líder aprovar.');
            location.hash = `#/recrutamento/${res.id}`;
          }
        } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  // =====================================================================
  //  Tickets: o membro fala com a liderança (pode ser anônimo)
  //  Aba "Tickets" = os meus; aba "Atendimento" = líder e oficiais respondem.
  // =====================================================================
  state.tickets = [];
  state.revealed = {}; // autor revelado pelo líder (só na memória desta página)
  async function loadTickets() {
    if (!TICKETS_ON || !isMember()) { state.tickets = []; return; }
    try { state.tickets = await api.tickets(); } catch (e) { console.warn('tickets', e); state.tickets = []; }
  }
  const ticketSeenKey = (id) => `tk-seen-${state.user?.id}-${id}`;
  const ticketSeen = (id) => { try { return Number(localStorage.getItem(ticketSeenKey(id))) || 0; } catch { return 0; } };
  const markTicketSeen = (id) => { try { localStorage.setItem(ticketSeenKey(id), String(Date.now())); } catch { /* ignora */ } };
  const lastPublic = (t) => [...(t.messages || [])].reverse().find((m) => !m.internal);
  const lastActivity = (t) => t.messages?.[t.messages.length - 1]?.created_at || t.created_at;
  // Meu ticket com resposta nova da liderança (ou encerrado por ela) que eu ainda não abri
  const replyNews = (t) => { const m = lastPublic(t); return m && !m.from_author && Date.parse(m.created_at) > ticketSeen(t.id) ? m.created_at : null; };
  const closedNews = (t) => {
    if (t.status !== 'resolved') return null;
    const l = [...(t.log || [])].reverse().find((x) => x.to_status === 'resolved');
    return l && !l.by_author && Date.parse(l.at) > ticketSeen(t.id) ? l.at : null;
  };
  // Momento da novidade mais recente (resposta ou encerramento), ou null
  const ticketNewsAt = (t) => {
    if (!t.mine) return null;
    const a = replyNews(t), b = closedNews(t);
    return a && b ? (Date.parse(a) > Date.parse(b) ? a : b) : a || b;
  };
  const ticketHasNews = (t) => !!ticketNewsAt(t);
  // Pendência pela última mensagem pública: 'staff' = pendente atendimento; 'author' = pendente autor
  const ticketPending = (t) => (t.status === 'resolved' ? null : lastPublic(t)?.from_author ? 'staff' : 'author');
  // Ticket de outra pessoa esperando a liderança
  const ticketAwaiting = (t) => !t.mine && ticketPending(t) === 'staff';
  // Líder e oficiais (com "Ver tickets") usam só a aba Atendimento, que também tem os tickets deles
  const supportOn = () => TICKETS_ON && isOfficer() && can('ticket_view');
  const ticketBadgeMine = () => (state.tickets || []).filter(ticketHasNews).length;
  const ticketBadgeStaff = () => (supportOn() ? (state.tickets || []).filter(ticketAwaiting).length + ticketBadgeMine() : 0);
  // Contador no botão 💬 da Central de Atendimento
  function updateHelpFab() {
    const fab = $('#help-fab');
    if (!fab) return;
    let b = fab.querySelector('.help-fab-badge');
    if (!b) { b = document.createElement('span'); b.className = 'help-fab-badge'; fab.appendChild(b); }
    const n = supportOn() ? ticketBadgeStaff() : ticketBadgeMine();
    b.hidden = !n;
    b.textContent = n > 99 ? '99+' : String(n);
    const mine = ticketBadgeMine();
    fab.title = mine ? `Central de Atendimento: a staff respondeu ${mine === 1 ? '1 ticket seu' : `${mine} tickets seus`}`
      : supportOn() ? 'Central de Atendimento: tickets dos membros' : 'Central de Atendimento: fale com a liderança';
  }
  // Aviso na tela quando a staff responde um ticket meu (uma vez por resposta, também entre visitas)
  const tkToastKey = () => `tk-toasted-${state.user?.id}`;
  // ---------- Avisos da liderança (ex.: atributos alterados pelo líder) ----------
  async function loadNotices() {
    state.notices = await api.myNotices(myAccounts().map((a) => a.id)).catch(() => []); // banco sem a tabela: sem avisos
  }
  const noticeWho = (n) => (n.user_id === state.user.id ? null : displayName(memberById(n.user_id) || { game_name: 'conta pilotada' }));
  const noticeTitle = (n) => (noticeWho(n) ? `Os atributos de ${noticeWho(n)} foram alterados pela liderança` : 'Seus atributos foram alterados pela liderança');
  const noticeChanges = (n) => Object.entries(n.changes || {}).map(([k, [a, b]]) => (k === 'char_class'
    ? `Classe: ${CLASS[a]?.label || '—'} → ${CLASS[b]?.label || '—'}`
    : `${ATTRS.find((x) => x.key === k)?.label || k}: ${fmtNum(a)} → ${fmtNum(b)}`));
  function notifyNotices() {
    const old = $('#bn-notice');
    const items = state.user && isMember() ? state.notices || [] : [];
    if (!items.length) { old?.remove(); return; }
    const box = old || document.createElement('div');
    box.id = 'bn-notice';
    box.className = 'bn-notice';
    box.setAttribute('role', 'alert');
    box.innerHTML = `<div class="bn-notice-head">⚠️ <b>Aviso da liderança</b></div>
      ${items.slice(0, 3).map((n) => `<div class="bn-notice-item">
        <b>${esc(noticeTitle(n))}, entrar em contato com a staff.</b>
        <ul>${noticeChanges(n).map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
        <small class="muted">${esc(fmtWhenShort(n.created_at))}</small>
      </div>`).join('')}
      <div class="row end"><button type="button" class="btn small primary" id="bn-ok">Entendi</button></div>`;
    if (!old) document.body.appendChild(box);
    $('#bn-ok', box).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await api.ackNotices(items.map((n) => n.id));
        const done = new Set(items.map((n) => n.id));
        state.notices = (state.notices || []).filter((n) => !done.has(n.id));
        box.remove();
        renderBell();
      } catch (err) { fail(err); btn.disabled = false; }
    });
  }
  function notifyTicketReplies() {
    if (!TICKETS_ON || !state.user || !isMember()) return;
    let done = {};
    try { done = JSON.parse(localStorage.getItem(tkToastKey()) || '{}') || {}; } catch { done = {}; }
    const here = parseRoute().tk;
    const news = (state.tickets || []).filter((t) => ticketHasNews(t) && !(here && Number(here[1]) === t.id))
      .sort((a, b) => Date.parse(ticketNewsAt(b)) - Date.parse(ticketNewsAt(a)));
    // Ao entrar no site: aviso na tela com atalho direto para o ticket
    if (loginNoticeFor !== state.user.id) {
      loginNoticeFor = state.user.id;
      if (news.length) {
        news.forEach((t) => { done[t.id] = ticketNewsAt(t); });
        try { localStorage.setItem(tkToastKey(), JSON.stringify(done)); } catch { /* ignora */ }
        return openTicketNotice(news);
      }
    }
    const fresh = news.filter((t) => done[t.id] !== ticketNewsAt(t));
    if (!fresh.length) return;
    fresh.forEach((t) => { done[t.id] = ticketNewsAt(t); });
    try { localStorage.setItem(tkToastKey(), JSON.stringify(done)); } catch { /* ignora */ }
    toast(fresh.length === 1
      ? `💬 ${closedNews(fresh[0]) ? 'A staff encerrou' : 'A staff respondeu'} seu ticket “${fresh[0].title}”. Toque no 💬 para ver.`
      : `💬 A staff respondeu ${fresh.length} tickets seus. Toque no 💬 para ver.`);
  }
  let loginNoticeFor = null;
  // O que aconteceu no ticket, para o aviso de entrada
  const newsLabel = (t) => (closedNews(t) && ticketNewsAt(t) === closedNews(t) ? 'foi resolvido pela staff' : 'foi respondido pela staff');
  function openTicketNotice(list) {
    const go = (id) => { dlg.close(); location.hash = `#/ticket/${id}`; };
    const one = list.length === 1 ? list[0] : null;
    const body = one
      ? `<p>Seu ticket <b>“${esc(one.title)}”</b> ${newsLabel(one)}.</p>
         <div class="row end"><button class="btn ghost" data-close>Depois</button><button class="btn primary" data-go="${one.id}">Ver o ticket</button></div>`
      : `<p>Você tem novidades em ${list.length} tickets:</p>
         <div class="tk-notice-list">${list.map((t) => `
           <div class="tk-notice-row"><div><b>“${esc(t.title)}”</b><div class="muted small">${newsLabel(t)}</div></div>
             <button class="btn small primary" data-go="${t.id}">Ver</button></div>`).join('')}</div>
         <div class="row end"><button class="btn ghost" data-close>Depois</button></div>`;
    openDialog(`<h2>💬 Retorno da staff</h2>${body}`, (d) => {
      d.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.go))));
    });
  }
  // Enquanto o site está aberto, confere novas respostas a cada minuto (e ao voltar para a aba)
  let ticketPollBusy = false;
  async function pollTickets() {
    if (ticketPollBusy || document.hidden || !TICKETS_ON || !state.user || !isMember()) return;
    ticketPollBusy = true;
    try {
      const here = parseRoute().tk;
      const count = (id) => (state.tickets || []).find((t) => t.id === id)?.messages?.length || 0;
      const before = here ? count(Number(here[1])) : 0;
      await loadTickets();
      renderBell();
      notifyTicketReplies();
      // Na conversa aberta, mostra a mensagem nova (se a pessoa não estiver escrevendo)
      if (here && count(Number(here[1])) !== before && !$('#tk-body')?.value.trim()) await viewTicket(Number(here[1]));
    } catch (e) { console.warn('tickets', e); } finally { ticketPollBusy = false; }
  }
  setInterval(pollTickets, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollTickets(); });
  const ownerLabel = (t) => (t.assigned_to === state.user.id ? 'Com você' : `Responsável: ${nameOf(t.assigned_to)}`);
  function ticketAuthorLabel(t) {
    if (t.mine) return t.anonymous ? 'Você (anônimo)' : 'Você';
    if (t.author_id) return nameOf(t.author_id);
    return state.revealed[t.id] ? `🕶️ Anônimo (${nameOf(state.revealed[t.id])})` : '🕶️ Anônimo';
  }
  function ticketBadges(t, staff = supportOn()) {
    const cat = TICKET_CAT[t.category] || TICKET_CAT.other;
    const pend = ticketPending(t);
    return [
      `<span class="badge rc-cat tk-cat-${esc(t.category)}">${esc(cat.label)}</span>`,
      `<span class="badge tk-st tk-st-${esc(t.status)}">${esc(TICKET_STATUS[t.status] || t.status)}</span>`,
      t.anonymous ? '<span class="badge rc-closed">🕶️ Anônimo</span>' : '',
      t.mine && staff ? '<span class="badge rc-mine">Seu ticket</span>' : '',
      ticketHasNews(t) ? '<span class="badge warn">Resposta nova</span>' : '',
      staff && !t.mine && pend ? (ticketStage(t) === 'triage' ? '<span class="badge tk-pend-staff">🆕 Triagem</span>'
        : `<span class="badge tk-pend-${pend}">${pend === 'staff' ? '⏳ Pendente retorno' : '💬 Pendente solicitante'}</span>`) : '',
    ].join('');
  }
  // Responsável em destaque (quem atende)
  function ownerTag(t) {
    if (t.status === 'resolved' && !t.assigned_to) return '';
    return t.assigned_to
      ? `<span class="tk-owner${t.assigned_to === state.user.id ? ' me' : ''}">👤 ${esc(ownerLabel(t))}</span>`
      : '<span class="tk-owner none">👤 Sem responsável</span>';
  }
  // Histórico de status: quem encerrou ou reabriu (o jogador que abriu ou a staff)
  const lastClose = (t) => (t.status === 'resolved' ? [...(t.log || [])].reverse().find((l) => l.to_status === 'resolved') : null);
  function tkWho(t, l) {
    if (l.by_author) return t.mine ? 'por você' : `pelo jogador${t.author_id ? ` (${nameOf(t.author_id)})` : t.anonymous ? ' (anônimo)' : ''}`;
    if (!l.actor) return '';
    return l.actor === state.user.id ? 'por você (staff)' : `pela staff (${nameOf(l.actor)})`;
  }
  function tkLogText(t, l) {
    const who = tkWho(t, l);
    const w = who ? ` ${who}` : '';
    if (l.to_status === 'resolved') return `✔ Encerrado${w}`;
    if (l.from_status === 'resolved') return `↺ Reaberto${w}`;
    if (l.to_status === 'progress') return `💬 Colocado em atendimento${w}`;
    return `Voltou para Aberto${w}`;
  }
  const closedLine = (t) => { const l = lastClose(t); return l ? `${tkLogText(t, l)} em ${fmtWhen(l.at)}` : ''; };

  function ticketRowHtml(t, staff) {
    const cat = TICKET_CAT[t.category] || TICKET_CAT.other;
    const n = t.messages.filter((m) => !m.internal).length;
    const closed = closedLine(t);
    return `<a class="card tk-row" href="#/ticket/${t.id}">
      <span class="rc-icon" aria-hidden="true">${cat.icon}</span>
      <div class="rc-body">
        <div class="tk-row-top"><div class="tk-title">${esc(t.title)}</div>${staff ? ownerTag(t) : ''}</div>
        <div class="rc-badges">${ticketBadges(t, staff)}</div>
        <div class="muted small">${staff ? `Aberto por <b>${esc(ticketAuthorLabel(t))}</b> · ` : ''}${n} mensage${n === 1 ? 'm' : 'ns'} · atualizado ${esc(fmtWhen(lastActivity(t)))}${!staff && t.assigned_to ? ` · com ${esc(nameOf(t.assigned_to))}` : ''}</div>
        ${closed ? `<div class="tk-closed small">${esc(closed)}</div>` : ''}
      </div>
    </a>`;
  }

  // ---------- Anexos (imagens) ----------
  const imagePickerHtml = () => `<div class="tk-files">
      <label class="btn small ghost tk-attach">📎 Anexar imagens<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></label>
      <span class="muted small">até ${TICKET_MAX_IMAGES} por mensagem</span>
      <div class="tk-previews"></div>
    </div>`;
  function bindImagePicker(root) {
    const input = $('.tk-files input[type=file]', root);
    const prev = $('.tk-previews', root);
    let files = [];
    const draw = () => {
      prev.innerHTML = files.map((f, i) => `<span class="tk-thumb"><img src="${esc(f.url)}" alt=""><button type="button" data-rm="${i}" title="Tirar esta imagem" aria-label="Tirar esta imagem">×</button></span>`).join('');
      prev.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => {
        const [f] = files.splice(Number(b.dataset.rm), 1);
        URL.revokeObjectURL(f.url);
        draw();
      }));
    };
    input.addEventListener('change', () => {
      const add = [...input.files].filter((f) => f.type.startsWith('image/'));
      if (files.length + add.length > TICKET_MAX_IMAGES) toast(`Máximo de ${TICKET_MAX_IMAGES} imagens por mensagem`, true);
      add.slice(0, TICKET_MAX_IMAGES - files.length).forEach((f) => files.push({ file: f, url: URL.createObjectURL(f) }));
      input.value = '';
      draw();
    });
    return { files: () => files.map((f) => f.file) };
  }
  async function uploadTicketImages(files, status) {
    const urls = [];
    for (const raw of files) {
      if (status) status.textContent = `Enviando imagem ${urls.length + 1} de ${files.length}…`;
      const f = await prepareImage(raw);
      if (f.size > 5 * 1024 * 1024) throw new Error('Uma das imagens passa de 5 MB mesmo depois de otimizada. Use uma imagem menor.');
      urls.push(await api.uploadTicketImage(f));
    }
    return urls;
  }
  const imagesHtml = (imgs) => (imgs?.length ? `<div class="tk-imgs">${imgs.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener" title="Abrir imagem"><img src="${esc(u)}" alt="Imagem anexada" loading="lazy"></a>`).join('')}</div>` : '');

  // ---------- Aba "Tickets" (os meus) ----------
  async function viewTickets() {
    if (supportOn()) { location.hash = '#/atendimento'; return; }
    renderHeader('tickets');
    const mine = state.tickets.filter((t) => t.mine).sort((a, b) => Date.parse(lastActivity(b)) - Date.parse(lastActivity(a)));
    const open = mine.filter((t) => t.status !== 'resolved');
    const done = mine.filter((t) => t.status === 'resolved');
    main.innerHTML = `
      <div class="page-head"><h1>Central de Atendimento</h1><button class="btn primary" id="btn-new-tk">+ Novo ticket</button></div>
      <p class="muted small">Fale com a liderança do clã: sugestões, melhorias, dúvidas, problemas no site, reclamações ou denúncias. O líder e os oficiais respondem aqui mesmo, e você pode abrir o ticket de forma anônima.</p>
      <div class="section-head"><h2>Em aberto</h2></div>
      ${open.length ? open.map((t) => ticketRowHtml(t, false)).join('') : '<div class="card empty">Você não tem tickets em aberto.</div>'}
      ${done.length ? `<div class="section-head"><h2>Resolvidos</h2></div>${done.map((t) => ticketRowHtml(t, false)).join('')}` : ''}`;
    $('#btn-new-tk').addEventListener('click', openTicketForm);
  }

  // ---------- Aba "Atendimento" (líder e oficiais) ----------
  // me = só os tickets atendidos por mim (responsável = eu); vale nas abas Pendentes, Encerrados e Todos
  const SUP = { view: 'p_return', cat: '', me: true };
  const SUP_VIEWS = [
    ['triage', 'Triagem'], ['p_return', 'Pendente Retorno'], ['p_req', 'Pendente Solicitante'],
    ['closed', 'Encerrados'], ['opened', 'Abertos por mim'], ['all', 'Todos'],
  ];
  const SUP_WHO = ['p_return', 'p_req', 'closed', 'all'];
  // Etapa do ticket: triagem (ninguém assumiu nem respondeu), pendente retorno (última mensagem do solicitante),
  // pendente solicitante (última mensagem da liderança) ou encerrado
  function ticketStage(t) {
    if (t.status === 'resolved') return 'closed';
    if (!t.assigned_to && !t.messages.some((m) => !m.from_author && !m.internal)) return 'triage';
    return ticketPending(t) === 'staff' ? 'p_return' : 'p_req';
  }
  const STAGE_LABEL = { triage: 'Triagem', p_return: 'Pendente Retorno', p_req: 'Pendente Solicitante', closed: 'Encerrados' };
  const SUP_PICK = {
    triage: (t) => !t.mine && ticketStage(t) === 'triage',
    p_return: (t) => !t.mine && ticketStage(t) === 'p_return',
    p_req: (t) => !t.mine && ticketStage(t) === 'p_req',
    closed: (t) => !t.mine && ticketStage(t) === 'closed',
    opened: (t) => t.mine,
    all: () => true,
  };
  const attendedByMe = (t) => t.assigned_to === state.user.id;
  async function viewSupport() {
    if (!supportOn()) { location.hash = '#/tickets'; return; }
    renderHeader('support');
    const all = state.tickets;
    if (!SUP_PICK[SUP.view]) SUP.view = 'p_return';
    const who = SUP_WHO.includes(SUP.view);
    const onlyMe = who && SUP.me;
    const list = all.filter(SUP_PICK[SUP.view]).filter((t) => !SUP.cat || t.category === SUP.cat).filter((t) => !onlyMe || attendedByMe(t))
      .sort((a, b) => (ticketAwaiting(b) - ticketAwaiting(a)) || (Date.parse(lastActivity(b)) - Date.parse(lastActivity(a))));
    const nTriage = all.filter(SUP_PICK.triage).length;
    const nReturnMe = all.filter((t) => SUP_PICK.p_return(t) && attendedByMe(t)).length;
    const nReturn = all.filter(SUP_PICK.p_return).length;
    const nNews = all.filter(ticketHasNews).length;
    const reportsHidden = !isLeader() && permMode('ticket_reports') === 'deny';
    const fcount = { triage: nTriage, p_return: SUP.me ? nReturnMe : nReturn, opened: nNews };
    const rows = (arr) => arr.map((t) => ticketRowHtml(t, true)).join('');
    // Em "Todos", um bloco por etapa
    const sections = () => ['triage', 'p_return', 'p_req', 'closed']
      .map((k) => [k, list.filter((t) => ticketStage(t) === k)]).filter(([, arr]) => arr.length)
      .map(([k, arr]) => `<div class="section-head"><h2>${STAGE_LABEL[k]} <span class="muted small">(${arr.length})</span></h2></div>${rows(arr)}`).join('');
    main.innerHTML = `
      <div class="page-head"><h1>Central de Atendimento</h1><button class="btn primary" id="btn-new-tk">+ Abrir ticket</button></div>
      <p class="muted small"><b>${nTriage}</b> na triagem · <b>${nReturnMe}</b> pendente${nReturnMe === 1 ? '' : 's'} de retorno com você · <b>${nReturn}</b> pendente${nReturn === 1 ? '' : 's'} de retorno no total.${reportsHidden ? ' Os tickets de Reclamação / Denúncia ficam só com o líder.' : ''}</p>
      <div class="row tk-filters">
        <div class="seg rc-filter" role="group" aria-label="Filtrar tickets">
          ${SUP_VIEWS.map(([k, l]) => `<button class="${SUP.view === k ? 'on' : ''}" data-sup-v="${k}">${l}${fcount[k] ? ` <span class="tk-fcount">${fcount[k]}</span>` : ''}</button>`).join('')}
        </div>
      </div>
      <div class="row tk-filters tk-sub">
        <select class="inline" id="sup-cat" aria-label="Filtrar por categoria">
          <option value="">Todas as categorias</option>
          ${TICKET_CATS.filter((c) => !(reportsHidden && c.key === 'report')).map((c) => `<option value="${c.key}" ${SUP.cat === c.key ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}
        </select>
        ${who ? `<div class="tk-who" role="radiogroup" aria-label="Quem atende">
          <label><input type="radio" name="tk-who" value="all" ${SUP.me ? '' : 'checked'}> Todos</label>
          <label><input type="radio" name="tk-who" value="me" ${SUP.me ? 'checked' : ''}> Atendidos por mim</label>
        </div>` : ''}
      </div>
      ${!list.length ? `<div class="card empty">Nenhum ticket aqui${onlyMe ? ' atendido por você' : ''}.</div>`
        : SUP.view === 'all' ? sections() : rows(list)}`;
    main.querySelectorAll('input[name=tk-who]').forEach((r) => r.addEventListener('change', () => { SUP.me = r.value === 'me'; viewSupport(); }));
    $('#btn-new-tk').addEventListener('click', openTicketForm);
    main.querySelectorAll('[data-sup-v]').forEach((b) => b.addEventListener('click', () => { SUP.view = b.dataset.supV; viewSupport(); }));
    $('#sup-cat').addEventListener('change', (e) => { SUP.cat = e.target.value; viewSupport(); });
  }

  // ---------- Um ticket (conversa) ----------
  async function viewTicket(id) {
    const t = state.tickets.find((x) => x.id === id);
    if (t?.mine) { markTicketSeen(t.id); renderBell(); }
    const staff = !!t && !t.mine;
    const home = supportOn() ? ['#/atendimento', 'Central de Atendimento'] : ['#/tickets', 'Central de Atendimento'];
    renderHeader(supportOn() ? 'support' : 'tickets');
    if (!t) {
      main.innerHTML = `<p><a href="${home[0]}" class="small">← ${home[1]}</a></p><div class="card empty">Ticket não encontrado.</div>`;
      return;
    }
    const cat = TICKET_CAT[t.category] || TICKET_CAT.other;
    const canReply = t.mine || can('ticket_reply');
    const canStatus = t.mine || can('ticket_resolve');
    const who = (m) => {
      if (m.from_author) return t.mine ? 'Você' : ticketAuthorLabel(t);
      return m.author_id === state.user.id ? 'Você' : nameOf(m.author_id);
    };
    const msgHtml = (m) => {
      const me = m.author_id === state.user.id || (t.mine && m.from_author);
      return `<div class="tk-msg${me ? ' me' : ''}${m.internal ? ' internal' : ''}${m.from_author ? '' : ' staff'}">
        <div class="tk-msg-head"><b>${esc(who(m))}</b>${!m.from_author ? ' <span class="tk-role">Liderança</span>' : ''}${m.internal ? ' <span class="tk-int">🔒 Nota interna</span>' : ''}<span class="muted small">${esc(fmtWhen(m.created_at))}</span></div>
        ${m.body ? `<div class="tk-text">${esc(m.body)}</div>` : ''}
        ${imagesHtml(m.images)}
      </div>`;
    };
    // Mensagens e mudanças de status (encerrado, reaberto…) na ordem em que aconteceram
    const logHtml = (l) => `<div class="tk-event${l.to_status === 'resolved' ? ' done' : ''}"><span>${esc(tkLogText(t, l))}</span><span class="muted small">${esc(fmtWhen(l.at))}</span></div>`;
    const msgs = [
      ...t.messages.map((m) => ({ at: Date.parse(m.created_at), html: msgHtml(m) })),
      ...(t.log || []).map((l) => ({ at: Date.parse(l.at), html: logHtml(l) })),
    ].sort((a, b) => a.at - b.at).map((x) => x.html).join('');
    const closed = closedLine(t);
    const closedNote = t.status !== 'resolved' ? ''
      : `<p class="small rc-note ok">${closed ? esc(closed) : '✔ Ticket encerrado (antes do histórico existir, sem registro de quem encerrou)'}.${!staff ? ' Se precisar, escreva abaixo que ele é reaberto.' : ''}</p>`;

    const controls = [];
    if (staff) {
      if (can('ticket_reply')) {
        controls.push(t.assigned_to === state.user.id
          ? '<button class="btn small ghost" id="tk-unassign">Deixar de ser o responsável</button>'
          : `<button class="btn small ${t.assigned_to ? 'ghost' : 'primary'}" id="tk-assign">🙋 Assumir${t.assigned_to ? ' no lugar' : ''}</button>`);
      }
      if (can('ticket_resolve')) {
        controls.push(`<div class="seg" role="group" aria-label="Status do ticket">${Object.entries(TICKET_STATUS)
          .map(([k, l]) => `<button class="${t.status === k ? 'on' : ''}" data-tk-st="${k}">${l}</button>`).join('')}</div>`);
      }
      if (isLeader() && t.anonymous && !t.author_id && !state.revealed[t.id]) controls.push('<button class="btn small ghost" id="tk-reveal">🕶️ Revelar autor</button>');
    } else if (t.status !== 'resolved') controls.push('<button class="btn small ghost" id="tk-done">✔ Marcar como resolvido</button>');

    main.innerHTML = `
      <p><a href="${home[0]}" class="small">← ${home[1]}</a></p>
      <div class="page-head"><h1>${cat.icon} ${esc(t.title)}</h1></div>
      <div class="card tk-info">
        <div class="tk-row-top"><div class="rc-badges">${ticketBadges(t)}</div>${staff ? ownerTag(t) : ''}</div>
        <div class="muted small">Aberto por <b>${esc(ticketAuthorLabel(t))}</b> em ${esc(fmtWhen(t.created_at))}${!staff && t.assigned_to ? ` · Responsável: <b>${esc(nameOf(t.assigned_to))}</b>` : ''}</div>
        ${staff && state.revealed[t.id] ? `<p class="small rc-note">🕶️ Autor: <b>${esc(nameOf(state.revealed[t.id]))}</b>. Só você está vendo; nada fica registrado no ticket.</p>` : ''}
        ${t.mine && t.anonymous ? '<p class="small rc-note">🕶️ Seu nome fica oculto para os oficiais e o líder. Em casos graves, o líder pode ver quem abriu.</p>' : ''}
        ${closedNote}
        ${controls.length ? `<div class="row tk-controls">${controls.join('')}</div>` : ''}
      </div>
      <div class="tk-thread">${msgs}</div>
      ${canReply ? `<form id="tk-reply" class="card tk-compose stack">
        <textarea id="tk-body" maxlength="2000" placeholder="${staff ? 'Responder ao membro…' : 'Escreva uma mensagem…'}"></textarea>
        ${imagePickerHtml()}
        <div class="row">
          ${staff ? '<label class="tk-check"><input type="checkbox" id="tk-internal"> 🔒 Nota interna <span class="muted small">(só líder e oficiais veem)</span></label>' : ''}
          <span class="spacer"></span><span class="muted small" id="tk-status"></span>
          <button class="btn primary" type="submit">Enviar</button>
        </div>
      </form>` : '<p class="muted small">O líder não permite que oficiais respondam tickets.</p>'}`;
    const thread = $('.tk-thread');
    thread.lastElementChild?.scrollIntoView({ block: 'nearest' });

    const run = async (fn, msg) => { try { await fn(); if (msg) toast(msg); } catch (e) { fail(e); } await route(); };
    $('#tk-assign')?.addEventListener('click', () => run(() => api.assignTicket(t.id, state.user.id), 'Você assumiu o ticket: agora ele está Em atendimento'));
    $('#tk-unassign')?.addEventListener('click', () => run(() => api.assignTicket(t.id, null), 'Ticket sem responsável'));
    main.querySelectorAll('[data-tk-st]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.tkSt !== t.status) run(() => api.setTicketStatus(t.id, b.dataset.tkSt), `Status: ${TICKET_STATUS[b.dataset.tkSt]}`);
    }));
    $('#tk-done')?.addEventListener('click', () => run(() => api.setTicketStatus(t.id, 'resolved'), 'Ticket marcado como resolvido'));
    $('#tk-reveal')?.addEventListener('click', async () => {
      if (!(await confirmDialog('Ver quem abriu este ticket anônimo? Só você vai ver o nome, e nada fica registrado no ticket. Use apenas em casos graves.', 'Revelar autor'))) return;
      try { state.revealed[t.id] = await api.revealTicketAuthor(t.id); } catch (e) { fail(e); }
      await viewTicket(t.id);
    });
    const form = $('#tk-reply');
    if (form) {
      const picker = bindImagePicker(form);
      // A caixa cresce com o texto (até 60% da tela; depois rola)
      const box = $('#tk-body'); const grow = () => { box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight + 2, window.innerHeight * 0.6)}px`; };
      box.addEventListener('input', grow);
      const internal = $('#tk-internal');
      internal?.addEventListener('change', () => form.classList.toggle('internal', internal.checked));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = $('#tk-body').value.trim();
        const files = picker.files();
        if (!body && !files.length) { toast('Escreva uma mensagem ou anexe uma imagem', true); return; }
        const submit = $('button[type=submit]', form);
        const status = $('#tk-status');
        submit.disabled = true;
        try {
          const images = await uploadTicketImages(files, status);
          await api.postTicketMessage(t.id, { body, internal: !!internal?.checked, images });
          toast(internal?.checked ? 'Nota interna salva' : 'Mensagem enviada');
          await route();
        } catch (err) { fail(err); status.textContent = ''; submit.disabled = false; }
      });
    }
  }

  function openTicketForm() {
    openDialog(`
      <form id="tk-form" class="stack">
        <h2>Novo ticket</h2>
        <div class="field"><label for="tk-title">Assunto</label>
          <input id="tk-title" maxlength="100" required placeholder="Ex.: Sugestão de horário para a Vigília"></div>
        <div class="field"><label for="tk-cat">Categoria</label>
          <select id="tk-cat" required>
            <option value="" disabled selected hidden>Selecione…</option>
            ${TICKET_CATS.map((c) => `<option value="${c.key}">${c.icon} ${esc(c.label)}</option>`).join('')}
          </select></div>
        <div class="field"><label for="tk-msg">Mensagem</label>
          <textarea id="tk-msg" maxlength="2000" required placeholder="Conte com detalhes. Você poderá continuar a conversa depois."></textarea></div>
        ${imagePickerHtml()}
        <label class="tk-check tk-anon"><input type="checkbox" id="tk-anon"> 🕶️ Enviar anonimamente</label>
        <p class="muted small tk-anon-note" hidden>Seu nome fica oculto para os oficiais e o líder; só você vê que o ticket é seu. Em casos graves, o líder pode ver quem abriu.</p>
        <div class="row end">
          <span class="muted small" id="tk-fstatus"></span><span class="spacer"></span>
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Abrir ticket</button>
        </div>
      </form>`, (d) => {
      const picker = bindImagePicker(d);
      const anon = $('#tk-anon', d);
      anon.addEventListener('change', () => { $('.tk-anon-note', d).hidden = !anon.checked; });
      $('#tk-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = $('#tk-title', d).value.trim();
        const body = $('#tk-msg', d).value.trim();
        const category = $('#tk-cat', d).value;
        if (!title || !body || !TICKET_CAT[category]) return;
        const submit = $('button[type=submit]', d);
        const status = $('#tk-fstatus', d);
        submit.disabled = true;
        try {
          const images = await uploadTicketImages(picker.files(), status);
          const id = await api.createTicket({ title, category, anonymous: anon.checked, body, images });
          dlg.close();
          toast(anon.checked ? 'Ticket anônimo aberto! A liderança vai responder aqui.' : 'Ticket aberto! A liderança vai responder aqui.');
          location.hash = `#/ticket/${id}`;
        } catch (err) { fail(err); status.textContent = ''; submit.disabled = false; }
      });
    });
  }

  // ---------- Painel individual do membro (menu "Meu perfil") ----------

  const P = { days: 90, scope: 'clan' };
  let SERVER_POOL = null; // atributos dos rivais para o "Servidor" do perfil (carrega na primeira vez)

  // Sem userId = o próprio perfil. Oficiais e líder podem abrir o perfil de qualquer membro.
  async function viewMyPanel(userId) {
    const targetId = userId || state.user.id;
    const self = targetId === state.user.id;
    // Oficiais veem qualquer perfil; membros veem o próprio e o das contas que pilotam
    if (!self && !isOfficer() && !canActAs(targetId)) { location.hash = '#/perfil'; return; }
    loading();
    const since = P.days ? new Date(Date.now() - P.days * 86400000).toISOString() : null;
    const showNotes = !self && can('notes') && !canActAs(targetId);
    const showRestr = isOfficer();
    const [members, past, upcoming, changes, allNotes, mlog, pilots, absences, warRestr] = await Promise.all([
      api.members(), api.history(since), api.events(false), api.profileHistory(), showNotes ? api.notes() : Promise.resolve([]),
      api.membershipLog(targetId).catch(() => []), // se o banco ainda não tiver o histórico, mostra vazio
      api.pilots().catch(() => state.pilots || []),
      api.absences().catch(() => null), // null = o SQL das ausências ainda não foi rodado
      showRestr ? api.warRestrictions().catch(() => null) : Promise.resolve(null), // null = o SQL das restrições ainda não foi rodado
    ]);
    state.pilots = pilots;
    state.members = members;
    const me = members.find((m) => m.id === targetId) || (self ? state.me : null);
    if (!me) { main.innerHTML = '<div class="card empty">Membro não encontrado.<br><br><a href="#/membros">Voltar</a></div>'; return; }
    const phone = !self && can('view_phone') ? (await api.contacts()).find((c) => c.user_id === me.id)?.phone : null;
    const who = displayName(me);
    // Igual à Frequência: a Torre Amaldiçoada não cabe o clã inteiro, então fica fora da frequência do perfil
    const [f] = computeFrequency(past.filter((e) => norm(typeName(e.type_id)) !== 'torre amaldicoada'), [me]);
    const myChanges = changes.filter((h) => h.user_id === me.id);
    const teamIn = (ev) => ev.team_slots?.find((s) => s.user_id === me.id)?.team;

    // Sequência atual de presenças (do evento mais recente para trás)
    let streak = 0;
    for (const h of f.history) { if (h.was) streak++; else break; }

    const pctClass = (p) => (p == null ? 'muted' : p >= 0.75 ? 'c-yes' : p >= 0.5 ? 'c-gold' : 'c-no');
    const pctText = (p) => (p == null ? '—' : `${Math.round(p * 100)}%`);
    const periodLabel = P.days ? `últimos ${P.days} dias` : 'todo o histórico';

    // Próximos eventos com a minha resposta e o meu time
    const pending = upcoming.filter((ev) => !ev.rsvps.some((r) => r.user_id === me.id)).length;
    const upRows = upcoming.slice(0, 8).map((ev) => {
      const r = ev.rsvps.find((x) => x.user_id === me.id);
      const ans = !r ? (self ? '<span class="badge warn">Responder</span>' : '<span class="muted small">Sem resposta</span>')
        : r.going ? `<span class="c-yes small">✔ Vou${r.discord ? ' · 🎧' : ''}</span>` : '<span class="c-no small">✖ Não vou</span>';
      const t = teamIn(ev);
      return `<a class="ev-row" href="#/evento/${ev.id}">
        <span class="ev-date">${fmtShortDate(ev.starts_at)}<small>${fmtTime(ev.starts_at)}</small></span>
        <span class="ev-title">${esc(ev.title)}${t ? `<small>🛡 ${esc(t)}</small>` : ''}</span>${ans}</a>`;
    }).join('');

    // Últimos eventos com presença registrada
    const statusOf = (h) => (h.was ? ['Presente', 'c-yes'] : h.r?.going ? ['Confirmou e faltou', 'c-gold']
      : h.r ? ['Avisou que não ia', 'muted'] : ['Faltou sem responder', 'c-no']);
    const recentRows = f.history.slice(0, 10).map((h) => {
      const [label, cls] = statusOf(h);
      const t = teamIn(h.ev);
      return `<a class="ev-row" href="#/evento/${h.ev.id}">
        <span class="ev-date">${fmtShortDate(h.ev.starts_at)}<small>${fmtTime(h.ev.starts_at)}</small></span>
        <span class="ev-title">${esc(h.ev.title)}${t ? `<small>🛡 ${esc(t)}</small>` : ''}</span>
        <span class="${cls} small">${label}</span></a>`;
    }).join('');

    // Meus atributos comparados com a média do clã ou do servidor (clã + leitura mais recente de cada rival)
    const clan = activeMembers().filter(hasBuild);
    if (P.scope === 'server' && hasBuild(me) && !SERVER_POOL) SERVER_POOL = await api.serverPool().catch(() => null);
    const cmpRows = (group, groupLabel, short) => ATTRS.map((a) => {
      const vals = group.map((m) => m[a.key]).filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
      const mean = vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : null;
      const mineVal = me[a.key];
      const scale = Math.max(mineVal, mean || 0) * 1.1 || 1;
      const diff = mean ? (mineVal - mean) / mean : 0;
      return `<div class="cmp-row">
        <span class="cmp-label">${a.label}</span>
        <div class="cmp-track" title="${self ? 'Você' : esc(who)}: ${fmtNum(mineVal)} · ${groupLabel}: ${fmtNum(mean)}">
          <span class="me" style="width:${(100 * mineVal) / scale}%"></span>
          <span class="clan" style="width:${(100 * (mean || 0)) / scale}%"></span>
        </div>
        <span class="cmp-val"><b>${fmtNum(mineVal)}</b><small>${short} ${fmtNum(mean)}</small></span>
        <span class="cmp-diff ${diff >= 0 ? 'c-yes' : 'c-no'}">${diff >= 0 ? '+' : ''}${Math.round(diff * 100)}%</span>
      </div>`;
    }).join('');
    const noBuild = `<p class="muted">${self ? 'Informe sua classe e seus atributos em “Editar perfil” para comparar com o clã.' : 'Este membro ainda não informou classe e atributos.'}</p>`;
    // Mesma faixa de Ressonância (±500)
    const BAND = 500;
    const bandLo = Math.max(0, (me.resonance || 0) - BAND);
    const bandHi = (me.resonance || 0) + BAND;
    const youH = self ? 'Você' : esc(who);
    const cmpCards = () => {
      const pool = P.scope === 'server' && Array.isArray(SERVER_POOL) ? SERVER_POOL : null;
      const group = pool ? [...clan, ...pool] : clan;
      const word = pool ? 'servidor' : 'clã';
      const unit = (n) => (pool ? (n === 1 ? 'jogador' : 'jogadores') : (n === 1 ? 'membro' : 'membros'));
      const nRiv = pool ? new Set(pool.map((x) => x.scan_id)).size : 0;
      const band = hasBuild(me) ? group.filter((m) => m.id !== me.id && m.resonance != null && m.resonance >= bandLo && m.resonance <= bandHi) : [];
      const bandHtml = !hasBuild(me) ? noBuild
        : !band.length ? `<p class="muted">Nenhum outro ${pool ? 'jogador' : 'membro'} com Ressonância entre ${fmtNum(bandLo)} e ${fmtNum(bandHi)}.</p>`
          : cmpRows(band, 'Média da faixa', 'faixa');
      return `<div class="card" id="pf-cmp-avg">
          <h2>${youH} × média do ${word}</h2>
          <div class="cmp-legend small"><span><i class="lg me"></i>${youH}</span><span><i class="lg clan"></i>Média de ${fmtNum(group.length)} ${unit(group.length)}${pool ? ` (INFERNUM + ${nRiv} ${nRiv === 1 ? 'clã rival' : 'clãs rivais'})` : ''}</span></div>
          ${hasBuild(me) ? cmpRows(group, `Média do ${word}`, word) : noBuild}
        </div>
        <div class="card" id="pf-cmp-band">
          <h2>${youH} × mesma faixa${pool ? ' do servidor' : ''}</h2>
          <div class="cmp-legend small"><span><i class="lg me"></i>${youH}</span><span><i class="lg clan"></i>${hasBuild(me) ? `Média de ${fmtNum(band.length)} ${unit(band.length)} com Ressonância ${fmtNum(bandLo)}–${fmtNum(bandHi)}` : 'Mesma faixa de Ressonância (±500)'}</span></div>
          ${bandHtml}
        </div>`;
    };
    const scopeMsg = () => (P.scope !== 'server' ? ''
      : SERVER_POOL == null ? 'A comparação com o servidor ainda não está ativa no banco.'
        : !SERVER_POOL.length ? 'Nenhum clã rival mapeado ainda: só o INFERNUM entra na conta.' : 'Médias sem nomes: INFERNUM + a leitura mais recente de cada clã rival.');
    const scopeHtml = hasBuild(me) ? `<div class="cmp-scope" role="radiogroup" aria-label="Comparar os atributos com">
        <span class="muted small">Comparar os atributos com:</span>
        ${[['clan', 'Clã'], ['server', 'Servidor']].map(([v, l]) => `<label class="radio"><input type="radio" name="pf-scope" value="${v}" ${P.scope === v ? 'checked' : ''}> ${l}</label>`).join('')}
        <span class="muted small" id="pf-scope-msg">${scopeMsg()}</span>
      </div>` : '';

    main.innerHTML = `
      ${self ? '' : '<p><a href="#/membros" class="small">← Membros</a></p>'}
      <div class="page-head">
        <h1>${self ? 'Meu perfil' : 'Perfil do membro'}</h1>
        <select class="inline" id="p-days" aria-label="Período">
          ${[[30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [0, 'Todo o histórico']].map(([v, l]) => `<option value="${v}" ${P.days === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>

      <div class="card me-card">
        <div class="row">
          ${avatar(me, 'xl')}
          <div class="spacer">
            <div class="me-name">${esc(displayName(me))}${medalsHtml(me.id, 4)}${me.role === 'former' ? ' <span class="badge former-badge">Ex-membro</span>' : ''}</div>
            <div class="muted small">${me.game_name ? `${esc(me.discord_name)} · ` : ''}${ROLE_LABEL[me.role]}${me.created_at ? ` · no clã desde ${new Date(me.created_at).toLocaleDateString('pt-BR')}` : ''}${phone ? ` · <a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}">📞 ${esc(phone)}</a>` : ''}</div>
            ${me.char_class ? `<div class="member-build">${classTag(me.char_class)}${CLASS[me.char_class].label !== CLASS[me.char_class].short ? ` <span>${esc(CLASS[me.char_class].label)}</span>` : ''}<span class="chip-stats">${statsLine(me)}</span></div>` : ''}
          </div>
          ${self ? `<div class="row me-actions"><button class="btn small" id="btn-photo-pf">📷 ${me.custom_avatar_url ? 'Trocar foto' : 'Enviar foto'}</button><button class="btn small" id="btn-edit-pf">✎ Editar perfil</button>${ACTIVE_ROLES.includes(me.role) ? '<a class="btn small" href="#/minhas-configuracoes">⚙️ Minhas configurações</a>' : ''}${canAlias(me) ? '<button class="btn small" id="btn-alias">🏷️ Codinome</button>' : ''}</div>`
            : canEditMember(me) || (canActAs(me.id) && ACTIVE_ROLES.includes(me.role)) ? `<div class="row me-actions">${canEditMember(me) ? '<button class="btn small" id="btn-edit-member" title="Editar nick, codinome e atributos">✎ Editar</button>' : ''}${canActAs(me.id) && ACTIVE_ROLES.includes(me.role) ? `<a class="btn small" href="#/minhas-configuracoes/${encodeURIComponent(me.id)}">⚙️ Configurações</a>` : ''}</div>` : ''}
        </div>
      </div>

      <div class="stats" style="margin-top:12px">
        <div class="card stat"><div class="stat-num ${pctClass(f.pct)}">${pctText(f.pct)}</div><div class="muted small">${self ? 'sua frequência' : 'frequência'} (${periodLabel})</div></div>
        <div class="card stat"><div class="stat-num">${f.present}<span class="muted" style="font-size:1rem">/${f.total}</span></div><div class="muted small">presenças em eventos registrados</div></div>
        <div class="card stat"><div class="stat-num c-gold">${streak}</div><div class="muted small">${streak === 1 ? 'presença seguida' : 'presenças seguidas'} (sequência atual)</div></div>
        <div class="card stat"><div class="stat-num ${f.noShow ? 'c-no' : 'c-yes'}">${f.noShow}</div><div class="muted small">vezes que confirmou e faltou</div></div>
      </div>

      ${powerRankCard(me, self)}
      ${evoCard()}

      ${scopeHtml}
      <div class="panels">
        ${cmpCards()}
        <div class="card">
          <h2>Próximos eventos ${pending ? `<span class="badge warn">${pending} sem resposta</span>` : ''}</h2>
          ${upRows || '<p class="muted">Nenhum evento agendado.</p>'}
        </div>
        <div class="card">
          <h2>Últimos eventos</h2>
          ${recentRows || '<p class="muted">Ainda não há eventos com presença registrada neste período.</p>'}
        </div>
        <div class="card">
          <h2>Histórico de alterações</h2>
          <div class="hist">${histItemsHtml(myChanges) || '<p class="muted">Nenhuma alteração registrada ainda.</p>'}</div>
        </div>
        ${absences && ACTIVE_ROLES.includes(me.role) && (canActAs(me.id) || isOfficer()) ? absencesCard(me, absences) : ''}
      </div>
      ${pilotsCard(me, self)}
      ${membershipCard(mlog.filter((h) => h.user_id === me.id), members)}
      ${leaveCard(me)}
      ${ticketsCard(me, self)}
      ${showRestr && ACTIVE_ROLES.includes(me.role) ? restrCard(me, warRestr) : ''}
      ${showNotes ? notesCard(me, allNotes.filter((n) => n.member_id === me.id), members) : ''}`;

    $('#btn-edit-pf')?.addEventListener('click', () => openProfile());
    // Trocar a foto direto do painel, sem abrir o formulário
    $('#btn-photo-pf')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      pickImageFile(async (file) => {
        const label = btn.textContent;
        btn.disabled = true; btn.textContent = 'Enviando…';
        try { if (await uploadAvatarFile(file)) await viewMyPanel(userId); } catch (err) { fail(err); }
        finally { if (document.body.contains(btn)) { btn.disabled = false; btn.textContent = label; } }
      });
    });
    $('#btn-edit-member')?.addEventListener('click', () => openMemberEdit(me, () => viewMyPanel(userId)));
    $('#btn-alias')?.addEventListener('click', () => openAliasDialog(me, () => viewMyPanel(userId)));
    $('#btn-pr-fill')?.addEventListener('click', openProfile);
    $('#btn-pr-info')?.addEventListener('click', () => openPowerInfo(me));
    bindEvo(me, myChanges, self);
    bindPilotsCard(me, () => viewMyPanel(userId));
    bindAbsences(me, absences || [], () => viewMyPanel(userId));
    bindLeave(me, () => viewMyPanel(userId));
    $('#p-days').addEventListener('change', (e) => { P.days = Number(e.target.value); viewMyPanel(userId); });
    // Clã / Servidor: troca só os dois quadros de comparação
    main.querySelectorAll('[name="pf-scope"]').forEach((r) => r.addEventListener('change', async () => {
      P.scope = r.value;
      const msg = $('#pf-scope-msg');
      if (P.scope === 'server' && !SERVER_POOL) {
        msg.textContent = 'Carregando…';
        SERVER_POOL = await api.serverPool().catch(() => null);
        if (P.scope !== 'server' || !document.body.contains(msg)) return;
      }
      msg.textContent = scopeMsg();
      const tmp = document.createElement('div');
      tmp.innerHTML = cmpCards();
      $('#pf-cmp-avg').replaceWith(tmp.children[0]);
      $('#pf-cmp-band').replaceWith(tmp.children[0]);
    }));

    // Restrições na Guerra
    $('#rs-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      const groups = [...f.querySelectorAll('[name="rs-g"]:checked')].map((c) => c.value);
      const reason = $('#rs-reason').value.trim().slice(0, 200);
      const until = $('#rs-until').value || null;
      if (until && until < localDay()) { toast('A data de fim já passou', true); return; }
      e.submitter && (e.submitter.disabled = true);
      try {
        await api.saveWarRestrictions(me.id, groups.map((g) => ({ war_group: g, reason, until })));
        toast(groups.length ? 'Restrições salvas' : 'Restrições removidas');
        await viewMyPanel(userId);
      } catch (err) { fail(err); if (e.submitter) e.submitter.disabled = false; }
    });

    // Anotações internas
    $('#note-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ta = $('#note-body');
      const body = ta.value.trim();
      if (!body) return;
      e.submitter && (e.submitter.disabled = true);
      try { await api.addNote(me.id, body); toast('Anotação adicionada'); await viewMyPanel(userId); } catch (err) { fail(err); if (e.submitter) e.submitter.disabled = false; }
    });
    main.querySelectorAll('[data-del-note]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('Apagar esta anotação? Não dá para desfazer.', 'Apagar'))) return;
      try { await api.deleteNote(Number(b.dataset.delNote)); toast('Anotação apagada'); await viewMyPanel(userId); } catch (err) { fail(err); }
    }));
  }

  // ---------- Rank de força (perfil) ----------
  // Cada atributo vira uma nota de 0 a 100 comparada ao melhor do clã; a pontuação (0 a 1000) é a média ponderada.
  const POWER_WEIGHTS = { resonance: 0.5, armor: 0.175, armor_pen: 0.175, potency: 0.075, resistance: 0.075 };
  function powerRanking() {
    const list = activeMembers().filter(hasBuild);
    const max = Object.fromEntries(ATTRS.map((a) => [a.key, Math.max(0, ...list.map((m) => m[a.key] || 0))]));
    return list.map((m) => ({
      m,
      score: Math.round(10 * ATTRS.reduce((s, a) => s + (POWER_WEIGHTS[a.key] || 0) * (max[a.key] ? (100 * (m[a.key] || 0)) / max[a.key] : 0), 0)),
    })).sort((a, b) => (b.score - a.score) || byName(a.m, b.m));
  }
  const ordinal = (n) => `${n}º`;
  // ---------- Evolução do personagem ----------
  // Pontos de um atributo ao longo do tempo, a partir do histórico de alterações do perfil
  function evoSeries(person, changes, key) {
    const list = changes.filter((h) => h.changes && h.changes[key])
      .map((h) => ({ t: Date.parse(h.changed_at), from: h.changes[key][0], to: h.changes[key][1] }))
      .filter((h) => Number.isFinite(h.t)).sort((a, b) => a.t - b.t);
    const pts = [];
    const fmtD = (t) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    // Valor antes da primeira alteração registrada (marcado um dia antes dela)
    if (list.length && list[0].from != null) {
      const t = list[0].t - 86400000;
      pts.push({ t, v: Number(list[0].from), label: fmtD(t), tip: `${fmtD(t)}: ${fmtNum(Number(list[0].from))} (valor inicial)` });
    }
    list.forEach((h) => { if (h.to != null) pts.push({ t: h.t, v: Number(h.to), label: fmtD(h.t), tip: `${fmtD(h.t)}: ${fmtNum(Number(h.to))}` }); });
    // Até hoje, com o valor atual
    const now = Date.now(); const cur = person[key];
    if (pts.length && cur != null && now - pts[pts.length - 1].t > 3600e3) pts.push({ t: now, v: Number(cur), label: 'hoje', tip: `Hoje: ${fmtNum(Number(cur))}`, dot: false });
    return { pts, last: list.length ? list[list.length - 1].t : null };
  }

  function evoCard() {
    return `<div class="card evo-card">
      <h2>📈 Evolução do personagem</h2>
      <div class="evo-tabs" role="tablist">${ATTRS.slice().sort((a, b) => (a.key === 'resonance' ? -1 : b.key === 'resonance' ? 1 : 0))
        .map((a) => `<button type="button" class="evo-tab" role="tab" data-evo="${a.key}">${esc(a.label)}</button>`).join('')}</div>
      <div id="evo-body"></div>
    </div>`;
  }

  function bindEvo(person, changes, self) {
    const body = $('#evo-body');
    if (!body) return;
    const show = (key) => {
      document.querySelectorAll('.evo-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.evo === key)));
      const attr = ATTRS.find((a) => a.key === key);
      const { pts, last } = evoSeries(person, changes, key);
      if (pts.length < 2) {
        body.innerHTML = `<p class="muted small evo-empty">Ainda não há alterações de ${esc(attr.label)} registradas. O gráfico aparece quando ${self ? 'você atualizar' : 'o perfil for atualizado'} com um valor novo.</p>`;
        return;
      }
      const first = pts[0].v; const cur = pts[pts.length - 1].v; const diff = cur - first;
      const pct = first ? (diff / first) * 100 : null;
      const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
      const cls = diff > 0 ? 'c-yes' : diff < 0 ? 'c-no' : 'muted';
      const since = new Date(pts[0].t).toLocaleDateString('pt-BR');
      // Maior valor já registrado (só aparece quando o atual está abaixo dele)
      const top = pts.reduce((b, p, i) => (p.v > b.p.v ? { p, i } : b), { p: pts[0], i: 0 });
      const topWhen = top.i === 0 && pts[0].tip.includes('valor inicial')
        ? `antes de ${new Date(pts[1].t).toLocaleDateString('pt-BR')}` : `em ${new Date(top.p.t).toLocaleDateString('pt-BR')}`;
      // Ponto azul na data atual com o recorde (a dica aparece ao passar o mouse)
      const marks = top.p.v > cur ? [{ t: pts[pts.length - 1].t, v: top.p.v, cls: 'peak', tip: `Maior valor já registrado de ${attr.label}: ${fmtNum(top.p.v)} (${topWhen}) · ${fmtNum(top.p.v - cur)} acima do atual` }] : [];
      body.innerHTML = `<div class="evo-sum">
          <span class="evo-gain ${cls}">${sign}${fmtNum(Math.abs(diff))}</span>
          <span class="small">de ${esc(attr.label)} desde ${since}${pct != null && diff ? ` <b class="${cls}">(${sign}${Math.abs(pct).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)</b>` : ''}<br>
          <span class="muted">Agora: <b>${fmtNum(cur)}</b>${last ? ` · última atualização em ${new Date(last).toLocaleDateString('pt-BR')}` : ''}</span></span>
        </div>
        ${lineChart(pts, { time: true, marks, aria: `${attr.label} ao longo do tempo` })}`;
    };
    document.querySelectorAll('.evo-tab').forEach((b) => b.addEventListener('click', () => show(b.dataset.evo)));
    show('resonance');
  }

  function powerRankCard(person, self) {
    const rows = powerRanking();
    const mine = rows.findIndex((r) => r.m.id === person.id);
    const cls = CLASS[person.char_class];
    const sameClass = rows.filter((r) => r.m.char_class === person.char_class);
    const clsPos = sameClass.findIndex((r) => r.m.id === person.id);
    const top = rows.slice(0, 10);
    const rowHtml = (r, i) => `<li class="${r.m.id === person.id ? 'me' : ''}">
          <span class="pr-n">${i + 1}</span>${avatar(r.m)}
          <span class="pr-name">${esc(displayName(r.m))}${medalsHtml(r.m.id)}</span>${classTag(r.m.char_class)}
          <span class="pr-score">${r.score}</span></li>`;
    const head = mine < 0
      ? `<div class="pr-missing">${self
        ? `Complete sua classe e os 5 atributos no perfil para entrar no rank.${state.me.id === person.id ? ' <button class="btn small primary" id="btn-pr-fill" type="button">Completar perfil</button>' : ''}`
        : 'Este membro ainda não completou a classe e os 5 atributos, então não entra no rank.'}</div>`
      : `<div class="pr-pos">
          <div class="card stat"><div class="stat-num c-gold">${ordinal(mine + 1)}<span class="muted" style="font-size:1rem"> de ${rows.length}</span></div><div class="muted small">no clã</div></div>
          <div class="card stat"><div class="stat-num">${ordinal(clsPos + 1)}<span class="muted" style="font-size:1rem"> de ${sameClass.length}</span></div><div class="muted small">entre ${cls ? `os ${esc(cls.label)}` : 'a mesma classe'}</div></div>
          <div class="card stat"><div class="stat-num">${rows[mine].score}</div><div class="muted small">pontos de força (de 1000)</div></div>
        </div>`;
    return `<div class="card pr-card" style="margin-top:12px">
      <h2>💪 Rank de força <button class="pr-info" id="btn-pr-info" type="button" title="Como a pontuação é calculada" aria-label="Como a pontuação é calculada">!</button></h2>
      ${head}
      <h3 class="pr-sub">Top 10 do clã</h3>
      ${top.length ? `<ol class="pr-top">${top.map(rowHtml).join('')}${mine >= 10 ? `<li class="pr-gap" aria-hidden="true">⋯</li>${rowHtml(rows[mine], mine)}` : ''}</ol>` : '<p class="muted">Ninguém completou o perfil ainda.</p>'}
    </div>`;
  }
  // Janela do "!": explica a conta, com os melhores do clã e a conta deste membro
  function openPowerInfo(person) {
    const list = activeMembers().filter(hasBuild);
    const ranked = list.some((m) => m.id === person.id);
    const fmtW = (w) => `${String(Math.round(w * 1000) / 10).replace('.', ',')}%`;
    const fmt1 = (n) => (Math.round(n * 10) / 10).toLocaleString('pt-BR');
    let total = 0;
    const rows = [...ATTRS].sort((a, b) => (POWER_WEIGHTS[b.key] || 0) - (POWER_WEIGHTS[a.key] || 0)).map((a) => {
      const w = POWER_WEIGHTS[a.key] || 0;
      const best = list.reduce((b, m) => ((m[a.key] || 0) > (b?.[a.key] || 0) ? m : b), null);
      const max = best?.[a.key] || 0;
      const nota = max ? (100 * (person[a.key] || 0)) / max : 0;
      const pts = 10 * w * nota;
      total += pts;
      return `<tr><td>${esc(a.label)}</td><td>${fmtW(w)}</td>
        <td>${fmtNum(max)}${best ? `<br><span class="muted small">${esc(displayName(best))}</span>` : ''}</td>
        ${ranked ? `<td>${fmtNum(person[a.key])}</td><td>${fmt1(nota)}</td><td><b>${fmt1(pts)}</b></td>` : ''}</tr>`;
    }).join('');
    const self = person.id === state.me.id;
    openDialog(`<div class="stack pr-help">
      <h2>Como é calculada a pontuação</h2>
      <ol class="small">
        <li>Cada atributo é comparado com o <b>maior valor do clã</b> naquele atributo e vira uma nota de 0 a 100. Ter o maior valor = nota 100; metade do maior = nota 50.</li>
        <li>Cada nota é multiplicada pelo peso do atributo e as notas são somadas. O total vai de 0 a 1000.</li>
        <li>Para ter 1000 pontos, é preciso ser o melhor do clã nos 5 atributos ao mesmo tempo.</li>
        <li>Como a comparação é com o clã, a pontuação pode mudar quando outro membro evolui.</li>
        <li>Só entra no rank quem preencheu a classe e os 5 atributos no perfil.</li>
      </ol>
      <div class="pr-table-wrap"><table class="pr-table small">
        <thead><tr><th>Atributo</th><th>Peso</th><th>Melhor do clã</th>${ranked ? `<th>${self ? 'Você' : esc(displayName(person))}</th><th>Nota</th><th>Pontos</th>` : ''}</tr></thead>
        <tbody>${rows}</tbody>
        ${ranked ? `<tfoot><tr><td colspan="5">Total</td><td><b>${Math.round(total)}</b></td></tr></tfoot>` : ''}
      </table></div>
      <div class="row end"><button class="btn primary" data-close>Entendi</button></div>
    </div>`);
  }

  // ---------- Tickets no perfil ----------
  // No próprio perfil: todos os meus (inclusive anônimos). No perfil de outra pessoa (liderança): só os não anônimos.
  function ticketsCard(person, self) {
    if (!TICKETS_ON || !(self || supportOn())) return '';
    const list = (state.tickets || [])
      .filter((t) => (self ? t.mine : !t.anonymous && t.author_id === person.id))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const open = list.filter((t) => t.status !== 'resolved').length;
    return `<div class="card" style="margin-top:12px">
      <h2>${self ? 'Meus tickets' : 'Tickets abertos por este membro'} ${open ? `<span class="badge warn">${open} em aberto</span>` : ''}</h2>
      ${list.length ? `<div class="tk-mini-list">${list.map((t) => {
        const cat = TICKET_CAT[t.category] || TICKET_CAT.other;
        return `<a class="tk-mini" href="#/ticket/${t.id}">
          <span aria-hidden="true">${cat.icon}</span>
          <span class="spacer"><b>${esc(t.title)}</b>${t.anonymous ? ' <span class="muted small">🕶️ anônimo</span>' : ''}<br><span class="muted small">${esc(cat.label)} · aberto em ${esc(fmtShortDate(t.created_at))}${t.assigned_to && !self ? ` · com ${esc(t.assigned_to === state.user.id ? 'você' : nameOf(t.assigned_to))}` : ''}</span></span>
          <span class="badge tk-st tk-st-${esc(t.status)}">${esc(TICKET_STATUS[t.status] || t.status)}</span>
        </a>`;
      }).join('')}</div>` : `<p class="muted">${self ? 'Você ainda não abriu nenhum ticket.' : 'Nenhum ticket aberto por este membro.'}</p>`}
      ${!self ? '<p class="muted small" style="margin:8px 0 0">Tickets enviados de forma anônima não aparecem aqui.</p>' : ''}
    </div>`;
  }

  // ---------- Contas pilotadas no perfil ----------

  // ---------- Ausência programada ----------
  function absencesCard(account, list) {
    const today = localDay();
    const mineOnly = list.filter((a) => a.user_id === account.id);
    const open = mineOnly.filter((a) => a.ends_on >= today).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    const past = mineOnly.filter((a) => a.ends_on < today).sort((a, b) => b.starts_on.localeCompare(a.starts_on)).slice(0, 5);
    const own = account.id === state.user.id;
    const row = (a, live) => {
      const now = a.starts_on <= today && a.ends_on >= today;
      const by = a.created_by && a.created_by !== account.id ? ` · registrada por ${esc(nameOf(a.created_by))}` : '';
      return `<div class="abs-row${now ? ' now' : ''}">
        <div class="spacer"><b>✈️ ${esc(fmtDay3(a.starts_on))} a ${esc(fmtDay3(a.ends_on))}</b> ${now ? `<span class="badge warn">${a.ends_on === today ? 'termina hoje' : 'em andamento'}</span>` : live ? '<span class="badge">programada</span>' : ''}
          <div class="muted small">“${esc(a.reason || '')}”${by}</div></div>
        ${live && !(now && a.ends_on === today) ? `<button class="btn small ghost danger" data-abs-del="${a.id}">${now ? 'Encerrar' : 'Cancelar'}</button>` : ''}
      </div>`;
    };
    return `<div class="card abs-card">
      <div class="row"><h2 class="spacer" style="margin:0">✈️ Ausências</h2><button class="btn small" id="btn-abs-new" type="button">Programar ausência</button></div>
      <p class="muted small">Os eventos do período ficam “Não vou” e não contam como falta. Motivo visível só para ${own ? 'você' : 'a conta'} e a liderança.</p>
      ${open.length ? open.map((a) => row(a, true)).join('') : '<p class="muted small" style="margin:0">Nenhuma ausência programada.</p>'}
      ${past.length ? `<details class="abs-past"><summary class="small">Ausências anteriores</summary>${past.map((a) => row(a, false)).join('')}</details>` : ''}
    </div>`;
  }

  function bindAbsences(account, list, reload) {
    $('#btn-abs-new')?.addEventListener('click', () => {
      const today = localDay();
      const week = localDay(new Date(Date.now() + 6 * 86400000));
      openDialog(`
        <form id="abs-form" class="stack">
          <h2>✈️ Programar ausência${account.id === state.user.id ? '' : ` · ${esc(displayName(account))}`}</h2>
          <p class="muted small" style="margin:0">Todos os eventos do período ficam “Não vou” e não contam como falta. Se já tiver confirmado “Vou” em algum, ele também muda (enquanto o prazo estiver aberto).</p>
          <div class="row" style="gap:12px">
            <div class="field spacer"><label for="abs-start">De</label><input type="date" id="abs-start" required min="${today}" value="${today}"></div>
            <div class="field spacer"><label for="abs-end">Até</label><input type="date" id="abs-end" required min="${today}" value="${week}"></div>
          </div>
          <div class="field">
            <label for="abs-reason">Motivo <span class="muted small">(obrigatório; só você e a liderança veem)</span></label>
            <textarea id="abs-reason" maxlength="300" required placeholder="Ex.: viagem, trabalho, sem internet…"></textarea>
          </div>
          <p class="le-msg small bad" id="abs-msg" hidden></p>
          <div class="row end">
            <button type="button" class="btn ghost" data-close>Cancelar</button>
            <button type="submit" class="btn primary">Programar</button>
          </div>
        </form>`, (d) => {
        const msg = (t) => { const m = $('#abs-msg', d); m.hidden = !t; m.textContent = t || ''; };
        $('#abs-start', d).addEventListener('change', (e) => { const end = $('#abs-end', d); end.min = e.target.value; if (end.value < e.target.value) end.value = e.target.value; });
        $('#abs-form', d).addEventListener('submit', async (e) => {
          e.preventDefault();
          const start = $('#abs-start', d).value; const end = $('#abs-end', d).value; const reason = $('#abs-reason', d).value.trim();
          if (!start || !end) { msg('Informe as duas datas.'); return; }
          if (end < start) { msg('A data final precisa ser depois da inicial.'); return; }
          if (!reason) { msg('Informe o motivo da ausência.'); $('#abs-reason', d).focus(); return; }
          const b = $('button[type=submit]', d); b.disabled = true; msg('');
          try {
            const r = await api.saveAbsence(account.id, start, end, reason);
            dlg.close();
            const n = r?.changed || 0;
            toast(`Ausência programada${n ? ` · ${n} ${n === 1 ? 'evento marcado' : 'eventos marcados'} como “Não vou”` : ''}`);
            await reload();
          } catch (err) { msg(err?.message || String(err)); b.disabled = false; }
        });
      });
    });
    document.querySelectorAll('[data-abs-del]').forEach((btn) => btn.addEventListener('click', async () => {
      const a = list.find((x) => x.id === Number(btn.dataset.absDel));
      if (!a) return;
      const now = a.starts_on <= localDay();
      if (!(await confirmDialog(now
        ? 'Encerrar esta ausência hoje? A data final passa a ser hoje e os eventos dos próximos dias voltam a ficar sem resposta.'
        : 'Cancelar esta ausência? Os eventos do período voltam a ficar sem resposta.', now ? 'Encerrar' : 'Cancelar ausência'))) return;
      try { await api.deleteAbsence(a.id); toast(now ? 'Ausência encerrada' : 'Ausência cancelada'); await reload(); } catch (err) { fail(err); }
    }));
  }

  // ---------- Sair do clã (pedido com aprovação da liderança) ----------
  function leaveCard(account) {
    const mine = canActAs(account.id);
    const open = pendingLeaves().find((l) => l.user_id === account.id);
    const last = (state.leaves || []).filter((l) => l.user_id === account.id && l.status === 'rejected')
      .sort((a, b) => Date.parse(b.decided_at) - Date.parse(a.decided_at))[0];
    const self = account.id === state.user.id;
    if (open) {
      const who = open.requested_by && open.requested_by !== open.user_id ? ` por ${esc(nameOf(open.requested_by))}` : '';
      return `<div class="card leave-card pending">
        <h2>🚪 Pedido para sair do clã</h2>
        <p class="small" style="margin:0">Enviado${who} em ${new Date(open.requested_at).toLocaleDateString('pt-BR')} · <b>aguardando a liderança</b></p>
        <p class="muted small">Motivo: “${esc(open.reason)}”</p>
        <div class="row" style="gap:8px">
          ${mine ? `<button class="btn small ghost" data-leave-cancel="${open.id}">Desistir do pedido</button>` : ''}
          ${canDecideLeave(open) ? `<span class="spacer"></span><button class="btn small ghost danger" data-leave-deny="${open.id}">Recusar</button>
            <button class="btn small primary" data-leave-ok="${open.id}">Aprovar saída</button>` : ''}
        </div>
      </div>`;
    }
    if (!mine || !['member', 'officer'].includes(account.role)) return '';
    return `<div class="card leave-card">
      <h2>🚪 Sair do clã</h2>
      <p class="muted small" style="margin:0">Após sair do clã, ${self ? 'você não terá' : 'a conta não terá'} mais acesso ao site.</p>
      ${last ? `<p class="small c-no" style="margin:6px 0 0">O último pedido foi recusado em ${new Date(last.decided_at).toLocaleDateString('pt-BR')}${last.note ? `: “${esc(last.note)}”` : ''}.</p>` : ''}
      <div class="row end"><button class="btn small ghost danger" id="btn-leave">Pedir para sair do clã</button></div>
    </div>`;
  }

  function bindLeave(account, reload) {
    $('#btn-leave')?.addEventListener('click', () => {
      const self = account.id === state.user.id;
      openDialog(`
        <form id="leave-form" class="stack">
          <h2>🚪 Sair do clã${self ? '' : ` · ${esc(displayName(account))}`}</h2>
          <p class="small" style="margin:0">Após sair do clã, ${self ? 'você não terá' : 'a conta não terá'} mais acesso ao site.${self ? ' O bloqueio vale assim que o pedido for enviado.' : ''}</p>
          <div class="field">
            <label for="leave-reason">Motivo <span class="muted small">(obrigatório; a liderança vê)</span></label>
            <textarea id="leave-reason" maxlength="300" required placeholder="Ex.: vou parar de jogar, mudei de clã…"></textarea>
          </div>
          <p class="le-msg small bad" id="leave-msg" hidden></p>
          <div class="row end">
            <button type="button" class="btn ghost" data-close>Cancelar</button>
            <button type="submit" class="btn danger">Enviar pedido</button>
          </div>
        </form>`, (d) => {
        $('#leave-form', d).addEventListener('submit', async (e) => {
          e.preventDefault();
          const reason = $('#leave-reason', d).value.trim();
          const msg = $('#leave-msg', d);
          if (!reason) { msg.hidden = false; msg.textContent = 'Informe o motivo da saída.'; return; }
          const b = $('button[type=submit]', d); b.disabled = true;
          try {
            await api.requestLeave(account.id, reason);
            dlg.close(); toast('Pedido enviado. A liderança vai analisar.');
            await loadLeaves();
            if (self) { location.hash = '#/'; await route(); } else await reload();
          } catch (err) { msg.hidden = false; msg.textContent = err?.message || String(err); b.disabled = false; }
        });
      });
    });
    bindLeaveDecisions(reload);
    document.querySelectorAll('[data-leave-cancel]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('Desistir do pedido para sair do clã?', 'Desistir'))) return;
      try { await api.cancelLeave(Number(b.dataset.leaveCancel)); toast('Pedido cancelado'); await loadLeaves(); await reload(); } catch (err) { fail(err); }
    }));
  }

  // Aprovar / recusar (perfil e página Membros)
  function bindLeaveDecisions(reload) {
    const open = (id, approve) => {
      const l = pendingLeaves().find((x) => x.id === id);
      if (!l) return;
      const name = esc(displayName(memberById(l.user_id)));
      openDialog(`
        <form id="leave-dec" class="stack">
          <h2>${approve ? 'Aprovar saída do clã' : 'Recusar pedido de saída'}</h2>
          <p class="small" style="margin:0">${approve ? `<b>${name}</b> perde o acesso ao site e vai para <b>Ex-membros</b>. O histórico é mantido e dá para readmitir depois.` : `<b>${name}</b> continua no clã.`}</p>
          <p class="muted small" style="margin:0">Motivo informado: “${esc(l.reason)}”</p>
          <div class="field">
            <label for="leave-note">Observação <span class="muted small">(opcional${approve ? '' : '; a pessoa vê'})</span></label>
            <textarea id="leave-note" maxlength="300"></textarea>
          </div>
          <div class="row end">
            <button type="button" class="btn ghost" data-close>Cancelar</button>
            <button type="submit" class="btn ${approve ? 'danger' : 'primary'}">${approve ? 'Aprovar saída' : 'Recusar pedido'}</button>
          </div>
        </form>`, (d) => {
        $('#leave-dec', d).addEventListener('submit', async (e) => {
          e.preventDefault();
          const b = $('button[type=submit]', d); b.disabled = true;
          try {
            await api.decideLeave(l.id, approve, $('#leave-note', d).value.trim());
            dlg.close(); toast(approve ? `${displayName(memberById(l.user_id))} saiu do clã` : 'Pedido recusado');
            state.members = await api.members(); await loadLeaves(); await reload();
          } catch (err) { fail(err); b.disabled = false; }
        });
      });
    };
    document.querySelectorAll('[data-leave-ok]').forEach((b) => b.addEventListener('click', () => open(Number(b.dataset.leaveOk), true)));
    document.querySelectorAll('[data-leave-deny]').forEach((b) => b.addEventListener('click', () => open(Number(b.dataset.leaveDeny), false)));
  }

  function pilotsCard(account, self) {
    const me = state.user.id;
    const canManage = account.id === me || isOfficer(); // dono da conta ou oficial/líder
    const fmtD = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');
    const rowsFor = state.pilots.filter((p) => p.account_id === account.id);
    const pilotRows = rowsFor.map((p) => {
      const pilot = memberById(p.pilot_id);
      const pending = p.status === 'pending';
      return `<div class="pilot-row${pending ? ' pending' : ''}">
        ${avatar(pilot)}
        <div class="spacer"><b>${esc(displayName(pilot))}</b>
          <div class="muted small">${pending ? `⏳ pediu em ${fmtD(p.requested_at)}` : `✔ autorizado em ${fmtD(p.decided_at)}`}${p.reason ? ` · “${esc(p.reason)}”` : ''}</div></div>
        ${pending && canManage ? `<button class="btn small ghost danger" data-pilot-deny="${esc(p.pilot_id)}">Recusar</button>
          <button class="btn small primary" data-pilot-approve="${esc(p.pilot_id)}">Aprovar</button>` : ''}
        ${!pending && (canManage || p.pilot_id === me) ? `<button class="btn small ghost danger" data-pilot-remove="${esc(p.pilot_id)}">${p.pilot_id === me ? 'Parar de pilotar' : 'Remover piloto'}</button>` : ''}
      </div>`;
    }).join('');

    // Contas que esta pessoa pilota (no meu perfil também os pedidos; no dos outros, só a liderança vê os pedidos)
    const mine = state.pilots.filter((p) => p.pilot_id === account.id && (self || p.status === 'approved' || isOfficer()));
    const mineRows = mine.map((p) => {
      const acc = memberById(p.account_id);
      if (!acc) return '';
      const status = p.status === 'pending' ? (self ? '⏳ aguardando o dono da conta (ou um oficial) aprovar' : '⏳ pedido aguardando aprovação')
        : acc.role === 'pending' ? '⏳ conta aguardando aprovação do clã'
          : acc.role === 'former' ? 'conta fora do clã' : `✔ ${acc.managed ? 'conta sem login' : 'conta com dono'}`;
      return `<div class="pilot-row">
        ${avatar(acc)}
        <div class="spacer"><a class="member-link" href="#/membro/${encodeURIComponent(acc.id)}">${esc(displayName(acc))}</a>
          ${acc.char_class ? classTag(acc.char_class) : ''}<div class="muted small">${status}</div></div>
        ${self ? `<button class="btn small ghost danger" data-pilot-leave="${esc(acc.id)}">${p.status === 'pending' ? 'Cancelar pedido' : 'Parar de pilotar'}</button>` : ''}
      </div>`;
    }).join('');

    if (!self && !rowsFor.length && !mine.length && !isOfficer()) return '';
    return `<div class="card pilots-card">
      <h2>🧑‍✈️ ${self || mine.length ? 'Contas pilotadas' : 'Pilotos desta conta'}${account.managed ? ' <span class="muted small">· conta sem login</span>' : ''}</h2>
      ${!self && mine.length ? `<h3 class="pilot-sub">Contas que ${esc(displayName(account))} pilota</h3>
        ${mineRows}
        <h3 class="pilot-sub">Quem pode pilotar esta conta</h3>` : ''}
      ${self ? `<p class="muted small" style="margin:0 0 8px">Jogue com mais de uma conta: depois de aprovada, escolha a conta no topo do site em <b>“Respondendo como”</b>.</p>
        <div class="row" style="margin-bottom:10px">
          <button class="btn small primary" id="btn-new-piloted">+ Cadastrar conta sem login</button>
          <button class="btn small" id="btn-ask-pilot">Pedir acesso a uma conta existente</button>
        </div>
        <h3 class="pilot-sub">Contas que você pilota</h3>
        ${mineRows || '<p class="muted small">Nenhuma ainda.</p>'}
        <h3 class="pilot-sub">Quem pode pilotar a sua conta</h3>` : ''}
      ${pilotRows || `<p class="muted small">${self ? 'Ninguém pilota a sua conta.' : 'Nenhum piloto.'}</p>`}
      ${!self && can('pilots') ? '<button class="btn small" id="btn-add-pilot" style="margin-top:8px">+ Adicionar piloto</button>' : ''}
    </div>`;
  }

  function bindPilotsCard(account, refresh) {
    const done = async (msg) => {
      toast(msg);
      state.pilots = await api.pilots().catch(() => state.pilots);
      await refresh();
      renderHeader(location.hash.startsWith('#/membro/') ? 'members' : 'profile');
    };
    const run = (fn, msg) => async () => { try { await fn(); await done(msg); } catch (e) { fail(e); } };
    // (done) recarrega os vínculos, redesenha o perfil e depois o topo, para o seletor já mostrar as contas novas
    main.querySelectorAll('[data-pilot-approve]').forEach((b) => b.addEventListener('click', run(() => api.decidePilotAccess(account.id, b.dataset.pilotApprove, true), 'Piloto aprovado')));
    main.querySelectorAll('[data-pilot-deny]').forEach((b) => b.addEventListener('click', run(() => api.decidePilotAccess(account.id, b.dataset.pilotDeny, false), 'Pedido recusado')));
    main.querySelectorAll('[data-pilot-remove]').forEach((b) => b.addEventListener('click', async () => {
      const p = memberById(b.dataset.pilotRemove);
      if (!(await confirmDialog(`${b.dataset.pilotRemove === state.user.id ? 'Parar de pilotar' : `Remover ${displayName(p)} como piloto de`} ${displayName(account)}?`, 'Confirmar'))) return;
      await run(() => api.removePilot(account.id, b.dataset.pilotRemove), 'Piloto removido')();
    }));
    main.querySelectorAll('[data-pilot-leave]').forEach((b) => b.addEventListener('click', async () => {
      const acc = memberById(b.dataset.pilotLeave);
      if (!(await confirmDialog(`Deixar de pilotar ${displayName(acc)}?${acc?.managed ? ' Se ninguém mais pilotar esta conta, ela fica sem piloto até um oficial adicionar outro.' : ''}`, 'Confirmar'))) return;
      await run(() => api.removePilot(acc.id, state.user.id), 'Pronto')();
    }));
    $('#btn-new-piloted')?.addEventListener('click', () => openNewPilotedDialog(() => done('Conta cadastrada! Ela aparece para os oficiais em “Aguardando aprovação”.')));
    $('#btn-ask-pilot')?.addEventListener('click', () => openAskPilotDialog(() => done('Pedido enviado ao dono da conta (e aos oficiais)')));
    $('#btn-add-pilot')?.addEventListener('click', () => openAddPilotDialog(account, () => done('Piloto adicionado')));
  }

  // Seletor de membros com busca (usado nos pedidos de piloto)
  function memberPickerHtml(list) {
    return `<input type="search" id="pk-search" placeholder="Buscar pelo nome…">
      <div class="picker">${list.map((m) => `<label class="pick-row" data-name="${esc(memberSearchText(m))}">
        <input type="radio" name="pk" value="${esc(m.id)}" required> ${avatar(m)}<span>${esc(displayName(m))}</span>${m.char_class ? classTag(m.char_class) : ''}
      </label>`).join('') || '<p class="muted small">Nenhum membro disponível.</p>'}</div>`;
  }
  function bindPicker(d) {
    $('#pk-search', d)?.addEventListener('input', (e) => {
      const q = norm(e.target.value);
      d.querySelectorAll('.pick-row').forEach((r) => { r.hidden = !!q && !r.dataset.name.includes(q); });
    });
  }

  function openNewPilotedDialog(after) {
    openDialog(`
      <form id="np-form" class="stack">
        <h2>Cadastrar conta sem login</h2>
        <p class="small" style="margin:0">Use para uma conta do jogo que <b>só você</b> joga e que não tem login próprio no site.
          Ela vai para <b>Aguardando aprovação</b>; depois de aprovada, você responde por ela escolhendo-a em “Respondendo como”.</p>
        <div class="field"><label for="np-name">Nome do personagem</label><input id="np-name" maxlength="40" required></div>
        ${buildFields({}, true)}
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Cadastrar</button>
        </div>
      </form>`, (d) => {
      $('#np-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try { await api.createPilotedAccount($('#np-name', d).value.trim(), readBuild(d)); dlg.close(); await after(); } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  function openAskPilotDialog(after) {
    const taken = new Set(state.pilots.filter((p) => p.pilot_id === state.user.id).map((p) => p.account_id));
    const list = activeMembers().filter((m) => m.id !== state.user.id && !taken.has(m.id)).sort(byName);
    // Membro comum busca a conta pelo nick (mínimo de 3 letras)
    const search = !isOfficer();
    openDialog(`
      <form id="ap-form" class="stack">
        <h2>Pedir acesso a uma conta</h2>
        <p class="small" style="margin:0">Escolha a conta que você também joga. O <b>dono da conta</b> aprova no perfil dele; se ele não puder, um oficial ou o líder aprova.</p>
        ${search ? `<input type="search" id="ap-q" placeholder="Digite o nick da conta (mínimo 3 letras)…" autocomplete="off">
          <div class="picker" id="ap-results"><p class="muted small">Digite pelo menos 3 letras do nick.</p></div>` : memberPickerHtml(list)}
        <div class="field"><label for="ap-reason">Motivo <span class="muted small">(opcional)</span></label>
          <textarea id="ap-reason" maxlength="300" placeholder="Ex.: jogo na conta dele nas Guerras"></textarea></div>
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Enviar pedido</button>
        </div>
      </form>`, (d) => {
      bindPicker(d);
      const q = $('#ap-q', d);
      if (q) {
        const box = $('#ap-results', d);
        let timer = null; let seq = 0;
        q.addEventListener('input', () => {
          clearTimeout(timer);
          const text = q.value.trim();
          if (text.length < 3) { box.innerHTML = '<p class="muted small">Digite pelo menos 3 letras do nick.</p>'; return; }
          timer = setTimeout(async () => {
            const mine = ++seq;
            box.innerHTML = '<p class="muted small">Buscando…</p>';
            let found = [];
            try { found = await api.findAccounts(text); } catch (err) { fail(err); }
            if (mine !== seq) return; // chegou uma busca mais nova
            found = found.filter((m) => !taken.has(m.id));
            box.innerHTML = found.length ? found.map((m) => `<label class="pick-row">
                <input type="radio" name="pk" value="${esc(m.id)}" required> ${avatar(m)}<span>${esc(displayName(m))}</span>${m.char_class ? classTag(m.char_class) : ''}
              </label>`).join('') : '<p class="muted small">Nenhuma conta encontrada com esse nick.</p>';
          }, 350);
        });
        q.focus();
      }
      $('#ap-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = d.querySelector('input[name="pk"]:checked')?.value;
        if (!id) return;
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try { await api.requestPilotAccess(id, $('#ap-reason', d).value.trim()); dlg.close(); await after(); } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  function openAddPilotDialog(account, after) {
    const current = new Set(approvedPilotIds(account.id));
    const list = activePeople().filter((m) => m.id !== account.id && !current.has(m.id)).sort(byName);
    openDialog(`
      <form id="adp-form" class="stack">
        <h2>Adicionar piloto · ${esc(displayName(account))}</h2>
        <p class="small" style="margin:0">O piloto passa a poder responder pelos eventos desta conta.</p>
        ${memberPickerHtml(list)}
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Adicionar</button>
        </div>
      </form>`, (d) => {
      bindPicker(d);
      $('#adp-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = d.querySelector('input[name="pk"]:checked')?.value;
        if (!id) return;
        try { await api.addPilot(account.id, id); dlg.close(); await after(); } catch (err) { fail(err); }
      });
    });
  }

  // Restrições de escalação na Guerra: o oficial ainda pode escalar (só aparece um aviso); o "Sugerir times" respeita
  function restrCard(member, all) {
    const head = `<h2>🚫 Restrições na Guerra <span class="muted small">· só oficiais e o líder veem</span></h2>`;
    if (all === null) return `<div class="card notes-card">${head}<p class="muted small">Rode o arquivo <code>supabase/restricoes_guerra.sql</code> no Supabase para usar as restrições.</p></div>`;
    const mine = all.filter((r) => r.member_id === member.id);
    const active = mine.filter(restrActive);
    const edit = can('teams_build');
    const first = active[0] || {};
    const status = active.length
      ? `<p class="rs-now">${active.map((r) => `<span class="rs-flag here">🚫 ${esc(r.war_group)}</span>`).join(' ')}${first.reason ? ` <span class="muted small">${esc(first.reason)}</span>` : ''}${first.until ? ` <span class="muted small">· até ${esc(first.until.split('-').reverse().join('/'))}</span>` : ''}</p>`
      : '<p class="muted small">Nenhuma restrição. Pode ser escalado em qualquer sala.</p>';
    if (!edit) return `<div class="card notes-card">${head}${status}</div>`;
    return `<div class="card notes-card rs-card">${head}${status}
      <form id="rs-form" class="stack rs-form">
        <fieldset class="rs-groups"><legend class="muted small">Não escalar ${esc(displayName(member))} em:</legend>
          ${WAR_GROUPS.map((g) => `<label class="rs-opt"><input type="checkbox" name="rs-g" value="${esc(g)}" ${active.some((r) => r.war_group === g) ? 'checked' : ''}> ${esc(g)}</label>`).join('')}
        </fieldset>
        <div class="rs-row">
          <label class="rs-field"><span class="muted small">Motivo (opcional)</span><input id="rs-reason" maxlength="200" value="${esc(first.reason || '')}" placeholder="Ex.: ainda sem força para Exaltação"></label>
          <label class="rs-field rs-until"><span class="muted small">Até (opcional)</span><input type="date" id="rs-until" value="${esc(first.until || '')}"></label>
        </div>
        <p class="muted small" style="margin:0">Na montagem dos times, escalar mesmo assim só mostra um aviso. O <b>✨ Sugerir times</b> respeita a restrição.</p>
        <div><button type="submit" class="btn primary small">Salvar restrições</button></div>
      </form></div>`;
  }

  function notesCard(member, notes, members) {
    const byId = Object.fromEntries(members.map((m) => [m.id, m]));
    const canDelete = (n) => n.author_id === state.user.id || state.me.role === 'leader';
    const items = notes.map((n) => `<div class="note">
        <div class="note-head">
          <span class="note-author">${esc(displayName(byId[n.author_id]) || 'Autor removido')}</span>
          <span class="muted small">${new Date(n.created_at).toLocaleDateString('pt-BR')} · ${fmtTime(n.created_at)}</span>
          ${canDelete(n) ? `<button class="btn small ghost danger note-del" data-del-note="${n.id}" title="Apagar anotação">✕</button>` : ''}
        </div>
        <div class="note-body">${esc(n.body)}</div>
      </div>`).join('');
    return `<div class="card notes-card">
      <h2>📝 Anotações internas <span class="muted small">· só oficiais e o líder veem; ${esc(displayName(member))} não vê</span></h2>
      <form id="note-form" class="note-form">
        <textarea id="note-body" maxlength="1000" required placeholder="Ex.: avisou que troca de turno às quintas; ótimo em defesa…"></textarea>
        <button type="submit" class="btn primary small">Adicionar</button>
      </form>
      <div class="notes">${items || '<p class="muted small">Nenhuma anotação ainda.</p>'}</div>
    </div>`;
  }

  // ---------- Estatísticas do clã (tela Membros, só oficiais e líder) ----------

  const S = { open: false, type: '' };
  const STATS_DAYS = 90;
  const intFmt = (n) => Math.round(n).toLocaleString('pt-BR');
  const pctFmt = (p) => `${Math.round(p * 100)}%`;
  const pctColor = (p) => (p >= 0.75 ? 'var(--yes)' : p >= 0.5 ? 'var(--gold)' : 'var(--no)');

  // Valor de um atributo numa data: parte do valor atual e desfaz as alterações posteriores.
  // hist deve estar do mais recente para o mais antigo. Antes da 1ª alteração, vale o 1º valor conhecido.
  function valueAt(m, key, t, hist) {
    let v = m[key];
    for (const h of hist) {
      if (Date.parse(h.changed_at) <= t) break;
      if (h.changes && key in h.changes) v = h.changes[key][0];
    }
    const n = Number(v);
    return v == null || !Number.isFinite(n) || n <= 0 ? null : n;
  }

  // Barras horizontais: [{ label | labelHtml, value, color?, valHtml?, title? }]
  function hbars(items, { max, fmt = intFmt } = {}) {
    const top = max ?? Math.max(1, ...items.map((i) => i.value));
    return `<div class="hbars">${items.map((i) => `<div class="hbar" title="${esc(i.title || `${i.label}: ${fmt(i.value)}`)}">
      <span class="hbar-label">${i.labelHtml || esc(i.label)}</span>
      <span class="hbar-track"><span class="hbar-fill" style="width:${Math.max(0, (i.value / top) * 100)}%${i.color ? `;background:${i.color}` : ''}"></span></span>
      <span class="hbar-val">${i.valHtml ?? fmt(i.value)}</span></div>`).join('')}</div>`;
  }

  // Colunas verticais: [{ label, title, bars: [{ v, cls }] }]
  function vcols(items) {
    const top = Math.max(1, ...items.flatMap((i) => i.bars.map((b) => b.v)));
    // Muitas colunas: mostra a data de uma sim, outra não (contando da mais recente) para não cortar o texto
    const thin = items.length > 8;
    const last = items.length - 1;
    return `<div class="vcols">${items.map((i, k) => `<div class="vcol" title="${esc(i.title || i.label)}">
      <span class="sr">${esc(i.title || i.label)}</span>
      <div class="vcol-bars" aria-hidden="true">${i.bars.map((b) => `<span class="vbar ${b.cls || ''}" style="height:${(b.v / top) * 100}%"><em>${b.v || ''}</em></span>`).join('')}</div>
      <div class="vcol-label" aria-hidden="true">${thin && (last - k) % 2 ? '&nbsp;' : esc(i.label)}</div></div>`).join('')}</div>`;
  }

  // Barras empilhadas Sim / Não / Sem resposta
  function stackRows(rows) {
    return `<div class="stack-rows">${rows.map((r) => {
      const tot = Math.max(1, r.total);
      const seg = (n, cls, what) => (n ? `<span class="stack-seg ${cls}" style="width:${(n / tot) * 100}%" title="${n} ${what}">${n / tot >= 0.08 ? n : ''}</span>` : '');
      return `<div class="stack-row">
        <span class="stack-label" title="${esc(r.title)}">${r.labelHtml}</span>
        <span class="stack-track" role="img" aria-label="${r.yes} vão, ${r.no} não vão, ${r.none} sem resposta">${seg(r.yes, 'yes', 'vão')}${seg(r.no, 'no', 'não vão')}${seg(r.none, 'none', 'sem resposta')}</span>
        <span class="stack-val ${r.none ? 'c-no' : 'muted'}" title="Sem resposta">${r.none ? `${r.none} ⏳` : '✓'}</span>
      </div>`;
    }).join('')}</div>`;
  }

  // opts.time: posição no eixo X pela data (p.t); opts.aria: descrição; p.tip: texto ao passar o mouse
  function lineChart(points, opts = {}) {
    const narrow = window.innerWidth <= 640; // celular: desenho mais estreito, letras maiores na tela
    const W = narrow ? 360 : 640, H = narrow ? 220 : 210, L = narrow ? 46 : 58, R = narrow ? 10 : 16, T = 16, B = 30;
    const vs = points.map((p) => p.v);
    let lo = Math.min(...vs); let hi = Math.max(...vs);
    if (hi - lo < 20) { lo -= 20; hi += 20; }
    const pad = (hi - lo) * 0.18; const y0 = lo - pad; const y1 = hi + pad;
    const t0 = opts.time ? points[0].t : 0; const tSpan = opts.time ? Math.max(1, points[points.length - 1].t - t0) : 1;
    const x = opts.time ? (i) => L + ((points[i].t - t0) * (W - L - R)) / tSpan
      : (i) => L + (i * (W - L - R)) / Math.max(1, points.length - 1);
    const y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    const area = `${line}L${x(points.length - 1).toFixed(1)},${H - B}L${x(0).toFixed(1)},${H - B}Z`;
    const every = Math.ceil(points.length / 6);
    const last = points.length - 1;
    // Com datas, só escreve rótulos que não se encostam (o último sempre aparece)
    const showLabel = new Set();
    if (opts.time) {
      let prev = Infinity;
      for (let i = last; i >= 0; i--) if (prev - x(i) >= 80) { showLabel.add(i); prev = x(i); }
    }
    const labelAt = (i) => (opts.time ? showLabel.has(i) : (i === last || (i % every === 0 && last - i >= every)));
    return `<svg class="line-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria || 'Ressonância média ao longo do tempo')}">
      <defs><linearGradient id="g-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a2f" stop-opacity=".35"/><stop offset="1" stop-color="#ff7a2f" stop-opacity="0"/></linearGradient></defs>
      ${[lo, (lo + hi) / 2, hi].map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>
        <text class="axis" x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${intFmt(v)}</text>`).join('')}
      <path d="${area}" fill="url(#g-area)"/>
      <path class="line" d="${line}"/>
      ${points.map((p, i) => (p.dot === false ? '' : `<circle class="pt" cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4"><title>${esc(p.tip || `${p.label}: ${intFmt(p.v)} (${p.n} membros)`)}</title></circle>`)).join('')}
      ${(opts.marks || []).map((m) => `<circle class="pt mark ${esc(m.cls || '')}" cx="${(opts.time ? L + ((m.t - t0) * (W - L - R)) / tSpan : x(last)).toFixed(1)}" cy="${y(m.v).toFixed(1)}" r="5.5"><title>${esc(m.tip)}</title></circle>`).join('')}
      ${points.map((p, i) => (labelAt(i)
        ? `<text class="axis" x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="${opts.time && i === last ? 'end' : opts.time && i === 0 ? 'start' : 'middle'}">${esc(p.label)}</text>` : '')).join('')}
    </svg>`;
  }

  async function renderClanStats(box) {
    box.innerHTML = '<div class="muted small stats-loading">Carregando estatísticas…</div>';
    const since = new Date(Date.now() - STATS_DAYS * 86400000).toISOString();
    const [past, upcoming, histAll] = await Promise.all([
      api.history(since), api.events(false).catch(() => []), api.profileHistory().catch(() => []),
    ]);
    const members = activeMembers();
    const now = Date.now();
    const empty = (msg) => `<div class="muted small chart-empty">${msg}</div>`;
    const link = (m) => `<a class="member-link" href="#/membro/${encodeURIComponent(m.id)}">${esc(displayName(m))}</a>`;

    // ----- Composição -----
    const counts = CLASSES.map((c) => ({ c, n: members.filter((m) => m.char_class === c.key).length }))
      .sort((a, b) => b.n - a.n || a.c.label.localeCompare(b.c.label, 'pt-BR'));
    const noClass = members.filter((m) => !CLASS[m.char_class]).length;
    const classChart = hbars(counts.map(({ c, n }) => ({
      label: c.label, labelHtml: `${classTag(c.key)} ${esc(c.label)}`, value: n, color: c.color,
      title: `${c.label}: ${n} membro(s)`,
    })));

    const res = members.map((m) => Number(m.resonance)).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
    let resChart = empty('Ninguém informou a Ressonância ainda.');
    let resSummary = '';
    if (res.length) {
      const lo = res[0]; const hi = res[res.length - 1];
      const step = [100, 250, 500, 1000, 2000, 5000].find((s) => Math.floor(hi / s) - Math.floor(lo / s) + 1 <= 8) || 10000;
      const bins = [];
      for (let b = Math.floor(lo / step) * step; b <= hi; b += step) bins.push({ from: b, to: b + step - 1, n: res.filter((v) => v >= b && v < b + step).length });
      resChart = vcols(bins.map((b) => ({ label: intFmt(b.from), title: `${intFmt(b.from)} a ${intFmt(b.to)}: ${b.n} ${b.n === 1 ? 'membro' : 'membros'}`, bars: [{ v: b.n, cls: 'pres' }] })));
      const median = res.length % 2 ? res[(res.length - 1) / 2] : (res[res.length / 2 - 1] + res[res.length / 2]) / 2;
      resSummary = `<div class="chart-foot">Média <b>${intFmt(res.reduce((s, v) => s + v, 0) / res.length)}</b> · Mediana <b>${intFmt(median)}</b> · Menor <b>${intFmt(lo)}</b> · Maior <b>${intFmt(hi)}</b></div>`;
    }

    // ----- Engajamento (filtrável por tipo) -----
    const typeOk = (e) => !S.type || (S.type === 'none' ? !e.type_id : e.type_id === Number(S.type));
    const evs = past.filter(typeOk);
    const withAtt = evs.filter((e) => e.attendance.length).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).slice(-12);
    const presenceChart = withAtt.length ? vcols(withAtt.map((e) => {
      const conf = e.rsvps.filter((r) => r.going).length;
      const pres = e.attendance.filter((a) => a.present).length;
      return { label: fmtShortDate(e.starts_at), title: `${e.title} ${fmtShortDate(e.starts_at)}: ${conf} confirmaram, ${pres} estiveram presentes`,
        bars: [{ v: conf, cls: 'conf' }, { v: pres, cls: 'pres' }] };
    })) + '<div class="chart-legend"><span class="lg conf"></span> confirmaram <span class="lg pres"></span> estiveram presentes</div>'
      : empty('Nenhum evento com presença registrada nos últimos 90 dias.');

    const nextEvs = upcoming.filter(typeOk).slice(0, 3);
    const respEvents = [
      ...evs.slice().sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).slice(-6).map((e) => ({ e, soon: false })),
      ...nextEvs.map((e) => ({ e, soon: true })),
    ];
    const respChart = respEvents.length ? stackRows(respEvents.map(({ e, soon }) => {
      const t = Date.parse(e.starts_at);
      const elig = members.filter((m) => soon || (Date.parse(m.created_at || 0) || 0) < t);
      const eligIds = new Set(elig.map((m) => m.id));
      const rs = e.rsvps.filter((r) => eligIds.has(r.user_id));
      const yes = rs.filter((r) => r.going).length; const no = rs.length - yes;
      return { total: elig.length, yes, no, none: elig.length - rs.length, title: `${e.title} · ${fmtShortDate(e.starts_at)}`,
        labelHtml: `${soon ? '<span class="soon-tag">próximo</span> ' : ''}<b>${fmtShortDate(e.starts_at)}</b> <span class="muted">${esc(e.title)}</span>` };
    })) + '<div class="chart-legend"><span class="lg yes"></span> vão <span class="lg no"></span> não vão <span class="lg none"></span> sem resposta</div>'
      : empty('Nenhum evento no período.');
    const nextEv = nextEvs[0];
    const pendingNames = nextEv ? members.filter((m) => !nextEv.rsvps.some((r) => r.user_id === m.id)).sort(byName) : [];
    const pendingBox = nextEv ? `<div class="pending-answer">
        <b>Ainda não responderam a <a href="#/evento/${nextEv.id}">${esc(nextEv.title)} ${fmtShortDate(nextEv.starts_at)}</a> (${pendingNames.length}):</b>
        ${pendingNames.length ? `<div><button class="btn small" id="st-copy-pending">Copiar lista de membros sem resposta</button></div>` : '<span class="c-yes"> todos responderam! 🎉</span>'}
      </div>` : '';

    const freq = computeFrequency(evs, members).filter((r) => r.total);
    const maxTotal = Math.max(0, ...freq.map((r) => r.total));
    const ranked = freq.filter((r) => r.total >= Math.min(3, maxTotal));
    const byPct = (dir) => (a, b) => dir * (a.pct - b.pct) || dir * (a.present - b.present) || byName(a.m, b.m);
    const best = ranked.slice().sort(byPct(-1)).slice(0, 10);
    const worst = ranked.slice().sort(byPct(1)).filter((r) => !best.includes(r)).slice(0, 10);
    const rankBars = (rows) => hbars(rows.map((r) => ({
      label: displayName(r.m), labelHtml: link(r.m), value: r.pct, color: pctColor(r.pct),
      valHtml: `${pctFmt(r.pct)} <span class="muted">${r.present}/${r.total}</span>`, title: `${displayName(r.m)}: ${r.present} de ${r.total} eventos`,
    })), { max: 1, fmt: pctFmt });

    // ----- Evolução da Ressonância -----
    const histBy = {};
    histAll.slice().sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at))
      .forEach((h) => { (histBy[h.user_id] ||= []).push(h); });
    const firstSeen = Math.min(now, ...members.map((m) => Date.parse(m.created_at || 0) || now));
    const start = Math.max(now - STATS_DAYS * 86400000, firstSeen);
    const nPts = 12;
    const stepMs = Math.max(86400000, Math.round((now - start) / (nPts - 1) / 86400000) * 86400000);
    const points = [];
    for (let t = now; t >= start - 1 && points.length < nPts; t -= stepMs) {
      const vals = members.map((m) => valueAt(m, 'resonance', t, histBy[m.id] || [])).filter((v) => v != null);
      if (vals.length) points.unshift({ label: fmtShortDate(new Date(t).toISOString()), v: vals.reduce((s, v) => s + v, 0) / vals.length, n: vals.length });
    }
    let evoChart = empty('Ainda não há histórico suficiente. O gráfico ganha forma conforme os membros atualizam a Ressonância.');
    if (points.length >= 2) {
      const diff = points[points.length - 1].v - points[0].v;
      evoChart = lineChart(points) + `<div class="chart-foot">Desde ${points[0].label}: <b class="${diff > 0 ? 'c-yes' : diff < 0 ? 'c-no' : ''}">${diff > 0 ? '+' : ''}${intFmt(diff)}</b> na média do clã</div>`;
    }
    const t30 = now - 30 * 86400000;
    const gains = members.map((m) => {
      const h = histBy[m.id] || [];
      const before = valueAt(m, 'resonance', t30, h); const after = valueAt(m, 'resonance', now, h);
      return { m, before, after, gain: before != null && after != null ? after - before : 0 };
    }).filter((g) => g.gain > 0).sort((a, b) => b.gain - a.gain || byName(a.m, b.m)).slice(0, 8);
    const gainChart = gains.length ? hbars(gains.map((g) => ({
      label: displayName(g.m), labelHtml: link(g.m), value: g.gain, color: 'var(--ember)',
      valHtml: `<b class="c-yes">+${intFmt(g.gain)}</b> <span class="muted">${intFmt(g.before)} → ${intFmt(g.after)}</span>`,
      title: `${displayName(g.m)}: ${intFmt(g.before)} → ${intFmt(g.after)}`,
    }))) : empty('Ninguém aumentou a Ressonância nos últimos 30 dias (ou ainda não atualizou no site).');

    const hasUntyped = past.some((e) => !e.type_id);
    box.innerHTML = `
      <section class="stats-section">
        <h3>Composição do clã <span class="muted small">· ${members.length} membros ativos</span></h3>
        <div class="chart-grid">
          <div class="card chart"><h4>Membros por classe</h4>${classChart}
            ${noClass ? `<div class="chart-foot">${noClass} ${noClass === 1 ? 'membro' : 'membros'} ainda sem classe informada</div>` : ''}</div>
          <div class="card chart"><h4>Distribuição de Ressonância</h4>${resChart}${resSummary}</div>
        </div>
      </section>
      <section class="stats-section">
        <h3>Engajamento <span class="muted small">· últimos ${STATS_DAYS} dias</span>
          <select class="inline" id="st-type" aria-label="Tipo de evento">
            <option value="">Todos os tipos</option>
            ${state.types.map((t) => `<option value="${t.id}" ${S.type === String(t.id) ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
            ${hasUntyped ? `<option value="none" ${S.type === 'none' ? 'selected' : ''}>Sem tipo</option>` : ''}
          </select></h3>
        <div class="chart-grid">
          <div class="card chart"><h4>Presença por evento</h4>${presenceChart}</div>
          <div class="card chart"><h4>Respostas por evento</h4>${respChart}${pendingBox}</div>
          <div class="card chart"><h4>Mais presentes</h4>${best.length ? rankBars(best) : empty('Sem presença registrada no período.')}</div>
          <div class="card chart"><h4>Mais faltam</h4>${worst.length ? rankBars(worst) : empty(best.length ? 'Todos já aparecem no ranking ao lado.' : 'Sem presença registrada no período.')}</div>
        </div>
        ${ranked.length ? `<p class="muted small">O ranking conta só eventos com presença registrada${maxTotal >= 3 ? ' e membros com pelo menos 3 deles' : ''}. Detalhes na aba <a href="#/frequencia">Frequência</a>.</p>` : ''}
      </section>
      <section class="stats-section">
        <h3>Evolução</h3>
        <div class="chart-grid evo">
          <div class="card chart wide"><h4>Ressonância média do clã</h4>${evoChart}
            <div class="muted small">Considera os membros ativos de hoje. Antes da primeira atualização de cada um, vale o primeiro valor informado.</div></div>
          <div class="card chart"><h4>Quem mais evoluiu (30 dias)</h4>${gainChart}</div>
        </div>
      </section>`;

    $('#st-type').addEventListener('change', (e) => { S.type = e.target.value; renderClanStats(box).catch(fail); });
    $('#st-copy-pending')?.addEventListener('click', () => {
      copy([`**Ainda não responderam: ${nextEv.title} ${fmtShortDate(nextEv.starts_at)}**`, ...pendingNames.map((m) => `• ${displayName(m)}`)].join('\n'), 'Lista copiada');
    });
  }

  // ---------- Estatísticas do clã (por ciclo do jogo; ícone 📊 ao lado do sininho) ----------
  const PANEL = { sel: 'cur', inactiveN: 3, type: '', wtype: '', attr: 'resonance', open: new Set() };
  const SIDE = { shadows: { icon: '🌑', label: 'das Sombras' }, immortal: { icon: '👑', label: 'Imortal' } };
  const DAY_MS = 86400000;
  const dmy = (t) => new Date(t).toLocaleDateString('pt-BR');
  const cycleName = (c) => `${SIDE[c.side]?.icon || ''} Ciclo ${SIDE[c.side]?.label || ''}`;
  // Ordena e calcula o fim de cada ciclo (termina quando o próximo começa)
  function cycleSpans(rows) {
    const list = rows.slice().sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    return list.map((c, i) => ({ ...c, from: Date.parse(`${c.starts_on}T00:00:00`),
      to: i < list.length - 1 ? Date.parse(`${list[i + 1].starts_on}T00:00:00`) : Infinity }));
  }
  const spanText = (p) => `${dmy(p.from)} → ${p.to === Infinity || p.to > Date.now() ? 'hoje' : dmy(p.to - 1)}`;
  // Variação em relação ao período anterior
  function deltaHtml(cur, prev, { fmt = intFmt, pct = false, invert = false } = {}) {
    if (cur == null || prev == null) return '';
    const d = cur - prev;
    if (Math.abs(d) < (pct ? 0.005 : 0.5)) return '<span class="kpi-delta muted">= ciclo anterior</span>';
    const good = invert ? d < 0 : d > 0;
    const txt = pct ? `${d > 0 ? '+' : ''}${Math.round(d * 100)} p.p.` : `${d > 0 ? '+' : ''}${fmt(d)}`;
    return `<span class="kpi-delta ${good ? 'c-yes' : 'c-no'}">${d > 0 ? '▲' : '▼'} ${txt} <span class="muted">vs. anterior</span></span>`;
  }
  const kpi = (icon, label, value, sub = '', delta = '') => `<div class="card kpi"><div class="kpi-label">${icon} ${label}</div>
    <div class="kpi-value">${value}</div>${sub ? `<div class="kpi-sub muted small">${sub}</div>` : ''}${delta}</div>`;
  const fmtHours = (h) => (h == null ? '—' : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} dias`);

  async function viewPanel() {
    if (!can('panel_view')) { location.hash = '#/'; return; }
    loading();
    // Falha ao carregar uma parte não derruba a tela, mas avisa (senão "sem dados" e "falhou" ficam iguais)
    const failed = [];
    const soft = (p, what) => p.catch(() => { failed.push(what); return []; });
    const [cyclesRaw, past, histAll, mlog, upcoming] = await Promise.all([
      soft(api.cycles(), 'ciclos'), api.history(null), soft(api.profileHistory(), 'histórico de atributos'), soft(api.membershipLog(), 'entradas e saídas'),
      soft(api.events(false), 'próximos eventos'),
    ]);
    const results = await soft(api.eventResults(past.map((e) => e.id)), 'resultados das Guerras');
    const resBy = Object.fromEntries(results.map((r) => [r.event_id, r]));
    const now = Date.now();
    const cycles = cycleSpans(cyclesRaw);
    const members = activeMembers();
    const link = (m) => (m ? `<a class="member-link" href="#/membro/${encodeURIComponent(m.id)}">${esc(displayName(m))}</a>` : '—');
    const empty = (msg) => `<div class="muted small chart-empty">${msg}</div>`;

    // ----- Período escolhido (ciclo atual, outro ciclo ou todos) -----
    let per; let prev = null;
    if (PANEL.sel === 'all') {
      const first = Math.min(now, ...past.map((e) => Date.parse(e.starts_at)), ...cycles.map((c) => c.from));
      per = { label: 'Todos os ciclos', from: first, to: now };
    } else if (cycles.length) {
      let i = PANEL.sel === 'cur' ? cycles.length - 1 : cycles.findIndex((c) => String(c.id) === String(PANEL.sel));
      if (i < 0) i = cycles.length - 1;
      const c = cycles[i];
      per = { label: cycleName(c), from: c.from, to: Math.min(c.to, now), cycle: c, cur: i === cycles.length - 1 };
      if (i > 0) prev = { from: cycles[i - 1].from, to: cycles[i - 1].to };
    } else {
      per = { label: 'Últimos 45 dias', from: now - 45 * DAY_MS, to: now };
      prev = { from: now - 90 * DAY_MS, to: now - 45 * DAY_MS };
    }
    const inSpan = (t, p) => t >= p.from && t < p.to;
    // Igual à Frequência: a Torre Amaldiçoada não cabe o clã inteiro, então fica fora das contas de presença
    const countsPresence = (e) => norm(typeName(e.type_id)) !== 'torre amaldicoada';

    // ----- Indicadores de um período -----
    const histBy = {};
    histAll.slice().sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at)).forEach((h) => { (histBy[h.user_id] ||= []).push(h); });
    function metrics(p) {
      const evs = past.filter((e) => inSpan(Date.parse(e.starts_at), p));
      const wars = evs.filter((e) => resBy[e.id]).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
      const wins = wars.filter((e) => resBy[e.id].outcome === 'win').length;
      const att = evs.filter((e) => e.attendance.length && countsPresence(e));
      const rate = att.length ? att.reduce((s, e) => s + e.attendance.filter((a) => a.present).length / e.attendance.length, 0) / att.length : null;
      const joins = mlog.filter((l) => l.to_role === 'member' && ['pending', 'former'].includes(l.from_role) && inSpan(Date.parse(l.changed_at), p));
      const exits = mlog.filter((l) => l.to_role === 'former' && ACTIVE_ROLES.includes(l.from_role) && inSpan(Date.parse(l.changed_at), p));
      const tEnd = Math.min(p.to, now) - 1;
      const resAt = (t) => { const v = members.map((m) => valueAt(m, 'resonance', t, histBy[m.id] || [])).filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
      const tks = (state.tickets || []).filter((t) => inSpan(Date.parse(t.created_at), p));
      const firstReply = tks.map((t) => {
        const m = (t.messages || []).find((x) => !x.internal && !x.from_author);
        return m ? (Date.parse(m.created_at) - Date.parse(t.created_at)) / 3600000 : null;
      }).filter((h) => h != null);
      return { evs, wars, wins, losses: wars.length - wins, winPct: wars.length ? wins / wars.length : null, att, rate,
        joins, exits, resStart: resAt(p.from), resEnd: resAt(tEnd), tks,
        firstReply: firstReply.length ? firstReply.reduce((s, h) => s + h, 0) / firstReply.length : null };
    }
    const M = metrics(per);
    const P = prev ? metrics(prev) : null;

    // Sequência atual (todas as Guerras até o fim do período)
    const allWars = past.filter((e) => resBy[e.id] && Date.parse(e.starts_at) < per.to).sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
    let streak = 0;
    const streakKind = allWars[0] ? resBy[allWars[0].id].outcome : null;
    for (const e of allWars) { if (resBy[e.id].outcome === streakKind) streak++; else break; }

    const logAsc = mlog.slice().sort((a, b) => Date.parse(a.changed_at) - Date.parse(b.changed_at));
    const activeAt = (t) => {
      const last = {};
      for (const l of logAsc) { if (Date.parse(l.changed_at) > t) break; last[l.user_id] = l.to_role; }
      return Object.values(last).filter((r) => ACTIVE_ROLES.includes(r)).length;
    };
    // ----- KPIs -----
    const activeEnd = per.to >= now - DAY_MS ? members.length : activeAt(per.to - 1);
    const kpis = `<div class="kpi-grid">
      ${kpi('⚔️', 'Guerras', M.wars.length ? `<span class="c-yes">${M.wins}V</span> · <span class="c-no">${M.losses}D</span>` : '—',
        M.wars.length ? `${pctFmt(M.winPct)} de vitórias${streak >= 2 ? ` · ${streak} ${streakKind === 'win' ? 'vitórias' : 'derrotas'} seguidas` : ''}` : 'Nenhum resultado registrado',
        deltaHtml(M.winPct, P?.winPct, { pct: true }))}
      ${kpi('📋', 'Presença média', M.rate == null ? '—' : pctFmt(M.rate), `${M.att.length} evento(s) com presença registrada`, deltaHtml(M.rate, P?.rate, { pct: true }))}
      ${kpi('👥', per.to >= now - DAY_MS ? 'Membros ativos' : 'Membros ativos no fim do ciclo', activeEnd, `<span class="c-yes">+${M.joins.length} entraram</span> · <span class="c-no">−${M.exits.length} saíram</span>`,
        P ? deltaHtml(M.joins.length - M.exits.length, P.joins.length - P.exits.length) : '')}
      ${kpi('💎', 'Ressonância média', M.resEnd == null ? '—' : intFmt(M.resEnd),
        M.resStart != null && M.resEnd != null ? `${M.resEnd - M.resStart >= 0 ? '+' : ''}${intFmt(M.resEnd - M.resStart)} no período` : '',
        P && M.resStart != null && P.resStart != null ? deltaHtml(M.resEnd - M.resStart, P.resEnd - P.resStart) : '')}
      ${supportOn() ? kpi('🎫', 'Tickets', M.tks.length, `1ª resposta em ${fmtHours(M.firstReply)} (média)`, deltaHtml(M.firstReply, P?.firstReply, { fmt: (h) => fmtHours(Math.abs(h)), invert: true })) : ''}
    </div>`;

    // ----- Guerras (filtráveis por tipo: placares de tipos diferentes não se somam) -----
    const wTypeKey = (e) => (e.type_id ? String(e.type_id) : 'none');
    const wTypeName = (k) => (k === 'none' ? 'Sem tipo' : typeName(Number(k)) || 'Sem tipo');
    const wTypesSeen = [...new Set(past.filter((e) => resBy[e.id]).map(wTypeKey))];
    if (PANEL.wtype && !wTypesSeen.includes(PANEL.wtype)) PANEL.wtype = '';
    const wTypeOk = (e) => !PANEL.wtype || wTypeKey(e) === PANEL.wtype;
    const wars = M.wars.filter(wTypeOk);
    const wLabel = PANEL.wtype ? wTypeName(PANEL.wtype) : 'evento';
    const warText = (e) => { const r = resBy[e.id]; return `${fmtShortDate(e.starts_at)} · ${r.outcome === 'win' ? 'Vitória' : 'Derrota'}${r.opponent ? ` contra ${r.opponent}` : ''}${scoreText(r) ? ` · ${scoreText(r)}` : ''}`; };
    const warRow = (e) => { const r = resBy[e.id]; return `<a class="war-chip ${r.outcome}" href="#/evento/${e.id}" aria-label="${esc(warText(e))}">${r.outcome === 'win' ? 'V' : 'D'}</a>`; };
    // Lista visível (sem depender do mouse): as mais recentes primeiro
    const warList = (rows) => `<ul class="war-list">${rows.map((e) => { const r = resBy[e.id]; return `<li>
        <a href="#/evento/${e.id}">${fmtShortDate(e.starts_at)}</a>
        <span class="${r.outcome === 'win' ? 'c-yes' : 'c-no'}">${r.outcome === 'win' ? 'Vitória' : 'Derrota'}</span>
        <span class="war-opp">${r.opponent ? esc(r.opponent) : '<span class="muted">adversário não informado</span>'}</span>
        <span class="war-score">${esc(scoreText(r) || '')}</span></li>`; }).join('')}</ul>`;
    const warsDesc = wars.slice().reverse();
    const seq = wars.length ? `<div class="war-seq">${wars.map(warRow).join('')}</div>
      <div class="muted small">Sequência da mais antiga para a mais recente.</div>
      ${warList(warsDesc.slice(0, 5))}
      ${warsDesc.length > 5 ? `<details class="more"><summary>Ver as outras ${warsDesc.length - 5}</summary>${warList(warsDesc.slice(5))}</details>` : ''}`
      : empty(PANEL.wtype ? `Nenhum resultado de ${esc(wLabel)} registrado neste período.` : 'Nenhuma Guerra com resultado registrado neste período.');
    const cycleBars = cycles.length >= 2 ? vcols(cycles.slice(-6).map((c) => {
      const ws = metrics({ from: c.from, to: Math.min(c.to, now) }).wars.filter(wTypeOk);
      const w = ws.filter((e) => resBy[e.id].outcome === 'win').length; const l = ws.length - w;
      return { label: `${SIDE[c.side].icon} ${fmtShortDate(new Date(c.from).toISOString())}`, title: `${cycleName(c)} (${spanText(c)}): ${w} vitória(s), ${l} derrota(s)`,
        bars: [{ v: w, cls: 'win' }, { v: l, cls: 'loss' }] };
    })) + '<div class="chart-legend"><span class="lg win"></span> vitórias <span class="lg loss"></span> derrotas</div>' : '';

    const opp = {};
    wars.forEach((e) => { const r = resBy[e.id]; const k = r.opponent || 'Não informado'; const o = (opp[k] ||= { name: k, n: 0, w: 0, us: 0, them: 0, scored: 0 });
      o.n++; if (r.outcome === 'win') o.w++; if (r.score_us != null && r.score_them != null) { o.us += r.score_us; o.them += r.score_them; o.scored++; } });
    const oppRows = Object.values(opp).sort((a, b) => b.n - a.n || b.w - a.w || a.name.localeCompare(b.name, 'pt-BR'));
    const oneType = !!PANEL.wtype || wTypesSeen.length <= 1;
    const oppTable = oppRows.length ? `<table class="mini-table"><thead><tr><th>Clã</th><th>Jogos</th><th>V–D</th>${oneType ? '<th>Placar total</th>' : ''}</tr></thead><tbody>
      ${oppRows.map((o) => `<tr><td>${esc(o.name)}</td><td>${o.n}</td><td><span class="c-yes">${o.w}</span>–<span class="c-no">${o.n - o.w}</span></td>
        ${oneType ? `<td>${o.scored ? `${o.us} × ${o.them}` : '—'}</td>` : ''}</tr>`).join('')}</tbody></table>
      ${oneType ? '' : '<div class="muted small">Escolha um tipo de evento para ver o placar total.</div>'}` : empty('Sem adversários registrados no período.');

    const scored = wars.filter((e) => resBy[e.id].score_us != null && resBy[e.id].score_them != null);
    const avg = (arr, f) => (arr.length ? arr.reduce((s, x) => s + f(x), 0) / arr.length : null);
    const margin = (e) => resBy[e.id].score_us - resBy[e.id].score_them;
    const bigWin = scored.filter((e) => margin(e) > 0).sort((a, b) => margin(b) - margin(a))[0];
    const bigLoss = scored.filter((e) => margin(e) < 0).sort((a, b) => margin(a) - margin(b))[0];
    const evLine = (e) => `<a href="#/evento/${e.id}">${fmtShortDate(e.starts_at)}</a> ${resBy[e.id].opponent ? `contra <b>${esc(resBy[e.id].opponent)}</b>` : ''} · ${esc(scoreText(resBy[e.id]))}`;
    const dec = (n) => (Math.abs(n) >= 100 ? intFmt(n) : n.toFixed(1).replace('.', ',')); // Torre (até 1500) sem casa decimal
    const scoreByType = () => {
      const g = {}; scored.forEach((e) => (g[wTypeKey(e)] ||= []).push(e));
      return `<table class="mini-table"><thead><tr><th>Tipo</th><th>Jogos</th><th>Placar médio</th></tr></thead><tbody>${Object.entries(g)
        .sort((a, b) => b[1].length - a[1].length || wTypeName(a[0]).localeCompare(wTypeName(b[0]), 'pt-BR'))
        .map(([k, list]) => `<tr><td>${esc(wTypeName(k))}</td><td>${list.length}</td><td>${dec(avg(list, (e) => resBy[e.id].score_us))} × ${dec(avg(list, (e) => resBy[e.id].score_them))}</td></tr>`).join('')}</tbody></table>
        <div class="muted small">Placar médio (nós × eles) de cada tipo. Escolha um tipo para ver a maior vitória e a maior derrota.</div>`;
    };
    const scoreBox = scored.length && !oneType ? scoreByType() : scored.length ? `<div class="score-big">${dec(avg(scored, (e) => resBy[e.id].score_us))} <span class="muted">×</span> ${dec(avg(scored, (e) => resBy[e.id].score_them))}</div>
      <div class="muted small" style="text-align:center">placar médio (nós × eles) em ${scored.length} ${PANEL.wtype ? esc(wLabel) : 'Guerra(s)'}</div>
      <ul class="plain-list">${bigWin ? `<li>🏆 Maior vitória: ${evLine(bigWin)}</li>` : ''}${bigLoss ? `<li>💀 Maior derrota: ${evLine(bigLoss)}</li>` : ''}</ul>`
      : empty('Nenhuma Guerra com placar registrado no período.');

    const presOf = (e) => e.attendance.filter((a) => a.present).length;
    const confOf = (e) => e.rsvps.filter((r) => r.going).length;
    const warsAtt = wars.filter((e) => e.attendance.length);
    const byOut = (o) => warsAtt.filter((e) => resBy[e.id].outcome === o);
    const wA = byOut('win'); const lA = byOut('loss');
    // Sem vitórias ou sem derrotas: diz isso em texto em vez de mostrar uma barra vazia com "—"
    const presRow = (list, label, cls, color) => (list.length
      ? { label, labelHtml: `<span class="${cls}">${label}</span>`, value: avg(list, presOf), color,
        valHtml: `<b>${intFmt(avg(list, presOf))}</b> <span class="muted">presentes · ${intFmt(avg(list, confOf))} confirmaram</span>` } : null);
    const presRows = [presRow(wA, 'Vitórias', 'c-yes', 'var(--yes)'), presRow(lA, 'Derrotas', 'c-no', 'var(--no)')].filter(Boolean);
    const presBox = warsAtt.length ? hbars(presRows)
      + (!wA.length || !lA.length ? `<div class="chart-foot">${!lA.length ? 'Nenhuma derrota' : 'Nenhuma vitória'} com presença registrada no período.</div>` : '')
      + '<div class="muted small">Média de membros presentes por Guerra (só as Guerras com presença registrada).</div>'
      : empty('Registre a presença das Guerras para comparar com o resultado.');

    // ----- Engajamento no período (filtrável por tipo) -----
    const typeOk = (e) => !PANEL.type || (PANEL.type === 'none' ? !e.type_id : e.type_id === Number(PANEL.type));
    const evsT = M.evs.filter(typeOk);
    // Presença: em "Todos os tipos" a Torre Amaldiçoada fica de fora (igual à Frequência)
    const evsP = evsT.filter((e) => PANEL.type || countsPresence(e));
    const withAtt = evsP.filter((e) => e.attendance.length).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).slice(-10);
    const presenceChart = withAtt.length ? vcols(withAtt.map((e) => ({ label: fmtShortDate(e.starts_at),
      title: `${e.title} ${fmtShortDate(e.starts_at)}: ${confOf(e)} confirmaram, ${presOf(e)} estiveram presentes`,
      bars: [{ v: confOf(e), cls: 'conf' }, { v: presOf(e), cls: 'pres' }] })))
      + '<div class="chart-legend"><span class="lg conf"></span> confirmaram <span class="lg pres"></span> estiveram presentes</div>'
      : empty('Nenhum evento com presença registrada no período.');
    const freq = computeFrequency(evsP, members).filter((r) => r.total);
    const maxTotal = Math.max(0, ...freq.map((r) => r.total));
    const ranked = freq.filter((r) => r.total >= Math.min(3, maxTotal));
    const byPct = (dir) => (a, b) => dir * (a.pct - b.pct) || dir * (a.present - b.present) || byName(a.m, b.m);
    const best = ranked.slice().sort(byPct(-1)).slice(0, 8);
    const worst = ranked.slice().sort(byPct(1)).filter((r) => !best.includes(r)).slice(0, 8);
    const rankBars = (rows) => hbars(rows.map((r) => ({ label: displayName(r.m), labelHtml: link(r.m), value: r.pct, color: pctColor(r.pct),
      valHtml: `${pctFmt(r.pct)} <span class="muted">${r.present}/${r.total}</span>`, title: `${displayName(r.m)}: ${r.present} de ${r.total} eventos` })), { max: 1, fmt: pctFmt });

    // Respostas: últimos eventos do período e, no ciclo atual, os próximos
    const nextEvs = per.to >= now - DAY_MS ? upcoming.filter(typeOk).slice(0, 3) : [];
    const respEvents = [
      ...evsT.slice().sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).slice(-6).map((e) => ({ e, soon: false })),
      ...nextEvs.map((e) => ({ e, soon: true })),
    ];
    const respChart = respEvents.length ? stackRows(respEvents.map(({ e, soon }) => {
      const t = Date.parse(e.starts_at);
      const elig = members.filter((m) => soon || (Date.parse(m.created_at || 0) || 0) < t);
      const eligIds = new Set(elig.map((m) => m.id));
      const rs = e.rsvps.filter((r) => eligIds.has(r.user_id));
      const yes = rs.filter((r) => r.going).length;
      return { total: elig.length, yes, no: rs.length - yes, none: elig.length - rs.length, title: `${e.title} · ${fmtShortDate(e.starts_at)}`,
        labelHtml: `${soon ? '<span class="soon-dot" title="Próximo evento"></span><span class="sr">Próximo: </span>' : ''}<b>${fmtShortDate(e.starts_at)}</b> <span class="muted">${esc(e.title)}</span>` };
    })) + `<div class="chart-legend"><span class="lg yes"></span> vão <span class="lg no"></span> não vão <span class="lg none"></span> sem resposta${nextEvs.length ? ' <span class="soon-dot"></span> próximos eventos' : ''}</div>`
      : empty('Nenhum evento no período.');
    // Para fazer: o próximo evento de qualquer tipo (não depende do filtro de Engajamento)
    const nextEv = per.to >= now - DAY_MS ? upcoming[0] : null;
    const pendingNames = nextEv ? members.filter((m) => !nextEv.rsvps.some((r) => r.user_id === m.id)).sort(byName) : [];
    const hasUntyped = past.some((e) => !e.type_id);

    // ----- Composição (hoje) -----
    const counts = CLASSES.map((c) => ({ c, n: members.filter((m) => m.char_class === c.key).length }))
      .sort((a, b) => b.n - a.n || a.c.label.localeCompare(b.c.label, 'pt-BR'));
    const noClass = members.filter((m) => !CLASS[m.char_class]).length;
    const classChart = hbars(counts.map(({ c, n }) => ({ label: c.label, labelHtml: `${classTag(c.key)} ${esc(c.label)}`, value: n, color: c.color, title: `${c.label}: ${n} ${n === 1 ? 'membro' : 'membros'}` })));
    const res = members.map((m) => Number(m.resonance)).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
    let resChart = empty('Ninguém informou a Ressonância ainda.');
    let resSummary = '';
    if (res.length) {
      const lo = res[0]; const hi = res[res.length - 1];
      const step = [100, 250, 500, 1000, 2000, 5000].find((s) => Math.floor(hi / s) - Math.floor(lo / s) + 1 <= 8) || 10000;
      const bins = [];
      for (let b = Math.floor(lo / step) * step; b <= hi; b += step) bins.push({ from: b, to: b + step - 1, n: res.filter((v) => v >= b && v < b + step).length });
      resChart = vcols(bins.map((b) => ({ label: intFmt(b.from), title: `${intFmt(b.from)} a ${intFmt(b.to)}: ${b.n} ${b.n === 1 ? 'membro' : 'membros'}`, bars: [{ v: b.n, cls: 'pres' }] })));
      const median = res.length % 2 ? res[(res.length - 1) / 2] : (res[res.length / 2 - 1] + res[res.length / 2]) / 2;
      resSummary = `<div class="chart-foot">Média <b>${intFmt(res.reduce((s, v) => s + v, 0) / res.length)}</b> · Mediana <b>${intFmt(median)}</b> · Menor <b>${intFmt(lo)}</b> · Maior <b>${intFmt(hi)}</b></div>`;
    }

    // ----- Evolução da Ressonância no período -----
    const tEndEvo = Math.min(per.to, now) - 1;
    const evoStart = Math.max(per.from, Math.min(now, ...members.map((m) => Date.parse(m.created_at || 0) || now)));
    const evoPts = [];
    for (let k = 0; k <= 11; k++) {
      const t = evoStart + ((tEndEvo - evoStart) * k) / 11;
      const vals = members.map((m) => valueAt(m, 'resonance', t, histBy[m.id] || [])).filter((v) => v != null);
      if (vals.length) evoPts.push({ t, label: fmtShortDate(new Date(t).toISOString()), v: vals.reduce((s, v) => s + v, 0) / vals.length, n: vals.length });
    }
    let evoChart = empty('Ainda não há histórico suficiente. O gráfico ganha forma conforme os membros atualizam a Ressonância.');
    if (evoPts.length >= 2) {
      const diff = evoPts[evoPts.length - 1].v - evoPts[0].v;
      evoChart = lineChart(evoPts, { time: true }) + `<div class="chart-foot">Desde ${evoPts[0].label}: <b class="${diff > 0 ? 'c-yes' : diff < 0 ? 'c-no' : ''}">${diff > 0 ? '+' : ''}${intFmt(diff)}</b> na média do clã</div>`;
    }
    // Quem mais evoluiu: atributo escolhido no quadro
    const gAttr = ATTRS.find((a) => a.key === PANEL.attr) || ATTRS.find((a) => a.key === 'resonance');
    const gainHtml = (gAttr) => {
    const gains = members.map((m) => {
      const h = histBy[m.id] || [];
      const before = valueAt(m, gAttr.key, per.from, h); const after = valueAt(m, gAttr.key, tEndEvo, h);
      return { m, before, after, gain: before != null && after != null ? after - before : 0 };
    }).filter((g) => g.gain > 0).sort((a, b) => b.gain - a.gain || byName(a.m, b.m)).slice(0, 8);
    const gainChart = gains.length ? hbars(gains.map((g) => ({ label: displayName(g.m), labelHtml: link(g.m), value: g.gain, color: 'var(--ember)',
      valHtml: `<b class="c-yes">+${intFmt(g.gain)}</b> <span class="muted">${intFmt(g.before)} → ${intFmt(g.after)}</span>`,
      title: `${displayName(g.m)} · ${gAttr.label}: ${intFmt(g.before)} → ${intFmt(g.after)}` }))) : empty(`Ninguém aumentou ${gAttr.label === 'Perfurar Armadura' ? 'o' : 'a'} ${gAttr.label} no período (ou ainda não atualizou no site).`);
    return gainChart;
    };

    // ----- Saúde do clã -----
    const span = Math.max(DAY_MS, Math.min(per.to, now) - per.from);
    const pts = [];
    for (let k = 0; k <= 10; k++) { const t = per.from + (span * k) / 10; const v = activeAt(t); pts.push({ t, label: fmtShortDate(new Date(t).toISOString()), v, tip: `${dmy(t)}: ${v} membros ativos` }); }
    const healthChart = mlog.length ? lineChart(pts, { time: true, aria: 'Membros ativos ao longo do período' }) : empty('Sem histórico de entradas e saídas.');
    // Mais de 10: mostra só os 10 de maior Ressonância e oferece copiar a lista completa
    const MOVE_MAX = 10;
    const moveRes = (l) => { const v = Number(memberById(l.user_id)?.resonance); return Number.isFinite(v) && v > 0 ? v : null; };
    const moveByDate = (rows) => rows.slice().sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at));
    const moveList = (rows, kind) => {
      if (!rows.length) return empty(kind === 'in' ? 'Ninguém entrou no período.' : 'Ninguém saiu no período.');
      const many = rows.length > MOVE_MAX;
      const shown = many ? rows.slice().sort((a, b) => (moveRes(b) ?? -1) - (moveRes(a) ?? -1)).slice(0, MOVE_MAX) : moveByDate(rows);
      const items = shown.map((l) => {
        const m = memberById(l.user_id); const r = moveRes(l);
        return `<li>${fmtShortDate(l.changed_at)} · ${link(m)} <span class="muted small">· ${r == null ? 'sem Ressonância' : `RSN ${intFmt(r)}`}</span>${kind === 'out' && l.reason ? ` <span class="muted small">· ${esc(l.reason)}</span>` : kind === 'in' && l.from_role === 'former' ? ' <span class="muted small">· readmitido</span>' : ''}</li>`;
      }).join('');
      return `${many ? `<div class="muted small">Os ${MOVE_MAX} de maior Ressonância, de ${rows.length}.</div>` : ''}<ul class="plain-list">${items}</ul>
        ${many ? `<button class="btn small" id="pn-copy-${kind}">📋 Copiar lista completa</button>` : ''}`;
    };
    const moveCopy = (rows, kind) => [`**${kind === 'in' ? 'Entraram no clã' : 'Saíram do clã'}: ${per.label} (${rows.length})**`,
      ...moveByDate(rows).map((l) => { const m = memberById(l.user_id); const r = moveRes(l);
        return `• ${m ? displayName(m) : '—'} (${fmtShortDate(l.changed_at)}${r == null ? '' : `, RSN ${intFmt(r)}`}${kind === 'out' && l.reason ? `, ${l.reason}` : ''})`; })].join('\n');

    // ----- Atendimento -----
    const openTk = (state.tickets || []).filter((t) => t.status !== 'resolved');
    const stale = openTk.filter((t) => ticketPending(t) === 'staff' && now - Date.parse(lastActivity(t)) > 48 * 3600000)
      .sort((a, b) => Date.parse(lastActivity(a)) - Date.parse(lastActivity(b)));
    const resolvedN = M.tks.filter((t) => t.status === 'resolved').length;
    const supportBox = supportOn() ? `<details class="stats-section pn-fold" id="pn-sec-support" data-fold="support" ${PANEL.open.has('support') ? 'open' : ''}>
        <summary><h3>Atendimento <span class="muted small">· ${esc(per.label)}</span></h3></summary>
        <div class="chart-grid">
          <div class="card chart"><h4>Tickets no período</h4>
            <div class="kpi-row"><div><b>${M.tks.length}</b><span class="muted small">abertos</span></div><div><b>${resolvedN}</b><span class="muted small">já resolvidos</span></div>
              <div><b>${fmtHours(M.firstReply)}</b><span class="muted small">até a 1ª resposta (média)</span></div></div></div>
          <div class="card chart"><h4>Parados há mais de 48 h <span class="muted small">(esperando a liderança)</span></h4>
            ${stale.length ? `<ul class="plain-list">${stale.map((t) => `<li><a href="#/ticket/${t.id}">${esc(t.title)}</a> <span class="muted small">· sem resposta há ${fmtHours((now - Date.parse(lastActivity(t))) / 3600000)}</span></li>`).join('')}</ul>`
              : empty('Nenhum ticket parado. 🎉')}</div>
        </div></details>` : '';

    // ----- Perfis incompletos -----
    const lastAttrUpdate = (m) => {
      const h = (histBy[m.id] || []).find((x) => ATTRS.some((a) => x.changes && a.key in x.changes));
      return h ? Date.parse(h.changed_at) : Date.parse(m.created_at || 0) || 0;
    };
    const incomplete = members.map((m) => {
      const miss = [];
      if (!CLASS[m.char_class]) miss.push('sem classe');
      const noAttr = ATTRS.filter((a) => !(Number(m[a.key]) > 0));
      if (noAttr.length) miss.push(noAttr.length === ATTRS.length ? 'sem atributos' : `sem ${noAttr.map((a) => a.label).join(', ')}`);
      const age = (now - lastAttrUpdate(m)) / DAY_MS;
      if (!noAttr.length && age > 30) miss.push(`atributos sem atualizar há ${Math.floor(age)} dias`);
      return { m, miss, age };
    }).filter((r) => r.miss.length).sort((a, b) => b.miss.length - a.miss.length || b.age - a.age || byName(a.m, b.m));

    // ----- Inativos -----
    const N = PANEL.inactiveN;
    const lastN = past.filter((e) => e.attendance.length && countsPresence(e)).sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at)).slice(0, N);
    const oldest = lastN.length ? Date.parse(lastN[lastN.length - 1].starts_at) : 0;
    const lastPresence = (m) => past.filter((e) => e.attendance.some((a) => a.user_id === m.id && a.present)).map((e) => Date.parse(e.starts_at)).sort((a, b) => b - a)[0];
    const inactive = lastN.length < N ? [] : members.filter((m) => (Date.parse(m.created_at || 0) || 0) < oldest
      && lastN.every((e) => !e.attendance.some((a) => a.user_id === m.id && a.present)
        && !e.rsvps.some((r) => r.user_id === m.id && r.absence_id)))
      .map((m) => ({ m, last: lastPresence(m), answered: lastN.filter((e) => e.rsvps.some((r) => r.user_id === m.id)).length }))
      .sort((a, b) => (a.last || 0) - (b.last || 0) || byName(a.m, b.m));

    // ----- Tela -----
    const shortSide = { shadows: 'Sombras', immortal: 'Imortal' };
    const ddmm = (t) => fmtShortDate(new Date(t).toISOString());
    const cycleOpt = (c, cur) => `${SIDE[c.side]?.icon || ''} ${shortSide[c.side] || 'Ciclo'} · ${ddmm(c.from)} → ${cur || c.to === Infinity || c.to > now ? 'hoje' : ddmm(c.to - 1)}${cur ? ' (atual)' : ''}`;
    const cycleOpts = cycles.slice().reverse().map((c, i) => `<option value="${i === 0 ? 'cur' : c.id}" ${(i === 0 ? PANEL.sel === 'cur' : String(PANEL.sel) === String(c.id)) ? 'selected' : ''}>${esc(cycleOpt(c, i === 0))}</option>`).join('');
    const weekN = per.cycle ? Math.floor((Math.min(per.to, now) - per.from) / (7 * DAY_MS)) + 1 : null;

    // Quadros de mesma altura: mostra só o começo da lista e um "+N" que abre o resto num popup
    const CHIP_MAX = 12; const LIST_MAX = 4;
    const moreBtn = (n, id) => `<button type="button" class="name-chip more-chip" id="${id}" aria-label="Ver os outros ${n}">+${n}</button>`;
    const shortList = (rows, li, id) => `<ul class="plain-list">${rows.slice(0, LIST_MAX).map(li).join('')}</ul>
      ${rows.length > LIST_MAX ? `<div>${moreBtn(rows.length - LIST_MAX, id)}</div>` : ''}`;
    const inactiveLi = (r) => `<li>${link(r.m)} <span class="muted small">· última presença: ${r.last ? dmy(r.last) : 'nunca'}${r.answered ? ` · respondeu ${r.answered} de ${N}` : ' · não respondeu nenhum'}</span></li>`;
    const incompleteLi = (r) => `<li>${link(r.m)} <span class="muted small">· ${esc(r.miss.join(' · '))}</span></li>`;
    const pendingChip = (m) => `<span class="name-chip">${esc(displayName(m))}</span>`;
    const todoPending = nextEv ? `<div class="card todo-item">
        <div class="todo-head"><span class="todo-n ${pendingNames.length ? 'c-no' : 'c-yes'}">${pendingNames.length}</span>
          <span>${pendingNames.length === 1 ? 'membro ainda não respondeu' : 'membros ainda não responderam'} a
            <a href="#/evento/${nextEv.id}">${esc(nextEv.title)} ${fmtShortDate(nextEv.starts_at)}</a></span></div>
        ${pendingNames.length ? `<div class="name-chips">${pendingNames.slice(0, CHIP_MAX).map(pendingChip).join('')}
            ${pendingNames.length > CHIP_MAX ? moreBtn(pendingNames.length - CHIP_MAX, 'pn-more-pending') : ''}</div>
          <div class="todo-foot"><button class="btn small" id="pn-copy-pending">📋 Copiar quem não respondeu</button></div>`
          : '<div class="muted small">Todos os membros ativos já responderam. 🎉</div>'}
      </div>` : '';
    const todoInactive = `<div class="card todo-item">
        <div class="todo-head"><span class="todo-n ${inactive.length ? 'c-no' : 'c-yes'}">${lastN.length < N ? '—' : inactive.length}</span>
          <span>inativos: faltaram os últimos
            <input type="number" id="pn-n" min="2" max="15" value="${N}" class="inline-num" aria-label="Quantidade de eventos para considerar inativo">
            eventos com presença</span></div>
        ${lastN.length < N ? `<div class="muted small">Ainda não há ${N} eventos com presença registrada.</div>`
          : inactive.length ? `${shortList(inactive, inactiveLi, 'pn-more-inactive')}
            <div class="todo-foot"><button class="btn small" id="pn-copy-inactive">📋 Copiar lista</button></div>`
          : '<div class="muted small">Ninguém faltou a todos esses eventos. 🎉</div>'}
        <div class="muted small todo-note">Não conta ausência programada, quem entrou depois desses eventos nem a Torre Amaldiçoada.</div>
      </div>`;
    const todoProfiles = `<div class="card todo-item">
        <div class="todo-head"><span class="todo-n ${incomplete.length ? 'c-gold' : 'c-yes'}">${incomplete.length}</span>
          <span>${incomplete.length === 1 ? 'perfil incompleto ou desatualizado' : 'perfis incompletos ou desatualizados'}</span></div>
        ${incomplete.length ? `${shortList(incomplete, incompleteLi, 'pn-more-incomplete')}
            <div class="todo-foot"><button class="btn small" id="pn-copy-incomplete">📋 Copiar lista</button></div>`
          : '<div class="muted small">Todos os perfis estão completos e atualizados. 🎉</div>'}
        <div class="muted small todo-note">Desatualizado: atributos sem nenhuma alteração há mais de 30 dias.</div>
      </div>`;

    // Seções longas de retrospectiva: recolhíveis (lembra o que ficou aberto)
    const fold = (id, title, sub, body) => `<details class="stats-section pn-fold" id="pn-sec-${id}" data-fold="${id}" ${PANEL.open.has(id) ? 'open' : ''}>
        <summary><h3>${title} <span class="muted small">${sub}</span></h3></summary>${body}</details>`;
    const sections = [['todo', 'Para fazer'], ['wars', 'Guerras'], ['eng', 'Engajamento'], ['comp', 'Composição'], ['evo', 'Evolução'], ['health', 'Saúde'],
      ...(supportOn() ? [['support', 'Atendimento']] : [])];

    const todoTotal = pendingNames.length + inactive.length + incomplete.length;
    const lockIcon = LOCK_ICON;

    main.innerHTML = `
      <header class="pn-head">
        <div class="pn-title">
          <span class="pn-seal">${lockIcon}Área restrita · líder e oficiais</span>
          <h1>Estatísticas do clã</h1>
        </div>
        <div class="pn-period">
          <div class="pn-period-row">
            <label for="pn-sel" class="muted small">Período</label>
            <select id="pn-sel">${cycleOpts}<option value="all" ${PANEL.sel === 'all' ? 'selected' : ''}>Todos os ciclos</option></select>
          </div>
          <div class="panel-cycle">${cycles.length ? `<b>${esc(per.label)}</b> <span class="muted">· ${per.cycle ? spanText(per.cycle) : `${dmy(per.from)} → hoje`}</span>
            ${per.cur ? ` <span class="badge">Semana ${weekN}</span>` : ''}${prev ? ' <span class="muted small">· ▲▼ comparam com o ciclo anterior</span>' : ''}`
            : `<span class="c-no">Nenhum ciclo cadastrado.</span> <span class="muted small">Mostrando os últimos 45 dias.${can('cycles') ? ' Cadastre o ciclo atual em 🗓 Ciclos.' : ''}</span>`}</div>
        </div>
        <div class="pn-actions">
          ${can('rivals_view') ? '<a class="btn" href="#/rivais">🛡️ Clãs rivais</a>' : ''}
          ${isOfficer() ? '<a class="btn" href="#/inteligencia">🛰️ Inteligência</a>' : ''}
          ${can('cycles') ? '<button class="btn" id="pn-cycles">🗓 Ciclos</button>' : ''}
        </div>
      </header>
      ${failed.length ? `<div class="card pn-warn" role="alert">⚠️ Não foi possível carregar: ${esc(failed.join(', '))}. Alguns números abaixo podem estar incompletos. <button class="btn small" id="pn-retry">Tentar de novo</button></div>` : ''}
      <div class="pn-shell">
      <nav class="pn-nav" aria-label="Seções das estatísticas">${sections.map(([id, label]) => `<button type="button" class="pn-jump" data-jump="${id}"><span>${label}</span>${id === 'todo' && todoTotal ? `<span class="pn-count" aria-hidden="true">${todoTotal}</span><span class="sr">, ${todoTotal} itens</span>` : ''}</button>`).join('')}</nav>
      <div class="pn-body">
      ${kpis}
      <section class="stats-section todo" id="pn-sec-todo">
        <h3>Para fazer</h3>
        <div class="todo-grid">${todoPending}${todoInactive}${todoProfiles}</div>
      </section>
      <section class="stats-section" id="pn-sec-wars">
        <h3>Guerras <span class="muted small">· ${esc(per.label)}</span>
          ${wTypesSeen.length > 1 ? `<span class="pn-filter"><select class="inline" id="pn-wtype" aria-label="Tipo de evento (filtra só as Guerras)">
            <option value="">Todos os tipos</option>
            ${wTypesSeen.sort((a, b) => wTypeName(a).localeCompare(wTypeName(b), 'pt-BR')).map((k) => `<option value="${k}" ${PANEL.wtype === k ? 'selected' : ''}>${esc(wTypeName(k))}</option>`).join('')}
          </select><span class="muted small">filtra só esta seção</span></span>` : ''}</h3>
        <div class="chart-grid">
          <div class="card chart"><h4>Resultados</h4>${seq}</div>
          ${cycleBars ? `<div class="card chart"><h4>Vitórias e derrotas por ciclo</h4>${cycleBars}</div>` : ''}
          <div class="card chart"><h4>Adversários</h4>${oppTable}</div>
          <div class="card chart"><h4>Placar</h4>${scoreBox}</div>
          <div class="card chart"><h4>Presença × resultado</h4>${presBox}</div>
        </div>
      </section>
      <section class="stats-section" id="pn-sec-eng">
        <h3>Engajamento <span class="muted small">· ${esc(per.label)}</span>
          <span class="pn-filter"><select class="inline" id="pn-type" aria-label="Tipo de evento (filtra só o Engajamento)">
            <option value="">Todos os tipos${state.types.some((t) => norm(t.name) === 'torre amaldicoada') ? ' (presença sem Torre)' : ''}</option>
            ${state.types.map((t) => `<option value="${t.id}" ${PANEL.type === String(t.id) ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
            ${hasUntyped ? `<option value="none" ${PANEL.type === 'none' ? 'selected' : ''}>Sem tipo</option>` : ''}
          </select><span class="muted small">filtra só esta seção</span></span></h3>
        <div class="chart-grid">
          <div class="card chart"><h4>Presença por evento</h4>${presenceChart}</div>
          <div class="card chart"><h4>Respostas por evento</h4>${respChart}</div>
          <div class="card chart"><h4>Mais presentes</h4>${best.length ? rankBars(best) : empty('Sem presença registrada no período.')}</div>
          <div class="card chart"><h4>Mais faltam</h4>${worst.length ? rankBars(worst) : empty(best.length ? 'Todos já aparecem no ranking ao lado.' : 'Sem presença registrada no período.')}</div>
        </div>
      </section>
      ${fold('comp', 'Composição do clã', `· hoje · ${members.length} membros ativos`, `<div class="chart-grid">
          <div class="card chart"><h4>Membros por classe</h4>${classChart}
            ${noClass ? `<div class="chart-foot">${noClass} ${noClass === 1 ? 'membro' : 'membros'} ainda sem classe informada</div>` : ''}</div>
          <div class="card chart"><h4>Distribuição de Ressonância</h4>${resChart}${resSummary}</div>
        </div>`)}
      ${fold('evo', 'Evolução', `· ${esc(per.label)}`, `<div class="chart-grid evo">
          <div class="card chart wide"><h4>Ressonância média do clã</h4>${evoChart}
            <div class="muted small">Considera os membros ativos de hoje. Antes da primeira atualização de cada um, vale o primeiro valor informado.</div></div>
          <div class="card chart wide"><div class="pn-gain-head"><h4>Quem mais evoluiu no período</h4>
            <select class="inline" id="pn-attr" aria-label="Atributo">${ATTRS.slice().sort((a, b) => (a.key === 'resonance' ? -1 : b.key === 'resonance' ? 1 : 0))
              .map((a) => `<option value="${a.key}" ${a.key === gAttr.key ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}</select></div>
            <div id="pn-gain">${gainHtml(gAttr)}</div></div>
        </div>`)}
      ${fold('health', 'Saúde do clã', `· ${esc(per.label)} · +${M.joins.length} entraram · −${M.exits.length} saíram`, `<div class="chart-grid">
          <div class="card chart wide"><h4>Membros ativos</h4>${healthChart}</div>
          <div class="card chart"><h4>Entraram (${M.joins.length})</h4>${moveList(M.joins, 'in')}</div>
          <div class="card chart"><h4>Saíram (${M.exits.length})</h4>${moveList(M.exits, 'out')}</div>
        </div>`)}
      ${supportBox}
      </div></div>`;

    $('#pn-retry')?.addEventListener('click', () => viewPanel().catch(fail));
    $('#pn-sel').addEventListener('change', (e) => { PANEL.sel = e.target.value; viewPanel().catch(fail); });
    $('#pn-n')?.addEventListener('change', (e) => {
      PANEL.inactiveN = Math.min(15, Math.max(2, Number(e.target.value) || 3));
      const y = window.scrollY;
      viewPanel().then(() => window.scrollTo(0, y)).catch(fail);
    });
    $('#pn-cycles')?.addEventListener('click', () => openCyclesDialog(cycles, () => viewPanel()));
    $('#pn-copy-inactive')?.addEventListener('click', () => copy([`**Inativos: faltaram os últimos ${N} eventos**`, ...inactive.map((r) => `• ${displayName(r.m)}`)].join('\n'), 'Lista copiada'));
    $('#pn-copy-incomplete')?.addEventListener('click', () => copy(['**Perfis para atualizar no site**', ...incomplete.map((r) => `• ${displayName(r.m)} (${r.miss.join(', ')})`)].join('\n'), 'Lista copiada'));
    $('#pn-copy-in')?.addEventListener('click', () => copy(moveCopy(M.joins, 'in'), 'Lista copiada'));
    $('#pn-copy-out')?.addEventListener('click', () => copy(moveCopy(M.exits, 'out'), 'Lista copiada'));
    $('#pn-wtype')?.addEventListener('change', (e) => {
      PANEL.wtype = e.target.value;
      const y = window.scrollY;
      viewPanel().then(() => window.scrollTo(0, y)).catch(fail);
    });
    $('#pn-type').addEventListener('change', (e) => {
      PANEL.type = e.target.value;
      const y = window.scrollY;
      viewPanel().then(() => window.scrollTo(0, y)).catch(fail);
    });
    main.querySelectorAll('[data-fold]').forEach((d) => d.addEventListener('toggle', () => {
      if (d.open) PANEL.open.add(d.dataset.fold); else PANEL.open.delete(d.dataset.fold);
    }));
    railTrack('panel', main, 'pn-sec-'); // menu lateral: pula e marca a seção na tela
    // Trocar o atributo redesenha só este quadro, sem recarregar a página
    $('#pn-attr')?.addEventListener('change', (e) => {
      PANEL.attr = e.target.value;
      $('#pn-gain').innerHTML = gainHtml(ATTRS.find((a) => a.key === PANEL.attr));
    });
    const copyPending = () => copy([`**Ainda não responderam: ${nextEv.title} ${fmtShortDate(nextEv.starts_at)}**`, ...pendingNames.map((m) => `• ${displayName(m)}`)].join('\n'), 'Lista copiada');
    $('#pn-copy-pending')?.addEventListener('click', copyPending);
    // "+N": lista completa num popup centralizado, com o mesmo botão de copiar
    const showAll = (title, body, onCopy) => openDialog(`<h3>${title}</h3><div class="pn-all">${body}</div>
        <div class="row end"><button class="btn ghost" data-close>Fechar</button><button class="btn" id="pn-all-copy">📋 Copiar lista</button></div>`, (d) => {
      $('#pn-all-copy', d).addEventListener('click', onCopy);
      d.querySelectorAll('.pn-all a').forEach((a) => a.addEventListener('click', () => d.close()));
    });
    $('#pn-more-pending')?.addEventListener('click', () => showAll(`${pendingNames.length} ainda não responderam a ${esc(nextEv.title)} ${fmtShortDate(nextEv.starts_at)}`,
      `<div class="name-chips">${pendingNames.map(pendingChip).join('')}</div>`, copyPending));
    $('#pn-more-inactive')?.addEventListener('click', () => showAll(`${inactive.length} inativos: faltaram os últimos ${N} eventos`,
      `<ul class="plain-list">${inactive.map(inactiveLi).join('')}</ul>`, () => $('#pn-copy-inactive').click()));
    $('#pn-more-incomplete')?.addEventListener('click', () => showAll(`${incomplete.length} perfis incompletos ou desatualizados`,
      `<ul class="plain-list">${incomplete.map(incompleteLi).join('')}</ul>`, () => $('#pn-copy-incomplete').click()));
  }

  // Segundas-feiras para o início do ciclo: da desta semana até 1 ano atrás
  function mondays(keep) {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const out = [];
    for (let i = 0; i < 53; i++, d.setDate(d.getDate() - 7)) out.push(ymdOf(d));
    if (keep && !out.includes(keep)) out.push(keep);
    return out;
  }
  const mondayLabel = (v) => new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).replace('.', '');

  // =====================================================================
  //  Clãs rivais: planilha de mapeamento (Scout) importada pela liderança
  // =====================================================================

  // Lê um .xlsx no navegador (zip + XML), sem biblioteca externa: { nomeDaAba: [[célula, ...], ...] }
  async function readXlsx(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('O arquivo não é uma planilha .xlsx válida');
    const files = {};
    let p = dv.getUint32(eocd + 16, true);
    for (let n = dv.getUint16(eocd + 10, true); n > 0 && dv.getUint32(p, true) === 0x02014b50; n--) {
      const nlen = dv.getUint16(p + 28, true);
      files[new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen))] = { method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) };
      p += 46 + nlen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    const read = async (name) => {
      const f = files[name];
      if (!f) return null;
      const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
      let data = buf.subarray(start, start + f.size);
      if (f.method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      return new DOMParser().parseFromString(new TextDecoder().decode(data), 'application/xml');
    };
    const wb = await read('xl/workbook.xml');
    if (!wb) throw new Error('O arquivo não é uma planilha .xlsx válida');
    const rels = await read('xl/_rels/workbook.xml.rels');
    const target = (rid) => {
      const t = [...(rels?.getElementsByTagName('Relationship') || [])].find((x) => x.getAttribute('Id') === rid)?.getAttribute('Target') || '';
      return t.startsWith('/') ? t.slice(1) : `xl/${t}`;
    };
    const ss = await read('xl/sharedStrings.xml');
    const shared = ss ? [...ss.getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent).join('')) : [];
    const colOf = (ref) => { let n = 0; for (const ch of ref.replace(/[^A-Z]/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
    const out = {};
    for (const sh of wb.getElementsByTagName('sheet')) {
      const doc = await read(target(sh.getAttribute('r:id')));
      if (!doc) continue;
      const rows = [];
      for (const r of doc.getElementsByTagName('row')) {
        const row = [];
        for (const c of r.getElementsByTagName('c')) {
          const ref = c.getAttribute('r');
          const t = c.getAttribute('t');
          const v = c.getElementsByTagName('v')[0]?.textContent;
          let val = null;
          if (t === 's') val = shared[Number(v)] ?? null;
          else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
          else if (t === 'str' || t === 'e') val = v ?? null;
          else if (v != null && v !== '') val = Number(v);
          row[ref ? colOf(ref) : row.length] = val;
        }
        rows.push(row);
      }
      out[sh.getAttribute('name')] = rows;
    }
    return out;
  }

  // Monta as leituras por clã a partir da planilha, tirando os repetidos
  function parseScout(sheets, fileName) {
    const COLS = { clan: ['cla'], number: ['n do cla', 'no do cla', 'nº do cla', 'numero do cla'], name: ['personagem', 'nome', 'jogador'],
      armor: ['armadura'], armor_pen: ['perfurar armadura'], potency: ['potencia'], resistance: ['resistencia'], resonance: ['ressonancia'], note: ['observacao', 'obs'] };
    let rows = null; let idx = null;
    for (const r of Object.values(sheets)) {
      const head = (r[0] || []).map((h) => norm(h));
      const find = (alts) => head.findIndex((h) => alts.includes(h));
      if (find(COLS.name) >= 0 && find(COLS.resonance) >= 0) { rows = r.slice(1); idx = Object.fromEntries(Object.entries(COLS).map(([k, alts]) => [k, find(alts)])); break; }
    }
    if (!rows) throw new Error('Não encontrei as colunas Personagem e Ressonância na planilha');
    if (idx.clan < 0) throw new Error('Não encontrei a coluna Clã na planilha');
    const all = Object.values(sheets).flat().flat().map((v) => String(v ?? ''));
    const dateSrc = [fileName, ...all].find((v) => /\d{4}-\d{2}-\d{2}/.test(v));
    const found = dateSrc?.match(/(\d{4}-\d{2}-\d{2})/)?.[1];
    const scanned_on = found && found <= localDay() ? found : localDay();
    const video = all.find((v) => /\.(mkv|mp4|mov|avi)$/i.test(v)) || fileName;
    const num = (v) => { const n = Number(String(v ?? '').replace(/[^\d]/g, '')); return String(v ?? '').trim() !== '' && Number.isFinite(n) ? n : null; };
    const groups = new Map();
    rows.forEach((r, i) => {
      const clan = String(r[idx.clan] ?? '').trim();
      const hasAttr = ATTRS.some((a) => num(r[idx[a.key]]) != null);
      if (!clan || (!hasAttr && !String(r[idx.name] ?? '').trim())) return;
      const k = norm(clan);
      if (!groups.has(k)) groups.set(k, { clan_name: clan, numbers: {}, rows: [] });
      const g = groups.get(k);
      const n = idx.number >= 0 ? num(r[idx.number]) : null;
      if (n != null) g.numbers[n] = (g.numbers[n] || 0) + 1;
      let name = String(r[idx.name] ?? '').trim();
      const notes = [];
      if (idx.note >= 0 && r[idx.note]) notes.push(String(r[idx.note]).trim());
      if (!name) { name = '(sem nome)'; notes.push('nome não lido'); } else if (/^#|�/.test(name)) notes.push('nome a conferir');
      g.rows.push({ line: i + 2, name: name.slice(0, 60), ...Object.fromEntries(ATTRS.map((a) => [a.key, num(r[idx[a.key]])])), note: notes.join(' · ').slice(0, 200) || null });
    });
    // Repetido = mesmo clã e os 5 atributos iguais (o nome pode ter sido lido diferente no vídeo)
    const nameScore = (x) => (x.name === '(sem nome)' ? 0 : /^#|�/.test(x.name) || x.name.length < 3 ? 1 : 2);
    return [...groups.values()].map((g) => {
      const byKey = new Map(); const dups = [];
      g.rows.forEach((x) => {
        const complete = ATTRS.every((a) => x[a.key] != null);
        const key = complete ? ATTRS.map((a) => x[a.key]).join('|') : `${norm(x.name)}|${ATTRS.map((a) => x[a.key]).join('|')}`;
        const prev = byKey.get(key);
        if (!prev) { byKey.set(key, x); return; }
        const keep = nameScore(x) > nameScore(prev) ? x : prev;
        const drop = keep === x ? prev : x;
        byKey.set(key, keep);
        dups.push({ keep, drop });
      });
      const nums = Object.entries(g.numbers).sort((a, b) => b[1] - a[1]);
      const players = [...byKey.values()];
      return { clan_name: g.clan_name, clan_number: nums[0] ? Number(nums[0][0]) : null, otherNumbers: nums.slice(1).map(([n, c]) => `${n} (${c})`),
        players, dups, missing: players.filter((x) => ATTRS.some((a) => x[a.key] == null)).length,
        toCheck: players.filter((x) => x.note).length, include: true };
    }).map((c) => ({ ...c, scanned_on, source: String(video).slice(0, 200) }));
  }

  function openScoutImport(file, after) {
    const fail2 = (e) => { fail(e); };
    readXlsx(file).then((sheets) => {
      const clans = parseScout(sheets, file.name);
      if (!clans.length) throw new Error('Nenhum jogador encontrado na planilha');
      const existing = RIV_DATA?.scans || [];
      const render = () => openDialog(`<form id="sc" class="stack">
        <h2>📥 Importar planilha</h2>
        <p class="muted small" style="margin:0">${esc(file.name)} · confira antes de salvar. Cada clã vira uma nova leitura; as anteriores continuam guardadas.</p>
        <div class="field"><label for="sc-date">Data da leitura</label><input type="date" id="sc-date" value="${clans[0].scanned_on}" max="${localDay()}" required></div>
        ${clans.map((c, i) => {
          const same = existing.some((s) => sameClan(s, c) && s.scanned_on === clans[0].scanned_on);
          const known = existing.filter((s) => sameClan(s, c) && norm(s.clan_name) !== norm(c.clan_name)).map((s) => s.clan_name);
          return `<div class="card sc-clan">
          <label class="sc-top"><input type="checkbox" data-sc-inc="${i}" ${c.include ? 'checked' : ''}>
            <input type="text" data-sc-name="${i}" value="${esc(c.clan_name)}" maxlength="60" aria-label="Nome do clã"></label>
          <div class="muted small">Nº ${c.clan_number ?? '—'} · <b>${c.players.length}</b> jogadores${c.dups.length ? ` · ${c.dups.length} repetido${c.dups.length > 1 ? 's' : ''} removido${c.dups.length > 1 ? 's' : ''}` : ''}</div>
          <ul class="plain-list small">
            ${c.otherNumbers.length ? `<li>⚠️ Também apareceu com outro nº: ${esc(c.otherNumbers.join(', '))}. Juntei tudo pelo nome do clã.</li>` : ''}
            ${c.players.length > 100 ? `<li>⚠️ Mais de 100 jogadores: confira se não há alguém repetido com valores diferentes.</li>` : ''}
            ${c.missing ? `<li>⚠️ ${c.missing} com algum atributo faltando (fica em branco nas contas).</li>` : ''}
            ${c.toCheck ? `<li>🔎 ${c.toCheck} marcado${c.toCheck > 1 ? 's' : ''} para conferir (observação da planilha ou nome estranho).</li>` : ''}
            ${same ? '<li>ℹ️ Já existe uma leitura deste clã nesta data. Ela será guardada como outra leitura.</li>' : ''}
            ${known.length ? `<li>🔗 Parece ser o mesmo clã já mapeado como “${esc(known[known.length - 1])}” (nome e número parecidos): as leituras ficam juntas.</li>` : ''}
          </ul>
          ${c.dups.length ? `<details><summary class="small">Ver os repetidos removidos</summary><table class="mini-table"><thead><tr><th>Ficou</th><th>Removido</th><th>Linha</th></tr></thead><tbody>
            ${c.dups.map((d) => `<tr><td>${esc(d.keep.name)}</td><td class="muted">${esc(d.drop.name)}</td><td class="muted">${d.drop.line}</td></tr>`).join('')}</tbody></table></details>` : ''}
        </div>`;
        }).join('')}
        <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="sc-go">Importar</button></div>
      </form>`, (d) => {
        $('#sc', d).addEventListener('submit', async (e) => {
          e.preventDefault();
          const date = $('#sc-date', d).value;
          clans.forEach((c, i) => { c.include = $(`[data-sc-inc="${i}"]`, d).checked; c.clan_name = $(`[data-sc-name="${i}"]`, d).value.trim() || c.clan_name; });
          const go = clans.filter((c) => c.include);
          if (!go.length) { toast('Marque ao menos um clã', true); return; }
          const btn = $('#sc-go', d); btn.disabled = true; btn.textContent = 'Importando…';
          try {
            for (const c of go) {
              await api.importRivalScan({ clan_name: c.clan_name, clan_number: c.clan_number, scanned_on: date, source: c.source,
                players: c.players.map(({ line, ...x }) => x) });
            }
            dlg.close();
            toast(`${go.length} clã${go.length > 1 ? 's' : ''} importado${go.length > 1 ? 's' : ''}`);
            await after();
          } catch (err) { btn.disabled = false; btn.textContent = 'Importar'; fail(err); }
        });
      });
      render();
    }).catch(fail2);
  }

  const RIV = { stat: 'avg', clan: '', attr: 'resonance', q: '' };
  let RIV_DATA = null;
  const RIV_STATS = { avg: 'Média', median: 'Mediana', top10: 'Média do Top 10' };
  const RIV_BANDS = [[0, 4000, 'até 3.999'], [4000, 6000, '4.000–5.999'], [6000, 8000, '6.000–7.999'], [8000, 10000, '8.000–9.999'], [10000, 12000, '10.000–11.999'], [12000, Infinity, '12.000+']];

  // Mesmo clã em importações diferentes: o vídeo às vezes lê o nome ou o número com um erro
  function editDist(a, b) {
    if (Math.abs(a.length - b.length) > 3) return 99;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  const nearNumber = (x, y) => {
    if (x == null || y == null) return true; // sem número: decide pelo nome
    const a = String(x); const b = String(y);
    return a.length === b.length && [...a].filter((ch, i) => ch !== b[i]).length <= 1;
  };
  function sameClan(a, b) {
    if (a.clan_number != null && a.clan_number === b.clan_number) return true;
    const na = norm(a.clan_name); const nb = norm(b.clan_name);
    const similar = na === nb || editDist(na, nb) <= (Math.min(na.length, nb.length) >= 8 ? 2 : 1);
    return similar && nearNumber(a.clan_number, b.clan_number);
  }
  // Agrupa as leituras por clã: [{ key, scans: [...] }]
  function groupClans(scans) {
    const groups = [];
    scans.forEach((sc) => {
      const g = groups.find((x) => x.scans.some((y) => sameClan(y, sc)));
      if (g) g.scans.push(sc); else groups.push({ scans: [sc] });
    });
    // junta grupos que ficaram ligados por leituras novas
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        if (groups[i].scans.some((x) => groups[j].scans.some((y) => sameClan(x, y)))) { groups[i].scans.push(...groups[j].scans); groups.splice(j, 1); j = i; }
      }
    }
    return groups.map((g) => ({ ...g, key: `c${Math.min(...g.scans.map((x) => x.id))}` }));
  }

  function statOf(list, key, mode) {
    const v = list.map((x) => Number(x[key])).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => b - a);
    if (!v.length) return null;
    if (mode === 'median') return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    const use = mode === 'top10' ? v.slice(0, 10) : v;
    return use.reduce((s, n) => s + n, 0) / use.length;
  }

  const LOCK_ICON = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-.5V4.5A3.5 3.5 0 0 0 8 1Zm2 6H6V4.5a2 2 0 1 1 4 0V7Z"/></svg>';
  // Menu lateral das áreas da liderança: pula para a seção e marca a que está na tela
  const RAIL = {};
  function railTrack(name, root, prefix) {
    const jumps = [...root.querySelectorAll('[data-jump]')];
    const secs = [...root.querySelectorAll(`[id^="${prefix}"]`)];
    let lock = null; let lockT = 0;
    const setCur = (id) => jumps.forEach((x) => (x.dataset.jump === id ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current')));
    jumps.forEach((b) => b.addEventListener('click', () => {
      const sec = document.getElementById(prefix + b.dataset.jump);
      if (!sec) return;
      lock = b.dataset.jump; setCur(lock);
      clearTimeout(lockT);
      const unlock = () => { clearTimeout(lockT); lockT = setTimeout(() => { lock = null; }, 150); };
      if ('onscrollend' in window) window.addEventListener('scrollend', unlock, { once: true });
      lockT = setTimeout(() => { lock = null; }, 3000);
      if (sec.tagName === 'DETAILS') sec.open = true;
      sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }));
    if (RAIL[name]) window.removeEventListener('scroll', RAIL[name]);
    let raf = 0;
    const mark = () => {
      raf = 0;
      if (!secs[0]?.isConnected) { // saiu da página
        window.removeEventListener('scroll', handler);
        if (RAIL[name] === handler) RAIL[name] = null;
        return;
      }
      // a seção atual é a última cujo título já passou do terço de cima da tela
      if (lock) { setCur(lock); return; }
      const top = $('.topbar')?.offsetHeight || 64;
      const lim = Math.min(window.innerHeight * 0.35, top + 140);
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const cur = (atEnd && window.scrollY > 0 ? secs[secs.length - 1] : null) || secs.filter((s) => s.getBoundingClientRect().top <= lim).pop() || secs[0];
      setCur(cur.id.slice(prefix.length));
    };
    const handler = () => { if (!raf) raf = requestAnimationFrame(mark); };
    RAIL[name] = handler;
    window.addEventListener('scroll', handler, { passive: true });
    mark();
  }

  let RIV_COPY = { front: '', dossier: '' };
  // =====================================================================
  //  Inteligência (staff): dados extraídos do jogo, separados do resto do site
  // =====================================================================
  const INT = { tab: 'geral', server: 0, q: '', ally: '', cmp: null, cmpq: '', cmpqi: -1, mvServer: 0, from: 0, to: 0, mvType: 'all', mvAlly: '', mvQ: '', hist: '', mvView: 'fluxos', mvLevel: 'cla', mvDump: false, mvPair: '', mvAllFlows: false, mvAllBal: false, rkQ: '', rkN: 50, lnN: 50 };
  let INT_DATA = null;
  const INT_CHARS = {};
  const INT_COPY = {}; // texto do Copiar para o Discord de cada aba
  const INT_TABS = [['geral', 'Visão geral'], ['clas', 'Clãs'], ['aliancas', 'Alianças'], ['comparar', 'Comparar'], ['movim', 'Movimentações'], ['pvp', 'Ranking PvP'], ['ligacoes', 'Vínculos'], ['capturas', 'Dumps']];
  // Código da classe no jogo → classe do site
  const GAME_CLASS = { 1: 'mago', 2: 'barbaro', 3: 'monge', 4: 'dh', 5: 'cruzado', 6: 'necromante', 7: 'bk', 8: 'tempest', 9: 'druida', 10: 'bruxo' };
  const INT_BANDS = [[0, 4000, 'até 3.999'], [4000, 6000, '4.000–5.999'], [6000, 8000, '6.000–7.999'], [8000, 10000, '8.000–9.999'], [10000, 12000, '10.000–11.999'], [12000, Infinity, '12.000+']];
  // Para buscar nomes com símbolos: letras "enfeitadas" (𝔢, Ⓡ) viram letras comuns e o resto sai
  const simp = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const intDmy = (ymd) => String(ymd || '').split('-').reverse().join('/');
  const intDm = (ymd) => intDmy(ymd).slice(0, 5);
  const fmtI = (v) => (v == null || !Number.isFinite(v) ? '—' : fmtNum(Math.round(v)));

  const intServer = (id) => INT_DATA.servers.find((s) => s.id === id);
  const intSnaps = (sid) => INT_DATA.snapshots.filter((s) => s.server_id === sid && s.complete).sort((a, b) => a.captured_on.localeCompare(b.captured_on) || a.id - b.id);
  const intLatest = (sid) => intSnaps(sid).slice(-1)[0] || null;
  const intAlias = (sid, cid) => INT_DATA.aliases.find((a) => a.server_id === sid && a.clan_id === cid)?.alias || '';
  const intAllyOf = (sid, cid) => {
    const l = INT_DATA.allianceClans.find((a) => a.server_id === sid && a.clan_id === cid);
    return l ? INT_DATA.alliances.find((a) => a.id === l.alliance_id) || null : null;
  };
  async function intChars(snapId) {
    if (!INT_CHARS[snapId]) INT_CHARS[snapId] = await api.intelChars(snapId);
    return INT_CHARS[snapId];
  }

  // Clãs do dump mais recente de cada servidor. Um dump só traz os clãs que foram abertos no jogo: quem não veio
  // continua com os últimos dados conhecidos (marcado como antigo), até 30 dias antes do dump novo.
  const INT_KEEP_DAYS = 30;
  const INT_KEEP_SNAPS = 3;
  let INT_CLANS = [];
  const intByClan = (chars) => {
    const by = {};
    chars.forEach((c) => { if (c.clan_id) (by[c.clan_id] ||= []).push(c); });
    return by;
  };
  async function intLoadServer(sv) {
    const snap = intLatest(sv.id);
    if (!snap) return [];
    const limit = Date.parse(snap.captured_on) - INT_KEEP_DAYS * 86400000;
    const older = intSnaps(sv.id).filter((s) => s.id !== snap.id && Date.parse(s.captured_on) >= limit).reverse().slice(0, INT_KEEP_SNAPS);
    const [chars, ...prev] = await Promise.all([snap, ...older].map((s) => intChars(s.id)));
    const out = [];
    const add = (cid, list, from, old) => {
      const freq = {};
      list.forEach((c) => { if (c.clan_name) freq[c.clan_name] = (freq[c.clan_name] || 0) + 1; });
      const name = Object.keys(freq).sort((a, b) => freq[b] - freq[a])[0] || '(sem nome)';
      out.push({ key: `${sv.id}:${cid}`, sid: sv.id, cid, name, chars: list, snap: from, old });
    };
    const now = intByClan(chars);
    Object.entries(now).forEach(([cid, list]) => add(cid, list, snap, false));
    const done = new Set(Object.keys(now)); // clãs já resolvidos
    const seen = new Set(chars.map((c) => c.char_key)); // personagens já contados num dump mais novo
    older.forEach((s, i) => {
      Object.entries(intByClan(prev[i])).forEach(([cid, list]) => {
        if (done.has(cid)) return;
        done.add(cid);
        const left = list.filter((c) => !seen.has(c.char_key)); // quem mudou de clã aparece só no clã novo
        if (left.length * 2 < list.length) return; // a maioria já está em outro lugar: o clã acabou
        add(cid, left.map((c) => ({ ...c, _day: s.captured_on })), s, true);
      });
      prev[i].forEach((c) => seen.add(c.char_key));
    });
    return out;
  }
  // Ressonância máxima: alguns jogadores tiram as gemas por um tempo (para o PvP, por exemplo). Em cada dump, o personagem
  // vale a maior Ressonância registrada até aquela data, em qualquer servidor. A lida no dump fica em res_now.
  const INT_RES_LOW = 0.8; // abaixo de 80% da máxima, a queda aparece nas listas
  async function intApplyMax() {
    const snaps = INT_DATA.snapshots.filter((s) => s.complete).sort((a, b) => a.captured_on.localeCompare(b.captured_on) || a.id - b.id);
    const lists = await Promise.all(snaps.map((s) => intChars(s.id)));
    const best = {};
    const edits = Object.fromEntries((INT_DATA.edits || []).map((e) => [e.char_key, e]));
    snaps.forEach((s, i) => {
      // o mesmo dia pode ter dumps dos dois servidores: primeiro registra todos, depois aplica
      lists[i].forEach((c) => {
        if (c.res_now === undefined) c.res_now = c.resonance ?? null;
        const b = best[c.char_key];
        if (c.res_now > 0 && (!b || c.res_now > b.v)) best[c.char_key] = { v: c.res_now, day: s.captured_on };
      });
      lists[i].forEach((c) => {
        if (c.par_now === undefined) { c.par_now = c.paragon ?? null; c.combat_now = c.combat ?? null; }
        const b = best[c.char_key];
        // Complemento feito à mão: só preenche o que o dump não trouxe, ou a Ressonância muito abaixo da máxima
        const e = (c.res_now != null || c.par_now != null) ? edits[c.char_key] : null;
        const top = Math.max(b?.v || 0, e?.resonance || 0);
        c.resonance = top ? Math.max(top, c.res_now || 0) : c.res_now;
        c.res_src = e?.resonance && e.resonance >= (b?.v || 0) && e.resonance > (c.res_now || 0) ? 'edit' : 'dump';
        if (c.res_src === 'edit' && c.res_now != null && c.res_now >= e.resonance * INT_RES_LOW) { c.resonance = Math.max(b?.v || 0, c.res_now); c.res_src = 'dump'; }
        c.res_low = !!(c.res_now != null && c.resonance && c.res_now < c.resonance * INT_RES_LOW);
        c.res_max_day = c.res_low && c.res_src === 'dump' ? b?.day : null;
        c.res_day = s.captured_on;
        c.paragon = c.par_now ?? e?.paragon ?? null;
        c.combat = c.combat_now ?? e?.combat ?? null;
      });
    });
  }
  async function intLoadClans() {
    await intApplyMax();
    INT_CLANS = (await Promise.all(INT_DATA.servers.map(intLoadServer))).flat();
    INT_LINK = null;
  }

  // ----- Ligação dos personagens com o perfil dos membros e as leituras de Clãs rivais -----
  // Os dumps identificam o personagem pelo ID do jogo; perfis e leituras só têm o nome.
  // Nome igual no mesmo clã liga sozinho; o resto vira sugestão para a staff confirmar.
  let INT_SRC = null;
  let INT_LINK = null;
  const INT_ATTR = [['armor', 'Armadura'], ['armor_pen', 'Perfurar Armadura'], ['potency', 'Potência'], ['resistance', 'Resistência']];
  async function intLoadSources() {
    const [members, hist, riv, links] = await Promise.all([api.members().catch(() => []), api.profileHistory().catch(() => []),
      api.rivals().catch(() => null), api.intelLinks().catch((e) => { console.warn('ligações', e); return []; })]);
    const latest = groupClans(riv?.scans || []).map((g) => g.scans.slice().sort((a, b) => b.scanned_on.localeCompare(a.scanned_on) || b.id - a.id)[0]);
    const byScan = {};
    (riv?.players || []).forEach((p) => { const l = (byScan[p.scan_id] ||= []); if (!l.some((x) => x.name.trim() === p.name.trim())) l.push(p); });
    // Data da última mudança de cada atributo no perfil (histórico do perfil, do mais novo para o mais velho)
    const at = {};
    (hist || []).slice().sort((a, b) => b.changed_at.localeCompare(a.changed_at)).forEach((h) => {
      INT_ATTR.forEach(([f]) => { if (h.changes && f in h.changes) ((at[h.user_id] ||= {})[f] ||= h.changed_at); });
    });
    const real = (members || []).filter((m) => ['member', 'officer', 'leader'].includes(m.role) && String(m.game_name || '').trim());
    INT_SRC = { members: real, at, scans: latest, byScan, links: links || [], linksOff: links == null };
    INT_LINK = null;
  }
  const intKeyN = (s) => simp(s).replace(/ /g, '');
  const intLinkId = (key, o) => `${key}|${o.source}|${o.member_id || ''}|${o.source === 'rival' ? norm(o.rival_clan) : ''}|${o.source === 'rival' ? String(o.rival_name || '').trim() : ''}`;
  // Personagens do dump mais recente de cada servidor e dos clãs que só têm dados anteriores
  function intCurChars() {
    const out = []; const seen = new Set();
    const add = (c, sid) => { if (!c?.char_key || seen.has(c.char_key)) return; seen.add(c.char_key); out.push({ c, sid }); };
    INT_DATA.servers.forEach((sv) => { const s = intLatest(sv.id); if (s) (INT_CHARS[s.id] || []).forEach((c) => add(c, sv.id)); });
    INT_CLANS.filter((k) => k.old).forEach((k) => k.chars.forEach((c) => add(c, k.sid)));
    return out;
  }
  // Procura o personagem de um nome no grupo esperado (o clã) e, se não achar, no resto
  function intFindName(name, pool, idx) {
    const k = intKeyN(name);
    if (!k) return null;
    const t = String(name).trim();
    const ex = pool.filter((x) => x.c.name === t);
    if (ex.length === 1) return { auto: ex[0] };
    const eq = pool.filter((x) => intKeyN(x.c.name) === k);
    if (eq.length === 1) return { auto: eq[0] };
    if (eq.length > 1) return { sug: eq.slice(0, 3), why: 'mais de um personagem com esse nome' };
    const near = k.length >= 4 ? pool.filter((x) => { const n = intKeyN(x.c.name); return n.length >= 4 && (n.includes(k) || k.includes(n) || editDist(n, k) <= 1); }) : [];
    if (near.length) return { sug: near.slice(0, 3), why: 'nome parecido' };
    const other = idx.get(k) || [];
    if (other.length) return { sug: other.slice(0, 3), why: 'mesmo nome em outro clã' };
    return null;
  }
  // Clãs do dump que correspondem ao nome de uma leitura de Clãs rivais (nome ou codinome)
  function intClansNamed(name) {
    const k = intKeyN(name);
    if (!k) return [];
    const same = INT_CLANS.filter((cl) => [cl.name, intAlias(cl.sid, cl.cid)].some((t) => intKeyN(t) === k));
    if (same.length) return same;
    return k.length >= 5 ? INT_CLANS.filter((cl) => [cl.name, intAlias(cl.sid, cl.cid)].some((t) => { const n = intKeyN(t); return n.length >= 5 && (n.includes(k) || k.includes(n)); })) : [];
  }
  function intLinkAll() {
    if (INT_LINK) return INT_LINK;
    const L = { by: new Map(), sug: [], mFree: [], scans: [], mAuto: 0, mConf: 0 };
    if (!INT_SRC || !INT_DATA) return (INT_LINK = L);
    const cur = intCurChars();
    const curBy = new Map(cur.map((x) => [x.c.char_key, x]));
    const idx = new Map();
    cur.forEach((x) => { const k = intKeyN(x.c.name); if (k) (idx.get(k) || idx.set(k, []).get(k)).push(x); });
    const ent = (key) => L.by.get(key) || L.by.set(key, { member: null, rival: null, sug: [] }).get(key);
    const rej = new Set(INT_SRC.links.filter((l) => l.status === 'rejected').map((l) => intLinkId(l.char_key, l)));
    const conf = INT_SRC.links.filter((l) => l.status === 'linked');
    const addSug = (s) => {
      if (rej.has(intLinkId(s.x.c.char_key, s))) return;
      const e = ent(s.x.c.char_key);
      if (s.source === 'member' ? e.member : e.rival?.how === 'conf') return;
      if (e.sug.some((o) => intLinkId('', o) === intLinkId('', s))) return;
      e.sug.push(s); L.sug.push(s);
    };
    // Membros do clã: procura nos personagens do INFERNUM
    const usPool = cur.filter((x) => x.c.clan_id && intIsUs(intClan(x.sid, x.c.clan_id) || { name: x.c.clan_name }));
    const mById = new Map(INT_SRC.members.map((m) => [m.id, m]));
    const takenM = new Set();
    conf.filter((l) => l.source === 'member').forEach((l) => {
      const m = mById.get(l.member_id);
      if (!m) return;
      ent(l.char_key).member = { m, how: 'conf', by: l.created_by_name, at: l.created_at }; takenM.add(m.id); L.mConf++;
    });
    const autoM = [];
    INT_SRC.members.forEach((m) => {
      if (takenM.has(m.id)) return;
      let r = intFindName(m.game_name, usPool, idx);
      if (!r?.auto && m.alias) { const r2 = intFindName(m.alias, usPool, idx); if (r2?.auto) r = r2; else r ||= r2 && { ...r2, why: `${r2.why} (pelo codinome)` }; }
      const o = { source: 'member', member_id: m.id, m };
      if (r?.auto && !rej.has(intLinkId(r.auto.c.char_key, o))) autoM.push({ m, x: r.auto });
      else if (r?.sug) r.sug.forEach((x) => addSug({ ...o, x, why: r.why }));
      else if (!r) L.mFree.push(m);
    });
    const cnt = {};
    autoM.forEach((a) => { cnt[a.x.c.char_key] = (cnt[a.x.c.char_key] || 0) + 1; });
    autoM.forEach((a) => {
      const e = ent(a.x.c.char_key);
      if (cnt[a.x.c.char_key] > 1 || e.member) addSug({ source: 'member', member_id: a.m.id, m: a.m, x: a.x, why: 'mais de um membro com esse nome' });
      else { e.member = { m: a.m, how: 'auto' }; L.mAuto++; }
    });
    // Leituras de Clãs rivais: a mais recente de cada clã, procurando no clã de mesmo nome (ou codinome) no dump
    const scanOf = (clan) => INT_SRC.scans.find((sc) => norm(sc.clan_name) === norm(clan)) || INT_SRC.scans.find((sc) => sameClan(sc, { clan_name: clan, clan_number: null }));
    const takenR = new Set();
    const setR = (key, val) => { const e = ent(key); if (!e.rival || e.rival.how !== 'conf' && (val.how === 'conf' || (val.sc?.scanned_on || '') > (e.rival.sc?.scanned_on || ''))) e.rival = val; };
    conf.filter((l) => l.source === 'rival').forEach((l) => {
      const sc = scanOf(l.rival_clan);
      const pl = sc ? (INT_SRC.byScan[sc.id] || []).find((p) => p.name.trim() === l.rival_name) : null;
      setR(l.char_key, { pl, sc, how: 'conf', by: l.created_by_name, at: l.created_at, clan: l.rival_clan, name: l.rival_name });
      if (sc) takenR.add(`${sc.id}|${l.rival_name}`);
    });
    INT_SRC.scans.forEach((sc) => {
      const clans = intClansNamed(sc.clan_name);
      const ids = new Set(clans.map((cl) => `${cl.sid}:${cl.cid}`));
      const pool = cur.filter((x) => x.c.clan_id && ids.has(`${x.sid}:${x.c.clan_id}`));
      const pls = INT_SRC.byScan[sc.id] || [];
      const st = { sc, clans, n: pls.length, linked: 0, sug: 0 };
      L.scans.push(st);
      if (!clans.length) return; // clã da leitura não achado no dump: sem palpites pelo servidor todo (a aba pede o codinome)
      const autoR = [];
      pls.forEach((pl) => {
        if (takenR.has(`${sc.id}|${pl.name.trim()}`)) { st.linked++; return; }
        const r = intFindName(pl.name, pool, idx);
        const o = { source: 'rival', rival_clan: sc.clan_name, rival_name: pl.name.trim(), pl, sc };
        if (r?.auto && !rej.has(intLinkId(r.auto.c.char_key, o))) autoR.push({ o, x: r.auto });
        else if (r?.sug) { st.sug++; r.sug.forEach((x) => addSug({ ...o, x, why: r.why })); }
      });
      const c2 = {};
      autoR.forEach((a) => { c2[a.x.c.char_key] = (c2[a.x.c.char_key] || 0) + 1; });
      autoR.forEach((a) => {
        if (c2[a.x.c.char_key] > 1) { st.sug++; addSug({ ...a.o, x: a.x, why: 'mais de um jogador da leitura com esse nome' }); return; }
        setR(a.x.c.char_key, { pl: a.o.pl, sc, how: 'auto', clan: sc.clan_name, name: a.o.rival_name }); st.linked++;
      });
    });
    L.sug.forEach((s) => { s.sid = curBy.get(s.x.c.char_key)?.sid ?? s.x.sid; });
    return (INT_LINK = L);
  }
  // Armadura, Perfurar, Potência e Resistência: vale o valor mais recente entre a ficha, o perfil do membro e a leitura de rivais
  function intAttrs(key) {
    const e = intLinkAll().by.get(key);
    const ed = (INT_DATA.edits || []).find((x) => x.char_key === key);
    const out = {};
    INT_ATTR.forEach(([f]) => {
      const c = [];
      if (ed?.[f] != null) c.push({ v: ed[f], src: 'edit', at: ed.field_at?.[f] || ed.updated_at, seen: ed.field_at?.[f] || ed.updated_at, pri: 3 });
      const m = e?.member?.m;
      // sem histórico do perfil, a data é a da entrada no site (só para comparar; não aparece)
      if (m?.[f] != null) c.push({ v: m[f], src: 'member', at: INT_SRC.at[m.id]?.[f] || m.created_at, seen: INT_SRC.at[m.id]?.[f] || null, pri: 2 });
      const pl = e?.rival?.pl;
      if (pl?.[f] != null) c.push({ v: pl[f], src: 'rival', at: `${e.rival.sc.scanned_on}T12:00:00-03:00`, seen: `${e.rival.sc.scanned_on}T12:00:00-03:00`, pri: 1 });
      c.sort((a, b) => (Date.parse(b.at || 0) || 0) - (Date.parse(a.at || 0) || 0) || b.pri - a.pri);
      out[f] = { best: c[0] || null, all: c };
    });
    return out;
  }
  const INT_SRC_NAME = { edit: 'editado na ficha', member: 'perfil do membro', rival: 'leitura de Clãs rivais' };
  const intAtDm = (iso) => { if (!iso) return ''; const d = localDay(new Date(iso)); return d.slice(0, 4) === localDay().slice(0, 4) ? intDm(d) : `${intDm(d)}/${d.slice(2, 4)}`; };
  // Ressonância de um personagem: a máxima, e a queda quando o dump trouxe bem menos
  const intResLow = (c) => (c?.res_low ? ` <small class="it-res-low" title="No dump de ${intDmy(c.res_day)} estava com ${fmtI(c.res_now)}. ${c.res_src === 'edit' ? 'A Ressonância mostrada foi informada à mão.' : `A maior registrada é de ${intDmy(c.res_max_day)}.`}">↓${fmtI(c.res_now)}</small>` : '');
  const intRes = (c) => `${fmtI(c?.resonance)}${intResLow(c)}`;
  const intOldTag = (c) => (c?.old ? `<small class="it-old" title="Este clã não veio no dump mais recente. Estes são os últimos dados conhecidos.">dados de ${intDm(c.snap.captured_on)}</small>` : '');
  const intClan = (sid, cid) => INT_CLANS.find((c) => c.sid === sid && c.cid === cid);
  const intClanName = (sid, cid, fallback) => intAlias(sid, cid) || intClan(sid, cid)?.name || fallback || '(clã sem nome)';
  function intClanLabel(c, opts = {}) {
    const alias = intAlias(c.sid, c.cid);
    const ally = opts.noAlly ? null : intAllyOf(c.sid, c.cid);
    const us = intIsUs(c);
    return `<span class="it-clan${us ? ' it-us' : ''}">${opts.noAlly ? '' : `<i class="it-dot${ally ? '' : ' none'}" style="--a:${esc(ally?.color || 'transparent')}"${ally ? ` title="${esc(ally.name)}"` : ''}></i>`}<b>${esc(alias || c.name)}</b>${alias ? `<small>${esc(c.name)}</small>` : ''}${opts.noOld ? '' : intOldTag(c)}</span>`;
  }
  const intSrvTag = (sid) => `<span class="it-srv">${esc(intServer(sid)?.name || '?')}</span>`;
  const intMatch = (c, q) => {
    if (!q) return true;
    const s = simp(q);
    return (s && [intAlias(c.sid, c.cid), c.name, intServer(c.sid)?.name].some((t) => simp(t).includes(s))) || norm(c.name).includes(norm(q));
  };

  // Números de um grupo de personagens
  function intStats(list, refDay) {
    const res = list.map((c) => Number(c.resonance)).filter((n) => n > 0).sort((a, b) => b - a);
    const avg = (v) => (v.length ? v.reduce((s, n) => s + n, 0) / v.length : null);
    const med = res.length ? (res.length % 2 ? res[(res.length - 1) / 2] : (res[res.length / 2 - 1] + res[res.length / 2]) / 2) : null;
    const combat = list.map((c) => Number(c.combat)).filter((n) => n > 0);
    const par = list.map((c) => Number(c.paragon)).filter((n) => n > 0);
    const ref = refDay ? Date.parse(`${refDay}T23:59:59-03:00`) : Date.now();
    const seen = list.filter((c) => c.last_seen);
    const active = seen.filter((c) => (c._day ? Date.parse(`${c._day}T23:59:59-03:00`) : ref) - Date.parse(c.last_seen) <= 7 * 86400000).length;
    const classes = {};
    list.forEach((c) => { if (c.class) classes[c.class] = (classes[c.class] || 0) + 1; });
    return { n: list.length, sum: res.reduce((s, n) => s + n, 0), avg: avg(res), med, top10: avg(res.slice(0, 10)), top100: avg(res.slice(0, 100)),
      combat: avg(combat), paragon: avg(par), active: seen.length ? (100 * active) / seen.length : null, classes,
      bands: INT_BANDS.map(([lo, hi]) => res.filter((x) => x >= lo && x < hi).length), resN: res.length };
  }
  const intClsTag = (code) => classTag(GAME_CLASS[code]);
  // Selo da classe + nome, sem repetir quando o nome é a própria sigla (DH)
  const INT_CLS_FULL = { dh: 'Caçador de Demônios', bk: 'Cavaleiro Sangrento' }; // no site essas classes só têm a sigla
  const intClsName = (code) => { const key = GAME_CLASS[code]; const k = CLASS[key]; return `${intClsTag(Number(code))}${k ? ` ${esc(INT_CLS_FULL[key] || k.label)}` : ''}`; };
  const intDaysAgo = (iso) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / 86400000) : null);
  const intSeen = (iso) => {
    const d = intDaysAgo(iso);
    if (d == null) return '—';
    return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `${d} dias`;
  };
  // INFERNUM é a referência fixa: nosso clã e a nossa aliança
  const intIsUs = (c) => simp(c?.name) === 'infernum'; // o nome no jogo tem símbolos (龍 INFERNUM 乡)
  const intUs = () => INT_CLANS.find(intIsUs) || null;
  const intUsAlly = () => { const u = intUs(); return u ? intAllyOf(u.sid, u.cid) : null; };
  const intClanText = (sid, cid, name) => intAlias(sid, cid) || name || '?';
  // Diferença de um valor para o nosso, em %
  const intDelta = (v, ref) => {
    if (v == null || !ref) return '';
    const r = Math.round((100 * (v - ref)) / ref);
    if (!Number.isFinite(r)) return '';
    return `<small class="it-d">${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r)}%</small>`;
  };
  const intRank = (list, item) => list.indexOf(item) + 1;
  // Clãs de um servidor do mais forte para o mais fraco (Ressonância somada)
  const intRanked = (sid) => INT_CLANS.filter((c) => c.sid === sid).map((c) => ({ c, st: intStats(c.chars, c.snap.captured_on) })).sort((a, b) => b.st.sum - a.st.sum);
  const intAllyRanked = () => INT_DATA.alliances.map((a) => ({ a, st: intStats(intAllyClans(a).flatMap((c) => c.chars)) })).sort((x, y) => y.st.sum - x.st.sum);
  const intCopyBtn = (id, label = 'Copiar resumo para o Discord') => `<button type="button" class="btn small ghost it-copy" id="${id}">${label}</button>`;

  async function viewIntel(keep) {
    if (!isOfficer()) { location.hash = '#/'; return; }
    const y = keep ? scrollY : 0;
    document.title = `Inteligência · ${CFG.clanName || 'Clã'}`;
    let loadErr = null;
    if (!keep || !INT_DATA) {
      loading();
      INT_DATA = await api.intel().catch((e) => { console.warn('intel', e); loadErr = e; return null; });
      if (INT_DATA) await intLoadClans().catch((e) => { console.warn('intel chars', e); loadErr = e; INT_DATA = null; });
      // Perfis dos membros e leituras de Clãs rivais, para completar Armadura, Perfurar, Potência e Resistência
      if (INT_DATA) await intLoadSources().catch((e) => { console.warn('intel fontes', e); INT_SRC = null; });
    }
    // Lembrete no topo só quando algum servidor está com o dump velho (mais de 14 dias)
    const stale = INT_DATA ? INT_DATA.servers.map((s) => ({ s, l: intLatest(s.id) })).filter(({ l }) => l && (Date.now() - Date.parse(`${l.captured_on}T12:00:00-03:00`)) / 86400000 > 14) : [];
    const head = `<header class="pn-head it-head">
        <div class="pn-title"><span class="pn-seal">${LOCK_ICON}Área restrita · líder e oficiais</span><h1>Inteligência</h1>
          <p class="muted small it-sub">Dados extraídos do jogo. Não se misturam com membros, eventos e times do site.</p>
          ${stale.length && INT.tab !== 'capturas' ? `<p class="small it-stale">${stale.map(({ s, l }) => `O dump mais recente do ${esc(s.name)} tem ${Math.round((Date.now() - Date.parse(`${l.captured_on}T12:00:00-03:00`)) / 86400000)} dias.`).join(' ')} <button type="button" class="it-inline-link" data-it-tab="capturas">Importar um novo</button></p>` : ''}</div>
        <div class="pn-actions">
          ${can('panel_view') ? '<a class="btn" href="#/estatisticas">📊 Estatísticas do clã</a>' : ''}
          ${can('rivals_view') ? '<a class="btn" href="#/rivais">🛡️ Clãs rivais</a>' : ''}
        </div>
      </header>`;
    const fileInput = '<input type="file" id="it-file" accept=".csv,.xlsx" hidden>';
    const bindFile = () => {
      main.querySelectorAll('[data-it-import]').forEach((b) => b.addEventListener('click', () => $('#it-file').click()));
      $('#it-file')?.addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openIntelImport(f); });
    };
    if (!INT_DATA) {
      // Tabelas que não existem = SQL não rodado. Qualquer outro erro = falha ao carregar (rede, sessão)
      main.innerHTML = loadErr ? `${head}<div class="card empty it-err"><p>Não foi possível carregar a Inteligência. Confira a conexão e tente de novo.</p><button type="button" class="btn" id="it-retry">Tentar de novo</button></div>`
        : `${head}<div class="card empty">A Inteligência ainda não está ativa. O administrador do site precisa rodar o arquivo <code>supabase/inteligencia.sql</code> no banco de dados.</div>`;
      $('#it-retry')?.addEventListener('click', () => viewIntel());
      return;
    }
    if (!INT_DATA.snapshots.some((s) => s.complete)) {
      main.innerHTML = `${head}<div class="card empty it-first"><p>Nenhum dump importado ainda. Envie a planilha unificada de personagens (.csv ou .xlsx) de um servidor.</p><button type="button" class="btn primary" data-it-import>Importar dump</button>${fileInput}</div>`;
      bindFile(); return;
    }
    const tabs = `<div class="it-tabs-wrap"><nav class="it-tabs" aria-label="Seções da Inteligência">${INT_TABS.map(([k, l]) => `<button type="button" data-it-tab="${k}" ${INT.tab === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav></div>`;
    const body = INT.tab === 'clas' ? intTabClans() : INT.tab === 'aliancas' ? intTabAlliances() : INT.tab === 'comparar' ? intTabCompare()
      : INT.tab === 'movim' ? await intTabMoves() : INT.tab === 'pvp' ? intTabPvp() : INT.tab === 'ligacoes' ? intTabLinks() : INT.tab === 'capturas' ? intTabSnaps() : intTabOverview();
    main.innerHTML = `<div class="it-page">${head}${tabs}<div class="it-body">${body}</div>${fileInput}</div>`;
    bindFile();
    main.querySelectorAll('[data-it-tab]').forEach((b) => b.addEventListener('click', () => { INT.tab = b.dataset.itTab; viewIntel(true).then(() => scrollTo(0, 0)); }));
    // Abas que não cabem no celular: a aba aberta fica visível e a borda indica que há mais
    const nav = $('.it-tabs');
    if (nav) {
      const cur = nav.querySelector('[aria-current]');
      if (cur && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, cur.offsetLeft - 24);
      const edge = () => { const w = nav.parentElement; w.classList.toggle('more-r', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4); w.classList.toggle('more-l', nav.scrollLeft > 4); };
      nav.addEventListener('scroll', edge, { passive: true }); edge();
    }
    intBind();
    if (keep) scrollTo(0, y);
  }
  const intRedraw = () => { INT_LINK = null; return viewIntel(true); };

  // ----- Nossa posição: INFERNUM e a nossa aliança como referência -----
  function intUsBlock() {
    const u = intUs();
    if (!u) return '';
    const ranked = intRanked(u.sid);
    const me = ranked.find((x) => x.c === u);
    const pos = intRank(ranked, me);
    const up = ranked[pos - 2]; const down = ranked[pos];
    const sv = intServer(u.sid)?.name || '';
    const ally = intUsAlly();
    const allies = ally ? intAllyRanked() : [];
    const aMe = allies.find((x) => x.a === ally);
    const aPos = aMe ? intRank(allies, aMe) : 0;
    const gap = (o) => `${intClanText(o.c.sid, o.c.cid, o.c.name)} <span class="muted">(${o.st.sum > me.st.sum ? '+' : '−'}${fmtI(Math.abs(o.st.sum - me.st.sum))})</span>`;
    const pct = (v) => (v == null ? '—' : `${Math.round(v)}%`);
    return `<section class="card it-usbox" aria-labelledby="it-us-h">
      <div class="it-usbox-main">
        <h2 id="it-us-h"><span class="it-us-name">${esc(u.name)}</span> é o ${pos}º de ${ranked.length} clãs do ${esc(sv)}</h2>
        <p class="muted small">Pela Ressonância somada, no dump de ${intDmy(u.snap.captured_on)}.${up ? ` Logo acima: ${gap(up)}.` : ' Ninguém acima.'}${down ? ` Logo abaixo: ${gap(down)}.` : ''}</p>
        <dl class="it-kpis"><div><dt>Membros</dt><dd>${me.st.n}</dd></div><div><dt>Ressonância somada</dt><dd>${fmtI(me.st.sum)}</dd></div><div><dt>Média</dt><dd>${fmtI(me.st.avg)}</dd></div><div><dt>Ativos (7 dias)</dt><dd>${pct(me.st.active)}</dd></div></dl>
        ${ally ? `<p class="small it-usbox-ally"><i class="it-dot" style="--a:${esc(ally.color)}"></i><span>Aliança <b>${esc(ally.name)}</b>: ${aPos}ª de ${allies.length} ${allies.length === 1 ? 'aliança' : 'alianças'}, ${intAllyClans(ally).length} clãs, ${fmtNum(aMe.st.n)} personagens, Ressonância somada ${fmtI(aMe.st.sum)}</span></p>` : '<p class="small muted it-usbox-ally">O INFERNUM ainda não está em nenhuma aliança cadastrada.</p>'}
      </div>
      <div class="it-usbox-act">
        ${up ? `<button type="button" class="btn small" data-it-cmpwith="${esc(up.c.key)}">Comparar com ${esc(intClanText(up.c.sid, up.c.cid, up.c.name))}</button>` : ''}
        ${intCopyBtn('it-copy-ov')}
      </div>
    </section>`;
  }
  function intOverviewText() {
    const L = [];
    const u = intUs();
    if (u) {
      const ranked = intRanked(u.sid); const me = ranked.find((x) => x.c === u); const pos = intRank(ranked, me);
      L.push(`**${u.name}** · ${pos}º de ${ranked.length} clãs do ${intServer(u.sid)?.name} (dump de ${intDmy(u.snap.captured_on)})`);
      L.push(`${me.st.n} membros · Ressonância somada ${fmtI(me.st.sum)} · média ${fmtI(me.st.avg)}`);
      const ally = intUsAlly();
      if (ally) { const al = intAllyRanked(); const a = al.find((x) => x.a === ally); L.push(`Aliança ${ally.name}: ${intRank(al, a)}ª de ${al.length} · ${fmtNum(a.st.n)} personagens · somada ${fmtI(a.st.sum)}`); }
      L.push('');
    }
    INT_DATA.servers.forEach((sv) => {
      const r = intRanked(sv.id).slice(0, 5);
      if (!r.length) return;
      L.push(`**Top 5 do ${sv.name}**`);
      r.forEach((x, i) => L.push(`${i + 1}. ${intClanText(x.c.sid, x.c.cid, x.c.name)}${intIsUs(x.c) ? ' ◀' : ''} · ${fmtI(x.st.sum)} (${x.st.n} membros${x.c.old ? `, dados de ${intDm(x.c.snap.captured_on)}` : ''})`));
      L.push('');
    });
    return L.join('\n').trim();
  }

  // ----- Visão geral: um servidor ao lado do outro -----
  function intTabOverview() {
    const cols = INT_DATA.servers.map((sv) => {
      const snap = intLatest(sv.id);
      if (!snap) return null;
      const clans = INT_CLANS.filter((c) => c.sid === sv.id);
      const old = clans.filter((c) => c.old);
      const chars = [...(INT_CHARS[snap.id] || []), ...old.flatMap((c) => c.chars)]; // inclui os clãs que não vieram no último dump
      return { sv, snap, chars, clans, old, st: intStats(chars, snap.captured_on), noClan: chars.filter((c) => !c.clan_id).length };
    }).filter(Boolean);
    const best = (vals) => { const v = vals.filter((x) => x != null); return v.length < 2 ? null : Math.max(...v); };
    const row = (label, get, fmt = fmtI, hint = '', noBest = false) => {
      const vals = cols.map(get); const b = noBest ? null : best(vals);
      return `<tr><th scope="row">${label}${hint ? ` <span class="it-hint" tabindex="0" role="note" title="${esc(hint)}" aria-label="${esc(hint)}">?</span>` : ''}</th>${vals.map((v) => `<td class="${v != null && v === b ? 'it-best' : ''}">${fmt(v)}</td>`).join('')}</tr>`;
    };
    const pct = (v) => (v == null ? '—' : `${Math.round(v)}%`);
    const table = `<div class="table-scroll it-sticky"><table class="it-table it-x it-full">
      <thead><tr><th scope="col">Servidor</th>${cols.map((c) => `<th scope="col">${esc(c.sv.name)}<small>dump de ${intDmy(c.snap.captured_on)}</small>${c.old.length ? `<small class="it-old">${c.old.length} ${c.old.length === 1 ? 'clã' : 'clãs'} com dados anteriores</small>` : ''}</th>`).join('')}</tr></thead>
      <tbody>
        ${row('Personagens', (c) => c.st.n, fmtI, '', true)}
        ${row('Clãs', (c) => c.clans.length, fmtI, '', true)}
        ${row('Sem clã', (c) => c.noClan, fmtI, '', true)}
        ${row('Ressonância média', (c) => c.st.avg)}
        ${row('Ressonância mediana', (c) => c.st.med)}
        ${row('Média dos 100 mais fortes', (c) => c.st.top100, fmtI, 'Média de Ressonância dos 100 personagens mais fortes do servidor')}
        ${row('Taxa de combate média', (c) => c.st.combat, fmtI, 'Só de quem tem Taxa de combate no dump (sem a parte da Ressonância)')}
        ${row('Paragon médio', (c) => c.st.paragon)}
        ${row('Ativos (7 dias)', (c) => c.st.active, pct, 'Entraram no jogo até 7 dias antes do dump')}
      </tbody></table></div>`;
    const mixTable = (title, rowsDef) => { const maxP = Math.max(...rowsDef.flatMap(([, getN, getTot]) => cols.map((c) => (getTot(c) ? (100 * getN(c)) / getTot(c) : 0)))); return `<div class="table-scroll"><table class="it-table it-x it-mix">
      <thead><tr><th scope="col">${title}</th>${cols.map((c) => `<th scope="col">${esc(c.sv.name)}</th>`).join('')}</tr></thead>
      <tbody>${rowsDef.map(([label, getN, getTot]) => `<tr><th scope="row">${label}</th>${cols.map((c) => {
        const n = getN(c); const tot = getTot(c); const p = tot ? (100 * n) / tot : 0;
        return `<td><span class="it-bar" style="--p:${Math.min(100, (100 * p) / (maxP || 1)).toFixed(1)}%"></span><span class="it-barv">${Math.round(p)}%</span> <small class="muted">${fmtNum(n)}</small></td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>`; };
    const classes = mixTable('Classe', Object.keys(GAME_CLASS).map((code) => [intClsName(code), (c) => c.st.classes[code] || 0, (c) => c.st.n]));
    const bands = mixTable('Ressonância', INT_BANDS.map(([, , label], i) => [esc(label), (c) => c.st.bands[i], (c) => c.st.resN]).filter(([, getN]) => cols.some((c) => getN(c))));
    const tops = `<div class="it-tops">${cols.map((c) => {
      const list = c.clans.map((k) => ({ k, st: intStats(k.chars) })).sort((a, b) => b.st.sum - a.st.sum).slice(0, 10);
      return `<section class="card it-top"><h3>${esc(c.sv.name)}: 10 clãs mais fortes</h3><ol>${list.map(({ k, st }) => `<li${intIsUs(k) ? ' class="it-us-row"' : ''}><button type="button" class="it-link" data-it-clan="${esc(k.key)}">${intClanLabel(k)}</button>
        <span class="it-top-n" title="Ressonância somada">${fmtI(st.sum)}<small>média ${fmtI(st.avg)} · ${st.n} membros</small></span></li>`).join('')}</ol></section>`;
    }).join('')}</div>`;
    // Com dois servidores, as faixas viram barras espelhadas ao lado da tabela
    const two = cols.length === 2;
    const bandsChart = two ? `<section class="it-sec card it-chart"><h2>Faixas de Ressonância</h2><p class="it-legend small"><span class="it-lg us"></span>${esc(cols[0].sv.name)} <span class="it-lg them"></span>${esc(cols[1].sv.name)}</p>
      ${intButterfly(INT_BANDS.map(([, , label], i) => ({ label: esc(label), nu: cols[0].st.bands[i], nt: cols[1].st.bands[i], pu: cols[0].st.resN ? (100 * cols[0].st.bands[i]) / cols[0].st.resN : 0, pt: cols[1].st.resN ? (100 * cols[1].st.bands[i]) / cols[1].st.resN : 0 })).filter((r) => r.nu || r.nt), 'Faixas de Ressonância por servidor, em % de cada um')}</section>` : '';
    return `${intUsBlock()}<div class="it-ov-grid${two ? '' : ' one'}"><section class="it-sec"><h2>Servidores lado a lado</h2><p class="muted small">Cada coluna usa o dump mais recente daquele servidor${cols.some((c) => c.old.length) ? ' e, para os clãs que não vieram nele, os últimos dados conhecidos' : ''}. Nas linhas em que mais é melhor, o maior valor fica em dourado.</p>${table}</section>${bandsChart}</div>
      <section class="it-sec"><h2>Clãs mais fortes por Ressonância somada</h2>${tops}</section>
      ${two ? `<section class="it-sec"><h2>Classes</h2>${classes}</section>` : `<section class="it-sec it-two"><div><h2>Classes</h2>${classes}</div><div><h2>Faixas de Ressonância</h2>${bands}</div></section>`}`;
  }

  // ----- Clãs: busca, codinome e aliança de cada clã -----
  function intTabClans() {
    const srv = INT.server;
    let list = INT_CLANS.filter((c) => (!srv || c.sid === srv) && intMatch(c, INT.q));
    if (INT.ally === 'none') list = list.filter((c) => !intAllyOf(c.sid, c.cid));
    else if (INT.ally) list = list.filter((c) => intAllyOf(c.sid, c.cid)?.id === Number(INT.ally));
    const rows = list.map((c) => ({ c, st: intStats(c.chars, c.snap.captured_on) })).sort((a, b) => b.st.sum - a.st.sum);
    const allyOpts = (sel) => `<option value="">— sem aliança —</option>${INT_DATA.alliances.map((a) => `<option value="${a.id}" ${sel === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}`;
    return `<section class="it-sec">
      <div class="it-tools">
        ${intServerSeg('server', true)}
        <label class="it-search"><span class="sr">Buscar clã</span><input type="search" id="it-q" placeholder="Buscar por nome ou codinome" value="${esc(INT.q)}"></label>
        <select id="it-ally" class="inline" aria-label="Filtrar por aliança"><option value="">Todas as alianças</option><option value="none" ${INT.ally === 'none' ? 'selected' : ''}>Sem aliança</option>${INT_DATA.alliances.map((a) => `<option value="${a.id}" ${String(a.id) === INT.ally ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
      </div>
      <p class="muted small it-count">${rows.length} ${rows.length === 1 ? 'clã' : 'clãs'}. Dê um <b>codinome</b> aos clãs com símbolos no nome: todas as buscas da Inteligência encontram o clã por ele. A Ressonância de cada personagem é a maior já registrada nos dumps, para não contar quem tirou as gemas por um tempo.${rows.some((r) => r.c.old) ? ' Clãs com a etiqueta “dados de…” não vieram no dump mais recente: aparecem com os últimos dados conhecidos.' : ''}</p>
      ${rows.length ? `<div class="table-scroll"><table class="it-table it-clans it-cards">
        <thead><tr><th scope="col">Clã</th><th scope="col">Servidor</th><th scope="col" class="num">Membros</th><th scope="col" class="num">Ressonância somada</th><th scope="col" class="num">Média</th><th scope="col" class="num">Média top 10</th><th scope="col" class="num">Ativos (7 dias)</th><th scope="col">Aliança</th><th scope="col"><span class="sr">Codinome</span></th></tr></thead>
        <tbody>${rows.map(({ c, st }) => { const nm = intClanText(c.sid, c.cid, c.name); const has = !!intAlias(c.sid, c.cid); return `<tr${intIsUs(c) ? ' class="it-us-row"' : ''}>
          <th scope="row" class="it-card-head"><button type="button" class="it-link" data-it-clan="${esc(c.key)}" title="Ver os personagens">${intClanLabel(c, { noAlly: true })}</button> <span class="it-card-srv">${intSrvTag(c.sid)}</span></th>
          <td class="it-card-hide">${intSrvTag(c.sid)}</td><td class="num" data-l="Membros">${st.n}</td><td class="num" data-l="Somada"><b>${fmtI(st.sum)}</b></td><td class="num" data-l="Média">${fmtI(st.avg)}</td><td class="num" data-l="Top 10">${fmtI(st.top10)}</td>
          <td class="num" data-l="Ativos 7d">${st.active == null ? '—' : `${Math.round(st.active)}%`}</td>
          <td class="it-card-wide"><select class="inline it-ally-sel" data-it-setally="${esc(c.key)}" aria-label="Aliança de ${esc(nm)}" style="--a:${esc(intAllyOf(c.sid, c.cid)?.color || 'transparent')}">${allyOpts(intAllyOf(c.sid, c.cid)?.id)}</select></td>
          <td class="it-card-wide"><button type="button" class="btn small ghost it-alias-btn" data-it-alias="${esc(c.key)}" aria-label="${has ? 'Editar o codinome de' : 'Dar um codinome a'} ${esc(nm)}">${has ? 'Editar codinome' : 'Dar codinome'}</button></td>
        </tr>`; }).join('')}</tbody></table></div>` : '<div class="card empty">Nenhum clã encontrado com esses filtros.</div>'}
    </section>`;
  }
  function intServerSeg(field, withAll) {
    const opts = [...(withAll ? [[0, 'Todos']] : []), ...INT_DATA.servers.filter((s) => intLatest(s.id)).map((s) => [s.id, s.name])];
    return `<div class="rv-seg" role="group" aria-label="Servidor">${opts.map(([id, l]) => `<button type="button" data-it-seg="${field}" data-v="${id}" aria-pressed="${INT[field] === id}">${esc(l)}</button>`).join('')}</div>`;
  }

  // ----- Alianças -----
  function intAllyClans(a) {
    return INT_DATA.allianceClans.filter((l) => l.alliance_id === a.id).map((l) => intClan(l.server_id, l.clan_id) || { key: `${l.server_id}:${l.clan_id}`, sid: l.server_id, cid: l.clan_id, name: l.clan_name || '(clã fora do dump)', chars: [], missing: true });
  }
  function intTabAlliances() {
    const ours = intUsAlly();
    const cards = INT_DATA.alliances.slice().sort((x, y) => (y === ours) - (x === ours)).map((a) => {
      const clans = intAllyClans(a).sort((x, y) => intStats(y.chars).sum - intStats(x.chars).sum);
      const st = intStats(clans.flatMap((c) => c.chars));
      const bySrv = {};
      clans.forEach((c) => { bySrv[c.sid] = (bySrv[c.sid] || 0) + 1; });
      return `<article class="card it-ally${a === ours ? ' it-ally-us' : ''}" style="--a:${esc(a.color)}">
        <header class="it-ally-head"><div><h3><i class="it-dot"></i>${esc(a.name)}${a === ours ? ' <span class="it-tag-us">nossa aliança</span>' : ''}</h3>${a.note ? `<p class="muted small">${esc(a.note)}</p>` : ''}</div>
          <div class="it-ally-act"><button type="button" class="btn small ghost" data-it-editally="${a.id}" aria-label="Editar a aliança ${esc(a.name)}">Editar</button><button type="button" class="btn small ghost it-danger" data-it-delally="${a.id}" aria-label="Excluir a aliança ${esc(a.name)}">Excluir</button></div></header>
        <dl class="it-kpis"><div><dt>Clãs</dt><dd>${clans.length}</dd></div><div><dt>Personagens</dt><dd>${fmtNum(st.n)}</dd></div><div><dt>Ressonância somada</dt><dd>${fmtI(st.sum)}</dd></div><div><dt>Média</dt><dd>${fmtI(st.avg)}</dd></div></dl>
        ${Object.keys(bySrv).length > 1 ? `<p class="small muted it-ally-srv">Interserver: ${Object.entries(bySrv).map(([sid, n]) => `${intSrvTag(Number(sid))} ${n}`).join(' ')}</p>` : ''}
        <ul class="it-ally-list">${clans.map((c) => {
          const s = intStats(c.chars);
          return `<li${intIsUs(c) ? ' class="it-us-row"' : ''}>${intSrvTag(c.sid)} ${c.missing ? `<span class="it-clan"><b>${esc(intAlias(c.sid, c.cid) || c.name)}</b><small>não está nos últimos dumps</small></span>` : `<button type="button" class="it-link" data-it-clan="${esc(c.key)}">${intClanLabel(c, { noAlly: true })}</button>`}
            <span class="it-ally-n">${c.missing ? '' : `${s.n} · média ${fmtI(s.avg)}`}</span>
            <button type="button" class="it-x-btn" data-it-unally="${esc(c.key)}" title="Tirar da aliança" aria-label="Tirar ${esc(intClanText(c.sid, c.cid, c.name))} da aliança">✕</button></li>`;
        }).join('') || '<li class="muted small">Nenhum clã ainda.</li>'}</ul>
        <button type="button" class="btn small" data-it-addclan="${a.id}">+ Adicionar clã</button>
      </article>`;
    });
    return `<section class="it-sec"><div class="it-sec-bar"><p class="muted small">Uma aliança pode ter clãs de servidores diferentes. Cada clã fica em uma aliança só.</p><button type="button" class="btn primary" id="it-newally">+ Nova aliança</button></div>
      ${cards.length ? `<div class="it-allies">${cards.join('')}</div>` : '<div class="card empty">Nenhuma aliança cadastrada. Use <b>+ Nova aliança</b>.</div>'}</section>`;
  }

  // ----- Comparar clãs e alianças -----
  function intEntity(e) {
    if (e.t === 'a') {
      const a = INT_DATA.alliances.find((x) => x.id === e.id);
      if (!a) return null;
      const clans = intAllyClans(a).filter((c) => !c.missing);
      return { ally: true, us: a === intUsAlly(), name: a.name, label: esc(a.name), sub: `aliança · ${clans.length} ${clans.length === 1 ? 'clã' : 'clãs'}`, color: a.color, chars: clans.flatMap((c) => c.chars.map((ch) => ({ ...ch, _clan: c }))), srv: [...new Set(clans.map((c) => intServer(c.sid)?.name))].join(' + '), day: clans.map((c) => c.snap?.captured_on).filter(Boolean).sort().pop() };
    }
    const c = intClan(e.sid, e.cid);
    if (!c) return null;
    return { us: intIsUs(c), name: intClanText(c.sid, c.cid, c.name), label: intClanLabel(c, { noAlly: true, noOld: true }), sub: `clã · ${esc(intServer(c.sid)?.name || '')}${c.old ? ` · ${intOldTag(c)}` : ''}`, color: intAllyOf(c.sid, c.cid)?.color, chars: c.chars, srv: intServer(c.sid)?.name, day: c.snap.captured_on };
  }
  // Comparação: sempre nós x eles. "Nós" é o INFERNUM ou a nossa aliança; "eles", um clã ou aliança qualquer
  function intDefaultCmp() {
    const u = intUs();
    const ours = intUsAlly();
    if (u) {
      const r = intRanked(u.sid); const pos = r.findIndex((x) => x.c === u);
      const rival = r[pos - 1] || r[pos + 1];
      return [{ t: 'c', sid: u.sid, cid: u.cid }, rival ? { t: 'c', sid: rival.c.sid, cid: rival.c.cid } : null];
    }
    if (ours) { const other = intAllyRanked().find((x) => x.a !== ours); return [{ t: 'a', id: ours.id }, other ? { t: 'a', id: other.a.id } : null]; }
    const top = INT_CLANS.map((c) => ({ c, s: intStats(c.chars).sum })).sort((a, b) => b.s - a.s).slice(0, 2).map(({ c }) => ({ t: 'c', sid: c.sid, cid: c.cid }));
    return [top[0] || null, top[1] || null];
  }
  const INT_CMP_ROWS = [
    ['Personagens', (s) => s.n, false], ['Ressonância somada', (s) => s.sum, true], ['Ressonância média', (s) => s.avg, true], ['Ressonância mediana', (s) => s.med, true],
    ['Média dos 10 mais fortes', (s) => s.top10, true], ['Taxa de combate média', (s) => s.combat, true], ['Paragon médio', (s) => s.paragon, true], ['Ativos (7 dias)', (s) => s.active, true, true],
  ];
  // Barras espelhadas: nós à esquerda, eles à direita, em % de cada lado
  function intButterfly(rows, aria, cls = '') {
    const max = Math.max(1, ...rows.flatMap((r) => [r.pu, r.pt]));
    const bar = (p, n, side) => `<span class="it-bf-bar it-bf-${side}"><span style="width:${((100 * p) / max).toFixed(1)}%"></span></span><span class="it-bf-v it-bf-v-${side}">${Math.round(p)}%<small>${fmtNum(n)}</small></span>`;
    return `<div class="it-bf ${cls}" role="img" aria-label="${esc(aria)}">${rows.map((r) => `<div class="it-bf-row">${bar(r.pu, r.nu, 'us')}<span class="it-bf-label">${r.label}</span>${bar(r.pt, r.nt, 'them')}</div>`).join('')}</div>`;
  }
  // Curva de força: Ressonância do 1º ao 50º de cada lado
  function intDepthChart(us, them) {
    const N = 50; const W = 560; const H = 200; const L = 46; const R = 10; const T = 12; const Bm = 26;
    const top = (x) => x.chars.map((c) => Number(c.resonance) || 0).filter((n) => n > 0).sort((a, b) => b - a).slice(0, N);
    const a = top(us); const b = top(them);
    const all = [...a, ...b]; if (!all.length) return '';
    const hi = Math.max(...all); const lo = Math.min(...all) * 0.9;
    const x = (i) => L + (i * (W - L - R)) / (N - 1);
    const y = (v) => T + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - T - Bm);
    const path = (v) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(n).toFixed(1)}`).join('');
    const ticks = [hi, (hi + lo) / 2, lo];
    return `<svg class="it-depth" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Ressonância do 1º ao ${N}º: ${us.name} começa em ${fmtI(a[0])} e termina em ${fmtI(a[a.length - 1])}; ${them.name} começa em ${fmtI(b[0])} e termina em ${fmtI(b[b.length - 1])}`)}">
      ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="axis" x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${fmtI(v)}</text>`).join('')}
      ${[1, 10, 20, 30, 40, 50].map((r) => `<text class="axis" x="${x(r - 1).toFixed(1)}" y="${H - 8}" text-anchor="middle">${r}º</text>`).join('')}
      <path class="ln them" d="${path(b)}"/><path class="ln us" d="${path(a)}"/></svg>`;
  }
  function intTabCompare() {
    if (!INT.cmp || INT.cmp.length !== 2) INT.cmp = intDefaultCmp();
    const [ue, te] = INT.cmp;
    const us = ue && intEntity(ue); const them = te && intEntity(te);
    const u = intUs(); const ours = intUsAlly();
    // Lado A é "nós" quando é o INFERNUM ou a nossa aliança; senão, a comparação é entre dois terceiros
    const isUsC = !!(ue?.t === 'c' && u && ue.sid === u.sid && ue.cid === u.cid);
    const isUsA = !!(ue?.t === 'a' && ours && ue.id === ours.id);
    const mine = isUsC || isUsA;
    const W = mine ? ['Nós', 'Eles'] : ['Lado A', 'Lado B'];
    // Atalho: colocar o INFERNUM ou a nossa aliança no lado A
    const usSeg = u ? `<div class="rv-seg" role="group" aria-label="Colocar nós no lado A">${[['c', esc(u.name), isUsC], ...(ours ? [['a', esc(ours.name), isUsA]] : [])].map(([t, l, on]) => `<button type="button" data-it-cmpus="${t}" aria-pressed="${on}">${l}</button>`).join('')}</div>` : '';
    const picker = (i) => `<div class="it-pick"><label class="it-search"><span class="sr">Trocar o ${W[i]}</span><input type="search" data-it-cmpq="${i}" placeholder="Trocar: buscar clã ou aliança" autocomplete="off" value="${INT.cmpqi === i ? esc(INT.cmpq) : ''}"></label><div class="it-pick-list" data-it-picklist="${i}" hidden></div></div>`;
    const side = (x, who, i) => `<div class="it-side it-side-${who}"><span class="it-side-who">${W[i]}</span>${x ? `<span class="it-side-name">${x.label}</span><small>${x.sub}${x.ally && x.srv ? ` · ${esc(x.srv)}` : ''}</small>` : '<span class="muted">Escolha um clã ou aliança</span>'}${picker(i)}</div>`;
    const swap = `<button type="button" class="btn small it-vs-swap" data-it-cmpswap title="Inverter os lados">Inverter</button>`;
    const top = `<div class="it-vs">${side(us, 'us', 0)}${swap}${side(them, 'them', 1)}</div>
      <div class="it-tools">${usSeg}${us && them ? intCopyBtn('it-copy-cmp') : ''}</div>`;
    if (!us || !them) return `<section class="it-sec">${top}<div class="card empty">Escolha um clã ou uma aliança em cada lado para comparar.</div></section>`;
    const su = intStats(us.chars, us.day); const st = intStats(them.chars, them.day);
    const pct = (v) => (v == null ? '—' : `${Math.round(v)}%`);
    // Diferença do nosso lado para o deles (positivo = estamos à frente)
    const diff = (get, isPct) => { const a = get(su); const b = get(st); if (a == null || b == null) return null; return isPct ? a - b : b ? (100 * (a - b)) / b : null; };
    const diffTxt = (d, isPct) => { if (d == null) return '—'; const r = Math.round(d); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}${isPct ? ' p.p.' : '%'}`; };
    const aheadTitle = mine ? 'Onde estamos à frente ou atrás' : 'Onde o lado A está à frente ou atrás';
    const table = `<table class="it-table it-cmp2"><thead><tr><th scope="col"><span class="sr">Métrica</span></th><th scope="col" class="num it-c-us">${W[0]}</th><th scope="col" class="num it-c-them">${W[1]}</th><th scope="col" class="num">Diferença</th></tr></thead><tbody>
      ${INT_CMP_ROWS.map(([label, get, hi, isPct]) => { const d = diff(get, isPct); const tone = !hi || d == null || Math.round(d) === 0 ? '' : d > 0 ? 'it-pos' : 'it-neg';
        return `<tr><th scope="row">${label}</th><td class="num">${isPct ? pct(get(su)) : fmtI(get(su))}</td><td class="num">${isPct ? pct(get(st)) : fmtI(get(st))}</td><td class="num"><b class="${tone}">${diffTxt(d, isPct)}</b></td></tr>`; }).join('')}
      </tbody></table><p class="muted small it-cmp-note">${mine ? 'Diferença do nosso lado para o deles: verde onde estamos à frente, vermelho onde estamos atrás.' : 'Diferença do lado A para o lado B: verde onde o lado A está à frente, vermelho onde está atrás.'} Ativos em pontos percentuais.</p>`;
    // Onde estamos à frente ou atrás: barras divergentes por métrica
    const dRows = INT_CMP_ROWS.filter(([, , hi]) => hi).map(([label, get, , isPct]) => ({ label, d: diff(get, isPct), isPct })).filter((r) => r.d != null);
    const dMax = Math.max(5, ...dRows.map((r) => Math.abs(r.d)));
    const ahead = `<div class="it-div" role="img" aria-label="${esc(dRows.map((r) => `${r.label}: ${diffTxt(r.d, r.isPct)}`).join('; '))}">${dRows.map((r) => { const w = Math.min(50, (50 * Math.abs(r.d)) / dMax);
      return `<div class="it-div-row"><span class="it-div-label">${r.label}</span><span class="it-div-track"><span class="it-div-fill ${r.d >= 0 ? 'pos' : 'neg'}" style="${r.d >= 0 ? 'left:50%' : `left:${50 - w}%`};width:${w}%"></span></span><span class="it-div-v ${Math.round(r.d) > 0 ? 'it-pos' : Math.round(r.d) < 0 ? 'it-neg' : ''}">${diffTxt(r.d, r.isPct)}</span></div>`; }).join('')}</div>`;
    const bands = intButterfly(INT_BANDS.map(([, , label], i) => ({ label: esc(label), nu: su.bands[i], nt: st.bands[i], pu: su.resN ? (100 * su.bands[i]) / su.resN : 0, pt: st.resN ? (100 * st.bands[i]) / st.resN : 0 })).filter((r) => r.nu || r.nt), 'Faixas de Ressonância, em % de cada lado');
    const classes = intButterfly(Object.keys(GAME_CLASS).map((code) => ({ label: intClsName(code), nu: su.classes[code] || 0, nt: st.classes[code] || 0, pu: su.n ? (100 * (su.classes[code] || 0)) / su.n : 0, pt: st.n ? (100 * (st.classes[code] || 0)) / st.n : 0 })), 'Classes, em % de cada lado', 'wide');
    const legend = `<p class="it-legend small"><span class="it-lg us"></span>${us.label} <span class="it-lg them"></span>${them.label}</p>`;
    const tops = `<div class="it-tops">${[[us, 'us'], [them, 'them']].map(([x, who]) => {
      const list = x.chars.filter((c) => c.resonance).sort((a, b) => b.resonance - a.resonance).slice(0, 10);
      return `<section class="card it-top it-top-${who}"><h3>${x.label}</h3><ol>${list.map((c) => `<li><span>${intClsTag(c.class)} ${esc(c.name)}${x.ally && c._clan ? ` <small class="muted">${esc(intClanText(c._clan.sid, c._clan.cid, c._clan.name))}</small>` : ''}</span><span class="it-top-n">${fmtI(c.resonance)}</span></li>`).join('')}</ol></section>`;
    }).join('')}</div>`;
    INT_COPY.cmp = () => {
      const L = [`**${us.name} x ${them.name}**`];
      INT_CMP_ROWS.forEach(([label, get, , isPct]) => L.push(`${label}: ${isPct ? pct(get(su)) : fmtI(get(su))} x ${isPct ? pct(get(st)) : fmtI(get(st))} (${diffTxt(diff(get, isPct), isPct)})`));
      return L.join('\n');
    };
    return `<section class="it-sec">${top}</section>
      <div class="it-cmp-grid">
        <section class="it-sec">${table}</section>
        <section class="it-sec card it-chart"><h2>${aheadTitle}</h2>${ahead}</section>
      </div>
      <div class="it-cmp-grid it-cmp-grid-even">
        <section class="it-sec card it-chart"><h2>Faixas de Ressonância</h2>${legend}${bands}</section>
        <section class="it-sec card it-chart"><h2>Força do 1º ao 50º</h2>${legend}${intDepthChart(us, them)}<p class="muted small">Ressonância de cada posição, do mais forte para o 50º. Mostra quem tem mais gente forte, não só a média.</p></section>
      </div>
      <section class="it-sec card it-chart"><h2>Classes</h2>${legend}${classes}</section>
      <section class="it-sec"><h2>Os 10 mais fortes de cada lado</h2>${tops}</section>`;
  }

  // O jogo mantém o ID do personagem quando ele muda de servidor. Só vale ficha com dados (há restos só com o nome)
  const intReal = (c) => !!c && (c.paragon != null || c.resonance != null);
  // Fichas de cada personagem nos outros dumps (de qualquer servidor), da mais antiga para a mais nova
  async function intElsewhere(skip, sinceMs) {
    const snaps = INT_DATA.servers
      .flatMap((sv) => intSnaps(sv.id).filter((s) => !skip.includes(s.id) && Date.parse(s.captured_on) >= sinceMs))
      .sort((a, b) => a.captured_on.localeCompare(b.captured_on) || a.id - b.id);
    const lists = await Promise.all(snaps.map((s) => intChars(s.id)));
    const by = new Map();
    snaps.forEach((s, i) => lists[i].forEach((c) => { if (intReal(c)) by.set(c.char_key, [...(by.get(c.char_key) || []), { s, c }]); }));
    return by;
  }

  // ----- Movimentações entre dois dumps de um servidor (com quem veio de outro servidor ou foi para outro) -----
  async function intTabMoves() {
    const servers = INT_DATA.servers.filter((s) => intSnaps(s.id).length);
    if (!servers.some((s) => s.id === INT.mvServer)) { const u = intUs(); INT.mvServer = (u && intSnaps(u.sid).length > 1 ? servers.find((s) => s.id === u.sid) : null)?.id || (servers.find((s) => intSnaps(s.id).length > 1) || servers[0])?.id || 0; }
    const snaps = intSnaps(INT.mvServer);
    const seg = `<div class="rv-seg" role="group" aria-label="Servidor">${servers.map((s) => `<button type="button" data-it-seg="mvServer" data-v="${s.id}" aria-pressed="${INT.mvServer === s.id}">${esc(s.name)}</button>`).join('')}</div>`;
    if (snaps.length < 2) {
      return `<section class="it-sec"><div class="it-tools">${seg}</div><div class="card empty">Para ver quem trocou de clã, este servidor precisa de pelo menos dois dumps importados. Hoje ele tem ${snaps.length}.</div></section>`;
    }
    if (!snaps.some((s) => s.id === INT.to)) INT.to = snaps[snaps.length - 1].id;
    const toIdx = snaps.findIndex((s) => s.id === INT.to);
    if (!snaps.some((s) => s.id === INT.from) || INT.from === INT.to) INT.from = snaps[toIdx - 1]?.id || snaps[toIdx + 1]?.id;
    const sid = INT.mvServer;
    const day0 = snaps.find((s) => s.id === INT.from).captured_on; const day1 = snaps.find((s) => s.id === INT.to).captured_on;
    const [A, B, away] = await Promise.all([intChars(INT.from), intChars(INT.to),
      day0 <= day1 ? intElsewhere([INT.from, INT.to], Date.parse(day0) - INT_KEEP_DAYS * 86400000) : new Map()]);
    const seenMs = (c) => Date.parse(c.last_seen || '') || 0;
    const fromOther = (x) => (x && x.s.server_id !== sid ? x : null); // se a ficha mais próxima é deste servidor, não migrou
    // De onde veio: a última ficha fora destes dois dumps, vista antes desta
    const cameFrom = (b) => fromOther((away.get(b.char_key) || []).filter((x) => x.s.captured_on <= day1 && seenMs(x.c) <= seenMs(b)).pop());
    // Para onde foi: a primeira ficha fora destes dois dumps, vista depois desta
    const wentTo = (a) => fromOther((away.get(a.char_key) || []).find((x) => x.s.captured_on >= day0 && seenMs(x.c) >= seenMs(a)));
    const mapA = new Map(A.map((c) => [c.char_key, c]));
    const mapB = new Map(B.map((c) => [c.char_key, c]));
    // Clã que só está num dos dumps não foi lido no outro: os membros dele não entraram nem sumiram de verdade
    const clansA = new Set(A.map((c) => c.clan_id)); const clansB = new Set(B.map((c) => c.clan_id));
    const moves = [];
    const otherSid = {}; // clãs de outro servidor que aparecem nestas movimentações
    const push = (a, b) => {
      if ((a.clan_id || null) === (b.clan_id || null)) return;
      moves.push({ type: a.clan_id && b.clan_id ? 'switch' : a.clan_id ? 'out' : 'in', a, b });
    };
    const far = (x) => { if (x.c.clan_id) otherSid[x.c.clan_id] = x.s.server_id; return { ...x.c, _sid: x.s.server_id }; };
    const left = new Set(); // já contados como saída para outro servidor
    A.forEach((a) => {
      if (!intReal(a) || intReal(mapB.get(a.char_key))) return;
      const x = wentTo(a);
      if (x) { left.add(a.char_key); push(a, far(x)); }
    });
    B.forEach((b) => {
      if (left.has(b.char_key)) return;
      const a = mapA.get(b.char_key);
      if (intReal(b) && !intReal(a)) { const x = cameFrom(b); if (x) { push(far(x), b); return; } }
      if (!a) { if (b.clan_id && clansA.has(b.clan_id)) moves.push({ type: 'in', a: null, b }); return; }
      push(a, b);
    });
    A.forEach((a) => { if (!left.has(a.char_key) && !mapB.has(a.char_key) && a.clan_id && clansB.has(a.clan_id)) moves.push({ type: 'gone', a, b: null }); });
    const sidOf = (cid) => otherSid[cid] || sid;
    const usC = intUs();
    const usAlly = intUsAlly();
    if (INT.mvAlly === 'us' && !(usC && usC.sid === sid)) INT.mvAlly = '';
    const allyIds = INT.mvAlly === 'us' ? new Set(usC && usC.sid === sid ? [usC.cid] : [])
      : INT.mvAlly ? new Set(INT_DATA.allianceClans.filter((l) => l.alliance_id === Number(INT.mvAlly)).map((l) => l.clan_id)) : null;
    const isUsCid = (cid) => !!usC && usC.sid === sidOf(cid) && usC.cid === cid;
    const isOurSide = (cid) => isUsCid(cid) || (!!usAlly && intAllyOf(sidOf(cid), cid)?.id === usAlly.id);
    const touches = (m) => !allyIds || allyIds.has(m.a?.clan_id) || allyIds.has(m.b?.clan_id);
    const q = simp(INT.mvQ);
    const hit = (m) => !q || [m.a?.name, m.b?.name, m.a?.clan_name, m.b?.clan_name, intAlias(sidOf(m.a?.clan_id), m.a?.clan_id), intAlias(sidOf(m.b?.clan_id), m.b?.clan_id)].some((t) => simp(t).includes(q));
    const scoped = moves.filter((m) => touches(m) && hit(m));
    const cnt = (t) => scoped.filter((m) => m.type === t).length;
    // Pontas de um fluxo: clã, sem clã, novo no dump ou fora do dump
    const NEW = '∅novo'; const GONE = '∅fora'; const NONE = '∅sem';
    const fromKey = (m) => (m.a ? m.a.clan_id || NONE : NEW);
    const toKey = (m) => (m.b ? m.b.clan_id || NONE : GONE);
    const dumpMove = (m) => !m.a || !m.b; // entrou ou sumiu do dump
    const allyKey = (k) => (k === NEW || k === GONE || k === NONE ? k : `a${intAllyOf(sidOf(k), k)?.id || 0}`);
    const pairOf = (m) => (INT.mvLevel === 'alianca' ? `${allyKey(fromKey(m))}>${allyKey(toKey(m))}` : `${fromKey(m)}>${toKey(m)}`);
    if (INT.mvPair && !scoped.some((m) => pairOf(m) === INT.mvPair)) INT.mvPair = '';
    const shown = scoped.filter((m) => (INT.mvType === 'all' || m.type === INT.mvType) && (!INT.mvPair || pairOf(m) === INT.mvPair)).sort((x, y) => ((y.b || y.a).resonance || 0) - ((x.b || x.a).resonance || 0));
    const nameOfKey = {};
    moves.forEach((m) => { if (m.a?.clan_id) nameOfKey[m.a.clan_id] = m.a.clan_name; if (m.b?.clan_id) nameOfKey[m.b.clan_id] = m.b.clan_name; });
    const clanCell = (cid, name) => {
      if (!cid) return '<span class="muted">sem clã</span>';
      const csid = sidOf(cid); const al = intAllyOf(csid, cid); const alias = intAlias(csid, cid);
      return `<span class="it-clan${isUsCid(cid) ? ' it-us' : ''}"><i class="it-dot${al ? '' : ' none'}" style="--a:${esc(al?.color || 'transparent')}"${al ? ` title="${esc(al.name)}"` : ''}></i><b>${esc(alias || name || '?')}</b>${alias ? `<small>${esc(name || '')}</small>` : ''}${otherSid[cid] ? intSrvTag(otherSid[cid]) : ''}</span>`;
    };
    const placeCell = (c) => (c.clan_id || !c._sid ? clanCell(c.clan_id, c.clan_name) : `<span class="it-clan"><span class="muted">sem clã</span>${intSrvTag(c._sid)}</span>`);
    const muteCell = (t) => `<span class="it-clan"><i class="it-dot none"></i><span class="muted">${t}</span></span>`;
    const keyCell = (k) => (k === NEW ? muteCell('novo no dump') : k === GONE ? muteCell('fora do dump') : k === NONE ? muteCell('sem clã') : clanCell(k, nameOfKey[k]));
    const allyCell = (k) => {
      if (k === NEW || k === GONE || k === NONE) return keyCell(k);
      const al = INT_DATA.alliances.find((a) => `a${a.id}` === k);
      return al ? `<span class="it-clan${al === usAlly ? ' it-us' : ''}"><i class="it-dot" style="--a:${esc(al.color)}"></i><b>${esc(al.name)}</b></span>` : '<span class="it-clan"><i class="it-dot none"></i><b>Sem aliança</b></span>';
    };
    const keyText = (k) => (k === NEW ? 'novo no dump' : k === GONE ? 'fora do dump' : k === NONE ? 'sem clã' : `${intClanText(sidOf(k), k, nameOfKey[k])}${otherSid[k] ? ` (${intServer(otherSid[k])?.name})` : ''}`);
    const allyText = (k) => (k.startsWith('a') ? INT_DATA.alliances.find((a) => `a${a.id}` === k)?.name || 'Sem aliança' : keyText(k));

    // ----- Fluxos: quantos foram de um clã (ou aliança) para outro -----
    const flowMoves = scoped.filter((m) => INT.mvDump || !dumpMove(m));
    const hiddenDump = scoped.filter(dumpMove).length;
    const groupBy = (keyFn) => {
      const g = new Map();
      flowMoves.forEach((m) => { const k = keyFn(m); const o = g.get(k) || { k, n: 0, sum: 0, m: [] }; o.n++; o.sum += (m.b || m.a).resonance || 0; o.m.push(m); g.set(k, o); });
      return [...g.values()].sort((x, y) => y.n - x.n || y.sum - x.sum);
    };
    const flows = groupBy((m) => `${fromKey(m)}>${toKey(m)}`);
    const tone = (f) => { const [a, b] = f.k.split('>'); return isOurSide(a) && !isOurSide(b) ? 'out' : isOurSide(b) && !isOurSide(a) ? 'in' : ''; };
    const FL = INT.mvAllFlows ? flows.length : 12;
    const maxN = Math.max(1, ...flows.map((f) => f.n));
    const flowList = flows.length ? `<ol class="it-flows">${flows.slice(0, FL).map((f) => {
      const [a, b] = f.k.split('>'); const t = tone(f);
      return `<li><button type="button" class="it-flow ${t ? `it-flow-${t}` : ''}" data-it-pair="${esc(f.k)}" data-lvl="cla" aria-label="${esc(`${keyText(a)} para ${keyText(b)}: ${f.n} ${f.n === 1 ? 'personagem' : 'personagens'}. Ver quem`)}">
        <span class="it-flow-from">${keyCell(a)}</span><span class="it-flow-arrow" aria-hidden="true">→</span><span class="it-flow-to">${keyCell(b)}</span>
        <span class="it-flow-bar" aria-hidden="true"><span style="width:${((100 * f.n) / maxN).toFixed(1)}%"></span></span>
        <span class="it-flow-n"><b>${f.n}</b><small>média ${fmtI(f.sum / f.n)}</small></span></button></li>`;
    }).join('')}</ol>${flows.length > 12 ? `<button type="button" class="btn small ghost it-more" data-it-allflows>${INT.mvAllFlows ? 'Mostrar só os 12 maiores' : `Ver todos os ${flows.length} fluxos`}</button>` : ''}`
      : '<div class="card empty">Nenhuma troca de clã com esses filtros.</div>';
    // Matriz de → para por aliança
    const aFlows = groupBy((m) => `${allyKey(fromKey(m))}>${allyKey(toKey(m))}`);
    const order = (k) => (k === `a${usAlly?.id}` ? 0 : k.startsWith('a') && k !== 'a0' ? 1 : k === 'a0' ? 2 : k === NONE ? 3 : 4);
    const rowsK = [...new Set(aFlows.map((f) => f.k.split('>')[0]))].sort((x, y) => order(x) - order(y) || allyText(x).localeCompare(allyText(y)));
    const colsK = [...new Set(aFlows.map((f) => f.k.split('>')[1]))].sort((x, y) => order(x) - order(y) || allyText(x).localeCompare(allyText(y)));
    const cell = new Map(aFlows.map((f) => [f.k, f]));
    const maxA = Math.max(1, ...aFlows.map((f) => f.n));
    const matrix = aFlows.length ? `<div class="table-scroll"><table class="it-table it-matrix">
      <thead><tr><th scope="col"><span class="sr">Saíram de</span><small class="muted">de ↓ · para →</small></th>${colsK.map((k) => `<th scope="col">${allyCell(k)}</th>`).join('')}<th scope="col" class="num">Saíram</th></tr></thead>
      <tbody>${rowsK.map((r) => `<tr><th scope="row">${allyCell(r)}</th>${colsK.map((c) => { const f = cell.get(`${r}>${c}`); if (!f) return '<td class="it-mx-0"><span aria-hidden="true">·</span></td>'; const same = r === c;
        return `<td class="${same ? 'it-mx-same' : ''}" style="--w:${((100 * f.n) / maxA).toFixed(0)}%"><button type="button" class="it-mx" data-it-pair="${esc(f.k)}" data-lvl="alianca" aria-label="${esc(`${allyText(r)} para ${allyText(c)}: ${f.n}`)}">${f.n}</button></td>`; }).join('')}
        <td class="num">${aFlows.filter((f) => f.k.startsWith(`${r}>`)).reduce((s, f) => s + f.n, 0)}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted small">A diagonal é troca entre clãs da mesma aliança. Toque num número para ver os personagens.</p>` : '<div class="card empty">Nenhuma troca com esses filtros.</div>';
    // Balanço por clã: para onde foram e de onde vieram
    const bal = {};
    const addB = (cid, k, other) => { if (!cid || (allyIds && !allyIds.has(cid))) return; const o = (bal[cid] ||= { cid, in: 0, out: 0, to: {}, from: {} }); if (k === 'in') { o.in++; o.from[other] = (o.from[other] || 0) + 1; } else { o.out++; o.to[other] = (o.to[other] || 0) + 1; } };
    flowMoves.forEach((m) => { if (m.a?.clan_id) addB(m.a.clan_id, 'out', toKey(m)); if (m.b?.clan_id) addB(m.b.clan_id, 'in', fromKey(m)); });
    const balRows = Object.values(bal).sort((x, y) => isUsCid(y.cid) - isUsCid(x.cid) || Math.abs(y.in - y.out) - Math.abs(x.in - x.out) || (y.in + y.out) - (x.in + x.out)).slice(0, INT.mvAllBal ? 999 : 10);
    const topOf = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, n]) => `<span class="it-pill">${esc(keyText(k))} <b>${n}</b></span>`).join('') || '<span class="muted">—</span>';
    const balTable = balRows.length ? `<div class="table-scroll"><table class="it-table it-bal it-cards"><thead><tr><th scope="col">Clã</th><th scope="col" class="num">Chegaram</th><th scope="col" class="num">Saíram</th><th scope="col" class="num">Saldo</th><th scope="col">Foram para</th><th scope="col">Vieram de</th></tr></thead>
      <tbody>${balRows.map((r) => { const d = r.in - r.out; return `<tr${isUsCid(r.cid) ? ' class="it-us-row"' : ''}><th scope="row" class="it-card-head">${clanCell(r.cid, nameOfKey[r.cid])}</th><td class="num" data-l="Chegaram">${r.in}</td><td class="num" data-l="Saíram">${r.out}</td><td class="num" data-l="Saldo"><b class="${d > 0 ? 'it-pos' : d < 0 ? 'it-neg' : ''}">${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}</b></td>
        <td class="it-card-wide" data-l="Foram para"><span class="it-pills">${topOf(r.to)}</span></td><td class="it-card-wide" data-l="Vieram de"><span class="it-pills">${topOf(r.from)}</span></td></tr>`; }).join('')}</tbody></table></div>
      ${Object.keys(bal).length > 10 ? `<button type="button" class="btn small ghost it-more" data-it-allbal>${INT.mvAllBal ? 'Mostrar só 10' : `Ver os ${Object.keys(bal).length} clãs`}</button>` : ''}` : '';

    const fromSnap = snaps.find((s) => s.id === INT.from); const toSnap = snaps.find((s) => s.id === INT.to);
    const snapOpts = (sel, field) => `<select class="inline" data-it-snap="${field}" aria-label="${field === 'from' ? 'Dump anterior' : 'Dump mais novo'}">${snaps.map((s) => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${intDmy(s.captured_on)}</option>`).join('')}</select>`;
    // Clãs lidos só num dos dois dumps, do maior para o menor
    const onlyIn = (list, other) => Object.entries(intByClan(list)).filter(([cid]) => !other.has(cid)).sort((x, y) => y[1].length - x[1].length).map(([cid, l]) => intClanText(sid, cid, l[0].clan_name));
    const names = (l) => `${l.slice(0, 5).map((n) => `<b>${esc(n)}</b>`).join(', ')}${l.length > 5 ? ` e mais ${l.length - 5}` : ''}`;
    const lostC = onlyIn(A, clansB); const newC = onlyIn(B, clansA);
    const part = (l, s) => (l.length ? `${l.length === 1 ? 'Não veio' : 'Não vieram'} no dump de ${intDm(s.captured_on)}: ${names(l)}.` : '');
    const mvNote = lostC.length || newC.length ? `<p class="muted small it-mv-note">${[part(lostC, toSnap), part(newC, fromSnap)].filter(Boolean).join(' ')} ${lostC.length + newC.length === 1 ? 'Os membros desse clã' : 'Os membros desses clãs'} só entram na conta quando dá para ver de onde vieram ou para onde foram.</p>` : '';
    const TYPE = { all: ['Todas'], switch: ['Trocaram de clã'], in: ['Entraram em clã'], out: ['Saíram e ficaram sem clã'], gone: ['Sumiram do dump'] };
    const LIM = 300;
    const days = Math.round((Date.parse(toSnap.captured_on) - Date.parse(fromSnap.captured_on)) / 86400000);
    const period = `${intServer(sid)?.name} · ${intDmy(fromSnap.captured_on)} → ${intDmy(toSnap.captured_on)} (${Math.abs(days)} dias)`;
    INT_COPY.mv = () => {
      const L = [`**Movimentações no ${period}**${INT.mvAlly === 'us' && usC ? ` · só ${usC.name}` : ''}`,
        `${cnt('switch')} trocaram de clã · ${cnt('in')} entraram · ${cnt('out')} saíram e ficaram sem clã · ${cnt('gone')} sumiram do dump`, ''];
      if (INT.mvView === 'lista') {
        shown.slice(0, 20).forEach((m) => { const c = m.b || m.a; L.push(`• ${c.name} (${fmtI(c.resonance)}): ${keyText(fromKey(m))} → ${keyText(toKey(m))}`); });
        if (shown.length > 20) L.push(`…e mais ${shown.length - 20}`);
      } else if (INT.mvLevel === 'alianca') {
        aFlows.filter((f) => { const [a, b] = f.k.split('>'); return a !== b; }).slice(0, 15).forEach((f) => { const [a, b] = f.k.split('>'); L.push(`• ${allyText(a)} → ${allyText(b)}: ${f.n}`); });
      } else {
        flows.slice(0, 15).forEach((f) => { const [a, b] = f.k.split('>'); L.push(`• ${keyText(a)} → ${keyText(b)}: ${f.n} (média ${fmtI(f.sum / f.n)})`); });
      }
      return L.join('\n');
    };
    const pairChip = INT.mvPair ? (() => { const [a, b] = INT.mvPair.split('>'); const lab = INT.mvLevel === 'alianca' ? `${allyText(a)} → ${allyText(b)}` : `${keyText(a)} → ${keyText(b)}`;
      return `<p class="it-pairchip">Só ${esc(lab)} <button type="button" class="btn small ghost" data-it-unpair>Mostrar todos</button></p>`; })() : '';
    const viewSeg = `<div class="rv-seg" role="group" aria-label="Como ver">${[['fluxos', 'Fluxos'], ['lista', 'Personagens']].map(([k, l]) => `<button type="button" data-it-mvview="${k}" aria-pressed="${INT.mvView === k}">${l}</button>`).join('')}</div>`;
    const lvlSeg = `<div class="rv-seg" role="group" aria-label="Agrupar por">${[['cla', 'Por clã'], ['alianca', 'Por aliança']].map(([k, l]) => `<button type="button" data-it-mvlevel="${k}" aria-pressed="${INT.mvLevel === k}">${l}</button>`).join('')}</div>`;
    const dumpToggle = `<label class="it-check small"><input type="checkbox" id="it-mvdump" ${INT.mvDump ? 'checked' : ''}> Incluir quem entrou ou sumiu do dump${hiddenDump && !INT.mvDump ? ` <span class="muted">(${hiddenDump} fora da conta)</span>` : ''}</label>`;
    const listView = `${pairChip}${shown.length ? `<div class="table-scroll"><table class="it-table it-moves it-cards">
        <colgroup><col class="c-name"><col class="c-res"><col class="c-from"><col class="c-arrow"><col class="c-to"></colgroup>
        <thead><tr><th scope="col">Personagem</th><th scope="col" class="num">Ressonância</th><th scope="col">Estava em</th><th scope="col"><span class="sr">para</span></th><th scope="col">Agora em</th></tr></thead>
        <tbody>${shown.slice(0, LIM).map((m) => { const c = m.b || m.a; const renamed = m.a && m.b && m.a.name !== m.b.name; return `<tr class="it-mv-${m.type}">
          <th scope="row" class="it-card-head">${intClsTag(c.class)} <button type="button" class="it-link it-char" data-it-hist="${esc(c.char_key)}">${esc(c.name)}</button>${renamed ? `<small class="muted it-was">antes: ${esc(m.a.name)}</small>` : ''}</th>
          <td class="num" data-l="Ressonância">${intRes(c)}</td><td data-l="Estava em">${m.a ? placeCell(m.a) : '<span class="muted">novo no dump</span>'}</td><td class="it-arrow" aria-hidden="true">→</td>
          <td data-l="Agora em">${m.b ? placeCell(m.b) : '<span class="muted">não aparece no dump novo</span>'}</td></tr>`; }).join('')}</tbody></table></div>
        ${shown.length > LIM ? `<p class="muted small">Mostrando os ${LIM} de maior Ressonância, de ${shown.length}. Use a busca ou os filtros para achar os outros.</p>` : ''}` : '<div class="card empty">Nenhuma movimentação com esses filtros.</div>'}
      <div class="it-sec it-hist-search"><h2>Histórico de um personagem</h2>
        <label class="it-search"><span class="sr">Nome do personagem</span><input type="search" id="it-hist" placeholder="Digite o nome do personagem" value="${esc(INT.hist)}"></label>
        <div id="it-hist-out">${await intHistory(sid)}</div></div>`;
    const flowView = `<div class="it-tools it-flow-tools">${lvlSeg}${dumpToggle}</div>
      ${INT.mvLevel === 'alianca' ? `<section class="it-sec"><h2>De qual aliança para qual</h2>${matrix}</section>`
        : `<section class="it-sec"><h2>Quem foi de qual clã para qual</h2><p class="muted small">Vermelho: saíram do INFERNUM ou da nossa aliança. Verde: chegaram. Toque num fluxo para ver os personagens.</p>${flowList}</section>`}
      ${balTable ? `<section class="it-sec"><h2>Balanço por clã</h2>${balTable}</section>` : ''}`;
    return `<section class="it-sec">
      <div class="it-tools">${seg}<span class="it-range">De ${snapOpts(INT.from, 'from')} para ${snapOpts(INT.to, 'to')}</span>
        <select id="it-mvally" class="inline" aria-label="Filtrar por clã ou aliança"><option value="">Todos os clãs</option>${usC && usC.sid === sid ? `<option value="us" ${INT.mvAlly === 'us' ? 'selected' : ''}>Só entradas e saídas do ${esc(usC.name)}</option>` : ''}${INT_DATA.alliances.map((a) => `<option value="${a.id}" ${String(a.id) === INT.mvAlly ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
        <label class="it-search"><span class="sr">Buscar personagem ou clã</span><input type="search" id="it-mvq" placeholder="Buscar personagem ou clã" value="${esc(INT.mvQ)}"></label></div>
      <div class="it-kpi-row" role="group" aria-label="Tipo de movimentação">
        ${['all', 'switch', 'in', 'out', 'gone'].map((k) => `<button type="button" class="it-kpi it-kpi-${k}" data-it-mvtype="${k}" aria-pressed="${INT.mvType === k}"><b>${k === 'all' ? scoped.length : cnt(k)}</b><small>${TYPE[k][0]}</small></button>`).join('')}
      </div>
      <div class="it-sec-bar">${viewSeg}<p class="muted small">${esc(period)}. O personagem é reconhecido mesmo se trocou de nome ou de servidor.</p>${intCopyBtn('it-copy-mv')}</div>
      ${mvNote}
    </section>
    ${INT.mvView === 'lista' ? `<section class="it-sec">${listView}</section>` : flowView}`;
  }
  async function intHistory(sid) {
    const q = norm(INT.hist);
    if (q.length < 2) return '<p class="muted small">Mostra em qual clã o personagem estava em cada dump deste servidor.</p>';
    const snaps = intSnaps(sid);
    const all = await Promise.all(snaps.map((s) => intChars(s.id)));
    const keys = new Set();
    all.forEach((list) => list.forEach((c) => { if (norm(c.name).includes(q)) keys.add(c.char_key); }));
    if (!keys.size) return '<p class="muted small">Nenhum personagem com esse nome neste servidor.</p>';
    const far = await intHistFar(sid);
    return [...keys].slice(0, 6).map((k) => intHistCard(sid, k, snaps, all, far)).join('');
  }
  // Dumps dos outros servidores: entram no histórico só quando o personagem aparece neles
  const intHistFar = (sid) => Promise.all(INT_DATA.servers.filter((sv) => sv.id !== sid).flatMap((sv) => intSnaps(sv.id)).map(async (s) => ({ s, list: await intChars(s.id) })));
  function intHistCard(sid, k, snaps, all, far) {
    {
      const away = far.map(({ s, list }) => ({ s, c: list.find((x) => x.char_key === k && intReal(x)) })).filter((x) => x.c);
      const steps = [...snaps.map((s, i) => ({ s, c: all[i].find((x) => x.char_key === k) })), ...away]
        .sort((a, b) => a.s.captured_on.localeCompare(b.s.captured_on) || (Date.parse(a.c?.last_seen || '') || 0) - (Date.parse(b.c?.last_seen || '') || 0));
      const last = steps.filter((x) => x.c).slice(-1)[0].c;
      return `<div class="card it-hist"><b>${intClsTag(last.class)} ${esc(last.name)}</b> <span class="muted small">Ressonância ${fmtI(last.resonance)}${last.res_low ? `, mas no dump de ${intDmy(last.res_day)} estava com ${fmtI(last.res_now)}` : ''}</span>
        <ol class="it-steps">${steps.map(({ s, c }) => `<li><small>${intDmy(s.captured_on)}${away.length ? ` · ${esc(intServer(s.server_id)?.name || '')}` : ''}</small>${!c ? '<span class="muted">não aparece</span>' : c.clan_id ? `<b>${esc(intAlias(s.server_id, c.clan_id) || c.clan_name || '?')}</b>${c.name !== last.name ? `<small class="muted">como ${esc(c.name)}</small>` : ''}` : '<span class="muted">sem clã</span>'}</li>`).join('')}</ol></div>`;
    }
  }
  // Histórico de um personagem, aberto ao tocar no nome dele
  async function openIntelHist(sid, key) {
    const snaps = intSnaps(sid);
    const all = await Promise.all(snaps.map((s) => intChars(s.id)));
    openDialog(`<div class="stack"><h2>Histórico no ${esc(intServer(sid)?.name || '')}</h2>
      <p class="muted small" style="margin:0">Em qual clã o personagem estava em cada dump. Ele é reconhecido mesmo se trocou de nome.</p>
      ${intHistCard(sid, key, snaps, all, await intHistFar(sid))}
      <div class="row end"><button type="button" class="btn" id="it-char-full">Perfil</button><button type="button" class="btn ghost" data-close>Fechar</button></div></div>`,
      (d) => $('#it-char-full', d).addEventListener('click', () => openIntelChar(key)));
  }

  // ----- Ligações na ficha e na aba Ligações -----
  async function intReloadLinks() {
    const l = await api.intelLinks();
    INT_SRC.links = l || []; INT_SRC.linksOff = l == null; INT_LINK = null;
  }
  // Opções do "Ligar a…": membros do clã e jogadores das leituras mais recentes
  function intLinkOpts() {
    const L = intLinkAll();
    if (L.opts) return L.opts;
    const dup = {};
    INT_SRC.members.forEach((m) => { const k = norm(m.game_name); dup[k] = (dup[k] || 0) + 1; });
    const m = INT_SRC.members.map((x) => ({ id: x.id, label: dup[norm(x.game_name)] > 1 ? `${x.game_name.trim()} · ${x.alias || x.discord_name || x.id.slice(0, 4)}` : x.game_name.trim() }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
    const r = INT_SRC.scans.flatMap((sc) => (INT_SRC.byScan[sc.id] || []).map((p) => ({ clan: sc.clan_name, name: p.name.trim(), label: `${p.name.trim()} · ${sc.clan_name}` })))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
    return (L.opts = { m, r });
  }
  const intLnBtn = (key, o, status, label, cls = '') => `<button type="button" class="btn small${cls ? ` ${cls}` : ''}" data-ln="${esc(JSON.stringify({ k: key, s: o.source, m: o.member_id || null, c: o.rival_clan || null, n: o.rival_name || null, st: status }))}"${INT_SRC?.linksOff ? ' disabled title="Rode supabase/inteligencia_ligacoes.sql para confirmar ou descartar"' : ''}>${label}</button>`;
  const intSugWhat = (s) => (s.source === 'member' ? `membro <b>${esc(s.m.game_name)}</b>${s.m.alias ? ` <small class="muted">(${esc(s.m.alias)})</small>` : ''}`
    : `<b>${esc(s.rival_name)}</b> da leitura de <b>${esc(s.rival_clan)}</b> <small class="muted">(${intDm(s.sc.scanned_on)})</small>`);
  const intAttrLine = (o) => INT_ATTR.filter(([f]) => o?.[f] != null).map(([f, l]) => `${l} ${fmtI(o[f])}`).join(' · ');
  function intLinkBox(key) {
    if (!INT_SRC) return '<p class="muted small">Não foi possível carregar o perfil dos membros e as leituras de Clãs rivais.</p>';
    const e = intLinkAll().by.get(key) || { member: null, rival: null, sug: [] };
    const how = (x) => (x.how === 'auto' ? 'vinculado pelo nome' : `confirmado por ${esc(x.by || 'staff')}`);
    const mRow = e.member ? `<b>${esc(e.member.m.game_name)}</b>${e.member.m.alias ? ` <small class="muted">(${esc(e.member.m.alias)})</small>` : ''} <small class="muted">· ${how(e.member)}</small>
        ${intLnBtn(key, { source: 'member', member_id: e.member.m.id }, 'rejected', 'Remover', 'ghost')}` : '<span class="muted">Nenhum membro vinculado.</span>';
    const r = e.rival;
    const rRow = r ? `<b>${esc(r.name)}</b> da leitura de <b>${esc(r.clan)}</b>${r.sc ? ` <small class="muted">(${intDmy(r.sc.scanned_on)})</small>` : ''} <small class="muted">· ${how(r)}${r.pl ? '' : ' · não está na leitura mais recente desse clã'}</small>
        ${intLnBtn(key, { source: 'rival', rival_clan: r.clan, rival_name: r.name }, 'rejected', 'Remover', 'ghost')}` : '<span class="muted">Nenhum jogador de leitura vinculado.</span>';
    const sug = e.sug.length ? `<ul class="it-lk-sug">${e.sug.map((s) => `<li><span>Pode ser o ${intSugWhat(s)} <small class="muted">· ${esc(s.why)}</small></span>
        <span class="it-lk-act">${intLnBtn(key, s, 'linked', 'É este', 'primary')}${intLnBtn(key, s, 'rejected', 'Não é', 'ghost')}</span></li>`).join('')}</ul>` : '';
    const opts = intLinkOpts();
    const form = INT_SRC.linksOff ? '<p class="small it-old-note">Para confirmar, descartar ou vincular à mão, o administrador do site precisa rodar o arquivo <code>supabase/inteligencia_ligacoes.sql</code> no banco de dados. Os vínculos pelo nome já funcionam.</p>'
      : `<details class="it-lk-hand"><summary>Vincular à mão</summary><form class="it-lk-form" id="it-ln-form" data-key="${esc(key)}">
        <label><span class="sr">Vincular a</span><select name="src"><option value="member">Membro do clã</option><option value="rival">Jogador de leitura</option></select></label>
        <label class="it-lk-who"><span class="sr">Nome</span><input name="who" list="it-dl-member" placeholder="Vincular a… (digite o nome)" autocomplete="off"></label>
        <button type="submit" class="btn small">Vincular</button>
        <datalist id="it-dl-member">${opts.m.map((o) => `<option value="${esc(o.label)}"></option>`).join('')}</datalist>
        <datalist id="it-dl-rival">${opts.r.map((o) => `<option value="${esc(o.label)}"></option>`).join('')}</datalist>
      </form></details>`;
    return `<div class="it-lk">
      <div class="it-lk-row"><span class="it-lk-k">Membro</span><span class="it-lk-v">${mRow}</span></div>
      <div class="it-lk-row"><span class="it-lk-k">Clãs rivais</span><span class="it-lk-v">${rRow}</span></div>
      ${sug}${form}</div>`;
  }
  // Personagens atuais para escolher num campo: "nome · clã · servidor"
  function intCharOpts() {
    const L = intLinkAll();
    if (L.chars) return L.chars;
    const list = intCurChars().map((x) => { const cl = x.c.clan_id ? intClan(x.sid, x.c.clan_id) : null;
      return { key: x.c.char_key, label: `${x.c.name} · ${cl ? intClanText(x.sid, cl.cid, cl.name) : x.c.clan_name || 'sem clã'} · ${intServer(x.sid)?.name || ''}` }; });
    const n = {};
    list.forEach((o) => { n[o.label] = (n[o.label] || 0) + 1; });
    list.forEach((o) => { if (n[o.label] > 1) o.label += ` · ${o.key.slice(0, 4)}`; });
    return (L.chars = list.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')));
  }
  // Marcar várias sugestões e confirmar (ou descartar) de uma vez
  function intLinkBulkBind() {
    main.querySelectorAll('[data-lnfree]').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = f.who.value.trim();
      const hit = intCharOpts().find((o) => o.label === v) || (() => { const l = intCharOpts().filter((o) => norm(o.label.split(' · ')[0]) === norm(v)); return l.length === 1 ? l[0] : null; })();
      if (!hit) { toast('Escolha um personagem da lista (nome · clã · servidor)'); return; }
      const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      try {
        await api.intelSetLink(hit.key, { source: 'member', member_id: f.dataset.lnfree, status: 'linked' });
        await intReloadLinks();
        toast(`Vinculado a ${hit.label.split(' · ')[0]}`); intRedraw();
      } catch (err) { btn.disabled = false; fail(err); }
    }));
    const picks = () => [...main.querySelectorAll('[data-lnpick]')];
    const sync = () => {
      const n = picks().filter((x) => x.checked).length;
      const all = $('#it-ln-all'); if (all) { all.checked = n > 0 && n === picks().length; all.indeterminate = n > 0 && n < picks().length; }
      main.querySelectorAll('[data-lnbulk]').forEach((b) => { b.disabled = !n; b.textContent = `${b.dataset.lnbulk === 'linked' ? 'Confirmar' : 'Descartar'} ${n ? `${n} ` : ''}marcada${n === 1 ? '' : 's'}`; });
      const t = $('#it-ln-n'); if (t) t.textContent = n ? `${n} ${n === 1 ? 'sugestão marcada' : 'sugestões marcadas'}` : 'Marque as sugestões para confirmar ou descartar várias de uma vez.';
    };
    picks().forEach((x) => x.addEventListener('change', sync));
    $('#it-ln-all')?.addEventListener('change', (e) => { picks().forEach((x) => { x.checked = e.target.checked; }); sync(); });
    main.querySelectorAll('[data-lnbulk]').forEach((b) => b.addEventListener('click', async () => {
      const st = b.dataset.lnbulk;
      const list = picks().filter((x) => x.checked).map((x) => JSON.parse(x.dataset.lnpick));
      // Confirmar: um personagem fica com um membro (e um jogador de leitura) só, e cada um com um personagem só
      const used = new Set(); let skip = 0;
      const go = st === 'linked' ? list.filter((o) => { const a = `${o.k}|${o.s}`; const z = o.s === 'member' ? `m|${o.m}` : `r|${norm(o.c)}|${o.n}`; if (used.has(a) || used.has(z)) { skip++; return false; } used.add(a); used.add(z); return true; }) : list;
      main.querySelectorAll('[data-lnbulk], [data-ln], [data-lnpick], #it-ln-all').forEach((x) => { x.disabled = true; });
      let done = 0;
      try {
        for (const o of go) { await api.intelSetLink(o.k, { source: o.s, member_id: o.m, rival_clan: o.c, rival_name: o.n, status: st }); done++; }
        await intReloadLinks();
        toast(`${done} ${st === 'linked' ? (done === 1 ? 'vínculo confirmado' : 'vínculos confirmados') : (done === 1 ? 'sugestão descartada' : 'sugestões descartadas')}${skip ? `. ${skip} ficaram de fora por repetir o personagem, o membro ou o jogador` : ''}`);
        intRedraw();
      } catch (err) { if (done) await intReloadLinks().catch(() => {}); fail(err); intRedraw(); }
    }));
  }
  function intLinkBind(root, after) {
    root.querySelectorAll('[data-ln]').forEach((b) => b.addEventListener('click', async () => {
      const o = JSON.parse(b.dataset.ln);
      root.querySelectorAll('[data-ln]').forEach((x) => { x.disabled = true; });
      try {
        await api.intelSetLink(o.k, { source: o.s, member_id: o.m, rival_clan: o.c, rival_name: o.n, status: o.st });
        await intReloadLinks();
        toast(o.st === 'linked' ? 'Vínculo confirmado' : 'Vínculo removido');
        after(o.k);
      } catch (err) { root.querySelectorAll('[data-ln]').forEach((x) => { x.disabled = false; }); fail(err); }
    }));
    const f = $('#it-ln-form', root);
    if (!f) return;
    f.src.addEventListener('change', () => { f.who.setAttribute('list', f.src.value === 'member' ? 'it-dl-member' : 'it-dl-rival'); f.who.value = ''; f.who.focus(); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = f.who.value.trim(); const opts = intLinkOpts();
      const isM = f.src.value === 'member';
      const hit = isM ? opts.m.find((o) => o.label === v) || opts.m.filter((o) => norm(o.label) === norm(v))[0] : opts.r.find((o) => o.label === v);
      if (!hit) { toast(isM ? 'Escolha um membro da lista' : 'Escolha um jogador da lista (nome · clã)'); return; }
      const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      try {
        await api.intelSetLink(f.dataset.key, isM ? { source: 'member', member_id: hit.id, status: 'linked' } : { source: 'rival', rival_clan: hit.clan, rival_name: hit.name, status: 'linked' });
        await intReloadLinks();
        toast('Vínculo feito'); after(f.dataset.key);
      } catch (err) { btn.disabled = false; fail(err); }
    });
  }
  // Aba Ligações: o que ligou sozinho, as sugestões para confirmar e as leituras sem clã correspondente no dump
  function intTabLinks() {
    if (!INT_SRC) return '<section class="it-sec"><div class="card empty">Não foi possível carregar o perfil dos membros e as leituras de Clãs rivais.</div></section>';
    const L = intLinkAll();
    const sug = L.sug.slice().sort((a, b) => (a.source === b.source ? 0 : a.source === 'member' ? -1 : 1) || a.x.c.name.localeCompare(b.x.c.name, 'pt-BR'));
    const shown = sug.slice(0, INT.lnN);
    const off = INT_SRC.linksOff;
    const bulk = off || !shown.length ? '' : `<div class="it-lk-bulk" id="it-ln-bulk"><span class="small" id="it-ln-n">Marque as sugestões para confirmar ou descartar várias de uma vez.</span>
      <button type="button" class="btn small primary" data-lnbulk="linked" disabled>Confirmar marcadas</button><button type="button" class="btn small ghost" data-lnbulk="rejected" disabled>Descartar marcadas</button></div>`;
    const rTot = L.scans.reduce((s, x) => s + x.n, 0); const rOk = L.scans.reduce((s, x) => s + x.linked, 0);
    const mOk = L.mAuto + L.mConf;
    const kpi = `<dl class="it-kpis it-lk-kpis">
      <div><dt>Membros vinculados</dt><dd>${fmtI(mOk)} <small class="muted">de ${fmtI(INT_SRC.members.length)}</small></dd></div>
      <div><dt>Jogadores das leituras vinculados</dt><dd>${fmtI(rOk)} <small class="muted">de ${fmtI(rTot)}</small></dd></div>
      <div><dt>Sugestões para conferir</dt><dd>${fmtI(sug.length)}</dd></div>
      <div><dt>Confirmadas à mão</dt><dd>${fmtI(INT_SRC.links.filter((l) => l.status === 'linked').length)}</dd></div></dl>`;
    const table = shown.length ? `<div class="table-scroll"><table class="it-table it-cards it-lk-table">
      <thead><tr>${off ? '' : '<th scope="col" class="it-lk-chk"><input type="checkbox" id="it-ln-all" aria-label="Marcar todas as sugestões mostradas"></th>'}<th scope="col">Personagem</th><th scope="col">Pode ser o</th><th scope="col">Por quê</th><th scope="col"><span class="sr">Ações</span></th></tr></thead>
      <tbody>${shown.map((s) => { const c = s.x.c; const sid = s.sid; const cl = c.clan_id ? intClan(sid, c.clan_id) : null; return `<tr>
        ${off ? '' : `<td class="it-lk-chk"><input type="checkbox" data-lnpick="${esc(JSON.stringify({ k: c.char_key, s: s.source, m: s.member_id || null, c: s.rival_clan || null, n: s.rival_name || null }))}" aria-label="Marcar ${esc(c.name)}"></td>`}
        <th scope="row" class="it-card-head">${intClsTag(c.class)} <button type="button" class="it-link it-char" data-it-hist="${esc(c.char_key)}" data-sid="${sid}" title="Ver o histórico">${esc(c.name)}</button> <small class="muted">${cl ? esc(intClanText(sid, cl.cid, cl.name)) : c.clan_name ? esc(c.clan_name) : 'sem clã'} · ${esc(intServer(sid)?.name || '')}</small></th>
        <td class="it-card-wide">${intSugWhat(s)}</td>
        <td data-l="Por quê" class="muted small">${esc(s.why)}</td>
        <td class="it-lk-act">${intLnBtn(c.char_key, s, 'linked', 'É este', 'primary')}${intLnBtn(c.char_key, s, 'rejected', 'Não é', 'ghost')}</td></tr>`; }).join('')}</tbody></table></div>
      ${sug.length > shown.length ? `<div class="row it-rk-more"><button type="button" class="btn" data-it-lnmore>Mostrar mais ${Math.min(50, sug.length - shown.length)}</button></div>` : ''}`
      : '<div class="card empty">Nenhuma sugestão para conferir.</div>';
    // Membros sem personagem achado: escolhe o personagem do dump direto aqui
    const freeM = L.mFree.slice().sort((a, b) => a.game_name.localeCompare(b.game_name, 'pt-BR'));
    const charOpts = freeM.length && !off ? intCharOpts() : [];
    const free = freeM.length ? `<h2>Membros sem personagem achado <small class="muted">(${freeM.length})</small></h2>
      <p class="muted small">Podem ser personagens secundários, nicks bem diferentes do jogo ou quem não veio no dump. Digite o nome do personagem para vincular.</p>
      ${off ? '' : `<datalist id="it-dl-chars">${charOpts.map((o) => `<option value="${esc(o.label)}"></option>`).join('')}</datalist>`}
      <div class="table-scroll"><table class="it-table it-cards it-lk-free">
      <thead><tr><th scope="col">Membro</th><th scope="col">Atributos no perfil</th><th scope="col">Personagem no dump</th></tr></thead>
      <tbody>${freeM.map((m) => `<tr>
        <th scope="row" class="it-card-head">${m.char_class ? classTag(m.char_class) : ''} <b>${esc(m.game_name)}</b>${m.alias ? ` <small class="muted">(${esc(m.alias)})</small>` : ''}</th>
        <td class="it-card-wide small muted">${intAttrLine(m) || 'sem atributos'}</td>
        <td class="it-card-wide">${off ? '<span class="muted small">—</span>' : `<form class="it-lk-form" data-lnfree="${esc(m.id)}"><label class="it-lk-who"><span class="sr">Personagem de ${esc(m.game_name)}</span><input name="who" list="it-dl-chars" placeholder="Nome do personagem…" autocomplete="off"></label><button type="submit" class="btn small">Vincular</button></form>`}</td></tr>`).join('')}</tbody></table></div>` : '';
    const scans = L.scans.length ? `<div class="table-scroll"><table class="it-table it-cards it-lk-scans">
      <thead><tr><th scope="col">Clã da leitura</th><th scope="col">Leitura</th><th scope="col" class="num">Jogadores</th><th scope="col" class="num">Vinculados</th><th scope="col">Clã no dump</th></tr></thead>
      <tbody>${L.scans.slice().sort((a, b) => a.sc.clan_name.localeCompare(b.sc.clan_name, 'pt-BR')).map((x) => `<tr>
        <th scope="row" class="it-card-head">${esc(x.sc.clan_name)}</th>
        <td data-l="Leitura">${intDmy(x.sc.scanned_on)}</td>
        <td class="num" data-l="Jogadores">${fmtI(x.n)}</td>
        <td class="num" data-l="Vinculados">${fmtI(x.linked)}</td>
        <td data-l="Clã no dump" class="it-card-wide">${x.clans.length ? x.clans.map((cl) => `${esc(intClanText(cl.sid, cl.cid, cl.name))} <small class="muted">${esc(intServer(cl.sid)?.name || '')}</small>`).join(', ')
          : `<span class="it-res-low">não achado</span> <small class="muted">Dê ao clã o codinome “${esc(x.sc.clan_name)}” na aba Clãs</small>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Nenhuma leitura de Clãs rivais importada.</p>';
    return `<section class="it-sec">
      <p class="muted small">Os dumps identificam o personagem pelo ID do jogo; o perfil dos membros e as leituras de Clãs rivais só têm o nome. Quando o nome bate no mesmo clã, o vínculo é feito sozinho. Os casos duvidosos aparecem aqui para você confirmar. Com o vínculo, a ficha do personagem mostra Armadura, Perfurar Armadura, Potência e Resistência, valendo o valor mais recente.</p>
      ${INT_SRC.linksOff ? '<p class="small it-old-note">Para confirmar ou descartar sugestões, o administrador do site precisa rodar o arquivo <code>supabase/inteligencia_ligacoes.sql</code> no banco de dados.</p>' : ''}
      ${kpi}
      <div class="it-lk-sugbox"><h2>Sugestões para conferir</h2>${bulk}${table}</div>${free}
      <h2>Leituras de Clãs rivais</h2>
      <p class="muted small">A leitura mais recente de cada clã. Quando o nome do clã na leitura é diferente do nome no jogo, dê a ele um codinome igual ao da leitura na aba Clãs.</p>
      ${scans}</section>`;
  }

  // ----- Ficha completa do personagem: tudo o que os dumps trouxeram + complementos feitos à mão -----
  const INT_EDIT_F = [['resonance', 'Ressonância'], ['paragon', 'Paragon'], ['combat', 'Taxa de combate'], ['armor', 'Armadura'], ['armor_pen', 'Perfurar Armadura'], ['potency', 'Potência'], ['resistance', 'Resistência']];
  const INT_EDIT_LABEL = { ...Object.fromEntries(INT_EDIT_F), note: 'Observação' };
  const intWhen = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às') : '—');
  async function openIntelChar(key, opt = {}) {
    const snaps = INT_DATA.snapshots.filter((s) => s.complete).sort((a, b) => a.captured_on.localeCompare(b.captured_on) || a.id - b.id);
    const lists = await Promise.all(snaps.map((s) => intChars(s.id)));
    const rows = snaps.map((s, i) => ({ s, c: lists[i].find((x) => x.char_key === key && intReal(x)) || lists[i].find((x) => x.char_key === key) })).filter((r) => r.c);
    if (!rows.length) { toast('Personagem não encontrado nos dumps'); return; }
    const last = (rows.filter((r) => intReal(r.c)).slice(-1)[0] || rows.slice(-1)[0]);
    const c = last.c; const sid = last.s.server_id;
    const pvp = rows.filter((r) => r.c.pvp_points != null).slice(-1)[0];
    const ed = (INT_DATA.edits || []).find((e) => e.char_key === key) || null;
    const log = await api.intelCharLog(key).catch(() => []);
    const attrs = intAttrs(key);
    const names = [...new Set(rows.map((r) => r.c.name).filter((n) => n && n !== c.name))];
    const clan = c.clan_id ? intClan(sid, c.clan_id) : null;
    const mark = (from) => (from ? '<small class="it-ed-tag" title="Informado à mão">✎</small> ' : '');
    const val = (v, edited) => `${mark(edited && v != null)}${fmtI(v)}`;
    const item = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
    const resEdited = c.res_src === 'edit';
    const resNote = c.res_low ? `<small class="it-res-low">no dump de ${intDm(c.res_day)}: ${fmtI(c.res_now)}</small>` : '';
    // Atributos: quando todos vêm da mesma fonte e data, a origem aparece uma vez só, embaixo da lista
    const bests = INT_ATTR.map(([f]) => attrs[f].best).filter(Boolean);
    const srcKeys = new Set(bests.filter((b) => b.src !== 'edit').map((b) => `${b.src}|${b.seen || ''}`));
    const oneSrc = srcKeys.size <= 1;
    const one = bests.find((b) => b.src !== 'edit');
    const attrItem = ([f, l]) => { const b = attrs[f].best; if (!b) return item(l, '<span class="muted">—</span>');
      const tip = attrs[f].all.map((o) => `${INT_SRC_NAME[o.src]}: ${fmtI(o.v)}${o.seen ? ` (${intAtDm(o.seen)})` : ''}`).join(' · ');
      const src = b.src === 'edit' || oneSrc ? '' : `<small class="it-src">${b.src === 'member' ? 'perfil' : 'rivais'}${b.seen ? ` · ${intAtDm(b.seen)}` : ''}</small>`;
      return item(l, `${src}${b.src === 'edit' ? mark(true) : ''}<span title="${esc(`Vale o mais recente. ${tip}`)}">${fmtI(b.v)}</span>`); };
    const srcLine = !bests.length ? '<p class="it-cs-src">Sem Armadura, Perfurar Armadura, Potência e Resistência. Vincule a um membro ou a um jogador de Clãs rivais, ou preencha em Editar.</p>'
      : oneSrc && one ? `<p class="it-cs-src">Atributos ${one.src === 'rival' ? 'da' : 'do'} ${INT_SRC_NAME[one.src]}${one.seen ? ` de ${intAtDm(one.seen)}` : ''}${bests.some((b) => b.src === 'edit') ? ' e editados à mão (✎)' : ''}.</p>` : '';
    const summary = `<dl class="it-ch-list">
        ${item('Ressonância', `${resNote}${val(c.resonance, resEdited)}`)}
        ${INT_ATTR.map(attrItem).join('')}
        <hr>
        ${item('Paragon', val(c.paragon, c.par_now == null && ed?.paragon != null))}
        ${item('Taxa de combate', val(c.combat, c.combat_now == null && ed?.combat != null))}
        <hr>
        ${item('Pontos PvP', pvp ? `${intTier(pvp.c.pvp_tier)}<span title="Ranking PvP do dump de ${intDmy(pvp.s.captured_on)}">${fmtI(pvp.c.pvp_points)}</span>` : '<span class="muted">—</span>')}
        ${item('Taxa de vitórias', pvp?.c.pvp_winrate != null ? `${String(pvp.c.pvp_winrate).replace('.', ',')}%` : '<span class="muted">—</span>')}
        ${item('Posição na classe', pvp?.c.pvp_position ? `${pvp.c.pvp_position}º <small class="muted">${esc(INT_CLS_GAME[pvp.c.pvp_class] || '')}</small>` : '<span class="muted">—</span>')}
      </dl>${srcLine}`;
    const many = new Set(rows.map((r) => r.s.server_id)).size > 1;
    const table = `<div class="table-scroll it-dlg-scroll"><table class="it-table it-char-dumps">
      <thead><tr><th scope="col">Dump</th><th scope="col">Nome</th><th scope="col">Clã</th><th scope="col">Classe</th><th scope="col" class="num">Nível</th><th scope="col" class="num">Paragon</th><th scope="col" class="num">Ressonância</th><th scope="col" class="num">Combate</th><th scope="col" class="num">PvP</th><th scope="col">Acesso</th></tr></thead>
      <tbody>${rows.slice().reverse().map(({ s, c: x }) => `<tr><th scope="row">${intDmy(s.captured_on)}${many ? ` <span class="it-srv">${esc(intServer(s.server_id)?.name || '')}</span>` : ''}</th><td>${esc(x.name)}</td>
        <td>${x.clan_id ? esc(intClanText(s.server_id, x.clan_id, x.clan_name)) : '<span class="muted">sem clã</span>'}</td><td>${esc(INT_CLS_GAME[x.class] || '—')}</td>
        <td class="num">${fmtI(x.level)}</td><td class="num">${fmtI(x.par_now)}</td><td class="num">${fmtI(x.res_now)}</td><td class="num">${fmtI(x.combat_now)}</td>
        <td class="num">${x.pvp_points != null ? `${fmtI(x.pvp_points)}<small class="muted"> ${esc(x.pvp_tier || '')}</small>` : '—'}</td><td>${x.last_seen ? intDm(x.last_seen.slice(0, 10)) : '—'}</td></tr>`).join('')}</tbody></table></div>`;
    const dumpOf = { resonance: c.res_now, paragon: c.par_now, combat: c.combat_now };
    const intPh = (f) => { const o = attrs[f].all.find((x) => x.src !== 'edit'); return o ? `${o.src === 'member' ? 'perfil' : 'rivais'}: ${fmtI(o.v)}` : 'não vem no dump'; };
    const form = INT_DATA.editsOff ? '<p class="small it-old-note">Para completar a ficha, o administrador do site precisa rodar o arquivo <code>supabase/inteligencia_fichas.sql</code> no banco de dados.</p>'
      : `<form id="it-char-form" class="it-char-form">
        <div class="it-char-grid">${INT_EDIT_F.map(([f, l]) => `<label><span>${l}</span><input type="number" name="${f}" min="0" step="1" inputmode="numeric" value="${ed?.[f] ?? ''}" placeholder="${f in dumpOf ? (dumpOf[f] != null ? `dump: ${fmtI(dumpOf[f])}` : 'não veio no dump') : intPh(f)}"></label>`).join('')}</div>
        <label class="it-char-note"><span>Observação</span><textarea name="note" rows="2" maxlength="500" placeholder="Ex.: tira as gemas para jogar PvP">${esc(ed?.note || '')}</textarea></label>
        <div class="row end"><button type="submit" class="btn primary">Salvar ficha</button></div>
      </form>`;
    const fmtV = (f, v) => (v == null || v === '' ? 'vazio' : f === 'note' ? `“${esc(String(v))}”` : fmtI(Number(v)));
    const logHtml = log.length ? `<details class="it-char-log"><summary>Histórico de edições (${log.length})</summary><ul>${log.map((l) => `<li><small class="muted">${intWhen(l.changed_at)} · ${esc(l.changed_by_name || 'staff')}</small> ${Object.entries(l.changes || {}).map(([f, [a, b]]) => `${esc(INT_EDIT_LABEL[f] || f)}: ${fmtV(f, a)} → ${fmtV(f, b)}`).join('; ')}</li>`).join('')}</ul></details>` : '';
    const ago = c.last_seen ? intSeen(c.last_seen) : '';
    const seen = ago && ago !== '—' ? ` · último acesso ${/^\d/.test(ago) ? `há ${ago}` : ago} (${intDm(c.last_seen.slice(0, 10))})` : '';
    const view = opt.view || 'main';
    const pane = (id, title, body) => `<section class="it-ch-pane" data-pane="${id}"${view === id ? '' : ' hidden'}>
        <div class="it-ch-pane-head"><h3>${title}</h3><button type="button" class="it-ch-back" data-chview="main">← Voltar à ficha</button></div>${body}</section>`;
    const tool = (id, label, icon) => `<button type="button" class="it-ch-tool" data-chview="${id}" aria-label="${label}" title="${label}" aria-pressed="${view === id}">${icon}</button>`;
    const clsName = INT_CLS_GAME[c.class] || '';
    openDialog(`<div class="it-dlg it-chardlg">
      <header class="it-ch-top">
        <figure class="it-ch-cls">${INT_CLS_IMG[c.class] ? `<img src="img/classes/${INT_CLS_IMG[c.class]}" alt="" width="96" height="96">` : ''}<span class="it-ch-cls-tag">${intClsTag(c.class)}</span><figcaption>${esc(clsName || 'Classe ?')}</figcaption></figure>
        <div class="it-ch-id">
          <h2>${esc(c.name)}</h2>
          <p>${esc(intServer(sid)?.name || '')} · ${clan ? intClanLabel(clan, { noOld: true }) : c.clan_id ? esc(c.clan_name || '?') : 'sem clã'}</p>
          ${seen ? `<p class="muted small">${seen.replace(/^ · /, '').replace(/^./, (x) => x.toUpperCase())}</p>` : ''}
          ${names.length ? `<p class="muted small">Antes: ${names.map(esc).join(', ')}</p>` : ''}
        </div>
        <div class="it-ch-tools">
          ${tool('hist', 'Histórico nos dumps', '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>')}
          ${tool('link', 'Vínculos', '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 20V4M8 4 4 8M8 4l4 4M16 4v16M16 20l-4-4M16 20l4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>')}
          <button type="button" class="btn small it-ch-edit" data-chview="edit" aria-pressed="${view === 'edit'}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg> Editar</button>
        </div>
      </header>
      <section class="it-ch-pane" data-pane="main"${view === 'main' ? '' : ' hidden'}>
        ${summary}
        ${ed?.note ? `<p class="small it-char-obs"><b>Observação:</b> ${esc(ed.note)}</p>` : ''}
      </section>
      ${pane('hist', 'Histórico nos dumps', table)}
      ${pane('link', 'Vínculos', intLinkBox(key))}
      ${pane('edit', 'Editar ficha', `<p class="muted small it-ch-help">O dump não muda; preencha só o que faltar. Paragon e taxa de combate valem quando o dump vem sem eles, e a Ressonância quando o dump traz bem menos (gemas tiradas). Nos quatro atributos vale o valor mais recente.${ed ? ` Última edição: ${esc(ed.updated_by_name || 'staff')}, ${intWhen(ed.updated_at)}.` : ''}</p>${form}${logHtml}`)}
      </div>`, (d) => {
      $('.it-ch-cls img', d)?.addEventListener('error', (e) => { e.currentTarget.remove(); d.querySelector('.it-ch-cls')?.classList.add('no-img'); });
      if (!$('.it-ch-cls img', d)) d.querySelector('.it-ch-cls')?.classList.add('no-img');
      const show = (v) => {
        d.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== v; });
        d.querySelectorAll('.it-ch-tools [data-chview]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.chview === v)));
      };
      d.querySelectorAll('[data-chview]').forEach((b) => b.addEventListener('click', () => {
        const v = b.dataset.chview; show(b.closest('.it-ch-tools') && b.getAttribute('aria-pressed') === 'true' ? 'main' : v);
      }));
      intLinkBind(d, () => { if (INT.tab === 'ligacoes') intRedraw(); openIntelChar(key, { view: 'link' }); });
      $('#it-char-form', d)?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const data = Object.fromEntries([...INT_EDIT_F.map(([f]) => f), 'note'].map((f) => [f, String(fd.get(f) ?? '').trim()]));
        const bad = INT_EDIT_F.find(([f]) => data[f] !== '' && !(/^\d+$/.test(data[f])));
        if (bad) { toast(`${bad[1]}: use só números inteiros`); return; }
        const btn = e.currentTarget.querySelector('[type=submit]'); btn.disabled = true;
        try {
          await api.intelSaveCharEdit(key, data);
          const fresh = await api.intelCharEdit(key);
          INT_DATA.edits = (INT_DATA.edits || []).filter((x) => x.char_key !== key).concat(fresh ? [fresh] : []);
          await intLoadClans();
          toast('Ficha salva'); intRedraw(); openIntelChar(key, { view: 'edit' });
        } catch (err) { btn.disabled = false; fail(err); }
      });
    });
  }

  // ----- Ranking PvP: os rankings por classe do jogo, dos dois servidores, numa lista só -----
  // Imagem de cada classe na ficha (img/classes); sem a imagem, aparece a sigla da classe
  const INT_CLS_IMG = { 1: 'arcanista.webp', 2: 'barbaro.webp', 3: 'monge.webp', 4: 'cacador-de-demonios.webp', 5: 'cruzado.webp', 6: 'necromante.webp', 7: 'cavaleiro-sangrento.webp', 8: 'tempestario.webp', 9: 'druida.webp', 10: 'bruxo.webp' };
  const INT_CLS_GAME = { 1: 'Arcanista', 2: 'Bárbaro', 3: 'Monge', 4: 'Caçador de Demônios', 5: 'Cruzado', 6: 'Necromante', 7: 'Cavaleiro Sangrento', 8: 'Tempestário', 9: 'Druida', 10: 'Bruxo' };
  function intPvpList() {
    const out = [];
    INT_DATA.servers.forEach((sv) => {
      const snap = intLatest(sv.id);
      if (!snap) return;
      (INT_CHARS[snap.id] || []).forEach((c) => { if (c.pvp_points != null && c.pvp_position) out.push({ c, sid: sv.id, snap }); });
    });
    out.sort((a, b) => b.c.pvp_points - a.c.pvp_points || a.c.pvp_position - b.c.pvp_position || (b.c.resonance || 0) - (a.c.resonance || 0));
    out.forEach((x, i) => { x.pos = i + 1; x.clan = x.c.clan_id ? intClan(x.sid, x.c.clan_id) : null; x.ally = x.c.clan_id ? intAllyOf(x.sid, x.c.clan_id) : null; });
    return out;
  }
  // Todas as palavras da busca precisam aparecer em algum lugar: nome, clã, codinome, servidor, aliança ou classe
  function intPvpMatch(x, q) {
    const words = simp(q).split(' ').filter(Boolean);
    if (!words.length) return !norm(q) || norm(x.c.name).includes(norm(q));
    const cls = [x.c.pvp_class, x.c.class].filter(Boolean).flatMap((k) => [INT_CLS_GAME[k], CLASS[GAME_CLASS[k]]?.label]);
    const hay = simp([x.c.name, x.c.clan_name, x.clan?.name, x.c.clan_id ? intAlias(x.sid, x.c.clan_id) : '', x.c.clan_id ? '' : 'sem cla', intServer(x.sid)?.name, x.ally?.name, ...cls].join(' | '));
    const flat = hay.replace(/ /g, '');
    return words.every((w) => hay.includes(w) || flat.includes(w)) || norm(x.c.name).includes(norm(q));
  }
  // Na busca, quem não está no ranking também aparece: dump mais recente de cada servidor e clãs com dados anteriores
  function intPvpOthers(ranked) {
    const seen = new Set(ranked.map((x) => x.c.char_key));
    const out = [];
    const add = (c, sid) => { if (seen.has(c.char_key)) return; seen.add(c.char_key); out.push({ c, sid, clan: c.clan_id ? intClan(sid, c.clan_id) : null, ally: c.clan_id ? intAllyOf(sid, c.clan_id) : null }); };
    INT_DATA.servers.forEach((sv) => { const snap = intLatest(sv.id); if (snap) (INT_CHARS[snap.id] || []).forEach((c) => add(c, sv.id)); });
    INT_CLANS.filter((k) => k.old).forEach((k) => k.chars.forEach((c) => add(c, k.sid)));
    return out.sort((a, b) => (b.c.resonance || 0) - (a.c.resonance || 0));
  }
  const intTier = (t) => (t ? `<span class="it-tier it-tier-${esc(simp(t).split(' ')[0])}">${esc(t)}</span>` : '<span class="muted">—</span>');
  function intTabPvp() {
    const all = intPvpList();
    const dumps = INT_DATA.servers.map((sv) => ({ sv, snap: intLatest(sv.id) })).filter((d) => d.snap && all.some((x) => x.sid === d.sv.id));
    if (!all.length) return '<section class="it-sec"><div class="card empty">Nenhum dump com ranking PvP ainda. Importe a planilha que traz as colunas de PvP na aba Dumps.</div></section>';
    const list = INT.rkQ ? all.filter((x) => intPvpMatch(x, INT.rkQ)) : all;
    const others = INT.rkQ ? intPvpOthers(all).filter((x) => intPvpMatch(x, INT.rkQ)) : [];
    const othersShown = others.slice(0, 50);
    const offRank = others.length ? `<section class="it-sec it-rk-off"><h2>Fora do ranking PvP</h2>
      <p class="muted small">${fmtNum(others.length)} ${others.length === 1 ? 'personagem encontrado' : 'personagens encontrados'} no dump mais recente que não ${others.length === 1 ? 'estava' : 'estavam'} no ranking carregado${others.length > othersShown.length ? `. Mostrando os ${othersShown.length} de maior Ressonância` : ''}.</p>
      <div class="table-scroll"><table class="it-table it-rank it-rank-off it-cards">
        <thead><tr><th scope="col">Personagem</th><th scope="col">Clã</th><th scope="col">Servidor</th><th scope="col">Classe</th><th scope="col" class="num">Ressonância</th><th scope="col">Último acesso</th></tr></thead>
        <tbody>${othersShown.map((x) => { const c = x.c; return `<tr${x.clan && intIsUs(x.clan) ? ' class="it-us-row"' : ''}>
          <th scope="row" class="it-card-head">${intClsTag(c.class)} <button type="button" class="it-link it-char" data-it-hist="${esc(c.char_key)}" data-sid="${x.sid}" title="Ver o histórico">${esc(c.name)}</button> <span class="it-card-srv">${intSrvTag(x.sid)}</span></th>
          <td class="it-card-wide it-rk-clan">${x.clan ? `<button type="button" class="it-link" data-it-clan="${esc(x.clan.key)}">${intClanLabel(x.clan)}</button>` : c.clan_name ? esc(c.clan_name) : '<span class="muted">sem clã</span>'}</td>
          <td class="it-card-hide">${intSrvTag(x.sid)}</td>
          <td data-l="Classe">${esc(INT_CLS_GAME[c.class] || '—')}</td>
          <td class="num" data-l="Ressonância">${intRes(c)}</td>
          <td data-l="Último acesso">${intSeen(c.last_seen)}</td>
        </tr>`; }).join('')}</tbody></table></div></section>` : '';
    const shown = list.slice(0, INT.rkN);
    const srcTxt = dumps.map((d) => `do ${esc(d.sv.name)} (${intDmy(d.snap.captured_on)})`).join(' e ');
    const count = INT.rkQ ? `${fmtNum(list.length)} ${list.length === 1 ? 'personagem encontrado no ranking' : 'personagens encontrados no ranking'}${list.length > shown.length ? `. Mostrando os ${shown.length} primeiros` : ''}.`
      : `Os ${shown.length} primeiros de ${fmtNum(all.length)} personagens no ranking.`;
    return `<section class="it-sec">
      <div class="it-tools">
        <label class="it-search it-rk-search"><span class="sr">Buscar no ranking</span><input type="search" id="it-rkq" placeholder="Buscar por personagem, clã, servidor, aliança ou classe" value="${esc(INT.rkQ)}"></label>
      </div>
      <p class="muted small it-count">${count} ${INT.rkQ ? "A posição é dentro da busca, pela pontuação" : "A posição é pela pontuação"}, juntando o ranking de cada classe dos dumps ${srcTxt}. Entram só os personagens do ranking que foi carregado antes de gerar o dump. A Ressonância é a maior já registrada; a seta mostra quando o dump trouxe bem menos.</p>
      ${shown.length ? `<div class="table-scroll"><table class="it-table it-rank it-cards">
        <thead><tr><th scope="col">Personagem</th><th scope="col">Clã</th><th scope="col">Servidor</th><th scope="col" class="num">Pontos</th><th scope="col">Ranque</th><th scope="col">Na classe</th><th scope="col" class="num">Ressonância</th><th scope="col" class="num">Vitórias</th></tr></thead>
        <tbody>${shown.map((x, i) => { const c = x.c; const other = c.class && c.pvp_class && c.class !== c.pvp_class; return `<tr${x.clan && intIsUs(x.clan) ? ' class="it-us-row"' : ''}>
          <th scope="row" class="it-card-head"><span class="it-rk-pos"${INT.rkQ ? ` title="${x.pos}º no ranking geral"` : ""}>${i + 1}º</span> ${intClsTag(c.pvp_class || c.class)} <button type="button" class="it-link it-char" data-it-hist="${esc(c.char_key)}" data-sid="${x.sid}" title="Ver o histórico">${esc(c.name)}</button> <span class="it-card-srv">${intSrvTag(x.sid)}</span></th>
          <td class="it-card-wide it-rk-clan">${x.clan ? `<button type="button" class="it-link" data-it-clan="${esc(x.clan.key)}">${intClanLabel(x.clan, { noOld: true })}</button>` : c.clan_name ? esc(c.clan_name) : '<span class="muted">sem clã</span>'}</td>
          <td class="it-card-hide">${intSrvTag(x.sid)}</td>
          <td class="num" data-l="Pontos"><b>${fmtI(c.pvp_points)}</b></td>
          <td data-l="Ranque">${intTier(c.pvp_tier)}</td>
          <td data-l="Na classe">${c.pvp_position}º ${esc(INT_CLS_GAME[c.pvp_class] || '')}${other ? ` <small class="muted it-rk-other" title="Hoje joga de ${esc(INT_CLS_GAME[c.class] || '')}">hoje ${esc(INT_CLS_GAME[c.class] || '')}</small>` : ''}</td>
          <td class="num" data-l="Ressonância">${intRes(c)}</td>
          <td class="num" data-l="Vitórias">${c.pvp_winrate == null ? '—' : `${String(Math.round(c.pvp_winrate * 10) / 10).replace('.', ',')}%`}</td>
                  </tr>`; }).join('')}</tbody></table></div>
        ${list.length > shown.length ? `<div class="row it-rk-more"><button type="button" class="btn" data-it-rkmore>Mostrar mais ${Math.min(50, list.length - shown.length)}</button></div>` : ''}`
        : others.length ? '' : '<div class="card empty">Ninguém encontrado com essa busca. Tente o nome do clã, o servidor (Malah, Mega) ou a classe.</div>'}
    </section>${offRank}`;
  }

  // ----- Dumps importados -----
  function intTabSnaps() {
    return `<section class="it-sec"><div class="it-sec-bar"><p class="muted small">Cada dump importado fica guardado com a data. É comparando os dumps que a aba Movimentações descobre quem trocou de clã. Importe a planilha unificada de personagens (.csv ou .xlsx) de um servidor por vez.</p><button type="button" class="btn primary" data-it-import>Importar dump</button></div>
      <div class="it-snaps">${INT_DATA.servers.map((sv) => {
        const list = INT_DATA.snapshots.filter((s) => s.server_id === sv.id).sort((a, b) => b.captured_on.localeCompare(a.captured_on) || b.id - a.id);
        return `<section class="card"><h3>${esc(sv.name)}</h3>${list.length ? `<ul class="it-snap-list">${list.map((s) => `<li>
          <span><b>${intDmy(s.captured_on)}</b> · ${fmtNum(s.chars)} personagens${s.complete ? '' : ' · <span class="it-neg">importação incompleta</span>'}<small class="muted">${esc(s.source || '')}${s.created_at ? ` · importado em ${fmtShortDate(s.created_at)}` : ''}${s.created_by ? ` por ${esc(nameOf(s.created_by))}` : ''}</small></span>
          <button type="button" class="btn small ghost" data-it-delsnap="${s.id}" aria-label="Apagar o dump de ${intDmy(s.captured_on)} do ${esc(sv.name)}">Apagar</button></li>`).join('')}</ul>` : '<p class="muted small">Nenhum dump importado.</p>'}</section>`;
      }).join('')}</div></section>`;
  }

  // Lista dos personagens de um clã
  function openIntelClan(key) {
    const c = INT_CLANS.find((x) => x.key === key);
    if (!c) return;
    const st = intStats(c.chars, c.snap.captured_on);
    const ally = intAllyOf(c.sid, c.cid);
    const list = c.chars.slice().sort((a, b) => (b.resonance || 0) - (a.resonance || 0));
    const idleN = list.filter((x) => (intDaysAgo(x.last_seen) ?? 0) > 30).length;
    openDialog(`<div class="stack it-dlg">
      <h2>${intClanLabel(c, { noAlly: true, noOld: true })}</h2>
      <p class="muted small" style="margin:0">${esc(intServer(c.sid)?.name || '')} · dump de ${intDmy(c.snap.captured_on)}${ally ? ` · aliança <b style="color:${esc(ally.color)}">${esc(ally.name)}</b>` : ''}</p>
      ${c.old ? `<p class="small it-old-note">Este clã não veio no dump mais recente (${intDmy(intLatest(c.sid)?.captured_on)}). Você está vendo os últimos dados conhecidos, de ${intDmy(c.snap.captured_on)}. Quem já apareceu em outro clã não está na lista.</p>` : ''}
      <dl class="it-kpis"><div><dt>Membros</dt><dd>${st.n}</dd></div><div><dt>Ressonância somada</dt><dd>${fmtI(st.sum)}</dd></div><div><dt>Média</dt><dd>${fmtI(st.avg)}</dd></div><div><dt>Ativos (7 dias)</dt><dd>${st.active == null ? '—' : `${Math.round(st.active)}%`}</dd></div></dl>
      <div class="table-scroll it-dlg-scroll"><table class="it-table"><thead><tr><th scope="col">#</th><th scope="col">Personagem</th><th scope="col" class="num">Ressonância</th><th scope="col" class="num">Paragon</th><th scope="col" class="num">Taxa de combate</th><th scope="col">Último acesso</th></tr></thead>
        <tbody>${list.map((x, i) => { const idle = (intDaysAgo(x.last_seen) ?? 0) > 30; return `<tr${idle ? ' class="it-idle"' : ''}><td class="muted">${i + 1}</td><th scope="row">${intClsTag(x.class)} ${esc(x.name)}</th><td class="num">${intRes(x)}</td><td class="num">${fmtI(x.paragon)}</td><td class="num">${fmtI(x.combat)}</td><td class="it-seen">${intSeen(x.last_seen)}${idle ? ' <span class="it-idle-tag">inativo</span>' : ''}</td></tr>`; }).join('')}</tbody></table></div>
      ${idleN ? `<p class="muted small" style="margin:0">${idleN} ${idleN === 1 ? 'personagem está' : 'personagens estão'} há mais de 30 dias sem entrar no jogo.</p>` : ''}
      <div class="row end"><button type="button" class="btn ghost" data-close>Fechar</button></div></div>`);
  }

  function openIntelAlias(key) {
    const c = INT_CLANS.find((x) => x.key === key);
    if (!c) return;
    const cur = intAlias(c.sid, c.cid);
    // Só sugere quando o nome já é quase todo de letras comuns (em ᗪᗩᖇK sobraria só um K)
    const plain = simp(c.name);
    const sug = plain.replace(/ /g, '').length >= Math.max(3, [...c.name.replace(/\s/g, '')].length * 0.6) ? plain.replace(/\b\w/g, (m) => m.toUpperCase()) : '';
    openDialog(`<form id="it-al" class="stack"><h2>Codinome do clã</h2>
      <p class="muted small" style="margin:0">Nome no jogo: <b>${esc(c.name)}</b> · ${esc(intServer(c.sid)?.name || '')}</p>
      <div class="field"><label for="it-al-in">Codinome</label><input id="it-al-in" maxlength="30" value="${esc(cur)}" placeholder="${esc(sug ? `Ex.: ${sug}` : 'Um nome fácil de digitar')}">
      <div class="muted small field-hint">Aparece no lugar do nome do jogo e serve para a busca. Deixe vazio para apagar.</div></div>
      <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Salvar codinome</button></div></form>`, (d) => {
      $('#it-al', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const v = $('#it-al-in', d).value.trim();
        try {
          await api.intelSetClanAlias(c.sid, c.cid, v);
          INT_DATA.aliases = INT_DATA.aliases.filter((a) => !(a.server_id === c.sid && a.clan_id === c.cid));
          if (v) INT_DATA.aliases.push({ server_id: c.sid, clan_id: c.cid, alias: v });
          dlg.close(); toast(v ? `Codinome “${v}” salvo` : 'Codinome apagado'); intRedraw();
        } catch (err) { fail(err); }
      });
    });
  }

  const INT_COLORS = ['#c0392b', '#3f7fd1', '#c9a04a', '#4caf8a', '#a493e0', '#e07b39', '#d16ba5', '#3fc1c9'];
  function openIntelAlly(id) {
    const a = id ? INT_DATA.alliances.find((x) => x.id === id) : null;
    const color = a?.color || INT_COLORS.find((c) => !INT_DATA.alliances.some((x) => x.color === c)) || INT_COLORS[0];
    openDialog(`<form id="it-af" class="stack"><h2>${a ? 'Editar aliança' : 'Nova aliança'}</h2>
      <div class="field"><label for="it-af-name">Nome</label><input id="it-af-name" maxlength="40" required value="${esc(a?.name || '')}"></div>
      <fieldset class="field it-colors"><legend>Cor</legend>${INT_COLORS.map((c) => `<label><input type="radio" name="it-color" value="${c}" ${c === color ? 'checked' : ''}><span style="--a:${c}" title="${c}"></span></label>`).join('')}</fieldset>
      <div class="field"><label for="it-af-note">Observação <span class="muted">(opcional)</span></label><textarea id="it-af-note" maxlength="300" rows="2">${esc(a?.note || '')}</textarea></div>
      <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">${a ? 'Salvar' : 'Criar aliança'}</button></div></form>`, (d) => {
      $('#it-af', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const o = { id: a?.id, name: $('#it-af-name', d).value.trim(), color: $('input[name="it-color"]:checked', d)?.value, note: $('#it-af-note', d).value.trim() };
        try {
          const nid = await api.intelSaveAlliance(o);
          if (a) Object.assign(a, o); else INT_DATA.alliances.push({ ...o, id: nid });
          dlg.close(); toast(a ? 'Aliança salva' : `Aliança “${o.name}” criada`); intRedraw();
        } catch (err) { fail(err); }
      });
    });
  }

  function openIntelAddClan(allyId) {
    const a = INT_DATA.alliances.find((x) => x.id === allyId);
    if (!a) return;
    const draw = (q) => {
      const list = INT_CLANS.filter((c) => intAllyOf(c.sid, c.cid)?.id !== a.id && intMatch(c, q))
        .map((c) => ({ c, s: intStats(c.chars).sum })).sort((x, y) => y.s - x.s).slice(0, 30);
      return list.length ? list.map(({ c, s }) => {
        const other = intAllyOf(c.sid, c.cid);
        return `<li><button type="button" class="it-pick-btn" data-it-pick="${esc(c.key)}">${intSrvTag(c.sid)} ${intClanLabel(c, { noAlly: true })}<small class="muted">${c.chars.length} membros · ${fmtI(s)}${other ? ` · sai de ${esc(other.name)}` : ''}</small></button></li>`;
      }).join('') : '<li class="muted small">Nenhum clã encontrado.</li>';
    };
    openDialog(`<div class="stack"><h2>Adicionar clã a ${esc(a.name)}</h2>
      <label class="it-search"><span class="sr">Buscar clã</span><input type="search" id="it-ac-q" placeholder="Buscar por nome, codinome ou servidor"></label>
      <ul class="it-pick-ul" id="it-ac-list">${draw('')}</ul>
      <div class="row end"><button type="button" class="btn ghost" data-close>Fechar</button></div></div>`, (d) => {
      const bindPick = () => d.querySelectorAll('[data-it-pick]').forEach((b) => b.addEventListener('click', async () => {
        const c = INT_CLANS.find((x) => x.key === b.dataset.itPick);
        try {
          await intSetAlly(c, a.id);
          toast(`${intAlias(c.sid, c.cid) || c.name} entrou em ${a.name}`);
          $('#it-ac-list', d).innerHTML = draw($('#it-ac-q', d).value); bindPick(); intRedraw();
        } catch (err) { fail(err); }
      }));
      $('#it-ac-q', d).addEventListener('input', (e) => { $('#it-ac-list', d).innerHTML = draw(e.target.value); bindPick(); });
      bindPick();
    });
  }

  // Aviso com "Desfazer": devolve o clã para a aliança em que estava
  function intUndoToast(msg, c, prev) {
    toast(msg, false, { label: 'Desfazer', run: async () => {
      try { await intSetAlly(c, prev?.id || null); toast(prev ? `${intClanText(c.sid, c.cid, c.name)} voltou para ${prev.name}` : 'Desfeito'); intRedraw(); } catch (err) { fail(err); }
    } });
  }
  async function intSetAlly(c, allyId) {
    await api.intelSetClanAlliance(c.sid, c.cid, c.name, allyId || null);
    INT_DATA.allianceClans = INT_DATA.allianceClans.filter((l) => !(l.server_id === c.sid && l.clan_id === c.cid));
    if (allyId) INT_DATA.allianceClans.push({ alliance_id: allyId, server_id: c.sid, clan_id: c.cid, clan_name: c.name });
  }

  function intBind() {
    const on = (sel, ev, fn) => main.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, fn));
    on('[data-it-clan]', 'click', (e) => openIntelClan(e.currentTarget.dataset.itClan));
    on('[data-it-alias]', 'click', (e) => openIntelAlias(e.currentTarget.dataset.itAlias));
    on('[data-it-seg]', 'click', (e) => { const b = e.currentTarget; INT[b.dataset.itSeg] = Number(b.dataset.v); intRedraw(); });
    let qt = 0;
    const live = (id, field) => $(id)?.addEventListener('input', (e) => {
      clearTimeout(qt);
      qt = setTimeout(async () => { INT[field] = e.target.value; await intRedraw(); const el = $(id); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 250);
    });
    live('#it-q', 'q'); live('#it-mvq', 'mvQ'); live('#it-hist', 'hist');
    $('#it-ally')?.addEventListener('change', (e) => { INT.ally = e.target.value; intRedraw(); });
    $('#it-mvally')?.addEventListener('change', (e) => { INT.mvAlly = e.target.value; intRedraw(); });
    on('[data-it-snap]', 'change', (e) => { INT[e.currentTarget.dataset.itSnap] = Number(e.currentTarget.value); intRedraw(); });
    on('[data-it-mvtype]', 'click', (e) => { INT.mvType = e.currentTarget.dataset.itMvtype; INT.mvView = 'lista'; intRedraw(); });
    on('[data-it-mvview]', 'click', (e) => { INT.mvView = e.currentTarget.dataset.itMvview; intRedraw(); });
    on('[data-it-mvlevel]', 'click', (e) => { INT.mvLevel = e.currentTarget.dataset.itMvlevel; INT.mvPair = ''; intRedraw(); });
    $('#it-mvdump')?.addEventListener('change', (e) => { INT.mvDump = e.target.checked; intRedraw(); });
    on('[data-it-pair]', 'click', (e) => { const b = e.currentTarget; INT.mvLevel = b.dataset.lvl; INT.mvPair = b.dataset.itPair; INT.mvType = 'all'; INT.mvView = 'lista'; viewIntel(true).then(() => $('.it-pairchip')?.scrollIntoView({ block: 'center' })); });
    on('[data-it-unpair]', 'click', () => { INT.mvPair = ''; intRedraw(); });
    on('[data-it-allflows]', 'click', () => { INT.mvAllFlows = !INT.mvAllFlows; intRedraw(); });
    on('[data-it-allbal]', 'click', () => { INT.mvAllBal = !INT.mvAllBal; intRedraw(); });
    on('[data-it-setally]', 'change', async (e) => {
      const c = INT_CLANS.find((x) => x.key === e.currentTarget.dataset.itSetally);
      const v = Number(e.currentTarget.value) || null;
      const prev = intAllyOf(c.sid, c.cid);
      const nm = intClanText(c.sid, c.cid, c.name);
      try {
        await intSetAlly(c, v);
        intUndoToast(v ? `${nm} agora está em ${INT_DATA.alliances.find((a) => a.id === v)?.name}` : `${nm} saiu de ${prev?.name || 'sua aliança'}`, c, prev);
        intRedraw();
      } catch (err) { fail(err); intRedraw(); }
    });
    $('#it-newally')?.addEventListener('click', () => openIntelAlly(null));
    on('[data-it-editally]', 'click', (e) => openIntelAlly(Number(e.currentTarget.dataset.itEditally)));
    on('[data-it-addclan]', 'click', (e) => openIntelAddClan(Number(e.currentTarget.dataset.itAddclan)));
    on('[data-it-delally]', 'click', async (e) => {
      const a = INT_DATA.alliances.find((x) => x.id === Number(e.currentTarget.dataset.itDelally));
      if (!a || !(await confirmDialog(`Excluir a aliança “${a.name}”? Os clãs dela ficam sem aliança. Os dados dos dumps não mudam.`, 'Excluir aliança'))) return;
      try {
        await api.intelDeleteAlliance(a.id);
        INT_DATA.alliances = INT_DATA.alliances.filter((x) => x.id !== a.id);
        INT_DATA.allianceClans = INT_DATA.allianceClans.filter((l) => l.alliance_id !== a.id);
        if (INT.cmp?.some((x) => x?.t === 'a' && x.id === a.id)) INT.cmp = null;
        toast('Aliança excluída'); intRedraw();
      } catch (err) { fail(err); }
    });
    on('[data-it-unally]', 'click', async (e) => {
      const [sid, ...rest] = e.currentTarget.dataset.itUnally.split(':');
      const cid = rest.join(':');
      const link = INT_DATA.allianceClans.find((l) => l.server_id === Number(sid) && l.clan_id === cid);
      const c = intClan(Number(sid), cid) || { sid: Number(sid), cid, name: link?.clan_name || '' };
      const prev = intAllyOf(c.sid, c.cid);
      try { await intSetAlly(c, null); intUndoToast(`${intClanText(c.sid, c.cid, c.name)} saiu de ${prev?.name || 'sua aliança'}`, c, prev); intRedraw(); } catch (err) { fail(err); }
    });
    on('[data-it-delsnap]', 'click', async (e) => {
      const s = INT_DATA.snapshots.find((x) => x.id === Number(e.currentTarget.dataset.itDelsnap));
      if (!s || !(await confirmDialog(`Apagar o dump de ${intDmy(s.captured_on)} de ${intServer(s.server_id)?.name}? Os ${fmtNum(s.chars)} personagens dele saem das contas. Não dá para desfazer: para voltar, importe a planilha de novo.`, 'Apagar dump'))) return;
      try {
        await api.intelDeleteSnapshot(s.id);
        INT_DATA.snapshots = INT_DATA.snapshots.filter((x) => x.id !== s.id);
        delete INT_CHARS[s.id];
        await intLoadClans(); toast('Dump apagado'); intRedraw();
      } catch (err) { fail(err); }
    });
    // Copiar para o Discord
    $('#it-copy-ov')?.addEventListener('click', () => copy(intOverviewText(), 'Resumo copiado. Cole no Discord.'));
    $('#it-copy-cmp')?.addEventListener('click', () => INT_COPY.cmp && copy(INT_COPY.cmp(), 'Comparação copiada. Cole no Discord.'));
    $('#it-copy-mv')?.addEventListener('click', () => INT_COPY.mv && copy(INT_COPY.mv(), 'Movimentações copiadas. Cole no Discord.'));
    on('[data-it-cmpwith]', 'click', (e) => {
      const u = intUs(); const o = INT_CLANS.find((x) => x.key === e.currentTarget.dataset.itCmpwith);
      if (!u || !o) return;
      INT.cmp = [{ t: 'c', sid: u.sid, cid: u.cid }, { t: 'c', sid: o.sid, cid: o.cid }]; INT.tab = 'comparar';
      viewIntel(true).then(() => scrollTo(0, 0));
    });
    on('[data-it-hist]', 'click', (e) => openIntelHist(Number(e.currentTarget.dataset.sid) || INT.mvServer, e.currentTarget.dataset.itHist));
    $('#it-rkq')?.addEventListener('input', (e) => {
      clearTimeout(qt);
      qt = setTimeout(async () => { INT.rkQ = e.target.value; INT.rkN = 50; await intRedraw(); const el = $('#it-rkq'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 250);
    });
    on('[data-it-rkmore]', 'click', () => { INT.rkN += 50; intRedraw(); });
    on('[data-it-lnmore]', 'click', () => { INT.lnN += 50; intRedraw(); });
    if (INT.tab === 'ligacoes') { intLinkBind(main, () => intRedraw()); intLinkBulkBind(); }
    // Comparar: busca de clãs e alianças
    on('[data-it-cmpus]', 'click', (e) => {
      const u = intUs(); const ours = intUsAlly();
      INT.cmp[0] = e.currentTarget.dataset.itCmpus === 'a' && ours ? { t: 'a', id: ours.id } : { t: 'c', sid: u.sid, cid: u.cid };
      // Aliança contra aliança, clã contra clã: troca o outro lado para algo do mesmo tipo se precisar
      const same = (a, b) => !!(a && b && a.t === b.t && a.id === b.id && a.sid === b.sid && a.cid === b.cid);
      if (INT.cmp[0].t === 'a' && (INT.cmp[1]?.t !== 'a' || same(INT.cmp[0], INT.cmp[1]))) { const o = intAllyRanked().find((x) => x.a !== ours); INT.cmp[1] = o ? { t: 'a', id: o.a.id } : INT.cmp[1]; }
      if (INT.cmp[0].t === 'c' && (INT.cmp[1]?.t !== 'c' || same(INT.cmp[0], INT.cmp[1]))) INT.cmp[1] = intDefaultCmp()[1];
      intRedraw();
    });
    on('[data-it-cmpswap]', 'click', () => { INT.cmp = [INT.cmp[1], INT.cmp[0]]; intRedraw(); });
    document.querySelectorAll('[data-it-cmpq]').forEach((cq) => {
      const side = Number(cq.dataset.itCmpq);
      const list = cq.closest('.it-pick').querySelector('[data-it-picklist]');
      const draw = () => {
        const q = cq.value;
        if (!q.trim()) { list.hidden = true; return; }
        const has = (e) => INT.cmp.some((x) => x && x.t === e.t && x.id === e.id && x.sid === e.sid && x.cid === e.cid);
        const allies = INT_DATA.alliances.filter((a) => simp(a.name).includes(simp(q)) && !has({ t: 'a', id: a.id })).map((a) => ({ e: { t: 'a', id: a.id }, html: `<i class="it-dot" style="--a:${esc(a.color)}"></i><b>${esc(a.name)}</b><small class="muted">aliança</small>` }));
        const clans = INT_CLANS.filter((c) => intMatch(c, q) && !has({ t: 'c', sid: c.sid, cid: c.cid })).slice(0, 8).map((c) => ({ e: { t: 'c', sid: c.sid, cid: c.cid }, html: `${intSrvTag(c.sid)} ${intClanLabel(c)}` }));
        const opts = [...allies, ...clans].slice(0, 10);
        list.innerHTML = opts.length ? opts.map((o, i) => `<button type="button" class="it-pick-btn" data-i="${i}">${o.html}</button>`).join('') : '<p class="muted small">Nada encontrado.</p>';
        list.hidden = false;
        list.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { INT.cmp[side] = opts[Number(b.dataset.i)].e; INT.cmpq = ''; INT.cmpqi = -1; intRedraw(); }));
      };
      cq.addEventListener('input', () => { INT.cmpq = cq.value; INT.cmpqi = side; draw(); });
      cq.addEventListener('keydown', (e) => { if (e.key === 'Escape') { cq.value = ''; INT.cmpq = ''; INT.cmpqi = -1; list.hidden = true; } });
      if (cq.value) { cq.focus(); draw(); }
    });
  }

  // ----- Importar a planilha de personagens de um dump -----
  function intParseCsv(text) {
    const nl = text.indexOf('\n');
    const first = nl < 0 ? text : text.slice(0, nl);
    const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = []; let cell = ''; let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => String(c).trim()));
  }
  async function intParseFile(file) {
    let rows;
    if (/\.xlsx$/i.test(file.name)) {
      const sheets = await readXlsx(file);
      rows = Object.values(sheets).find((r) => r[0] && r[0].map((h) => simp(h)).includes('id personagem')) || [];
    } else rows = intParseCsv((await file.text()).replace(/^﻿/, ''));
    if (!rows.length) throw new Error('Planilha vazia');
    const h = rows[0].map((x) => simp(x));
    const col = (...names) => { for (const n of names) { const i = h.indexOf(n); if (i >= 0) return i; } return -1; };
    const C = { name: col('nome'), id: col('id personagem'), clanId: col('clanid'), clan: col('cla nome', 'cla'), cls: col('classe career'),
      level: col('nivel'), paragon: col('paragon godlv', 'paragon'), res: col('ressonancia'), combat: col('taxa combate attstr', 'attstr'), seen: col('ultimo acesso brasilia', 'ultimo acesso'),
      // PvP (Campo de Batalha): por enquanto só é guardado, para as visões de PvP que virão
      pRank: col('rank'), pRankV: col('rankvalue'), pScore: col('pvpscore'), pCls: col('pvp classe ranking'), pPos: col('pvp posicao'), pPts: col('pvp pontuacao'),
      pTier: col('pvp ranque'), pMin: col('pvp partidas minimo'), pMatch: col('pvp partidas dump', 'pvp partidas'), pWin: col('pvp vitorias'), pUpd: col('pvp atualizado brasilia') };
    const CLS_CODE = { arcanista: 1, barbaro: 2, monge: 3, 'cacador de demonios': 4, cruzado: 5, necromante: 6, 'cavaleiro sangrento': 7, tempestario: 8, druida: 9, bruxo: 10 };
    if (C.name < 0 || C.id < 0) throw new Error('A planilha precisa das colunas “nome” e “id_personagem”. Use a planilha unificada de personagens.');
    const int = (v) => { const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10); return Number.isFinite(n) && n > 0 ? n : null; };
    const at = (r, i) => (i >= 0 ? String(r[i] ?? '').trim() : '');
    const byId = new Map(); let noId = 0; let dups = 0;
    rows.slice(1).forEach((r) => {
      const id = at(r, C.id); const name = at(r, C.name);
      if (!name) return;
      if (!id) { noId++; return; }
      const m = at(r, C.seen).match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
      const cls = int(at(r, C.cls));
      const lvl = int(at(r, C.level));
      const c = { id, name: name.slice(0, 60), clan_id: at(r, C.clanId).slice(0, 40) || null, clan_name: at(r, C.clan).slice(0, 60) || null, class: cls && cls <= 10 ? cls : null,
        level: lvl && lvl <= 100 ? lvl : null, paragon: int(at(r, C.paragon)), resonance: int(at(r, C.res)), combat: int(at(r, C.combat)), last_seen: m ? `${m[1]}T${m[2]}:00-03:00` : null };
      const pu = at(r, C.pUpd).match(/^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}:\d{2})/);
      const win = parseFloat(at(r, C.pWin).replace(',', '.'));
      Object.assign(c, { pvp_rank: int(at(r, C.pRank)), pvp_rank_value: int(at(r, C.pRankV)), pvp_score: int(at(r, C.pScore)), pvp_class: CLS_CODE[simp(at(r, C.pCls))] || null,
        pvp_position: int(at(r, C.pPos)), pvp_points: int(at(r, C.pPts)), pvp_tier: at(r, C.pTier).slice(0, 30) || null, pvp_matches_min: int(at(r, C.pMin)), pvp_matches: int(at(r, C.pMatch)),
        pvp_winrate: Number.isFinite(win) && win >= 0 && win <= 100 ? win : null, pvp_updated: pu ? `${pu[3]}-${pu[2]}-${pu[1]}T${pu[4]}:00-03:00` : null });
      const prev = byId.get(id);
      if (prev) { dups++; if ((c.resonance || 0) <= (prev.resonance || 0)) return; }
      byId.set(id, c);
    });
    // O ID do personagem não sai do navegador: vai só a impressão (SHA-256) dele
    const enc = new TextEncoder();
    const chars = await Promise.all([...byId.values()].map(async ({ id, ...c }) => {
      const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`intel:${id}`)));
      return { char_key: [...d.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(''), ...c };
    }));
    const maxSeen = chars.map((c) => c.last_seen?.slice(0, 10)).filter(Boolean).sort().pop();
    return { chars, noId, dups, guessDay: maxSeen && maxSeen <= localDay() ? maxSeen : localDay() };
  }
  function openIntelImport(file) {
    intParseFile(file).then((p) => {
      if (!p.chars.length) throw new Error('Nenhum personagem com ID na planilha');
      const servers = INT_DATA?.servers || [];
      // Servidor deduzido pelos clãs que a planilha tem em comum com o último dump de cada servidor
      const fileClans = new Set(p.chars.filter((c) => c.clan_id).map((c) => c.clan_id));
      const overlap = servers.map((s) => {
        const known = new Set(INT_CLANS.filter((c) => c.sid === s.id).map((c) => c.cid));
        const hit = [...fileClans].filter((id) => known.has(id)).length;
        return { s, hit, known: known.size, share: fileClans.size ? hit / fileClans.size : 0 };
      }).sort((a, b) => b.share - a.share);
      const bestO = overlap[0];
      const byName = servers.find((s) => norm(file.name).includes(norm(s.name)));
      const guess = bestO && bestO.share >= 0.3 ? bestO.s.id : !servers.length ? 'new' : (byName && !overlap.some((o) => o.known) ? byName.id : '');
      const why = (sid) => {
        const o = overlap.find((x) => x.s.id === sid);
        if (!o || !o.known) return 'Este servidor ainda não tem dump: confira se é o servidor certo.';
        return `${o.hit} dos ${fileClans.size} clãs da planilha já estavam no último dump do ${o.s.name}.`;
      };
      const clans = fileClans.size;
      const noClan = p.chars.filter((c) => !c.clan_id).length;
      // Prévia: os 5 clãs mais fortes da planilha
      const agg = {};
      p.chars.forEach((c) => { if (!c.clan_id) return; const a = (agg[c.clan_id] ||= { name: c.clan_name || '?', n: 0, sum: 0 }); a.n++; a.sum += c.resonance || 0; });
      const top5 = Object.values(agg).sort((a, b) => b.sum - a.sum).slice(0, 5);
      openDialog(`<form id="it-im" class="stack"><h2>Importar dump</h2>
        <p class="muted small" style="margin:0">${esc(file.name)}</p>
        <ul class="plain-list small it-im-sum">
          <li><b>${fmtNum(p.chars.length)}</b> personagens em <b>${clans}</b> ${clans === 1 ? 'clã' : 'clãs'}, ${fmtNum(noClan)} sem clã</li>
          ${p.noId ? `<li class="it-warn">${p.noId} linha${p.noId > 1 ? 's' : ''} sem ID de personagem fica${p.noId > 1 ? 'm' : ''} de fora: sem o ID não dá para acompanhar o personagem entre dumps.</li>` : ''}
          ${p.dups ? `<li>${p.dups} repetido${p.dups > 1 ? 's' : ''}: ficou a versão com mais Ressonância.</li>` : ''}
          <li class="muted">O ID do personagem não é gravado. O site guarda só uma impressão dele, para reconhecer o mesmo personagem no próximo dump.</li>
        </ul>
        ${top5.length ? `<div class="it-im-top"><p class="small" style="margin:0 0 4px">Clãs mais fortes da planilha</p><ol class="small">${top5.map((t) => `<li><b>${esc(t.name)}</b> <span class="muted">${t.n} membros · ${fmtI(t.sum)}</span></li>`).join('')}</ol></div>` : ''}
        <div class="field"><label for="it-im-srv">Servidor</label><select id="it-im-srv" required>${guess === '' ? '<option value="" selected disabled>Escolha o servidor</option>' : ''}${servers.map((s) => `<option value="${s.id}" ${s.id === guess ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="new" ${guess === 'new' ? 'selected' : ''}>+ Novo servidor…</option></select>
          <div class="muted small field-hint" id="it-im-why"></div></div>
        <div class="field" id="it-im-newf" ${guess === 'new' ? '' : 'hidden'}><label for="it-im-new">Nome do novo servidor</label><input id="it-im-new" maxlength="40"></div>
        <div class="field"><label for="it-im-day">Data do dump</label><input type="date" id="it-im-day" value="${p.guessDay}" max="${localDay()}" required>
          <div class="muted small field-hint">Sugerida pelo último acesso mais recente da planilha.</div></div>
        <div class="it-im-check" id="it-im-check" hidden><p class="small it-warn" id="it-im-warn"></p>
          <label class="small it-im-ok"><input type="checkbox" id="it-im-ok"> Conferi: é o servidor certo e o dump está completo</label></div>
        <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="it-im-go">Importar</button></div></form>`, (d) => {
        const go = $('#it-im-go', d);
        const check = () => {
          const v = $('#it-im-srv', d).value; const sid = Number(v); const day = $('#it-im-day', d).value;
          $('#it-im-newf', d).hidden = v !== 'new';
          $('#it-im-why', d).textContent = v && v !== 'new' ? why(sid) : v === 'new' ? 'Um servidor novo começa sem comparação.' : 'Não deu para reconhecer o servidor pelos clãs da planilha.';
          const msgs = [];
          if (v && v !== 'new') {
            if ((INT_DATA?.snapshots || []).some((s) => s.server_id === sid && s.captured_on === day)) msgs.push('Já existe um dump deste servidor nesta data. Se for o mesmo arquivo, apague um dos dois na aba Dumps.');
            const last = intLatest(sid);
            if (last && last.chars) {
              const ch = (100 * (p.chars.length - last.chars)) / last.chars;
              if (Math.abs(ch) > 20) msgs.push(`Este dump tem ${fmtNum(p.chars.length)} personagens; o anterior do ${intServer(sid)?.name}, de ${intDmy(last.captured_on)}, tinha ${fmtNum(last.chars)} (${ch > 0 ? '+' : '−'}${Math.abs(Math.round(ch))}%). Um dump parcial ou do servidor errado bagunça as Movimentações.`);
            }
            const o = overlap.find((x) => x.s.id === sid);
            if (o && o.known && o.share < 0.3) msgs.push(`Só ${o.hit} dos ${clans} clãs da planilha aparecem no ${o.s.name}. Talvez seja outro servidor.`);
          }
          const box = $('#it-im-check', d); box.hidden = !msgs.length;
          $('#it-im-warn', d).textContent = msgs.join(' ');
          if (!msgs.length) $('#it-im-ok', d).checked = false;
          go.disabled = !v || (msgs.length > 0 && !$('#it-im-ok', d).checked);
        };
        $('#it-im-srv', d).addEventListener('change', check);
        $('#it-im-day', d).addEventListener('change', check);
        $('#it-im-ok', d).addEventListener('change', check);
        check();
        $('#it-im', d).addEventListener('submit', async (e) => {
          e.preventDefault();
          if (go.disabled) return;
          go.disabled = true; go.textContent = 'Importando…';
          try {
            let sid = $('#it-im-srv', d).value;
            if (sid === 'new') {
              const n = $('#it-im-new', d).value.trim();
              if (!n) throw new Error('Informe o nome do novo servidor');
              sid = await api.intelAddServer(n);
            }
            const day = $('#it-im-day', d).value;
            await api.intelImport({ server_id: Number(sid), captured_on: day, source: file.name, chars: p.chars },
              (done, total) => { go.textContent = `Enviando ${fmtNum(done)} de ${fmtNum(total)}…`; });
            dlg.close();
            toast(`Dump de ${intDmy(day)} importado: ${fmtNum(p.chars.length)} personagens`);
            INT.tab = 'geral';
            await viewIntel();
          } catch (err) { go.textContent = 'Importar'; check(); fail(err); }
        });
      });
    }).catch(fail);
  }

  async function viewRivals(keepScroll) {
    if (!can('rivals_view')) { location.hash = '#/'; return; }
    // Trocar estatística, atributo ou clã redesenha só a Linha de frente e o dossiê (sem recarregar a página)
    const partial = !!(keepScroll && RIV_DATA && main.querySelector('.rv-page'));
    if (!keepScroll || !RIV_DATA) { loading(); RIV_DATA = await api.rivals().catch(() => null); SERVER_POOL = null; }
    const y = keepScroll ? scrollY : 0;
    const data = RIV_DATA;
    const head = `<header class="pn-head rv-head">
        <div class="pn-title"><span class="pn-seal">${LOCK_ICON}Área restrita · líder e oficiais</span><h1>Clãs rivais</h1></div>
        <div class="pn-actions">
          ${can('panel_view') ? '<a class="btn" href="#/estatisticas">📊 Estatísticas do clã</a>' : ''}
          ${isOfficer() ? '<a class="btn" href="#/inteligencia">🛰️ Inteligência</a>' : ''}
          ${can('rivals_import') ? '<button class="btn primary" id="rv-import">📥 Importar planilha</button><input type="file" id="rv-file" accept=".xlsx" hidden>' : ''}
        </div>
      </header>`;
    const bind = () => {
      $('#rv-import')?.addEventListener('click', () => $('#rv-file').click());
      $('#rv-file')?.addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openScoutImport(f, () => viewRivals()); });
    };
    if (!data) { main.innerHTML = `${head}<div class="card empty">Os clãs rivais ainda não estão ativos. O administrador do site precisa ativá-los no banco de dados (arquivo <code>supabase/clas_rivais.sql</code>).</div>`; bind(); return; }
    if (!data.scans.length) {
      main.innerHTML = `${head}<div class="card empty">Nenhum clã mapeado ainda.${can('rivals_import') ? ' Use <b>📥 Importar planilha</b> para enviar o arquivo .xlsx do Scout (colunas Clã, Nº do clã, Personagem, os 5 atributos e Observação).' : ''}</div>`;
      bind(); return;
    }
    // Clãs: a leitura mais recente de cada um vale para as comparações
    const playersBy = {};
    data.players.forEach((x) => { (playersBy[x.scan_id] ||= []).push(x); });
    const clans = groupClans(data.scans).map((c) => {
      c.scans.sort((a, b) => a.scanned_on.localeCompare(b.scanned_on) || a.id - b.id);
      c.last = c.scans[c.scans.length - 1];
      // Nome: o que mais aparece nas leituras (um erro de leitura isolado não troca o nome); no empate fica o primeiro
      const freq = {};
      c.scans.forEach((x) => { freq[x.clan_name] = (freq[x.clan_name] || 0) + 1; });
      c.name = c.scans.reduce((best, x) => (freq[x.clan_name] > freq[best] ? x.clan_name : best), c.scans[0].clan_name);
      const nfreq = {};
      c.scans.forEach((x) => { if (x.clan_number != null) nfreq[x.clan_number] = (nfreq[x.clan_number] || 0) + 1; });
      c.number = c.scans.reduce((best, x) => (x.clan_number != null && (best == null || nfreq[x.clan_number] > nfreq[best]) ? x.clan_number : best), null);
      c.players = playersBy[c.last.id] || [];
      c.names = new Set(c.scans.map((x) => norm(x.clan_name)));
      c.ids = new Set(c.scans.map((x) => x.id));
      return c;
    });
    const us = { key: '__us', name: 'INFERNUM', us: true, players: activeMembers() };
    const statK = RIV.stat in RIV_STATS ? RIV.stat : 'avg';
    const statLow = RIV_STATS[statK].toLowerCase();
    clans.sort((a, b) => (statOf(b.players, 'resonance', statK) || 0) - (statOf(a.players, 'resonance', statK) || 0));
    const rowsAll = [us, ...clans];
    const fmt0 = (v) => (v == null ? '—' : fmtNum(Math.round(v)));
    const dmyS = (ymd) => ymd.split('-').reverse().join('/');
    const seg = (label) => `<div class="rv-seg" role="group" aria-label="${label}">${Object.entries(RIV_STATS).map(([k, l]) => `<button type="button" data-rv-stat="${k}" aria-pressed="${k === statK}">${l}</button>`).join('')}</div>`;

    // ----- Linha de frente: cada rival contra o INFERNUM, atributo por atributo -----
    const ourStat = Object.fromEntries(ATTRS.map((a) => [a.key, statOf(us.players, a.key, statK)]));
    const FR_SPAN = 0.5; // diferença de 50% enche meia barra
    const dupName = (c) => clans.filter((x) => norm(x.name) === norm(c.name)).length > 1 && c.number;
    const frCell = (a, v) => {
      const ours = ourStat[a.key];
      if (v == null) return '<td class="fr-cell fr-none"><span class="fr-num">—</span></td>';
      const d = ours ? (v - ours) / ours : null;
      const side = d == null || Math.abs(d) < 0.005 ? 'even' : d > 0 ? 'them' : 'us';
      // mapa de calor: a cor diz quem está melhor e a intensidade, por quanto (50% ou mais = cor cheia)
      const heat = side === 'even' ? 0 : 0.1 + Math.min(Math.abs(d) / FR_SPAN, 1) * 0.38;
      const pct = d == null ? '' : side === 'even' ? 'igual' : `${d > 0 ? '+' : '−'}${Math.abs(Math.round(d * 100))}%`;
      const tip = d == null ? `${a.label}: ${fmt0(v)}` : side === 'even' ? `${a.label}: ${fmt0(v)}, igual ao INFERNUM` : `${a.label}: ${fmt0(v)}, ${Math.abs(Math.round(d * 100))}% ${d > 0 ? 'acima' : 'abaixo'} do INFERNUM (${fmt0(ours)})`;
      return `<td class="fr-cell fr-${side}" style="--heat:${heat.toFixed(2)}" title="${esc(tip)}"><span class="fr-num">${fmt0(v)}</span><span class="fr-pct" aria-hidden="true">${pct}</span><span class="sr">${esc(tip)}</span></td>`;
    };
    const leadOf = (r) => ATTRS.filter((a) => { const v = statOf(r.players, a.key, statK); const o = ourStat[a.key]; return v != null && o && (v - o) / o <= -0.005; }).length;
    const pips = (n) => `<span class="fr-pips" aria-hidden="true">${ATTRS.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
    const frontTable = `<div class="table-scroll fr-scroll"><table class="fr-table fr-heat">
      <thead><tr><th class="fr-clan" scope="col">Clã</th><th scope="col" class="fr-lead" title="Em quantos dos 5 atributos o INFERNUM está à frente">Nossa vantagem</th>${ATTRS.map((a) => `<th scope="col" class="fr-attr">${esc(a.label)}</th>`).join('')}</tr></thead>
      <tbody>
        <tr class="fr-ours"><th scope="row" class="fr-clan"><span class="fr-name">🔥 INFERNUM</span><span class="fr-sub">referência · ${us.players.length} membros</span></th><td class="fr-lead"></td>
          ${ATTRS.map((a) => `<td class="fr-cell fr-base"><span class="fr-num">${fmt0(ourStat[a.key])}</span></td>`).join('')}</tr>
        ${clans.map((c) => {
          const n = leadOf(c);
          return `<tr class="${c.key === RIV.clan ? 'fr-sel' : ''}"><th scope="row" class="fr-clan"><button type="button" class="fr-name-btn" data-rv-clan="${esc(c.key)}" title="Abrir o dossiê de ${esc(c.name)}">${esc(c.name)}${dupName(c) ? ` <small>nº ${c.number}</small>` : ''}</button><span class="fr-sub">${dmyS(c.last.scanned_on).slice(0, 5)} · ${c.players.length} jogadores</span></th>
            <td class="fr-lead" title="O INFERNUM está à frente em ${n} de ${ATTRS.length} atributos">${pips(n)}<span class="fr-lead-n">${n} de ${ATTRS.length}</span></td>
            ${ATTRS.map((a) => frCell(a, statOf(c.players, a.key, statK))).join('')}</tr>`;
        }).join('')}
      </tbody></table></div>`;

    // ----- Ressonância por faixa: quantos jogadores de cada clã em cada faixa -----
    const bandTable = `<div class="table-scroll fr-scroll"><table class="bd-table">
      <thead><tr><th scope="col" class="bd-clan">Clã</th>${RIV_BANDS.map(([, , label], i) => `<th scope="col"><i class="bd-sw bd-${i}" aria-hidden="true"></i>${esc(label)}</th>`).join('')}<th scope="col" class="bd-tot">Total</th></tr></thead>
      <tbody>${rowsAll.map((r) => {
        const v = r.players.map((x) => Number(x.resonance)).filter((n) => n > 0);
        return `<tr class="${r.us ? 'bd-us' : ''}"><th scope="row" class="bd-clan">${r.us ? '🔥 INFERNUM' : esc(r.name)}</th>${RIV_BANDS.map(([lo, hi, label]) => {
          const n = v.filter((x) => x >= lo && x < hi).length;
          return `<td class="${n ? '' : 'bd-zero'}" title="${esc(`${label}: ${n} jogador${n === 1 ? '' : 'es'}${v.length ? ` (${Math.round((100 * n) / v.length)}% do clã)` : ''}`)}">${n}</td>`;
        }).join('')}<td class="bd-tot">${v.length}</td></tr>`;
      }).join('')}</tbody></table></div>`;

    // ----- Dossiê do clã -----
    const sel = clans.find((c) => c.key === RIV.clan) || clans[0];
    RIV.clan = sel.key;
    const attr = ATTRS.find((a) => a.key === RIV.attr) || ATTRS.find((a) => a.key === 'resonance');
    const sorted = sel.players.slice().sort((a, b) => (Number(b[attr.key]) || 0) - (Number(a[attr.key]) || 0));
    const top = sorted.filter((x) => Number(x[attr.key]) > 0).slice(0, 10);
    const ourTop = statOf(us.players, attr.key, 'top10');
    const topMax = Math.max(ourTop || 0, ...top.map((x) => Number(x[attr.key]))) * 1.04 || 1;
    const markAt = ourTop ? (100 * ourTop) / topMax : null;
    const over = top.filter((x) => ourTop && Number(x[attr.key]) > ourTop).length;
    const topChart = top.length ? `<ol class="t10">${top.map((x, i) => {
      const v = Number(x[attr.key]);
      return `<li class="${ourTop && v > ourTop ? 't10-over' : ''}" title="${esc(`${x.name}: ${fmtNum(v)}${x.note ? ` (${x.note})` : ''}`)}"><span class="t10-rank">${i + 1}</span><span class="t10-name">${esc(x.name)}</span>
        <span class="t10-track" aria-hidden="true"><i style="width:${(100 * v) / topMax}%"></i>${markAt != null ? `<b class="t10-mark" style="left:${markAt}%"></b>` : ''}</span><span class="t10-val">${fmtNum(v)}</span></li>`;
    }).join('')}</ol>
      <p class="t10-key">${markAt != null ? `<span class="t10-key-mark"></span> Linha dourada: média do Top 10 do INFERNUM em ${esc(attr.label)}, <b>${fmt0(ourTop)}</b>. ${over ? `${over} jogador${over > 1 ? 'es' : ''} de ${esc(sel.name)} ${over > 1 ? 'passam' : 'passa'} dela.` : `Nenhum jogador de ${esc(sel.name)} passa dela.`}` : 'O INFERNUM ainda não tem esse atributo nos perfis.'}</p>`
      : '<p class="muted small">Sem valores nesta leitura.</p>';
    const history = sel.scans.slice().reverse().map((sc, i, arr) => {
      const pl = playersBy[sc.id] || [];
      const prevPl = arr[i + 1] ? playersBy[arr[i + 1].id] || [] : null;
      return `<tr><td>${dmyS(sc.scanned_on)}</td><td class="small">${esc(sc.imported_by || 'INFERNUM')}${sc.imported_by_name ? `<div class="muted">${esc(sc.imported_by_name)}</div>` : ''}</td><td>${pl.length}</td>${ATTRS.map((a) => {
        const v = statOf(pl, a.key, 'avg'); const pv = prevPl ? statOf(prevPl, a.key, 'avg') : null;
        const d = v != null && pv ? (v - pv) / pv : null;
        // rival que cresceu é ruim para nós (cor deles); rival que caiu é bom (nossa cor)
        return `<td>${fmt0(v)}${d != null && Math.abs(d) >= 0.005 ? `<div class="rv-delta ${d > 0 ? 'rv-d-them' : 'rv-d-us'}">${d > 0 ? '▲' : '▼'} ${Math.abs(Math.round(d * 100))}%</div>` : ''}</td>`;
      }).join('')}<td>${can('rivals_import') ? `<button class="btn small ghost rv-del" data-rv-del="${sc.id}" title="Apagar esta leitura" aria-label="Apagar a leitura de ${dmyS(sc.scanned_on)}">🗑</button>` : ''}</td></tr>`;
    }).join('');
    const whenTxt = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    const clanLog = (data.log || []).filter((l) => sel.ids.has(l.scan_id) || sel.names.has(norm(l.clan_name))).slice(0, 20);
    const logHtml = clanLog.length ? `<ul class="plain-list small rv-log">${clanLog.map((l) => `<li>${l.action === 'delete' ? '🗑' : '📥'} <b>${esc(l.actor_name || 'Desconhecido')}</b> <span class="muted">(${esc(l.actor_clan)})</span>
      ${l.action === 'delete' ? '<span class="c-no">apagou</span>' : 'importou'} a leitura de ${l.scanned_on ? dmyS(l.scanned_on) : '—'}${l.players != null ? ` (${l.players} jogadores)` : ''},
      <span class="muted">em ${whenTxt(l.created_at)}</span></li>`).join('')}</ul>`
      : '<div class="muted small">Nenhum registro ainda.</div>';
    const selLead = leadOf(sel);
    const attrTh = (a) => `<th scope="col"><abbr title="${esc(a.label)}">${a.short}</abbr></th>`;
    const detail = `
      <div class="ds-pick">
        ${clans.length >= 8 ? `<input type="search" id="rv-clan-q" class="rv-clan-q" placeholder="Buscar clã entre os ${clans.length} mapeados" aria-label="Buscar clã" value="${esc(RIV.clanQ || '')}" autocomplete="off">` : ''}
        <div class="evo-tabs" role="group" id="rv-clan-tabs" aria-label="Clã do dossiê">${clans.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((c) => `<button type="button" class="evo-tab" data-rv-clan="${esc(c.key)}" data-rv-names="${esc([...c.names].join(' '))}" aria-pressed="${c.key === sel.key}">${esc(c.name)}${dupName(c) ? ` <small>nº ${c.number}</small>` : ''}</button>`).join('')}</div>
      </div>
      <article class="ds">
        <header class="ds-head">
          <div class="ds-id">
            <h3 class="ds-name" tabindex="-1">${esc(sel.name)}</h3>
            <p class="ds-meta">${sel.number != null ? `Clã nº ${sel.number}. ` : ''}${sel.players.length} jogadores na leitura de ${dmyS(sel.last.scanned_on)}${sel.scans.length > 1 ? `, de ${sel.scans.length} leituras` : ''}.</p>
          </div>
          <div class="ds-side-head">
            <div class="ds-verdict">${pips(selLead)}<span>INFERNUM à frente em <b>${selLead} de ${ATTRS.length}</b> atributos <span class="ds-crit">pela ${statLow}</span></span></div>
            <div class="ds-tools">${seg('Comparar o dossiê pela')}<button type="button" class="btn small" data-rv-copy="dossier">📋 Copiar para o Discord</button></div>
          </div>
        </header>
        <div class="ds-grid">
          <div class="ds-top">
            <div class="ds-top-head"><h4>Top 10 em ${esc(attr.label)}</h4>
              <div class="evo-tabs" role="group" aria-label="Atributo do Top 10">${ATTRS.slice().sort((a, b) => (a.key === 'resonance' ? -1 : b.key === 'resonance' ? 1 : 0))
                .map((a) => `<button type="button" class="evo-tab" data-rv-attr="${a.key}" aria-pressed="${a.key === attr.key}">${esc(a.label)}</button>`).join('')}</div></div>
            ${topChart}
          </div>
          <div class="ds-side">
            <h4>Leituras <span class="muted small">· médias de cada leitura</span></h4>
            <div class="table-scroll"><table class="mini-table"><thead><tr><th scope="col">Data</th><th scope="col" title="Clã que importou a leitura">Por</th><th scope="col">Jog.</th>${ATTRS.map((a) => `<th scope="col"><abbr title="Média de ${esc(a.label)}">${a.short}</abbr></th>`).join('')}<th scope="col"><span class="sr">Apagar</span></th></tr></thead><tbody>${history}</tbody></table></div>
            <p class="muted small">As setas comparam com a leitura anterior: <span class="rv-d-them">▲ o rival cresceu</span>, <span class="rv-d-us">▼ o rival caiu</span>. As leituras são compartilhadas com a FOR HONOR.</p>
            <details class="ds-more"><summary>Quem importou ou apagou leituras</summary>${logHtml}</details>
          </div>
        </div>
        <details class="ds-more ds-all"><summary>Ver os ${sel.players.length} jogadores, ordenados por ${esc(attr.label)}</summary>
          <div class="table-scroll"><table class="mini-table"><thead><tr><th scope="col">#</th><th scope="col">Jogador</th>${ATTRS.map(attrTh).join('')}</tr></thead><tbody>
          ${sorted.map((x, i) => `<tr><td class="muted">${i + 1}</td><td>${esc(x.name)}${x.note ? ` <span title="${esc(x.note)}">⚠️</span>` : ''}</td>${ATTRS.map((a) => `<td>${fmt0(x[a.key])}</td>`).join('')}</tr>`).join('')}
          </tbody></table></div></details>
      </article>`;

    // ----- Textos prontos para o Discord -----
    const pctTxt = (v, o) => (v == null || !o ? '' : ` (${v >= o ? '+' : '−'}${Math.abs(Math.round(((v - o) / o) * 100))}%)`);
    RIV_COPY.dossier = [
      `**Dossiê: ${sel.name}**${sel.number != null ? ` (clã nº ${sel.number})` : ''} · leitura de ${dmyS(sel.last.scanned_on)} · ${sel.players.length} jogadores`,
      `INFERNUM à frente em ${selLead} de ${ATTRS.length} atributos (pela ${statLow})`,
      ...ATTRS.map((a) => { const v = statOf(sel.players, a.key, statK); const o = ourStat[a.key]; return `• ${a.label}: ${fmt0(v)} deles × ${fmt0(o)} nossos${pctTxt(v, o)}`; }),
      top.length ? `Top 3 em ${attr.label}: ${top.slice(0, 3).map((x, i) => `${i + 1}. ${x.name} (${fmtNum(Number(x[attr.key]))})`).join(' · ')}` : '',
      ourTop ? `Média do Top 10 do INFERNUM em ${attr.label}: ${fmt0(ourTop)}. ${over ? `${over} jogador${over > 1 ? 'es' : ''} deles ${over > 1 ? 'passam' : 'passa'} dela.` : 'Nenhum jogador deles passa dela.'}` : '',
    ].filter(Boolean).join('\n');
    const padR = (s, n) => String(s).slice(0, n).padEnd(n);
    const padL = (s, n) => String(s).padStart(n);
    const frLine = (name, st, lead) => `${padR(name, 16)}${ATTRS.map((a) => padL(fmt0(st[a.key]), 8)).join('')}${padL(lead, 7)}`;
    RIV_COPY.front = [`**Linha de frente** (pela ${statLow}, última leitura de cada clã)`, '```',
      `${padR('Clã', 16)}${ATTRS.map((a) => padL(a.short, 8)).join('')}${padL('Vant.', 7)}`,
      frLine('INFERNUM', ourStat, '—'),
      ...clans.map((c) => frLine(c.name, Object.fromEntries(ATTRS.map((a) => [a.key, statOf(c.players, a.key, statK)])), `${leadOf(c)}/${ATTRS.length}`)),
      '```', 'Vant. = em quantos atributos o INFERNUM está à frente.'].join('\n');

    const frontInner = `<div class="rv-sec-head"><h2>Linha de frente</h2>
        <div class="rv-tools">${seg('Comparar pela')}<button type="button" class="btn small" data-rv-copy="front">📋 Copiar para o Discord</button></div></div>
      <p class="rv-lede">Cada rival contra o INFERNUM, pela última leitura, comparando pela <b>${statLow}</b>. <span class="fr-key fr-key-us">INFERNUM melhor</span> <span class="fr-key fr-key-them">rival melhor</span> <span class="fr-key-note">cor mais forte = diferença maior</span></p>
      ${frontTable}
      <p class="muted small">Do INFERNUM contam os membros ativos com o atributo preenchido no perfil. Clique num clã para abrir o dossiê.</p>`;
    const dossierInner = `<div class="rv-sec-head"><h2>Dossiê do clã</h2></div>${detail}`;
    const filterClans = () => {
      const q = norm(RIV.clanQ || '');
      main.querySelectorAll('#rv-clan-tabs .evo-tab').forEach((b) => { b.hidden = !!q && !b.dataset.rvNames.includes(q) && b.getAttribute('aria-pressed') !== 'true'; });
    };

    if (partial) {
      // devolve o foco ao mesmo botão depois de redesenhar
      const hit = document.activeElement?.closest?.('[data-rv-stat],[data-rv-clan],[data-rv-attr]');
      const where = hit?.closest('section')?.id;
      const focusSel = hit && (hit.dataset.rvStat ? `[data-rv-stat="${hit.dataset.rvStat}"]` : hit.dataset.rvAttr ? `[data-rv-attr="${hit.dataset.rvAttr}"]` : `[data-rv-clan="${CSS.escape(hit.dataset.rvClan)}"]`);
      $('#rv-sec-front').innerHTML = frontInner;
      $('#rv-sec-dossier').innerHTML = dossierInner;
      filterClans();
      window.scrollTo(0, y);
      if (focusSel && where) document.querySelector(`#${where} ${focusSel}`)?.focus({ preventScroll: true });
      return;
    }

    const sections = [['front', 'Linha de frente'], ['bands', 'Faixas'], ['dossier', 'Dossiê do clã'], ['search', 'Buscar jogador']];
    main.innerHTML = `<div class="rv-page">${head}
      <div class="pn-shell">
      <nav class="pn-nav" aria-label="Seções dos clãs rivais">${sections.map(([id, label]) => `<button type="button" class="pn-jump" data-jump="${id}"><span>${label}</span></button>`).join('')}</nav>
      <div class="pn-body">
      <section class="rv-sec rv-front" id="rv-sec-front">${frontInner}</section>
      <section class="rv-sec" id="rv-sec-bands">
        <div class="rv-sec-head"><h2>Ressonância por faixa</h2></div>
        <p class="rv-lede">Quantos jogadores de cada clã estão em cada faixa. O total conta só quem tem a ressonância lida.</p>
        ${bandTable}
      </section>
      <section class="rv-sec" id="rv-sec-dossier">${dossierInner}</section>
      <section class="rv-sec" id="rv-sec-search">
        <div class="rv-sec-head"><h2>Buscar jogador</h2></div>
        <input type="search" id="rv-q" placeholder="Nome do jogador rival" aria-label="Nome do jogador rival" value="${esc(RIV.q)}" autocomplete="off">
        <div id="rv-found" aria-live="polite"></div>
      </section>
      </div></div>
      <p id="rv-live" class="sr" aria-live="polite"></p></div>`;
    bind();
    const root = main.querySelector('.rv-page');

    // Busca: todas as leituras; mostra a mais recente de cada jogador, com atalho para o dossiê do clã
    const keyByScan = new Map();
    clans.forEach((c) => c.ids.forEach((id) => keyByScan.set(id, c.key)));
    const allRows = data.scans.slice().sort((a, b) => b.scanned_on.localeCompare(a.scanned_on) || b.id - a.id)
      .flatMap((sc) => (playersBy[sc.id] || []).map((x) => ({ ...x, clan: sc.clan_name, on: sc.scanned_on, ckey: keyByScan.get(sc.id) })));
    const SEARCH_MAX = 50;
    const search = () => {
      const q = norm(RIV.q);
      const box = $('#rv-found');
      if (q.length < 2) { box.innerHTML = '<div class="muted small" style="margin-top:8px">Digite ao menos 2 letras.</div>'; return; }
      const seen = new Set();
      const found = allRows.filter((x) => norm(x.name).includes(q)).filter((x) => { const k = `${norm(x.clan)}|${norm(x.name)}`; if (seen.has(k)) return false; seen.add(k); return true; });
      const hits = found.slice(0, SEARCH_MAX);
      box.innerHTML = hits.length ? `<div class="muted small rv-found-n">${found.length} jogador${found.length === 1 ? '' : 'es'} encontrado${found.length === 1 ? '' : 's'}${found.length > SEARCH_MAX ? `. Mostrando os ${SEARCH_MAX} primeiros: digite mais letras para filtrar.` : '.'}</div>
        <div class="table-scroll"><table class="mini-table"><thead><tr><th scope="col">Jogador</th><th scope="col">Clã</th>${ATTRS.map(attrTh).join('')}<th scope="col">Leitura</th></tr></thead><tbody>
        ${hits.map((x) => `<tr><td>${esc(x.name)}${x.note ? ` <span title="${esc(x.note)}">⚠️</span>` : ''}</td><td>${x.ckey ? `<button type="button" class="fr-name-btn" data-rv-clan="${esc(x.ckey)}" data-rv-go title="Abrir o dossiê de ${esc(x.clan)}">${esc(x.clan)}</button>` : esc(x.clan)}</td>${ATTRS.map((a) => `<td>${fmt0(x[a.key])}</td>`).join('')}<td class="muted small">${dmyS(x.on)}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="muted small" style="margin-top:8px">Nenhum jogador encontrado.</div>';
    };
    search();
    $('#rv-q').addEventListener('input', (e) => { RIV.q = e.target.value; search(); });
    filterClans();

    // Cliques da página num só lugar (as partes redesenhadas continuam funcionando)
    const say = (t) => { const l = $('#rv-live'); if (l) { l.textContent = ''; l.textContent = t; } };
    const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
    root.addEventListener('input', (e) => { if (e.target.id === 'rv-clan-q') { RIV.clanQ = e.target.value; filterClans(); } });
    root.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-rv-stat],[data-rv-clan],[data-rv-attr],[data-rv-del],[data-rv-copy]');
      if (!b || !root.contains(b)) return;
      if (b.dataset.rvStat) {
        if (RIV.stat === b.dataset.rvStat) return;
        RIV.stat = b.dataset.rvStat; await viewRivals(true);
        say(`Comparando pela ${RIV_STATS[RIV.stat].toLowerCase()}`);
      } else if (b.dataset.rvAttr) {
        if (RIV.attr === b.dataset.rvAttr) return;
        RIV.attr = b.dataset.rvAttr; await viewRivals(true);
        say(`Top 10 em ${ATTRS.find((a) => a.key === RIV.attr)?.label || ''}`);
      } else if (b.dataset.rvClan) {
        e.preventDefault();
        const go = b.classList.contains('fr-name-btn');
        RIV.clan = b.dataset.rvClan; await viewRivals(true);
        const name = $('#rv-sec-dossier .ds-name');
        say(`Dossiê de ${name?.textContent || ''}`);
        if (go) { $('#rv-sec-dossier').scrollIntoView({ block: 'start', behavior: smooth() }); name?.focus({ preventScroll: true }); }
      } else if (b.dataset.rvCopy) {
        copy(RIV_COPY[b.dataset.rvCopy], 'Texto copiado, pronto para colar no Discord');
      } else if (b.dataset.rvDel) {
        const sc = data.scans.find((x) => x.id === Number(b.dataset.rvDel));
        if (!(await confirmDialog(`Apagar a leitura de ${sc.clan_name} do dia ${dmyS(sc.scanned_on)}? Os jogadores dessa leitura também serão apagados.`, 'Apagar'))) return;
        try { await api.deleteRivalScan(sc.id); toast('Leitura apagada'); await viewRivals(); } catch (err) { fail(err); }
      }
    });
    railTrack('rivals', root, 'rv-sec-');
    if (keepScroll) window.scrollTo(0, y);
  }

  // Cadastro dos ciclos (Sombras / Imortal): começa numa segunda e termina no domingo antes do próximo
  function openCyclesDialog(cycles, after) {
    const rows = cycles.slice().reverse();
    const render = (edit) => openDialog(`<form id="cy" class="stack">
      <h2>🗓 Ciclos</h2>
      <p class="muted small" style="margin:0">Cadastre a segunda-feira em que cada ciclo começa e o lado do clã. O ciclo termina no domingo antes do próximo.</p>
      <div class="cy-list">${rows.length ? rows.map((c, i) => `<div class="cy-row"><span><b>${esc(cycleName(c))}</b> <span class="muted small">· ${spanText(c)}${i === 0 ? ' (atual)' : ''}</span></span>
        <span class="row" style="gap:6px"><button type="button" class="btn small ghost" data-cy-edit="${c.id}">Editar</button><button type="button" class="btn small ghost" data-cy-del="${c.id}">Apagar</button></span></div>`).join('')
        : '<p class="muted small">Nenhum ciclo cadastrado ainda.</p>'}</div>
      <h3 style="margin:6px 0 0">${edit ? 'Editar ciclo' : 'Novo ciclo'}</h3>
      <div class="row" style="gap:10px;flex-wrap:wrap">
        <div class="field" style="flex:1;min-width:150px"><label for="cy-date">Começou na segunda-feira</label><select id="cy-date" required>${mondays(edit?.starts_on).map((v, i) => `<option value="${v}" ${(edit ? v === edit.starts_on : i === 0) ? 'selected' : ''}>${esc(mondayLabel(v))}</option>`).join('')}</select></div>
        <div class="field" style="flex:1;min-width:150px"><label for="cy-side">Lado</label><select id="cy-side">
          <option value="shadows" ${edit?.side !== 'immortal' ? 'selected' : ''}>🌑 Sombras</option><option value="immortal" ${edit?.side === 'immortal' ? 'selected' : ''}>👑 Imortal</option></select></div>
      </div>
      <div class="row end">
        ${edit ? '<button type="button" class="btn ghost" id="cy-new">Cancelar edição</button>' : '<button type="button" class="btn ghost" data-close>Fechar</button>'}
        <button type="submit" class="btn primary">${edit ? 'Salvar' : 'Cadastrar ciclo'}</button>
      </div>
    </form>`, (d) => {
      $('#cy-new', d)?.addEventListener('click', () => render(null));
      d.querySelectorAll('[data-cy-edit]').forEach((b) => b.addEventListener('click', () => render(rows.find((c) => String(c.id) === b.dataset.cyEdit))));
      d.querySelectorAll('[data-cy-del]').forEach((b) => b.addEventListener('click', async () => {
        const c = rows.find((x) => String(x.id) === b.dataset.cyDel);
        if (!(await confirmDialog(`Apagar o ${cycleName(c)} que começou em ${dmy(c.from)}? Os eventos e resultados não são apagados.`, 'Apagar'))) { render(edit); return; }
        try { await api.deleteCycle(c.id); toast('Ciclo apagado'); await after(); } catch (err) { fail(err); }
      }));
      $('#cy', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = $('button[type=submit]', d); btn.disabled = true;
        try {
          await api.saveCycle({ id: edit?.id ?? null, starts_on: $('#cy-date', d).value, side: $('#cy-side', d).value });
          dlg.close(); toast(edit ? 'Ciclo atualizado' : 'Ciclo cadastrado'); await after();
        } catch (err) { fail(err); btn.disabled = false; }
      });
    });
    render(null);
  }

  // ---------- Utils: links úteis (todos os membros) ----------

  const UTIL_LINKS = [
    { icon: '⚔️', title: 'Builds', desc: 'Builds das classes, com itens e gemas recomendados', url: 'https://diablo.tv/builds' },
    { icon: '💎', title: 'Gemas', desc: 'Lista das gemas lendárias e seus efeitos', url: 'https://diablo.tv/legendary-gems' },
    { icon: '🏆', title: 'Rank PvP Mundial', desc: 'Ranking mundial dos jogadores', url: 'https://diablo.tv/leaderboards' },
    { icon: '💬', title: 'Reddit', desc: 'Comunidade r/DiabloImmortal: notícias, dúvidas e discussões', url: 'https://www.reddit.com/r/DiabloImmortal/' },
    { icon: '📜', title: 'Patch Notes NA', desc: 'Notícias e atualizações oficiais da Blizzard (Ocidente)', url: 'https://news.blizzard.com/en-us/feed/diablo-immortal' },
    { icon: '🐉', title: 'Patch Notes CN', desc: 'Notícias do servidor chinês, que recebe as novidades antes', url: 'https://di.blizzard.cn/news/index.html' },
    { icon: '🎧', title: 'Discord do Clã', desc: 'Servidor do nosso clã no Discord', url: 'https://discord.gg/r4T6hew5' },
    { icon: '🎧', title: 'Discord da Aliança', desc: 'Servidor da nossa aliança no Discord', url: 'https://discord.gg/YncQxQ4bzB' },
    { icon: '🎧', title: 'Discord Oficial', desc: 'Servidor oficial do Diablo Immortal no Discord', url: 'https://discord.com/invite/QBkEExsmQa' },
    { icon: '🧮', title: 'Calculadora de Gemas', desc: 'Calcula a Ressonância das suas gemas lendárias', url: 'https://diforge.kr/resonance-calc' },
    { icon: '🗣️', title: 'Fórum Oficial', desc: 'Discussão geral no fórum oficial da Blizzard', url: 'https://us.forums.blizzard.com/en/diablo-immortal/c/general-discussion/5' },
  ];

  // ---------- Configurações (só o líder) ----------
  const fmtWhen = (iso) => `${new Date(iso).toLocaleDateString('pt-BR')} ${fmtTime(iso)}`;
  const STATUS_LABEL = { pending: '⏳ Aguardando o líder', approved: '✔ Aprovada', rejected: '✖ Recusada', failed: '⚠ Não aplicada' };
  const permGroupOf = (key) => PERMS.find((g) => g.items.some((i) => i.key === key))?.group || '';

  function requestRow(r, { actions = false } = {}) {
    return `<div class="req-row ${esc(r.status)}">
      <div class="spacer">
        <div><span class="req-area">${esc(permGroupOf(r.perm_key))}</span> ${esc(r.summary)}</div>
        <div class="muted small">pedido por <b>${esc(nameOf(r.requested_by))}</b> em ${fmtWhen(r.requested_at)}${r.decided_at ? ` · ${STATUS_LABEL[r.status] || ''} em ${fmtWhen(r.decided_at)}${r.decided_by && r.decided_by !== r.requested_by ? ` por ${esc(nameOf(r.decided_by))}` : ''}` : ''}${r.note ? ` · “${esc(r.note)}”` : ''}</div>
      </div>
      ${actions ? `<button class="btn small ghost danger" data-req-reject="${r.id}">Recusar</button>
        <button class="btn small primary" data-req-approve="${r.id}">Aprovar</button>` : `<span class="req-status ${esc(r.status)}">${STATUS_LABEL[r.status] || esc(r.status)}</span>`}
    </div>`;
  }

  const sqlMissingCard = () => '<div class="card attend-sum warn">As Configurações ainda não estão ativas no banco. Rode no Supabase o trecho “Configurações do líder” do arquivo <code>supabase/schema.sql</code> e recarregue a página.</div>';

  async function viewConfig() {
    if (!isLeader()) { location.hash = '#/'; return; }
    await loadPerms();
    renderHeader('config');
    const pend = pendingRequests();
    const done = perms.requests.filter((r) => r.status !== 'pending').slice(0, 15);
    main.innerHTML = `
      <div class="page-head"><h1>Configurações</h1><span class="badge gold">Só o líder</span></div>
      ${DEMO ? '<p class="muted small">Modo demonstração: as escolhas valem até recarregar a página. Para testar como oficial, use “Ver como” na faixa amarela.</p>' : ''}
      ${!DEMO && !perms.ready ? sqlMissingCard() : ''}

      <h2>Aprovações pendentes ${pend.length ? `<span class="badge warn">${pend.length}</span>` : ''}</h2>
      <div class="card req-list">${pend.length ? pend.map((r) => requestRow(r, { actions: true })).join('') : '<p class="muted small" style="margin:0">Nenhuma solicitação aguardando você.</p>'}</div>

      <div class="section-head" style="margin-top:24px"><h2>Permissões dos oficiais</h2>
        <button class="btn small ghost" id="perm-reset">Restaurar padrão (tudo permitido)</button></div>
      <p class="muted small">Você (líder) sempre pode tudo. <b>Precisa de aprovação</b>: a ação do oficial só acontece depois que você aprovar aqui. <b>Bloqueado</b>: a opção some para os oficiais e o banco recusa a ação.</p>
      ${PERMS.map((g) => `<div class="card perm-group">
        <h3>${esc(g.group)}</h3>
        ${g.items.map((p) => `<div class="perm-row">
          <div class="spacer"><b>${esc(p.label)}</b>${p.desc ? `<div class="muted small">${esc(p.desc)}</div>` : ''}</div>
          <div class="seg" role="group" aria-label="${esc(p.label)}">
            ${PERM_MODES.filter(([m]) => m !== 'approval' || p.approval).map(([m, l]) => `<button class="${permMode(p.key) === m ? 'on' : ''} mode-${m}" data-perm="${p.key}" data-mode="${m}">${l}</button>`).join('')}
          </div>
        </div>`).join('')}
      </div>`).join('')}

      ${done.length ? `<h2 style="margin-top:24px">Decisões recentes</h2><div class="card req-list">${done.map((r) => requestRow(r)).join('')}</div>` : ''}`;

    main.querySelectorAll('[data-perm]').forEach((b) => b.addEventListener('click', async () => {
      if (permMode(b.dataset.perm) === b.dataset.mode) return;
      main.querySelectorAll('[data-perm]').forEach((x) => { x.disabled = true; });
      try {
        await RAW.setPerm(b.dataset.perm, b.dataset.mode);
        toast(`${PERM_BY_KEY[b.dataset.perm].label}: ${PERM_MODES.find(([m]) => m === b.dataset.mode)[1]}`);
      } catch (e) { fail(e); }
      await viewConfig();
    }));
    $('#perm-reset').addEventListener('click', async () => {
      if (!(await confirmDialog('Voltar todas as permissões dos oficiais para “Permitido”?', 'Restaurar'))) return;
      try { await RAW.resetPerms(); toast('Permissões restauradas'); } catch (e) { fail(e); }
      await viewConfig();
    });
    main.querySelectorAll('[data-req-approve]').forEach((b) => b.addEventListener('click', async () => {
      const r = perms.requests.find((x) => x.id === Number(b.dataset.reqApprove));
      let checked;
      try { checked = await checkRequest(r); } catch (e) {
        if (await confirmDialog(`Este pedido não pode ser aplicado: ${e.message}. Marcar como “não aplicada”?`, 'Marcar')) {
          try { await RAW.decideRequest(r.id, 'failed', e.message); } catch (err) { fail(err); }
          await viewConfig();
        }
        return;
      }
      if (!(await confirmDialog(`Aprovar e aplicar agora? ${checked.text}`, 'Aprovar'))) return;
      try {
        await RAW[r.method](...checked.args);
      } catch (e) {
        fail(e);
        try { await RAW.decideRequest(r.id, 'failed', e?.message || 'Erro ao aplicar'); } catch (err) { console.error(err); }
        await viewConfig();
        return;
      }
      try { await RAW.decideRequest(r.id, 'approved', null, checked.text); toast('Aprovado e aplicado'); } catch (e) { fail(e); }
      state.members = await api.members();
      await viewConfig();
    }));
    main.querySelectorAll('[data-req-reject]').forEach((b) => b.addEventListener('click', () => {
      const r = perms.requests.find((x) => x.id === Number(b.dataset.reqReject));
      openDialog(`<form id="rj-form" class="stack">
          <h2>Recusar solicitação</h2>
          <p class="muted small" style="margin:0">${esc(r.summary)}</p>
          <div class="field"><label for="rj-note">Motivo <span class="muted small">(opcional, o oficial vê)</span></label>
            <textarea id="rj-note" maxlength="300" placeholder="Ex.: já temos evento nesse horário"></textarea></div>
          <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn danger">Recusar</button></div>
        </form>`, (d) => {
        $('#rj-form', d).addEventListener('submit', async (e) => {
          e.preventDefault();
          const submit = $('button[type=submit]', d);
          submit.disabled = true;
          try {
            await RAW.decideRequest(r.id, 'rejected', $('#rj-note', d).value.trim() || null);
            // Imagem enviada para uma edição recusada não fica guardada
            if (r.method === 'createNewsFromPath') await RAW.removeNewsImage(r.args?.[0]?.image_path).catch(() => {});
            dlg.close();
            toast('Solicitação recusada');
            await viewConfig();
          } catch (err) { fail(err); submit.disabled = false; }
        });
      });
    }));
  }

  // ---------- Minhas solicitações (oficiais) ----------
  async function viewRequests() {
    if (!isOfficer() || isLeader()) { location.hash = '#/'; return; }
    await loadPerms();
    const mine = perms.requests.filter((r) => r.requested_by === state.user.id);
    markReqSeen(); renderBell();
    const rules = PERMS.flatMap((g) => g.items).filter((p) => permMode(p.key) !== 'allow');
    main.innerHTML = `
      <div class="page-head"><h1>Minhas solicitações</h1></div>
      ${!DEMO && !perms.ready ? sqlMissingCard() : ''}
      <p class="muted small">Ações que dependem da aprovação do líder ficam aqui até ele decidir. Nada muda no clã enquanto estiverem aguardando.</p>
      <div class="card req-list">${mine.length ? mine.map((r) => requestRow(r)).join('') : '<p class="muted small" style="margin:0">Você ainda não enviou nenhuma solicitação.</p>'}</div>
      <h2 style="margin-top:24px">Regras definidas pelo líder</h2>
      <div class="card">${rules.length ? rules.map((p) => `<div class="perm-row"><span class="spacer">${esc(p.label)}</span><span class="req-status ${permMode(p.key) === 'deny' ? 'rejected' : 'pending'}">${permMode(p.key) === 'deny' ? 'Bloqueado' : 'Precisa de aprovação'}</span></div>`).join('')
        : '<p class="muted small" style="margin:0">Tudo permitido para oficiais.</p>'}</div>`;
  }

  function viewUtils() {
    main.innerHTML = `
      <div class="page-head"><h1>Utils</h1><span class="muted">Links úteis para o clã</span></div>
      <div class="util-grid">
        ${UTIL_LINKS.map((l) => `<a class="card util-card" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
          <span class="util-icon" aria-hidden="true">${l.icon}</span>
          <span class="util-body"><b>${esc(l.title)}</b><span class="muted small">${esc(l.desc)}</span>
            <span class="util-host">${esc(new URL(l.url).hostname.replace(/^www\./, ''))} ↗</span></span>
        </a>`).join('')}
      </div>
      <p class="muted small">Os links abrem em uma nova aba.</p>`;
  }

  // ---------- Membros ----------

  const M = { q: '', f: '', sort: '', dir: 1, joinOpen: false, joinBy: '*', pilotOpen: false, formerOpen: false };

  async function viewMembers(keep) {
    // keep = depois de uma ação: refaz a tela sem o "carregando", na mesma posição e com o foco no mesmo controle
    const keepY = keep ? window.scrollY : 0;
    const ae = document.activeElement;
    const fKey = keep && ae && main.contains(ae) ? ['data-role', 'data-history', 'data-edit-member', 'data-approve', 'data-readmit', 'data-remove', 'data-mb-f', 'data-mb-sort'].find((a) => ae.hasAttribute(a)) : null;
    const fSel = fKey ? `[${fKey}="${CSS.escape(ae.getAttribute(fKey))}"]` : null;
    if (!keep || !main.querySelector('.mb-page')) loading();
    state.members = await api.members();
    const phones = can('view_phone') ? Object.fromEntries((await api.contacts()).map((c) => [c.user_id, c.phone])) : {};
    state.pilots = await api.pilots().catch(() => state.pilots || []);
    const pilotRequests = can('pilots') ? state.pilots.filter((p) => p.status === 'pending') : [];
    await loadLeaves();
    const leaveRows = pendingLeaves().filter((l) => ACTIVE_ROLES.includes(memberById(l.user_id)?.role) && canDecideLeave(l));
    const histBy = {};
    if (isOfficer()) (await api.profileHistory()).forEach((h) => { (histBy[h.user_id] ||= []).push(h); });
    const noteCount = {};
    if (can('notes')) (await api.notes()).forEach((n) => { noteCount[n.member_id] = (noteCount[n.member_id] || 0) + 1; });
    // Ausência atual ou a próxima de cada membro (o motivo aparece junto, sem depender do mouse)
    const today = localDay();
    const absBy = {};
    (await api.absences().catch(() => [])).filter((a) => a.ends_on >= today)
      .sort((a, b) => a.starts_on.localeCompare(b.starts_on)).forEach((a) => { absBy[a.user_id] ||= a; });
    const absNow = (m) => !!absBy[m.id] && absBy[m.id].starts_on <= today;
    const absTag = (m) => {
      const a = absBy[m.id];
      if (!a) return '';
      const txt = a.starts_on <= today ? `Ausente até ${fmtDay2(a.ends_on)}` : `Ausente de ${fmtDay2(a.starts_on)} a ${fmtDay2(a.ends_on)}`;
      return `<span class="abs-tag">${txt}</span>${a.reason ? `<span class="abs-why" title="${esc(a.reason)}">${esc(a.reason)}</span>` : ''}`;
    };
    const noteBadge = (m) => {
      const n = noteCount[m.id];
      return n ? `<span class="note-badge" title="Anotações internas da liderança">${n} ${n > 1 ? 'notas' : 'nota'}</span>` : '';
    };
    const oldNames = (id) => (histBy[id] || []).flatMap((h) => ['game_name', 'discord_name'].map((f) => h.changes?.[f]?.[0])).filter(Boolean);
    const sorted = [...state.members].sort((a, b) => (ROLE_ORDER[a.role] - ROLE_ORDER[b.role]) || byName(a, b));
    const pending = sorted.filter((m) => m.role === 'pending');
    const active = sorted.filter((m) => ACTIVE_ROLES.includes(m.role) && !m.pilot_only);
    const pilotOnly = sorted.filter((m) => ACTIVE_ROLES.includes(m.role) && m.pilot_only);
    const former = sorted.filter((m) => m.role === 'former');
    const amLeader = state.me.role === 'leader';
    // Quando e por que cada ex-membro saiu
    const mlog = isOfficer() ? await api.membershipLog().catch(() => []) : [];
    const byIdAll = Object.fromEntries(state.members.map((m) => [m.id, m]));
    // Quem aprovou cada entrada no clã (aguardando → membro) e cada readmissão (ex-membro → membro)
    const approvals = mlog.filter((h) => ['pending', 'former'].includes(h.from_role) && ACTIVE_ROLES.includes(h.to_role))
      .sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at));
    const approvers = [...new Set(approvals.map((h) => h.changed_by || ''))]
      .map((id) => ({ id, name: id ? (byIdAll[id] ? displayName(byIdAll[id]) : 'Perfil apagado') : 'Não registrado' }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const approvalRow = (h) => {
      const m = byIdAll[h.user_id]; const by = byIdAll[h.changed_by];
      const name = m ? displayName(m) : 'Perfil apagado';
      return `<div class="pilot-row join-row" data-by="${esc(h.changed_by || '')}" data-cls="${esc(m?.char_class || '')}" data-search="${esc(m ? memberSearchText(m, oldNames(m.id)) : norm(name))}">
        ${m ? avatar(m) : ''}<div class="spacer">${m ? `<a class="member-link" href="#/membro/${encodeURIComponent(m.id)}"><b>${esc(name)}</b></a>` : `<b>${esc(name)}</b>`}
          ${h.from_role === 'former' ? '<span class="pilot-tag">readmitido</span>' : ''}${m?.managed ? '<span class="pilot-tag">conta sem login</span>' : ''}${m?.role === 'former' ? '<span class="pilot-tag warn">hoje ex-membro</span>' : ''}
          <div class="muted small">${h.from_role === 'former' ? 'Readmitido' : 'Aprovado'} por ${by ? `<b class="role-tag ${by.role}">${esc(displayName(by))}</b> (${esc(ROLE_LABEL[by.role] || '')})` : h.changed_by ? 'perfil apagado' : 'aprovador não registrado'}
            em ${new Date(h.changed_at).toLocaleDateString('pt-BR')} · ${fmtTime(h.changed_at)}</div></div></div>`;
    };
    const leftInfo = (m) => {
      const h = mlog.find((x) => x.user_id === m.id && x.to_role === 'former');
      if (!h) return '<span class="muted small">Ex-membro</span>';
      return `<span class="muted small left-info">${h.from_role === 'pending' ? 'Recusado' : /^Pediu para sair do clã/.test(h.reason || '') ? 'Saiu (a pedido)' : 'Removido'} em ${new Date(h.changed_at).toLocaleDateString('pt-BR')}`
        + `${byIdAll[h.changed_by] ? ` por ${esc(displayName(byIdAll[h.changed_by]))}` : ''}${h.reason ? `<br>“${esc(h.reason)}”` : ''}</span>`;
    };

    const roleControl = (m) => {
      if (m.id === state.user.id) return `<span class="role-tag ${m.role}">${ROLE_LABEL[m.role]} (você)</span>`;
      if (amLeader) {
        return `<select class="inline" data-role="${esc(m.id)}" aria-label="Cargo de ${esc(displayName(m))}">
          ${['member', 'officer', 'leader'].map((r) => `<option value="${r}" ${r === m.role ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}
          <option value="former">Remover do clã…</option>
        </select>`;
      }
      if (can('member_remove') && m.role === 'member') return `<span class="role-tag">${ROLE_LABEL[m.role]}</span> <button class="btn small ghost danger" data-remove="${esc(m.id)}">Remover</button>`;
      return `<span class="role-tag ${m.role}">${ROLE_LABEL[m.role]}</span>`;
    };
    const PHONE_ICON = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M3.6 1.2 5.5 1c.4 0 .7.2.9.6l.9 2.3c.1.3 0 .7-.2.9L5.9 6c.8 1.7 2.1 3 3.8 3.8l1.2-1.2c.3-.3.6-.3.9-.2l2.3.9c.4.2.6.5.6.9l-.2 1.9c-.1.6-.6 1-1.2 1C7 13.1 2.9 9 2.6 2.4c0-.6.4-1.1 1-1.2Z"/></svg>';
    const phoneLink = (m) => {
      const ph = phones[m.id];
      if (!ph) return '';
      return `<a class="phone" href="tel:${esc(ph.replace(/[^\d+]/g, ''))}">${PHONE_ICON}${esc(ph)}</a>`;
    };
    const clsLabel = (m) => (CLASS[m.char_class] ? [CLASS[m.char_class].label, CLASS[m.char_class].short] : []);
    const searchText = (m) => memberSearchText(m, [...oldNames(m.id), ...clsLabel(m)]);
    const formerly = (m) => { const n = [...new Set(oldNames(m.id))].filter((x) => x !== displayName(m) && x !== m.discord_name); return n.length ? `<span class="formerly">antes: ${esc(n.join(', '))}</span>` : ''; };
    const histBtn = (m) => {
      const n = histBy[m.id]?.length;
      return n ? `<button class="btn small ghost" data-history="${esc(m.id)}" aria-label="Histórico de ${esc(displayName(m))}, ${n} ${n > 1 ? 'alterações' : 'alteração'}">Histórico <span class="hist-n">${n}</span></button>` : '';
    };
    // Marcas usadas pelos filtros rápidos da lista
    const flags = (m) => [
      ['officer', 'leader'].includes(m.role) && 'officer',
      absNow(m) && 'absent',
      noteCount[m.id] && 'note',
      !m.pilot_only && !m.char_class && 'noclass',
    ].filter(Boolean).join(' ');
    const row = (m, ctrl) => `<div class="member clickable" data-search="${esc(searchText(m))}" data-flags="${flags(m)}" data-cls="${esc(m.char_class || '')}" data-profile="${esc(m.id)}" title="Abrir o perfil de ${esc(displayName(m))}">${avatar(m, 'lg')}
      <div class="name"><a class="member-link" href="#/membro/${encodeURIComponent(m.id)}">${esc(displayName(m))}</a>${medalsHtml(m.id)} ${absTag(m)} ${noteBadge(m)} ${pilotLabel(m)} ${formerly(m)}
        <small>${m.managed ? 'conta sem login' : (m.game_name ? esc(m.discord_name) : '')} ${phoneLink(m)}</small>
        ${m.pilot_only ? '' : m.char_class ? `<div class="member-build">${classTag(m.char_class)}${CLASS[m.char_class].label !== CLASS[m.char_class].short ? ` <span>${esc(CLASS[m.char_class].label)}</span>` : ''}<span class="chip-stats">${statsLine(m)}</span></div>` : '<div class="member-build muted small">Classe e atributos não informados</div>'}
      </div><div class="member-actions">${canEditMember(m) ? `<button class="btn small ghost" data-edit-member="${esc(m.id)}" title="Editar nick, codinome e atributos de ${esc(displayName(m))}">Editar</button>` : ''}${histBtn(m)}${ctrl}</div></div>`;

    const SORT_ICON = '<svg class="mb-sort-ic" viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M2 4l3-3 3 3M2 6l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const tRow = (m, i) => {
      const c = CLASS[m.char_class];
      return `<tr role="row" class="member clickable" data-search="${esc(searchText(m))}" data-flags="${flags(m)}" data-cls="${esc(m.char_class || '')}" data-profile="${esc(m.id)}"
        data-order="${i}" data-name="${esc(norm(displayName(m)))}" data-clsname="${esc(c ? norm(c.label) : '')}" ${ATTRS.map((a, k) => `data-a${k}="${Number.isFinite(m[a.key]) ? m[a.key] : ''}"`).join(' ')}
        title="Abrir o perfil de ${esc(displayName(m))}">
        <th scope="row" role="rowheader" class="mb-c-name"><div class="mb-who">${avatar(m, 'lg')}<div class="name"><a class="member-link" href="#/membro/${encodeURIComponent(m.id)}">${esc(displayName(m))}</a>${medalsHtml(m.id)} ${absTag(m)} ${noteBadge(m)} ${pilotLabel(m)} ${formerly(m)}
          <small>${m.managed ? 'conta sem login' : (m.game_name ? esc(m.discord_name) : '')} ${phoneLink(m)}</small></div></div></th>
        <td role="cell" class="mb-c-cls">${c ? classTag(m.char_class) : '<span class="muted small">Não informada</span>'}</td>
        ${ATTRS.map((a) => `<td role="cell" class="num" data-l="${a.short}" aria-label="${esc(a.label)}: ${Number.isFinite(m[a.key]) ? fmtNum(m[a.key]) : 'não informado'}">${Number.isFinite(m[a.key]) ? fmtNum(m[a.key]) : '<span class="muted">—</span>'}</td>`).join('')}
        <td role="cell" class="mb-c-act"><div class="member-actions">${canEditMember(m) ? `<button class="btn small ghost" data-edit-member="${esc(m.id)}" title="Editar nick, codinome e atributos de ${esc(displayName(m))}">Editar</button>` : ''}${histBtn(m)}${roleControl(m)}</div></td>
      </tr>`;
    };
    const sortTh = (key, label, title) => `<th scope="col" role="columnheader" class="${key.startsWith('a') ? 'num' : ''}" aria-sort="${M.sort === key ? (M.dir > 0 ? 'ascending' : 'descending') : 'none'}">
      <button type="button" class="mb-sort" data-mb-sort="${key}"${title ? ` title="${esc(title)}"` : ''}>${label}${SORT_ICON}</button></th>`;
    const FILTERS = [['officer', 'Oficiais e líder'], ['absent', 'Ausentes hoje'], ['note', 'Com anotação'], ['noclass', 'Sem classe']];
    const fCount = (f) => active.filter((m) => ` ${flags(m)} `.includes(` ${f} `)).length;
    if (M.f && !FILTERS.some(([f]) => f === M.f)) M.f = '';
    const todoTotal = leaveRows.length + pilotRequests.length + (isOfficer() ? pending.length : 0);
    const sections = [
      ...(todoTotal ? [['todo', 'Pendências']] : []),
      ...(can('stats') ? [['stats', 'Estatísticas do clã']] : []),
      ['list', 'Membros ativos'],
      ...(pilotOnly.length ? [['pilots', 'Só pilotos']] : []),
      ...(isOfficer() && former.length ? [['former', 'Ex-membros']] : []),
      ...(isOfficer() ? [['join', 'Aprovações']] : []),
    ];
    const reqBlock = (title, n, body) => `<div class="card mb-todo"><h3>${title} <span class="muted">(${n})</span></h3>${body}</div>`;

    main.innerHTML = `<div class="mb-page">
      <header class="pn-head">
        <div class="pn-title">
          <span class="pn-seal">${LOCK_ICON}Área restrita · líder e oficiais</span>
          <h1>Membros</h1>
        </div>
        <p class="mb-kpis">
          <span><b>${active.length}</b> ${active.length === 1 ? 'ativo' : 'ativos'}</span>
          <span><b>${active.filter((m) => ['officer', 'leader'].includes(m.role)).length}</b> na liderança</span>
          <span><b>${fCount('absent')}</b> ${fCount('absent') === 1 ? 'ausente' : 'ausentes'} hoje</span>
          ${todoTotal ? `<span class="mb-kpi-todo"><b>${todoTotal}</b> ${todoTotal > 1 ? 'pendências' : 'pendência'}</span>` : ''}
        </p>
        <div class="pn-actions">
          ${can('csv') ? '<button class="btn" id="btn-csv" title="Baixar planilha (CSV separado por ;)">Exportar CSV</button>' : ''}
        </div>
      </header>
      <div class="pn-shell">
        <nav class="pn-nav" aria-label="Seções de Membros">${sections.map(([id, label]) => `<button type="button" class="pn-jump" data-jump="${id}"><span>${label}</span>${id === 'todo' ? `<span class="pn-count" aria-hidden="true">${todoTotal}</span><span class="sr">, ${todoTotal} ${todoTotal > 1 ? 'pendências' : 'pendência'}</span>` : ''}</button>`).join('')}</nav>
        <div class="pn-body">
          ${todoTotal ? `<section class="mb-sec" id="mb-sec-todo">
            <h2>Pendências</h2>
            <div class="mb-todo-grid">
            ${leaveRows.length ? reqBlock('Pedidos para sair do clã', leaveRows.length, leaveRows.map((l) => {
              const m = memberById(l.user_id);
              return `<div class="pilot-row">${avatar(m)}
                <div class="spacer"><a class="member-link" href="#/membro/${encodeURIComponent(l.user_id)}"><b>${esc(displayName(m))}</b></a> quer sair do clã
                  <div class="muted small">pediu em ${new Date(l.requested_at).toLocaleDateString('pt-BR')}${l.requested_by && l.requested_by !== l.user_id ? ` (por ${esc(nameOf(l.requested_by))})` : ''} · “${esc(l.reason)}”</div></div>
                <div class="mb-req-actions"><button class="btn small ghost danger" data-leave-deny="${l.id}">Recusar</button>
                <button class="btn small primary" data-leave-ok="${l.id}">Aprovar saída</button></div>
              </div>`;
            }).join('')) : ''}
            ${pilotRequests.length ? reqBlock('Pedidos de piloto', pilotRequests.length, pilotRequests.map((p) => {
              const pilot = memberById(p.pilot_id); const acc = memberById(p.account_id);
              return `<div class="pilot-row">${avatar(pilot)}
                <div class="spacer"><b>${esc(displayName(pilot))}</b> quer pilotar <a class="member-link" href="#/membro/${encodeURIComponent(p.account_id)}">${esc(displayName(acc))}</a>
                  <div class="muted small">pediu em ${new Date(p.requested_at).toLocaleDateString('pt-BR')}${p.reason ? ` · “${esc(p.reason)}”` : ''}${acc && !acc.managed ? ' · o dono da conta também pode aprovar' : ''}</div></div>
                <div class="mb-req-actions"><button class="btn small ghost danger" data-pr-deny="${esc(p.account_id)}|${esc(p.pilot_id)}">Recusar</button>
                <button class="btn small primary" data-pr-approve="${esc(p.account_id)}|${esc(p.pilot_id)}">Aprovar</button></div>
              </div>`;
            }).join('')) : ''}
            ${isOfficer() && pending.length ? reqBlock('Aguardando aprovação', pending.length, pending.map((m) => row(m, `${can('member_remove') ? `<button class="btn small ghost danger" data-remove="${esc(m.id)}">Recusar</button>` : ''}
              ${can('member_approve') ? `<button class="btn small primary" data-approve="${esc(m.id)}">Aprovar</button>` : ''}`)).join('')) : ''}
            </div>
          </section>` : ''}
          ${can('stats') ? `<details class="stats-box" id="mb-sec-stats"${S.open ? ' open' : ''}>
            <summary><h2>Estatísticas do clã</h2> <span class="muted small">· composição, engajamento e evolução</span></summary>
            <div id="clan-stats"></div>
          </details>` : ''}
          <section class="mb-sec" id="mb-sec-list">
            <h2>Membros ativos <span class="muted">(${active.length})</span></h2>
            <div class="mb-tools">
              ${isOfficer() ? `<label class="sr" for="m-search">Buscar membro por nome ou classe</label><input type="search" id="m-search" class="search" placeholder="Buscar por nome ou classe (ex.: Mago)…" value="${esc(M.q)}">` : ''}
              <div class="evo-tabs mb-filters" role="group" aria-label="Filtrar a lista de membros">
                <button type="button" class="evo-tab" data-mb-f="" aria-pressed="${!M.f}">Todos</button>
                ${FILTERS.map(([f, label]) => `<button type="button" class="evo-tab" data-mb-f="${f}" aria-pressed="${M.f === f}"${!fCount(f) && M.f !== f ? ' disabled' : ''}>${label} <span class="mb-f-n">${fCount(f)}</span></button>`).join('')}
              </div>
            </div>
            <p class="mb-count muted small" aria-live="polite"></p>
            <label class="mb-sort-sel"><span class="muted small">Ordenar por</span>
              <select id="mb-sort-sel" class="inline">
                <option value="">Cargo (padrão)</option><option value="__rev" hidden></option><option value="name">Nome</option><option value="class">Classe</option>
                ${ATTRS.map((a, k) => `<option value="a${k}">${esc(a.label)} (maior primeiro)</option>`).join('')}
              </select></label>
            <div class="card mb-list"><table class="mb-table" role="table">
              <caption class="sr">Membros ativos: classe e atributos. Os botões do cabeçalho ordenam a lista.</caption>
              <thead role="rowgroup"><tr role="row">${sortTh('name', 'Membro')}${sortTh('class', 'Classe')}${ATTRS.map((a, k) => sortTh(`a${k}`, a.short, a.label)).join('')}<th scope="col" role="columnheader"><span class="sr">Ações</span></th></tr></thead>
              <tbody role="rowgroup">${active.map(tRow).join('')}</tbody>
            </table></div>
            <p class="muted mb-empty" hidden><span>Nenhum membro ativo com esse filtro.</span> <button type="button" class="btn small" id="mb-clear">Mostrar todos</button></p>
          </section>
          ${pilotOnly.length ? `<details class="former-box pilot-box mb-sec" id="mb-sec-pilots"${M.q || M.pilotOpen ? ' open' : ''}>
            <summary><h2>Só pilotos (${pilotOnly.length})</h2> <span class="muted small">· respondem só pelas contas que pilotam e não contam como membros</span></summary>
            <div class="card">${pilotOnly.map((m) => row(m, roleControl(m))).join('')}</div>
          </details>` : ''}
          ${isOfficer() && former.length ? `<details class="former-box mb-sec" id="mb-sec-former"${M.q || M.formerOpen ? ' open' : ''}>
            <summary><h2>Ex-membros (${former.length})</h2> <span class="muted small">· saíram ou foram removidos; o histórico é mantido</span></summary>
            <div class="card">${former.map((m) => row(m, `${leftInfo(m)}${amLeader ? `<button class="btn small" data-readmit="${esc(m.id)}">Readmitir</button>` : ''}`)).join('')}</div>
          </details>` : ''}
          ${isOfficer() ? `<details class="former-box join-box mb-sec" id="mb-sec-join"${M.joinOpen ? ' open' : ''}>
            <summary><h2>Histórico de aprovações (${approvals.length})</h2> <span class="muted small">· quem aprovou cada membro novo · só oficiais e líder veem</span></summary>
            <div class="card">${approvals.length ? `<div class="row" style="gap:8px;margin-bottom:8px;flex-wrap:wrap">
                <label class="muted small" for="join-by" style="margin:0">Aprovado por</label>
                <select id="join-by" class="inline"><option value="*">Todos</option>${approvers.map((a) => `<option value="${esc(a.id)}"${M.joinBy === a.id ? ' selected' : ''}>${esc(a.name)} (${approvals.filter((h) => (h.changed_by || '') === a.id).length})</option>`).join('')}</select>
              </div>${approvals.map(approvalRow).join('')}<p class="muted small join-empty" hidden>Nenhuma aprovação com esse filtro.</p>`
              : '<p class="muted">Nenhuma aprovação registrada ainda.</p>'}</div>
          </details>` : ''}
          ${isOfficer() ? '<p class="muted small mb-help">Novos membros aparecem aqui depois do primeiro login com o Discord. Só o líder pode promover oficiais. Telefones são visíveis apenas para oficiais e líder.</p>' : ''}
        </div>
      </div>
    </div>`;
    renderHeader('members'); // atualiza o seletor "Respondendo como" (ex.: conta pilotada recém-aprovada)

    const reload = () => viewMembers(true);
    const change = async (id, role, msg, undo) => {
      try { await api.setRole(id, role); toast(msg, false, undo); await reload(); } catch (e) { fail(e); await reload(); }
    };
    const applySearch = () => {
      const q = norm(M.q);
      const clsQ = q ? CLASSES.find((c) => norm(c.label) === q || norm(c.short) === q) : null;
      const hit = (r) => !q || (clsQ ? r.dataset.cls === clsQ.key : r.dataset.search.includes(q));
      main.querySelectorAll('.member[data-search]').forEach((r) => {
        const inList = !!r.closest('.mb-list');
        r.hidden = !hit(r) || (inList && !!M.f && !` ${r.dataset.flags} `.includes(` ${M.f} `));
      });
      // Se a busca encontrar algum ex-membro, abre a lista deles
      const fb = $('#mb-sec-former');
      if (fb && q) fb.open = [...fb.querySelectorAll('.member')].some((r) => !r.hidden);
      // Histórico de aprovações: filtra pela busca e por quem aprovou
      const rows = [...main.querySelectorAll('.join-row')];
      rows.forEach((r) => { r.hidden = !hit(r) || (M.joinBy !== '*' && r.dataset.by !== M.joinBy); });
      const empty = main.querySelector('.join-empty');
      if (empty) empty.hidden = rows.some((r) => !r.hidden);
      // Quantos aparecem na lista de ativos
      const listRows = [...main.querySelectorAll('.mb-list .member')];
      const shown = listRows.filter((r) => !r.hidden).length;
      const cnt = main.querySelector('.mb-count');
      const elsewhere = q ? [['pilots', 'Só pilotos'], ['former', 'Ex-membros'], ['join', 'Aprovações']]
        .map(([id, label]) => [label, [...(main.querySelector(`#mb-sec-${id}`)?.querySelectorAll('.member, .join-row') || [])].filter((r) => !r.hidden).length, id])
        .filter(([, n]) => n) : [];
      const fLabel = M.f ? FILTERS.find(([f]) => f === M.f)?.[1] : '';
      const qLabel = clsQ ? `Classe ${clsQ.label}` : (q ? `“${M.q.trim()}”` : '');
      const why = [fLabel, qLabel].filter(Boolean).join(' + ');
      if (cnt) {
        cnt.innerHTML = q || M.f ? `${esc(why)}: mostrando ${shown} de ${listRows.length}${elsewhere.length ? ` · também ${elsewhere.map(([label, n, id]) => `<button type="button" class="mb-goto" data-mb-goto="${id}">${n} em ${esc(label)}</button>`).join(', ')}` : ''}` : '';
        cnt.querySelectorAll('[data-mb-goto]').forEach((b) => b.addEventListener('click', () => {
          const sec = $(`#mb-sec-${b.dataset.mbGoto}`);
          if (!sec) return;
          if (sec.tagName === 'DETAILS') sec.open = true;
          sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        }));
      }
      const emptyTxt = main.querySelector('.mb-empty > span');
      const who = clsQ ? `da classe ${clsQ.label}` : `com ${qLabel}`;
      if (emptyTxt) emptyTxt.textContent = q && M.f ? `Ninguém ${who} no filtro “${fLabel}”.` : q ? `Nenhum membro ativo ${who}.` : 'Nenhum membro ativo com esse filtro.';
      main.querySelector('.mb-list').hidden = !shown;
      main.querySelector('.mb-empty').hidden = !!shown;
    };
    $('#mb-sec-join')?.addEventListener('toggle', (e) => { M.joinOpen = e.target.open; });
    $('#mb-sec-pilots')?.addEventListener('toggle', (e) => { M.pilotOpen = e.target.open; });
    $('#mb-sec-former')?.addEventListener('toggle', (e) => { M.formerOpen = e.target.open; });
    $('#join-by')?.addEventListener('change', (e) => { M.joinBy = e.target.value; applySearch(); });
    $('#m-search')?.addEventListener('input', (e) => { M.q = e.target.value; applySearch(); });
    $('#mb-clear')?.addEventListener('click', () => {
      M.f = ''; M.q = '';
      const si = $('#m-search'); if (si) si.value = '';
      main.querySelectorAll('[data-mb-f]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mbF === '')));
      applySearch();
      main.querySelector('[data-mb-f=""]')?.focus();
    });
    const applySort = () => {
      const body = main.querySelector('.mb-table tbody');
      if (!body) return;
      const k = M.sort;
      const rowsS = [...body.rows];
      const val = (r) => (r.dataset[k] === '' ? null : Number(r.dataset[k]));
      rowsS.sort((a, b) => {
        if (!k) return a.dataset.order - b.dataset.order;
        if (k === 'name') return M.dir * a.dataset.name.localeCompare(b.dataset.name, 'pt-BR');
        if (k === 'class') {
          if (!a.dataset.clsname !== !b.dataset.clsname) return a.dataset.clsname ? -1 : 1; // sem classe por último
          return M.dir * a.dataset.clsname.localeCompare(b.dataset.clsname, 'pt-BR') || a.dataset.name.localeCompare(b.dataset.name, 'pt-BR');
        }
        const x = val(a); const y = val(b);
        if (x === null || y === null) return (x === null) - (y === null); // sem valor por último
        return M.dir * (x - y) || a.dataset.name.localeCompare(b.dataset.name, 'pt-BR');
      });
      body.append(...rowsS);
      main.querySelectorAll('.mb-table th[aria-sort]').forEach((th) => {
        const key = th.querySelector('[data-mb-sort]')?.dataset.mbSort;
        th.setAttribute('aria-sort', key === k ? (M.dir > 0 ? 'ascending' : 'descending') : 'none');
      });
      // A lista do celular só mostra as ordens "padrão" (atributos do maior para o menor)
      const sel = $('#mb-sort-sel');
      if (sel) {
        const plain = !k || (k.startsWith('a') ? M.dir < 0 : M.dir > 0);
        const rev = sel.querySelector('option[value="__rev"]');
        if (!plain && rev) rev.textContent = k.startsWith('a') ? `${ATTRS[+k.slice(1)].label} (menor primeiro)` : `${k === 'name' ? 'Nome' : 'Classe'} (Z–A)`;
        sel.value = plain ? k : '__rev';
      }
    };
    main.querySelectorAll('[data-mb-sort]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.mbSort;
      // 1º clique: atributos do maior para o menor, nome e classe em ordem alfabética.
      // 2º clique inverte. 3º clique volta à ordem original (por cargo, líder no topo).
      const first = k.startsWith('a') ? -1 : 1;
      if (M.sort !== k) { M.sort = k; M.dir = first; } else if (M.dir === first) M.dir = -first; else { M.sort = ''; M.dir = 1; }
      applySort();
    }));
    $('#mb-sort-sel')?.addEventListener('change', (e) => {
      if (e.target.value === '__rev') return;
      M.sort = e.target.value; M.dir = M.sort.startsWith('a') ? -1 : 1;
      applySort();
    });
    main.querySelectorAll('[data-mb-f]').forEach((b) => b.addEventListener('click', () => {
      M.f = M.f === b.dataset.mbF ? '' : b.dataset.mbF;
      main.querySelectorAll('[data-mb-f]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mbF === M.f)));
      applySearch();
    }));
    // Estatísticas: só carregam quando o painel é aberto (e lembram se estava aberto)
    const statsBox = $('#mb-sec-stats');
    if (statsBox) {
      let loaded = false;
      const load = () => { if (!loaded) { loaded = true; renderClanStats($('#clan-stats')).catch((e) => { loaded = false; fail(e); }); } };
      statsBox.addEventListener('toggle', () => { S.open = statsBox.open; if (statsBox.open) load(); });
      if (statsBox.open) load();
    }
    // Clique na linha abre o perfil (exceto em botões, seletores e links)
    main.querySelectorAll('.member[data-profile]').forEach((r) => r.addEventListener('click', (e) => {
      if (e.target.closest('a, button, select, input, label')) return;
      location.hash = `#/membro/${encodeURIComponent(r.dataset.profile)}`;
    }));
    applySort();
    applySearch();
    railTrack('members', main, 'mb-sec-');
    main.querySelectorAll('[data-history]').forEach((b) => b.addEventListener('click', () => {
      openHistory(state.members.find((x) => x.id === b.dataset.history), histBy[b.dataset.history] || []);
    }));
    main.querySelectorAll('[data-edit-member]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const m = [...pending, ...active, ...former].find((x) => x.id === b.dataset.editMember);
      if (m) openMemberEdit(m, reload);
    }));
    $('#btn-csv')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { await exportMembersCsv(phones); } catch (err) { fail(err); } finally { e.target.disabled = false; }
    });
    main.querySelectorAll('[data-approve]').forEach((b) => b.addEventListener('click', () => change(b.dataset.approve, 'member', 'Membro aprovado')));
    const decide = (approve) => (b) => b.addEventListener('click', async () => {
      const [acc, pilot] = (approve ? b.dataset.prApprove : b.dataset.prDeny).split('|');
      try { await api.decidePilotAccess(acc, pilot, approve); toast(approve ? 'Piloto aprovado' : 'Pedido recusado'); await reload(); } catch (e) { fail(e); }
    });
    main.querySelectorAll('[data-pr-approve]').forEach(decide(true));
    bindLeaveDecisions(reload);
    main.querySelectorAll('[data-pr-deny]').forEach(decide(false));
    main.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => {
      openRemoveDialog(state.members.find((x) => x.id === b.dataset.remove), reload);
    }));
    main.querySelectorAll('[data-readmit]').forEach((b) => b.addEventListener('click', async () => {
      const m = state.members.find((x) => x.id === b.dataset.readmit);
      if (await confirmDialog(`Readmitir ${displayName(m)} como Membro? O histórico anterior continua guardado.`, 'Readmitir')) change(m.id, 'member', 'Membro readmitido');
    }));
    // Mudar cargo: quando envolve liderança, pede confirmação; depois, o aviso oferece "Desfazer"
    main.querySelectorAll('[data-role]').forEach((s) => s.addEventListener('change', async () => {
      const m = state.members.find((x) => x.id === s.dataset.role);
      const from = m.role; const to = s.value;
      if (to === 'former') { s.value = from; openRemoveDialog(m, reload); return; }
      const name = displayName(m);
      if ([from, to].some((r) => r === 'officer' || r === 'leader')) {
        const what = to === 'member' ? 'Perde o acesso às áreas da liderança (como esta página e os telefones).'
          : to === 'leader' ? 'Passa a ter os poderes de líder, inclusive mudar o cargo de outras pessoas.'
            : 'Passa a ver as áreas da liderança (como esta página e os telefones).';
        const ok = await confirmDialogHtml(`<h2>Mudar cargo</h2><p><b>${esc(name)}</b> passa de <b>${ROLE_LABEL[from]}</b> para <b>${ROLE_LABEL[to]}</b>.</p><p class="muted small">${what}</p>`, 'Mudar cargo');
        if (!ok) { s.value = from; return; }
      }
      change(m.id, to, `${name} agora é ${ROLE_LABEL[to]}`, {
        label: 'Desfazer',
        run: () => change(m.id, from, `${name} voltou a ser ${ROLE_LABEL[from]}`),
      });
    }));
    if (keep) {
      window.scrollTo(0, keepY);
      if (fSel) main.querySelector(fSel)?.focus({ preventScroll: true });
    }
  }

  // =====================================================================
  //  Formulários
  // =====================================================================

  // Horário sugerido e dias permitidos por tipo de evento (0 = domingo … 6 = sábado)
  const TYPE_SCHEDULE = [
    { match: 'guerra das sombras', time: '19:30', days: [4, 6], label: 'quintas e sábados' },
    { match: 'vigilia', time: '20:00', days: [0], label: 'domingos' },
  ];
  const typeSchedule = (typeId) => {
    const n = norm(state.types.find((t) => t.id === Number(typeId))?.name);
    return n ? TYPE_SCHEDULE.find((r) => n.includes(r.match)) || null : null;
  };
  const ymdOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  function openEventForm(ev) {
    const editing = !!ev;
    let start = ev?.starts_at;
    if (!start) { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(20, 0, 0, 0); start = d.toISOString(); }
    openDialog(`
      <form id="ev-form" class="stack">
        <h2>${editing ? 'Editar evento' : 'Novo evento'}</h2>
        <div class="field">
          <label for="f-title">Nome do evento</label>
          <input id="f-title" list="f-suggestions" required maxlength="100" value="${esc(ev?.title || '')}" placeholder="Ex.: Guerra das Sombras">
          <datalist id="f-suggestions">${[...new Set([...state.types.map((t) => t.name).filter((n) => norm(n) !== 'outros'), ...EVENT_SUGGESTIONS])].map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
        </div>
        <div class="field">
          <label for="f-type">Tipo do evento</label>
          <select id="f-type" required>
            <option value="" disabled hidden ${ev?.type_id ? '' : 'selected'}>Selecione o tipo…</option>
            ${state.types.map((t) => `<option value="${t.id}" ${t.id === ev?.type_id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
          </select>
          <div class="muted small field-hint">Agrupa os eventos no painel de Frequência. Novos tipos são cadastrados na tabela <code>event_types</code>.</div>
        </div>
        <div class="grid2">
          <div class="field"><label for="f-date">Data</label><span id="f-date-box"></span></div>
          <div class="field"><label for="f-time">Hora</label><input id="f-time" type="time" required value="${toLocalInput(start).slice(11, 16)}"></div>
        </div>
        <div class="muted small field-hint" id="f-days-hint" hidden></div>
        ${editing ? '' : `<div class="field"><label for="f-weeks">Repetir por quantas semanas</label>
          <select id="f-weeks">${[1, 2, 3, 4, 6, 8, 12].map((n) => `<option value="${n}">${n === 1 ? 'Só esta vez' : `${n} semanas`}</option>`).join('')}</select></div>`}
        ${editing ? '' : `<div class="field"><label for="f-format">Formato dos times <span class="muted small">(pode escolher depois)</span></label>
          <select id="f-format"><option value="">Sem times</option><option value="guerra">Guerra (12 times)</option><option value="rito">Outros (até 10 times)</option></select></div>`}
        <div class="field">
          <label for="f-close">Prazo para responder</label>
          <select id="f-close">
            ${RSVP_CLOSE_OPTIONS.map(([v, l]) => `<option value="${v ?? ''}" ${(editing ? (ev.rsvp_close_minutes ?? null) : DEFAULT_RSVP_CLOSE) === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
          <div class="muted small field-hint">Depois do prazo, os membros não conseguem mais mudar a resposta (quem estiver escalado pode pedir para sair).</div>
        </div>
        <div class="field">
          <label for="f-desc">Detalhes <span class="muted small">(opcional)</span></label>
          <textarea id="f-desc" maxlength="1000" placeholder="Horário de chegada, requisitos, estratégia…">${esc(ev?.description || '')}</textarea>
        </div>
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">${editing ? 'Salvar' : 'Criar'}</button>
        </div>
      </form>`, (d) => {
      const titleInput = $('#f-title', d);
      const fmt = $('#f-format', d);
      const typeSel = $('#f-type', d);
      // Sugere o formato dos times pelo tipo/nome do evento
      const suggestFormat = () => {
        if (!fmt || fmt.dataset.touched) return;
        const t = norm(`${typeSel.selectedOptions[0]?.value ? typeSel.selectedOptions[0].textContent : ''} ${titleInput.value}`);
        fmt.value = t.includes('guerra') ? 'guerra' : t.includes('rito') ? 'rito' : '';
      };
      // Sugere o tipo pelo nome digitado, até o oficial escolher um manualmente
      titleInput.addEventListener('input', () => {
        if (!typeSel.dataset.touched && !editing) {
          const g = guessTypeId(titleInput.value, state.types);
          const before = typeSel.value;
          typeSel.value = g ? String(g) : '';
          if (typeSel.value !== before) renderDate(true);
        }
        suggestFormat();
      });
      // Data e hora conforme o tipo: Guerra das Sombras só às quintas e sábados (19:30), Vigília só aos domingos (20:00)
      const timeInput = $('#f-time', d);
      const hint = $('#f-days-hint', d);
      let curDate = toLocalInput(start).slice(0, 10);
      timeInput.addEventListener('input', () => { timeInput.dataset.touched = '1'; });
      const renderDate = (applyTime) => {
        const box = $('#f-date-box', d);
        const prevVal = $('#f-date', d)?.value;
        if (prevVal) curDate = prevVal;
        const rule = typeSchedule(typeSel.value);
        if (!rule) {
          box.innerHTML = `<input id="f-date" type="date" required value="${curDate}">`;
          hint.hidden = true;
        } else {
          const opts = [];
          const day = new Date(); day.setHours(12, 0, 0, 0);
          for (let i = 0; opts.length < 16 && i < 120; i++, day.setDate(day.getDate() + 1)) {
            if (rule.days.includes(day.getDay())) opts.push(ymdOf(day));
          }
          // Na edição, mantém a data atual do evento mesmo fora da regra
          if (editing && !opts.includes(curDate)) opts.unshift(curDate);
          const sel = opts.includes(curDate) ? curDate : opts[0];
          const label = (v) => new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
          box.innerHTML = `<select id="f-date" required>${opts.map((v) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${esc(label(v))}</option>`).join('')}</select>`;
          hint.textContent = `${typeSel.selectedOptions[0]?.textContent || 'Este tipo'}: só ${rule.label}, às ${rule.time}.`;
          hint.hidden = false;
          if (applyTime && !timeInput.dataset.touched) timeInput.value = rule.time;
        }
      };
      renderDate(!editing);
      typeSel.addEventListener('change', () => { typeSel.dataset.touched = '1'; suggestFormat(); renderDate(true); });
      fmt?.addEventListener('change', () => { fmt.dataset.touched = '1'; });

      $('#ev-form', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        const title = titleInput.value.trim();
        const description = $('#f-desc', d).value.trim() || null;
        const startDate = new Date(`${$('#f-date', d).value}T${timeInput.value}`);
        const type_id = Number(typeSel.value) || null;
        const closeVal = $('#f-close', d).value;
        const rsvp_close_minutes = closeVal === '' ? null : Number(closeVal);
        if (!title || !type_id || Number.isNaN(startDate.getTime())) return;
        submit.disabled = true;
        try {
          if (editing) {
            await api.updateEvent(ev.id, { title, description, type_id, rsvp_close_minutes, starts_at: startDate.toISOString() });
            toast('Evento atualizado');
          } else {
            const weeks = Number($('#f-weeks', d).value);
            const team_format = fmt.value || null;
            const rows = Array.from({ length: weeks }, (_, i) => {
              const s = new Date(startDate); s.setDate(s.getDate() + 7 * i);
              return { title, description, type_id, rsvp_close_minutes, starts_at: s.toISOString(), team_format, team_count: RITE_MAX };
            });
            await api.createEvents(rows);
            toast(weeks > 1 ? `${weeks} eventos criados` : 'Evento criado');
          }
          dlg.close();
          route();
        } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  // Recorta a imagem em quadrado (centro) e reduz para 256×256 antes de enviar
  async function squareAvatar(file, size = 256) {
    const img = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const i = new Image();
      i.onload = () => { URL.revokeObjectURL(url); resolve(i); };
      i.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem inválida')); };
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error('imagem inválida');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    const toBlob = (type, q) => new Promise((r) => canvas.toBlob(r, type, q));
    let blob = await toBlob('image/webp', 0.88);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.9);
    if (!blob) throw new Error('falha ao converter');
    return blob;
  }

  // Foto de perfil: salva na hora e atualiza o topo e a lista de membros
  async function saveAvatar(blob, hidden, msg) {
    const url = await api.setAvatar(blob, hidden);
    const patch = { custom_avatar_url: url, avatar_hidden: !blob && hidden };
    Object.assign(state.me, patch);
    const m = memberById(state.me.id);
    if (m) Object.assign(m, patch);
    toast(msg);
    renderHeader(currentRouteKey());
  }
  // Abre o seletor de arquivos do aparelho (celular: galeria ou câmera)
  function pickImageFile(onFile) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => { const f = input.files?.[0]; if (f) onFile(f); }, { once: true });
    input.click();
  }
  // Recorta e envia a foto escolhida. Devolve true se a foto foi trocada.
  async function uploadAvatarFile(file) {
    // Alguns celulares não informam o tipo do arquivo: nesse caso, tenta ler mesmo assim
    if (file.type && !file.type.startsWith('image/')) { toast('Escolha um arquivo de imagem (JPG, PNG ou WebP)', true); return false; }
    if (file.size > 15 * 1024 * 1024) { toast('Imagem muito grande (máximo 15 MB)', true); return false; }
    let blob;
    try { blob = await squareAvatar(file); } catch {
      toast('Não foi possível ler esta imagem. Use uma foto JPG ou PNG (no iPhone, se for HEIC, tire um print da foto e envie o print).', true);
      return false;
    }
    await saveAvatar(blob, false, 'Foto de perfil atualizada');
    return true;
  }
  const photoBlockHtml = (me) => `
    <span id="pf-avatar">${avatar(me, 'xl')}</span>
    <div class="stack" style="gap:6px">
      <div><strong>${esc(me.discord_name)}</strong><div class="muted small">${ROLE_LABEL[me.role]}</div></div>
      <div class="row pf-photo-btns" style="gap:6px">
        <button type="button" class="btn small" id="pf-pick">📷 ${me.custom_avatar_url ? 'Trocar foto' : 'Enviar foto'}</button>
        ${!me.avatar_hidden && (me.custom_avatar_url || me.avatar_url) ? '<button type="button" class="btn small ghost danger" id="pf-remove">Remover foto</button>' : ''}
        ${(me.custom_avatar_url || me.avatar_hidden) && me.avatar_url ? '<button type="button" class="btn small ghost" id="pf-discord">Usar foto do Discord</button>' : ''}
      </div>
      <div class="muted small">Use uma foto do seu computador ou celular. Ela é recortada em quadrado e salva na hora; o resto do formulário continua como está.</div>
    </div>`;

  async function openProfile() {
    const me = state.me;
    let phone = '';
    try { phone = await api.myPhone(); } catch (e) { console.error(e); }
    openDialog(`
      <form id="pf" class="stack">
        <h2>Meu perfil</h2>
        <div class="row pf-photo">${photoBlockHtml(me)}</div>
        <div class="grid2">
          <div class="field">
            <label for="f-game">Nome do personagem</label>
            <input id="f-game" maxlength="40" value="${esc(me.game_name || '')}" placeholder="Seu nome no jogo">
          </div>
          <div class="field">
            <label for="f-phone">Telefone <span class="muted small">(opcional)</span></label>
            <input id="f-phone" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" value="${esc(phone || '')}" placeholder="(11) 91234-5678">
          </div>
        </div>
        ${buildFields(me, false)}
        <p class="muted small" style="margin:0">Seu telefone só é visível para os oficiais e o líder.</p>
        <div class="row end">
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`, (d) => {
      // Foto: salva na hora e só o bloco da foto é redesenhado. O que já foi digitado
      // no formulário (nome, telefone, classe e atributos) não é apagado.
      const photo = $('.pf-photo', d);
      const busy = (on) => photo.querySelectorAll('.btn').forEach((b) => { b.disabled = on; b.classList.toggle('disabled', on); });
      const redraw = () => { photo.innerHTML = photoBlockHtml(state.me); bindPhoto(); };
      const run = async (fn) => {
        busy(true);
        try { await fn(); redraw(); } catch (err) { fail(err); busy(false); }
      };
      function bindPhoto() {
        $('#pf-pick', photo).addEventListener('click', () => pickImageFile((file) => run(() => uploadAvatarFile(file))));
        $('#pf-discord', photo)?.addEventListener('click', () => run(() => saveAvatar(null, false, 'Voltou a foto do Discord')));
        // Confirmação dentro do próprio bloco (sem trocar a janela do formulário)
        $('#pf-remove', photo)?.addEventListener('click', () => {
          const btns = $('.pf-photo-btns', photo);
          btns.innerHTML = `<span class="small">Remover sua foto? No lugar dela aparece a inicial do seu nome.</span>
            <button type="button" class="btn small ghost" id="pf-rm-no">Cancelar</button>
            <button type="button" class="btn small danger" id="pf-rm-yes">Remover foto</button>`;
          $('#pf-rm-no', photo).addEventListener('click', redraw);
          $('#pf-rm-yes', photo).addEventListener('click', () => run(() => saveAvatar(null, true, 'Foto removida')));
        });
      }
      bindPhoto();
      $('#pf', d).addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = $('button[type=submit]', d);
        submit.disabled = true;
        try {
          await api.saveProfile({ game_name: $('#f-game', d).value.trim() || null, ...readBuild(d) }, $('#f-phone', d).value.trim());
          dlg.close();
          toast('Perfil salvo');
          await boot();
        } catch (err) { fail(err); submit.disabled = false; }
      });
    });
  }

  // =====================================================================
  //  Navegação
  // =====================================================================

  // =====================================================================
  //  Sininho: só as pendências de cada pessoa (somem quando resolvidas)
  // =====================================================================
  state.bellUp = []; state.bellPast = [];
  const BELL_ATT_DAYS = 14; // presença sem registro: só eventos dos últimos 14 dias
  // ---------- Medalhas ----------
  // 🔥 sequência atual de presenças · 📅 meses perfeitos · 📈 Ressonância ganha (registrada no site)
  // Pedidos para sair do clã (se o SQL novo ainda não foi rodado, fica vazio)
  async function loadLeaves() {
    try { state.leaves = await api.leaves(); } catch { state.leaves = []; }
  }
  const pendingLeaves = () => (state.leaves || []).filter((l) => l.status === 'pending');
  // Pedi para sair do clã (minha própria conta): o site fica bloqueado até a decisão
  const myLeave = () => (state.user ? pendingLeaves().find((l) => l.user_id === state.user.id) : null);
  const memberUI = () => isMember() && !myLeave();
  // Posso decidir este pedido? (líder sempre; oficial só de membro comum e com a permissão)
  const canDecideLeave = (l) => !canActAs(l.user_id) && (isLeader() || (can('leave_approve') && memberById(l.user_id)?.role === 'member'));
  async function loadBadges() {
    try { state.badges = Object.fromEntries((await api.badges()).map((b) => [b.user_id, b])); } catch { state.badges = {}; }
  }
  const STREAK_LV = [50, 20, 10, 5];
  // Evolução: quanto mais Ressonância ganha, mais setas
  const GAIN_LV = [[2000, '+2.000', 4], [1000, '+1.000', 3], [500, '+500', 2]];
  // Posição no Rank de força (recalcula só quando a lista de membros muda)
  let rankCache = { list: null, pos: {} };
  function rankPos(id) {
    if (rankCache.list !== state.members) {
      rankCache = { list: state.members, pos: Object.fromEntries(powerRanking().map((r, i) => [r.m.id, i + 1])) };
    }
    return rankCache.pos[id] || 0;
  }
  const RANK_MEDAL = { 1: ['gold', 'ouro'], 2: ['silver', 'prata'], 3: ['bronze', 'bronze'] };
  // Medalhas ao lado do nome, na ordem: rank → sequência → mês perfeito → evolução (no máximo "max")
  function medalsHtml(id, max = 3) {
    const out = [];
    const pos = rankPos(id);
    if (RANK_MEDAL[pos]) out.push(`<span class="medal m-rank m-${RANK_MEDAL[pos][0]}" title="Coroa de ${RANK_MEDAL[pos][1]}: ${pos}º lugar no Rank de força do clã"><i>👑</i>${pos}º</span>`);
    else if (pos && pos <= 10) out.push(`<span class="medal m-top10" title="Top 10 do Rank de força do clã (${pos}º lugar)">⭐Top 10</span>`);
    const b = state.badges?.[id];
    if (!b) return out.length ? ` <span class="medals">${out.slice(0, max).join('')}</span>` : '';
    const s = STREAK_LV.find((n) => b.streak >= n);
    if (s) out.push(`<span class="medal m-streak" title="Sequência: ${s}+ presenças seguidas (atual: ${b.streak})">🔥${s}</span>`);
    if (b.perfect_months > 0) out.push(`<span class="medal m-month" title="Mês perfeito: 100% de presença em ${b.perfect_months} ${b.perfect_months === 1 ? 'mês' : 'meses'} (mínimo 4 eventos no mês)">📅${b.perfect_months > 1 ? `×${b.perfect_months}` : ''}</span>`);
    const g = GAIN_LV.find(([n]) => b.res_gain >= n);
    if (g) out.push(`<span class="medal m-gain" title="Evolução: ${g[1]} de Ressonância registrada no site (total: +${fmtNum(b.res_gain)})"><img src="img/evolucao-${g[2]}.png" alt="Evolução ${g[1]}"></span>`);
    return out.length ? ` <span class="medals">${out.slice(0, max).join('')}</span>` : '';
  }

  async function loadBell() {
    if (!state.user || !isMember()) { state.bellUp = []; state.bellPast = []; return; }
    const [up, past] = await Promise.all([
      api.events(false).catch(() => null),
      can('attendance') ? api.pendingAttendance(new Date(Date.now() - BELL_ATT_DAYS * 86400e3).toISOString()).catch(() => []) : [],
    ]);
    state.bellUp = up || []; state.bellPast = past || [];
    state.bellUpOk = !!up; // a página de próximos pode reaproveitar esta lista
    await loadNotices();
  }
  let bellTimer = null;
  function refreshBellSoon() {
    clearTimeout(bellTimer);
    bellTimer = setTimeout(async () => {
      if (!state.user || !isMember()) return;
      try {
        await Promise.all([
          loadBell(), loadRecruits(), loadTickets(), isOfficer() ? loadPerms() : null,
          api.pilots().then((p) => { state.pilots = p; }).catch(() => {}),
          isOfficer() ? api.members().then((m) => { state.members = m; }).catch(() => {}) : null,
        ]);
      } catch (e) { console.warn('sininho', e); }
      renderBell();
    }, 400);
  }
  // Solicitações do oficial já decididas pelo líder e ainda não vistas
  const reqSeenKey = () => `req-seen-${state.user?.id}`;
  const reqSeen = () => { try { return localStorage.getItem(reqSeenKey()) || ''; } catch { return ''; } };
  const markReqSeen = () => { try { localStorage.setItem(reqSeenKey(), new Date().toISOString()); } catch { /* ignora */ } };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  function bellItems() {
    const me = state.user.id;
    const mine = []; const lead = [];
    // --- Para mim ---
    const accs = answerAccounts();
    state.bellUp.filter((ev) => rsvpOpen(ev)).forEach((ev) => {
      const missing = accs.filter((a) => !ev.rsvps.some((r) => r.user_id === a.id));
      if (!missing.length) return;
      const who = accs.length > 1 ? ` · ${missing.map((a) => (a.id === me ? 'você' : esc(displayName(a)))).join(', ')}` : '';
      const d = rsvpDeadline(ev);
      mine.push({ icon: '📅', text: `Responder: <b>${esc(ev.title)}</b>`, sub: `${esc(fmtWhenShort(ev.starts_at))}${d ? ` · responda até ${esc(fmtDeadline(d))}` : ''}${who}`, href: `#/evento/${ev.id}` });
    });
    (state.tickets || []).filter(ticketHasNews).forEach((t) => {
      mine.push({ icon: '💬', text: `A staff respondeu seu ticket <b>${esc(t.title)}</b>`, sub: 'Toque para ver a resposta', href: `#/ticket/${t.id}` });
    });
    (state.recruits || []).filter((r) => isMyRecruit(r) && r.status === 'open' && recruitApps(r, 'applied').length).forEach((r) => {
      mine.push({ icon: '📣', text: `${plural(recruitApps(r, 'applied').length, 'candidato aguardando', 'candidatos aguardando')} você`, sub: `Recrutamento “${esc(r.title)}”`, href: `#/recrutamento/${r.id}` });
    });
    (state.pilots || []).filter((p) => p.account_id === me && p.status === 'pending').forEach((p) => {
      mine.push({ icon: '🧑‍✈️', text: `<b>${esc(nameOf(p.pilot_id))}</b> pediu para pilotar sua conta`, href: '#/perfil' });
    });
    if (hasUnreadNews()) mine.push({ icon: '📰', text: 'Edição nova do <b>Malah News</b>', href: '#/news' });
    (state.notices || []).forEach((n) => {
      mine.push({ icon: '⚠️', text: `<b>${esc(noticeTitle(n))}</b>`, sub: 'Entre em contato com a staff', href: '#/perfil' });
    });

    // --- Liderança (conforme as Configurações do líder) ---
    if (isOfficer()) {
      if (can('member_approve')) {
        const n = state.members.filter((m) => m.role === 'pending').length;
        if (n) lead.push({ icon: '🙋', text: `${plural(n, 'membro aguardando', 'membros aguardando')} aprovação`, href: '#/membros' });
      }
      if (can('pilots')) {
        const n = (state.pilots || []).filter((p) => p.status === 'pending' && p.account_id !== me).length;
        if (n) lead.push({ icon: '🧑‍✈️', text: `${plural(n, 'pedido de piloto', 'pedidos de piloto')}`, href: '#/membros' });
      }
      if (can('withdraw_decide')) {
        state.bellUp.forEach((ev) => {
          const n = ev.rsvps.filter((r) => r.going && r.withdraw_requested_at).length;
          if (n) lead.push({ icon: '🚪', text: `${plural(n, 'pedido de saída', 'pedidos de saída')}: <b>${esc(ev.title)}</b>`, sub: esc(fmtWhenShort(ev.starts_at)), href: `#/evento/${ev.id}` });
        });
      }
      if (can('attendance')) {
        const since = Date.now() - BELL_ATT_DAYS * 86400e3;
        const seen = new Set();
        [...state.bellPast, ...state.bellUp].filter((ev) => hasStarted(ev) && Date.parse(ev.starts_at) >= since && !(ev.attendance || []).length)
          .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))
          .forEach((ev) => {
            if (seen.has(ev.id)) return; seen.add(ev.id);
            lead.push({ icon: '✅', text: `Registrar presença: <b>${esc(ev.title)}</b>`, sub: esc(fmtWhenShort(ev.starts_at)), href: `#/evento/${ev.id}` });
          });
      }
      (state.recruits || []).filter((r) => canApproveRecruit(r) && !isMyRecruit(r)).forEach((r) => {
        lead.push({ icon: '📣', text: `Aprovar recrutamento <b>${esc(r.title)}</b>`, sub: `Criado por ${esc(nameOf(r.created_by))}`, href: `#/recrutamento/${r.id}` });
      });
      pendingLeaves().filter((l) => ACTIVE_ROLES.includes(memberById(l.user_id)?.role) && canDecideLeave(l)).forEach((l) => {
        lead.push({ icon: '🚪', text: `<b>${esc(nameOf(l.user_id))}</b> pediu para sair do clã`, sub: `“${esc(l.reason)}”`, href: '#/membros' });
      });
      if (supportOn()) {
        const all = state.tickets || [];
        const nNew = all.filter(SUP_PICK.triage).length;
        const nMine = all.filter((t) => SUP_PICK.p_return(t) && attendedByMe(t)).length;
        if (nNew) lead.push({ icon: '🎫', text: `${plural(nNew, 'ticket na triagem', 'tickets na triagem')}`, href: '#/atendimento', sup: 'triage' });
        if (nMine) lead.push({ icon: '🎫', text: `${plural(nMine, 'ticket pendente', 'tickets pendentes')} de retorno com você`, sub: 'O solicitante respondeu', href: '#/atendimento', sup: 'p_return:me' });
      }
      if (isLeader()) {
        const n = pendingRequests().length;
        if (n) lead.push({ icon: '⚙️', text: `${plural(n, 'solicitação', 'solicitações')} dos oficiais`, href: '#/config' });
      } else {
        const last = reqSeen();
        perms.requests.filter((r) => r.requested_by === me && r.status !== 'pending' && r.decided_at && r.decided_at > last).forEach((r) => {
          lead.push({ icon: r.status === 'approved' ? '👍' : '👎', text: `Sua solicitação foi <b>${{ approved: 'aprovada', rejected: 'recusada', failed: 'não aplicada' }[r.status] || esc(r.status)}</b>`, sub: esc(r.summary || ''), href: '#/solicitacoes' });
        });
      }
    }
    return { mine, lead };
  }

  let bellOpen = false;
  function renderBell() {
    updateHelpFab();
    const wrap = $('#bell-wrap');
    if (!wrap) return;
    const { mine, lead } = bellItems();
    const total = mine.length + lead.length;
    const row = (i) => `<a class="bell-item" href="${i.href}"${i.sup ? ` data-sup="${i.sup}"` : ''}>
        <span class="bell-ic" aria-hidden="true">${i.icon}</span>
        <span class="bell-tx"><span>${i.text}</span>${i.sub ? `<span class="muted small">${i.sub}</span>` : ''}</span></a>`;
    const group = (title, list) => (list.length ? `<div class="bell-group"><div class="bell-gt">${title}</div>${list.map(row).join('')}</div>` : '');
    wrap.innerHTML = `<button class="bell${total ? ' has' : ''}" id="btn-bell" type="button" aria-haspopup="true" aria-expanded="${bellOpen}"
        title="${total ? plural(total, 'pendência', 'pendências') : 'Nenhuma pendência'}" aria-label="Pendências${total ? ` (${total})` : ''}">
        <span aria-hidden="true">🔔</span>${total ? `<span class="bell-count">${total > 99 ? '99+' : total}</span>` : ''}</button>
      <div class="bell-pop" ${bellOpen ? '' : 'hidden'}>
        <div class="bell-head">Pendências ${total ? `<span class="bell-total">${total}</span>` : ''}</div>
        ${total ? group('Para você', mine) + group('Liderança', lead) : '<p class="bell-empty muted">✨ Tudo em dia! Nenhuma pendência.</p>'}
      </div>`;
    $('#btn-bell').addEventListener('click', (e) => { e.stopPropagation(); bellOpen = !bellOpen; renderBell(); });
    wrap.querySelectorAll('.bell-item').forEach((a) => a.addEventListener('click', () => {
      if (a.dataset.sup) { const [v, who] = a.dataset.sup.split(':'); SUP.view = v; if (who) SUP.me = who === 'me'; }
      bellOpen = false;
      if (a.getAttribute('href') === location.hash) route(); else renderBell();
    }));
  }
  document.addEventListener('click', (e) => { if (bellOpen && !e.target.closest('#bell-wrap')) { bellOpen = false; renderBell(); } });
  document.addEventListener('keydown', (e) => { if (bellOpen && e.key === 'Escape') { bellOpen = false; renderBell(); $('#btn-bell')?.focus(); } });

  function parseRoute() {
    const h = location.hash.replace(/^#/, '') || '/';
    const ev = h.match(/^\/evento\/(\d+)$/);
    const tm = h.match(/^\/evento\/(\d+)\/times$/);
    const pn = h.match(/^\/patch(?:\/([\w-]+))?$/); // patch notes em português
    const mp = h.match(/^\/membro\/([\w%-]+)$/); // perfil de um membro (oficiais e líder)
    const ms = h.match(/^\/minhas-configuracoes(?:\/([\w%-]+))?$/); // configurações da conta (minha ou pilotada)
    const rc = RECRUIT_ON ? h.match(/^\/recrutamento\/(\d+)$/) : null;
    const tk = TICKETS_ON ? h.match(/^\/ticket\/(\d+)$/) : null;
    const key = h === '/passados' ? 'past' : h === '/frequencia' ? 'freq' : h === '/estatisticas' ? 'panel' : h === '/rivais' ? 'rivals' : h === '/inteligencia' ? 'intel' : h === '/news' ? 'news' : pn ? 'patch' : h === '/utils' ? 'utils'
      : h === '/config' ? 'config' : h === '/solicitacoes' ? 'requests'
      : RECRUIT_ON && h === '/recrutamentos' ? 'recruits' : rc ? 'recruits'
      : TICKETS_ON && h === '/tickets' ? 'tickets' : TICKETS_ON && h === '/atendimento' ? 'support' : tk ? 'ticket'
      : h === '/perfil' || ms ? 'profile' : h === '/membros' ? (isOfficer() ? 'members' : 'profile') : mp ? 'members'
      : tm ? 'teams' : ev ? 'event' : 'upcoming';
    return { ev, tm, mp, ms, rc, tk, pn, key };
  }
  const currentRouteKey = () => parseRoute().key;

  async function route() {
    const { ev, tm, mp, ms, rc, tk, pn, key } = parseRoute();
    // Tudo ao mesmo tempo; só o sininho espera as regras do líder (elas dizem quem registra presença)
    state.upFresh = false;
    if (state.user && isMember()) {
      await Promise.all([(async () => { if (isOfficer()) await loadPerms(); await loadBell(); })(), loadRecruits(), loadTickets(), loadBadges(), loadLeaves()]);
      state.upFresh = key === 'upcoming' && state.bellUpOk;
    } else if (state.user && isOfficer()) await loadPerms();
    bellOpen = false;
    renderHeader(key);
    document.body.classList.toggle('route-panel', (key === 'panel' || key === 'rivals' || key === 'intel' || key === 'members' || key === 'freq' || key === 'teams') && !!state.user && isMember()); // visual próprio da área da liderança
    if (!state.user) return viewLogin();
    if (!isMember()) return state.me?.role === 'former' ? viewFormer() : viewPending();
    if (myLeave()) return viewLeaving();
    notifyTicketReplies();
    notifyNotices();
    try {
      if (key === 'past') await viewEvents(true);
      else if (key === 'news') await viewNews();
      else if (key === 'patch') await viewPatch(pn[1]);
      else if (key === 'utils') viewUtils();
      else if (key === 'config') await viewConfig();
      else if (key === 'requests') await viewRequests();
      else if (rc) await viewRecruit(Number(rc[1]));
      else if (tk) await viewTicket(Number(tk[1]));
      else if (key === 'tickets') await viewTickets();
      else if (key === 'support') await viewSupport();
      else if (key === 'recruits') await viewRecruits();
      else if (mp) await viewMyPanel(decodeURIComponent(mp[1]));
      else if (ms) await viewMySettings(ms[1] ? decodeURIComponent(ms[1]) : null);
      else if (key === 'profile') await viewMyPanel();
      else if (key === 'members') await viewMembers();
      else if (key === 'freq') await viewFrequency();
      else if (key === 'panel') await viewPanel();
      else if (key === 'rivals') await viewRivals();
      else if (key === 'intel') await viewIntel();
      else if (key === 'teams') await viewTeams(Number(tm[1]));
      else if (key === 'event') await viewEvent(Number(ev[1]));
      else await viewEvents(false);
    } catch (e) {
      fail(e);
      main.innerHTML = '<div class="card empty">Não foi possível carregar. Tente recarregar a página.</div>';
    }
  }

  // Conta criada pelo código por e-mail: grava o perfil que a pessoa preencheu na tela de login
  async function applySignupProfile() {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem('signup-profile') || 'null'); } catch { saved = null; }
    if (!saved) return;
    try { sessionStorage.removeItem('signup-profile'); } catch { /* ignora */ }
    const mineEmail = String(state.user?.email || '').toLowerCase();
    if (state.me.role !== 'pending' || state.me.game_name || (mineEmail && mineEmail !== saved.email)) return;
    try {
      await api.saveProfile(saved.fields || {}, saved.phone || '');
      state.me = await api.myProfile();
    } catch (e) { console.warn('perfil do cadastro', e); }
  }

  let askedBuild = false;
  // O Supabase avisa "entrou" logo ao abrir, às vezes antes de o início terminar de ver quem é:
  // espera o início em andamento antes de decidir se precisa recomeçar
  let booting = null;
  function boot() { booting = bootRun(); return booting; }
  async function bootRun() {
    loading();
    try {
      state.user = await api.currentUser();
      // Mantém nome e foto do Discord atualizados (as mudanças vão para o histórico)
      if (state.user) { try { await api.syncDiscord(); } catch (e) { console.warn('sync_discord_profile', e); } }
      state.me = state.user ? await api.myProfile() : null;
      if (state.user && !state.me) {
        throw new Error('Perfil não encontrado. Verifique se o schema.sql foi executado no Supabase.');
      }
      if (state.me) await applySignupProfile();
      // Membros, tipos de evento, data do último Malah News (aviso de "novo") e contas pilotadas: tudo junto
      const [members, types, latestNews, pilots] = isMember()
        ? await Promise.all([api.members(), api.eventTypes(), api.latestNewsAt().catch(() => null), api.pilots().catch(() => [])])
        : [[], [], null, []];
      Object.assign(state, { members, types, latestNews, pilots });
      // Conta escolhida para responder (lembrada neste navegador)
      try { state.acting = localStorage.getItem(`acting-${state.user?.id}`) || null; } catch { state.acting = null; }
    } catch (e) {
      fail(e);
    }
    try {
      const back = sessionStorage.getItem('after-login');
      if (state.user && back !== null) { sessionStorage.removeItem('after-login'); if (back && back !== location.hash) { location.hash = back; return; } }
    } catch { /* ignora */ }
    await route();
    // Primeiro acesso: lembra de informar classe e atributos
    if (state.me && isMember() && !hasBuild(state.me) && !askedBuild) {
      askedBuild = true;
      toast('Complete seu perfil: clique no seu nome no topo e informe classe e atributos.');
    }
  }

  // Avisa antes de sair do painel de times com alterações não salvas
  const topbarEl = document.querySelector('.topbar');
  if (topbarEl && 'ResizeObserver' in window) {
    new ResizeObserver(() => document.documentElement.style.setProperty('--topbar-h', `${Math.ceil(topbarEl.getBoundingClientRect().height)}px`)).observe(topbarEl);
  }
  let lastHash = location.hash;
  const onTeamsPage = (h) => /^#\/evento\/\d+\/times$/.test(h);
  window.addEventListener('hashchange', async () => {
    if (onTeamsPage(lastHash) && location.hash !== lastHash && teamsDirty()) {
      const target = location.hash;
      history.replaceState(null, '', lastHash); // volta o endereço sem recarregar
      if (!(await confirmDialog('Há alterações nos times que não foram salvas. Sair e descartar?', 'Descartar e sair'))) return;
      T.slots = new Map(T.orig);
      location.hash = target;
      return;
    }
    lastHash = location.hash;
    window.scrollTo(0, 0); // página nova começa do topo
    route();
  });
  // Celular: o botão de atendimento some ao rolar para baixo e volta ao rolar para cima
  {
    let lastY = window.scrollY;
    window.addEventListener("scroll", () => {
      const y = window.scrollY;
      if (Math.abs(y - lastY) < 8) return;
      document.body.classList.toggle("scroll-down", y > lastY && y > 120);
      lastY = y;
    }, { passive: true });
  }
  window.addEventListener('beforeunload', (e) => {
    if (onTeamsPage(location.hash) && teamsDirty()) { e.preventDefault(); e.returnValue = ''; }
  });
  // Só recarrega quando a pessoa logada muda de fato (o Supabase também avisa ao renovar a sessão).
  api.onAuthChange(async (u) => {
    try { await booting; } catch { /* o início já mostrou o erro */ }
    if ((u?.id ?? null) !== (state.user?.id ?? null)) boot();
  });
  boot();
})();

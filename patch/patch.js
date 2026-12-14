// Página pública dos patch notes. Só lê ../patchnotes.json; não usa login nem banco de dados.
(function () {
  'use strict';
  const main = document.getElementById('app');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDay = (s) => (s ? String(s).split('-').reverse().join('/') : '');
  // Imagens só da Blizzard ou da pasta do próprio site (essas ficam um nível acima desta página)
  const imgUrl = (u) => {
    u = String(u || '');
    if (/^https:\/\/bnetcmsus-a\.akamaihd\.net\//.test(u)) return u;
    if (/^img\/patch\/[\w-]+\/[\w-]+\.(webp|png|jpg|gif)$/.test(u)) return '../' + u;
    return '';
  };
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const li = (x) => (x && typeof x === 'object'
    ? `<li>${inline(x.li || '')}${Array.isArray(x.ul) && x.ul.length ? `<ul>${x.ul.map((s) => `<li>${inline(s)}</li>`).join('')}</ul>` : ''}</li>`
    : `<li>${inline(x)}</li>`);
  function block(b) {
    if (b.h) return `<h2>${esc(b.h)}</h2>`;
    if (b.h3) return `<h3>${esc(b.h3)}</h3>`;
    if (b.p) return `<p>${inline(b.p)}</p>`;
    if (b.ul) return `<ul>${b.ul.map(li).join('')}</ul>`;
    const src = b.img && imgUrl(b.img);
    if (src) return `<figure class="pt-fig"><a href="${esc(src)}" target="_blank" rel="noopener noreferrer" title="Abrir no tamanho original"><img src="${esc(src)}" alt="${esc(b.alt || '')}" loading="lazy" decoding="async"></a></figure>`;
    if (b.video && /^[\w-]{6,20}$/.test(b.video)) return `<div class="pt-video"><iframe src="https://www.youtube-nocookie.com/embed/${b.video}" title="${esc(b.title || 'Vídeo')}" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    return '';
  }
  const badge = (p) => `<div class="muted small">${p.kind ? `<span class="badge gold">${esc(p.kind)}</span> ` : ''}${esc(fmtDay(p.published))}</div>`;
  const credit = (p) => `<p class="pt-credit muted small">Resumo em português feito pelo clã INFERNUM. Textos originais, imagens e vídeos © Blizzard Entertainment. ${/^https:\/\//.test(p.source || '') ? `<a href="${esc(p.source)}" target="_blank" rel="noopener noreferrer">Ler o artigo completo em inglês</a>` : ''}${(p.extra || []).filter((x) => /^https:\/\//.test(x.url || '')).map((x) => ` · <a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.label || 'Outra fonte')}</a>`).join('')}</p>`;

  let LIST = null;
  async function load() {
    if (LIST) return LIST;
    const r = await fetch('../patchnotes.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('fetch');
    const list = await r.json();
    LIST = (Array.isArray(list) ? list : []).sort((a, b) => String(b.published).localeCompare(String(a.published)));
    return LIST;
  }
  async function render() {
    let list;
    try { list = await load(); } catch (e) { main.innerHTML = '<div class="card empty">Não foi possível carregar os patch notes. Tente de novo em instantes.</div>'; return; }
    const id = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const p = id && list.find((x) => x.id === id);
    if (id && !p) { main.innerHTML = '<div class="card empty">Patch não encontrado. <a href="#">Ver todos</a></div>'; return; }
    if (p) {
      document.title = `${p.title} · INFERNUM`;
      const cover = imgUrl(p.cover);
      main.innerHTML = `
        <a class="pt-back" href="#">← Todos os patch notes</a>
        <article class="pt-article">
          ${cover ? `<img class="pt-cover" src="${esc(cover)}" alt="">` : ''}
          <header class="pt-head">${badge(p)}<h1>${esc(p.title)}</h1></header>
          <div class="pt-body">${(p.blocks || []).map(block).join('')}</div>
          ${credit(p)}
        </article>`;
      window.scrollTo(0, 0);
      return;
    }
    document.title = 'Patch notes · Diablo Immortal em português · INFERNUM';
    main.innerHTML = `
      <div class="page-head"><h1>Patch notes</h1></div>
      ${list.length ? `<div class="pt-list">${list.map((x, i) => {
        const c = imgUrl(x.cover);
        return `<a class="card pt-card${i === 0 ? ' latest' : ''}" href="#${esc(x.id)}">
          ${c ? `<img src="${esc(c)}" alt="" loading="${i < 2 ? 'eager' : 'lazy'}">` : ''}
          <div class="pt-card-txt">${badge(x)}<h2>${esc(x.title)}</h2>${x.summary ? `<p class="muted">${esc(x.summary)}</p>` : ''}</div></a>`;
      }).join('')}</div>` : '<div class="card empty">Nenhum patch publicado ainda.</div>'}`;
  }
  window.addEventListener('hashchange', render);
  render();
})();

/* ================== NAVIGATION · fil d'Ariane, favoris, récents, état de la synchro, nouveautés ==================
   Une barre fine sous l'en-tête (en dehors de #main, donc elle survit aux redessins des pages) :
     Accueil › Section › Page   ☆ favori        ·   🆕 Nouveautés (si une version n'a pas été lue)   ·   ● Synchronisé 13:53
   La recherche Ctrl K montre d'abord les favoris puis les pages récentes quand la recherche est vide.
   Favoris et récents sont gardés dans ce navigateur, par compte (localStorage).
   Chargé APRÈS le script de admin.html : enveloppe show(), syncDot() et gkList() sans les remplacer. */
(function () {
  const qui = () => String(sessionStorage.getItem('orx_user') || '').toLowerCase();
  const cle = k => 'orx_' + k + '_' + qui();
  const lire = k => { try { const a = JSON.parse(localStorage.getItem(cle(k)) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const ecrire = (k, a) => { try { localStorage.setItem(cle(k), JSON.stringify(a)); } catch (e) { } };
  const item = v => document.querySelector('.nav-item[data-view="' + v + '"]');
  const nomVue = v => { const b = item(v); const t = b && b.querySelector('.txt'); return t ? t.textContent.trim() : ''; };
  const permise = v => { try { return allowedViews().includes(v); } catch (e) { return true; } };

  function chemin(v) {
    const b = item(v), nom = nomVue(v), out = [];
    if (!b || !nom) return out;
    if (v !== 'accueil') out.push(['accueil', 'Accueil']);
    if (b.closest('#navTop')) { out.push([v, nom]); return out; }
    if (['dlogs', 'journal', 'bot', 'points', 'maj'].includes(v)) out.push(['params', 'Paramètres']);
    else { const sec = b.closest('.nav-grp') && b.closest('.nav-grp').querySelector('.nav-sec'); if (sec) out.push([null, sec.textContent.trim()]); }
    out.push([v, nom]);
    return out;
  }

  function barre() {
    let el = document.getElementById('navAriane');
    if (!el) {
      const main = document.getElementById('main');
      if (!main) return null;
      el = document.createElement('div'); el.id = 'navAriane'; el.setAttribute('role', 'navigation'); el.setAttribute('aria-label', 'Fil d’Ariane');
      main.parentNode.insertBefore(el, main);
    }
    return el;
  }
  const esch = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  function dessiner() {
    const el = barre(); if (!el) return;
    const v = (typeof VIEW !== 'undefined') ? VIEW : '';
    if (sessionStorage.getItem('orx_auth') !== '1' || !v) { el.style.display = 'none'; return; }
    el.style.display = '';
    const ch = chemin(v), fav = lire('fav').includes(v);
    const fil = ch.map(([cible, nom], i) => i === ch.length - 1
      ? `<b aria-current="page">${esch(nom)}</b>`
      : cible && permise(cible) ? `<a href="#" onclick="show('${cible}');return false">${esch(nom)}</a>` : `<span>${esch(nom)}</span>`).join('<i>›</i>');
    const neuf = typeof APP_VERSION !== 'undefined' && localStorage.getItem('orx_seenver') !== APP_VERSION && permise('maj');
    const sync = window.NAV_SYNC || { ok: null, msg: 'Synchro…' };
    el.innerHTML = `<div class="na-fil">${fil}${ch.length ? `<button type="button" class="na-fav${fav ? ' on' : ''}" onclick="navFav('${v}')" title="${fav ? 'Retirer des favoris' : 'Ajouter aux favoris (Ctrl K)'}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>` : ''}</div>
      <div class="na-droite">${neuf ? `<a href="#" class="na-neuf" onclick="show('maj');return false">🆕 Nouveautés</a>` : ''}
      <span class="na-sync ${sync.ok === true ? 'ok' : sync.ok === false ? 'ko' : ''}" title="${esch(sync.msg || '')}"><i></i>${esch(sync.court || (sync.ok === true ? 'Synchronisé' : sync.ok === false ? 'Hors synchro' : 'Synchro…'))}</span></div>`;
  }

  window.navFav = function (v) {
    let a = lire('fav');
    a = a.includes(v) ? a.filter(x => x !== v) : a.concat(v);
    ecrire('fav', a); dessiner();
    if (typeof toast === 'function') toast(a.includes(v) ? '★ Ajouté aux favoris — visible dans Ctrl K' : 'Retiré des favoris');
  };

  function installer() {
  /* show() : on mémorise la page et on redessine la barre */
  const _show = window.show;
  window.show = function (v) {
    const r = _show.apply(this, arguments);
    try {
      const vv = (typeof VIEW !== 'undefined') ? VIEW : v;
      if (vv && vv !== 'accueil') { const rec = lire('rec').filter(x => x !== vv); rec.unshift(vv); ecrire('rec', rec.slice(0, 8)); }
      dessiner();
    } catch (e) { }
    return r;
  };

  /* synchro : même point qu'avant, avec un texte lisible à côté */
  const _dot = window.syncDot;
  window.syncDot = function (ok, msg) {
    if (typeof _dot === 'function') _dot.apply(this, arguments);
    const h = (String(msg || '').match(/(\d{1,2}:\d{2})/) || [])[1];
    window.NAV_SYNC = { ok: ok, msg: msg || '', court: ok === null ? 'Synchro…' : ok ? (/lecture seule/i.test(msg || '') ? 'Lecture seule' : 'Synchronisé' + (h ? ' ' + h : '')) : 'Hors synchro' };
    try { dessiner(); } catch (e) { }
  };

  /* Ctrl K : favoris puis récents quand la recherche est vide */
  const _gkList = window.gkList;
  window.gkList = function () {
    _gkList.apply(this, arguments);
    const champ = document.getElementById('gkIn');
    if (champ && String(champ.value || '').trim()) return;
    const pages = [];
    const ajouter = (v, ico, lib) => { const b = item(v); if (b && permise(v) && !pages.some(p => p.v === v)) pages.push({ v, t: nomVue(v), d: lib, ico, act: `show('${v}')` }); };
    lire('fav').forEach(v => ajouter(v, '★', 'favori'));
    lire('rec').forEach(v => ajouter(v, '🕘', 'récent'));
    if (!pages.length) return;
    GK_ITEMS = pages.concat(GK_ITEMS.filter(x => !pages.some(p => p.t === x.t))).slice(0, 14);
    GK_SEL = 0; gkPaint();
  };

  }
  document.addEventListener('DOMContentLoaded', () => { installer(); setTimeout(dessiner, 400); });
  window.addEventListener('storage', e => { if (e.key && e.key.indexOf('orx_seenver') === 0) dessiner(); });
})();

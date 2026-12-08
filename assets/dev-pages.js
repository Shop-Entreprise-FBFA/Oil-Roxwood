/* ================== MODE DEV · les pages créées par la direction ==================
   Une page = une grille de 12 colonnes de blocs. Sur téléphone, les blocs s'empilent. */

const DEV_BLOCS = [
  ['titre', '🔠', 'Titre', 12, 0], ['texte', '✍️', 'Texte', 6, 0], ['chiffre', '🔢', 'Chiffre clé', 3, 0], ['jauge', '🎯', 'Objectif', 4, 0],
  ['graphique', '📊', 'Graphique', 6, 280], ['tableau', '📋', 'Tableau', 12, 0], ['formulaire', '📝', 'Formulaire', 6, 0], ['kanban', '🗂️', 'Colonnes de suivi', 12, 0],
  ['calendrier', '📅', 'Calendrier', 6, 0], ['bouton', '🔘', 'Bouton', 3, 0], ['image', '🖼️', 'Image', 6, 240], ['video', '🎬', 'Vidéo', 6, 320],
  ['rebours', '⏳', 'Compte à rebours', 4, 0], ['checklist', '☑️', 'Liste à cocher', 4, 0], ['classement', '🏆', 'Classement des barils', 6, 0], ['effectif', '👥', 'Effectif par grade', 6, 0],
  ['separateur', '➖', 'Espace', 12, 40]
];
const devBlocInfo = t => DEV_BLOCS.find(b => b[0] === t) || ['?', '❔', t, 6, 0];
const DEV_TRI = {}, DEV_RECHERCHE = {}, DEV_ONGLET_PAGE = {}, DEV_MOIS = {};

function devPageDe(id) { return (CFG().pages || []).find(p => p.id === id); }
function devPageEcrit(p) { return devOn() || (RoxwoodGH.peutEcrire() && (devPeut() || !(p.ecrire && p.ecrire.length) || p.ecrire.includes(rolePerso()))); }

function devPage(id) {
  const p = devPageDe(id);
  if (!p) { $('#main').innerHTML = '<div class="empty">Cette page n’existe plus.</div>'; return; }
  const onglets = p.onglets || [];
  const cur = onglets.includes(DEV_ONGLET_PAGE[id]) ? DEV_ONGLET_PAGE[id] : onglets[0];
  const blocs = (p.blocs || []).filter(b => !onglets.length || (b.onglet || onglets[0]) === cur);
  $('#main').innerHTML = `<div class="topbar"><h2>${esc(p.ico || '📄')} ${esc(p.nom)}</h2></div>
    ${onglets.length ? `<div class="tabs">${onglets.map((o, i) => `<button class="tab${o === cur ? ' active btn-gold' : ''} btn btn-sm" onclick="DEV_ONGLET_PAGE['${p.id}']=devPageDe('${p.id}').onglets[${i}];show('${p.id}')">${esc(o)}</button>`).join('')}</div>` : ''}
    <div class="dv-grille">${blocs.map(b => devBlocHTML(p, b)).join('') || '<div class="empty" style="grid-column:1/-1">Cette page est vide.</div>'}</div>`;
  devGraphiques(blocs);
}
function devStyleBloc(b) {
  let s = `grid-column:span ${Math.min(12, Math.max(1, +b.w || 6))};`;
  if (+b.h) s += `min-height:${+b.h}px;`;
  if (devCoul(b.couleur)) s += `--dvc:${b.couleur};`;
  if (devCoul(b.fond)) s += `background:${b.fond}!important;`;
  if (b.centre) s += 'text-align:center;';
  return s;
}
function devBlocHTML(p, b) {
  let corps;
  try { corps = devBlocCorps(p, b); }
  catch (e) { corps = `<div class="dv-err">⚠️ ${esc(e.message || e)}</div>`; }
  const nu = ['titre', 'separateur'].includes(b.type) || b.sansCadre;
  return `<div class="dv-bloc${nu ? ' nu' : ' panel'}" style="${devStyleBloc(b)}" data-bloc="${b.id}">
    ${b.titre && !['titre', 'bouton', 'separateur'].includes(b.type) ? `<h3>${esc(b.titre)}</h3>` : ''}<div class="dv-corps" style="${+b.taille && +b.taille !== 100 ? `zoom:${+b.taille / 100}` : ''}">${corps}</div></div>`;
}
const devAide = t => `<div class="dv-vide">${esc(t)}</div>`;
function devColonnes(liste, b) { const l = liste.champs || []; return b.colonnes && b.colonnes.length ? l.filter(c => b.colonnes.includes(c.id)) : l; }
function devCellule(cfg, liste, row, c) {
  let v; try { v = devValeur(cfg, liste, row, c); } catch (e) { return `<span class="dv-err" title="${esc(e.message)}">⚠️</span>`; }
  if (c.type === 'case') return v ? '✅' : '⬜';
  if (c.type === 'image') return devUrl(v) ? `<img src="${esc(v)}" class="dv-mini-img" alt="">` : '';
  if (c.type === 'date') return v ? esc(new Date(v + 'T12:00:00').toLocaleDateString('fr-FR')) : '';
  if (c.type === 'choix') return v ? `<span class="dv-puce">${esc(v)}</span>` : '';
  return esc(devFormat(v, c.type === 'argent' ? 'argent' : c.format));
}
function devCouleurLigne(cfg, liste, row) {
  for (const r of liste.regles || []) {
    const res = DevFormules.calculer(r.formule, devRef(cfg, liste, row));
    if (res.ok && DevFormules.nombre(res.v) && devCoul(r.couleur)) return `background:${r.couleur}33;box-shadow:inset 3px 0 ${r.couleur}`;
  }
  return '';
}
function devTrouverListe(b) {
  const cfg = CFG(), l = devListe(cfg, b.liste);
  if (!l) throw new Error('Choisis une liste de données pour ce bloc');
  return { cfg, l };
}
function devFiltrees(cfg, l, b) {
  let lignes = devLignes(l.id);
  if (b.filtre) lignes = lignes.filter(r => { const x = DevFormules.calculer(b.filtre, devRef(cfg, l, r)); if (!x.ok) throw new Error(x.err); return DevFormules.nombre(x.v); });
  return lignes;
}

function devBlocCorps(p, b) {
  const edit = devPageEcrit(p);
  switch (b.type) {
    case 'titre': return `<div class="dv-titre">${esc(b.titre || 'Titre')}</div>${b.texte ? `<div class="dv-sous">${esc(b.texte)}</div>` : ''}`;
    case 'texte': return b.texte ? `<div class="dv-texte">${devMiseEnForme(b.texte)}</div>` : devAide('Écris ton texte dans les réglages');
    case 'separateur': return '';
    case 'chiffre': {
      if (!b.formule) return devAide('Ajoute une formule, par exemple SOMME([Liste.Montant])');
      const r = DevFormules.calculer(b.formule, devRef(CFG()));
      if (!r.ok) throw new Error(r.err);
      return `<div class="dv-gros">${esc(devFormat(r.v, b.format))}</div>${b.texte ? `<div class="dv-sous">${esc(b.texte)}</div>` : ''}`;
    }
    case 'jauge': {
      if (!b.formule) return devAide('Ajoute une formule et un objectif');
      const r = DevFormules.calculer(b.formule, devRef(CFG())), o = DevFormules.calculer(b.objectif || '100', devRef(CFG()));
      if (!r.ok) throw new Error(r.err); if (!o.ok) throw new Error(o.err);
      const v = DevFormules.nombre(r.v), cible = DevFormules.nombre(o.v), pc = cible ? Math.min(100, Math.max(0, v / cible * 100)) : 0;
      return `<div class="dv-gros">${esc(devFormat(v, b.format))} <small>/ ${esc(devFormat(cible, b.format))}</small></div><div class="dv-jauge"><i style="width:${pc}%"></i></div><div class="dv-sous">${Math.round(pc)} %</div>`;
    }
    case 'graphique': {
      devTrouverListe(b);
      if (!b.groupe) return devAide('Choisis la colonne qui sert à regrouper');
      return `<div style="position:relative;height:${Math.max(160, (+b.h || 280) - 70)}px"><canvas id="dvg_${b.id}"></canvas></div>`;
    }
    case 'tableau': {
      const { cfg, l } = devTrouverListe(b), cols = devColonnes(l, b);
      let lignes = devFiltrees(cfg, l, b).slice().sort((x, y) => (y.t || 0) - (x.t || 0));
      const q = (DEV_RECHERCHE[b.id] || '').toLowerCase();
      if (q) lignes = lignes.filter(r => cols.some(c => { try { return String(devValeur(cfg, l, r, c)).toLowerCase().includes(q); } catch (e) { return false; } }));
      const tri = DEV_TRI[b.id];
      if (tri) {
        const c = cols.find(x => x.id === tri.c);
        if (c) lignes.sort((x, y) => { const a = devValeur(cfg, l, x, c), z = devValeur(cfg, l, y, c); return tri.s * (typeof a === 'number' ? a - z : String(a).localeCompare(String(z))); });
      }
      const max = +b.max || 100;
      return `<div class="dv-outils"><input class="field" id="dvq_${b.id}" placeholder="🔍 Rechercher" value="${esc(DEV_RECHERCHE[b.id] || '')}" oninput="devChercher('${b.id}',this.value)">
          <span style="flex:1"></span>${edit ? `<button class="btn btn-sm btn-gold" onclick="devSaisir('${l.id}')">＋ Ajouter</button>` : ''}<button class="btn btn-sm" onclick="devCsv('${l.id}')">⬇ Excel</button></div>
        <div class="dv-defile"><table><thead><tr>${cols.map(c => `<th style="cursor:pointer" onclick="devTrier('${b.id}','${c.id}')">${esc(c.nom)}${tri && tri.c === c.id ? (tri.s > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}${edit ? '<th></th>' : ''}</tr></thead>
        <tbody>${lignes.slice(0, max).map(r => `<tr style="${devCouleurLigne(cfg, l, r)}">${cols.map(c => `<td>${devCellule(cfg, l, r, c)}</td>`).join('')}
          ${edit ? `<td class="dv-act"><button class="btn btn-sm" onclick="devSaisir('${l.id}','${r.id}')">✏️</button> <button class="btn btn-sm" onclick="devEffacer('${r.id}')">🗑️</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="${cols.length + 1}" class="dv-vide">Aucune ligne</td></tr>`}</tbody></table></div>
        ${lignes.length > max ? `<div class="dv-sous">${lignes.length - max} ligne(s) de plus : utilise la recherche</div>` : ''}`;
    }
    case 'formulaire': {
      const { l } = devTrouverListe(b);
      if (!edit) return devAide('Saisie réservée');
      return `<div id="dvf_${b.id}">${devChampsHTML(l, null, b.id)}</div><button class="btn btn-gold" style="width:100%" onclick="devValider('${l.id}','${b.id}')">${esc(b.libelle || 'Enregistrer')}</button>`;
    }
    case 'kanban': {
      const { cfg, l } = devTrouverListe(b);
      const col = (l.champs || []).find(c => c.id === b.groupe && c.type === 'choix') || (l.champs || []).find(c => c.type === 'choix');
      if (!col) throw new Error('La liste a besoin d’une colonne « Liste de choix »');
      const autre = (l.champs || []).filter(c => c.id !== col.id).slice(0, 3), choix = devOptions(col), lignes = devFiltrees(cfg, l, b);
      return `${edit ? `<div class="dv-outils"><span style="flex:1"></span><button class="btn btn-sm btn-gold" onclick="devSaisir('${l.id}')">＋ Ajouter</button></div>` : ''}<div class="dv-kanban">${choix.map((o, i) => {
        const l2 = lignes.filter(r => (r.v[col.id] || choix[0]) === o);
        return `<div class="dv-col" ondragover="event.preventDefault()" ondrop="devDeposerCarte(event,'${l.id}','${col.id}',${i})"><div class="dv-col-t">${esc(o)} <span>${l2.length}</span></div>
          ${l2.map(r => `<div class="dv-carte" draggable="${edit}" ondragstart="event.dataTransfer.setData('text','${r.id}')" ${edit ? `onclick="devSaisir('${l.id}','${r.id}')"` : ''} style="${devCouleurLigne(cfg, l, r)}">${autre.map((c, j) => j ? `<div class="dv-sous">${devCellule(cfg, l, r, c)}</div>` : `<b>${devCellule(cfg, l, r, c)}</b>`).join('')}</div>`).join('')}</div>`;
      }).join('')}</div>`;
    }
    case 'calendrier': {
      const { cfg, l } = devTrouverListe(b);
      const d = (l.champs || []).find(c => c.type === 'date');
      if (!d) throw new Error('La liste a besoin d’une colonne « Date »');
      const nom = (l.champs || []).find(c => c.id !== d.id);
      const dec = DEV_MOIS[b.id] || 0, n = new Date(), deb = new Date(n.getFullYear(), n.getMonth() + dec, 1);
      const nbj = new Date(deb.getFullYear(), deb.getMonth() + 1, 0).getDate(), vide = (deb.getDay() + 6) % 7;
      const par = {};
      devFiltrees(cfg, l, b).forEach(r => { const x = String(r.v[d.id] || ''); (par[x] = par[x] || []).push(r); });
      let cases = '<i></i>'.repeat(vide);
      for (let j = 1; j <= nbj; j++) {
        const cle = `${deb.getFullYear()}-${String(deb.getMonth() + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
        cases += `<div class="dv-jour${par[cle] ? ' plein' : ''}"><b>${j}</b>${(par[cle] || []).slice(0, 3).map(r => `<span ${edit ? `onclick="devSaisir('${l.id}','${r.id}')"` : ''}>${nom ? devCellule(cfg, l, r, nom) : '•'}</span>`).join('')}</div>`;
      }
      return `<div class="dv-outils"><button class="btn btn-sm" onclick="devMois('${b.id}',-1)">←</button><b>${esc(deb.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))}</b><button class="btn btn-sm" onclick="devMois('${b.id}',1)">→</button></div>
        <div class="dv-cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<em>${x}</em>`).join('')}${cases}</div>`;
    }
    case 'bouton': return `<button class="btn btn-gold dv-bouton" onclick="devClic('${p.id}','${b.id}')">${esc(b.titre || 'Bouton')}</button>${b.texte ? `<div class="dv-sous">${esc(b.texte)}</div>` : ''}`;
    case 'image': return devUrl(b.url) ? `<img src="${esc(b.url)}" alt="${esc(b.titre || '')}" class="dv-img" style="${+b.h ? `height:${+b.h - (b.titre ? 70 : 24)}px` : ''}">` : devAide('Colle l’adresse d’une image (https://…)');
    case 'video': {
      const u = devUrl(b.url); if (!u) return devAide('Colle l’adresse d’une vidéo YouTube ou .mp4');
      const y = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/);
      const h = Math.max(180, (+b.h || 320) - (b.titre ? 70 : 24));
      return y ? `<iframe src="https://www.youtube-nocookie.com/embed/${y[1]}" style="width:100%;height:${h}px;border:0" allowfullscreen></iframe>` : `<video src="${esc(u)}" controls style="width:100%;max-height:${h}px"></video>`;
    }
    case 'rebours': {
      if (!b.date) return devAide('Choisis la date visée');
      const r = new Date(b.date) - Date.now();
      if (r <= 0) return `<div class="dv-gros">🎉 C’est le moment</div>`;
      return `<div class="dv-gros">${Math.floor(r / 86400000)} j ${Math.floor(r / 3600000) % 24} h</div><div class="dv-sous">avant le ${esc(new Date(b.date).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}</div>`;
    }
    case 'checklist': {
      const items = String(b.texte || '').split('\n').map(x => x.trim()).filter(Boolean);
      if (!items.length) return devAide('Écris une case par ligne dans les réglages');
      const faits = new Set((devLignes('_chk').find(r => r.id === 'chk_' + b.id) || { v: {} }).v.faits || []);
      return items.map((t, i) => `<label class="dv-check"><input type="checkbox" ${faits.has(t) ? 'checked' : ''} ${edit ? '' : 'disabled'} onchange="devCocher('${p.id}','${b.id}',${i},this.checked)"> <span>${esc(t)}</span></label>`).join('');
    }
    case 'classement': {
      const l = (S.runners || []).slice().sort((a, z) => (z.barils || 0) - (a.barils || 0)).slice(0, +b.max || 10);
      return `<table><tbody>${l.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.nom)}</td><td style="text-align:right">${esc(devFormat(+r.barils || 0))}</td></tr>`).join('') || '<tr><td class="dv-vide">Aucun runner</td></tr>'}</tbody></table>`;
    }
    case 'effectif': {
      const c = {}; (S.runners || []).forEach(r => { let g; try { g = gTitle(r); } catch (e) { g = '?'; } c[g] = (c[g] || 0) + 1; });
      return `<table><tbody>${Object.entries(c).sort((a, z) => z[1] - a[1]).map(([g, n]) => `<tr><td>${esc(g)}</td><td style="text-align:right"><b>${n}</b></td></tr>`).join('') || '<tr><td class="dv-vide">Aucun runner</td></tr>'}</tbody></table>`;
    }
  }
  return devAide('Bloc inconnu');
}
/* Mise en forme minimale : **gras**, lignes « - » en puces, adresses cliquables. Tout est échappé d'abord. */
function devMiseEnForme(t) {
  return esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
    .replace(/^- (.*)$/gm, '• $1').replace(/\n/g, '<br>');
}
function devGraphiques(blocs) {
  const cfg = CFG();
  blocs.filter(b => b.type === 'graphique').forEach(b => {
    const l = devListe(cfg, b.liste); if (!l) return;
    const g = (l.champs || []).find(c => c.id === b.groupe), v = (l.champs || []).find(c => c.id === b.valeur);
    if (!g) return;
    const tot = new Map();
    try {
      devFiltrees(cfg, l, b).slice().sort((a, z) => (a.t || 0) - (z.t || 0)).forEach(r => {
        let k = devValeur(cfg, l, r, g); k = String(k === '' ? '—' : k);
        tot.set(k, (tot.get(k) || 0) + (v ? DevFormules.nombre(devValeur(cfg, l, r, v)) : 1));
      });
    } catch (e) { return; }
    const cles = [...tot.keys()]; if (g.type === 'date') cles.sort();
    const c = devCoul(b.couleur) || devCoul(cfg.theme.accent) || '#E8A020';
    const forme = ['bar', 'line', 'doughnut', 'pie'].includes(b.forme) ? b.forme : 'bar';
    const rond = forme === 'doughnut' || forme === 'pie';
    mkChart('dvg_' + b.id, { type: forme, data: { labels: cles, datasets: [{ label: v ? v.nom : 'Nombre', data: cles.map(k => tot.get(k)), backgroundColor: rond ? ['#E8A020', '#4A90E2', '#4FA97B', '#D9534F', '#9B6DD6', '#8A97AB', '#E8622C', '#2BB3B1'] : c, borderColor: c, borderWidth: forme === 'line' ? 2 : 0 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: rond } } } });
  });
}

/* ---------- actions des blocs ---------- */
function devRafraichir() { if (String(VIEW).startsWith('x_')) show(VIEW); else if (VIEW === 'devmode') devEditeur(); }
function devChercher(id, v) { DEV_RECHERCHE[id] = v; const pos = v.length; devRafraichir(); const el = document.getElementById('dvq_' + id); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }
function devTrier(id, c) { const t = DEV_TRI[id]; DEV_TRI[id] = t && t.c === c ? (t.s > 0 ? { c, s: -1 } : null) : { c, s: 1 }; devRafraichir(); }
function devMois(id, d) { DEV_MOIS[id] = (DEV_MOIS[id] || 0) + d; devRafraichir(); }
function devOptions(c) { return String(c.options || '').split(/[,\n;]/).map(x => x.trim()).filter(Boolean); }
function devChampsHTML(l, row, pre) {
  return (l.champs || []).filter(c => c.type !== 'calcul').map(c => {
    const v = row && row.v ? row.v[c.id] : undefined, id = `dvc_${pre}_${c.id}`, val = esc(v == null ? '' : v);
    let ch;
    if (c.type === 'choix') ch = `<select class="field" id="${id}">${devOptions(c).map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (c.type === 'employe') ch = `<select class="field" id="${id}"><option value=""></option>${devEmployes().map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (c.type === 'case') ch = `<label class="dv-check"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> <span>Oui</span></label>`;
    else if (c.type === 'long') ch = `<textarea class="field" id="${id}" rows="3">${val}</textarea>`;
    else ch = `<input class="field" id="${id}" type="${c.type === 'nombre' || c.type === 'argent' ? 'number' : c.type === 'date' ? 'date' : 'text'}" ${c.type === 'image' ? 'placeholder="https://…"' : ''} value="${val}" step="any">`;
    return `<div class="f-row"><label class="f-lbl">${esc(c.nom)}${c.requis ? ' *' : ''}</label>${ch}</div>`;
  }).join('');
}
function devLireChamps(l, pre) {
  const v = {};
  for (const c of (l.champs || []).filter(x => x.type !== 'calcul')) {
    const el = document.getElementById(`dvc_${pre}_${c.id}`); if (!el) continue;
    v[c.id] = c.type === 'case' ? el.checked : (c.type === 'nombre' || c.type === 'argent') ? (el.value === '' ? '' : +el.value) : el.value.trim();
    if (c.requis && (v[c.id] === '' || v[c.id] === false)) { toast('⚠️ « ' + c.nom + ' » est obligatoire'); return null; }
  }
  return v;
}
function devSaisir(listeId, rowId) {
  const l = devListe(CFG(), listeId); if (!l) return;
  const row = rowId ? devLignes(listeId).find(r => r.id === rowId) : null;
  openModal(`<h3>${row ? '✏️ Modifier' : '＋ Ajouter'} · ${esc(l.nom)}</h3>${devChampsHTML(l, row, 'm')}
    <div style="display:flex;gap:8px"><button class="btn btn-gold" style="flex:1" onclick="devValider('${listeId}','m','${rowId || ''}')">Enregistrer</button>
    ${row ? `<button class="btn btn-red" onclick="devEffacer('${row.id}');closeModal()">🗑️</button>` : ''}</div>`);
}
async function devValider(listeId, pre, rowId) {
  const l = devListe(CFG(), listeId); if (!l) return;
  if (!devPeutEcrireListe()) return toast('⚠️ Lecture seule : il te faut un jeton d’écriture');
  const v = devLireChamps(l, pre); if (!v) return;
  const ancienne = rowId ? devLignes(listeId).find(r => r.id === rowId) : null;
  const row = { id: ancienne ? ancienne.id : dUid('r_'), liste: listeId, t: ancienne ? ancienne.t : Date.now(), par: ancienne ? ancienne.par : devQui(), v };
  devEcrireLigne(row);
  closeModal();
  if (!ancienne) await devDeclencher('ajout', { liste: l, row }); else devEnregistrer();
  toast('✅ Enregistré'); devRafraichir();
}
function devEffacer(id) { if (!confirm('Supprimer cette ligne ?')) return; devSupprimerLigne(id); devEnregistrer(); devRafraichir(); }
function devDeposerCarte(e, listeId, champId, i) {
  e.preventDefault();
  if (!devPeutEcrireListe()) return;
  const row = devLignes(listeId).find(r => r.id === e.dataTransfer.getData('text')), l = devListe(CFG(), listeId);
  if (!row || !l) return;
  const c = l.champs.find(x => x.id === champId); if (!c) return;
  devEcrireLigne(Object.assign({}, row, { v: Object.assign({}, row.v, { [champId]: devOptions(c)[i] }) }));
  devEnregistrer(); devRafraichir();
}
function devCocher(pageId, blocId, i, oui) {
  const p = devPageDe(pageId), b = p && p.blocs.find(x => x.id === blocId); if (!b) return;
  const t = String(b.texte || '').split('\n').map(x => x.trim()).filter(Boolean)[i];
  const id = 'chk_' + blocId, anc = devLignes('_chk').find(r => r.id === id);
  const faits = new Set((anc && anc.v.faits) || []); if (oui) faits.add(t); else faits.delete(t);
  devEcrireLigne({ id, liste: '_chk', t: Date.now(), v: { faits: [...faits] } });
  devEnregistrer();
}
function devClic(pageId, blocId) {
  const p = devPageDe(pageId), b = p && p.blocs.find(x => x.id === blocId); if (!b) return;
  if (b.action === 'page' && b.cible) return show(b.cible);
  if (b.action === 'lien' && devUrl(b.url)) return window.open(b.url, '_blank', 'noopener');
  if (b.action === 'saisir' && b.liste) return devPageEcrit(p) ? devSaisir(b.liste) : toast('⚠️ Saisie réservée');
  if (b.action === 'auto' && b.auto) { if (!confirm('Lancer « ' + (b.titre || 'cette action') + ' » ?')) return; return devDeclencher('bouton', { id: b.auto }); }
  toast('Ce bouton n’a pas encore d’action');
}
function devCsv(listeId) {
  const cfg = CFG(), l = devListe(cfg, listeId); if (!l) return;
  const q = v => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s) && isNaN(+s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const txt = [l.champs.map(c => q(c.nom)).join(';')].concat(devLignes(listeId).map(r => l.champs.map(c => { try { return q(devValeur(cfg, l, r, c)); } catch (e) { return q('?'); } }).join(';'))).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' })); a.download = l.nom + '.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

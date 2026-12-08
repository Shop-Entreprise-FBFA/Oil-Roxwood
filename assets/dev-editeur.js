/* ================== MODE DEV · l'éditeur ==================
   Chaque réglage écrit dans S.devDraft.cfg. Rien n'est visible des autres avant « Mettre en ligne ». */

const DEV_ONGLETS = [['theme', '🎨', 'Apparence'], ['menu', '☰', 'Menu'], ['pages', '📄', 'Pages'], ['donnees', '🗃️', 'Données & calculs'], ['regles', '💰', 'Règles & paie'],
  ['acces', '🔐', 'Accès'], ['textes', '✍️', 'Textes & retouches'], ['bot', '🤖', 'Bot Discord'], ['autos', '⚡', 'Automatisations'], ['publier', '🚀', 'Mettre en ligne']];
let DEV_ONGLET = 'pages', DEV_PAGE_SEL = '', DEV_BLOC_SEL = '', DEV_LISTE_SEL = '', DEV_TEL = false, DEV_PINCEAU = false, DEV_BOTST = null;
const DEV_ANNULE = [];
const DEV_TYPES = [['texte', 'Texte'], ['long', 'Texte long'], ['nombre', 'Nombre'], ['argent', 'Argent $'], ['date', 'Date'], ['choix', 'Liste de choix'], ['employe', 'Employé'], ['case', 'Case à cocher'], ['image', 'Image (adresse)'], ['calcul', '🧮 Calcul']];

/* ---------- écrire dans le brouillon ---------- */
const dc = () => devBrouillon().cfg;
function devMemoriser() { DEV_ANNULE.push(JSON.stringify(dc())); if (DEV_ANNULE.length > 40) DEV_ANNULE.shift(); }
let DEV_T_SAVE = 0;
function devToucher(sansRendu) {
  const d = devBrouillon(); d.maj = nowSrv(); d.par = devQui();
  clearTimeout(DEV_T_SAVE); DEV_T_SAVE = setTimeout(save, 2500);      // save() programme déjà l'envoi
  devAppliquerTheme(); devMenu(); devBandeau();
  if (!sansRendu && VIEW === 'devmode') devEditeur();
}
function devAller(chemin, creer) {
  const k = chemin.split('.'); let o = dc();
  for (let i = 0; i < k.length - 1; i++) { if (o[k[i]] == null || typeof o[k[i]] !== 'object') { if (!creer) return [null, k[k.length - 1]]; o[k[i]] = {}; } o = o[k[i]]; }
  return [o, k[k.length - 1]];
}
function devLit(chemin, defaut) { const [o, k] = devAller(chemin); return o && o[k] !== undefined ? o[k] : defaut; }
function dS(chemin, v, genre, sansRendu) {
  devMemoriser();
  const [o, k] = devAller(chemin, true);
  if (genre === 'n') v = v === '' ? '' : +v;
  if (v === '' || v === undefined) delete o[k]; else o[k] = v;
  devToucher(sansRendu);
}
function dListeBasc(chemin, v) { const l = (devLit(chemin, []) || []).slice(), i = l.indexOf(v); if (i < 0) l.push(v); else l.splice(i, 1); devMemoriser(); const [o, k] = devAller(chemin, true); o[k] = l; devToucher(); }
function dAjouter(chemin, v) { devMemoriser(); const [o, k] = devAller(chemin, true); (o[k] = o[k] || []).push(v); devToucher(); }
function dRetirer(chemin, i, quoi) { if (quoi && !confirm('Supprimer ' + quoi + ' ?')) return; devMemoriser(); const [o, k] = devAller(chemin); o[k].splice(i, 1); devToucher(); }
function dDeplacer(chemin, i, d) { const [o, k] = devAller(chemin); const l = o[k], j = i + d; if (j < 0 || j >= l.length) return; devMemoriser(); l.splice(j, 0, l.splice(i, 1)[0]); devToucher(); }
function devAnnuler() { const s = DEV_ANNULE.pop(); if (!s) return toast('Rien à annuler'); devBrouillon().cfg = JSON.parse(s); devToucher(); }

/* ---------- petits composants ---------- */
const eIn = (ch, ph, genre, extra) => `<input class="field" ${genre === 'n' ? 'type="number" step="any"' : ''} value="${esc(devLit(ch, ''))}" placeholder="${esc(ph || '')}" onchange="dS('${ch}',this.value,'${genre || ''}')" ${extra || ''}>`;
const eZone = (ch, ph, n) => `<textarea class="field" rows="${n || 4}" placeholder="${esc(ph || '')}" onchange="dS('${ch}',this.value)">${esc(devLit(ch, ''))}</textarea>`;
const eSel = (ch, opts, defaut) => { const v = devLit(ch, defaut === undefined ? '' : defaut); return `<select class="field" onchange="dS('${ch}',this.value)">${opts.map(([k, n]) => `<option value="${esc(k)}"${String(v) === String(k) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`; };
const eCase = (ch, label, defaut) => `<label class="dv-check"><input type="checkbox" ${devLit(ch, defaut) ? 'checked' : ''} onchange="devMemoriser();var a=devAller('${ch}',true);a[0][a[1]]=this.checked;devToucher()"> <span>${esc(label)}</span></label>`;
const eCoul = ch => { const v = devLit(ch, ''); return `<span class="dv-coul"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(v) ? v : '#e8a020'}" onchange="dS('${ch}',this.value)">${v ? `<button class="btn btn-sm" title="Remettre l’origine" onclick="dS('${ch}','')">✕</button>` : '<small>d’origine</small>'}</span>`; };
const eLigne = (label, champ) => `<div class="f-row"><label class="f-lbl">${label}</label>${champ}</div>`;
const eRoles = ch => { const l = devLit(ch, []) || []; return `<div class="dv-puces">${Object.entries(ROLES).filter(([k]) => k !== 'direction').map(([k, n]) => `<button class="dv-puce${l.includes(k) ? ' on' : ''}" onclick="dListeBasc('${ch}','${k}')">${l.includes(k) ? '✓ ' : ''}${esc(n)}</button>`).join('')}</div>`; };
const eFormule = (ch, ph, contexte) => `<div style="display:flex;gap:6px">${eIn(ch, ph, '', 'style="font-family:var(--f-mono)"')}<button class="btn btn-sm" title="Construire avec des briques" onclick="devConstructeur('${ch}','${contexte || ''}')">🧮</button></div>`;
const eSalon = ch => {
  const s = (DEV_BOTST && DEV_BOTST.salons || []).filter(x => x.type !== 'vocal');
  if (!s.length) return eIn(ch, 'Identifiant du salon Discord');
  return eSel(ch, [['', '— choisir un salon —']].concat(s.map(x => [x.id, '#' + x.nom + (x.cat ? ' · ' + x.cat : '')])));
};
const eRoleDiscord = ch => {
  const r = (DEV_BOTST && DEV_BOTST.roles) || [];
  if (!r.length) return eIn(ch, 'Identifiant du rôle Discord');
  return eSel(ch, [['', '— choisir un rôle —']].concat(r.map(x => [x.id, '@' + x.nom])));
};
const panneau = (titre, corps, extra) => `<div class="panel" ${extra || ''}><h3>${titre}</h3>${corps}</div>`;

/* ================== CADRE ================== */
function devEditeur() {
  if (!devPeut()) { $('#main').innerHTML = '<div class="empty">Réservé à la Direction.</div>'; return; }
  if (!devOn()) {
    $('#main').innerHTML = `<div class="topbar"><h2>🛠️ Mode DEV</h2></div><div class="panel" style="max-width:640px">
      <h3>Fabrique le site toi-même</h3><p>Pages, calculs, apparence, menu, paie, accès, bot : tu modifies dans un <b>brouillon</b>. Les autres ne voient rien tant que tu n’as pas cliqué sur « Mettre en ligne ».</p>
      ${S.devDraft && S.devDraft.cfg ? `<p class="hint">Un brouillon existe déjà (dernière modification : ${esc(S.devDraft.par || '?')}, ${new Date(S.devDraft.maj).toLocaleString('fr-FR')}).</p>` : ''}
      ${RoxwoodGH.peutEcrire() ? '' : '<p class="hint">⚠️ Sans jeton d’écriture, tes changements resteront dans ce navigateur.</p>'}
      <button class="btn btn-gold" onclick="devEntrer()">Entrer en mode DEV</button></div>`;
    return;
  }
  if (!DEV_BOTST) { DEV_BOTST = {}; fetch('data/bot-statut.json', { cache: 'no-store' }).then(r => r.json()).then(j => { DEV_BOTST = j; if (VIEW === 'devmode' && ['bot', 'autos'].includes(DEV_ONGLET)) devEditeur(); }).catch(() => {}); }
  devBrouillon();
  const y = window.scrollY;
  const rendu = { theme: eTheme, menu: eMenu, pages: ePages, donnees: eDonnees, regles: eRegles, acces: eAcces, textes: eTextes, bot: eBot, autos: eAutos, publier: ePublier }[DEV_ONGLET] || ePages;
  destroyCharts();
  $('#main').innerHTML = `<div class="dv-editeur"><div class="dv-onglets">${DEV_ONGLETS.map(([k, i, n]) => `<button class="${k === DEV_ONGLET ? 'on' : ''}" onclick="DEV_ONGLET='${k}';devEditeur();window.scrollTo(0,0)">${i} ${n}</button>`).join('')}
    <span style="flex:1"></span><button onclick="devAnnuler()">↶ Annuler</button></div><div id="dvCorps">${rendu()}</div></div>`;
  if (DEV_ONGLET === 'pages') devGraphiques(((dc().pages.find(p => p.id === DEV_PAGE_SEL) || {}).blocs) || []);
  window.scrollTo(0, y);
}

/* ================== 1. APPARENCE ================== */
const DEV_THEMES = [['Origine', {}], ['Pétrole bleu', { accent: '#3aa0ff', fond: '#07111f', panneau: '#0f2036' }], ['Émeraude', { accent: '#2fbf87', fond: '#06130f', panneau: '#0d231c' }],
  ['Rouge course', { accent: '#e5484d', fond: '#130809', panneau: '#241012' }], ['Violet nuit', { accent: '#9b6dd6', fond: '#0e0a18', panneau: '#1a1330' }], ['Or noir', { accent: '#d4af37', fond: '#050505', panneau: '#12100b' }],
  ['Clair', { accent: '#c97a0c', fond: '#e7dfd3', panneau: '#ffffff', texte: '#1c1410', titres: '#8e5608', barre: '#241c17' }]];
function devTheme(i) { devMemoriser(); const g = dc().theme, t = DEV_THEMES[i][1]; ['accent', 'fond', 'panneau', 'texte', 'titres', 'barre', 'bordure'].forEach(k => delete g[k]); Object.assign(g, t); devToucher(); }
function eTheme() {
  const pol = [['', 'D’origine']].concat(DEV_POLICES.map(p => [p, p]));
  return `<div class="dv-2">
  ${panneau('Thèmes prêts', `<div class="dv-puces">${DEV_THEMES.map(([n, t], i) => `<button class="dv-puce" style="border-color:${t.accent || ''}" onclick="devTheme(${i})">${esc(n)}</button>`).join('')}</div>
    ${eLigne('Couleur principale', eCoul('theme.accent'))}${eLigne('Fond du site', eCoul('theme.fond'))}${eLigne('Fond des cartes', eCoul('theme.panneau'))}${eLigne('Texte', eCoul('theme.texte'))}
    ${eLigne('Titres', eCoul('theme.titres'))}${eLigne('Barre du haut', eCoul('theme.barre'))}${eLigne('Bordure des cartes', eCoul('theme.bordure'))}`)}
  ${panneau('Formes et textes', `${eLigne('Police du texte', eSel('theme.police', pol))}${eLigne('Police des titres', eSel('theme.policeTitre', pol))}
    ${eLigne('Taille de l’affichage (%) · 70 à 160', eIn('theme.taille', '100', 'n'))}${eLigne('Arrondi des cartes et boutons (0 à 30)', eIn('theme.arrondi', 'd’origine', 'n'))}
    ${eCase('theme.ombres', 'Ombres sous les cartes', true)}${eCase('theme.particules', 'Particules animées en fond', true)}${eCase('theme.animations', 'Animations', true)}${eCase('theme.hero', 'Grandes bannières en haut des pôles', true)}${eCase('theme.menuCote', 'Menu principal à gauche (grand écran)', false)}`)}
  ${panneau('Images', `${eLigne('Image de fond du site (https://…)', eIn('theme.image', 'https://…'))}${eLigne('Visibilité de l’image (0 à 100)', eIn('theme.imageVisible', '30', 'n'))}${eLigne('Logo en haut à gauche (https://…)', eIn('theme.logo', 'https://…'))}
    <p class="hint">Les bannières de chaque pôle se règlent dans Paramètres → Fonds d’écran par section.</p>`)}
  ${panneau('Pour aller plus loin : CSS libre', `${eZone('theme.css', '#main .panel h3 { font-size: 22px }', 8)}<p class="hint">Réservé à ceux qui connaissent le CSS. Si quelque chose disparaît : ouvre la page avec <b>?sansdev</b> au bout de l’adresse.</p>`)}</div>`;
}

/* ================== 2. MENU ================== */
function devOrdreMenu(zone, hub, vue, d) {
  const l = zone === 'haut'
    ? [...document.querySelectorAll('#navTop .nav-item[data-view]')].map(x => x.dataset.view)
    : DEV_CARTES[hub].map((c, i) => ({ v: c[0], o: ((dc().menu.cartes[c[0]]) || {}).ordre ?? i })).sort((a, b) => a.o - b.o).map(x => x.v);
  const i = l.indexOf(vue), j = i + d; if (j < 0 || j >= l.length) return;
  l.splice(j, 0, l.splice(i, 1)[0]);
  devMemoriser(); const m = dc().menu[zone];
  l.forEach((v, n) => { m[v] = m[v] || {}; m[v].ordre = n; });
  devToucher();
}
function devNomUsine(b) { const d = document.createElement('div'); d.innerHTML = b.dataset.usine !== undefined ? b.dataset.usine : b.innerHTML; return (d.querySelector('.txt') || d).textContent.trim(); }
function eMenu() {
  const m = dc().menu, hubs = Object.entries(DEV_HUBS);
  const fleches = (zone, hub, v) => `<td><button class="btn btn-sm" onclick="devOrdreMenu('${zone}','${hub}','${v}',-1)">↑</button> <button class="btn btn-sm" onclick="devOrdreMenu('${zone}','${hub}','${v}',1)">↓</button></td>`;
  const haut = [...document.querySelectorAll('#navTop .nav-item[data-view]')].filter(b => !b.classList.contains('dv-ajout')).map(b => {
    const v = b.dataset.view, ch = `menu.haut.${v}`;
    return `<tr class="${devLit(ch + '.masque') ? 'dv-eteint' : ''}">${fleches('haut', '', v)}<td>${eIn(ch + '.nom', devNomUsine(b))}</td><td>${eCase(ch + '.masque', 'Caché', false)}</td></tr>`;
  }).join('');
  const cartes = hubs.map(([hub, nom]) => panneau(`Cartes · ${nom}`, `<div class="dv-defile"><table><thead><tr><th>Ordre</th><th>Icône</th><th>Nom</th><th>Texte dessous</th><th>Couleur</th><th></th></tr></thead><tbody>${DEV_CARTES[hub]
    .map((c, i) => ({ c, o: (m.cartes[c[0]] || {}).ordre ?? i })).sort((a, b) => a.o - b.o).map(({ c }) => {
      const ch = `menu.cartes.${c[0]}`;
      return `<tr class="${devLit(ch + '.masque') ? 'dv-eteint' : ''}">${fleches('cartes', hub, c[0])}<td style="width:70px">${eIn(ch + '.ico', c[1])}</td><td>${eIn(ch + '.nom', c[2])}</td><td>${eIn(ch + '.sub', 'd’origine')}</td><td>${eCoul(ch + '.couleur')}</td><td>${eCase(ch + '.masque', 'Cachée', false)}</td></tr>`;
    }).join('')}</tbody></table></div>`)).join('');
  return `<div class="dv-2">${panneau('Barre du haut', `<table><tbody>${haut}</tbody></table>`)}
  ${panneau('Liens vers d’autres sites (en cartes)', `${m.liens.map((l, i) => `<div class="dv-rang">${eIn(`menu.liens.${i}.ico`, '🔗', '', 'style="width:60px"')}${eIn(`menu.liens.${i}.nom`, 'Nom')}${eIn(`menu.liens.${i}.url`, 'https://…')}${eSel(`menu.liens.${i}.hub`, hubs, 'accueil')}<button class="btn btn-sm" onclick="dRetirer('menu.liens',${i},'ce lien')">🗑️</button></div>`).join('')}
    <button class="btn btn-sm" onclick="dAjouter('menu.liens',{id:dUid('l'),nom:'Mon lien',url:'',hub:'accueil'})">＋ Lien</button>`)}</div>
  <div class="dv-2">${cartes}</div><p class="hint">Cacher retire la carte. Pour interdire l’accès à une page, utilise les Paramètres → permissions.</p>`;
}

/* ================== 3. PAGES ================== */
function devNouvelleListe(nom, champs) { const l = { id: dUid('lst'), nom, champs: champs.map(c => Object.assign({ id: dUid('c') + Math.floor(Math.random() * 99) }, c)), regles: [] }; dc().listes.push(l); return l; }
function devNomLibre(base, existants) { let n = base, i = 2; while (existants.includes(n)) n = base + ' ' + i++; return n; }
function devNouvellePage(modele) {
  devMemoriser();
  const cfg = dc(), nom = devNomLibre({ vide: 'Nouvelle page', registre: 'Registre', suivi: 'Suivi', tableau: 'Tableau de bord', infos: 'Informations' }[modele], cfg.pages.map(p => p.nom));
  const p = { id: 'x_' + dUid('p'), nom, ico: '📄', hub: 'accueil', haut: false, roles: [], ecrire: [], blocs: [] };
  const b = (type, o) => p.blocs.push(Object.assign({ id: dUid('b') + Math.floor(Math.random() * 999), type, w: devBlocInfo(type)[3], h: devBlocInfo(type)[4] || undefined, titre: devBlocInfo(type)[2] }, o || {}));
  const listes = cfg.listes.map(l => l.nom);
  if (modele === 'registre') {
    const l = devNouvelleListe(devNomLibre('Entrées', listes), [{ nom: 'Client', type: 'texte', requis: true }, { nom: 'Quantité', type: 'nombre' }, { nom: 'Montant', type: 'argent' }, { nom: 'Employé', type: 'employe' }, { nom: 'Date', type: 'date' }]);
    b('chiffre', { titre: 'Total', formule: `SOMME([${l.nom}.Montant])`, format: 'argent', w: 4 }); b('chiffre', { titre: 'Quantité', formule: `SOMME([${l.nom}.Quantité])`, w: 4 }); b('chiffre', { titre: 'Entrées', formule: `NB([${l.nom}.Client])`, w: 4 });
    b('tableau', { titre: 'Registre', liste: l.id, w: 12 });
  } else if (modele === 'suivi') {
    const l = devNouvelleListe(devNomLibre('Tâches', listes), [{ nom: 'Tâche', type: 'texte', requis: true }, { nom: 'Responsable', type: 'employe' }, { nom: 'État', type: 'choix', options: 'À faire, En cours, Fini' }]);
    b('kanban', { titre: 'Suivi', liste: l.id, groupe: l.champs[2].id });
  } else if (modele === 'tableau') {
    b('chiffre', { titre: 'Effectif', formule: '[Site.Effectif]' }); b('chiffre', { titre: 'Barils', formule: '[Site.Barils]' }); b('chiffre', { titre: 'Salaires', formule: '[Site.Salaires]', format: 'argent' }); b('chiffre', { titre: 'Primes', formule: '[Site.Primes]', format: 'argent' });
    b('classement', { titre: 'Meilleurs runners' }); b('effectif', { titre: 'Effectif par grade' });
  } else if (modele === 'infos') {
    b('titre', { titre: nom, texte: 'Présentation' }); b('texte', { titre: 'Règles', texte: '- Première règle\n- Deuxième règle', w: 8 }); b('checklist', { titre: 'À faire', texte: 'Lire le règlement\nSigner le contrat' });
  }
  cfg.pages.push(p); DEV_PAGE_SEL = p.id; DEV_BLOC_SEL = ''; devToucher();
}
function devDupliquerPage(i) {
  devMemoriser(); const p = dClone(dc().pages[i]); p.id = 'x_' + dUid('p'); p.nom = devNomLibre(p.nom, dc().pages.map(x => x.nom));
  p.blocs.forEach((b, n) => { b.id = dUid('b') + n; }); dc().pages.push(p); DEV_PAGE_SEL = p.id; devToucher();
}
function devAjouterBloc(type, avant) {
  const p = dc().pages.find(x => x.id === DEV_PAGE_SEL); if (!p) return;
  devMemoriser();
  const i = devBlocInfo(type), b = { id: dUid('b'), type, w: i[3], titre: i[2] };
  if (i[4]) b.h = i[4];
  if (['tableau', 'formulaire', 'graphique', 'kanban', 'calendrier'].includes(type) && dc().listes.length) b.liste = dc().listes[dc().listes.length - 1].id;
  if (p.onglets && p.onglets.length) b.onglet = DEV_ONGLET_PAGE[p.id] || p.onglets[0];
  const j = avant ? p.blocs.findIndex(x => x.id === avant) : -1;
  if (j >= 0) p.blocs.splice(j, 0, b); else p.blocs.push(b);
  DEV_BLOC_SEL = b.id; devToucher();
}
function devLacher(e, avant) {
  e.preventDefault(); e.stopPropagation();
  const d = e.dataTransfer.getData('text'); if (!d) return;
  if (d.startsWith('neuf:')) return devAjouterBloc(d.slice(5), avant);
  const p = dc().pages.find(x => x.id === DEV_PAGE_SEL); if (!p || d === avant) return;
  const i = p.blocs.findIndex(x => x.id === d); if (i < 0) return;
  devMemoriser();
  const [b] = p.blocs.splice(i, 1); const j = avant ? p.blocs.findIndex(x => x.id === avant) : -1;
  if (j < 0) p.blocs.push(b); else p.blocs.splice(j, 0, b);
  devToucher();
}
function devEtirer(e, id) {
  e.preventDefault(); e.stopPropagation();
  const p = dc().pages.find(x => x.id === DEV_PAGE_SEL), b = p.blocs.find(x => x.id === id), el = e.target.closest('.dv-poste'), grille = el.parentNode;
  const x0 = e.clientX, y0 = e.clientY, w0 = el.offsetWidth, h0 = el.offsetHeight, col = grille.clientWidth / 12;
  let w = b.w, h = b.h || 0;
  devMemoriser();
  const bouge = ev => {
    w = Math.min(12, Math.max(1, Math.round((w0 + ev.clientX - x0) / col)));
    if (Math.abs(ev.clientY - y0) > 12) h = Math.max(40, Math.round((h0 + ev.clientY - y0) / 20) * 20);
    el.style.gridColumn = 'span ' + w; if (h) el.style.minHeight = h + 'px';
  };
  const fin = () => { removeEventListener('pointermove', bouge); removeEventListener('pointerup', fin); b.w = w; b.h = h; DEV_BLOC_SEL = id; devToucher(); };
  addEventListener('pointermove', bouge); addEventListener('pointerup', fin);
}
function devInspecteur(p, pi) {
  const j = p.blocs.findIndex(b => b.id === DEV_BLOC_SEL), cfg = dc();
  if (j < 0) {
    const ch = `pages.${pi}`;
    return panneau('⚙️ La page', `${eLigne('Nom', eIn(ch + '.nom', 'Nom'))}${eLigne('Icône', eIn(ch + '.ico', '📄'))}${eLigne('Sa carte s’affiche sur', eSel(ch + '.hub', Object.entries(DEV_HUBS), 'accueil'))}${eLigne('Texte sous la carte', eIn(ch + '.sous', ''))}${eLigne('Couleur de la carte', eCoul(ch + '.couleur'))}${eCase(ch + '.haut', 'Aussi dans la barre du haut', false)}
      ${eLigne('Qui peut la voir (la Direction toujours)', eRoles(ch + '.roles'))}${eLigne('Qui peut saisir (aucun coché = tous ceux qui voient)', eRoles(ch + '.ecrire'))}
      ${eLigne('Onglets dans la page (séparés par des virgules)', `<input class="field" value="${esc((p.onglets || []).join(', '))}" onchange="dS('${ch}.onglets',this.value.split(',').map(x=>x.trim()).filter(Boolean))">`)}
      <button class="btn btn-sm" onclick="devDupliquerPage(${pi})">⧉ Dupliquer</button> <button class="btn btn-sm btn-red" onclick="dRetirer('pages',${pi},'la page')">🗑️ Supprimer la page</button>`);
  }
  const b = p.blocs[j], ch = `pages.${pi}.blocs.${j}`, l = devListe(cfg, b.liste);
  const champs = (l ? l.champs : []), listes = [['', '— choisir —']].concat(cfg.listes.map(x => [x.id, x.nom]));
  let h = eLigne('Titre', eIn(ch + '.titre', 'Titre'));
  if (['tableau', 'formulaire', 'graphique', 'kanban', 'calendrier'].includes(b.type))
    h += eLigne('Liste de données', eSel(ch + '.liste', listes)) + `<button class="btn btn-sm" onclick="DEV_LISTE_SEL='${b.liste || ''}';DEV_ONGLET='donnees';devEditeur()">🗃️ Gérer les listes et colonnes</button>`;
  if (['chiffre', 'jauge'].includes(b.type)) h += eLigne('Calcul', eFormule(ch + '.formule', 'SOMME([Liste.Montant])')) + (b.type === 'jauge' ? eLigne('Objectif', eFormule(ch + '.objectif', '100000')) : '') + eLigne('Afficher en', eSel(ch + '.format', [['', 'Nombre'], ['argent', 'Argent $'], ['pourcent', 'Pourcentage']]));
  if (['titre', 'texte', 'chiffre', 'bouton'].includes(b.type)) h += eLigne(b.type === 'texte' ? 'Texte (**gras**, - puce)' : 'Texte sous le titre', b.type === 'texte' ? eZone(ch + '.texte', 'Ton texte', 7) : eIn(ch + '.texte', ''));
  if (b.type === 'checklist') h += eLigne('Une case par ligne', eZone(ch + '.texte', 'Case 1\nCase 2', 6));
  if (b.type === 'graphique') h += eLigne('Forme', eSel(ch + '.forme', [['bar', 'Barres'], ['line', 'Courbe'], ['doughnut', 'Anneau'], ['pie', 'Camembert']], 'bar')) + eLigne('Regrouper par', eSel(ch + '.groupe', [['', '— choisir —']].concat(champs.map(c => [c.id, c.nom])))) + eLigne('Additionner', eSel(ch + '.valeur', [['', 'Le nombre de lignes']].concat(champs.filter(c => ['nombre', 'argent', 'calcul'].includes(c.type)).map(c => [c.id, c.nom]))));
  if (b.type === 'kanban') h += eLigne('Colonnes selon', eSel(ch + '.groupe', champs.filter(c => c.type === 'choix').map(c => [c.id, c.nom])));
  if (b.type === 'tableau') h += eLigne('Colonnes affichées (aucune = toutes)', `<div class="dv-puces">${champs.map(c => `<button class="dv-puce${(b.colonnes || []).includes(c.id) ? ' on' : ''}" onclick="dListeBasc('${ch}.colonnes','${c.id}')">${esc(c.nom)}</button>`).join('')}</div>`) + eLigne('Lignes maximum', eIn(ch + '.max', '100', 'n'));
  if (['tableau', 'graphique', 'kanban', 'calendrier'].includes(b.type)) h += eLigne('Filtre (n’afficher que si…)', eFormule(ch + '.filtre', '[Montant] > 0', b.liste));
  if (b.type === 'formulaire') h += eLigne('Texte du bouton', eIn(ch + '.libelle', 'Enregistrer'));
  if (b.type === 'classement') h += eLigne('Nombre de places', eIn(ch + '.max', '10', 'n'));
  if (['image', 'video'].includes(b.type)) h += eLigne('Adresse (https://…)', eIn(ch + '.url', 'https://…'));
  if (b.type === 'rebours') h += eLigne('Date visée', `<input class="field" type="datetime-local" value="${esc(b.date || '')}" onchange="dS('${ch}.date',this.value)">`);
  if (b.type === 'bouton') {
    h += eLigne('Quand on clique', eSel(ch + '.action', [['', '— choisir —'], ['saisir', 'Ouvrir un formulaire'], ['page', 'Aller à une page'], ['lien', 'Ouvrir un lien'], ['auto', 'Lancer une automatisation']]));
    if (b.action === 'saisir') h += eLigne('Liste', eSel(ch + '.liste', listes));
    if (b.action === 'page') h += eLigne('Page', eSel(ch + '.cible', [['', '—']].concat(cfg.pages.map(x => [x.id, x.nom]), PERMS.direction.map(v => [v, v]))));
    if (b.action === 'lien') h += eLigne('Adresse', eIn(ch + '.url', 'https://…'));
    if (b.action === 'auto') h += eLigne('Automatisation (déclencheur « bouton »)', eSel(ch + '.auto', [['', '—']].concat(cfg.autos.filter(a => a.quand && a.quand.type === 'bouton').map(a => [a.id, a.nom]))));
  }
  h += `<div class="dv-2c">${eLigne('Largeur (1 à 12)', eIn(ch + '.w', '6', 'n'))}${eLigne('Hauteur (px)', eIn(ch + '.h', 'auto', 'n'))}${eLigne('Taille du contenu (%)', eIn(ch + '.taille', '100', 'n'))}</div>
    ${eLigne('Couleur', eCoul(ch + '.couleur'))}${eLigne('Fond', eCoul(ch + '.fond'))}${eCase(ch + '.centre', 'Centré', false)}${eCase(ch + '.sansCadre', 'Sans cadre', false)}`;
  if (p.onglets && p.onglets.length) h += eLigne('Onglet', eSel(ch + '.onglet', p.onglets.map(o => [o, o]), p.onglets[0]));
  h += `<button class="btn btn-sm" onclick="dDeplacer('pages.${pi}.blocs',${j},-1)">↑</button> <button class="btn btn-sm" onclick="dDeplacer('pages.${pi}.blocs',${j},1)">↓</button>
    <button class="btn btn-sm" onclick="devDupliquerBloc()">⧉</button> <button class="btn btn-sm btn-red" onclick="DEV_BLOC_SEL='';dRetirer('pages.${pi}.blocs',${j})">🗑️</button> <button class="btn btn-sm" onclick="DEV_BLOC_SEL='';devEditeur()">Réglages de la page</button>`;
  return panneau(`${devBlocInfo(b.type)[1]} ${esc(devBlocInfo(b.type)[2])}`, h);
}
function devDupliquerBloc() { const p = dc().pages.find(x => x.id === DEV_PAGE_SEL), j = p.blocs.findIndex(b => b.id === DEV_BLOC_SEL); if (j < 0) return; devMemoriser(); const c = dClone(p.blocs[j]); c.id = dUid('b'); p.blocs.splice(j + 1, 0, c); DEV_BLOC_SEL = c.id; devToucher(); }
function ePages() {
  const cfg = dc();
  if (!cfg.pages.some(p => p.id === DEV_PAGE_SEL)) DEV_PAGE_SEL = (cfg.pages[0] || {}).id || '';
  const pi = cfg.pages.findIndex(p => p.id === DEV_PAGE_SEL), p = cfg.pages[pi];
  const barre = `<div class="dv-barre">${cfg.pages.map(x => `<button class="btn btn-sm${x.id === DEV_PAGE_SEL ? ' btn-gold' : ''}" onclick="DEV_PAGE_SEL='${x.id}';DEV_BLOC_SEL='';devEditeur()">${esc(x.ico || '📄')} ${esc(x.nom)}</button>`).join('')}
    <span style="flex:1"></span><span class="hint">Nouvelle page :</span>${[['vide', 'Vide'], ['registre', 'Registre'], ['suivi', 'Suivi'], ['tableau', 'Tableau de bord'], ['infos', 'Infos']].map(([k, n]) => `<button class="btn btn-sm" onclick="devNouvellePage('${k}')">＋ ${n}</button>`).join('')}</div>`;
  if (!p) return barre + '<div class="empty">Aucune page pour l’instant : choisis un modèle ci-dessus.<br>Pour modifier une page existante du site, va dessus puis clique sur « ✏️ Retoucher cette page » en bas.</div>';
  const onglets = p.onglets || [], cur = onglets.includes(DEV_ONGLET_PAGE[p.id]) ? DEV_ONGLET_PAGE[p.id] : onglets[0];
  const blocs = p.blocs.filter(b => !onglets.length || (b.onglet || onglets[0]) === cur);
  return barre + `<div class="dv-atelier">
    <div class="panel dv-palette"><label class="f-lbl">Glisse un bloc</label>${DEV_BLOCS.map(([t, i, n]) => `<div class="dv-outil" draggable="true" ondragstart="event.dataTransfer.setData('text','neuf:${t}')" onclick="devAjouterBloc('${t}')">${i} ${esc(n)}</div>`).join('')}</div>
    <div><div class="dv-outils"><b style="font-size:1.1rem">${esc(p.ico || '')} ${esc(p.nom)}</b><span style="flex:1"></span><button class="btn btn-sm${DEV_TEL ? ' btn-gold' : ''}" onclick="DEV_TEL=!DEV_TEL;devEditeur()">📱 Téléphone</button><button class="btn btn-sm" onclick="show('${p.id}')">👁 Voir la page</button></div>
      ${onglets.length ? `<div class="tabs">${onglets.map((o, i) => `<button class="btn btn-sm${o === cur ? ' btn-gold' : ''}" onclick="DEV_ONGLET_PAGE['${p.id}']=dc().pages[${pi}].onglets[${i}];devEditeur()">${esc(o)}</button>`).join('')}</div>` : ''}
      <div class="dv-grille dv-toile${DEV_TEL ? ' tel' : ''}" ondragover="event.preventDefault()" ondrop="devLacher(event,'')">
        ${blocs.map(b => `<div class="dv-poste${b.id === DEV_BLOC_SEL ? ' sel' : ''}" style="grid-column:span ${Math.min(12, +b.w || 6)};${+b.h ? `min-height:${+b.h}px` : ''}" draggable="true" ondragstart="event.dataTransfer.setData('text','${b.id}')" ondrop="devLacher(event,'${b.id}')" onclick="DEV_BLOC_SEL='${b.id}';devEditeur()">
          <div class="dv-apercu">${devBlocHTML(p, Object.assign({}, b, { w: 12 }))}</div><i class="dv-poignee" onpointerdown="devEtirer(event,'${b.id}')" onclick="event.stopPropagation()" title="Étirer"></i></div>`).join('')}
        <div class="dv-depot">⇩ Dépose un bloc ici, ou clique dessus à gauche</div></div></div>
    <div class="dv-inspecteur">${devInspecteur(p, pi)}</div></div>`;
}

/* ================== 4. DONNÉES & CALCULS ================== */
function devAjouterListe() { devMemoriser(); const l = devNouvelleListe(devNomLibre('Ma liste', dc().listes.map(x => x.nom)), [{ nom: 'Nom', type: 'texte', requis: true }]); DEV_LISTE_SEL = l.id; devToucher(); }
function eDonnees() {
  const cfg = dc();
  if (!cfg.listes.some(l => l.id === DEV_LISTE_SEL)) DEV_LISTE_SEL = (cfg.listes[0] || {}).id || '';
  const i = cfg.listes.findIndex(l => l.id === DEV_LISTE_SEL), l = cfg.listes[i];
  const barre = `<div class="dv-barre">${cfg.listes.map(x => `<button class="btn btn-sm${x.id === DEV_LISTE_SEL ? ' btn-gold' : ''}" onclick="DEV_LISTE_SEL='${x.id}';devEditeur()">🗃️ ${esc(x.nom)}</button>`).join('')}<button class="btn btn-sm" onclick="devAjouterListe()">＋ Nouvelle liste</button></div>`;
  if (!l) return barre + '<div class="empty">Une liste, c’est ton propre tableau : véhicules, clients, livraisons… Crée-en une.</div>';
  const lignes = devLignes(l.id), ex = lignes[lignes.length - 1];
  return barre + panneau('Colonnes', `${eLigne('Nom de la liste', eIn(`listes.${i}.nom`, 'Nom'))}
    <div class="dv-defile"><table><thead><tr><th></th><th>Nom</th><th>Type</th><th>Choix / calcul</th><th>Exemple</th><th>Obligatoire</th><th></th></tr></thead><tbody>
    ${l.champs.map((c, j) => {
      const ch = `listes.${i}.champs.${j}`; let essai = '';
      if (c.type === 'calcul' && c.formule) { const r = DevFormules.calculer(c.formule, devRef(cfg, l, ex || { v: {} })); essai = r.ok ? `✅ ${esc(devFormat(r.v, c.format))}` : `⚠️ ${esc(r.err)}`; }
      return `<tr><td><button class="btn btn-sm" onclick="dDeplacer('listes.${i}.champs',${j},-1)">↑</button></td><td>${eIn(ch + '.nom', 'Nom')}</td><td>${eSel(ch + '.type', DEV_TYPES)}</td>
        <td style="min-width:300px">${c.type === 'choix' ? eIn(ch + '.options', 'À faire, En cours, Fini') : c.type === 'calcul' ? eFormule(ch + '.formule', '[Quantité] * 5', l.id) + eSel(ch + '.format', [['', 'Nombre'], ['argent', 'Argent $'], ['pourcent', 'Pourcentage']]) : ''}</td>
        <td>${essai}</td><td>${c.type === 'calcul' ? '' : eCase(ch + '.requis', '', false)}</td><td><button class="btn btn-sm" onclick="dRetirer('listes.${i}.champs',${j},'la colonne')">🗑️</button></td></tr>`;
    }).join('')}</tbody></table></div>
    <button class="btn btn-sm" onclick="dAjouter('listes.${i}.champs',{id:dUid('c'),nom:'Colonne ${l.champs.length + 1}',type:'texte'})">＋ Colonne</button>
    <button class="btn btn-sm" onclick="dAjouter('listes.${i}.champs',{id:dUid('c'),nom:'Calcul ${l.champs.length + 1}',type:'calcul',formule:''})">＋ Calcul</button>`)
  + `<div class="dv-2">` + panneau('Couleurs automatiques', `${(l.regles || []).map((r, k) => `<div class="dv-rang">${eFormule(`listes.${i}.regles.${k}.formule`, '[Montant] > 1000', l.id)}${eCoul(`listes.${i}.regles.${k}.couleur`)}<button class="btn btn-sm" onclick="dRetirer('listes.${i}.regles',${k})">🗑️</button></div>`).join('')}
    <button class="btn btn-sm" onclick="dAjouter('listes.${i}.regles',{formule:'',couleur:'#d9534f'})">＋ Colorer la ligne si…</button>`)
  + panneau('Saisies', `<p>${lignes.length} ligne(s), dont les essais du brouillon.</p><button class="btn btn-sm btn-gold" onclick="devSaisir('${l.id}')">＋ Saisie d’essai</button> <button class="btn btn-sm" onclick="devCsv('${l.id}')">⬇ Excel</button>
    <p class="hint">En brouillon, les saisies sont des <b>essais</b> : elles ne touchent pas les vraies données et disparaissent à la mise en ligne.</p>
    <button class="btn btn-sm btn-red" onclick="dRetirer('listes',${i},'la liste « ${esc(l.nom.replace(/'/g, '’'))} »')">🗑️ Supprimer la liste</button>`) + '</div>';
}

/* ---------- constructeur de calcul (briques) ---------- */
let DEV_CONSTR = null;
function devConstructeur(chemin, contexte) {
  const cfg = dc(), paie = contexte === 'paie', l = paie ? null : devListe(cfg, contexte);
  DEV_CONSTR = { chemin, l, paie };
  const brique = (t, ins, cls) => `<button type="button" class="dv-brique ${cls || ''}" data-ins="${esc(ins || t)}" onclick="devBrique(this.dataset.ins)">${esc(t)}</button>`;
  let h = '';
  if (paie) h += `<label class="f-lbl">Données de l’employé</label>` + DEV_VARS_PAIE.map(v => brique(v, `[${v}]`, 'd')).join('');
  else {
    if (l) h += `<label class="f-lbl">Colonnes de « ${esc(l.nom)} » (ligne en cours)</label>` + l.champs.map(c => brique(c.nom, `[${c.nom}]`, 'd')).join('');
    h += cfg.listes.map(x => `<label class="f-lbl">Toute la colonne · ${esc(x.nom)}</label>` + x.champs.map(c => brique(c.nom, `[${x.nom}.${c.nom}]`, 's')).join('')).join('');
    h += `<label class="f-lbl">Données du site</label>` + ['Effectif', 'Barils', 'Salaires', 'Primes', 'Semaine', 'Prix du baril', 'Quotas atteints'].map(v => brique(v, `[Site.${v}]`, 's')).join('');
  }
  h += `<label class="f-lbl">Opérations</label>` + ['+', '-', '*', '/', '(', ')', ';', '>', '<', '=', '>=', '<=', '<>', '%'].map(o => brique(o === '*' ? '×' : o === '/' ? '÷' : o, o === '%' ? '%' : ` ${o} `, 'o')).join('')
    + [['SI … alors … sinon', 'SI( ; ; )'], ['Somme', 'SOMME()'], ['Somme si', 'SOMMESI( ; ; )'], ['Moyenne', 'MOYENNE()'], ['Compter', 'NB()'], ['Compter si', 'NBSI( ; )'], ['Minimum', 'MIN( ; )'], ['Maximum', 'MAX( ; )'], ['Arrondi', 'ARRONDI( ; 0)'], ['Plafond', 'PLAFOND( ; )'], ['Plancher', 'PLANCHER( ; )'], ['Et', 'ET( ; )'], ['Ou', 'OU( ; )']].map(([n, i]) => brique(n, i, 'o')).join('');
  openModal(`<h3>🧮 Construire le calcul</h3><textarea class="field" id="dvFormule" rows="3" style="font-family:var(--f-mono)" oninput="devEssayer()">${esc(devLit(chemin, ''))}</textarea>
    <div id="dvResultat" class="dv-sous" style="margin:6px 0 10px"></div><div style="max-height:42vh;overflow:auto">${h}</div>
    <button class="btn btn-gold" style="width:100%;margin-top:12px" onclick="var v=document.getElementById('dvFormule').value.trim();closeModal();dS('${chemin}',v)">Utiliser ce calcul</button>`);
  $('#modalBox').style.maxWidth = '720px'; devEssayer();
}
function devBrique(ins) {
  const t = document.getElementById('dvFormule'), a = t.selectionStart, z = t.selectionEnd;
  t.value = t.value.slice(0, a) + ins + t.value.slice(z);
  const p = a + (ins.includes('(') && ins.length > 3 ? ins.indexOf('(') + 1 : ins.length);
  t.focus(); t.setSelectionRange(p, p); devEssayer();
}
function devEssayer() {
  const t = document.getElementById('dvFormule'), s = document.getElementById('dvResultat'); if (!t || !DEV_CONSTR) return;
  if (!t.value.trim()) { s.textContent = 'Clique sur les briques, ou écris directement.'; return; }
  const { l, paie } = DEV_CONSTR;
  const r0 = (S.runners || [])[0] || { nom: 'Exemple', barils: 8000, grade: 1 };
  const ref = paie ? devVarsPaie(r0, 10000, 12000) : devRef(dc(), l, l ? (devLignes(l.id).slice(-1)[0] || { v: {} }) : null);
  const r = DevFormules.calculer(t.value, ref);
  s.textContent = r.ok ? `✅ Résultat${paie ? ' pour ' + r0.nom : ''} : ${devFormat(r.v)}` : '⚠️ ' + r.err;
}

/* ================== 5. RÈGLES & PAIE ================== */
const DEV_REGLAGES = [['prix', 'Prix du baril ($)'], ['primeBase', 'Prime de base ($)'], ['prixRecrue', 'Montant par recrue ($)'], ['prixBidonCom', 'Montant par bidon (commerciaux, $)'], ['limite', 'Limite ($)'], ['objectif', 'Objectif de la semaine'], ['capBidons', 'Plafond de bidons']];
function devSimulation() {
  const regles = dc().regles;
  let runners = (S.runners || []).slice(), fictif = false;
  if (!runners.length) { fictif = true; runners = GRADES.map((g, i) => ({ nom: 'Exemple ' + g.nom, grade: i, barils: Math.round((g.quota || 3000) * 1.5) })); }
  const avant = runners.map(r => ({ s: salaireDe(r), p: primeProj(r) }));
  const sauvegarde = JSON.stringify(S.settings);
  let apres;
  try {
    devAppliquerRegles(regles);
    apres = runners.map(r => {
      const s = salaireDeUsine(r), p = primeProjUsine(r), absent = r.absent || absDe(r.nom);
      return { s: absent ? s : devPaie(regles.fSalaire, r, s, s, p), p: PRIMES_OFF ? p : devPaie(regles.fPrime, r, p, s, p) };
    });
  } finally { S.settings = JSON.parse(sauvegarde); appliquerGrades(); }
  const tot = (l, k) => l.reduce((a, x) => a + x[k], 0);
  const cel = (a, b) => a === b ? money(b) : `<s style="opacity:.5">${money(a)}</s> <b class="gold">${money(b)}</b>`;
  return `${fictif ? '<p class="hint">Aucun runner cette semaine : exemples à 150 % du quota de chaque grade.</p>' : ''}<div class="dv-defile" style="max-height:420px"><table><thead><tr><th>Employé</th><th>Salaire</th><th>Prime</th></tr></thead><tbody>
    ${runners.map((r, i) => `<tr><td>${esc(r.nom)}</td><td>${cel(avant[i].s, apres[i].s)}</td><td>${cel(avant[i].p, apres[i].p)}</td></tr>`).join('')}
    <tr><td><b>TOTAL</b></td><td>${cel(tot(avant, 's'), tot(apres, 's'))}</td><td>${cel(tot(avant, 'p'), tot(apres, 'p'))}</td></tr></tbody></table></div>`;
}
function devAppliquerRegles(regles) {
  const st = S.settings;
  if (Object.keys(regles.grades || {}).length) {
    st.grades = st.grades || []; while (st.grades.length < GRADES.length) st.grades.push({});
    Object.entries(regles.grades).forEach(([i, v]) => { st.grades[i] = Object.assign({}, st.grades[i], v); });
  }
  Object.assign(st, regles.reglages || {});
  if (Object.keys(regles.salPoste || {}).length) st.salPoste = Object.assign({}, salairesPoste(), regles.salPoste);
  appliquerGrades();
}
function eRegles() {
  const r = dc().regles, sp = salairesPoste();
  const champ = (ch, actuel) => `<input class="field" type="number" step="any" value="${esc(devLit(ch, actuel ?? ''))}" onchange="dS('${ch}',this.value,'n')" ${devLit(ch) !== undefined ? 'style="border-color:#e8a020"' : ''}>`;
  const postes = Object.keys(sp);
  return `<div class="dv-2">${panneau('Grades', `<table><thead><tr><th>Grade</th><th>Quota</th><th>Coefficient</th><th>Montée à</th></tr></thead><tbody>${GRADES.map((g, i) => `<tr><td><b>${esc(g.nom)}</b></td><td>${champ(`regles.grades.${i}.quota`, g.quota)}</td><td>${champ(`regles.grades.${i}.mult`, g.mult)}</td><td>${g.merite ? '<small>au mérite</small>' : champ(`regles.grades.${i}.montee`, g.montee)}</td></tr>`).join('')}</tbody></table>
      <p class="hint">Les noms des grades ne se changent pas ici : ils servent de repère aux imports. L’onglet « Textes » permet d’afficher un autre nom.</p>`)}
    ${panneau('Salaires fixes par poste', `<table><tbody>${postes.map((p, i) => `<tr><td>${esc(p)}</td><td><input class="field" type="number" value="${esc(r.salPoste[p] ?? sp[p])}" ${r.salPoste[p] !== undefined ? 'style="border-color:#e8a020"' : ''} onchange="devPoste(${i},this.value)"></td></tr>`).join('')}</tbody></table>`)}
    ${panneau('Montants', DEV_REGLAGES.map(([k, n]) => eLigne(n, champ('regles.reglages.' + k, S.settings[k]))).join(''))}
    ${panneau('Mes propres formules de paie', `${eLigne('Salaire de chaque employé (vide = calcul actuel)', eFormule('regles.fSalaire', '[Salaire actuel]', 'paie'))}${eLigne('Prime de chaque employé (vide = calcul actuel)', eFormule('regles.fPrime', 'SI([Barils] > 10000 ; [Prime actuelle] + 5000 ; [Prime actuelle])', 'paie'))}
      <p class="hint">Si une formule est fausse, le calcul actuel est gardé. Un employé déclaré absent reste à 0 de salaire.</p>`)}</div>
    ${panneau('Avant → après la mise en ligne', devSimulation())}`;
}
function devPoste(i, v) { const p = Object.keys(salairesPoste())[i]; devMemoriser(); if (v === '' || +v === +salairesPoste()[p]) delete dc().regles.salPoste[p]; else dc().regles.salPoste[p] = +v; devToucher(); }

/* ================== 6. ACCÈS ================== */
function eAcces() {
  const cfg = dc(), vues = PERMS.direction.filter(v => !['params', 'bot', 'cloture', 'fcompta', 'frecues'].includes(v));
  const nom = v => { const b = document.querySelector(`#navMore .nav-item[data-view="${v}"]:not(.dv-ajout) .txt, #navTop .nav-item[data-view="${v}"] .txt`); return b ? b.textContent : v; };
  return panneau('Nouveaux rôles', `${cfg.roles.map((r, i) => `<div class="dv-boite">${eLigne('Nom du rôle', eIn(`roles.${i}.nom`, 'Ex. Chef d’équipe'))}${eLigne('Rôle Discord qui le donne', eRoleDiscord(`roles.${i}.discord`))}
      <label class="f-lbl">Pages qu’il voit</label><div class="dv-puces">${vues.map(v => `<button class="dv-puce${(r.vues || []).includes(v) ? ' on' : ''}" onclick="dListeBasc('roles.${i}.vues','${v}')">${esc(nom(v))}</button>`).join('')}</div>
      <button class="btn btn-sm btn-red" onclick="dRetirer('roles',${i},'ce rôle')">🗑️ Supprimer le rôle</button></div>`).join('')}
    <button class="btn btn-sm" onclick="dAjouter('roles',{id:dUid('role'),nom:'Nouveau rôle',vues:['accueil','overview','moi','profil'],discord:''})">＋ Nouveau rôle</button>
    <p class="hint">Un nouveau rôle est utilisable après la mise en ligne. Pour tes pages à toi, coche les rôles dans l’onglet « Pages ».</p>`)
  + panneau('Rôles existants', `<p>La grille « qui voit quoi » et la correspondance avec les rôles Discord sont dans les Paramètres. <b>Attention : elles s’appliquent tout de suite</b>, sans passer par le brouillon.</p><button class="btn btn-sm" onclick="devQuitter();show('params')">⚙️ Ouvrir les Paramètres</button>`);
}

/* ================== 7. TEXTES, RETOUCHES, PAGES PUBLIQUES ================== */
function devTexteAjout() { const a = $('#dvTa').value.trim(), b = $('#dvTb').value.trim(); if (!a || !b) return toast('⚠️ Remplis les deux cases'); devMemoriser(); dc().textes[a] = b; devToucher(); }
function devTexteRetire(i) { devMemoriser(); delete dc().textes[Object.keys(dc().textes)[i]]; devToucher(); }
function devPublicTexte() { const a = $('#dvPa').value.trim(), b = $('#dvPb').value.trim(); if (!a || !b) return toast('⚠️ Remplis les deux cases'); devMemoriser(); dc().public.textes[a] = b; devToucher(); }
function devPublicRetire(i) { devMemoriser(); delete dc().public.textes[Object.keys(dc().public.textes)[i]]; devToucher(); }
function eTextes() {
  const cfg = dc(), nomR = r => `${r.type === 'colonne' ? 'Colonne' : r.type === 'bloc' ? 'Bloc' : 'Texte'} « ${r.cle} » (${r.vue})`;
  const libres = panneau('Textes libres posés sur les pages', `${cfg.libres.map((t, i) => `<div class="dv-rang"><span style="flex:1">« ${esc(t.texte.slice(0, 70))} » · ${t.vue === '*' ? 'toutes les pages' : esc(t.vue)}</span><button class="btn btn-sm" onclick="dRetirer('libres',${i},'ce texte')">🗑️</button></div>`).join('') || '<p class="hint">Aucun.</p>'}
    <p>Pour en ajouter : va sur la page voulue, puis <b>＋ Texte</b> dans la barre du bas.</p>`);
  return `<div class="dv-2">${libres}${panneau('Remplacer un texte partout', `<div class="dv-rang"><input class="field" id="dvTa" placeholder="Texte exact actuel"><input class="field" id="dvTb" placeholder="Nouveau texte"><button class="btn btn-sm btn-gold" onclick="devTexteAjout()">＋</button></div>
      ${Object.entries(cfg.textes).map(([a, b], i) => `<div class="dv-rang"><span style="flex:1">${esc(a)} → <b>${esc(b)}</b></span><button class="btn btn-sm" onclick="devTexteRetire(${i})">🗑️</button></div>`).join('')}`)}
    ${panneau('Retouches de pages', `${cfg.retouches.map((r, i) => `<div class="dv-rang"><span style="flex:1">${esc(nomR(r))}${r.masque ? ' · caché' : ''}${r.texte ? ' · « ' + esc(r.texte) + ' »' : ''}</span><button class="btn btn-sm" onclick="dRetirer('retouches',${i})">🗑️</button></div>`).join('') || '<p class="hint">Aucune retouche.</p>'}
      <p>Pour retoucher : va sur la page voulue, puis clique sur <b>✏️ Retoucher cette page</b> dans la barre du bas et touche l’élément à changer.</p>`)}
    ${panneau('Pages publiques (accueil, candidature, écran TV)', `${eLigne('Bandeau d’annonce en haut', eIn('public.annonce', 'Recrutement ouvert !'))}${eLigne('Couleur principale', eCoul('public.accent'))}
      <label class="f-lbl">Remplacer un texte</label><div class="dv-rang"><input class="field" id="dvPa" placeholder="Texte exact actuel"><input class="field" id="dvPb" placeholder="Nouveau texte"><button class="btn btn-sm btn-gold" onclick="devPublicTexte()">＋</button></div>
      ${Object.entries(cfg.public.textes).map(([a, b], i) => `<div class="dv-rang"><span style="flex:1">${esc(a)} → <b>${esc(b)}</b></span><button class="btn btn-sm" onclick="devPublicRetire(${i})">🗑️</button></div>`).join('')}
      <p class="hint">Visible sur les pages publiques après la mise en ligne.</p>`)}</div>`;
}
function devPinceau() { if (!DEV_PINCEAU && DEV_RANGER) devRanger(false); DEV_PINCEAU = !DEV_PINCEAU; document.body.classList.toggle('dv-pinceau', DEV_PINCEAU); devBandeau(); if (DEV_PINCEAU) toast('✏️ Clique sur un titre, une colonne, un bouton ou une carte', 5000); }
let DEV_CIBLE = [];
document.addEventListener('click', e => {
  if (!DEV_PINCEAU || !devOn() || !e.target.closest('#main') || e.target.closest('.dv-txt')) return;
  e.preventDefault(); e.stopPropagation();
  const t = e.target, choix = [], cle = el => el.dataset.dvCle || dCle(el);
  const th = t.closest('th'); if (th) choix.push({ type: 'colonne', cle: cle(th), nom: 'La colonne « ' + dTxt(th) + ' »' });
  const el = !th && t.closest('button,h2,h3,.lbl,label,.hint,.sub,.pole-sub'); if (el && cle(el)) choix.push({ type: 'texte', cle: cle(el), nom: 'Ce texte / bouton « ' + dTxt(el).slice(0, 40) + ' »' });
  const p = t.closest('.panel');
  if (p) { const ti = p.querySelector('h3,h2,.lbl,.pole-titre'); if (ti) choix.push({ type: 'bloc', cle: p.dataset.dvCle || dCle(ti), nom: 'Tout le bloc « ' + dTxt(ti).slice(0, 40) + ' »' }); }
  if (!choix.length) return toast('Cet élément ne se retouche pas : essaie un titre ou une carte');
  DEV_CIBLE = choix; devRetoucheModal(0);
}, true);
function devRetoucheModal(n) {
  const c = DEV_CIBLE[n], r = dc().retouches.find(x => x.vue === VIEW && x.type === c.type && x.cle === c.cle) || {};
  openModal(`<h3>✏️ Retoucher</h3><div class="dv-puces">${DEV_CIBLE.map((x, i) => `<button class="dv-puce${i === n ? ' on' : ''}" onclick="devRetoucheModal(${i})">${esc(x.nom)}</button>`).join('')}</div>
    <label class="dv-check"><input type="checkbox" id="rtM" ${r.masque ? 'checked' : ''}> <span>Cacher</span></label>
    ${eLigne('Nouveau texte', `<input class="field" id="rtT" value="${esc(r.texte || '')}" placeholder="Laisser vide = inchangé">`)}
    <div class="dv-2c">${eLigne('Couleur du texte', `<input class="field" id="rtC" value="${esc(r.couleur || '')}" placeholder="#ff0000">`)}${eLigne('Couleur de fond', `<input class="field" id="rtF" value="${esc(r.fond || '')}" placeholder="#101a28">`)}${eLigne('Taille (%)', `<input class="field" id="rtZ" type="number" value="${esc(r.taille || '')}" placeholder="100">`)}${eLigne('Largeur (%)', `<input class="field" id="rtL" type="number" value="${esc(r.largeur || '')}" placeholder="auto">`)}</div>
    ${c.type === 'bloc' ? eLigne('Position', `<select class="field" id="rtO"><option value="">Inchangée</option><option value="debut"${r.ordre === 'debut' ? ' selected' : ''}>En premier</option><option value="fin"${r.ordre === 'fin' ? ' selected' : ''}>En dernier</option></select>`) : ''}
    <button class="btn btn-gold" style="width:100%" onclick="devRetoucheOk(${n})">Appliquer au brouillon</button>`);
}
function devRetoucheOk(n) {
  const c = DEV_CIBLE[n], v = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const r = { id: dUid('rt'), vue: VIEW, type: c.type, cle: c.cle };
  if ($('#rtM').checked) r.masque = true;
  [['texte', 'rtT'], ['couleur', 'rtC'], ['fond', 'rtF'], ['taille', 'rtZ'], ['largeur', 'rtL'], ['ordre', 'rtO']].forEach(([k, id]) => { if (v(id)) r[k] = v(id); });
  devMemoriser();
  dc().retouches = dc().retouches.filter(x => !(x.vue === VIEW && x.type === c.type && x.cle === c.cle));
  if (Object.keys(r).length > 4) dc().retouches.push(r);
  closeModal(); devToucher(true); show(VIEW);
}

/* ================== 8. BOT ================== */
function eBot() {
  const b = dc().bot;
  return panneau('Déjà réglable dans « Gestion du bot »', `<p>Messages de bienvenue, salons, rôles, commandes, annonces programmées, modération, statut. <b>Ces réglages s’appliquent dès que tu les enregistres là-bas.</b></p><button class="btn btn-sm" onclick="devQuitter();show('bot')">🤖 Ouvrir Gestion du bot</button>`)
  + panneau('Phrases quand on ping le bot', `${eZone('bot.trolls', 'Une phrase par ligne. Vide = les phrases actuelles du bot.', 6)}`)
  + panneau('Messages avec boutons', `${b.panneaux.map((p, i) => {
      const ch = `bot.panneaux.${i}`;
      return `<div class="dv-boite"><div class="dv-2c">${eLigne('Salon', eSalon(ch + '.salon'))}${eLigne('Titre', eIn(ch + '.titre', 'Titre'))}</div>${eLigne('Texte', eZone(ch + '.texte', 'Texte du message', 3))}<div class="dv-2c">${eLigne('Couleur', eCoul(ch + '.couleur'))}${eLigne('Image (https://…)', eIn(ch + '.image', 'https://…'))}</div>
        ${(p.boutons || []).map((x, k) => {
          const c2 = `${ch}.boutons.${k}`;
          return `<div class="dv-boite"><div class="dv-rang">${eIn(c2 + '.label', 'Texte du bouton')}${eSel(c2 + '.style', [['gris', 'Gris'], ['bleu', 'Bleu'], ['vert', 'Vert'], ['rouge', 'Rouge']], 'gris')}${eSel(c2 + '.type', [['reponse', 'Répond en privé'], ['formulaire', 'Ouvre un formulaire'], ['role', 'Donne / retire un rôle'], ['lien', 'Ouvre un lien']], 'reponse')}<button class="btn btn-sm" onclick="dRetirer('${ch}.boutons',${k})">🗑️</button></div>
            ${(x.type || 'reponse') === 'reponse' ? eZone(c2 + '.reponse', 'Réponse vue seulement par la personne', 2) : ''}
            ${x.type === 'formulaire' ? eLigne('Questions (une par ligne, 5 maximum)', eZone(c2 + '.questions', 'Ton nom\nTa demande', 3)) + eLigne('Les réponses arrivent dans', eSalon(c2 + '.salonReponses')) : ''}
            ${x.type === 'role' ? eRoleDiscord(c2 + '.role') + '<p class="hint">Les rôles qui donnent des droits d’administration sont refusés par le bot.</p>' : ''}
            ${x.type === 'lien' ? eIn(c2 + '.url', 'https://…') : ''}</div>`;
        }).join('')}
        <button class="btn btn-sm" onclick="dAjouter('${ch}.boutons',{id:dUid('bt'),label:'Bouton',type:'reponse'})">＋ Bouton</button> <button class="btn btn-sm btn-red" onclick="dRetirer('bot.panneaux',${i},'ce message')">🗑️ Supprimer le message</button></div>`;
    }).join('')}
    <button class="btn btn-sm" onclick="dAjouter('bot.panneaux',{id:dUid('pn'),titre:'Mon message',texte:'',salon:'',boutons:[]})">＋ Nouveau message</button>
    <p class="hint">Le bot publie (ou met à jour) ces messages environ une minute après la mise en ligne.</p>`);
}

/* ================== 9. AUTOMATISATIONS ================== */
function eAutos() {
  const cfg = dc(), listes = [['', '— liste —']].concat(cfg.listes.map(l => [l.id, l.nom]));
  return panneau('Quand… alors…', `${cfg.autos.map((a, i) => {
    const ch = `autos.${i}`, q = a.quand || {};
    return `<div class="dv-boite"><div class="dv-rang">${eIn(ch + '.nom', 'Nom')}${eCase(ch + '.on', 'Active', true)}<button class="btn btn-sm btn-red" onclick="dRetirer('autos',${i},'cette automatisation')">🗑️</button></div>
      ${eLigne('QUAND', eSel(ch + '.quand.type', [['ajout', 'Une ligne est ajoutée à une liste'], ['seuil', 'Un total est atteint (une fois par semaine)'], ['bouton', 'On clique sur un bouton d’une page'], ['planifie', 'À une heure fixe (par le bot)']], 'ajout'))}
      ${q.type === 'ajout' || !q.type ? `<div class="dv-2c">${eLigne('Liste', eSel(ch + '.quand.liste', listes))}${eLigne('Seulement si (facultatif)', eFormule(ch + '.quand.formule', '[Montant] > 5000', q.liste))}</div>` : ''}
      ${q.type === 'seuil' ? eLigne('Condition', eFormule(ch + '.quand.formule', 'SOMME([Livraisons.Montant]) > 100000')) : ''}
      ${q.type === 'planifie' ? `<div class="dv-2c">${eLigne('Jour', eSel(ch + '.quand.jour', [['', 'Tous les jours'], ['0', 'Lundi'], ['1', 'Mardi'], ['2', 'Mercredi'], ['3', 'Jeudi'], ['4', 'Vendredi'], ['5', 'Samedi'], ['6', 'Dimanche']]))}${eLigne('Heure (de Paris)', `<input class="field" type="time" value="${esc(q.heure || '')}" onchange="dS('${ch}.quand.heure',this.value)">`)}</div>` : ''}
      <label class="f-lbl">ALORS</label>${(a.alors || []).map((x, k) => {
        const c2 = `${ch}.alors.${k}`, types = q.type === 'planifie' ? [['message', 'Envoyer un message Discord']] : [['message', 'Envoyer un message Discord'], ['role_ajouter', 'Donner un rôle Discord'], ['role_retirer', 'Retirer un rôle Discord'], ['prime', 'Ajouter une prime'], ['alerte', 'Afficher une alerte à l’écran']];
        return `<div class="dv-boite"><div class="dv-rang">${eSel(c2 + '.type', types, 'message')}<button class="btn btn-sm" onclick="dRetirer('${ch}.alors',${k})">🗑️</button></div>
          ${(x.type || 'message') === 'message' ? eSalon(c2 + '.salon') + eZone(c2 + '.texte', 'Message. {Nom de colonne}, {date}, {semaine}, {par} sont remplacés.', 3) : ''}
          ${x.type === 'role_ajouter' || x.type === 'role_retirer' ? `<div class="dv-2c">${eLigne('Rôle', eRoleDiscord(c2 + '.roleId'))}${eLigne('Pour qui (nom de la colonne « Employé »)', eIn(c2 + '.champ', 'Employé'))}</div>` : ''}
          ${x.type === 'prime' ? `<div class="dv-2c">${eLigne('Pour qui (colonne « Employé » ou un nom)', eIn(c2 + '.champ', 'Employé'))}${eLigne('Montant', eFormule(c2 + '.montant', '5000', q.liste))}</div>` : ''}
          ${x.type === 'alerte' ? eIn(c2 + '.texte', 'Message') : ''}</div>`;
      }).join('')}<button class="btn btn-sm" onclick="dAjouter('${ch}.alors',{type:'message',salon:'',texte:''})">＋ Action</button></div>`;
  }).join('') || '<p class="hint">Aucune automatisation.</p>'}
    <button class="btn btn-sm btn-gold" onclick="dAjouter('autos',{id:dUid('au'),nom:'Nouvelle automatisation',on:true,quand:{type:'ajout'},alors:[]})">＋ Automatisation</button>
    <p class="hint">En brouillon, rien n’est envoyé sur Discord : une alerte indique ce qui partirait. Le bot refuse de distribuer un rôle qui donne des droits ou un accès au site.</p>`);
}

/* ================== 10. METTRE EN LIGNE ================== */
function devChangements() {
  if (!S.devDraft || !S.devDraft.cfg) return [];
  const a = devLive(), b = devNormer(S.devDraft.cfg), eq = (x, y) => JSON.stringify(x) === JSON.stringify(y), l = [];
  const objets = (cle, nom, ico) => {
    const av = new Map((a[cle] || []).map(x => [x.id, x])), ap = new Map((b[cle] || []).map(x => [x.id, x]));
    ap.forEach((x, id) => { if (!av.has(id)) l.push([ico, `${nom} ajouté(e) : ${x.nom || x.titre || ''}`, cle]); else if (!eq(av.get(id), x)) l.push([ico, `${nom} modifié(e) : ${x.nom || x.titre || ''}`, cle]); });
    av.forEach((x, id) => { if (!ap.has(id)) l.push(['🗑️', `${nom} supprimé(e) : ${x.nom || x.titre || ''}`, cle]); });
  };
  if (!eq(a.theme, b.theme)) l.push(['🎨', 'Apparence modifiée', 'theme']);
  if (!eq(a.libres, b.libres)) l.push(['🔤', 'Textes libres', 'libres']);
  if (!eq(a.menu, b.menu)) l.push(['☰', 'Menu modifié', 'menu']);
  objets('pages', 'Page', '📄'); objets('listes', 'Liste', '🗃️');
  const r = b.regles;
  Object.keys(r.grades || {}).forEach(i => { if (Object.keys(r.grades[i] || {}).length) l.push(['💰', `Barème modifié : ${GRADES[i] ? GRADES[i].nom : i}`, 'regles']); });
  if (Object.keys(r.reglages || {}).length) l.push(['💰', 'Montants modifiés', 'regles']);
  if (Object.keys(r.salPoste || {}).length) l.push(['💰', 'Salaires fixes : ' + Object.keys(r.salPoste).join(', '), 'regles']);
  if (!eq(a.regles.fSalaire || '', r.fSalaire || '')) l.push(['⚠️', 'Formule des SALAIRES modifiée', 'regles']);
  if (!eq(a.regles.fPrime || '', r.fPrime || '')) l.push(['⚠️', 'Formule des PRIMES modifiée', 'regles']);
  objets('roles', 'Rôle', '🔐');
  if (!eq(a.textes, b.textes)) l.push(['✍️', 'Textes remplacés', 'textes']);
  if (!eq(a.retouches, b.retouches)) l.push(['✏️', 'Retouches de pages', 'retouches']);
  if (!eq(a.public, b.public)) l.push(['🌍', 'Pages publiques', 'public']);
  if (!eq(a.bot.trolls, b.bot.trolls)) l.push(['🤖', 'Phrases du bot', 'bot']);
  if (!eq(a.bot.panneaux, b.bot.panneaux)) l.push(['🤖', 'Messages à boutons', 'bot']);
  objets('autos', 'Automatisation', '⚡');
  return l;
}
const devReglagesSauves = () => { const o = {}; ['grades', 'salPoste', 'rolesDiscord'].concat(DEV_REGLAGES.map(x => x[0])).forEach(k => { o[k] = S.settings[k] === undefined ? null : dClone(S.settings[k]); }); return o; };
async function devPublier() {
  const l = devChangements(); if (!l.length) return toast('Rien à mettre en ligne');
  if (!RoxwoodGH.peutEcrire()) return toast('⚠️ Il faut un jeton d’écriture pour mettre en ligne');
  const cfg = dClone(devBrouillon().cfg);
  const paie = l.some(x => x[2] === 'regles');
  if (!confirm(`Mettre en ligne ${l.length} changement(s) pour TOUT LE MONDE ?${paie ? '\n\n⚠️ Les salaires ou les primes changent : vérifie le tableau « Avant → après » dans « Règles & paie ».' : ''}`)) return;
  (S.devHist = S.devHist || []).unshift({ v: (S.dev && S.dev.v) || 0, maj: (S.dev && S.dev.maj) || nowSrv(), par: (S.dev && S.dev.par) || '—', cfg: devLive(), reglages: devReglagesSauves() });
  S.devHist.length = Math.min(S.devHist.length, 10);
  const regles = cfg.regles, avantGrades = Object.keys(regles.grades).length || Object.keys(regles.reglages).length || Object.keys(regles.salPoste).length;
  if (avantGrades) devAppliquerRegles(regles);
  cfg.regles = { grades: {}, reglages: {}, salPoste: {}, fSalaire: regles.fSalaire || '', fPrime: regles.fPrime || '' };
  devRoleDiscord(cfg.roles, devLive().roles);
  S.dev = { cfg, v: ((S.dev && S.dev.v) || 0) + 1, maj: nowSrv(), par: devQui() };
  S.devDraft = null; DEV_ANNULE.length = 0;
  jlog(`Mode DEV · mise en ligne v${S.dev.v} : ${l.map(x => x[1]).join(' · ').slice(0, 300)}`);
  sessionStorage.removeItem('orx_dev'); DEV_PINCEAU = false; DEV_RANGER = false; document.body.classList.remove('dv-pinceau', 'dv-ranger');
  save(); await sbPushNow(true); devAppliquerTout(); show('devmode');
  toast(`🚀 Version ${S.dev.v} en ligne`, 6000);
}
function devRoleDiscord(nouveaux, anciens) {
  let t = (S.settings.rolesDiscord || ROLES_DISCORD_DEF).map(x => ({ ...x }));
  const geres = new Set([...(nouveaux || []), ...(anciens || [])].map(r => r.id));
  t = t.filter(x => !geres.has(x.role));
  (nouveaux || []).forEach(r => { if (r.discord) { const i = t.findIndex(x => x.role === 'membre'); t.splice(i < 0 ? t.length : i, 0, { id: String(r.discord), role: r.id }); } });
  if ((nouveaux || []).length || (anciens || []).length) S.settings.rolesDiscord = t;
}
function devJeter() {
  if (!confirm('Jeter tout le brouillon ? La version en ligne ne change pas.')) return;
  S.devDraft = null; DEV_ANNULE.length = 0; sessionStorage.removeItem('orx_dev');
  save(); sbPushNow(true); devAppliquerTout(); show('devmode'); toast('Brouillon jeté');
}
function devRevenir(i) {
  const h = (S.devHist || [])[i]; if (!h) return;
  if (!confirm(`Remettre en ligne la version d’avant (${new Date(h.maj).toLocaleString('fr-FR')}) ?`)) return;
  const actuel = { v: S.dev.v, maj: S.dev.maj, par: S.dev.par, cfg: devLive(), reglages: devReglagesSauves() };
  Object.entries(h.reglages || {}).forEach(([k, v]) => { if (v === null) delete S.settings[k]; else S.settings[k] = v; });
  appliquerGrades();
  S.dev = { cfg: dClone(h.cfg), v: S.dev.v + 1, maj: nowSrv(), par: devQui() };
  S.devHist.splice(i, 1); S.devHist.unshift(actuel); S.devHist.length = Math.min(S.devHist.length, 10);
  jlog('Mode DEV · retour à une version précédente');
  save(); sbPushNow(true); devAppliquerTout(); devEditeur(); toast('↩ Version précédente remise en ligne');
}
function devExporter() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dc(), null, 1)], { type: 'application/json' })); a.download = 'mode-dev-oil-roxwood.json'; a.click(); }
function devImporter(input) {
  const f = input.files[0]; if (!f) return;
  f.text().then(t => { const o = JSON.parse(t); if (!o || !Array.isArray(o.pages)) throw 0; devMemoriser(); devBrouillon().cfg = devNormer(o); devToucher(); toast('✅ Importé dans le brouillon'); }).catch(() => toast('⚠️ Fichier non reconnu'));
}
function ePublier() {
  const l = devChangements(), onglet = { theme: 'theme', menu: 'menu', pages: 'pages', listes: 'donnees', regles: 'regles', roles: 'acces', textes: 'textes', retouches: 'textes', libres: 'textes', public: 'textes', bot: 'bot', autos: 'autos' };
  return `<div class="dv-2">${panneau(`${l.length} changement(s) en attente`, `${l.map(([i, t, k]) => `<div class="dv-rang"><span>${i}</span><span style="flex:1">${esc(t)}</span><button class="btn btn-sm" onclick="DEV_ONGLET='${onglet[k]}';devEditeur()">👁 Voir</button></div>`).join('') || '<p class="hint">Le brouillon est identique au site en ligne.</p>'}
      <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="btn btn-gold" onclick="devPublier()" ${l.length ? '' : 'disabled'}>🚀 Mettre en ligne pour tout le monde</button><button class="btn" onclick="devJeter()">🗑️ Jeter le brouillon</button></div>`)}
    ${panneau('🕘 Versions précédentes', `<p>En ligne : <b>version ${(S.dev && S.dev.v) || 0}</b>${S.dev ? ` · ${esc(S.dev.par || '')}` : ''}</p>${(S.devHist || []).map((h, i) => `<div class="dv-rang"><span style="flex:1">Version ${h.v} · ${new Date(h.maj).toLocaleString('fr-FR')} · ${esc(h.par)}</span><button class="btn btn-sm" onclick="devRevenir(${i})">Revenir</button></div>`).join('') || '<p class="hint">Aucune pour l’instant.</p>'}
      <label class="f-lbl" style="margin-top:14px">Copie de sécurité du brouillon</label><button class="btn btn-sm" onclick="devExporter()">⬇ Exporter</button> <label class="btn btn-sm">⬆ Importer<input type="file" accept=".json" hidden onchange="devImporter(this)"></label>`)}</div>`;
}

devDemarrer();
if (sessionStorage.getItem('orx_auth') === '1' && typeof VIEW !== 'undefined' && VIEW) { try { applyPerms(); show(VIEW); } catch (e) { console.warn('[DEV]', e); } }

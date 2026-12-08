/* ================== MODE DEV · moteur ==================
   Tout ce que la direction fabrique sans code vit dans trois rubriques de S :
     S.dev       { cfg, v, maj, par }   la version EN LIGNE, vue par tout le monde
     S.devDraft  { cfg, essais, maj, par }  le brouillon, partagé entre les comptes Direction
     S.devHist   [ … ]                  les versions précédentes, pour revenir en arrière
   Les lignes saisies dans les listes sont dans S._tables.oilroxwood_dev_data (fusion ligne par ligne).

   Ce fichier ne réécrit pas admin.html : il enveloppe quelques fonctions globales
   (show, allowedViews, salaireDe, primeProj). Sans configuration, rien ne change.
   Issue de secours : ouvrir admin.html?sansdev ignore toute la personnalisation. */

const DEV_SANS = /[?&]sansdev/.test(location.search);
const DEV_TABLE = 'oilroxwood_dev_data';
SEC_KEYS.push('dev', 'devDraft', 'devHist');
TABLES_LIGNE[DEV_TABLE] = 'id';

const dClone = o => JSON.parse(JSON.stringify(o === undefined ? null : o));
const dUid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function devVide() {
  return { theme: {}, libres: [], menu: { haut: {}, cartes: {}, liens: [], vides: [] }, textes: {}, retouches: [], listes: [], pages: [],
    regles: { grades: {}, reglages: {}, salPoste: {}, fSalaire: '', fPrime: '' }, roles: [], autos: [], bot: { trolls: '', panneaux: [] }, public: { textes: {}, accent: '', annonce: '' } };
}
/* Complète SUR PLACE les rubriques manquantes : le brouillon doit rester le même objet d'un appel à l'autre. */
function devCompleter(o) {
  const v = devVide();
  Object.keys(v).forEach(k => {
    if (o[k] == null) o[k] = v[k];
    else if (['menu', 'regles', 'bot', 'public'].includes(k)) Object.keys(v[k]).forEach(x => { if (o[k][x] == null) o[k][x] = v[k][x]; });
  });
  return o;
}
function devNormer(c) { return devCompleter(Object.assign({}, c || {})); }
function devPeut() {
  if (sessionStorage.getItem('orx_auth') !== '1') return false;
  if (sessionStorage.getItem('orx_user') === 'SECOURS') return true;
  const cu = currentUser();
  return !!cu && (cu.role === 'direction' || estDev(cu.did));
}
function devOn() { return sessionStorage.getItem('orx_dev') === '1' && devPeut(); }
function devLive() { return devNormer(S.dev && S.dev.cfg); }
function devBrouillon() {
  if (!S.devDraft || !S.devDraft.cfg) S.devDraft = { cfg: dClone(devLive()), essais: [], maj: nowSrv(), par: devQui() };
  devCompleter(S.devDraft.cfg);
  return S.devDraft;
}
/* La configuration à AFFICHER : le brouillon pour qui est en mode DEV, la version en ligne pour les autres. */
function CFG() {
  if (DEV_SANS) return devVide();
  return devOn() && S.devDraft && S.devDraft.cfg ? devCompleter(S.devDraft.cfg) : devLive();
}
function devQui() { return (currentUser() || {}).user || sessionStorage.getItem('orx_user') || '?'; }

/* ---------- données des listes ---------- */
function devLignes(listeId) {
  const live = ((S._tables && S._tables[DEV_TABLE]) || []).filter(r => r && r.liste === listeId);
  const supp = new Set(S._tablesSupp || []);
  const vives = live.filter(r => !supp.has(DEV_TABLE + ':' + r.id));
  if (!devOn()) return vives;
  const essais = ((S.devDraft && S.devDraft.essais) || []);
  const caches = new Set(essais.filter(r => r.supprime).map(r => r.id)), modifs = new Map(essais.filter(r => !r.supprime).map(r => [r.id, r]));
  const base = vives.filter(r => !caches.has(r.id)).map(r => modifs.get(r.id) || r);
  const ids = new Set(vives.map(r => r.id));
  return base.concat(essais.filter(r => !r.supprime && !ids.has(r.id) && r.liste === listeId));
}
function devEcrireLigne(row) {
  if (devOn()) {                                              // en brouillon : des essais, jamais les vraies données
    const d = devBrouillon(); d.essais = (d.essais || []).filter(r => r.id !== row.id); d.essais.push(row);
  } else {
    S._tables = S._tables || {}; const t = (S._tables[DEV_TABLE] = (S._tables[DEV_TABLE] || []).slice());
    const i = t.findIndex(r => r.id === row.id); if (i < 0) t.push(row); else t[i] = row;
  }
}
function devSupprimerLigne(id) {
  if (devOn()) {
    const d = devBrouillon(); d.essais = (d.essais || []).filter(r => r.id !== id); d.essais.push({ id, supprime: true });
  } else {
    tombeLigne(DEV_TABLE, id);
    if (S._tables && S._tables[DEV_TABLE]) S._tables[DEV_TABLE] = S._tables[DEV_TABLE].filter(r => r.id !== id);
  }
}
function devPeutEcrireListe() { return RoxwoodGH.peutEcrire() || devOn(); }
function devEnregistrer() { save(); sbPushNow(true); }

/* ---------- les noms utilisables dans les formules ---------- */
const devListe = (cfg, id) => (cfg.listes || []).find(l => l.id === id);
const devListeNom = (cfg, nom) => (cfg.listes || []).find(l => l.nom.trim().toLowerCase() === String(nom).trim().toLowerCase());
const devChampNom = (liste, nom) => (liste.champs || []).find(c => c.nom.trim().toLowerCase() === String(nom).trim().toLowerCase());

function devSite() {
  const r = S.runners || [];
  const som = f => r.reduce((s, x) => { try { return s + (+f(x) || 0); } catch (e) { return s; } }, 0);
  return {
    'effectif': () => r.length, 'barils': () => som(x => x.barils), 'salaires': () => som(salaireDe), 'primes': () => som(primeProj),
    'semaine': () => +S.settings.semaine || 0, 'prix du baril': () => +S.settings.prix || 0,
    'quotas atteints': () => r.filter(x => { try { return quotaOK(x); } catch (e) { return false; } }).length
  };
}
function devValeur(cfg, liste, row, champ, pile) {
  if (champ.type !== 'calcul') {
    const v = row.v ? row.v[champ.id] : undefined;
    if (champ.type === 'nombre' || champ.type === 'argent') return DevFormules.nombre(v);
    if (champ.type === 'case') return !!v;
    return v == null ? '' : v;
  }
  pile = pile || new Set();
  if (pile.has(champ.id)) throw new Error('Le calcul « ' + champ.nom + ' » dépend de lui-même');
  pile.add(champ.id);
  const res = DevFormules.calculer(champ.formule, devRef(cfg, liste, row, pile));
  pile.delete(champ.id);
  if (!res.ok) throw new Error(res.err);
  return res.v;
}
function devRef(cfg, liste, row, pile) {
  return nom => {
    const p = nom.indexOf('.');
    if (p > 0) {
      const a = nom.slice(0, p).trim(), b = nom.slice(p + 1).trim();
      if (a.toLowerCase() === 'site') { const f = devSite()[b.toLowerCase()]; if (f) return f(); throw new Error('Donnée du site inconnue : ' + b); }
      const l = devListeNom(cfg, a); if (!l) throw new Error('Liste inconnue : ' + a);
      const c = devChampNom(l, b); if (!c) throw new Error('« ' + a + ' » n’a pas de colonne « ' + b + ' »');
      return devLignes(l.id).map(r => devValeur(cfg, l, r, c, pile));
    }
    if (liste && row) { const c = devChampNom(liste, nom); if (c) return devValeur(cfg, liste, row, c, pile); }
    throw new Error('Donnée inconnue : [' + nom + ']');
  };
}
function devFormat(v, f) {
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(x => devFormat(x, f)).join(', ');
  const n = Math.round((+v || 0) * 100) / 100;
  if (f === 'argent') return money(n);
  if (f === 'pourcent') return (Math.round(n * 1000) / 10).toLocaleString('fr-FR') + ' %';
  return n.toLocaleString('fr-FR');
}

/* ---------- employés ---------- */
function devEmployes() {
  const m = new Map();
  [...((S.sheets && S.sheets.rh) || []), ...(S.runners || [])].forEach(x => { const n = String((x && x.nom) || '').trim(); if (n) m.set(n.toLowerCase(), n); });
  return [...m.values()].sort((a, b) => a.localeCompare(b));
}
function devDiscordDe(nom) {
  const r = rhRowOf(nom); let d = String((r && r.discord) || '').replace(/\D/g, '');
  if (d.length < 15) { const u = (S.users || []).find(x => String(x.user || '').toLowerCase() === String(nom || '').toLowerCase()); d = String((u && u.did) || ''); }
  return d.length >= 15 ? d : '';
}

/* ================== PAIE : formules personnelles (toujours la version EN LIGNE) ================== */
const salaireDeUsine = salaireDe, primeProjUsine = primeProj;
function devVarsPaie(r, salaire, prime) {
  const g = grade(r);
  const v = {
    'salaire actuel': salaire, 'prime actuelle': prime, 'barils': +r.barils || 0, 'quota': g.quota || 0, 'coefficient': g.mult || 0,
    'grade': g.nom, 'poste': r.poste || '', 'nom': r.nom || '', 'quota atteint': (+r.barils || 0) >= (g.quota || 0),
    'salaire fixe': salFixeDe(r.poste || ''), 'recrues': r.poste ? recruesAuto(r.nom) : 0
  };
  return nom => { const k = nom.toLowerCase(); if (k in v) return v[k]; throw new Error('Donnée inconnue : [' + nom + ']'); };
}
const DEV_VARS_PAIE = ['Salaire actuel', 'Prime actuelle', 'Barils', 'Quota', 'Coefficient', 'Grade', 'Poste', 'Nom', 'Quota atteint', 'Salaire fixe', 'Recrues'];
function devPaie(formule, r, defaut, salaire, prime) {
  if (!formule || DEV_SANS) return defaut;
  const res = DevFormules.calculer(formule, devVarsPaie(r, salaire, prime));
  if (!res.ok) { console.warn('[DEV] formule de paie ignorée :', res.err); return defaut; }   // une formule cassée ne casse jamais la paie
  return Math.max(0, Math.round(DevFormules.nombre(res.v)));
}
salaireDe = function (r) {
  const base = salaireDeUsine(r), f = S.dev && S.dev.cfg && S.dev.cfg.regles && S.dev.cfg.regles.fSalaire;
  if (!f || r.absent || absDe(r.nom)) return base;
  return devPaie(f, r, base, base, primeProjUsine(r));
};
primeProj = function (r) {
  const base = primeProjUsine(r), f = S.dev && S.dev.cfg && S.dev.cfg.regles && S.dev.cfg.regles.fPrime;
  if (!f || PRIMES_OFF) return base;
  return devPaie(f, r, base, salaireDeUsine(r), base);
};

/* ================== APPARENCE ================== */
const DEV_POLICES = ['Archivo', 'Big Shoulders Display', 'IBM Plex Mono', 'Segoe UI', 'Roboto', 'Poppins', 'Montserrat', 'Oswald', 'Bebas Neue', 'Inter', 'Rajdhani', 'Orbitron', 'Playfair Display', 'Comic Neue'];
const DEV_WEB = ['Roboto', 'Poppins', 'Montserrat', 'Oswald', 'Bebas Neue', 'Inter', 'Rajdhani', 'Orbitron', 'Playfair Display', 'Comic Neue'];
const devCoul = v => /^#[0-9a-f]{3,8}$/i.test(String(v || '').trim()) ? v.trim() : '';
const devUrl = v => /^(https?:\/\/|assets\/)[^\s"'()<>\\]+$/i.test(String(v || '').trim()) ? v.trim() : '';
function devCssTheme(t) {
  t = t || {}; let css = '';
  const a = devCoul(t.accent), f = devCoul(t.fond), p = devCoul(t.panneau), x = devCoul(t.texte), h = devCoul(t.barre), ti = devCoul(t.titres);
  if (a) css += `:root,html{--accent:${a};--accent-2:${a};--ambre:${a};--ambre-clair:${a};--or1:${a};--or2:${a};--neon-p:${a};--neon-c:${a}}
#navTop .nav-item.active,#navMore .nav-item.active{color:${a};box-shadow:inset 0 -3px ${a};background:${a}22}
#main .btn-gold,.btn-gold{background:${a};border-color:${a}}#main .gold{color:${a}}#topbarApp::after{background:linear-gradient(90deg,transparent,${a},transparent)}
#topbarApp .brand b{color:${a}}#main .panel h3{color:${a}}`;
  if (f) css += `body,#app{background:${f}!important}:root{--bg:${f};--fond:${f}}`;
  if (p) css += `#main .panel,.modal,#navMore{background:${p}!important}:root{--panel:${p};--plaque:${p}}`;
  if (x) css += `#main,#main td,#main .panel,.modal{color:${x}}:root{--ink:${x};--vapeur:${x}}`;
  if (h) css += `#topbarApp{background:${h}!important}`;
  if (ti) css += `#main h2,#main h3,#main .panel h3,#main .topbar h2{color:${ti}!important}`;
  const img = devUrl(t.image);
  if (img) css += `#app{background:linear-gradient(rgba(5,10,18,${(100 - (t.imageVisible == null ? 30 : +t.imageVisible)) / 100}),rgba(5,10,18,${(100 - (t.imageVisible == null ? 30 : +t.imageVisible)) / 100})),url("${img}") center/cover fixed!important}`;
  if (DEV_POLICES.includes(t.police)) css += `body,#main,#main td,#main .field,.modal{font-family:"${t.police}",system-ui,sans-serif!important}`;
  if (DEV_POLICES.includes(t.policeTitre)) css += `#main h1,#main h2,#main h3,#navTop .nav-item,#topbarApp .brand{font-family:"${t.policeTitre}",system-ui,sans-serif!important}`;
  if (+t.taille && +t.taille !== 100) css += `#main{zoom:${Math.min(160, Math.max(70, +t.taille)) / 100}}`;
  if (t.arrondi !== undefined && t.arrondi !== '') css += `#main .panel,#main .btn,#main .field,#main input,#main select,#main textarea,.modal,.dv-bloc{border-radius:${Math.min(30, Math.max(0, +t.arrondi))}px!important}`;
  if (t.ombres === false) css += `#main .panel{box-shadow:none!important}`;
  if (t.bordure && devCoul(t.bordure)) css += `#main .panel{border-color:${t.bordure}!important}`;
  if (t.particules === false) css += `#bgCanvas{display:none!important}`;
  if (t.animations === false) css += `#main *,#main *::before,#main *::after{animation:none!important;transition:none!important}`;
  if (t.hero === false) css += `#main .hero-sec{visibility:hidden;height:26px!important;min-height:0!important;padding:0!important;margin-bottom:0!important;border:0!important;background:none!important;overflow:hidden}`;
  if (t.menuCote) css += `@media(min-width:1000px){#navTop{position:fixed;left:0;top:var(--refonte-h);bottom:0;width:190px;flex-direction:column;align-items:stretch;margin:0;padding:14px 8px;background:rgba(8,15,25,.96);border-right:1px solid rgba(255,255,255,.1);z-index:40}#navTop .nav-item{text-align:left}#main{margin-left:190px}#topbarApp .brand{flex:1}}`;
  if (t.css) css += '\n' + String(t.css).replace(/<\/?style/gi, '').replace(/@import[^;]*;?/gi, '');
  return css;
}
function devAppliquerTheme() {
  const t = CFG().theme || {};
  let st = document.getElementById('devStyle');
  if (!st) { st = document.createElement('style'); st.id = 'devStyle'; document.head.appendChild(st); }
  const css = devCssTheme(t); if (st.textContent !== css) st.textContent = css;
  [t.police, t.policeTitre].filter(p => DEV_WEB.includes(p)).forEach(p => {
    const id = 'devPolice-' + p.replace(/\W/g, '');
    if (!document.getElementById(id)) { const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(p).replace(/%20/g, '+') + '&display=swap'; document.head.appendChild(l); }
  });
  const logo = devUrl(t.logo), lg = document.getElementById('brandLogo');
  if (lg) { if (!lg.dataset.usine) lg.dataset.usine = lg.getAttribute('src'); const voulu = logo || lg.dataset.usine; if (lg.getAttribute('src') !== voulu && (logo || lg.dataset.perso)) { lg.setAttribute('src', voulu); lg.dataset.perso = logo ? '1' : ''; } }
}

/* ================== MENU & CARTES ==================
   Sur ce site on navigue par la barre du haut et par les CARTES de l'accueil et des pôles.
   Le menu du compte (en haut à droite) n'affiche que le groupe « Mon compte » (.nav-grp-vis). */
const DEV_HUBS = { accueil: 'Accueil', rh: 'Ressources humaines', commercial: 'Commercial', comptable: 'Comptabilité', overview: 'Général', params: 'Paramètres' };
const DEV_CARTES = {
  accueil: [['rh', '🗂️', 'Ressources humaines'], ['commercial', '🧾', 'Commercial'], ['comptable', '💸', 'Comptable'], ['overview', '📊', 'Général'], ['params', '⚙️', 'Paramètres']],
  rh: [['frh', '🗂️', 'Fiches RH'], ['effectif', '👥', 'Effectif'], ['avertissements', '⚖️', 'Avertissements'], ['evenements', '🎉', 'Événements'], ['integration', '🎓', 'Intégration']],
  commercial: [['factures', '🧾', 'Factures'], ['relances', '📞', 'Relances'], ['fventes', '🛒', 'Ventes de la semaine'], ['quotascom', '⚖️', 'Quotas & fer'], ['prodder', '🗡️', 'Produits dérivés'], ['stocks', '📦', 'Gestion des stocks'], ['contrats', '🏢', 'Contrats entreprises']],
  comptable: [['ftablette', '🖥️', 'Tablette'], ['bilan', '🏦', 'Déclaration'], ['cloture', '🗓️', 'Clôture du lundi'], ['semaine', '💰', 'Semaine & Primes']],
  overview: [['felig', '✅', 'Éligibilité'], ['historique', '📈', 'Historique'], ['agenda', '📅', 'Mon agenda'], ['affiches', '🖼️', 'Affiches'], ['quotashist', '📊', 'Quotas']],
  params: [['p_eco', '💼', 'Économie'], ['p_apparence', '🖼️', 'Apparence'], ['p_acces', '🔐', 'Accès & permissions'], ['p_grades', '📐', 'Grades & barèmes'], ['p_donnees', '💾', 'Données & Discord'], ['dlogs', '📡', 'Logs en direct'], ['journal', '📜', 'Journal'], ['bot', '🤖', 'Gestion du bot'], ['maj', '🆕', 'Mises à jour']]
};
const devHubDe = p => DEV_HUBS[p.hub] ? p.hub : 'accueil';
function devLien(i) { const l = (CFG().menu.liens || [])[i]; if (l && devUrl(l.url)) window.open(l.url, '_blank', 'noopener'); }
function devCartes(hub, base) {
  const m = CFG().menu, l = base.slice();
  devPagesVisibles().filter(p => devHubDe(p) === hub).forEach(p => l.push({ emoji: p.ico || '📄', titre: p.nom, sub: p.sous || '', view: p.id, couleur: devCoul(p.couleur) || '#E8A020' }));
  (m.liens || []).forEach((x, i) => { if (devUrl(x.url) && devHubDe(x) === hub) l.push({ emoji: x.ico || '🔗', titre: x.nom, sub: 'Lien externe', view: 'accueil', couleur: '#8A97AB', go: `devLien(${i})`, cle: x.id }); });
  (m.vides || []).filter(x => x.hub === hub).forEach(x => l.push({ emoji: '', titre: '', sub: '', view: 'accueil', couleur: '', cle: x.id, vide: true }));
  if (hub === 'accueil' && devPeut()) l.push({ emoji: '🛠️', titre: 'Mode DEV', sub: 'Fabriquer le site sans code', view: 'devmode', couleur: '#E8A020' });
  return l.map((c, i) => {
    const r = (m.cartes || {})[c.cle || c.view] || {};
    if (c.view === 'devmode') return { c, o: r.ordre ?? i, cache: false };
    return { c: Object.assign({}, c, r.nom ? { titre: r.nom } : {}, r.ico ? { emoji: r.ico } : {}, r.sub ? { sub: r.sub } : {}, devCoul(r.couleur) ? { couleur: r.couleur } : {}), o: r.ordre ?? i, cache: !!r.masque };
  }).filter(x => !x.cache).sort((a, b) => a.o - b.o).map(x => x.c);
}
const cartesHTMLUsine = cartesHTML;
let DEV_RENDUES = [];                       // les cartes affichées, dans l'ordre : sert à les placer et à les déplacer
cartesHTML = function (cartes) {
  if (!DEV_HUBS[VIEW]) { DEV_RENDUES = []; return cartesHTMLUsine(cartes); }
  DEV_RENDUES = devCartes(VIEW, cartes);
  return cartesHTMLUsine(DEV_RENDUES);
};

let DEV_NAV_USINE = null;
function devPagesVisibles() {
  const cfg = CFG(), role = rolePerso(), tout = devPeut() || sessionStorage.getItem('orx_user') === 'SECOURS';
  return (cfg.pages || []).filter(p => tout || (p.roles || []).includes(role));
}
function devMenu() {
  const top = document.getElementById('navTop'), plus = document.getElementById('navMore');
  if (!top || !plus) return;
  if (!DEV_NAV_USINE) DEV_NAV_USINE = [...top.children];
  /* retour à l'origine, puis on applique */
  document.querySelectorAll('#navTop .dv-ajout, #navMore .dv-ajout').forEach(n => n.remove());
  top.textContent = ''; DEV_NAV_USINE.forEach(n => { top.appendChild(n); devRestaurerBouton(n); });
  const m = CFG().menu, compte = plus.querySelector('.nav-grp-vis') || plus;
  const bouton = (vue, ico, nom) => {
    const b = document.createElement('button'); b.className = 'nav-item dv-ajout'; b.dataset.view = vue;
    b.innerHTML = `${esc(ico || '')} <span class="txt">${esc(nom)}</span>`; b.onclick = () => show(vue); return b;
  };
  devPagesVisibles().forEach(p => {
    if (p.haut) top.insertBefore(bouton(p.id, '', p.nom), top.querySelector('[data-view="params"]'));
    compte.appendChild(bouton(p.id, p.ico || '📄', p.nom));
  });
  if (devPeut()) compte.appendChild(bouton('devmode', '🛠️', 'Mode DEV'));
  [...top.querySelectorAll('.nav-item')].map((b, i) => ({ b, r: (m.haut || {})[b.dataset.view] || {}, i }))
    .sort((a, b) => (a.r.ordre ?? a.i) - (b.r.ordre ?? b.i)).forEach(x => {
      const txt = x.b.querySelector('.txt') || x.b; if (x.r.nom) txt.textContent = x.r.nom;
      if (x.r.masque) x.b.classList.add('dv-masque');
      top.appendChild(x.b);
    });
  applyPerms();
  document.querySelectorAll('.nav-item[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === VIEW));
}
function devRestaurerBouton(n) {
  if (!n || !n.classList || !n.classList.contains('nav-item')) return;
  if (n.dataset.usine === undefined) n.dataset.usine = n.innerHTML; else { n.innerHTML = n.dataset.usine; n.classList.remove('dv-masque'); }
}

/* ================== TEXTES & RETOUCHES des pages existantes ================== */
const dTxt = el => String((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
/* La « clé » d'un titre : sans les chiffres, pour que « Détail par employé (6) » reste reconnu à 7. */
const dCle = el => dTxt(el).replace(/[0-9]+/g, '#').slice(0, 80);
function devTextes(racine) {
  const t = CFG().textes || {}; if (!Object.keys(t).length || !racine) return;
  const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  const noeuds = []; while (w.nextNode()) noeuds.push(w.currentNode);
  noeuds.forEach(n => {
    if (n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName)) return;
    if (n.parentNode && n.parentNode.closest && n.parentNode.closest('.dv-editeur')) return;
    const k = n.nodeValue.trim(); if (k && t[k] !== undefined && t[k] !== k) n.nodeValue = n.nodeValue.replace(k, t[k]);
  });
}
function devCibles(type) {
  const m = document.getElementById('main'); if (!m) return [];
  if (type === 'bloc') return [...m.querySelectorAll('.panel')].map(el => ({ el, titre: el.querySelector('h3,h2,.lbl,.pole-titre') })).filter(x => x.titre);
  if (type === 'colonne') return [...m.querySelectorAll('th')].map(el => ({ el, titre: el }));
  return [...m.querySelectorAll('button,h2,h3,.lbl,label,.hint,.sub,.pole-sub')].map(el => ({ el, titre: el }));
}
function devStyleRetouche(el, r) {
  if (r.couleur && devCoul(r.couleur)) el.style.setProperty('color', r.couleur, 'important');
  if (r.fond && devCoul(r.fond)) el.style.setProperty('background', r.fond, 'important');
  if (+r.taille && +r.taille !== 100) el.style.zoom = Math.min(250, Math.max(40, +r.taille)) / 100;
  if (+r.largeur) { el.style.width = r.largeur + '%'; el.style.gridColumn = r.largeur >= 100 ? '1 / -1' : ''; }
}
/* ---------- placer les cartes ----------
   Placement LIBRE : x et w en % de la largeur (suit la taille de l'écran), y et h en pixels.
   Sur téléphone les cartes s'empilent, de haut en bas puis de gauche à droite.
   (Les anciennes dispositions en grille de 60 colonnes restent affichées tant qu'on n'a rien déplacé.) */
let DEV_RANGER = false;
const devCleCarte = c => c.cle || c.view;
const devLarge = () => window.innerWidth > 800;
function devGrilleCartes() { const c = document.querySelector('#main .pole-carte, #main .dv-case-vide'); return c ? c.parentNode : null; }
function devPoser(el, nom, v) { el.style.setProperty(nom, v, 'important'); }
function devPlacer(el, r) {
  devPoser(el, 'position', 'absolute'); devPoser(el, 'margin', '0'); devPoser(el, 'left', r.x + '%'); devPoser(el, 'top', r.y + 'px');
  devPoser(el, 'width', r.w + '%'); devPoser(el, 'height', r.h + 'px'); devPoser(el, 'min-height', '0'); devPoser(el, 'overflow', 'hidden');
}
function devHauteurToile(g) {
  const bas = Math.max(0, ...[...g.children].filter(x => x.style.position === 'absolute').map(x => x.offsetTop + x.offsetHeight));
  devPoser(g, 'height', (DEV_RANGER ? Math.max(bas + 260, window.innerHeight - 180) : bas) + 'px');
}
function devMiseEnPage() {
  if (!DEV_HUBS[VIEW]) return;
  const g = devGrilleCartes(); if (!g || g.children.length !== DEV_RENDUES.length) return;
  const m = CFG().menu, regles = DEV_RENDUES.map(c => (m.cartes || {})[devCleCarte(c)] || {});
  const libre = regles.some(r => r.x !== undefined && r.w > 0);
  const grille = !libre && DEV_RENDUES.some((c, i) => c.vide || regles[i].l || regles[i].h);
  [...g.children].forEach((el, i) => {
    const c = DEV_RENDUES[i];
    el.dataset.cle = devCleCarte(c);
    if (c.vide && !el.classList.contains('dv-case-vide')) {
      el.className = 'dv-case-vide'; el.removeAttribute('onclick'); el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('title'); el.innerHTML = '';
    }
    if (c.vide && libre) el.classList.add('dv-masque');
  });
  if (libre) {
    g.classList.add('dv-libre');
    let bas = Math.max(0, ...regles.map(r => r.w > 0 ? r.y + r.h : 0)), colonne = 0;
    [...g.children].forEach((el, i) => {
      if (DEV_RENDUES[i].vide) return;
      let r = regles[i];
      if (r.x === undefined || !(r.w > 0)) { r = { x: colonne * 20, y: bas + 14, w: 19, h: 190 }; colonne = (colonne + 1) % 5; if (!colonne) bas += 204; }   // carte ajoutée depuis : en dessous
      if (devLarge()) devPlacer(el, r);
      else { el.style.cssText = el.style.cssText.replace(/(position|left|top|width|height|margin|overflow|min-height)\s*:[^;]+;?/g, ''); devPoser(el, 'order', String(Math.round(r.y / 40) * 1000 + Math.round(r.x))); }
    });
    if (devLarge()) devHauteurToile(g);
    else { devPoser(g, 'display', 'flex'); devPoser(g, 'flex-direction', 'column'); g.style.removeProperty('height'); }
  } else if (grille) {
    g.classList.add('dv-cartes'); devPoser(g, 'grid-template-columns', 'repeat(60,minmax(0,1fr))');
    [...g.children].forEach((el, i) => { el.style.gridColumn = 'span ' + Math.min(60, Math.max(10, +regles[i].l || 20)); el.style.minHeight = +regles[i].h ? regles[i].h + 'px' : ''; });
  }
  if (DEV_RANGER) [...g.children].forEach(el => {
    if (!el.classList.contains('dv-case-vide') && !el.querySelector(':scope > .dv-poignee')) el.insertAdjacentHTML('beforeend', '<i class="dv-poignee" title="Étirer"></i>');
  });
}
/* Au premier geste : chaque carte garde exactement la place qu'elle a à l'écran. */
function devLiberer(g) {
  const m = devBrouillon().cfg.menu;
  /* places mesurées à l'écran AVANT de quitter la grille (qui a ses propres marges) */
  const toile = g.getBoundingClientRect();                 // même instant : le défilement peut changer ensuite
  const avant = [...g.children].map(el => ({ el, b: el.getBoundingClientRect() }));
  m.vides = m.vides.filter(v => v.hub !== VIEW);
  g.classList.remove('dv-cartes'); g.classList.add('dv-libre');
  g.style.removeProperty('grid-template-columns');
  const o = g.getBoundingClientRect(), large = g.clientWidth;
  avant.forEach(({ el, b }) => {
    el.style.gridColumn = '';
    if (el.classList.contains('dv-case-vide')) { el.classList.add('dv-masque'); return; }
    const k = el.dataset.cle, r = m.cartes[k] = m.cartes[k] || {};
    if (!b.width) { ['x', 'y', 'w', 'h'].forEach(c => delete r[c]); return; }     // carte cachée : pas de place à mémoriser
    if (r.x === undefined || !(r.w > 0)) Object.assign(r, { x: +(Math.max(0, b.left - o.left) / large * 100).toFixed(2), y: Math.max(0, Math.round(b.top - toile.top)), w: +(Math.min(large, b.width) / large * 100).toFixed(2), h: Math.round(b.height) });
    delete r.l; devPlacer(el, r);
  });
  devHauteurToile(g);
}
function devRanger(oui) {
  const veut = oui === undefined ? !DEV_RANGER : oui;
  if (veut && !devLarge()) return toast('✋ Le placement libre se fait sur ordinateur');
  DEV_RANGER = veut;
  if (DEV_RANGER && DEV_PINCEAU) devPinceau();
  document.body.classList.toggle('dv-ranger', DEV_RANGER);
  if (DEV_HUBS[VIEW]) show(VIEW); else devBandeau();
  if (DEV_RANGER) toast('✋ Attrape une carte et pose-la où tu veux ; le carré orange change sa taille', 6000);
}
function devCartesOrigine() {
  if (!confirm('Remettre les cartes de cette page comme à l’origine ?')) return;
  devMemoriser();
  const m = devBrouillon().cfg.menu;
  DEV_RENDUES.forEach(c => { const r = m.cartes[devCleCarte(c)]; if (r) ['x', 'y', 'w', 'h', 'l', 'ordre'].forEach(k => delete r[k]); });
  m.vides = m.vides.filter(x => x.hub !== VIEW);
  devToucher(true); show(VIEW);
}
['click', 'keydown', 'dragstart'].forEach(type => document.addEventListener(type, e => {      // en rangement, un clic n'ouvre pas la carte
  if (!DEV_RANGER || !devOn() || !e.target.closest || !e.target.closest('#main [data-cle]')) return;
  if (type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault(); e.stopPropagation();
}, true));
document.addEventListener('pointerdown', e => {
  const el = DEV_RANGER && devOn() && e.button === 0 && e.target.closest && e.target.closest('#main [data-cle]'); if (!el) return;
  e.preventDefault();
  const etire = !!e.target.closest('.dv-poignee'), g = el.parentNode, k = el.dataset.cle, x0 = e.clientX, y0 = e.clientY;
  let r = null, depart = null;
  const bouge = ev => {
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (!r) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;                   // simple clic : rien ne bouge
      devMemoriser(); devLiberer(g); r = devBrouillon().cfg.menu.cartes[k]; depart = Object.assign({}, r);
      el.classList.add('dv-enmain');
    }
    const large = g.clientWidth, cran = v => ev.altKey ? Math.round(v) : Math.round(v / 10) * 10;   // aimanté tous les 10 px (Alt : au pixel)
    if (etire) {
      r.w = +(Math.min(large - depart.x / 100 * large, Math.max(150, cran(depart.w / 100 * large + dx))) / large * 100).toFixed(2);
      r.h = Math.max(110, cran(depart.h + dy));
    } else {
      r.x = +(Math.min(large - depart.w / 100 * large, Math.max(0, cran(depart.x / 100 * large + dx))) / large * 100).toFixed(2);
      r.y = Math.max(0, cran(depart.y + dy));
    }
    devPlacer(el, r); devHauteurToile(g);
  };
  const fin = () => {
    removeEventListener('pointermove', bouge); removeEventListener('pointerup', fin);
    if (!r) return;
    el.classList.remove('dv-enmain');
    const y = window.scrollY; devToucher(true); show(VIEW); window.scrollTo(0, y);
  };
  addEventListener('pointermove', bouge); addEventListener('pointerup', fin);
}, true);
let DEV_T_TAILLE = 0, DEV_ETAIT_LARGE = devLarge();
addEventListener('resize', () => { clearTimeout(DEV_T_TAILLE); DEV_T_TAILLE = setTimeout(() => {
  if (devLarge() === DEV_ETAIT_LARGE) return;
  DEV_ETAIT_LARGE = devLarge();
  if (DEV_HUBS[VIEW] && sessionStorage.getItem('orx_auth') === '1') show(VIEW);
}, 200); });

function devRetoucher() {
  const vue = VIEW;
  (CFG().retouches || []).filter(r => r.vue === vue || r.vue === '*').forEach(r => {
    devCibles(r.type).forEach(({ el, titre }) => {
      const cle = el.dataset.dvCle || dCle(titre);
      if (cle !== r.cle) return;
      if (r.masque && (el.dataset.cle === 'devmode' || (el.closest('.pole-carte') || {}).dataset?.cle === 'devmode')) return;   // la porte du mode DEV reste visible
      el.dataset.dvCle = cle;
      if (r.type === 'colonne') {
        const tab = el.closest('table'), i = [...el.parentNode.children].indexOf(el);
        if (!tab) return;
        if (r.masque) tab.querySelectorAll('tr').forEach(tr => { const c = tr.children[i]; if (c) c.classList.add('dv-masque'); });
        if (r.texte && el.textContent !== r.texte) el.textContent = r.texte;
        devStyleRetouche(el, r); return;
      }
      if (r.masque) el.classList.add('dv-masque');
      if (r.texte) {
        const cible = r.type === 'bloc' ? titre : el;
        const n = [...cible.childNodes].find(x => x.nodeType === 3 && x.nodeValue.trim());
        if (n) n.nodeValue = r.texte; else if (!cible.children.length) cible.textContent = r.texte;
      }
      devStyleRetouche(el, r);
      if (r.ordre && el.parentNode && !el.dataset.dvPlace) {
        el.dataset.dvPlace = '1';
        if (r.ordre === 'debut') el.parentNode.insertBefore(el, el.parentNode.firstChild); else el.parentNode.appendChild(el);
      }
    });
  });
}
let DEV_OBS = null, DEV_OBS_T = 0;
function devApresRendu() {
  const m = document.getElementById('main'); if (!m) return;
  if (!DEV_OBS) DEV_OBS = new MutationObserver(() => { clearTimeout(DEV_OBS_T); DEV_OBS_T = setTimeout(devApresRendu, 60); });
  DEV_OBS.disconnect();
  try { if (VIEW !== 'devmode') { devMiseEnPage(); devRetoucher(); devTextes(m); devLibres(); } devTextes(document.getElementById('topbarApp')); }
  catch (e) { console.warn('[DEV] retouches', e); }
  DEV_OBS.observe(m, { childList: true, subtree: true });
}

/* ================== TEXTES LIBRES ==================
   Un texte posé sur une page (existante ou créée). Il flotte à l'endroit choisi, ou pousse le contenu.
   x en % de la largeur, y en pixels. Sur téléphone il se place toujours en haut de page. */
const DEV_MOTS = [['utilisateur', 'le nom de la personne'], ['prénom', 'son prénom'], ['rôle', 'son rôle'], ['salut', 'Bonjour ou Bonsoir'], ['date', 'JJ/MM/AAAA'], ['jour', 'mardi 8 décembre'], ['heure', 'HH:MM'], ['semaine', 'numéro de semaine']];
function devMots(t) {
  const n = new Date(), o = x => Object.assign({ timeZone: 'Europe/Paris' }, x);
  const nom = (currentUser() || {}).user || sessionStorage.getItem('orx_user') || '';
  const heure = n.toLocaleTimeString('fr-FR', o({ hour: '2-digit', minute: '2-digit' }));
  const v = {
    'utilisateur': nom, 'prénom': nom.split(' ')[0], 'prenom': nom.split(' ')[0], 'rôle': ROLES[rolePerso()] || '', 'role': ROLES[rolePerso()] || '',
    'salut': +heure.slice(0, 2) >= 18 || +heure.slice(0, 2) < 5 ? 'Bonsoir' : 'Bonjour',
    'date': n.toLocaleDateString('fr-FR', o({ day: '2-digit', month: '2-digit', year: 'numeric' })),
    'jour': n.toLocaleDateString('fr-FR', o({ weekday: 'long', day: 'numeric', month: 'long' })),
    'heure': heure, 'semaine': String((S.settings && S.settings.semaine) || '')
  };
  return String(t || '').replace(/\{([^{}]+)\}/g, (tout, k) => { const c = k.trim().toLowerCase(); return c in v ? v[c] : tout; });
}
function devStyleLibre(el, t, flotte) {
  let s = `font-size:${Math.min(120, Math.max(10, +t.taille || 28))}px;`;
  if (devCoul(t.couleur)) s += `color:${t.couleur};`;
  if (devCoul(t.fond)) s += `background:${t.fond};padding:10px 18px;border-radius:12px;`;
  if (DEV_POLICES.includes(t.police)) s += `font-family:'${t.police}',system-ui,sans-serif;`;
  s += `font-weight:${t.gras === false ? 400 : 800};`;
  if (t.centre) s += 'text-align:center;';
  if (flotte) s += `position:absolute;top:${+t.y || 0}px;` + (t.centre ? 'left:0;right:0;width:fit-content;margin:0 auto;' : `left:${+t.x || 0}%;`);
  else s += t.centre ? 'margin:18px auto 6px;width:fit-content;' : 'margin:18px 0 6px;width:fit-content;';
  el.style.cssText = s;
}
function devLibres() {
  const m = document.getElementById('main'); if (!m) return;
  const voulus = (CFG().libres || []).filter(t => t.vue === VIEW || t.vue === '*');
  const sig = fpOf([voulus, devOn(), devLarge()]);
  const la = [...m.querySelectorAll(':scope > .dv-txt')];
  if (la.length === voulus.length && (!la.length || m.dataset.dvTxt === sig)) return;
  la.forEach(x => x.remove()); m.dataset.dvTxt = sig;
  if (!voulus.length) return;
  if (getComputedStyle(m).position === 'static') m.style.position = 'relative';
  const enHaut = [];
  voulus.forEach(t => {
    const el = document.createElement('div'); el.className = 'dv-txt' + (devOn() ? ' modifiable' : ''); el.dataset.id = t.id;
    const flotte = !t.pousse && devLarge();
    devStyleLibre(el, t, flotte);
    el.textContent = devMots(t.texte);
    if (flotte) m.appendChild(el); else enHaut.push(el);
  });
  enHaut.reverse().forEach(el => m.insertBefore(el, m.firstChild));
}
setInterval(() => {                                   // l'heure avance toute seule
  if (sessionStorage.getItem('orx_auth') !== '1') return;
  const l = CFG().libres || [];
  document.querySelectorAll('#main > .dv-txt').forEach(el => { const t = l.find(x => x.id === el.dataset.id); if (!t) return; const v = devMots(t.texte); if (el.textContent !== v) el.textContent = v; });
}, 5000);
function devTexteLibre(id) {
  if (!devOn()) return;
  const t = (devBrouillon().cfg.libres || []).find(x => x.id === id) || { texte: '', taille: 28, couleur: '', centre: true, vue: VIEW };
  const polices = [['', 'D’origine']].concat(DEV_POLICES.map(p => [p, p]));
  openModal(`<h3>${id ? '✏️ Modifier le texte' : '＋ Texte libre'}</h3>
    ${id ? '' : `<button class="btn btn-sm" onclick="document.getElementById('lbT').value='Bienvenue {utilisateur}\\n{date}, {heure}'">👋 Bienvenue + date et heure</button>`}
    <div class="f-row"><textarea class="field" id="lbT" rows="3" placeholder="Écris ce que tu veux">${esc(t.texte)}</textarea></div>
    <div class="dv-puces">${DEV_MOTS.map(([k, aide]) => `<button type="button" class="dv-puce" title="${esc(aide)}" data-mot="{${k}}" onclick="var z=document.getElementById('lbT');z.setRangeText(this.dataset.mot,z.selectionStart,z.selectionEnd,'end');z.focus()">{${k}}</button>`).join('')}</div>
    <div class="dv-2c"><div class="f-row"><label class="f-lbl">Taille</label><input class="field" type="number" id="lbS" value="${+t.taille || 28}"></div>
      <div class="f-row"><label class="f-lbl">Couleur (#ffffff)</label><input class="field" id="lbC" value="${esc(t.couleur || '')}" placeholder="d’origine"></div>
      <div class="f-row"><label class="f-lbl">Fond (#101a28)</label><input class="field" id="lbF" value="${esc(t.fond || '')}" placeholder="aucun"></div>
      <div class="f-row"><label class="f-lbl">Police</label><select class="field" id="lbP">${polices.map(([k, n]) => `<option value="${k}"${(t.police || '') === k ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
    <label class="dv-check"><input type="checkbox" id="lbG" ${t.gras === false ? '' : 'checked'}> <span>Gras</span></label>
    <label class="dv-check"><input type="checkbox" id="lbM" ${t.centre ? 'checked' : ''}> <span>Centré sur la page (sinon : place libre)</span></label>
    <label class="dv-check"><input type="checkbox" id="lbU" ${t.pousse ? 'checked' : ''}> <span>Pousser le contenu vers le bas (au lieu de flotter par-dessus)</span></label>
    <label class="dv-check"><input type="checkbox" id="lbA" ${t.vue === '*' ? 'checked' : ''}> <span>Afficher sur toutes les pages</span></label>
    <div style="display:flex;gap:8px"><button class="btn btn-gold" style="flex:1" onclick="devTexteLibreOk('${id || ''}')">Placer</button>${id ? `<button class="btn btn-red" onclick="devTexteLibreOter('${id}')">🗑️</button>` : ''}</div>`);
}
function devTexteLibreOk(id) {
  const v = i => document.getElementById(i), texte = v('lbT').value.trim();
  if (!texte) return toast('⚠️ Écris quelque chose');
  devMemoriser();
  const l = devBrouillon().cfg.libres, anc = l.find(x => x.id === id);
  const t = anc || { id: dUid('tx'), x: 4, y: Math.round(window.scrollY) + 40 };
  Object.assign(t, { texte, taille: +v('lbS').value || 28, couleur: v('lbC').value.trim(), fond: v('lbF').value.trim(), police: v('lbP').value,
    gras: v('lbG').checked, centre: v('lbM').checked, pousse: v('lbU').checked, vue: v('lbA').checked ? '*' : (anc && anc.vue !== '*' ? anc.vue : VIEW) });
  if (!anc) l.push(t);
  closeModal(); devToucher(true); show(VIEW);
}
function devTexteLibreOter(id) { devMemoriser(); const c = devBrouillon().cfg; c.libres = c.libres.filter(x => x.id !== id); closeModal(); devToucher(true); show(VIEW); }
/* en mode DEV : glisser pour déplacer, simple clic pour modifier */
document.addEventListener('pointerdown', e => {
  const el = devOn() && e.button === 0 && e.target.closest && e.target.closest('#main > .dv-txt'); if (!el) return;
  e.preventDefault(); e.stopPropagation();
  const t = devBrouillon().cfg.libres.find(x => x.id === el.dataset.id); if (!t) return;
  const m = el.parentNode, x0 = e.clientX, y0 = e.clientY, g0 = el.offsetLeft, h0 = el.offsetTop, flotte = el.style.position === 'absolute';
  let bouge = false;
  const suivre = ev => {
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (!flotte || (!bouge && Math.abs(dx) < 4 && Math.abs(dy) < 4)) return;
    if (!bouge) { devMemoriser(); bouge = true; }
    const cran = v => ev.altKey ? Math.round(v) : Math.round(v / 10) * 10;
    t.y = Math.max(0, cran(h0 + dy)); el.style.top = t.y + 'px';
    if (!t.centre) { t.x = +(Math.min(m.clientWidth - el.offsetWidth, Math.max(0, cran(g0 + dx))) / m.clientWidth * 100).toFixed(2); el.style.left = t.x + '%'; }
  };
  const fin = () => {
    removeEventListener('pointermove', suivre); removeEventListener('pointerup', fin);
    if (bouge) { devToucher(true); m.dataset.dvTxt = ''; devApresRendu(); } else setTimeout(() => devTexteLibre(t.id), 0);
  };
  addEventListener('pointermove', suivre); addEventListener('pointerup', fin);
}, true);

/* ================== RÔLES & PERMISSIONS ================== */
const DEV_ROLES_AJOUTES = new Set();
function devRoles() {
  DEV_ROLES_AJOUTES.forEach(id => { delete ROLES[id]; delete PERMS[id]; }); DEV_ROLES_AJOUTES.clear();
  (devLive().roles || []).forEach(r => {
    if (!r.id || !r.nom || ROLES[r.id]) return;
    ROLES[r.id] = r.nom; PERMS[r.id] = (r.vues && r.vues.length ? r.vues : PERMS.membre).filter(v => !['params', 'bot', 'cloture'].includes(v));
    DEV_ROLES_AJOUTES.add(r.id);
  });
}
const allowedViewsUsine = allowedViews;
allowedViews = function () {
  const l = allowedViewsUsine().slice();
  devPagesVisibles().forEach(p => { if (!l.includes(p.id)) l.push(p.id); });
  if (devPeut()) l.push('devmode');
  return l;
};

/* ================== AFFICHAGE ================== */
const showUsine = show;
show = function (v) {
  const perso = v === 'devmode' || (typeof v === 'string' && v.startsWith('x_'));
  if (!perso) { showUsine(v); devApresRendu(); devBandeau(); return; }
  if (!allowedViews().includes(v)) return showUsine('accueil');
  const meme = v === VIEW, y = window.scrollY;
  majFini(); VIEW = v; destroyCharts();
  delete $('#main').dataset.ptab;
  document.querySelectorAll('.nav-item[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  if (v === 'devmode') devEditeur(); else devPage(v);
  applyRO(); window.scrollTo(0, meme ? y : 0);
  devApresRendu(); devBandeau();
};
function devBandeau() {
  let b = document.getElementById('devBandeau');
  if (!devOn()) { if (b) b.remove(); document.body.classList.remove('dv-mode'); return; }
  if (!b) { b = document.createElement('div'); b.id = 'devBandeau'; b.className = 'dv-editeur'; document.body.appendChild(b); }
  document.body.classList.add('dv-mode');
  const n = devChangements().length;
  b.innerHTML = `<b>📝 BROUILLON</b><span class="sp">${DEV_SANS ? 'Personnalisation ignorée (?sansdev)' : 'Les autres ne voient rien'}</span>
    <button class="btn btn-sm" onclick="show('devmode')">🛠️ Éditeur</button>
    ${VIEW !== 'devmode' ? '<button class="btn btn-sm" onclick="devTexteLibre()">＋ Texte</button>' : ''}
    ${DEV_HUBS[VIEW] && (VIEW !== 'params' || PARAM_HUB) ? `<button class="btn btn-sm${DEV_RANGER ? ' btn-gold' : ''}" onclick="devRanger()">✋ ${DEV_RANGER ? 'Terminer' : 'Déplacer les cartes'}</button>${DEV_RANGER ? '<button class="btn btn-sm" onclick="devAnnuler();show(VIEW)">↶</button><button class="btn btn-sm" onclick="devCartesOrigine()">Origine</button>' : ''}` : ''}
    ${VIEW !== 'devmode' && !String(VIEW).startsWith('x_') ? `<button class="btn btn-sm${DEV_PINCEAU ? ' btn-gold' : ''}" onclick="devPinceau()">✏️ ${DEV_PINCEAU ? 'Terminer les retouches' : 'Retoucher cette page'}</button>` : ''}
    <button class="btn btn-sm btn-gold" onclick="DEV_ONGLET='publier';show('devmode')">🚀 Mettre en ligne (${n})</button>
    <button class="btn btn-sm" onclick="devQuitter()">✕ Quitter</button>`;
}
function devEntrer() { if (!devPeut()) return; sessionStorage.setItem('orx_dev', '1'); devBrouillon(); devEnregistrer(); devAppliquerTout(); show('devmode'); }
function devQuitter() { DEV_PINCEAU = false; DEV_RANGER = false; document.body.classList.remove('dv-pinceau', 'dv-ranger'); sessionStorage.removeItem('orx_dev'); devAppliquerTout(); show('accueil'); toast('Tu vois maintenant le site comme tout le monde'); }
function devAppliquerTout() {
  try { devRoles(); devAppliquerTheme(); if (sessionStorage.getItem('orx_auth') === '1') devMenu(); } catch (e) { console.warn('[DEV]', e); }
}

/* ================== AUTOMATISATIONS (côté site) ================== */
async function devOrdre(payload) {
  if (devOn()) { toast('🧪 Brouillon : l’action Discord serait envoyée (' + payload.kind + ')'); return; }
  if (!SYNC.cli) return;
  const { error } = await SYNC.cli.from('oilroxwood_bot_ordres').insert({ type: 'dev_action', payload: Object.assign({ par: devQui() }, payload) });
  if (error) toast('⚠️ Ordre au bot impossible : ' + error.message);
}
function devModele(txt, liste, row) {
  const cfg = CFG();
  return String(txt || '').replace(/\{([^{}]+)\}/g, (tout, nom) => {
    const k = nom.trim().toLowerCase();
    if (k === 'date') return new Date().toLocaleDateString('fr-FR');
    if (k === 'semaine') return S.settings.semaine;
    if (k === 'par') return devQui();
    const c = liste && row && devChampNom(liste, nom);
    if (c) { try { return devFormat(devValeur(cfg, liste, row, c), c.type === 'argent' ? 'argent' : ''); } catch (e) { return '?'; } }
    return tout;
  });
}
async function devExecuter(auto, liste, row) {
  const cfg = CFG();
  for (const a of auto.alors || []) {
    const nom = (() => { const c = liste && row && a.champ && devChampNom(liste, a.champ); return c ? String(row.v[c.id] || '') : devModele(a.champ || '', liste, row); })();
    if (a.type === 'message' && a.salon) await devOrdre({ kind: 'message', salon: String(a.salon).replace(/\D/g, ''), texte: devModele(a.texte, liste, row) });
    else if ((a.type === 'role_ajouter' || a.type === 'role_retirer') && a.roleId) {
      const did = devDiscordDe(nom);
      if (!did) { toast('⚠️ Automatisation : pas d’identifiant Discord pour ' + (nom || '?')); continue; }
      await devOrdre({ kind: a.type, did, role: String(a.roleId).replace(/\D/g, '') });
    } else if (a.type === 'prime' && nom) {
      const res = DevFormules.calculer(a.montant || '0', devRef(cfg, liste, row));
      const m = res.ok ? Math.round(DevFormules.nombre(res.v)) : 0;
      if (m <= 0) continue;
      if (devOn()) { toast(`🧪 Brouillon : ${nom} recevrait une prime de ${money(m)}`); continue; }
      (S.primesExtra = S.primesExtra || []).push({ id: Date.now() + Math.floor(Math.random() * 1000), nom, montant: m, motif: auto.nom });
      jlog(`Prime automatique « ${auto.nom} » : ${nom} +${money(m)}`);
    } else if (a.type === 'alerte') toast('🔔 ' + devModele(a.texte, liste, row), 7000);
  }
}
async function devDeclencher(type, opts) {
  const cfg = CFG(); opts = opts || {};
  for (const a of cfg.autos || []) {
    if (a.on === false || !a.quand) continue;
    const q = a.quand;
    if (type === 'ajout' && q.type === 'ajout' && q.liste === opts.liste.id) {
      if (q.formule) { const r = DevFormules.calculer(q.formule, devRef(cfg, opts.liste, opts.row)); if (!r.ok || !DevFormules.nombre(r.v)) continue; }
      await devExecuter(a, opts.liste, opts.row);
    }
    if (type === 'ajout' && q.type === 'seuil' && q.formule) {            // « quand un total est atteint » : une fois par semaine
      const marque = 'auto_' + a.id + '_' + S.settings.semaine;
      if (devLignes('_auto').some(r => r.id === marque)) continue;
      const r = DevFormules.calculer(q.formule, devRef(cfg));
      if (!r.ok || !DevFormules.nombre(r.v)) continue;
      devEcrireLigne({ id: marque, liste: '_auto', t: Date.now(), v: {} });
      await devExecuter(a);
    }
    if (type === 'bouton' && q.type === 'bouton' && a.id === opts.id) { await devExecuter(a); toast('✅ ' + a.nom); }
  }
  devEnregistrer();
}

/* ================== DÉMARRAGE ================== */
function devDemarrer() { devAppliquerTout(); }
const applyPermsUsine = applyPerms;
let DEV_EMPREINTE = '';
applyPerms = function () {
  applyPermsUsine();
  /* après une synchro, la configuration a pu changer : on reconstruit le menu une seule fois par changement */
  const e = fpOf([S.dev, devOn() ? S.devDraft : null, sessionStorage.getItem('orx_user'), devPeut(), rolePerso()]);
  if (e !== DEV_EMPREINTE) { DEV_EMPREINTE = e; devRoles(); devAppliquerTheme(); devMenu(); }
};

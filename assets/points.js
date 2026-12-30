/* ================== POINTS · règles, niveaux, boutique, objectifs ==================
   Réservé à la Direction. Les réglages vivent dans S.botcfg.points (donc dans data/etat.json) ; le bot les relit
   toutes les ~45 s, attribue les points TOUT SEUL à partir des activités qu'il enregistre, et publie en retour :
     data/bot-points.json   soldes, achats, journal, points donnés par règle sur 7 jours, types d'activité connus
   Ordres envoyés au bot (S.botcfg.actions, comme « Gestion du bot ») :
     points_donner  {dids[], role, pts, motif, mp, par}      achat_statut  {achat, statut: a_remettre|remis|refuse, par}
   Données de S.botcfg.points :
     on                      système allumé / éteint
     regles[]                {id, nom, on, declencheur, filtre, min, mode, points, arrondi, palier_n, palier_bonus, forfait_seuil,
                              grades[], mult_grade{role:x}, exclus[], debut, fin, jours[0-6], h_debut, h_fin,
                              max_action, max_jour, max_semaine, max_mois}
     niveaux[]               {id, nom, icone, seuil, role, retirer_precedent, remise, mult, annonce, message}
     boutique[]              {id, nom, desc, cat, prix, prix_grade{role:prix}, stock, limite_pers, limite_mois, niveau_min, reserve_a[],
                              debut, fin, livraison (manuel|validation|auto), role, message, actif}
     objectifs[]             {id, nom, on, metrique, mode, cible, periode, debut, fin, collectif, grades[], recompense_pts,
                              recompense_role, repetable, annonce}
     reglages                {monnaie, salon_annonces, salon_achats, annoncer{niveaux,objectifs,achats}, mp{points,achat},
                              negatif, plafond, top, histo_n}
   Chargé par admin.html ; utilise ses globales (S, esc, $, toast, openModal, closeModal, save, sbPushNow, jlog, currentUser,
   RoxwoodGH, isRO, VIEW, paramsTabsHTML) et celles de bot.js (bPeut, botAction, botCharger, bRoles, bSalons, bUid, bClone, BOT_ST). */

const PT_TABS = [['soldes', '👥', 'Soldes'], ['regles', '⚙️', 'Règles de gain'], ['niveaux', '🆙', 'Niveaux'], ['boutique', '🛒', 'Boutique'],
  ['objectifs', '🎯', 'Objectifs'], ['achats', '📦', 'Achats'], ['reglages', '🔧', 'Réglages'], ['journal', '📜', 'Journal']];
const PT_TYPES_DEF = ['vente', 'achat_fer', 'coffre_depot', 'vehicule_spawn', 'fin_service'];
const PT_TYPE_NOM = { vente: 'Vente', achat_fer: 'Achat de fer', coffre_depot: 'Dépôt au coffre', vehicule_spawn: 'Véhicule sorti', fin_service: 'Fin de service' };
const PT_MODES = [['action', 'Par action (1 fois)'], ['unite', 'Par unité (quantité)'], ['dollar', 'Par dollar (montant)'], ['forfait', 'Forfait si la quantité atteint un seuil'], ['multiplicateur', 'Multiplicateur des points gagnés par les autres règles']];
const PT_ARRONDIS = [['proche', 'Au plus proche'], ['haut', 'Vers le haut'], ['bas', 'Vers le bas']];
const PT_JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const PT_PERIODES = [['jour', 'Chaque jour'], ['semaine', 'Chaque semaine (lundi)'], ['mois', 'Chaque mois'], ['toujours', 'Une seule fois'], ['dates', 'Entre deux dates']];
const PT_LIVRAISONS = [['manuel', 'Remise à la main'], ['validation', 'Validation de la direction'], ['auto', 'Automatique (rôle donné)']];
const PT_STATUTS = { a_valider: ['À valider', 'g'], a_remettre: ['À remettre', ''], remis: ['Remis', 'ok'], refuse: ['Refusé', 'ko'] };

let PT_TAB = 'soldes', PT_D = null, PT_DATA = null, PT_CHARGE = 0, PT_SEC = null, PT_ITEM = null, PT_NEW = false, PT_Q = '', PT_JQ = '', PT_ATTENTE = {};

/* ---------- données ---------- */
const ptClone = o => JSON.parse(JSON.stringify(o == null ? null : o));
const ptDefaut = () => ({ on: false, regles: [], niveaux: [], boutique: [], objectifs: [], reglages: { annoncer: { niveaux: true, objectifs: true, achats: true }, mp: {}, top: 10, histo_n: 25 } });
function ptDraft() { if (!PT_D) { PT_D = Object.assign(ptDefaut(), ptClone((S.botcfg || {}).points) || {}); } return PT_D; }
const ptSaved = () => Object.assign(ptDefaut(), (S.botcfg || {}).points || {});
const ptDirty = () => JSON.stringify(ptDraft()) !== JSON.stringify(ptSaved());
const ptPeut = () => (typeof bPeut === 'function') && bPeut();
const ptFmt = n => (Math.round(+n || 0)).toLocaleString('fr-FR');
const ptNum = v => { const x = parseFloat(String(v).replace(',', '.')); return isNaN(x) ? undefined : x; };
const ptRoles = () => (typeof bRoles === 'function' ? bRoles() : []);
const ptNomRole = id => { const r = ptRoles().find(x => x.id === String(id)); return r ? '@' + r.nom : '@' + id; };
const ptNomType = t => PT_TYPE_NOM[t] || t;
const ptTypes = () => Array.from(new Set(PT_TYPES_DEF.concat((PT_DATA && PT_DATA.types) || [], ptDraft().regles.map(r => r.declencheur).filter(Boolean))));
const ptDate = t => { try { return new Date(t.endsWith('Z') || t.includes('+') ? t : t + 'Z').toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
const ptAge = t => { try { return Date.now() - new Date(t).getTime(); } catch (e) { return Infinity; } };

async function ptCharger(force) {
  if (!force && Date.now() - PT_CHARGE < 20000) return;
  PT_CHARGE = Date.now();
  try { const r = await fetch('data/bot-points.json?ts=' + Date.now(), { cache: 'no-store' }); PT_DATA = r.ok ? await r.json() : null; } catch (e) { PT_DATA = null; }
  if (typeof botCharger === 'function') { try { await botCharger(false); } catch (e) { } }
  if (VIEW === 'points' && !PT_ITEM && !editionEnCours()) ptRender();
}

/* ---------- enregistrement ---------- */
function ptEnregistrer() {
  if (!ptPeut()) return toast('⚠️ Réservé à la Direction (avec le jeton d’écriture)');
  if (!ptDirty()) return toast('Rien à enregistrer');
  const avant = S.botcfg || {}, nv = ptClone(avant) || {}, cu = currentUser(), qui = (cu && cu.user) || sessionStorage.getItem('orx_user') || '';
  nv.points = ptClone(ptDraft());
  nv.v = (avant.v || 0) + 1; nv.maj = Date.now(); nv.par = qui;
  S.botcfg = nv;
  jlog('Points : réglages enregistrés (version ' + nv.v + ')');
  save(); sbPushNow();
  toast('✅ Enregistré — le bot applique les réglages d’ici une minute');
  ptRender();
}
function ptAnnuler() { PT_D = null; PT_ITEM = null; toast('Modifications annulées'); ptRender(); }
function ptOrdre(a) {
  if (!ptPeut()) return toast('⚠️ Réservé à la Direction (avec le jeton d’écriture)');
  const cu = currentUser(), qui = (cu && cu.user) || sessionStorage.getItem('orx_user') || 'site';
  const c = S.botcfg = S.botcfg || {};
  c.actions = (c.actions || []).concat([{ id: bUid('a'), t: Date.now(), par: qui, ...a }]);
  c.maj = Date.now();
  save(); sbPushNow(); toast('📨 Ordre envoyé au bot — résultat dans quelques instants', 3500);
}

/* ---------- page ---------- */
function points() {
  ptDraft(); ptCharger(false); ptRender();
}
function ptRender() {
  if (VIEW !== 'points') return;
  const y = window.scrollY, d = ptDraft(), peut = ptPeut(), dirty = ptDirty();
  const tabs = PT_TABS.map(([k, ic, n]) => {
    const badge = k === 'achats' && PT_DATA ? PT_DATA.achats.filter(a => a.statut === 'a_valider' || a.statut === 'a_remettre').length : 0;
    return `<button class="bt-tab${PT_TAB === k ? ' on' : ''}" onclick="PT_TAB='${k}';PT_ITEM=null;ptRender()">${ic} ${n}${badge ? ` <span class="bt-pill g">${badge}</span>` : ''}</button>`;
  }).join('');
  const corps = ({ soldes: ptSoldes, regles: () => ptListe('regles'), niveaux: () => ptListe('niveaux'), boutique: () => ptListe('boutique'), objectifs: () => ptListe('objectifs'), achats: ptAchats, reglages: ptReglages, journal: ptJournal })[PT_TAB]();
  const frais = PT_DATA && PT_DATA.t ? (ptAge(PT_DATA.t) < 40 * 60000 ? `🟢 bot synchronisé · ${new Date(PT_DATA.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '🟠 données du bot anciennes') : '⚪ pas encore de données du bot';
  $('#main').innerHTML = `
  ${paramsTabsHTML('points')}
  <div class="topbar">
    <div><h2>⭐ Points</h2><div class="sub">${d.on ? '🟢 Système activé' : '⚪ Système éteint : aucun point n’est attribué'} · ${frais}</div></div>
    <div class="bt-save">${dirty ? '<span class="bt-pill g">changements non enregistrés</span>' : ''}
      <button class="btn btn-ghost" ${dirty ? '' : 'disabled'} onclick="ptAnnuler()">↩ Annuler</button>
      <button class="btn btn-gold" ${dirty && peut ? '' : 'disabled'} onclick="ptEnregistrer()">💾 Enregistrer et appliquer</button></div>
  </div>
  ${peut ? '' : '<div class="bt-note">👁 Lecture seule : il faut être Direction et avoir collé son jeton d’écriture (Mon profil) pour modifier.</div>'}
  <div class="bt-tabs">${tabs}</div><div class="bt-body">${corps}</div>`;
  window.scrollTo(0, y);
}

/* ---------- briques de formulaire ---------- */
const ptOff = () => !ptPeut();
function ptSw(on, js, off) { return `<button type="button" class="bt-sw${on ? ' on' : ''}" role="switch" aria-checked="${!!on}" ${off ? 'disabled' : `onclick="${js}"`}></button>`; }
function ptSet(k, v) {                         // champ d'un élément en cours d'édition
  if (v === '' || v === undefined || v === null || (typeof v === 'number' && isNaN(v))) delete PT_ITEM[k]; else PT_ITEM[k] = v;
}
function ptIn(k, kind, ph, w) {
  const v = PT_ITEM[k] === undefined ? '' : PT_ITEM[k];
  return `<input class="field" ${w ? `style="width:${w}px"` : ''} ${kind === 'n' ? 'inputmode="decimal"' : kind === 'd' ? 'type="date"' : kind === 't' ? 'type="time"' : ''} placeholder="${esc(ph || '')}" value="${esc(v)}"
    onchange="ptSet('${k}',${kind === 'n' ? 'ptNum(this.value)' : 'this.value.trim()'});ptRender()">`;
}
function ptSel(k, opts, vide) {
  const v = PT_ITEM[k] === undefined ? '' : PT_ITEM[k];
  return `<select class="field" onchange="ptSet('${k}',this.value);ptRender()">${vide ? `<option value="">${esc(vide)}</option>` : ''}${opts.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(a)}"${String(v) === String(a) ? ' selected' : ''}>${esc(b)}</option>`; }).join('')}</select>`;
}
function ptBool(k, def) { const v = PT_ITEM[k] === undefined ? def : PT_ITEM[k]; return ptSw(v, `PT_ITEM['${k}']=!${!!v};ptRender()`, false); }
function ptChips(k) {                         // liste d'identifiants de rôles Discord
  const a = PT_ITEM[k] || [], roles = ptRoles();
  const chips = a.map(id => `<span class="bt-chip">${esc(ptNomRole(id))}<button type="button" onclick="PT_ITEM['${k}']=PT_ITEM['${k}'].filter(x=>x!=='${esc(id)}');ptRender()" aria-label="Retirer">×</button></span>`).join('');
  const add = roles.length
    ? `<select class="field bt-add" onchange="if(this.value){PT_ITEM['${k}']=(PT_ITEM['${k}']||[]).concat(this.value);ptRender()}"><option value="">＋ ajouter un rôle</option>${roles.filter(r => !a.includes(r.id)).map(r => `<option value="${r.id}">@ ${esc(r.nom)}</option>`).join('')}</select>`
    : `<input class="field bt-add" placeholder="＋ identifiant du rôle" onchange="if(this.value.trim()){PT_ITEM['${k}']=(PT_ITEM['${k}']||[]).concat(this.value.trim());ptRender()}">`;
  return `<div class="bt-chips">${chips}${add}</div>`;
}
function ptMap(k, unite) {                    // {rôle: valeur}
  const m = PT_ITEM[k] || {}, roles = ptRoles();
  const rows = Object.keys(m).map(id => `<span class="bt-chip">${esc(ptNomRole(id))} : <input class="field" style="width:64px;padding:2px 6px" inputmode="decimal" value="${esc(m[id])}" onchange="PT_ITEM['${k}']['${esc(id)}']=ptNum(this.value)||0;ptRender()">${unite || ''}<button type="button" onclick="delete PT_ITEM['${k}']['${esc(id)}'];ptRender()" aria-label="Retirer">×</button></span>`).join('');
  const add = roles.length
    ? `<select class="field bt-add" onchange="if(this.value){PT_ITEM['${k}']=PT_ITEM['${k}']||{};PT_ITEM['${k}'][this.value]=1;ptRender()}"><option value="">＋ un grade</option>${roles.filter(r => !(r.id in m)).map(r => `<option value="${r.id}">@ ${esc(r.nom)}</option>`).join('')}</select>`
    : `<input class="field bt-add" placeholder="＋ identifiant du rôle" onchange="if(this.value.trim()){PT_ITEM['${k}']=PT_ITEM['${k}']||{};PT_ITEM['${k}'][this.value.trim()]=1;ptRender()}">`;
  return `<div class="bt-chips">${rows}${add}</div>`;
}
function ptJours() {
  const a = PT_ITEM.jours || [];
  return `<div class="bt-chips">${PT_JOURS.map((n, i) => `<button type="button" class="bt-tab${!a.length || a.includes(i) ? ' on' : ''}" onclick="ptJour(${i})">${n}</button>`).join('')}</div><div class="hint">Aucun jour choisi = tous les jours.</div>`;
}
function ptJour(i) {
  let a = (PT_ITEM.jours || []).slice();
  if (!a.length) a = [0, 1, 2, 3, 4, 5, 6];
  a = a.includes(i) ? a.filter(x => x !== i) : a.concat(i);
  a.sort(); PT_ITEM.jours = a.length === 7 || !a.length ? [] : a; if (!PT_ITEM.jours.length) delete PT_ITEM.jours; ptRender();
}
const ptF = (l, html, h, w) => `<div class="bt-field"${w ? ` style="min-width:${w}px;flex:1"` : ''}><div class="lbl">${l}</div>${html}${h ? `<div class="hint">${h}</div>` : ''}</div>`;
const ptSec = (t, html) => `<div style="margin-top:14px"><div class="lbl" style="color:var(--accent);font-weight:800">${t}</div><div class="bt-row" style="align-items:flex-start;gap:14px 18px;margin-top:6px">${html}</div></div>`;

/* ---------- schémas des 4 listes ---------- */
function ptNiveauxOpts() { return ptDraft().niveaux.slice().sort((a, b) => a.seuil - b.seuil).map(n => [n.id, `${n.icone || ''} ${n.nom}`.trim()]); }
const PT_SCHEMA = {
  regles: {
    titre: 'Règle de gain', pluriel: 'Règles de gain', def: () => ({ id: bUid('r'), nom: '', on: true, declencheur: 'vente', mode: 'unite', points: 1 }),
    nom: r => r.nom, ok: r => r.nom && r.declencheur && r.points !== undefined && (r.mode !== 'forfait' || r.forfait_seuil !== undefined) ? '' : 'Donnez un nom, un déclencheur et le nombre de points.',
    cols: ['Règle', 'Déclencheur', 'Calcul', 'Conditions', 'Limites', '7 derniers jours'],
    ligne: r => {
      const calc = r.mode === 'multiplicateur' ? `× ${r.points} sur les points` : `${r.points} pt ${({ action: '/ action', unite: '/ unité', dollar: '/ $', forfait: `forfait dès ${r.forfait_seuil}` })[r.mode] || ''}` + (r.palier_n && r.palier_bonus ? ` · +${r.palier_bonus} tous les ${r.palier_n}` : '');
      const cond = [r.filtre && `détail : « ${esc(r.filtre)} »`, r.min && `min ${r.min}`, (r.grades || []).length && (r.grades || []).map(ptNomRole).join(', '), (r.jours || []).length && r.jours.map(j => PT_JOURS[j]).join('·'), (r.h_debut && r.h_fin) && `${r.h_debut}–${r.h_fin}`, (r.debut || r.fin) && `${r.debut ? 'du ' + r.debut.split('-').reverse().join('/') : ''} ${r.fin ? 'au ' + r.fin.split('-').reverse().join('/') : ''}`.trim()].filter(Boolean);
      const lim = [r.max_action && `${r.max_action}/action`, r.max_jour && `${r.max_jour}/jour`, r.max_semaine && `${r.max_semaine}/sem.`, r.max_mois && `${r.max_mois}/mois`].filter(Boolean);
      const st = PT_DATA && PT_DATA.regles_7j && PT_DATA.regles_7j[r.id];
      return [`<b>${esc(r.nom)}</b>`, esc(ptNomType(r.declencheur)), `<span class="gold">${calc}</span>`, cond.map(c => `<span class="bt-chip">${c}</span>`).join(' ') || '—', lim.map(c => `<span class="bt-chip">${c}</span>`).join(' ') || '—', st ? `${ptFmt(st.pts)} pts · ${st.n} pers.` : '—'];
    },
    form: () => {
      const m = PT_ITEM.mode;
      return ptSec('1 · Quand ça rapporte des points',
        ptF('Nom', ptIn('nom', 's', 'Ex : Vente de pétrole'), '', 220) +
        ptF('Déclencheur', `<select class="field" onchange="ptSet('declencheur',this.value);ptRender()">${ptTypes().map(t => `<option value="${esc(t)}"${PT_ITEM.declencheur === t ? ' selected' : ''}>${esc(ptNomType(t))}</option>`).join('')}</select>`, 'Ce que le bot enregistre déjà : ventes, fer, coffre, véhicules, fin de service…', 220) +
        ptF('Filtre sur le détail', ptIn('filtre', 's', 'ex : raffiné'), 'Facultatif : le détail de l’activité doit contenir ce texte (produit, plaque…).', 220) +
        ptF('Quantité ou montant minimum', ptIn('min', 'n', 'ex : 10', 120), 'En dessous, aucun point.')) +
        ptSec('2 · Combien',
          ptF('Mode de calcul', ptSel('mode', PT_MODES), '', 300) +
          ptF(m === 'multiplicateur' ? 'Facteur (× 2 = doublé)' : 'Points', ptIn('points', 'n', 'ex : 0,5', 110)) +
          (m === 'forfait' ? ptF('Seuil de quantité', ptIn('forfait_seuil', 'n', 'ex : 50', 110)) : '') +
          (m !== 'multiplicateur' ? ptF('Arrondi', ptSel('arrondi', PT_ARRONDIS, 'Au plus proche'), '', 160) +
            ptF('Bonus de palier', `<div class="bt-row">+ ${ptIn('palier_bonus', 'n', 'pts', 70)} pts tous les ${ptIn('palier_n', 'n', 'unités', 80)} unités</div>`, 'Facultatif : ex. +10 pts tous les 50 unités.') : '')) +
        ptSec('3 · Pour qui',
          ptF('Grades concernés', ptChips('grades'), 'Vide = tout le monde.', 300) +
          (m !== 'multiplicateur' ? ptF('Multiplicateur par grade', ptMap('mult_grade', '×'), 'Facultatif : le plus avantageux s’applique.', 300) : '') +
          ptF('Personnes exclues (identifiants Discord)', `<input class="field" value="${esc((PT_ITEM.exclus || []).join(', '))}" onchange="PT_ITEM.exclus=this.value.split(/[ ,;]+/).filter(Boolean);if(!PT_ITEM.exclus.length)delete PT_ITEM.exclus">`, '', 260)) +
        ptSec('4 · Quand',
          ptF('Du', ptIn('debut', 'd'), 'Vide = depuis toujours.') + ptF('Au', ptIn('fin', 'd'), 'Vide = sans fin.') +
          ptF('Jours', ptJours(), '', 300) + ptF('Heures (facultatif)', `<div class="bt-row">${ptIn('h_debut', 't', '', 110)} à ${ptIn('h_fin', 't', '', 110)}</div>`, 'Heure de Paris. Vide = toute la journée.')) +
        (m !== 'multiplicateur' ? ptSec('5 · Limites (en points)',
          ptF('Max. par action', ptIn('max_action', 'n', '—', 100)) + ptF('Max. par jour', ptIn('max_jour', 'n', '—', 100)) + ptF('Max. par semaine', ptIn('max_semaine', 'n', '—', 100)) + ptF('Max. par mois', ptIn('max_mois', 'n', '—', 100))) : '') +
        ptSimul();
    }
  },
  niveaux: {
    titre: 'Niveau', pluriel: 'Niveaux', def: () => ({ id: bUid('n'), nom: '', seuil: 0, annonce: true }),
    nom: n => n.nom, ok: n => n.nom && n.seuil !== undefined ? '' : 'Donnez un nom et le nombre de points à atteindre.',
    cols: ['Niveau', 'Dès (points gagnés)', 'Rôle Discord', 'Avantages', 'Annonce'],
    ligne: n => [`<b>${esc(((n.icone || '') + ' ' + n.nom).trim())}</b>`, `<span class="gold">${ptFmt(n.seuil)}</span>`, n.role ? esc(ptNomRole(n.role)) : '—',
      [n.remise && `−${n.remise} % boutique`, n.mult && n.mult !== 1 && `× ${n.mult} sur les gains`].filter(Boolean).map(c => `<span class="bt-chip">${c}</span>`).join(' ') || '—', n.annonce === false ? 'non' : 'oui'],
    form: () => ptSec('Le niveau',
      ptF('Nom', ptIn('nom', 's', 'Ex : Expert'), '', 200) + ptF('Icône', ptIn('icone', 's', '🔴', 80), 'Un emoji.') + ptF('Points à atteindre (total GAGNÉ)', ptIn('seuil', 'n', 'ex : 1000', 140), 'Les achats ne font jamais baisser le niveau.')) +
      ptSec('Ce que ça donne',
        ptF('Rôle Discord donné', `<select class="field" onchange="ptSet('role',this.value);ptRender()"><option value="">Aucun</option>${ptRoles().map(r => `<option value="${r.id}"${String(PT_ITEM.role) === r.id ? ' selected' : ''}>@ ${esc(r.nom)}</option>`).join('')}</select>`, 'Le bot doit être placé au-dessus de ce rôle dans Discord.', 240) +
        ptF('Retirer le rôle du niveau précédent', ptBool('retirer_precedent', false)) +
        ptF('Remise boutique (%)', ptIn('remise', 'n', '0', 100)) + ptF('Multiplicateur de gains', ptIn('mult', 'n', 'ex : 1,1', 100), 'Facultatif : tous les points gagnés sont multipliés.')) +
      ptSec('Annonce',
        ptF('Annoncer le passage de niveau', ptBool('annonce', true)) + ptF('Message', ptIn('message', 's', '🆙 {membre} devient {niveau} !', 380), 'Variables : {membre} {niveau} {nom}'))
  },
  boutique: {
    titre: 'Article', pluriel: 'Boutique', def: () => ({ id: bUid('a'), nom: '', prix: 100, livraison: 'manuel', actif: true }),
    nom: a => a.nom, ok: a => a.nom && a.prix !== undefined ? '' : 'Donnez un nom et un prix.',
    cols: ['Article', 'Prix', 'Stock', 'Limites', 'Conditions', 'Livraison', 'Actif'],
    ligne: a => [`<b>${esc(a.nom)}</b>${a.cat ? ` <span class="mut sm">· ${esc(a.cat)}</span>` : ''}${a.desc ? `<div class="mut sm">${esc(a.desc)}</div>` : ''}`, `<span class="gold">${ptFmt(a.prix)}</span>`, a.stock !== undefined ? a.stock : '∞',
      [a.limite_pers && `${a.limite_pers}/personne`, a.limite_mois && `${a.limite_mois}/mois`].filter(Boolean).map(c => `<span class="bt-chip">${c}</span>`).join(' ') || '—',
      [a.niveau_min && `niveau ≥ ${esc(((ptDraft().niveaux.find(n => n.id === a.niveau_min) || {}).nom) || '?')}`, (a.reserve_a || []).length && (a.reserve_a || []).map(ptNomRole).join(', '), (a.debut || a.fin) && 'dates limitées'].filter(Boolean).map(c => `<span class="bt-chip">${c}</span>`).join(' ') || '—',
      (PT_LIVRAISONS.find(l => l[0] === a.livraison) || ['', a.livraison])[1], a.actif === false ? '<span class="bt-pill">non</span>' : '<span class="bt-pill ok">oui</span>'],
    form: () => ptSec('L’article',
      ptF('Nom', ptIn('nom', 's', 'Ex : Jour de congé'), '', 220) + ptF('Catégorie', ptIn('cat', 's', 'Ex : Avantage', 160)) + ptF('Description', ptIn('desc', 's', 'Une phrase', 320)) +
      ptF('Actif', ptBool('actif', true))) +
      ptSec('Prix et stock',
        ptF('Prix en points', ptIn('prix', 'n', 'ex : 300', 110)) + ptF('Prix selon le grade', ptMap('prix_grade', ' pts'), 'Facultatif : le prix le plus bas s’applique.', 300) +
        ptF('Stock total', ptIn('stock', 'n', '∞', 100), 'Vide = illimité. Un achat refusé rend le stock.') + ptF('Limite par personne', ptIn('limite_pers', 'n', '∞', 100)) + ptF('Limite par mois', ptIn('limite_mois', 'n', '∞', 100))) +
      ptSec('Qui et quand',
        ptF('Niveau minimum', `<select class="field" onchange="ptSet('niveau_min',this.value);ptRender()"><option value="">Aucun</option>${ptNiveauxOpts().map(([a, b]) => `<option value="${esc(a)}"${PT_ITEM.niveau_min === a ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`) +
        ptF('Réservé aux grades', ptChips('reserve_a'), 'Vide = tout le monde.', 260) + ptF('Disponible du', ptIn('debut', 'd')) + ptF('Au', ptIn('fin', 'd'))) +
      ptSec('Livraison',
        ptF('Mode', ptSel('livraison', PT_LIVRAISONS), '', 260) +
        (PT_ITEM.livraison === 'auto' ? ptF('Rôle Discord donné à l’achat', `<select class="field" onchange="ptSet('role',this.value);ptRender()"><option value="">Choisir…</option>${ptRoles().map(r => `<option value="${r.id}"${String(PT_ITEM.role) === r.id ? ' selected' : ''}>@ ${esc(r.nom)}</option>`).join('')}</select>`) : '') +
        ptF('Message dans le salon des achats', ptIn('message', 's', '🛒 {membre} a acheté {article}', 380), 'Variables : {membre} {article} {prix}'))
  },
  objectifs: {
    titre: 'Objectif', pluriel: 'Objectifs', def: () => ({ id: bUid('o'), nom: '', on: true, metrique: 'vente', mode: 'quantite', cible: 100, periode: 'semaine', recompense_pts: 50, annonce: true }),
    nom: o => o.nom, ok: o => o.nom && o.cible && (o.recompense_pts || o.recompense_role) ? '' : 'Donnez un nom, une valeur à atteindre et une récompense.',
    cols: ['Objectif', 'Ce qu’il faut faire', 'Période', 'Pour', 'Récompense', 'Actif'],
    ligne: o => [`<b>${esc(o.nom)}</b>`, `${ptFmt(o.cible)} ${o.metrique === 'points' ? 'points gagnés' : o.metrique === 'jours_actifs' ? 'jours actifs' : esc(ptNomType(o.metrique)) + (o.mode === 'action' ? ' (actions)' : o.mode === 'montant' ? ' ($)' : ' (unités)')}`,
      (PT_PERIODES.find(p => p[0] === o.periode) || ['', ''])[1] + (o.repetable && o.periode === 'toujours' ? ' · répétable' : ''), o.collectif ? 'Équipe (total commun)' : 'Individuel',
      [o.recompense_pts && `+${o.recompense_pts} pts`, o.recompense_role && esc(ptNomRole(o.recompense_role))].filter(Boolean).join(' · '), o.on === false ? '<span class="bt-pill">non</span>' : '<span class="bt-pill ok">oui</span>'],
    form: () => ptSec('L’objectif',
      ptF('Nom', ptIn('nom', 's', 'Ex : 100 ventes'), '', 220) + ptF('Actif', ptBool('on', true)) + ptF('Annoncer quand il est atteint', ptBool('annonce', true))) +
      ptSec('Ce qu’il faut faire',
        ptF('Ce qu’on mesure', `<select class="field" onchange="ptSet('metrique',this.value);ptRender()">${ptTypes().map(t => `<option value="${esc(t)}"${PT_ITEM.metrique === t ? ' selected' : ''}>${esc(ptNomType(t))}</option>`).join('')}<option value="points"${PT_ITEM.metrique === 'points' ? ' selected' : ''}>Points gagnés</option><option value="jours_actifs"${PT_ITEM.metrique === 'jours_actifs' ? ' selected' : ''}>Jours d’activité</option></select>`, '', 240) +
        (PT_ITEM.metrique !== 'points' && PT_ITEM.metrique !== 'jours_actifs' ? ptF('Comment compter', ptSel('mode', [['quantite', 'Somme des unités'], ['action', 'Nombre d’actions'], ['montant', 'Somme des montants ($)']]), '', 220) : '') +
        ptF('Valeur à atteindre', ptIn('cible', 'n', 'ex : 100', 120)) +
        ptF('Pour qui', `<select class="field" onchange="ptSet('collectif',this.value==='1'?true:'');ptRender()"><option value="0">Chacun pour soi</option><option value="1"${PT_ITEM.collectif ? ' selected' : ''}>Toute l’équipe (total commun)</option></select>`, 'Équipe : quand le total commun est atteint, tous ceux qui ont participé gagnent la récompense.', 260) +
        ptF('Grades concernés', ptChips('grades'), 'Vide = tout le monde.', 260)) +
      ptSec('Période',
        ptF('Période', ptSel('periode', PT_PERIODES), '', 220) +
        (PT_ITEM.periode === 'dates' ? ptF('Du', ptIn('debut', 'd')) + ptF('Au', ptIn('fin', 'd')) : '') +
        (PT_ITEM.periode === 'toujours' ? ptF('Répétable', ptBool('repetable', false), 'Récompense à chaque multiple de la valeur (100, 200, 300…).') : '')) +
      ptSec('Récompense',
        ptF('Points offerts', ptIn('recompense_pts', 'n', 'ex : 50', 110)) +
        ptF('Rôle Discord offert', `<select class="field" onchange="ptSet('recompense_role',this.value);ptRender()"><option value="">Aucun</option>${ptRoles().map(r => `<option value="${r.id}"${String(PT_ITEM.recompense_role) === r.id ? ' selected' : ''}>@ ${esc(r.nom)}</option>`).join('')}</select>`, '', 240))
  }
};

/* ---------- simulation d'une règle ---------- */
function ptSimul() {
  const r = PT_ITEM; if (r.mode === 'multiplicateur') return '';
  const q = window.PT_SIM_Q === undefined ? 40 : window.PT_SIM_Q;
  const A = { quantite: q, montant: q }, v = r.mode === 'dollar' ? A.montant : r.mode === 'action' ? 1 : A.quantite;
  let b = r.mode === 'forfait' ? (v >= (r.forfait_seuil || 0) ? (+r.points || 0) : 0) : v * (+r.points || 0);
  if (r.palier_n && r.palier_bonus) b += Math.floor(q / r.palier_n) * r.palier_bonus;
  const rd = r.arrondi === 'haut' ? Math.ceil(b) : r.arrondi === 'bas' ? Math.floor(b) : Math.round(b);
  const pl = r.max_action ? Math.min(rd, r.max_action) : rd;
  const st = PT_DATA && PT_DATA.regles_7j && PT_DATA.regles_7j[r.id];
  return `<div class="bt-note" style="margin-top:14px;border-color:#2c4a2c">🧪 <b>Simulation</b> : une activité de <input class="field" style="width:70px;display:inline-block;padding:2px 6px" value="${q}" onchange="window.PT_SIM_Q=ptNum(this.value)||0;ptRender()"> unités (ou dollars) rapporterait <b>${ptFmt(pl)} pts</b> avant les plafonds jour/semaine/mois${(r.grades || []).length ? ' (pour un grade concerné)' : ''}.${st ? ` <span class="mut">Sur les 7 derniers jours, cette règle a déjà donné ${ptFmt(st.pts)} pts à ${st.n} personne(s).</span>` : ''}</div>`;
}

/* ---------- listes + formulaires ---------- */
function ptListe(sec) {
  const sc = PT_SCHEMA[sec], d = ptDraft(), items = d[sec], off = ptOff();
  const aide = { regles: 'Chaque règle dit : « telle activité rapporte tant de points, à telles conditions ». Le bot les applique tout seul, dans les 2 minutes qui suivent l’activité.', niveaux: 'Un niveau se débloque quand le total de points GAGNÉS atteint le seuil : annonce, rôle Discord, remise et bonus.', boutique: 'Les employés achètent depuis leurs stats sur Discord. Les achats arrivent dans l’onglet « Achats ».', objectifs: 'Un objectif : atteindre une valeur sur une période pour gagner des points (et/ou un rôle).' }[sec];
  const lignes = items.map((it, i) => {
    const cells = sc.ligne(it);
    const actifK = sec === 'objectifs' || sec === 'regles' ? 'on' : sec === 'boutique' ? 'actif' : null;
    const on = actifK ? it[actifK] !== false : true;
    return `<tr${on ? '' : ' style="opacity:.55"'}>${cells.map(c => `<td>${c}</td>`).join('')}<td style="white-space:nowrap">
      ${actifK ? ptSw(on, `ptBasc('${sec}',${i},'${actifK}')`, off) : ''}
      <button class="btn btn-ghost btn-sm" ${off ? 'disabled' : ''} onclick="ptEditer('${sec}',${i})">Modifier</button>
      <button class="btn btn-ghost btn-sm" ${off ? 'disabled' : ''} onclick="ptDuppli('${sec}',${i})" title="Dupliquer">⧉</button>
      <button class="btn btn-ghost btn-sm" ${off ? 'disabled' : ''} onclick="ptSuppr('${sec}',${i})" title="Supprimer">🗑</button></td></tr>`;
  }).join('');
  const editeur = PT_ITEM && PT_SEC === sec ? `<div class="panel" style="border:1px solid var(--accent);margin-top:16px"><h3>${PT_NEW ? 'Nouvelle' : 'Modifier'} · ${sc.titre.toLowerCase()}</h3>${sc.form()}
    <div class="bt-row" style="margin-top:16px"><button class="btn btn-gold" onclick="ptValider()">✔ Valider</button><button class="btn btn-ghost" onclick="PT_ITEM=null;ptRender()">Annuler</button><span class="mut sm">Rien n’est appliqué avant « Enregistrer et appliquer ».</span></div></div>` : '';
  return `<div class="bt-row" style="margin-bottom:10px"><h3 style="margin:0">${sc.pluriel}</h3><span class="sp"></span><button class="btn btn-gold" ${off ? 'disabled' : ''} onclick="ptNouveau('${sec}')">➕ Nouveau</button></div>
    <div class="hint" style="margin-bottom:10px">${aide}</div>
    <div class="panel" style="overflow:auto">${items.length ? `<table><thead><tr>${sc.cols.map(c => `<th>${c}</th>`).join('')}<th></th></tr></thead><tbody>${lignes}</tbody></table>` : '<div class="empty">Rien pour l’instant. Cliquez sur « Nouveau ».</div>'}</div>${editeur}`;
}
function ptNouveau(sec) { PT_SEC = sec; PT_NEW = true; PT_ITEM = PT_SCHEMA[sec].def(); ptRender(); }
function ptEditer(sec, i) { PT_SEC = sec; PT_NEW = false; PT_ITEM = ptClone(ptDraft()[sec][i]); ptRender(); }
function ptValider() {
  const sc = PT_SCHEMA[PT_SEC], err = sc.ok(PT_ITEM);
  if (err) return toast('⚠️ ' + err);
  const l = ptDraft()[PT_SEC], i = l.findIndex(x => x.id === PT_ITEM.id);
  if (i >= 0) l[i] = PT_ITEM; else l.push(PT_ITEM);
  PT_ITEM = null; toast('Pensez à « Enregistrer et appliquer »'); ptRender();
}
function ptBasc(sec, i, k) { const it = ptDraft()[sec][i]; it[k] = it[k] === false; ptRender(); }
function ptDuppli(sec, i) { const c = ptClone(ptDraft()[sec][i]); c.id = bUid(sec[0]); c.nom = (c.nom || '') + ' (copie)'; ptDraft()[sec].splice(i + 1, 0, c); ptRender(); }
function ptSuppr(sec, i) { const it = ptDraft()[sec][i]; if (!confirm('Supprimer « ' + (it.nom || '') + ' » ?')) return; ptDraft()[sec].splice(i, 1); ptRender(); }

/* ---------- soldes ---------- */
function ptPersonnes() {
  const m = {};
  ((PT_DATA && PT_DATA.soldes) || []).forEach(s => m[s.id] = s.nom);
  (S.users || []).forEach(u => { if (u.did && !m[u.did]) m[u.did] = u.pseudo || u.user; });
  return Object.keys(m).map(id => [id, m[id]]).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
}
let PT_DON = { dids: [], role: '', pts: '', motif: '', mp: false };
function ptSoldes() {
  const s = (PT_DATA && PT_DATA.soldes) || [], off = ptOff(), q = PT_Q.toLowerCase();
  const liste = s.filter(x => !q || x.nom.toLowerCase().includes(q));
  const circ = PT_DATA ? PT_DATA.circulation : 0, att = PT_DATA ? PT_DATA.achats.filter(a => a.statut === 'a_valider' || a.statut === 'a_remettre').length : 0;
  const d = ptDraft();
  const nomP = id => (ptPersonnes().find(p => p[0] === id) || [id, id])[1];
  return `<div class="grid g4" style="margin-bottom:14px">
    <div class="panel kpi"><div class="lbl">Personnes avec des points</div><div class="val">${s.length}</div></div>
    <div class="panel kpi"><div class="lbl">Points en circulation</div><div class="val">${ptFmt(circ)}</div></div>
    <div class="panel kpi"><div class="lbl">Achats à traiter</div><div class="val">${att}</div></div>
    <div class="panel kpi"><div class="lbl">Règles actives</div><div class="val">${d.regles.filter(r => r.on !== false).length}</div></div></div>
  <div class="panel" style="margin-bottom:14px"><div class="bt-li"><div><b>Système de points</b><div class="mut sm">Allumé : le bot attribue les points tout seul d’après vos règles, et les employés voient leurs points dans « mes stats ». Éteint : rien ne bouge.</div></div><span class="sp"></span>${ptSw(d.on, 'ptDraft().on=!ptDraft().on;ptRender()', off)}</div></div>
  <div class="grid g2"><div class="panel"><div class="bt-row"><h3 style="margin:0">Soldes</h3><span class="sp"></span><input class="field" style="max-width:200px" placeholder="Rechercher…" value="${esc(PT_Q)}" oninput="PT_Q=this.value;clearTimeout(window._ptq);window._ptq=setTimeout(()=>{ptRender();const e=document.getElementById('ptQ');if(e){e.focus();e.setSelectionRange(99,99)}},300)" id="ptQ"></div>
    ${liste.length ? `<div style="overflow:auto;max-height:520px"><table><thead><tr><th>Personne</th><th>Niveau</th><th>Solde</th><th>Gagné</th><th>Dépensé</th><th>Dernier mouvement</th></tr></thead><tbody>${liste.map(x => `<tr><td><b>${esc(x.nom)}</b></td><td>${esc(x.niveau || '—')}</td><td class="gold">${ptFmt(x.solde)}</td><td>${ptFmt(x.gagne)}</td><td>${ptFmt(x.depense)}</td><td class="mut sm">${x.dernier ? `${x.dernier.d > 0 ? '+' : ''}${x.dernier.d} · ${esc(x.dernier.m || '')} · ${ptDate(x.dernier.t)}` : ''}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${PT_DATA ? 'Personne n’a encore de points.' : 'Pas encore de données : le bot les publie après sa mise à jour et le premier point attribué.'}</div>`}</div>
  <div class="panel"><h3>🎁 Donner ou retirer des points</h3>
    <div class="bt-field"><div class="lbl">Personnes</div><div class="bt-chips">${PT_DON.dids.map(id => `<span class="bt-chip">${esc(nomP(id))}<button type="button" onclick="PT_DON.dids=PT_DON.dids.filter(x=>x!=='${esc(id)}');ptRender()" aria-label="Retirer">×</button></span>`).join('')}
      <select class="field bt-add" ${off ? 'disabled' : ''} onchange="if(this.value){PT_DON.dids.push(this.value);ptRender()}"><option value="">＋ ajouter une personne</option>${ptPersonnes().filter(p => !PT_DON.dids.includes(p[0])).map(p => `<option value="${esc(p[0])}">${esc(p[1])}</option>`).join('')}</select></div></div>
    <div class="bt-field"><div class="lbl">… ou tout un grade</div><select class="field" ${off ? 'disabled' : ''} onchange="PT_DON.role=this.value"><option value="">Aucun</option>${ptRoles().map(r => `<option value="${r.id}"${PT_DON.role === r.id ? ' selected' : ''}>@ ${esc(r.nom)}</option>`).join('')}</select></div>
    <div class="bt-row"><div class="bt-field"><div class="lbl">Points (négatif pour retirer)</div><input class="field" style="width:130px" inputmode="numeric" value="${esc(PT_DON.pts)}" ${off ? 'disabled' : ''} onchange="PT_DON.pts=this.value"></div>
      <div class="bt-field" style="flex:1"><div class="lbl">Motif</div><input class="field" value="${esc(PT_DON.motif)}" placeholder="Ex : Aide à un nouveau" ${off ? 'disabled' : ''} onchange="PT_DON.motif=this.value"></div></div>
    <div class="bt-row" style="margin:6px 0 12px">${ptSw(PT_DON.mp, 'PT_DON.mp=!PT_DON.mp;ptRender()', off)} <span class="sm">Prévenir par message privé</span></div>
    <button class="btn btn-gold" ${off ? 'disabled' : ''} onclick="ptDonner()">Envoyer au bot</button></div></div>`;
}
function ptDonner() {
  const pts = parseInt(PT_DON.pts, 10);
  if (!pts) return toast('⚠️ Indiquez un nombre de points');
  if (!PT_DON.dids.length && !PT_DON.role) return toast('⚠️ Choisissez au moins une personne ou un grade');
  if (!(PT_DON.motif || '').trim()) return toast('⚠️ Indiquez un motif');
  ptOrdre({ type: 'points_donner', dids: PT_DON.dids.slice(), role: PT_DON.role || undefined, pts, motif: PT_DON.motif.trim(), mp: PT_DON.mp });
  PT_DON = { dids: [], role: '', pts: '', motif: '', mp: false }; ptRender();
}

/* ---------- achats ---------- */
function ptAchats() {
  const a = (PT_DATA && PT_DATA.achats) || [], off = ptOff();
  const act = (x, st, lib, cls) => `<button class="btn ${cls || 'btn-ghost'} btn-sm" ${off ? 'disabled' : ''} onclick="ptStatut(${x.id},'${st}')">${lib}</button>`;
  return `<h3>Achats de la boutique</h3><div class="hint" style="margin-bottom:10px">« Refuser » rembourse les points et rend l’article au stock. Les achats se font depuis Discord.</div>
  <div class="panel" style="overflow:auto">${a.length ? `<table><thead><tr><th>N°</th><th>Personne</th><th>Article</th><th>Prix</th><th>Date</th><th>Statut</th><th></th></tr></thead><tbody>${a.map(x => {
    const [lib, cls] = PT_STATUTS[x.statut] || [x.statut, ''], att = PT_ATTENTE[x.id];
    const boutons = att ? '<span class="mut sm">⏳ envoyé au bot…</span>' : x.statut === 'a_valider' ? act(x, 'a_remettre', 'Accepter', 'btn-gold') + act(x, 'refuse', 'Refuser') : x.statut === 'a_remettre' ? act(x, 'remis', 'Marquer remis', 'btn-gold') + act(x, 'refuse', 'Refuser') : '';
    return `<tr><td>#${x.id}</td><td><b>${esc(x.nom)}</b></td><td>${esc(x.article)}</td><td class="gold">${ptFmt(x.prix)}</td><td class="mut sm">${ptDate(x.t)}</td><td><span class="bt-pill ${cls}">${lib}</span></td><td style="white-space:nowrap">${boutons}</td></tr>`;
  }).join('')}</tbody></table>` : '<div class="empty">Aucun achat pour l’instant.</div>'}</div>`;
}
function ptStatut(id, st) {
  if (st === 'refuse' && !confirm('Refuser cet achat et rembourser les points ?')) return;
  PT_ATTENTE[id] = st; ptOrdre({ type: 'achat_statut', achat: id, statut: st }); ptRender();
  setTimeout(() => ptCharger(true), 90000);
}

/* ---------- réglages ---------- */
function ptReglages() {
  const r = ptDraft().reglages = ptDraft().reglages || {}, off = ptOff();
  const set = (p, v) => `ptReg('${p}',${v})`;
  const bt = (p, def) => { const v = p.split('.').reduce((o, k) => (o || {})[k], r); return ptSw(v === undefined ? def : v, `ptReg('${p}',${!(v === undefined ? def : v)});ptRender()`, off); };
  const salon = k => { const l = (typeof bSalons === 'function' ? bSalons() : []).filter(s => s.type === 'texte'); return l.length ? `<select class="field" ${off ? 'disabled' : ''} onchange="ptReg('${k}',this.value);ptRender()"><option value="">— aucun —</option>${l.map(s => `<option value="${s.id}"${String(r[k]) === s.id ? ' selected' : ''}># ${esc(s.nom)}</option>`).join('')}</select>` : `<input class="field" placeholder="ID du salon" value="${esc(r[k] || '')}" ${off ? 'disabled' : ''} onchange="ptReg('${k}',this.value.trim());ptRender()">`; };
  const num = (k, ph, w) => `<input class="field" style="width:${w || 110}px" inputmode="decimal" placeholder="${ph || ''}" value="${esc(r[k] === undefined ? '' : r[k])}" ${off ? 'disabled' : ''} onchange="ptReg('${k}',ptNum(this.value));ptRender()">`;
  return `<div class="grid g2"><div class="panel"><h3>⚙️ Général</h3>
      ${ptF('Nom de la monnaie', `<input class="field" style="width:200px" placeholder="points" value="${esc(r.monnaie || '')}" ${off ? 'disabled' : ''} onchange="ptReg('monnaie',this.value.trim());ptRender()">`, 'Affiché aux employés (« points », « Roxcoins »…).')}
      <div class="bt-li"><div><b>Solde négatif autorisé</b><div class="mut sm">Non : un retrait ne descend jamais sous zéro.</div></div><span class="sp"></span>${bt('negatif', false)}</div>
      ${ptF('Plafond de solde', num('plafond', '∞'), 'Vide = aucun plafond.')}
      ${ptF('Taille du classement', num('top', '10', 80), 'Nombre de personnes affichées.')}
      ${ptF('Historique visible par l’employé', num('histo_n', '25', 80), 'Dernier mouvements (25 maximum).')}</div>
    <div class="panel"><h3>📡 Discord</h3>
      ${ptF('Salon des annonces', salon('salon_annonces'), 'Passages de niveau, objectifs atteints.')}
      ${ptF('Salon des achats (direction)', salon('salon_achats'), 'Si vide : le salon des annonces.')}
      <div class="lbl" style="margin-top:8px">Annoncer</div>
      <div class="bt-li"><b>Passages de niveau</b><span class="sp"></span>${bt('annoncer.niveaux', true)}</div>
      <div class="bt-li"><b>Objectifs atteints</b><span class="sp"></span>${bt('annoncer.objectifs', true)}</div>
      <div class="bt-li"><b>Achats de la boutique</b><span class="sp"></span>${bt('annoncer.achats', true)}</div>
      <div class="lbl" style="margin-top:8px">Prévenir en message privé</div>
      <div class="bt-li"><b>Points reçus de la direction</b><span class="sp"></span>${bt('mp.points', false)}</div>
      <div class="bt-li"><b>Achat validé, remis ou refusé</b><span class="sp"></span>${bt('mp.achat', false)}</div></div></div>`;
}
function ptReg(p, v) {
  const r = ptDraft().reglages = ptDraft().reglages || {}, ks = p.split('.'); let o = r;
  for (let i = 0; i < ks.length - 1; i++) { if (typeof o[ks[i]] !== 'object' || o[ks[i]] === null) o[ks[i]] = {}; o = o[ks[i]]; }
  if (v === '' || v === undefined || (typeof v === 'number' && isNaN(v))) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = v;
}

/* ---------- journal ---------- */
function ptJournal() {
  const j = (PT_DATA && PT_DATA.journal) || [], q = PT_JQ.toLowerCase();
  const l = j.filter(x => !q || (x.nom + ' ' + (x.m || '') + ' ' + (x.s || '')).toLowerCase().includes(q));
  const src = s => !s ? '' : s.startsWith('regle:') ? 'Règle' : s.startsWith('objectif:') ? 'Objectif' : ({ manuel: 'Manuel', boutique: 'Boutique', bonus: 'Bonus', remboursement: 'Remboursement' })[s] || s;
  return `<div class="bt-row" style="margin-bottom:10px"><h3 style="margin:0">Journal des points</h3><span class="sp"></span><input class="field" style="max-width:240px" placeholder="Chercher (nom, motif…)" value="${esc(PT_JQ)}" id="ptJQ" oninput="PT_JQ=this.value;clearTimeout(window._ptq);window._ptq=setTimeout(()=>{ptRender();const e=document.getElementById('ptJQ');if(e){e.focus();e.setSelectionRange(99,99)}},300)"><button class="btn btn-ghost" onclick="ptCsv()">⬇ Exporter (CSV)</button></div>
  <div class="panel" style="overflow:auto">${l.length ? `<table><thead><tr><th>Date</th><th>Personne</th><th>Points</th><th>Motif</th><th>Source</th><th>Par</th></tr></thead><tbody>${l.slice(0, 300).map(x => `<tr><td class="mut sm">${ptDate(x.t)}</td><td><b>${esc(x.nom)}</b></td><td class="${x.d > 0 ? 'gold' : ''}">${x.d > 0 ? '+' : ''}${x.d}</td><td>${esc(x.m || '')}</td><td>${src(x.s)}</td><td class="mut sm">${esc(x.par || 'auto')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucun mouvement.</div>'}</div>
  <div class="hint" style="margin-top:8px">Les 400 derniers mouvements. Chaque mouvement est gardé dans la base du bot.</div>`;
}
function ptCsv() {
  const l = ['date;personne;points;motif;source;par'].concat(((PT_DATA && PT_DATA.journal) || []).map(x => [x.t, x.nom, x.d, (x.m || '').replace(/;/g, ','), x.s || '', x.par || ''].join(';')));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + l.join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'journal-points.csv'; a.click();
}

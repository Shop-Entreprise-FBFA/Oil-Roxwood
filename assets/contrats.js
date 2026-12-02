/* ================== CONTRATS ENTREPRISES ==================
   Des entreprises ont un contrat : leurs employés nous appellent, on leur ramène leurs bidons,
   et on leur facture chaque fin de semaine. Aucun frais de livraison : seul le prix du bidon compte.

   Deux formules :
   · BASIQUE   : un réglage unique (onglet « Réglage Basique ») que la direction modifie à tout moment ;
                 il s’applique tout de suite à tous les contrats Basique. On peut y ajouter ses propres critères.
   · SUR MESURE: les mêmes réglages, mais propres au contrat, plus des grades (limites par grade),
                 des exceptions par employé et des critères propres au contrat.

   Données : S.contratsEnt = { base:{prix}, modele:{…}, contrats:[…], liv:[…], fact:{…} }
   Chargé par admin.html ; utilise ses globales (S, save, sbPushNow, jlog, toast, esc, $, fmt, nn, openModal,
   closeModal, pdLundi, pdPeutValider, pdMoi). */

let CT_TAB = 'appels';
let CT_SEL = null;      // contrat ouvert dans l’onglet Contrats
let CT_SEM = null;      // lundi de la semaine affichée dans Facturation

const CT_JOURS = [[1, 'lun'], [2, 'mar'], [3, 'mer'], [4, 'jeu'], [5, 'ven'], [6, 'sam'], [0, 'dim']];
const CT_TABS = [['appels', '📞 Appels'], ['fact', '🧾 Facturation'], ['contrats', '🏢 Contrats'], ['basique', '⚙️ Réglage Basique']];

/* ---------- données ---------- */
function ctModeleVide() {
  return { prix: { type: 'remise', val: 0 }, limites: { jourEmp: '', semEmp: '', semEnt: '', auDela: 'validation' },
           quand: { on: false, jours: [1, 2, 3, 4, 5], de: '08:00', a: '22:00' }, echeance: 7, criteres: [] };
}
function ctD() {
  S.contratsEnt = S.contratsEnt || {};
  const D = S.contratsEnt;
  D.base = D.base || { prix: 180 };
  D.modele = D.modele || ctModeleVide();
  D.contrats = D.contrats || []; D.liv = D.liv || []; D.fact = D.fact || {};
  return D;
}
function ctUid() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
function ctAuj() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function ctHeure() { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function ctFr(d) { d = String(d || ''); return d.length >= 10 ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : d; }
function ctFrC(d) { d = String(d || ''); return d.length >= 10 ? d.slice(8, 10) + '/' + d.slice(5, 7) : d; }
function ctPlus(d, n) { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }
function ctNum(v) { return v === '' || v === null || v === undefined || !isFinite(+v) ? '' : Math.max(0, +v); }
function ctArg(s) { return "decodeURIComponent('" + encodeURIComponent(s) + "')"; }
/* paramètres réellement appliqués : ceux du Basique, ou ceux du contrat s’il est sur mesure */
function ctP(c) { return c.formule === 'mesure' ? ctFill(c) : ctD().modele; }
function ctFill(c) { const m = ctModeleVide(); ['prix', 'limites', 'quand'].forEach(k => { c[k] = Object.assign({}, m[k], c[k] || {}); }); if (c.echeance === undefined) c.echeance = m.echeance; c.criteres = c.criteres || []; c.grades = c.grades || []; return c; }
/* Aucune remise : tous les contrats paient le prix du bidon (réglé dans « Réglage Basique »). */
function ctPU(c) { return nn(ctD().base.prix); }
function ctPrixTxt(c) { return 'bidon à ' + fmt(nn(ctD().base.prix)) + ' $'; }

/* ---------- consommation et contrôles ---------- */
function ctCle(p, d) { return p === 'jour' ? d : p === 'mois' ? String(d).slice(0, 7) : pdLundi(d); }
function ctConso(c, emp, p, date, unite) {
  const k = ctCle(p, date);
  return ctD().liv.filter(l => l.cid === c.id && l.st !== 'ref' && ctCle(p, l.date) === k && (emp == null || l.emp === emp))
    .reduce((a, l) => a + (unite === '$' ? nn(l.qte) * nn(l.pu) : nn(l.qte)), 0);
}
/* limite de l’employé : exception personnelle > grade > limite générale du contrat */
function ctLimEmp(c, e) {
  const P = ctP(c); let j = P.limites.jourEmp, s = P.limites.semEmp, src = 'contrat';
  if (c.formule === 'mesure' && e) {
    const g = (c.grades || []).find(x => x.n === e.grade && e.grade);
    if (g) { j = g.jour; s = g.sem; src = 'grade ' + g.n; }
    if (e.jour !== '' && e.jour !== undefined) { j = e.jour; src = 'exception perso'; }
    if (e.sem !== '' && e.sem !== undefined) { s = e.sem; src = 'exception perso'; }
  }
  return { jour: j, sem: s, src };
}
function ctVerifie(c, e, qte, date, heure) {
  const P = ctP(c), pu = ctPU(c), out = [], mode = P.limites.auDela || 'validation';
  const add = (ok, lib, det, md, rest, extra) => out.push(Object.assign({ ok, lib, det, mode: md, rest }, extra || {}));
  if (!c.actif) add(false, 'Contrat suspendu', 'aucun appel possible', 'refus', 0, { bloque: true });
  if (c.debut && date < c.debut) add(false, 'Contrat pas encore commencé', 'début le ' + ctFr(c.debut), 'refus', 0, { bloque: true });
  if (c.fin && date > c.fin) add(false, 'Contrat terminé', 'fin le ' + ctFr(c.fin), 'refus', 0, { bloque: true });
  if (P.quand.on) {
    const dow = new Date(date + 'T12:00:00').getDay(), jOk = (P.quand.jours || []).includes(dow), hOk = !heure || (heure >= P.quand.de && heure <= P.quand.a);
    add(jOk && hOk, 'Jours et horaires', jOk && hOk ? 'dans la plage autorisée' : 'hors plage (' + CT_JOURS.filter(j => (P.quand.jours || []).includes(j[0])).map(j => j[1]).join(' ') + ' · ' + P.quand.de + ' → ' + P.quand.a + ')', 'validation', null, { horaire: true });
  }
  const lim = ctLimEmp(c, e);
  [['jour', lim.jour, 'par jour'], ['semaine', lim.sem, 'par semaine']].forEach(([per, v, lbl]) => {
    if (v === '' || v === undefined || v === null) return;
    const used = ctConso(c, e ? e.nom : null, per, date, 'bidons'), rest = Math.max(0, v - used), ok = used + qte <= v;
    add(ok, 'Limite ' + lbl + ' · ' + (e ? e.nom : '?') + ' : ' + fmt(v) + ' bidons (' + lim.src + ')', ok ? used + ' déjà pris · reste ' + rest : used + ' déjà pris · ' + (used + qte - v) + ' en trop', mode, rest);
  });
  if (P.limites.semEnt !== '' && P.limites.semEnt !== undefined) {
    const used = ctConso(c, null, 'semaine', date, '$'), tot = used + qte * pu, v = nn(P.limites.semEnt), ok = tot <= v;
    add(ok, 'Plafond de l’entreprise : ' + fmt(v) + ' $ / semaine', fmt(Math.round(used)) + ' $ déjà facturés' + (ok ? '' : ' · dépassé de ' + fmt(Math.round(tot - v)) + ' $'), mode, pu > 0 ? Math.max(0, Math.floor((v - used) / pu)) : null, { plafond: used / (v || 1) });
  }
  (P.criteres || []).filter(k => k.type === 'limite' && k.val !== '' && k.val !== undefined).forEach(k => {
    const per = k.per || 'jour', un = k.unite || 'bidons', emp = k.portee === 'entreprise' ? null : (e ? e.nom : null);
    const used = ctConso(c, emp, per, date, un), need = un === '$' ? qte * pu : qte, ok = used + need <= k.val;
    add(ok, (k.nom || 'Critère') + ' : ' + fmt(k.val) + ' ' + un + ' / ' + per, ok ? 'ok' : 'dépassé', k.auDela || 'validation',
      un === '$' ? (pu > 0 ? Math.max(0, Math.floor((k.val - used) / pu)) : null) : Math.max(0, k.val - used));
  });
  return out;
}
function ctDecision(chk, qte) {
  const viol = chk.filter(x => !x.ok);
  if (!viol.length) return { etat: 'ok', rest: qte, viol };
  const refus = viol.some(x => x.mode === 'refus'), horaire = viol.some(x => x.horaire), bloque = viol.some(x => x.bloque);
  const rests = chk.filter(x => x.rest !== null && x.rest !== undefined).map(x => x.rest);
  const rest = Math.max(0, Math.min(qte, ...(rests.length ? rests : [qte])));
  return { etat: refus ? 'refus' : 'validation', rest, viol, refus, horaire, bloque };
}

/* ---------- style ---------- */
function ctStyle() {
  if (document.getElementById('ctStyle')) return;
  const s = document.createElement('style'); s.id = 'ctStyle';
  s.textContent = `.ct-sw{display:inline-block;width:34px;height:19px;border-radius:12px;background:#2a3446;position:relative;vertical-align:middle;flex:none;cursor:pointer;border:0;padding:0}
.ct-sw::after{content:"";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:#8a97ab;transition:.15s}
.ct-sw.on{background:#c98a14}.ct-sw.on::after{left:17px;background:#fff}
.ct-row{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.06);flex-wrap:wrap}
.ct-row:last-child{border-bottom:0}.ct-row .sp{flex:1;min-width:150px}.ct-row.off{opacity:.5}
.ct-row .field,.ct-crit .field,.ct-in{width:auto;flex:none}
.ct-row select.field{min-width:210px}.ct-row input[type=time].field{width:130px}
.ct-in,.ct-row input.ct-in,.ct-crit input.ct-in,td .ct-in{width:92px!important;text-align:right}
.ct-crit input[placeholder]:not(.ct-in){flex:1}.ct-m{font-size:.78rem;opacity:.62}
.ct-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:14px;background:rgba(255,255,255,.07);font-size:12px;margin:2px 4px 2px 0}
.ct-chip.on{background:rgba(232,160,32,.25)}
.ct-lvl{display:flex;gap:12px;flex-wrap:wrap}.ct-lvl>div{flex:1;min-width:200px;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px;cursor:pointer}
.ct-lvl>div.on{border-color:#e8a020;background:rgba(232,160,32,.08)}
.ct-meter{height:9px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden;flex:1;min-width:70px}.ct-meter i{display:block;height:100%;background:#4fa97b}
.ct-meter i.o{background:#e8a020}.ct-meter i.r{background:#d9534f}
.ct-crit{border:1px solid rgba(255,255,255,.1);border-left:3px solid #e8a020;border-radius:10px;padding:10px 12px;margin-bottom:8px}
.ct-crit .l{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}
.ct-ck{display:flex;gap:8px;align-items:center;padding:6px 0}`;
  document.head.appendChild(s);
}

/* ---------- briques ---------- */
function ctSw(on, js) { return `<button type="button" class="ct-sw${on ? ' on' : ''}" onclick="${js}" aria-pressed="${on ? 'true' : 'false'}"></button>`; }
function ctOwner(id) { const D = ctD(); return id === '_m' ? D.modele : id === '_b' ? D.base : D.contrats.find(x => x.id === id); }
function ctSet(id, path, val) {
  const o = ctOwner(id); if (!o) return; if (id !== '_m' && id !== '_b') ctFill(o);
  const ks = path.split('.'); let t = o; for (let i = 0; i < ks.length - 1; i++) { t[ks[i]] = t[ks[i]] || {}; t = t[ks[i]]; }
  t[ks[ks.length - 1]] = val; ctSave();
}
function ctSetN(id, path, v) { ctSet(id, path, ctNum(v)); contrats_(); }
function ctToggle(id, path) { const o = ctOwner(id); if (!o) return; if (id !== '_m' && id !== '_b') ctFill(o); const ks = path.split('.'); let t = o; for (let i = 0; i < ks.length - 1; i++) t = t[ks[i]]; t[ks[ks.length - 1]] = !t[ks[ks.length - 1]]; ctSave(); contrats_(); }
function ctJour(id, j) { const o = ctOwner(id); if (!o) return; if (id !== '_m') ctFill(o); const a = o.quand.jours || []; o.quand.jours = a.includes(j) ? a.filter(x => x !== j) : a.concat(j); ctSave(); contrats_(); }
function ctSave() { save(); sbPushNow(); }
function ctNumIn(id, path, v, ph) { return `<input class="field ct-in" type="number" min="0" placeholder="${ph || '∞'}" value="${v === '' || v === undefined ? '' : v}" onchange="ctSetN('${id}','${path}',this.value)">`; }
function ctLigne(on, titre, desc, ctrl) { return `<div class="ct-row${on === false ? ' off' : ''}"><div class="sp"><b>${titre}</b>${desc ? `<div class="ct-m">${desc}</div>` : ''}</div>${ctrl || ''}</div>`; }

/* réglages communs (Basique et Sur mesure) : tarif, limites, horaires, paiement */
function ctReglagesHTML(id, P) {
  const sel = (path, v, opts) => `<select class="field" onchange="ctSet('${id}','${path}',this.value);contrats_()">${opts.map(([k, l]) => `<option value="${k}"${v === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="grid g2" style="gap:14px">
  <div class="panel"><h3>💲 Tarif du bidon</h3>
    <div class="ct-row"><div class="sp"><b>Prix du bidon : ${fmt(nn(ctD().base.prix))} $</b><div class="ct-m">pas de remise, pas de frais de livraison : le même prix pour tous les contrats (modifiable dans « Réglage Basique »)</div></div></div></div>
  <div class="panel"><h3>🚦 Limites</h3>
    ${ctLigne(true, 'Par employé et par jour', 'bidons (vide = illimité)', ctNumIn(id, 'limites.jourEmp', P.limites.jourEmp))}
    ${ctLigne(true, 'Par employé et par semaine', 'bidons', ctNumIn(id, 'limites.semEmp', P.limites.semEmp))}
    ${ctLigne(true, 'Plafond de l’entreprise / semaine', 'montant maximum facturé ($)', ctNumIn(id, 'limites.semEnt', P.limites.semEnt))}
    ${ctLigne(true, 'Quand une limite est dépassée', '', sel('limites.auDela', P.limites.auDela, [['validation', 'Demander validation'], ['refus', 'Refuser']]))}</div>
  <div class="panel"><h3>🕒 Disponibilité</h3>
    ${ctLigne(P.quand.on, 'Restreindre les jours et horaires', 'sinon : tous les jours, à toute heure', ctSw(P.quand.on, `ctToggle('${id}','quand.on')`))}
    ${P.quand.on ? `<div style="margin:6px 0">${CT_JOURS.map(([j, l]) => `<span class="ct-chip${(P.quand.jours || []).includes(j) ? ' on' : ''}" style="cursor:pointer" onclick="ctJour('${id}',${j})">${l}</span>`).join('')}</div>
    <div class="ct-row"><span class="ct-m">de</span><input class="field" type="time" value="${esc(P.quand.de)}" onchange="ctSet('${id}','quand.de',this.value)"><span class="ct-m">à</span><input class="field" type="time" value="${esc(P.quand.a)}" onchange="ctSet('${id}','quand.a',this.value)"></div>` : ''}</div>
  <div class="panel"><h3>🧾 Facturation</h3>
    ${ctLigne(true, 'Facture chaque fin de semaine', 'tous les appels validés de la semaine, détail par employé')}
    ${ctLigne(true, 'Paiement sous', 'jours après la fin de semaine', ctNumIn(id, 'echeance', P.echeance, '7') + '<span class="ct-m">jours</span>')}</div></div>`;
}

/* critères ajoutés à la main (Basique ou contrat) */
function ctCritHTML(id, P) {
  const L = P.criteres || [];
  const sel = (i, k, v, opts) => `<select class="field" onchange="ctCritSet('${id}',${i},'${k}',this.value)">${opts.map(([a, b]) => `<option value="${a}"${v === a ? ' selected' : ''}>${b}</option>`).join('')}</select>`;
  return `<div class="panel" style="margin-top:14px"><h3>🧩 Critères personnalisés <span class="bt-pill">${L.length}</span></h3>
  <div class="ct-m" style="margin-bottom:8px">Ajoute tes propres règles : une <b>limite</b> (appliquée automatiquement), un <b>rappel</b> (affiché à chaque appel) ou une <b>case à cocher</b> (obligatoire pour enregistrer l’appel).</div>
  ${L.map((k, i) => `<div class="ct-crit"><div style="display:flex;gap:8px;align-items:center"><input class="field" style="flex:1" placeholder="Nom du critère" value="${esc(k.nom || '')}" onchange="ctCritSet('${id}',${i},'nom',this.value)">${sel(i, 'type', k.type, [['limite', '🚦 Limite'], ['rappel', '💬 Rappel'], ['case', '☑️ Case à cocher']])}<button class="btn btn-sm btn-red" onclick="ctCritDel('${id}',${i})">✕</button></div>
    ${k.type === 'limite' ? `<div class="l"><span class="ct-m">max</span><input class="field ct-in" type="number" min="0" value="${k.val === undefined ? '' : k.val}" onchange="ctCritSet('${id}',${i},'val',this.value)">${sel(i, 'unite', k.unite || 'bidons', [['bidons', 'bidons'], ['$', '$']])}<span class="ct-m">par</span>${sel(i, 'per', k.per || 'jour', [['jour', 'jour'], ['semaine', 'semaine'], ['mois', 'mois']])}${sel(i, 'portee', k.portee || 'employe', [['employe', 'et par employé'], ['entreprise', 'pour toute l’entreprise']])}<span class="ct-m">au-delà :</span>${sel(i, 'auDela', k.auDela || 'validation', [['validation', 'validation'], ['refus', 'refus']])}</div>`
      : `<div class="l"><input class="field" style="flex:1" placeholder="${k.type === 'case' ? 'Ex : Bon de commande reçu' : 'Ex : Livrer à l’entrepôt B'}" value="${esc(k.txt || '')}" onchange="ctCritSet('${id}',${i},'txt',this.value)"></div>`}</div>`).join('') || '<div class="empty" style="padding:10px">Aucun critère ajouté</div>'}
  <button class="btn btn-sm" onclick="ctCritAdd('${id}')">＋ Ajouter un critère</button></div>`;
}
function ctCritList(id) { const o = ctOwner(id); if (!o) return null; if (id !== '_m') ctFill(o); o.criteres = o.criteres || []; return o.criteres; }
function ctCritAdd(id) { const l = ctCritList(id); if (!l) return; l.push({ nom: '', type: 'limite', val: '', unite: 'bidons', per: 'jour', portee: 'employe', auDela: 'validation', txt: '' }); ctSave(); contrats_(); }
function ctCritDel(id, i) { const l = ctCritList(id); if (!l) return; l.splice(i, 1); ctSave(); contrats_(); }
function ctCritSet(id, i, k, v) { const l = ctCritList(id); if (!l || !l[i]) return; l[i][k] = (k === 'val') ? ctNum(v) : v; ctSave(); contrats_(); }

/* ---------- onglet Réglage Basique ---------- */
function ctBasiqueHTML() {
  const D = ctD(), M = D.modele, n = D.contrats.filter(c => c.formule !== 'mesure').length;
  return `<div class="panel" style="margin-bottom:14px"><h3>⚙️ Réglage du contrat Basique</h3>
    <div class="ct-m">Ce réglage s’applique <b>tout de suite</b> aux ${n} contrat(s) Basique. Tu peux le changer à tout moment, et y ajouter tes propres critères.</div>
    <div class="ct-row" style="margin-top:8px"><div class="sp"><b>Prix du bidon</b><div class="ct-m">facturé tel quel à tous les contrats, sans remise</div></div>${ctNumIn('_b', 'prix', D.base.prix, '180')}<span class="ct-m">$</span></div></div>
    ${ctReglagesHTML('_m', M)}${ctCritHTML('_m', M)}`;
}

/* ---------- onglet Contrats ---------- */
function ctListeHTML() {
  const D = ctD();
  return `<div class="panel" style="padding:12px"><h3>🏢 Contrats</h3>
    ${D.contrats.map(c => `<div class="bt-li" style="cursor:pointer;padding:8px;border-radius:8px;${CT_SEL === c.id ? 'background:rgba(232,160,32,.12)' : ''}" onclick="CT_SEL='${c.id}';contrats_()"><div class="sp"><b>${esc(c.nom)}</b><div class="ct-m">${(c.emp || []).length} employé(s) · ${esc(ctPrixTxt(c))}</div></div><span class="bt-pill ${!c.actif ? 'ko' : c.formule === 'mesure' ? 'g' : ''}">${!c.actif ? 'Suspendu' : c.formule === 'mesure' ? 'Sur mesure' : 'Basique'}</span></div>`).join('') || '<div class="empty" style="padding:10px">Aucun contrat</div>'}
    <button class="btn btn-sm btn-gold" style="margin-top:10px;width:100%" onclick="ctNouveau()">＋ Nouveau contrat</button></div>`;
}
function ctContratsHTML() {
  const D = ctD(); if (!D.contrats.find(c => c.id === CT_SEL)) CT_SEL = D.contrats[0] ? D.contrats[0].id : null;
  const c = D.contrats.find(x => x.id === CT_SEL);
  return `<div class="grid" style="grid-template-columns:270px 1fr;gap:16px;align-items:start">${ctListeHTML()}<div>${c ? ctFicheHTML(c) : '<div class="panel"><div class="empty">Crée ton premier contrat avec « ＋ Nouveau contrat ».</div></div>'}</div></div>`;
}
function ctFicheHTML(c) {
  ctFill(c); const mesure = c.formule === 'mesure', P = ctP(c), id = c.id;
  const inp = (k, ph, t) => `<input class="field" ${t ? 'type="' + t + '"' : ''} style="width:100%" placeholder="${ph || ''}" value="${esc(c[k] || '')}" onchange="ctSet('${id}','${k}',this.value);contrats_()">`;
  return `<div class="panel" style="margin-bottom:14px"><h3>${esc(c.nom)} <span class="bt-pill ${mesure ? 'g' : ''}">${mesure ? 'Sur mesure' : 'Basique'}</span> ${c.actif ? '<span class="bt-pill ok">Actif</span>' : '<span class="bt-pill ko">Suspendu</span>'}</h3>
    <div class="grid g3" style="gap:10px"><div><div class="lbl">Entreprise</div>${inp('nom', 'Nom')}</div><div><div class="lbl">Contact (Discord / téléphone)</div>${inp('contact', '@pseudo')}</div>
      <div><div class="lbl">Début</div>${inp('debut', '', 'date')}</div><div><div class="lbl">Fin (facultatif)</div>${inp('fin', '', 'date')}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn btn-sm" onclick="ctSet('${id}','actif',${!c.actif});contrats_()">${c.actif ? '⏸ Suspendre' : '▶ Réactiver'}</button>
      <button class="btn btn-sm" onclick="ctFormule('${id}')">${mesure ? '↩ Repasser en Basique' : '🛠 Passer en Sur mesure'}</button>
      <button class="btn btn-sm btn-red" style="margin-left:auto" onclick="ctSupprimer('${id}')">Supprimer</button></div></div>
    ${mesure ? ctReglagesHTML(id, P) + ctGradesHTML(c) + ctCritHTML(id, P)
             : `<div class="panel"><h3>Réglage appliqué : Basique</h3><div class="ct-m">Ce contrat suit le réglage Basique : ${esc(ctPrixTxt(c))}${P.limites.jourEmp !== '' ? ' · ' + fmt(P.limites.jourEmp) + ' bidons/jour/employé' : ''}${P.limites.semEmp !== '' ? ' · ' + fmt(P.limites.semEmp) + '/semaine/employé' : ''}${P.limites.semEnt !== '' ? ' · plafond ' + fmt(P.limites.semEnt) + ' $/semaine' : ''}${P.quand.on ? ' · jours et horaires restreints' : ''}${(P.criteres || []).length ? ' · ' + P.criteres.length + ' critère(s)' : ''}.</div>
               <button class="btn btn-sm" style="margin-top:10px" onclick="CT_TAB='basique';contrats_()">Modifier le Basique</button></div>`}
    ${ctEmployesHTML(c)}`;
}
function ctGradesHTML(c) {
  const G = c.grades || [];
  return `<div class="panel" style="margin-top:14px"><h3>🎖️ Grades dans l’entreprise <span class="bt-pill">${G.length}</span></h3>
    <div class="ct-m" style="margin-bottom:6px">Une limite différente par grade (vide = illimité). Un employé sans grade suit la limite générale du contrat.</div>
    ${G.length ? `<table><thead><tr><th>Grade</th><th class="num">Par jour</th><th class="num">Par semaine</th><th></th></tr></thead><tbody>${G.map((g, i) => `<tr><td><input class="field" value="${esc(g.n)}" onchange="ctGradeSet('${c.id}',${i},'n',this.value)"></td><td class="num">${`<input class="field ct-in" type="number" min="0" placeholder="∞" value="${g.jour === '' || g.jour === undefined ? '' : g.jour}" onchange="ctGradeSet('${c.id}',${i},'jour',this.value)">`}</td><td class="num"><input class="field ct-in" type="number" min="0" placeholder="∞" value="${g.sem === '' || g.sem === undefined ? '' : g.sem}" onchange="ctGradeSet('${c.id}',${i},'sem',this.value)"></td><td><button class="btn btn-sm btn-red" onclick="ctGradeDel('${c.id}',${i})">✕</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="padding:10px">Aucun grade</div>'}
    <button class="btn btn-sm" style="margin-top:8px" onclick="ctGradeAdd('${c.id}')">＋ Ajouter un grade</button></div>`;
}
function ctGradeAdd(id) { const c = ctOwner(id); if (!c) return; ctFill(c); c.grades.push({ n: 'Nouveau grade', jour: '', sem: '' }); ctSave(); contrats_(); }
function ctGradeDel(id, i) { const c = ctOwner(id); if (!c) return; const g = c.grades[i]; c.grades.splice(i, 1); (c.emp || []).forEach(e => { if (g && e.grade === g.n) e.grade = ''; }); ctSave(); contrats_(); }
function ctGradeSet(id, i, k, v) {
  const c = ctOwner(id); if (!c || !c.grades[i]) return;
  if (k === 'n') { const old = c.grades[i].n; c.grades[i].n = String(v).trim() || old; (c.emp || []).forEach(e => { if (e.grade === old) e.grade = c.grades[i].n; }); } else c.grades[i][k] = ctNum(v);
  ctSave(); contrats_();
}
function ctEmployesHTML(c) {
  const mesure = c.formule === 'mesure', E = c.emp || [], today = ctAuj();
  return `<div class="panel" style="margin-top:14px;overflow-x:auto"><h3>👥 Employés autorisés <span class="bt-pill">${E.length}</span></h3>
    ${E.length ? `<table><thead><tr><th>Employé</th>${mesure ? '<th>Grade</th><th class="num">Exception / jour</th><th class="num">Exception / sem.</th>' : '<th class="num">Limite / jour</th>'}<th class="num">Pris aujourd’hui</th><th></th></tr></thead><tbody>
    ${E.map(e => { const lim = ctLimEmp(c, e), pris = ctConso(c, e.nom, 'jour', today, 'bidons');
      return `<tr><td><input class="field" value="${esc(e.nom)}" onchange="ctEmpSet('${c.id}','${e.id}','nom',this.value)"></td>
      ${mesure ? `<td><select class="field" onchange="ctEmpSet('${c.id}','${e.id}','grade',this.value)"><option value="">— aucun —</option>${(c.grades || []).map(g => `<option${e.grade === g.n ? ' selected' : ''}>${esc(g.n)}</option>`).join('')}</select></td>
        <td class="num"><input class="field ct-in" type="number" min="0" placeholder="${lim.jour === '' ? '∞' : lim.jour}" value="${e.jour === undefined ? '' : e.jour}" onchange="ctEmpSet('${c.id}','${e.id}','jour',this.value)"></td><td class="num"><input class="field ct-in" type="number" min="0" placeholder="${lim.sem === '' ? '∞' : lim.sem}" value="${e.sem === undefined ? '' : e.sem}" onchange="ctEmpSet('${c.id}','${e.id}','sem',this.value)"></td>` : `<td class="num">${lim.jour === '' ? '∞' : fmt(lim.jour)}</td>`}
      <td class="num">${fmt(pris)}</td><td><button class="btn btn-sm btn-red" onclick="ctEmpDel('${c.id}','${e.id}')">✕</button></td></tr>`; }).join('')}</tbody></table>` : '<div class="empty" style="padding:10px">Aucun employé : ajoute ceux qui ont le droit d’appeler.</div>'}
    <div style="display:flex;gap:8px;margin-top:10px"><input class="field" id="ctNewEmp" placeholder="Nom et prénom" style="max-width:260px" onkeydown="if(event.key==='Enter')ctEmpAdd('${c.id}')"><button class="btn btn-sm" onclick="ctEmpAdd('${c.id}')">＋ Ajouter</button><button class="btn btn-sm btn-gold" onclick="ctListeOuvrir('${c.id}')">📋 Coller une liste</button></div></div>`;
}
function ctEmpAdd(id) { const c = ctOwner(id), v = ($('#ctNewEmp') || {}).value; if (!c || !String(v || '').trim()) return toast('⚠️ Indique un nom'); c.emp = c.emp || []; c.emp.push({ id: ctUid(), nom: String(v).trim(), grade: '', jour: '', sem: '' }); ctSave(); contrats_(); }
/* Coller une liste : un employé par ligne (ou séparés par des virgules). Sur mesure : « Nom ; Grade » (ou tabulation). */
function ctListeLire(id, txt) {
  const c = ctOwner(id), mesure = !!c && c.formule === 'mesure', vus = new Set(((c && c.emp) || []).map(e => e.nom.toLowerCase())), out = [], doublons = [];
  const SEP = /[;\t|]/;
  String(txt || '').split(/\r?\n/).forEach(l => {
    const items = (l.includes(',') && !SEP.test(l)) ? l.split(',') : [l];
    items.forEach(it => {
      const seg = it.split(SEP), nom = (seg[0] || '').replace(/^[\s\-–•*·\d.)]+/, '').trim(), grade = mesure ? (seg[1] || '').trim() : '';
      if (!nom) return;
      if (vus.has(nom.toLowerCase())) { doublons.push(nom); return; }
      vus.add(nom.toLowerCase()); out.push({ nom, grade });
    });
  });
  return { out, doublons };
}
function ctListeOuvrir(id) {
  const c = ctOwner(id); if (!c) return; const mesure = c.formule === 'mesure';
  openModal(`<h3 style="margin:0 0 6px">📋 Coller une liste d’employés</h3>
    <div class="ct-m" style="margin-bottom:8px">Un employé par ligne (ou séparés par des virgules). ${mesure ? 'Pour donner un grade : <b>Nom ; Grade</b> (le grade est créé s’il n’existe pas).' : ''} Les numéros et puces en début de ligne sont ignorés, les doublons aussi.</div>
    <textarea class="field" id="ctL_t" rows="10" style="width:100%" placeholder="${mesure ? 'Marcus Webb ; Gérant&#10;Dana Ruiz ; Chef d’équipe&#10;Tom Hale' : 'Marcus Webb&#10;Dana Ruiz&#10;Tom Hale'}" oninput="ctListeApercu('${id}')"></textarea>
    <div id="ctL_ap" class="ct-m" style="margin:8px 0">0 employé détecté</div>
    <div style="display:flex;gap:8px"><button class="btn btn-gold" onclick="ctListeAjouter('${id}')">Ajouter à la liste</button><button class="btn btn-ghost" onclick="closeModal()">Annuler</button></div>`);
  setTimeout(() => { const t = $('#ctL_t'); if (t) t.focus(); }, 50);
}
function ctListeApercu(id) {
  const r = ctListeLire(id, ($('#ctL_t') || {}).value), el = $('#ctL_ap'); if (!el) return;
  el.innerHTML = '<b>' + r.out.length + '</b> employé(s) détecté(s)' + (r.doublons.length ? ' · ' + r.doublons.length + ' déjà présent(s) ou en double (ignoré(s))' : '') + (r.out.length ? '<div style="margin-top:6px">' + r.out.slice(0, 40).map(e => '<span class="ct-chip">' + esc(e.nom) + (e.grade ? ' · ' + esc(e.grade) : '') + '</span>').join('') + (r.out.length > 40 ? ' …' : '') + '</div>' : '');
}
function ctListeAjouter(id) {
  const c = ctOwner(id); if (!c) return; const r = ctListeLire(id, ($('#ctL_t') || {}).value);
  if (!r.out.length) return toast('⚠️ Aucun nouvel employé dans la liste');
  c.emp = c.emp || []; if (c.formule === 'mesure') ctFill(c);
  r.out.forEach(e => {
    let g = '';
    if (e.grade && c.formule === 'mesure') { const ex = (c.grades || []).find(x => x.n.toLowerCase() === e.grade.toLowerCase()); if (ex) g = ex.n; else { c.grades.push({ n: e.grade, jour: '', sem: '' }); g = e.grade; } }
    c.emp.push({ id: ctUid(), nom: e.nom, grade: g, jour: '', sem: '' });
  });
  jlog('Contrats : ' + r.out.length + ' employé(s) ajouté(s) à « ' + c.nom + ' »'); closeModal(); ctSave(); contrats_(); toast('✅ ' + r.out.length + ' employé(s) ajouté(s)');
}
function ctEmpDel(id, eid) { const c = ctOwner(id); if (!c) return; c.emp = (c.emp || []).filter(e => e.id !== eid); ctSave(); contrats_(); }
function ctEmpSet(id, eid, k, v) {
  const c = ctOwner(id), e = c && (c.emp || []).find(x => x.id === eid); if (!e) return;
  if (k === 'nom') { const old = e.nom; e.nom = String(v).trim() || old; ctD().liv.forEach(l => { if (l.cid === id && l.emp === old) l.emp = e.nom; }); }
  else if (k === 'grade') e.grade = v; else e[k] = ctNum(v);
  ctSave(); contrats_();
}
function ctFormule(id) {
  const c = ctOwner(id); if (!c) return;
  if (c.formule === 'mesure') { if (!confirm('Repasser ce contrat en Basique ? Il suivra le réglage Basique (tes réglages sur mesure sont gardés si tu repasses en sur mesure).')) return; c.formule = 'basique'; }
  else {
    const m = JSON.parse(JSON.stringify(ctD().modele)); c.prix = m.prix; c.limites = m.limites; c.quand = m.quand; c.echeance = m.echeance; c.criteres = m.criteres; c.grades = c.grades || [];
    c.formule = 'mesure';
  }
  jlog('Contrats : « ' + c.nom + ' » passe en ' + (c.formule === 'mesure' ? 'sur mesure' : 'Basique')); ctSave(); contrats_();
}
function ctSupprimer(id) {
  const D = ctD(), c = ctOwner(id); if (!c) return;
  const n = D.liv.filter(l => l.cid === id).length;
  if (n) return toast('⚠️ ' + n + ' appel(s) enregistré(s) : suspends le contrat plutôt que de le supprimer');
  if (!confirm('Supprimer le contrat « ' + c.nom + ' » ?')) return;
  D.contrats = D.contrats.filter(x => x.id !== id); jlog('Contrats : « ' + c.nom + ' » supprimé'); ctSave(); contrats_();
}
function ctNouveau() {
  window._ctForm = window._ctForm || 'basique';
  openModal(`<h3 style="margin:0 0 10px">＋ Nouveau contrat</h3>
    <div class="lbl">Formule</div>
    <div class="ct-lvl" id="ctLvl">
      <div class="${window._ctForm === 'basique' ? 'on' : ''}" onclick="window._ctForm='basique';ctNouveau()"><b style="font-size:16px">Basique</b><div class="ct-m" style="margin:6px 0">Suit le réglage Basique que tu modifies quand tu veux (prix, limites, critères).</div></div>
      <div class="${window._ctForm === 'mesure' ? 'on' : ''}" onclick="window._ctForm='mesure';ctNouveau()"><b style="font-size:16px">Sur mesure</b><div class="ct-m" style="margin:6px 0">Réglages propres à l’entreprise : limites par grade, exceptions, horaires, critères.</div></div></div>
    <div class="grid g2" style="gap:10px;margin-top:12px"><div><div class="lbl">Entreprise</div><input class="field" id="ctN_nom" style="width:100%" placeholder="Nom de l’entreprise"></div><div><div class="lbl">Contact (facultatif)</div><input class="field" id="ctN_ct" style="width:100%"></div></div>
    <div style="display:flex;gap:8px;margin-top:14px"><button class="btn btn-gold" onclick="ctCreer()">Créer le contrat</button><button class="btn btn-ghost" onclick="closeModal()">Annuler</button></div>`);
}
function ctCreer() {
  const nom = String(($('#ctN_nom') || {}).value || '').trim(); if (!nom) return toast('⚠️ Nom de l’entreprise requis');
  const D = ctD(), mesure = window._ctForm === 'mesure';
  const c = { id: ctUid(), nom, contact: String(($('#ctN_ct') || {}).value || '').trim(), debut: ctAuj(), fin: '', actif: true, formule: mesure ? 'mesure' : 'basique', emp: [] };
  if (mesure) { const m = JSON.parse(JSON.stringify(D.modele)); Object.assign(c, { prix: m.prix, limites: m.limites, quand: m.quand, echeance: m.echeance, criteres: m.criteres, grades: [] }); }
  D.contrats.push(c); CT_SEL = c.id; CT_TAB = 'contrats'; jlog('Contrats : « ' + nom + ' » créé (' + (mesure ? 'sur mesure' : 'Basique') + ')');
  closeModal(); ctSave(); contrats_(); toast('✅ Contrat créé');
}

/* ---------- onglet Appels (déclaration) ---------- */
function ctContratsActifs() { return ctD().contrats.filter(c => c.actif); }
function ctAppelsHTML() {
  const D = ctD(), act = ctContratsActifs();
  if (!act.find(c => c.id === window._ctAC)) window._ctAC = act[0] ? act[0].id : null;
  const c = act.find(x => x.id === window._ctAC), peut = pdPeutValider();
  const att = D.liv.map((l, i) => ({ l, i })).filter(x => x.l.st === 'att');
  const rec = D.liv.map((l, i) => ({ l, i })).sort((a, b) => String(b.l.date + (b.l.heure || '')).localeCompare(String(a.l.date + (a.l.heure || ''))) || b.i - a.i).slice(0, 10);
  const nomC = id => { const x = D.contrats.find(k => k.id === id); return x ? x.nom : '?'; };
  const st = l => l.st === 'att' ? '<span class="bt-pill g">⏳ à valider</span>' : l.st === 'ref' ? '<span class="bt-pill ko">refusé</span>' : '<span class="bt-pill ok">validé</span>';
  return `<div class="grid" style="grid-template-columns:420px 1fr;gap:16px;align-items:start">
  <div class="panel"><h3>📞 Enregistrer un appel</h3>
  ${c ? `<div class="lbl">Entreprise</div><select class="field" id="ctA_c" style="width:100%" onchange="window._ctAC=this.value;window._ctAE=null;contrats_()">${act.map(x => `<option value="${x.id}"${x.id === c.id ? ' selected' : ''}>${esc(x.nom)}</option>`).join('')}</select>
    <div class="grid g2" style="gap:10px;margin-top:10px"><div><div class="lbl">Employé</div><input class="field" id="ctA_s" style="width:100%;margin-bottom:6px" placeholder="🔍 Rechercher un employé…" autocomplete="off" oninput="ctEmpFiltre()" onkeydown="if(event.key===&quot;Enter&quot;){event.preventDefault();ctEmpFiltre(1)}"><select class="field" id="ctA_e" style="width:100%" onchange="ctApercu()">${(c.emp || []).map(e => `<option value="${e.id}"${e.id === window._ctAE ? ' selected' : ''}>${esc(e.nom)}${e.grade ? ' · ' + esc(e.grade) : ''}</option>`).join('')}<option value="__new"${!(c.emp || []).length ? ' selected' : ''}>＋ Ajouter un employé…</option></select></div>
      <div><div class="lbl">Bidons</div><input class="field" type="number" min="1" id="ctA_q" value="1" style="width:100%" oninput="ctApercu()"></div></div>
    <div class="grid g2" style="gap:10px;margin-top:10px"><div><div class="lbl">Date</div><input class="field" type="date" id="ctA_d" value="${ctAuj()}" style="width:100%" oninput="ctApercu()"></div><div><div class="lbl">Heure</div><input class="field" type="time" id="ctA_h" value="${ctHeure()}" style="width:100%" oninput="ctApercu()"></div></div>
    <div class="lbl" style="margin-top:10px">Lieu de livraison</div><input class="field" id="ctA_l" style="width:100%" placeholder="Adresse, repère…">
    <div class="lbl" style="margin-top:10px">Note (facultatif)</div><input class="field" id="ctA_n" style="width:100%">
    <div id="ctA_ap" style="margin:14px 0"></div>` : '<div class="empty">Aucun contrat actif. Crée-en un dans l’onglet « Contrats ».</div>'}</div>
  <div>
  ${peut ? `<div class="panel" style="margin-bottom:16px;overflow-x:auto"><h3>⏳ Appels à valider ${att.length ? `<span class="bt-pill g">${att.length}</span>` : ''}</h3>
    ${att.length ? `<table><thead><tr><th>Date</th><th>Entreprise</th><th>Employé</th><th class="num">Bidons</th><th class="num">Montant</th><th>Pourquoi</th><th></th></tr></thead><tbody>${att.map(({ l, i }) => `<tr><td>${ctFrC(l.date)} ${esc(l.heure || '')}</td><td>${esc(nomC(l.cid))}</td><td>${esc(l.emp)}</td><td class="num">${fmt(l.qte)}</td><td class="num"><b>${fmt(Math.round(l.qte * l.pu))} $</b></td><td class="ct-m">${esc(l.motif || '')}</td>
      <td style="white-space:nowrap"><button class="btn btn-sm btn-gold" onclick="ctValider(${i})">✓ Valider</button> <button class="btn btn-sm btn-red" onclick="ctRefuser(${i})">✕</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucun appel en attente</div>'}
    <div class="hint" style="margin-top:8px">Tant qu’un appel n’est pas validé, il n’est pas facturé.</div></div>` : ''}
  <div class="panel" style="overflow-x:auto"><h3>🕘 Derniers appels</h3>
    ${rec.length ? `<table><thead><tr><th>Date</th><th>Entreprise</th><th>Employé</th><th class="num">Bidons</th><th class="num">Montant</th><th>Statut</th></tr></thead><tbody>${rec.map(({ l }) => `<tr><td>${ctFrC(l.date)} ${esc(l.heure || '')}</td><td>${esc(nomC(l.cid))}</td><td>${esc(l.emp)}</td><td class="num">${fmt(l.qte)}</td><td class="num">${fmt(Math.round(l.qte * l.pu))} $</td><td>${st(l)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucun appel enregistré</div>'}</div></div></div>`;
}
function ctSaisie() {
  const D = ctD(), c = D.contrats.find(x => x.id === window._ctAC); if (!c) return null;
  const e = (c.emp || []).find(x => x.id === ($('#ctA_e') || {}).value);
  return { c, e, qte: Math.floor(nn(($('#ctA_q') || {}).value)), date: ($('#ctA_d') || {}).value, heure: ($('#ctA_h') || {}).value };
}
function ctApercu() {
  const el = $('#ctA_ap'), S_ = ctSaisie(); if (!el || !S_) return;
  const { c, e, qte, date, heure } = S_, P = ctP(c), pu = ctPU(c);
  if (($('#ctA_e') || {}).value === '__new') { el.innerHTML = ctEmpRapideHTML(c); return; }
  if (!e) { el.innerHTML = '<div class="bt-note">Ajoute d’abord des employés à ce contrat (onglet Contrats).</div>'; return; }
  if (!(qte > 0) || !date) { el.innerHTML = '<div class="bt-note">Indique une quantité et une date.</div>'; return; }
  const chk = ctVerifie(c, e, qte, date, heure), dec = ctDecision(chk, qte);
  const icone = x => x.ok ? '<span style="color:var(--green)">✔</span>' : (x.mode === 'refus' ? '<span style="color:#d9534f">✕</span>' : '<span style="color:#e8a020">⚠</span>');
  const rappels = (P.criteres || []).filter(k => k.type === 'rappel' && k.txt), cases = (P.criteres || []).filter(k => k.type === 'case' && k.txt);
  const part = dec.etat !== 'ok' && dec.rest > 0 && dec.rest < qte && !dec.horaire && !dec.bloque;
  const val = dec.etat === 'validation';
  el.innerHTML = `<div class="panel kpi" style="margin:0 0 10px"><div class="lbl">Montant · ${esc(ctPrixTxt(c))}</div><div class="val" style="font-size:30px;color:var(--green)">${fmt(Math.round(qte * pu))} $</div><div class="delta">${fmt(qte)} × ${fmt(pu)} $ · aucun frais de livraison</div></div>
    ${chk.length ? chk.map(x => `<div class="ct-row"><div style="width:18px">${icone(x)}</div><div class="sp"><b style="font-weight:600">${esc(x.lib)}</b><div class="ct-m">${esc(x.det)}</div></div></div>`).join('') : '<div class="ct-m">Ce contrat n’a aucune limite : l’appel passe directement.</div>'}
    ${rappels.map(k => `<div class="bt-note" style="margin:8px 0 0">💬 <b>${esc(k.nom || 'Rappel')}</b> · ${esc(k.txt)}</div>`).join('')}
    ${cases.map((k, i) => `<label class="ct-ck"><input type="checkbox" class="ctA_case" data-i="${i}"> <span><b>${esc(k.nom || 'À vérifier')}</b> · ${esc(k.txt)}</span></label>`).join('')}
    ${dec.etat === 'ok' ? '' : `<div class="bt-note" style="margin:10px 0 0">${dec.bloque ? '🚫 Appel impossible sur ce contrat.' : dec.refus ? '🚫 Hors limite : ' + (part ? 'tu peux livrer <b>' + dec.rest + '</b> bidon(s) seulement.' : 'rien ne peut être livré en plus.') : '⏳ Hors limite : tu peux livrer ' + (part ? '<b>' + dec.rest + '</b> bidon(s), ou ' : '') + 'demander une <b>validation</b> au patron / co-patron pour les ' + qte + '.'}</div>`}
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
      ${dec.etat === 'ok' ? `<button class="btn btn-gold" onclick="ctEnregistrer('ok')">Enregistrer l’appel</button>` : ''}
      ${part ? `<button class="btn btn-gold" onclick="ctEnregistrer('part')">Livrer ${dec.rest} bidon(s)</button>` : ''}
      ${val ? `<button class="btn ${part ? '' : 'btn-gold'}" onclick="ctEnregistrer('att')">Demander validation (${qte})</button>` : ''}</div>`;
}
/* Recherche dans la liste des employés (nom ou grade, sans accents). */
function ctEmpFiltre() {
  const c = ctOwner(window._ctAC), sel = $('#ctA_e'), q = String(($('#ctA_s') || {}).value || '');
  if (!c || !sel) return;
  const n = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), k = n(q).trim();
  const L = (c.emp || []).filter(e => !k || n(e.nom + ' ' + (e.grade || '')).includes(k));
  const cur = sel.value;
  sel.innerHTML = L.map(e => '<option value="' + e.id + '"' + (e.id === cur ? ' selected' : '') + '>' + esc(e.nom) + (e.grade ? ' · ' + esc(e.grade) : '') + '</option>').join('') + '<option value="__new"' + (!L.length ? ' selected' : '') + '>＋ Ajouter un employé' + (k && !L.length ? ' « ' + esc(q.trim()) + ' »' : '…') + '</option>';
  if (L.length && !L.some(e => e.id === cur)) sel.value = L[0].id;
  window._ctAE = sel.value === '__new' ? null : sel.value;
  ctApercu();
  if (sel.value === '__new' && k) { const i = $('#ctAN_nom'); if (i && !i.value) i.value = q.trim(); }
}
/* Employé ou grade manquant : on l’ajoute depuis l’appel, sans quitter l’écran. */
function ctEmpRapideHTML(c) {
  const mesure = c.formule === 'mesure', G = c.grades || [];
  return `<div class="panel" style="margin:0"><h3 style="font-size:1rem">＋ Nouvel employé de ${esc(c.nom)}</h3>
    <div class="lbl">Nom et prénom</div><input class="field" id="ctAN_nom" style="width:100%" placeholder="Nom et prénom" onkeydown="if(event.key==='Enter')ctEmpRapide()">
    ${mesure ? `<div class="lbl" style="margin-top:10px">Grade</div><select class="field" id="ctAN_g" style="width:100%" onchange="document.getElementById('ctAN_gn').style.display=this.value==='__new'?'':'none'"><option value="">— aucun —</option>${G.map(g => `<option>${esc(g.n)}</option>`).join('')}<option value="__new">＋ Nouveau grade…</option></select>
      <input class="field" id="ctAN_gn" style="width:100%;margin-top:6px;display:none" placeholder="Nom du nouveau grade (limites réglables dans Contrats)">` : ''}
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-gold" onclick="ctEmpRapide()">Ajouter et choisir</button></div></div>`;
}
function ctEmpRapide() {
  const c = ctOwner(window._ctAC); if (!c) return;
  const nom = String(($('#ctAN_nom') || {}).value || '').trim(); if (!nom) return toast('⚠️ Indique un nom');
  if ((c.emp || []).some(e => e.nom.toLowerCase() === nom.toLowerCase())) return toast('⚠️ Cet employé existe déjà dans ce contrat');
  let g = '';
  if (c.formule === 'mesure') {
    ctFill(c); const v = ($('#ctAN_g') || {}).value;
    if (v === '__new') { const n = String(($('#ctAN_gn') || {}).value || '').trim(); if (n) { const ex = c.grades.find(x => x.n.toLowerCase() === n.toLowerCase()); if (ex) g = ex.n; else { c.grades.push({ n, jour: '', sem: '' }); g = n; } } }
    else g = v || '';
  }
  const e = { id: ctUid(), nom, grade: g, jour: '', sem: '' }; c.emp = c.emp || []; c.emp.push(e); window._ctAE = e.id;
  const keep = ['ctA_q', 'ctA_d', 'ctA_h', 'ctA_l', 'ctA_n'].map(k => [k, ($('#' + k) || {}).value]);
  jlog('Contrats : « ' + nom + ' » ajouté à « ' + c.nom + ' »' + (g ? ' (grade ' + g + ')' : '')); ctSave(); contrats_();
  keep.forEach(([k, v]) => { const el = $('#' + k); if (el && v !== undefined) el.value = v; }); ctApercu(); toast('✅ ' + nom + ' ajouté');
}
function ctEnregistrer(mode) {
  const S_ = ctSaisie(); if (!S_ || !S_.e) return toast('⚠️ Choisis un employé');
  const { c, e, qte, date, heure } = S_; if (!(qte > 0) || !date) return toast('⚠️ Quantité et date requises');
  const P = ctP(c), cases = (P.criteres || []).filter(k => k.type === 'case' && k.txt), coches = [...document.querySelectorAll('.ctA_case')].filter(i => i.checked).length;
  if (coches < cases.length) return toast('⚠️ Coche toutes les cases obligatoires');
  const chk = ctVerifie(c, e, qte, date, heure), dec = ctDecision(chk, qte);
  let q = qte, st = 'ok';
  if (mode === 'att' && dec.refus) return toast('⚠️ Cet appel est refusé par le contrat');
  if (mode === 'part') q = dec.rest; else if (mode === 'att') st = 'att'; else if (dec.etat !== 'ok') return toast('⚠️ Cet appel dépasse une limite');
  if (!(q > 0)) return toast('⚠️ Rien à livrer');
  const motif = st === 'att' ? dec.viol.map(x => x.lib.split(' : ')[0]).join(' · ') : '';
  ctD().liv.push({ id: ctUid(), cid: c.id, emp: e.nom, qte: q, pu: ctPU(c), date, heure: heure || '', lieu: String(($('#ctA_l') || {}).value || '').trim(), note: String(($('#ctA_n') || {}).value || '').trim(), st, par: pdMoi(), motif });
  jlog('Contrats : appel ' + c.nom + ' · ' + e.nom + ' · ' + q + ' bidon(s)' + (st === 'att' ? ' (à valider)' : ''));
  ctSave(); contrats_(); toast(st === 'att' ? '⏳ Envoyé à la direction pour validation' : '✅ Appel enregistré' + (q < qte ? ' (' + q + ' sur ' + qte + ')' : ''));
}
function ctValider(i) { if (!pdPeutValider()) return toast('⚠️ Réservé au patron et au co-patron'); const l = ctD().liv[i]; if (!l) return; l.st = 'ok'; l.vpar = pdMoi(); jlog('Contrats : appel de ' + l.emp + ' validé'); ctSave(); contrats_(); toast('✅ Appel validé'); }
function ctRefuser(i) { if (!pdPeutValider()) return toast('⚠️ Réservé au patron et au co-patron'); const l = ctD().liv[i]; if (!l || !confirm('Refuser cet appel ? Il ne sera pas facturé.')) return; l.st = 'ref'; l.vpar = pdMoi(); jlog('Contrats : appel de ' + l.emp + ' refusé'); ctSave(); contrats_(); }

/* ---------- onglet Facturation (fin de semaine) ---------- */
function ctSemaines() {
  const s = new Set([pdLundi(ctAuj())]); ctD().liv.forEach(l => { if (l.date) s.add(pdLundi(l.date)); });
  return [...s].sort().reverse();
}
function ctFactCalc(c, lundi) {
  const L = ctD().liv.filter(l => l.cid === c.id && pdLundi(l.date) === lundi), ok = L.filter(l => l.st === 'ok'), att = L.filter(l => l.st === 'att');
  const par = {}; ok.forEach(l => { const p = par[l.emp] = par[l.emp] || { emp: l.emp, appels: 0, bidons: 0, mont: 0 }; p.appels++; p.bidons += nn(l.qte); p.mont += nn(l.qte) * nn(l.pu); });
  const lignes = Object.values(par).sort((a, b) => b.mont - a.mont);
  return { L, ok, att, lignes, bidons: lignes.reduce((a, x) => a + x.bidons, 0), mont: lignes.reduce((a, x) => a + x.mont, 0), appels: ok.length };
}
function ctFactureHTML() {
  const D = ctD(), sem = ctSemaines(); if (!sem.includes(CT_SEM)) CT_SEM = sem[0];
  const dim = ctPlus(CT_SEM, 6);
  const cartes = D.contrats.map(c => ({ c, f: ctFactCalc(c, CT_SEM) })).filter(x => x.f.L.length);
  const tot = cartes.reduce((a, x) => a + x.f.mont, 0), nb = cartes.reduce((a, x) => a + x.f.bidons, 0), attT = cartes.reduce((a, x) => a + x.f.att.length, 0);
  return `<div class="panel" style="margin-bottom:14px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Semaine du</b>
    <select class="field" onchange="CT_SEM=this.value;contrats_()">${sem.map(s => `<option value="${s}"${s === CT_SEM ? ' selected' : ''}>${ctFr(s)} → ${ctFr(ctPlus(s, 6))}</option>`).join('')}</select>
    <span class="ct-m">Facturation le dimanche ${ctFr(dim)}</span></div></div>
  <div class="grid g3" style="margin-bottom:14px"><div class="panel kpi"><div class="lbl">À facturer</div><div class="val" style="color:var(--green)">${fmt(Math.round(tot))} $</div><div class="delta">${cartes.length} entreprise(s)</div></div>
    <div class="panel kpi"><div class="lbl">Bidons livrés</div><div class="val">${fmt(nb)}</div></div>
    <div class="panel kpi"><div class="lbl">Appels à valider</div><div class="val" style="${attT ? 'color:#e8a020' : ''}">${attT}</div><div class="delta">non facturés tant que non validés</div></div></div>
  ${cartes.map(({ c, f }) => { const ech = ctPlus(dim, nn(ctP(c).echeance)), k = c.id + '|' + CT_SEM, s = D.fact[k] || {}; const stt = s.st === 'payee' ? '<span class="bt-pill ok">Payée</span>' : s.st === 'envoyee' ? '<span class="bt-pill g">Envoyée</span>' : '<span class="bt-pill">À préparer</span>';
    return `<div class="panel" style="margin-bottom:14px;overflow-x:auto"><h3>${esc(c.nom)} ${stt}</h3>
    <div class="grid g3" style="gap:8px;margin-bottom:10px"><div class="panel kpi" style="margin:0"><div class="lbl">Bidons</div><div class="val" style="font-size:22px">${fmt(f.bidons)}</div></div><div class="panel kpi" style="margin:0"><div class="lbl">Appels</div><div class="val" style="font-size:22px">${f.appels}</div></div><div class="panel kpi" style="margin:0"><div class="lbl">Montant</div><div class="val" style="font-size:22px;color:var(--green)">${fmt(Math.round(f.mont))} $</div></div></div>
    ${f.lignes.length ? `<table><thead><tr><th>Employé</th><th class="num">Appels</th><th class="num">Bidons</th><th class="num">Montant</th></tr></thead><tbody>${f.lignes.map(x => `<tr><td>${esc(x.emp)}</td><td class="num">${x.appels}</td><td class="num">${fmt(x.bidons)}</td><td class="num"><b>${fmt(Math.round(x.mont))} $</b></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="padding:8px">Rien de validé cette semaine</div>'}
    ${f.att.length ? `<div class="bt-note" style="margin:10px 0 0">⏳ ${f.att.length} appel(s) en attente de validation, non facturés.</div>` : ''}
    <div class="ct-m" style="margin-top:8px">Paiement avant le ${ctFr(ech)} · ${esc(ctPrixTxt(c))}</div>
    <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-sm btn-gold" onclick="ctCopier('${c.id}')">Copier le détail</button>
      <button class="btn btn-sm" onclick="ctFactSt('${k}','envoyee')">Marquer envoyée</button><button class="btn btn-sm" onclick="ctFactSt('${k}','payee')">Marquer payée</button>${s.st ? `<button class="btn btn-sm btn-ghost" onclick="ctFactSt('${k}','')">Remettre à préparer</button>` : ''}</div></div>`; }).join('') || '<div class="panel"><div class="empty">Aucun appel cette semaine</div></div>'}`;
}
function ctFactSt(k, st) { const D = ctD(); if (st) D.fact[k] = { st, le: ctAuj(), par: pdMoi() }; else delete D.fact[k]; ctSave(); contrats_(); }
function ctCopier(id) {
  const c = ctOwner(id); if (!c) return; const f = ctFactCalc(c, CT_SEM), ech = ctPlus(ctPlus(CT_SEM, 6), nn(ctP(c).echeance));
  const t = 'Facture Oil RoxWood · ' + c.nom + '\nSemaine du ' + ctFr(CT_SEM) + ' au ' + ctFr(ctPlus(CT_SEM, 6)) + '\n' + f.lignes.map(x => '- ' + x.emp + ' : ' + x.bidons + ' bidon(s) · ' + fmt(Math.round(x.mont)) + ' $').join('\n') + '\nTotal : ' + f.bidons + ' bidon(s) · ' + fmt(Math.round(f.mont)) + ' $\nÀ régler avant le ' + ctFr(ech);
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('📋 Détail copié'), () => { prompt('Copie le détail :', t); });
}

/* ---------- page ---------- */
function ctTabs() {
  const D = ctD(), att = D.liv.filter(l => l.st === 'att').length;
  return `<div class="bt-tabs">${CT_TABS.map(([k, l]) => `<button class="bt-tab${CT_TAB === k ? ' on' : ''}" onclick="CT_TAB='${k}';contrats_()">${l}${k === 'appels' && att && pdPeutValider() ? ` <span class="bt-pill g">${att}</span>` : ''}</button>`).join('')}</div>`;
}
function contrats_() {
  ctStyle(); const D = ctD();
  const corps = CT_TAB === 'fact' ? ctFactureHTML() : CT_TAB === 'contrats' ? ctContratsHTML() : CT_TAB === 'basique' ? ctBasiqueHTML() : ctAppelsHTML();
  $('#main').innerHTML = `<div class="topbar"><div><h2>Contrats entreprises</h2><div class="sub">${D.contrats.filter(c => c.actif).length} contrat(s) actif(s) · livraison de bidons à la demande, facturation en fin de semaine</div></div></div>${ctTabs()}${corps}`;
  if (CT_TAB === 'appels') ctApercu();
}
function contrats() { contrats_(); }

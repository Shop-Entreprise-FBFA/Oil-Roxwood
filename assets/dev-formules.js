/* ================== MODE DEV · calculs ==================
   Un petit langage « comme Excel », analysé puis évalué à la main : aucun eval, aucune
   fonction JavaScript n'est jamais construite à partir de ce que quelqu'un saisit.

     SI([Litres] > 10000 ; [Montant] * 5% ; 0)
     SOMME([Livraisons.Montant])        toute une colonne d'une liste
     SOMMESI([Livraisons.Montant] ; [Livraisons.Chauffeur] ; [Employé])

   Séparateur d'arguments : « ; ». La virgule sert de décimale. */
(function (global) {
  const OPS = ['<>', '<=', '>=', '=', '<', '>', '+', '-', '*', '/', '^', '&', '(', ')', ';', '×', '÷', '−'];

  function lexer(src) {
    const t = []; let i = 0; src = String(src || '');
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '[') {
        const f = src.indexOf(']', i);
        if (f < 0) throw new Error('Il manque un « ] »');
        t.push({ k: 'ref', v: src.slice(i + 1, f).trim() }); i = f + 1; continue;
      }
      if (c === '"' || c === '«') {
        const fin = c === '"' ? '"' : '»', f = src.indexOf(fin, i + 1);
        if (f < 0) throw new Error('Il manque la fin d’un texte entre guillemets');
        t.push({ k: 'txt', v: src.slice(i + 1, f).trim() }); i = f + 1; continue;
      }
      if (/[0-9]/.test(c)) {
        const m = /^[0-9]+([.,][0-9]+)?\s*%?/.exec(src.slice(i));
        let v = parseFloat(m[0].replace(',', '.'));
        if (m[0].endsWith('%')) v /= 100;
        t.push({ k: 'num', v }); i += m[0].length; continue;
      }
      if (/[A-Za-zÀ-ÿ_]/.test(c)) {
        const m = /^[A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ_0-9.]*/.exec(src.slice(i));
        t.push({ k: 'mot', v: m[0].toUpperCase() }); i += m[0].length; continue;
      }
      const op = OPS.find(o => src.startsWith(o, i));
      if (!op) throw new Error('Caractère inattendu : « ' + c + ' »');
      t.push({ k: 'op', v: op === '×' ? '*' : op === '÷' ? '/' : op === '−' ? '-' : op }); i += op.length;
    }
    return t;
  }

  const FONCTIONS = ['SI', 'ET', 'OU', 'NON', 'MIN', 'MAX', 'SOMME', 'MOYENNE', 'NB', 'SOMMESI', 'NBSI', 'ARRONDI', 'ENTIER', 'ABS', 'PLAFOND', 'PLANCHER'];

  function analyser(src) {
    const t = lexer(src); let p = 0;
    const vu = v => t[p] && t[p].k === 'op' && t[p].v === v;
    const prendre = v => { if (!vu(v)) throw new Error('Il manque « ' + v + ' »'); p++; };
    function comparaison() {
      let a = concat();
      while (t[p] && t[p].k === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(t[p].v)) { const o = t[p++].v; a = { k: 'bin', o, a, b: concat() }; }
      return a;
    }
    function concat() { let a = somme(); while (vu('&')) { p++; a = { k: 'bin', o: '&', a, b: somme() }; } return a; }
    function somme() { let a = produit(); while (vu('+') || vu('-')) { const o = t[p++].v; a = { k: 'bin', o, a, b: produit() }; } return a; }
    function produit() { let a = puissance(); while (vu('*') || vu('/')) { const o = t[p++].v; a = { k: 'bin', o, a, b: puissance() }; } return a; }
    function puissance() { let a = unaire(); while (vu('^')) { p++; a = { k: 'bin', o: '^', a, b: unaire() }; } return a; }
    function unaire() { if (vu('-')) { p++; return { k: 'neg', a: unaire() }; } if (vu('+')) { p++; return unaire(); } return atome(); }
    function atome() {
      const x = t[p];
      if (!x) throw new Error('La formule est incomplète');
      if (x.k === 'num' || x.k === 'txt') { p++; return { k: 'val', v: x.v }; }
      if (x.k === 'ref') { p++; return { k: 'ref', v: x.v }; }
      if (x.k === 'mot') {
        p++;
        if (x.v === 'VRAI') return { k: 'val', v: true };
        if (x.v === 'FAUX') return { k: 'val', v: false };
        if (!FONCTIONS.includes(x.v)) throw new Error('Fonction inconnue : ' + x.v + ' (les noms de données s’écrivent entre [crochets])');
        prendre('(');
        const args = [];
        if (!vu(')')) { args.push(comparaison()); while (vu(';')) { p++; args.push(comparaison()); } }
        prendre(')');
        return { k: 'fn', n: x.v, args };
      }
      if (x.v === '(') { p++; const e = comparaison(); prendre(')'); return e; }
      throw new Error('« ' + x.v + ' » n’est pas à sa place');
    }
    if (!t.length) throw new Error('Formule vide');
    const arbre = comparaison();
    if (p < t.length) throw new Error('Il y a quelque chose en trop après « ' + (t[p - 1].v) + ' » (arguments séparés par « ; »)');
    return arbre;
  }

  const nombre = v => {
    if (Array.isArray(v)) return v.reduce((s, x) => s + nombre(x), 0);
    if (typeof v === 'boolean') return v ? 1 : 0;
    const n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.'));
    return isFinite(n) ? n : 0;
  };
  const aplatir = l => l.reduce((r, v) => r.concat(Array.isArray(v) ? v : [v]), []);
  const egal = (a, b) => (typeof a === 'number' || typeof b === 'number') ? nombre(a) === nombre(b) : String(a == null ? '' : a).trim().toLowerCase() === String(b == null ? '' : b).trim().toLowerCase();

  function evaluer(n, ref) {
    switch (n.k) {
      case 'val': return n.v;
      case 'ref': return ref(n.v);
      case 'neg': return -nombre(evaluer(n.a, ref));
      case 'bin': {
        const a = evaluer(n.a, ref), b = evaluer(n.b, ref);
        switch (n.o) {
          case '+': return nombre(a) + nombre(b);
          case '-': return nombre(a) - nombre(b);
          case '*': return nombre(a) * nombre(b);
          case '/': return nombre(b) ? nombre(a) / nombre(b) : 0;
          case '^': return Math.pow(nombre(a), nombre(b));
          case '&': return String(a == null ? '' : a) + String(b == null ? '' : b);
          case '=': return egal(a, b);
          case '<>': return !egal(a, b);
          case '<': return nombre(a) < nombre(b);
          case '>': return nombre(a) > nombre(b);
          case '<=': return nombre(a) <= nombre(b);
          case '>=': return nombre(a) >= nombre(b);
        }
        return 0;
      }
      case 'fn': {
        const ev = i => n.args[i] ? evaluer(n.args[i], ref) : 0;
        const tous = () => aplatir(n.args.map(a => evaluer(a, ref)));
        switch (n.n) {
          case 'SI': return nombre(ev(0)) ? ev(1) : ev(2);
          case 'ET': return tous().every(x => nombre(x));
          case 'OU': return tous().some(x => nombre(x));
          case 'NON': return !nombre(ev(0));
          case 'MIN': { const l = tous(); return l.length ? Math.min(...l.map(nombre)) : 0; }
          case 'MAX': { const l = tous(); return l.length ? Math.max(...l.map(nombre)) : 0; }
          case 'SOMME': return tous().reduce((s, x) => s + nombre(x), 0);
          case 'MOYENNE': { const l = tous(); return l.length ? l.reduce((s, x) => s + nombre(x), 0) / l.length : 0; }
          case 'NB': return tous().filter(x => x !== '' && x != null).length;
          case 'SOMMESI': { const v = [].concat(ev(0)), c = [].concat(ev(1)), q = ev(2); return v.reduce((s, x, i) => s + (egal(c[i], q) ? nombre(x) : 0), 0); }
          case 'NBSI': { const q = ev(1); return [].concat(ev(0)).filter(x => egal(x, q)).length; }
          case 'ARRONDI': { const f = Math.pow(10, nombre(ev(1))); return Math.round(nombre(ev(0)) * f) / f; }
          case 'ENTIER': return Math.floor(nombre(ev(0)));
          case 'ABS': return Math.abs(nombre(ev(0)));
          case 'PLAFOND': return Math.min(nombre(ev(0)), nombre(ev(1)));
          case 'PLANCHER': return Math.max(nombre(ev(0)), nombre(ev(1)));
        }
      }
    }
    return 0;
  }

  const CACHE = new Map();
  /* calculer(formule, ref) → { ok, v, err }. `ref(nom)` donne la valeur d'un [nom], et lève une erreur s'il n'existe pas. */
  function calculer(src, ref) {
    try {
      let a = CACHE.get(src);
      if (!a) { a = analyser(src); if (CACHE.size > 500) CACHE.clear(); CACHE.set(src, a); }
      return { ok: true, v: evaluer(a, ref) };
    } catch (e) { return { ok: false, v: 0, err: String(e && e.message || e) }; }
  }

  global.DevFormules = { calculer, analyser, nombre, FONCTIONS };
  if (typeof module !== 'undefined') module.exports = global.DevFormules;
})(typeof window !== 'undefined' ? window : globalThis);

/* Mode DEV · pages publiques : applique l'annonce, la couleur et les textes réglés par la direction.
   Ne lit que la partie « public » de la version EN LIGNE. Sans réglage, la page ne change pas. */
(function () {
  if (/[?&]sansdev/.test(location.search)) return;
  fetch('data/etat.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    var p = d && d.dev && d.dev.cfg && d.dev.cfg.public; if (!p) return;
    var a = String(p.accent || '');
    if (/^#[0-9a-f]{6}$/i.test(a)) {
      var s = document.createElement('style');
      s.textContent = ':root{--gold:' + a + ';--gold2:' + a + ';--accent:' + a + '}.btn{background:' + a + '}';
      document.head.appendChild(s);
    }
    if (p.annonce) {
      var b = document.createElement('div');
      b.textContent = p.annonce;
      b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99;padding:11px 14px;text-align:center;font:700 15px system-ui,sans-serif;color:#1a1005;background:' + (/^#[0-9a-f]{6}$/i.test(a) ? a : '#E8A020');
      document.body.appendChild(b);
    }
    var t = p.textes || {}; if (!Object.keys(t).length) return;
    function remplacer() {
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), l = [];
      while (w.nextNode()) l.push(w.currentNode);
      l.forEach(function (n) {
        if (/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) return;
        var k = n.nodeValue.trim();
        if (k && Object.prototype.hasOwnProperty.call(t, k) && t[k] !== k) n.nodeValue = n.nodeValue.replace(k, t[k]);
      });
    }
    var obs = new MutationObserver(function () { obs.disconnect(); remplacer(); obs.observe(document.body, { childList: true, subtree: true }); });
    remplacer(); obs.observe(document.body, { childList: true, subtree: true });
  }).catch(function () {});
})();

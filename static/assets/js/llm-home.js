/* Local Legends Map: home page search and "coming soon" notes. No dependencies.
 * The search index (/assets/search-index.json) is written by build.cjs from the site's own data,
 * so new states, legends and events show up here with no code change. Loaded on first use. */
(function () {
  'use strict';
  var HINTS = {
    place: 'Try a state, a town like Utica, or a region.',
    craving: 'Try a food: wings, spiedies, sponge candy, riggies.',
    whatson: 'Try a festival or a town: chowder, cider, Saratoga.'
  };
  var PH = {
    place: 'Where are you headed? Try Buffalo, or tomato pie',
    craving: 'What are you craving? Try spiedies',
    whatson: "What's on? Try chowder, or Saratoga"
  };
  var FEEDBACK = 'https://form.jotform.com/262875227348063';
  var idx = null, loading = null;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function load() {
    if (idx) return Promise.resolve(idx);
    if (!loading) loading = fetch('/assets/search-index.json').then(function (r) { return r.json(); }).then(function (j) { idx = j; return j; });
    return loading;
  }

  /* toast for features that are not switched on yet (no dead buttons) */
  var toastEl;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      toastEl.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:min(520px,calc(100vw - 32px));background:#16211B;color:#F6F1E7;font:500 15px/1.45 Inter,sans-serif;padding:14px 18px;border-radius:14px;box-shadow:0 12px 32px rgba(22,33,27,.25);z-index:50';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastEl._t); toastEl._t = setTimeout(function () { toastEl.hidden = true; }, 4200);
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-soon]');
    if (!el) return;
    e.preventDefault();
    toast(el.getAttribute('data-soon'));
    if (el.getAttribute('href') === '#plate') {
      var p = document.getElementById('plate');
      if (p) p.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  });

  /* Share: the phone's share sheet where there is one, otherwise copy the link */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-share]');
    if (!b) return;
    e.preventDefault();
    var data = { title: document.title, url: location.href.split('#')[0] };
    if (navigator.share) { navigator.share(data).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(data.url).then(function () { toast('Link copied. Paste it anywhere to share this legend.'); }, function () { toast(data.url); });
    else toast(data.url);
  });

  function init() {
    var f = document.getElementById('llmSearch');
    if (!f) return;
    var inp = document.getElementById('q'), msgEl = document.getElementById('llmMsg'), mode = 'place';
    var msg = { set textContent(v) { msgEl.hidden = !v; msgEl.textContent = v; }, set innerHTML(v) { msgEl.hidden = !v; msgEl.innerHTML = v; } };
    var btns = f.querySelectorAll('[data-mode]');
    var ON = { background: '#16211B', color: '#fff' }, OFF = { background: 'transparent', color: '#16211B' };
    function paint() {
      btns.forEach(function (b) {
        var on = b.getAttribute('data-mode') === mode, st = on ? ON : OFF;
        b.setAttribute('aria-pressed', String(on)); b.style.background = st.background; b.style.color = st.color;
      });
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () { mode = b.getAttribute('data-mode'); paint(); inp.placeholder = PH[mode]; msg.textContent = HINTS[mode]; inp.focus(); load(); });
    });
    inp.addEventListener('focus', load, { once: true });
    function list(items) {
      return '<span>Pick one:</span> ' + items.slice(0, 5).map(function (x) { return '<a href="' + esc(x[0]) + '">' + esc(x[1]) + '</a>'; }).join(' · ');
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var raw = inp.value.trim(), q = raw.toLowerCase();
      if (!q) { msg.textContent = HINTS[mode]; return; }
      load().then(function (I) {
        var hits;
        if (mode === 'place') {
          var st = I.states.find(function (x) { return x[0].toLowerCase() === q || x[1] === q; }) ||
                   I.states.find(function (x) { return q.length > 2 && x[0].toLowerCase().indexOf(q) === 0; });
          if (st) { location.href = st[2]; return; }
          var qq = q.replace(/,?\s*(ny|new york)$/, '').trim();
          var rg = I.regions.find(function (x) { return x[0].toLowerCase().indexOf(qq) >= 0 || x[1].toLowerCase() === qq; });
          if (rg) { location.href = rg[2]; return; }
          var tw = I.towns.find(function (x) { return x[0].toLowerCase() === qq; }) || I.towns.find(function (x) { return x[0].toLowerCase().indexOf(qq) === 0; });
          if (tw) { location.href = tw[1]; return; }
        }
        if (mode === 'craving' || mode === 'place') {
          hits = I.dishes.filter(function (d) { return (d[0] + ' ' + d[1]).toLowerCase().indexOf(q) >= 0; }).map(function (d) { return [d[3], d[0] + ' (' + d[2] + ')']; });
          if (hits.length === 1) { location.href = hits[0][0]; return; }
          if (hits.length) { msg.innerHTML = list(hits); return; }
        }
        if (mode === 'whatson') {
          hits = I.events.filter(function (ev) { return (ev[0] + ' ' + ev[1] + ' ' + ev[2] + ' ' + ev[3]).toLowerCase().indexOf(q) >= 0; }).map(function (ev) { return [ev[5], ev[0] + ' (' + ev[4] + ')']; });
          if (hits.length === 1) { location.href = hits[0][0]; return; }
          if (hits.length) { msg.innerHTML = list(hits); return; }
        }
        msg.innerHTML = 'No match for “' + esc(raw) + '” yet. Try a state on the map below, or <a href="' + FEEDBACK + '" target="_blank" rel="noopener">tell us what we\'re missing</a>.';
      }).catch(function () { msg.textContent = 'Search is taking a moment. Please try again.'; });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

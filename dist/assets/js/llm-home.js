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
    if (window.CALM_UI) return; /* older pages have their own 'coming soon' notes */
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

/* National map hover cards (Dec 14, 2026): hover, focus or tap a state to see a feature photo and its legends.
 * Data: /assets/state-cards.json, written by build.cjs from data/states/*.json. Phones: first tap opens the card,
 * a second tap on the same state opens the state page. */
(function () {
  'use strict';
  var NOMINATE = 'https://form.jotform.com/263068716224054';
  var cards = null, box = null, current = null, hideT = null, switchT = null;
  var noHover = matchMedia('(hover: none)');
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function abbrOf(a) { var m = (a.getAttribute('href') || '').match(/^\/([a-z]{2})\/$/); return m ? m[1] : null; }
  function load() { if (!cards) cards = fetch('/assets/state-cards.json').then(function (r) { return r.json(); }); return cards; }
  function html(c) {
    if (c.live) {
      var ph = c.photo ? '<figure class="sc-photo"><img src="' + esc(c.photo.src) + '"' + (c.photo.src2x ? ' srcset="' + esc(c.photo.src) + ' 1x, ' + esc(c.photo.src2x) + ' 2x"' : '') +
        ' alt="' + esc(c.photo.alt) + '" width="480" height="360"><figcaption>' + esc(c.photo.credit) + '</figcaption></figure>' : '';
      return ph + '<p class="sc-kick">' + esc(c.count) + ' local legends</p><p class="sc-title">' + esc(c.name) + '</p><ul class="sc-list">' +
        c.legends.map(function (l) { return '<li><a href="' + esc(l.href) + '">' + esc(l.name) + '</a></li>'; }).join('') +
        '</ul><a class="sc-go" href="' + esc(c.href) + '">Explore ' + esc(c.name) + ' →</a>';
    }
    return '<p class="sc-kick">Coming soon</p><p class="sc-title">' + esc(c.name) + '</p><p class="sc-text">We\'re mapping ' + esc(c.name) +
      '\'s local legends now. Know one we can\'t miss?</p><a class="sc-go" href="' + NOMINATE + '" target="_blank" rel="noopener">Nominate a legend →</a>' +
      '<a class="sc-more" href="' + esc(c.href) + '">See the ' + esc(c.name) + ' page</a>';
  }
  function place(a, map) {
    if (matchMedia('(max-width: 760px)').matches) { box.style.left = box.style.top = ''; return; }
    var m = map.getBoundingClientRect(), r = a.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
    var left = r.right - m.left + 16;
    if (left + w > m.width) left = r.left - m.left - w - 16;
    if (left < 0) left = Math.max(0, Math.min(m.width - w, r.left - m.left + r.width / 2 - w / 2));
    var top = r.top - m.top + r.height / 2 - h / 2;
    top = Math.max(0, Math.min(m.height - h, top));
    box.style.left = left + 'px'; box.style.top = top + 'px';
  }
  function show(a) {
    var ab = abbrOf(a), map = a.closest('.llm-usmap');
    if (!ab || !map) return;
    clearTimeout(hideT);
    load().then(function (all) {
      var c = all[ab]; if (!c) return;
      if (!box) { box = document.createElement('div'); box.className = 'state-card'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite');
        box.addEventListener('mouseenter', function () { clearTimeout(hideT); clearTimeout(switchT); }); box.addEventListener('mouseleave', hideSoon); }
      var narrow = matchMedia('(max-width: 760px)').matches;
      if (narrow) { if (box.previousElementSibling !== map) map.insertAdjacentElement('afterend', box); } /* phones: below the map, clear of Jaboop */
      else if (box.parentNode !== map) map.appendChild(box);
      if (current !== ab) { box.innerHTML = html(c); box.setAttribute('aria-label', c.name); current = ab; }
      box.hidden = false; box.classList.toggle('is-live', !!c.live);
      place(a, map);
      var img = box.querySelector('img'); if (img && !img.complete) img.onload = function () { place(a, map); };
    });
  }
  function hideSoon() { clearTimeout(hideT); hideT = setTimeout(function () { if (box) { box.hidden = true; current = null; } }, 450); }
  /* hover intent: when a card is already open, switch states only after the pointer rests, so people can travel to the card */
  document.addEventListener('mouseover', function (e) {
    if (noHover.matches) return;
    var a = e.target.closest && e.target.closest('.llm-us-states a'); if (!a) return;
    clearTimeout(switchT);
    if (!box || box.hidden) show(a); else if (current !== abbrOf(a)) switchT = setTimeout(function () { show(a); }, 260); else clearTimeout(hideT);
  });
  document.addEventListener('mouseout', function (e) {
    if (noHover.matches) return;
    var a = e.target.closest && e.target.closest('.llm-us-states a'); if (a && !(e.relatedTarget && a.contains(e.relatedTarget))) hideSoon();
  });
  document.addEventListener('focusin', function (e) { var a = e.target.closest && e.target.closest('.llm-us-states a'); if (a) show(a); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.llm-us-states a');
    if (a && noHover.matches && current !== abbrOf(a)) { e.preventDefault(); show(a); return; }
    if (box && !box.hidden && !box.contains(e.target) && !a && noHover.matches) { box.hidden = true; current = null; }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box && !box.hidden) { box.hidden = true; current = null; } });
})();


/* Site shell (Dec 14, 2026): phone menu and the search panel on every page.
 * Results come from /assets/search-index.json (built from site data), shown as you type. */
(function () {
  'use strict';
  var head = document.getElementById('llmHead'); if (!head) return;
  var FEEDBACK = 'https://form.jotform.com/262875227348063';
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var nav = document.getElementById('llmNav'), menuBtn = head.querySelector('.llm-menubtn');
  if (menuBtn) menuBtn.addEventListener('click', function () { var open = nav.classList.toggle('is-open'); menuBtn.setAttribute('aria-expanded', String(open)); });
  var panel = document.getElementById('llmSearchPanel'), openBtn = head.querySelector('[data-open-search]');
  var input = document.getElementById('llmQ'), list = panel.querySelector('.llm-results'), mode = 'place', idx = null;
  function load() { if (!idx) idx = fetch('/assets/search-index.json').then(function (r) { return r.json(); }); return idx; }
  function setOpen(on) {
    panel.hidden = !on; openBtn.setAttribute('aria-expanded', String(on));
    if (on) { load(); setTimeout(function () { input.focus(); }, 0); } else { openBtn.focus(); }
  }
  openBtn.addEventListener('click', function () { setOpen(panel.hidden); });
  panel.querySelector('[data-close-search]').addEventListener('click', function () { setOpen(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) setOpen(false); });
  panel.querySelectorAll('[data-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      mode = b.getAttribute('data-mode');
      panel.querySelectorAll('[data-mode]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      input.placeholder = { place: 'A state, a town or a region', craving: 'A food: wings, spiedies, sponge candy', whatson: 'A festival, an event or a town' }[mode];
      run(); input.focus();
    });
  });
  function find(I, q) {
    var out = [], has = function (t) { return String(t).toLowerCase().indexOf(q) >= 0; };
    if (mode === 'place') {
      I.states.forEach(function (x) { if (has(x[0]) || x[1] === q) out.push([x[2], x[0], 'State']); });
      I.regions.forEach(function (x) { if (has(x[0]) || has(x[1])) out.push([x[2], x[0], 'Region']); });
      var seen = {}; I.towns.forEach(function (x) { if (has(x[0]) && !seen[x[0]]) { seen[x[0]] = 1; out.push([x[1], x[0], 'Town']); } });
    }
    var word = new RegExp('\\b' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (mode !== 'whatson') I.dishes.forEach(function (d) { if (has(d[0]) || (mode === 'craving' && word.test(d[1].toLowerCase()))) out.push([d[3], d[0], d[2]]); });
    if (mode === 'whatson') I.events.forEach(function (ev) { if (has(ev[0]) || has(ev[1]) || has(ev[3])) out.push([ev[5], ev[0], ev[4]]); });
    return out.slice(0, 8);
  }
  function run() {
    var q = input.value.trim().toLowerCase();
    if (q.length < 2) { list.innerHTML = ''; return; }
    load().then(function (I) {
      var r = find(I, q);
      list.innerHTML = r.length ? r.map(function (x) { return '<li><a href="' + esc(x[0]) + '"><span>' + esc(x[1]) + '</span><small>' + esc(x[2]) + '</small></a></li>'; }).join('')
        : '<li class="llm-none">No match for “' + esc(input.value.trim()) + '” yet. Try another tab, or <a href="' + FEEDBACK + '" target="_blank" rel="noopener">tell us what we\'re missing</a>.</li>';
    });
  }
  input.addEventListener('input', run);
  panel.querySelector('[data-search-form]').addEventListener('submit', function (e) { e.preventDefault(); var a = list.querySelector('a[href]'); if (a) location.href = a.href; });
})();

/* Local Legends Map: map components. No dependencies, no build step.
 *
 *   <div class="llm-usmap" data-states="/assets/maps/us/us-states.json"
 *        data-pins="/assets/maps/us/us-pins.json"
 *        data-terrain="/assets/maps/us/us-terrain.webp"
 *        data-overlay="/assets/maps/us/us-overlay.svg"></div>
 *
 *   <div class="llm-smap" data-config="/assets/maps/ny/ny-map.json"></div>
 *
 * Pins and regions come from JSON, so new legends and new states are data
 * changes only. Design approved Dec 9, 2026.
 */
(function () {
  'use strict';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var ICONS = {
    wing: '<path d="M15.5 3.5a5.5 5.5 0 0 1 3.6 9.6l-3.4 2.6-3.8-3.8 2.6-3.4a5.5 5.5 0 0 1 1-5z"/><path d="M11.9 12l-5.2 5.2"/><path d="M6.7 17.2a1.7 1.7 0 1 0-1.9 2.6 1.7 1.7 0 1 0 2.6-1.9"/>',
    pizza: '<path d="M3.5 6Q12 1.5 20.5 6L12 21.5z"/><path d="M5.2 9.2Q12 5.6 18.8 9.2"/><circle cx="10.5" cy="11.5" r="1.2"/><circle cx="13.8" cy="14" r="1"/>',
    square: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M3.5 9h17"/><circle cx="9" cy="13.5" r="1.3"/><circle cx="15" cy="13" r="1.3"/>',
    sandwich: '<path d="M3 12.5c0-3 4-5 9-5s9 2 9 5v1H3z"/><path d="M3 16h18"/><path d="M4 16c0 2 3 3.5 8 3.5s8-1.5 8-3.5"/>',
    bowl: '<path d="M3 11h18a9 7.5 0 0 1-18 0z"/><path d="M9.5 7.5q1.2-2 0-4"/><path d="M14.5 7.5q1.2-2 0-4"/>',
    fish: '<path d="M2.5 12c4-5 10.5-5 14.5 0-4 5-10.5 5-14.5 0z"/><path d="M17 12l4.5-3.5v7z"/><circle cx="7" cy="11" r=".9"/>',
    flame: '<path d="M12 2.5c3 4 6.5 6.5 6.5 11a6.5 6.5 0 0 1-13 0c0-3 2-4.5 3-6.5 0 2 1 3.5 2.2 3.5 0-3-.2-5.5 1.3-8z"/>',
    chile: '<path d="M7 8.5c4 0 6.5 3 8.5 7s4 5 6 5.5c-6.5 1-12.5-2-14.5-6.5S4.5 8.5 7 8.5z"/><path d="M7 8.5c0-2.2 1.3-3.6 3.5-4.2"/>',
    plate: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/>',
    hotdog: '<path d="M4 14.5a3 3 0 0 1 3-3h10a3 3 0 0 1 0 6H7a3 3 0 0 1-3-3z"/><path d="M3.5 12.5c3-3 14-3 17 0"/><path d="M7 14.5c1-1 2 1 3 0s2 1 3 0 2 1 3 0"/>',
    cheese: '<path d="M3 17v-6l13-6 5 6v6z"/><path d="M3 11h18"/><circle cx="9" cy="14.5" r="1.2"/><circle cx="15" cy="14" r=".9"/>',
    glass: '<path d="M7.5 3h9l-.6 5.5a3.9 3.9 0 0 1-7.8 0z"/><path d="M12 12.5V20"/><path d="M8.5 20.5h7"/>',
    donut: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M8 7.5l.8.6M15.5 8l.6-.8M16.8 13.5l.8.3M7 14.5l-.8.4"/>'
  };

  function injectIcons() {
    if (document.getElementById('llm-icons')) return;
    var html = '<svg id="llm-icons" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>';
    Object.keys(ICONS).forEach(function (k) {
      html += '<symbol id="llm-i-' + k + '" viewBox="0 0 24 24" fill="none" stroke="#16211B" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[k] + '</symbol>';
    });
    document.body.insertAdjacentHTML('afterbegin', html + '</defs></svg>');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function getJSON(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }
  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  /* One pin: teardrop + food icon + label pill. side: r (default), l, u */
  function pinHTML(p, delay, scale) {
    var icon = ICONS[p.icon] ? p.icon : 'plate';
    var side = p.side === 'l' ? ' llm-pin--l' : p.side === 'u' ? ' llm-pin--u' : '';
    var tag = p.href ? 'a' : 'div';
    var attrs = p.href ? ' href="' + esc(p.href) + '"' : '';
    var st = 'left:' + p.x + '%;top:' + p.y + '%';
    var inner = scale && scale !== 1 ? ' style="transform:scale(' + (1 / scale).toFixed(4) + ')"' : '';
    var d = REDUCED ? '' : ' style="animation-delay:' + delay.toFixed(2) + 's"';
    return '<' + tag + ' class="llm-pin' + side + '"' + attrs + ' style="' + st + '" aria-label="' + esc(p.dish + ', ' + p.town) + '">' +
      '<span class="llm-pin-inner"' + inner + '>' +
      '<span class="llm-mk"' + d + '><svg viewBox="0 0 30 40" aria-hidden="true">' +
      '<path d="M15 39C15 39 2 24.5 2 15a13 13 0 1 1 26 0c0 9.5-13 24-13 24z" fill="#D9560F" stroke="#fff" stroke-width="2"/>' +
      '<circle cx="15" cy="15" r="10" fill="#FFF8EC"/>' +
      '<use href="#llm-i-' + icon + '" x="8.5" y="8.5" width="13" height="13"/></svg></span>' +
      '<span class="llm-lbl"' + (REDUCED ? '' : ' style="animation-delay:' + (delay + 0.3).toFixed(2) + 's"') + '><b>' + esc(p.dish) + '</b><span class="llm-town">' + esc(p.town) + '</span></span>' +
      '</span></' + tag + '>';
  }

  /* Tilt + parallax on a stage element */
  function addTilt(area, stage, base) {
    base = base == null ? 7 : base;
    if (REDUCED) { stage.style.transform = 'none'; return; }
    var raf = null;
    area.addEventListener('mousemove', function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = null;
        var r = area.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        stage.style.transform = 'rotateX(' + (base - y * 6).toFixed(2) + 'deg) rotateY(' + (x * 7).toFixed(2) + 'deg)';
      });
    });
    area.addEventListener('mouseleave', function () { stage.style.transform = 'rotateX(' + base + 'deg)'; });
  }

  /* ---------- National map ---------- */
  function initUS(root) {
    var canvas = root.querySelector('.llm-map-canvas') || el('div', 'llm-map-canvas', root);
    var tilt = el('div', 'llm-map-tilt', canvas);
    var stage = el('div', 'llm-map-stage', tilt);
    var img = el('img', 'llm-map-terrain', stage);
    img.src = root.dataset.terrain;
    img.alt = root.dataset.alt || 'Map of the United States with local legendary foods pinned';
    Promise.all([getJSON(root.dataset.states), getJSON(root.dataset.pins)]).then(function (res) {
      var data = res[0], pins = res[1].pins || [];
      var f = data.frame || [975, 610];
      var svg = '<svg class="llm-map-layer llm-us-states" viewBox="0 0 ' + f[0] + ' ' + f[1] + '">';
      data.states.forEach(function (s) {
        svg += '<a href="' + esc(s.href) + '" aria-label="' + esc(s.name) + '"><path d="' + s.d + '"/></a>';
      });
      stage.insertAdjacentHTML('beforeend', svg + '</svg>');
      var ov = el('img', 'llm-map-layer llm-noevents', stage);
      ov.src = root.dataset.overlay; ov.alt = ''; ov.setAttribute('aria-hidden', 'true');
      var layer = el('div', 'llm-pins', stage);
      layer.innerHTML = pins.map(function (p, i) { return pinHTML(p, 0.25 + i * 0.09, 1); }).join('');
      addTilt(tilt, stage, 7);
    }).catch(function (e) { console.error('[llm-maps]', e); });
  }

  /* ---------- State map ---------- */
  function initState(root) {
    getJSON(root.dataset.config).then(function (cfg) { buildState(root, cfg); })
      .catch(function (e) { console.error('[llm-maps]', e); });
  }

  function buildState(root, cfg) {
    var W = cfg.frame[0], H = cfg.frame[1];
    var byId = {};
    cfg.regions.forEach(function (r) { byId[r.id] = r; });

    var tilt = el('div', 'llm-map-tilt', root);
    var stage = el('div', 'llm-map-stage', tilt);
    var frame = el('div', 'llm-smap-frame', stage);
    var zoom = el('div', 'llm-smap-zoom', frame);
    var img = el('img', 'llm-map-terrain', zoom);
    img.src = cfg.terrain;
    img.alt = 'Terrain map of ' + cfg.state + ' divided into ' + cfg.regions.length + ' food regions, each labeled with its signature dish';

    var regions = '<svg class="llm-map-layer llm-regions" viewBox="0 0 ' + W + ' ' + H + '">';
    cfg.regions.forEach(function (r) {
      regions += '<a data-id="' + esc(r.id) + '" tabindex="0" role="button" aria-label="' + esc(r.name + ', known for ' + r.dish) + '"><path d="' + r.d + '" fill="' + esc(r.color) + '"/></a>';
    });
    zoom.insertAdjacentHTML('beforeend', regions + '</svg>');
    var ov = el('img', 'llm-map-layer llm-noevents', zoom);
    ov.src = cfg.overlay; ov.alt = ''; ov.setAttribute('aria-hidden', 'true');

    var lab = '<svg class="llm-map-layer llm-labels" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">';
    (cfg.extraLines || []).forEach(function (l) {
      var mx = (l.x1 + l.x2) / 2;
      lab += '<line x1="' + l.x1 + '" y1="' + l.y1 + '" x2="' + l.x2 + '" y2="' + l.y2 + '" stroke="#16211B" stroke-width="1.8" stroke-dasharray="7 6" stroke-linecap="round"/>';
      if (l.left) lab += '<text x="' + (l.x2 - 9) + '" y="' + l.labelY + '" text-anchor="end" class="llm-line-lbl">' + esc(l.left) + '</text>';
      if (l.right) lab += '<text x="' + (l.x2 + 9) + '" y="' + l.labelY + '" class="llm-line-lbl">' + esc(l.right) + '</text>';
      if (l.caption) lab += '<text x="' + l.x2 + '" y="' + (l.labelY + 21) + '" text-anchor="middle" class="llm-line-cap">' + esc(l.caption) + '</text>';
      void mx;
    });
    cfg.regions.forEach(function (r) {
      lab += '<text x="' + r.labelX + '" y="' + r.labelY + '" text-anchor="middle"><tspan class="llm-dish">' + esc(r.dish.toUpperCase()) +
        '</tspan><tspan class="llm-rname" x="' + r.labelX + '" dy="17">' + esc(r.name.toUpperCase()) + '</tspan></text>';
    });
    zoom.insertAdjacentHTML('beforeend', lab + '</svg>');
    var pinLayer = el('div', 'llm-pins', zoom);

    var card = el('div', 'llm-card', frame); card.hidden = true;
    card.setAttribute('aria-live', 'polite');
    var out = el('button', 'llm-zoomout', frame); out.type = 'button'; out.hidden = true;
    out.setAttribute('aria-label', 'Zoom out to all of ' + cfg.state);
    out.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/></svg>Zoom out';

    var current = null;
    var regionSvg = zoom.querySelector('.llm-regions');

    function select(id) {
      var r = byId[id];
      if (!r) return reset();
      current = id;
      root.classList.add('is-zoomed');
      regionSvg.querySelectorAll('a').forEach(function (a) { a.classList.toggle('is-current', a.dataset.id === id); });
      var z = r.zoom;
      /* keep the zoomed view inside the map so no blank edge shows */
      var lim = -(z.scale - 1) * 100, cl = function (v) { return Math.min(0, Math.max(lim, v)); };
      zoom.style.transform = 'translate(' + cl(z.tx) + '%,' + cl(z.ty) + '%) scale(' + z.scale + ')';
      pinLayer.innerHTML = (r.pins || []).map(function (p, i) { return pinHTML(p, 0.5 + i * 0.12, z.scale); }).join('');
      var photo = r.photo
        ? '<img class="llm-card-photo" src="' + esc(r.photo) + '" alt="' + esc(r.dish + ' in the ' + r.name) + '">'
        : '<div class="llm-card-photo llm-card-photo--empty" style="background:' + esc(r.color) + '">' + esc(r.dish) + '</div>';
      card.innerHTML = photo +
        (r.photo && r.photoCredit ? '<p class="llm-card-credit">Photo: ' + esc(r.photoCredit) + '</p>' : '') +
        '<div class="llm-card-body"><button type="button" class="llm-card-back">← All of ' + esc(cfg.state) + '</button>' +
        '<p class="llm-card-kicker">Known for</p><p class="llm-card-dish">' + esc(r.dish) + '</p>' +
        '<p class="llm-card-name">' + esc(r.name) + '</p>' +
        '<p class="llm-card-counties">Counties: ' + esc((r.counties || []).join(', ')) + '</p>' +
        (r.href ? '<a class="llm-card-link" href="' + esc(r.href) + '">Open the region guide →</a>' : '') + '</div>';
      card.hidden = false; out.hidden = false;
      card.querySelector('.llm-card-back').addEventListener('click', reset);
    }
    function reset() {
      current = null;
      root.classList.remove('is-zoomed');
      regionSvg.querySelectorAll('a.is-current').forEach(function (a) { a.classList.remove('is-current'); });
      zoom.style.transform = '';
      pinLayer.innerHTML = '';
      card.hidden = true; out.hidden = true;
    }
    /* region pages: the map opens on one region; tapping a neighbor goes to its page */
    var regionMode = root.dataset.region && byId[root.dataset.region] ? root.dataset.region : null;
    function toggle(id) {
      if (regionMode) { var t = byId[id]; if (id !== regionMode && t && t.href) location.href = t.href; return; }
      if (current === id) reset(); else select(id);
    }

    regionSvg.addEventListener('click', function (e) {
      var a = e.target.closest('a[data-id]');
      if (a) toggle(a.dataset.id); else if (current && !regionMode) reset();
    });
    regionSvg.addEventListener('keydown', function (e) {
      var a = e.target.closest('a[data-id]');
      if (a && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(a.dataset.id); }
    });
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && current && !regionMode) reset(); });
    out.addEventListener('click', reset);
    if (regionMode) {
      root.classList.add('llm-smap--region');
      zoom.style.transition = 'none';
      select(regionMode);
      card.hidden = true;
      void zoom.offsetWidth; zoom.style.transition = '';
      var back = document.createElement('a');
      back.className = 'llm-zoomout'; back.href = root.dataset.stateHref || '/' + cfg.abbr + '/';
      back.innerHTML = out.innerHTML.replace('Zoom out', 'All of ' + esc(cfg.state));
      out.replaceWith(back);
    }
    addTilt(tilt, stage, 7);
    root.llmMap = { select: select, reset: reset };
  }

  function init() {
    injectIcons();
    document.querySelectorAll('.llm-usmap').forEach(initUS);
    document.querySelectorAll('.llm-smap').forEach(initState);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

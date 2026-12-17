/* Pop-up player for legend pages: YouTube videos and social posts (Instagram, TikTok, Facebook, YouTube Shorts).
   Nothing loads from any platform until a visitor taps. YouTube uses privacy-enhanced mode (youtube-nocookie.com).
   Posts are embedded with each platform's own player; they stay on the creator's account. */
(function () {
  var dlg, frameBox, lastBtn;
  function build() {
    dlg = document.createElement('dialog');
    dlg.setAttribute('aria-label', 'Video');
    dlg.style.cssText = 'border:0;padding:0;background:#000;border-radius:16px;max-width:none;overflow:hidden';
    dlg.innerHTML = '<div style="position:relative;width:100%"></div>' +
      '<button type="button" aria-label="Close" style="position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(246,241,231,.95);color:#16211B;font:600 22px/1 Inter,sans-serif;cursor:pointer;z-index:2">&times;</button>';
    var st = document.createElement('style');
    st.textContent = 'dialog::backdrop{background:rgba(18,26,22,.8)}';
    document.head.appendChild(st);
    document.body.appendChild(dlg);
    frameBox = dlg.firstChild;
    dlg.querySelector('button').addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    dlg.addEventListener('close', function () { frameBox.innerHTML = ''; if (lastBtn) lastBtn.focus(); });
  }
  function close() { if (dlg.open) dlg.close(); }

  /* returns { src, tall } for a platform + key, or null if the key doesn't look right */
  function source(platform, key) {
    var m;
    if (platform === 'youtube' && /^[A-Za-z0-9_-]{11}$/.test(key))
      return { src: 'https://www.youtube-nocookie.com/embed/' + key + '?autoplay=1&rel=0&playsinline=1', tall: true };
    if (platform === 'instagram' && (m = key.match(/^(p|reel|tv):([A-Za-z0-9_-]{5,40})$/)))
      return { src: 'https://www.instagram.com/' + m[1] + '/' + m[2] + '/embed/', tall: true };
    if (platform === 'tiktok' && /^\d{8,25}$/.test(key))
      return { src: 'https://www.tiktok.com/embed/v2/' + key, tall: true };
    if (platform === 'facebook' && (m = key.match(/^(post|video):(https:\/\/(www\.|m\.)?facebook\.com\/[^\s"<>]+)$/)))
      return { src: 'https://www.facebook.com/plugins/' + m[1] + '.php?href=' + encodeURIComponent(m[2]) + '&show_text=true&width=500', tall: true };
    return null;
  }

  function open(btn, src, tall, title) {
    if (!dlg) build();
    lastBtn = btn;
    if (tall) {
      var w = Math.min(420, window.innerWidth - 24, Math.floor(window.innerHeight * 0.88 * 9 / 16));
      dlg.style.width = w + 'px'; frameBox.style.aspectRatio = '9 / 16';
    } else {
      dlg.style.width = 'min(960px, calc(100vw - 24px))'; frameBox.style.aspectRatio = '16 / 9';
    }
    frameBox.innerHTML = '<iframe src="' + src.replace(/"/g, '&quot;') + '" title="' + String(title || 'Video').replace(/"/g, '&quot;') +
      '" style="position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff" ' +
      'allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-yt],[data-embed]'); if (!b) return;
    if (b.hasAttribute('data-yt')) {
      var id = b.getAttribute('data-yt'); if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
      return open(b, 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1', false, b.getAttribute('data-yt-title'));
    }
    var raw = b.getAttribute('data-embed') || '', i = raw.indexOf('|');
    var s = i > 0 ? source(raw.slice(0, i), raw.slice(i + 1)) : null;
    if (s) open(b, s.src, s.tall, b.getAttribute('aria-label'));
  });
})();

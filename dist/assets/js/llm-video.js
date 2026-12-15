/* Pop-up YouTube player for legend pages. Nothing loads from YouTube until a visitor presses play.
   Uses privacy-enhanced mode (youtube-nocookie.com). */
(function () {
  var dlg, frameBox, lastBtn;
  function build() {
    dlg = document.createElement('dialog');
    dlg.setAttribute('aria-label', 'Video');
    dlg.style.cssText = 'border:0;padding:0;background:#000;border-radius:16px;width:min(960px,calc(100vw - 24px));max-width:none;overflow:hidden';
    dlg.innerHTML = '<div style="position:relative;aspect-ratio:16/9;width:100%"></div>' +
      '<button type="button" aria-label="Close video" style="position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(246,241,231,.95);color:#16211B;font:600 22px/1 Inter,sans-serif;cursor:pointer;z-index:2">&times;</button>';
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
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-yt]'); if (!b) return;
    var id = b.getAttribute('data-yt'); if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
    if (!dlg) build();
    lastBtn = b;
    frameBox.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1" title="' +
      (b.getAttribute('data-yt-title') || 'Video').replace(/"/g, '&quot;') + '" style="position:absolute;inset:0;width:100%;height:100%;border:0" ' +
      'allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  });
})();

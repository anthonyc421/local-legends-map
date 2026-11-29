// Tests the built site the way Netlify serves it, and compares with the original single file.
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib');
const { chromium } = require('playwright');
const ROOT = __dirname, DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'test-out');
fs.mkdirSync(OUT, { recursive: true });

function netlifyLike(dir, single) {
  return new Promise(res => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };
    const srv = http.createServer((req, resp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      let f = single ? path.join(dir, 'index.html') : path.join(dir, p);
      let status = 200;
      if (!single) {
        if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
        if (!fs.existsSync(f)) { f = path.join(dir, '404.html'); status = 404; }
      }
      const ct = (types[path.extname(f)] || 'application/octet-stream') + '; charset=utf-8';
      if (/text|javascript|xml|svg/.test(ct)) { resp.writeHead(status, { 'content-type': ct, 'content-encoding': 'br' }); resp.end(zlib.brotliCompressSync(fs.readFileSync(f))); }
      else { resp.writeHead(status, { 'content-type': ct }); fs.createReadStream(f).pipe(resp); }
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

(async () => {
  const report = require('./build-report.json');
  const newSrv = await netlifyLike(DIST), oldSrv = await netlifyLike(path.join(ROOT, 'src'), true);
  const NEW = `http://127.0.0.1:${newSrv.address().port}`, OLD = `http://127.0.0.1:${oldSrv.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const results = { pagesChecked: 0, failures: [] };

  // 1. every page boots without errors and the rendered heading matches the prerendered one
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  let errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|fonts\./.test(m.text())) errs.push('console: ' + m.text()); });
  for (const p of report.paths) {
    if (p === '/404/') continue;
    errs = [];
    const resp = await page.goto(NEW + p, { waitUntil: 'load' });
    const staticH1 = (await (await fetch(NEW + p)).text()).match(/<main id="app"[^>]*>[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/);
    await page.waitForTimeout(60);
    const live = await page.evaluate(() => ({ h1: (document.querySelector('#app h1') || {}).textContent || '', hashLinks: [...document.querySelectorAll('#app a[href^="#"]')].map(a => a.getAttribute('href')), title: document.title }));
    const sH1 = staticH1 ? staticH1[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim() : '';
    const lH1 = live.h1.replace(/\s+/g, ' ').trim();
    if (resp.status() !== 200) results.failures.push(`${p}: HTTP ${resp.status()}`);
    if (errs.length) results.failures.push(`${p}: ${errs.join(' | ')}`);
    if (sH1 !== lH1) results.failures.push(`${p}: static h1 "${sH1}" vs live "${lH1}"`);
    const routeLike = live.hashLinks.filter(h => /^#(home|ny|r-|d-|t-|rt-|theme-|trails|crawls|trail-list|roadtrips|f-|guide|list|news|programs|events|vote)/.test(h));
    if (routeLike.length) results.failures.push(`${p}: unconverted links ${[...new Set(routeLike)].slice(0, 5).join(',')}`);
    results.pagesChecked++;
  }

  // 1b. brand: header logo loads, favicons exist
  await page.goto(NEW + '/', { waitUntil: 'load' });
  results.brand = await page.evaluate(() => { const i = document.querySelector('.brand .brandlogo'); return { logoLoaded: !!(i && i.complete && i.naturalWidth > 0), logoSrc: i && i.getAttribute('src'), icons: [...document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]')].map(l => l.getAttribute('href')) }; });
  if (!results.brand.logoLoaded) results.failures.push('header logo did not load');
  for (const f of ['/favicon.ico', '/favicon-32.png', '/favicon-16.png', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/brand/logo-512.png']) {
    const r = await fetch(NEW + f); if (r.status !== 200) results.failures.push(`${f}: HTTP ${r.status}`);
  }

  // 2. old #hash links still work; unknown paths get the not-found page; clicking links navigates
  errs = [];
  await page.goto(NEW + '/#r-buffalo'); await page.waitForTimeout(100);
  results.oldHashLink = await page.evaluate(() => document.querySelector('#app h1').textContent.trim());
  const nf = await page.goto(NEW + '/not/a/real/page/'); await page.waitForTimeout(100);
  results.notFound = { status: nf.status(), h1: await page.evaluate(() => document.querySelector('#app h1').textContent.trim()) };
  await page.goto(NEW + '/'); await page.waitForTimeout(100);
  const firstTrail = await page.$('#app a[href^="/trails/"]');
  const href = await firstTrail.getAttribute('href');
  await Promise.all([page.waitForNavigation(), firstTrail.click()]);
  results.clickNav = { href, landed: new URL(page.url()).pathname, h1: await page.evaluate(() => document.querySelector('#app h1').textContent.trim()) };
  await page.goto(NEW + '/'); await page.fill('#hq', 'Utica'); await page.press('#hq', 'Enter'); // CO4: home uses the hero search (top bar is hidden on home)
  await page.waitForTimeout(200);
  results.search = { url: page.url().replace(NEW, ''), h1: await page.evaluate(() => document.querySelector('#app h1').textContent.trim()) };
  results.navErrors = errs;

  // 3. look unchanged: screenshots old vs new, desktop and phone
  for (const [label, vp] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 375, height: 812 }]]) {
    for (const [name, url] of [['old', OLD + '/#r-buffalo'], ['new', NEW + '/ny/buffalo-niagara/'], ['old-home', OLD + '/'], ['new-home', NEW + '/']]) {
      const pg = await browser.newPage({ viewport: vp });
      await pg.goto(url, { waitUntil: 'networkidle' }); await pg.waitForTimeout(400);
      await pg.screenshot({ path: path.join(OUT, `${label}-${name}.png`) });
      await pg.close();
    }
  }

  // 4. speed: same throttled phone conditions for old vs new home page
  async function measure(url) {
    const c = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const pg = await c.newPage();
    const cdp = await c.newCDPSession(pg);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    let bytes = 0; pg.on('requestfinished', async r => { try { const s = await r.sizes(); if (/127\.0\.0\.1/.test(r.url())) bytes += s.responseBodySize; } catch (e) {} });
    await pg.addInitScript(() => { window.__lcp = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    const t0 = Date.now();
    await pg.goto(url, { waitUntil: 'load' });
    const loadMs = Date.now() - t0;
    await pg.waitForTimeout(1500);
    const m = await pg.evaluate(() => ({ lcp: Math.round(window.__lcp), cls: +window.__cls.toFixed(3), fcp: Math.round((performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0) }));
    await c.close();
    return { ...m, loadMs, kb: Math.round(bytes / 1024) };
  }
  results.speed = { oldHome: await measure(OLD + '/'), newHome: await measure(NEW + '/'), newCity: await measure(NEW + '/ny/buffalo-niagara/'), newTrail: await measure(NEW + '/trails/wings/buffalo-niagara/buffalo-wing-crawl/') };

  await browser.close(); newSrv.close(); oldSrv.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
})().catch(e => { console.error(e); process.exit(1); });

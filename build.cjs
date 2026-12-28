#!/usr/bin/env node
/*
 * Local Legends Map – static build (Change Order #3, Phases A + B; CO4: Travel Diary share image; CO5A: 301 redirects for the 15 NY regions;
 * Oct 26, 2026: brand badge logo + favicon set; Nov 12, 2026: moved to GitHub + Cloudflare)
 *
 * Input:  src/index.html  (the single-file app exactly as built by the site-build chat)
 * Output: dist/           (committed to the repository; Cloudflare serves this folder as-is, with no build step)
 *
 * What it does, without changing the look:
 *  1. Splits inline CSS / JS / embedded photos into cached files (app.[hash].css, app.[hash].js, img/*.webp).
 *  2. Prerenders every route to a real page at its clean URL (/ny/buffalo-niagara/, /trails/.../),
 *     with its own title, description, canonical, Open Graph tags and JSON-LD.
 *  3. Adds a path router shim so the app boots on any clean URL, and turns #hash links into real links.
 *  4. Writes sitemap, robots.txt, llms.txt, 404.html, _headers, _redirects, favicons and a default share image.
 *
 * Brand assets live inside src/index.html so the single file stays the source of truth:
 *  - header logo:  <img class="brandlogo" src="data:image/webp;base64,…">  -> /img/brand-logo.[hash].webp
 *  - favicon:      <link rel="icon" href="data:image/png;base64,…"> in the head -> favicon.ico, PNG sizes, apple-touch-icon
 *
 * Re-run on a newer src/index.html at any time:  node build.cjs
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const sharp = require('sharp');
const { chromium } = require(process.env.PW_PATH || 'playwright');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src/index.html');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://locallegendsmap.com';
const CONFIG = {
  allowAICrawlers: true,
  noindexPaths: ['/admin/review/', '/404/'],
  social: { facebook: '', instagram: '' }, // fill in to add sameAs links
  /* CO5A (Nov 3, 2026): New York's 23 regions became areas inside 15 regions; old addresses move with a 301 */
  redirects: [["/events/holiday-shopping-spree-november-weekend/","/events/jingle-and-mingle-november-weekend/"],["/events/holiday-shopping-spree-december-weekend/","/events/jingle-and-mingle-december-weekend/"],["/events/holiday-fineries-at-the-wineries/","/events/uncork-the-holidays-november-weekend/"],["/ny/rochester/","/ny/rochester-genesee/"],["/ny/rochester/garbage-plate/","/ny/rochester-genesee/garbage-plate/"],["/ny/rochester/red-hots-and-white-hots/","/ny/rochester-genesee/red-hots-and-white-hots/"],["/ny/rochester/lake-ontario-apples/","/ny/rochester-genesee/lake-ontario-apples/"],["/ny/southern-tier-west/","/ny/chautauqua-allegheny/"],["/ny/southern-tier-west/cheese-curds/","/ny/chautauqua-allegheny/cheese-curds/"],["/ny/corning-elmira/","/ny/southern-tier/corning-elmira/"],["/ny/corning-elmira/calzone-served-open-face/","/ny/southern-tier/corning-elmira/calzone-served-open-face/"],["/ny/syracuse-central-ny/","/ny/central-new-york/"],["/ny/syracuse-central-ny/dinosaur-bar-b-que/","/ny/central-new-york/dinosaur-bar-b-que/"],["/ny/syracuse-central-ny/salt-potatoes/","/ny/central-new-york/salt-potatoes/"],["/ny/syracuse-central-ny/ribbon-candy/","/ny/central-new-york/ribbon-candy/"],["/ny/utica-mohawk-valley/","/ny/mohawk-valley/utica/"],["/ny/utica-mohawk-valley/chicken-riggies/","/ny/mohawk-valley/utica/chicken-riggies/"],["/ny/utica-mohawk-valley/utica-greens/","/ny/mohawk-valley/utica/utica-greens/"],["/ny/utica-mohawk-valley/tomato-pie/","/ny/mohawk-valley/utica/tomato-pie/"],["/ny/utica-mohawk-valley/upside-down-pizza/","/ny/mohawk-valley/utica/upside-down-pizza/"],["/ny/binghamton/","/ny/southern-tier/binghamton/"],["/ny/binghamton/spiedies/","/ny/southern-tier/binghamton/spiedies/"],["/ny/oneonta-otsego/","/ny/mohawk-valley/oneonta-otsego/"],["/ny/oneonta-otsego/brooks-chicken-bbq/","/ny/mohawk-valley/oneonta-otsego/brooks-chicken-bbq/"],["/ny/chenango-valley/","/ny/southern-tier/chenango-valley/"],["/ny/chenango-valley/greek-yogurt/","/ny/southern-tier/chenango-valley/greek-yogurt/"],["/ny/thousand-islands/","/ny/thousand-islands-seaway/thousand-islands/"],["/ny/thousand-islands/thousand-island-dressing/","/ny/thousand-islands-seaway/thousand-islands/thousand-island-dressing/"],["/ny/watertown/","/ny/thousand-islands-seaway/watertown/"],["/ny/watertown/sharp-cheddar/","/ny/thousand-islands-seaway/watertown/sharp-cheddar/"],["/ny/lewis-county/","/ny/thousand-islands-seaway/lewis-county/"],["/ny/lewis-county/croghan-bologna/","/ny/thousand-islands-seaway/lewis-county/croghan-bologna/"],["/ny/st-lawrence-valley/","/ny/thousand-islands-seaway/st-lawrence-valley/"],["/ny/st-lawrence-valley/pizza-rolls/","/ny/thousand-islands-seaway/st-lawrence-valley/pizza-rolls/"],["/ny/plattsburgh-champlain/","/ny/champlain-valley/"],["/ny/plattsburgh-champlain/michigans/","/ny/champlain-valley/michigans/"],["/ny/saratoga-lake-george/","/ny/capital-region/saratoga-lake-george/"],["/ny/saratoga-lake-george/saratoga-potato-chips/","/ny/capital-region/saratoga-lake-george/saratoga-potato-chips/"],["/ny/saratoga-lake-george/peppermint-pig/","/ny/capital-region/saratoga-lake-george/peppermint-pig/"],["/ny/washington-county/","/ny/capital-region/washington-county/"],["/ny/washington-county/pie-la-mode/","/ny/capital-region/washington-county/pie-la-mode/"],["/ny/capital-region/mozzarella-sticks-with-raspberry-sauce/","/ny/capital-region/albany/mozzarella-sticks-with-raspberry-sauce/"],["/ny/capital-region/lil-nippers/","/ny/capital-region/albany/lil-nippers/"],["/ny/mid-hudson-valley/","/ny/hudson-valley/"],["/ny/mid-hudson-valley/culinary-institute-of-america/","/ny/hudson-valley/culinary-institute-of-america/"],["/ny/mid-hudson-valley/apples-and-cider/","/ny/hudson-valley/apples-and-cider/"],["/ny/mid-hudson-valley/cider-doughnuts/","/ny/hudson-valley/cider-doughnuts/"],["/trails/italian/utica-mohawk-valley/utica-greens-and-riggies-crawl/","/trails/italian/mohawk-valley/utica-greens-and-riggies-crawl/"],["/trails/burgers/rochester/rochester-burger-crawl/","/trails/burgers/rochester-genesee/rochester-burger-crawl/"],["/trails/apples/rochester/apple-tasting-tour/","/trails/apples/rochester-genesee/apple-tasting-tour/"],["/trails/apples/mid-hudson-valley/hudson-valley-apple-picking-trail/","/trails/apples/hudson-valley/hudson-valley-apple-picking-trail/"],["/trails/apples/syracuse-central-ny/central-new-york-apple-trail/","/trails/apples/central-new-york/central-new-york-apple-trail/"]],
};

const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);
/* CO7: tiny template filler for src/state.html. {{key}} is escaped text, {{{key}}} is raw HTML,
   {{#list}}…{{/list}} repeats for each item (an empty list removes the block). */
function renderTpl(tpl, data) {
  const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fill = (t, d) => t
    .replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (m, k, inner) => {
      const v = d[k];
      if (Array.isArray(v)) return v.map(it => fill(inner, { ...d, ...(it && typeof it === 'object' ? it : {}) })).join('');
      return v ? fill(inner, { ...d, ...(typeof v === 'object' ? v : {}) }) : '';
    })
    .replace(/\{\{\{(\w+)\}\}\}/g, (m, k) => (d[k] == null ? '' : String(d[k])))
    .replace(/\{\{(\w+)\}\}/g, (m, k) => esc(d[k]));
  return fill(tpl, data);
}
const readJsonDir = d => (fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))) : []);
const stateFiles = readJsonDir(path.join(__dirname, 'data/states')).filter(x => x.live);
/* Photo Desk: approved photos and videos (data/generated/media.json, written by scripts/fetch-media.cjs in GitHub) */
const MEDIA_FILE = path.join(__dirname, 'data/generated/media.json');
const MEDIA = fs.existsSync(MEDIA_FILE) ? (JSON.parse(fs.readFileSync(MEDIA_FILE, 'utf8')).items || {}) : {};
for (const sd of stateFiles) {
  const m = MEDIA['state:' + sd.abbr];
  if (m && m.photo && sd.card) sd.card.photo = { src: m.photo.src480 || m.photo.src, src2x: m.photo.src, alt: m.photo.alt, credit: 'Photo: ' + m.photo.credit };
}
/* a credit, linked to the creator's page when the Photo Desk has a link for them */
const creditHtml = (name, link) => { const e = String(name == null ? '' : name).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return link && /^https:\/\/[^\s"<>]+$/.test(link) ? `<a href="${link.replace(/&/g, '&amp;')}" target="_blank" rel="nofollow noopener" style="color: inherit">${e}</a>` : e; };
const MAP_PHOTOS = {}; /* region id -> photo for the state map's region cards (filled by the region pages block) */
const regionMedia = RD => { for (const [k, m] of Object.entries(MEDIA)) if (k.startsWith('region:ny:') && m.photo) (RD[k.slice(10)] = RD[k.slice(10)] || {}).photo = { src: m.photo.src, alt: m.photo.alt, credit: m.photo.credit }; return RD; };
const testStateFiles = readJsonDir(path.join(__dirname, 'data/test'));
const STATIC_STATES = new Set(stateFiles.map(x => `/${x.abbr}/`));
const TRAIL_SVGS = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/trail-svgs.json'), 'utf8'));
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function writeFile(rel, data) {
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}
/* ICO file that wraps PNG images (supported by every current browser) */
function pngsToIco(list) {
  const head = Buffer.alloc(6 + 16 * list.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(list.length, 4);
  let off = head.length;
  list.forEach(({ size, buf }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...list.map(x => x.buf)]);
}

/* ---------- 1. split the source ---------- */
const src = fs.readFileSync(SRC, 'utf8');
const styleM = src.match(/<style>([\s\S]*?)<\/style>/);
const scriptM = src.match(/<script>([\s\S]*?)<\/script>\s*$/);
if (!styleM || !scriptM) throw new Error('Could not find the <style> or final <script> block in src/index.html');
let headPart = src.slice(0, styleM.index);
let bodyPart = src.slice(styleM.index + styleM[0].length, scriptM.index);
let css = styleM[1];
let js = scriptM[1];

/* brand assets embedded in the source */
const iconRe = /<link rel="icon" href="data:image\/png;base64,([A-Za-z0-9+/=]+)">\s*/;
const iconM = headPart.match(iconRe);
const iconBuf = iconM ? Buffer.from(iconM[1], 'base64') : null;
headPart = headPart.replace(iconRe, '');
const logoRe = /(<img class="brandlogo" src=")data:image\/webp;base64,([A-Za-z0-9+/=]+)(")/;
const logoM = bodyPart.match(logoRe);
const logoBuf = logoM ? Buffer.from(logoM[2], 'base64') : null;

/* embedded photos -> files */
const photoRe = /^const PHOTO_DATA=(\{.*\});?\s*$/m;
const photoM = js.match(photoRe);
const photos = photoM ? JSON.parse(photoM[1]) : {};

/* router shim: boot on clean paths; turn #routes into real links */
const SHIM_PLACEHOLDER = '/*__ROUTES__*/';
const shim = `
/* ===== CO3 path router (generated by build.cjs) ===== */
const P2H=${SHIM_PLACEHOLDER};
const H2P={};Object.keys(P2H).forEach(p=>{H2P["#"+P2H[p]]=p;});
function routeKey(){if(location.hash&&location.hash.length>1)return location.hash.slice(1);
  let p=location.pathname.replace(/index\\.html$/,"");if(!p.endsWith("/"))p+="/";
  return P2H[p]||(p==="/"?"home":"__404");}
function realLinks(root){(root||document).querySelectorAll('a[href^="#"]').forEach(a=>{const p=H2P[a.getAttribute("href")];if(p)a.setAttribute("href",p);});}
(function(){let t;const mo=new MutationObserver(()=>{clearTimeout(t);t=setTimeout(()=>realLinks(document),0);});
  document.addEventListener("DOMContentLoaded",()=>realLinks(document));
  mo.observe(document.documentElement,{childList:true,subtree:true});})();
/* CO7: the home page is a static page at "/"; any in-app jump to #home loads it */
const STATIC_PAGES={"#home":"/","#ny":"/ny/"};Object.keys(H2P).forEach(h=>{if(/^#d-/.test(h)||(/^#rg?-/.test(h)&&H2P[h].split("/").length===4&&H2P[h].indexOf("/ny/")===0))STATIC_PAGES[h]=H2P[h];});
window.addEventListener("hashchange",()=>{const p=STATIC_PAGES[location.hash];if(p&&Object.keys(P2H).length)location.href=p;},true); /* only in the final build, not while prerendering */
/* ===== end CO3 path router ===== */
`;
function patchJs(code, photoUrls) {
  // photos
  if (photoM) code = code.replace(photoRe, 'const PHOTO_DATA=' + JSON.stringify(photoUrls) + ';');
  // router: derive the key from the clean path when there is no hash
  const before = 'const h=(location.hash||"#home").slice(1)||"home";';
  if (!code.includes(before)) throw new Error('Router line not found; the source changed. Update build.cjs.');
  code = code.replace(before, 'const h=routeKey();');
  const titleLine = 'document.title=page.title==="HOME"?"The Local Legends Map":page.title+" · The Local Legends Map";';
  if (!code.includes(titleLine)) throw new Error('Title line not found; update build.cjs.');
  code = code.replace(titleLine, 'if(window.__booted||!document.querySelector(\'link[rel="canonical"]\'))' + titleLine + 'window.__booted=1;');
  const searchLine = 'location.hash=hit[2]!=null?dishHref(hit[1],hit[2]):`#r-${hit[1]}`;';
  if (code.includes(searchLine)) code = code.replace(searchLine, '{const _h=hit[2]!=null?dishHref(hit[1],hit[2]):`#r-${hit[1]}`;if(H2P[_h])location.href=H2P[_h];else location.hash=_h;}');
  return shim + code;
}

/* ---------- local server for prerendering ---------- */
function serve(dir) {
  return new Promise(res => {
    const srv = http.createServer((req, resp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      let f = path.join(dir, p);
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) f = path.join(dir, 'index.html');
      const ext = path.extname(f);
      const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
      resp.writeHead(200, { 'content-type': (types[ext] || 'application/octet-stream') + '; charset=utf-8' });
      fs.createReadStream(f).pipe(resp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

(async () => {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  /* photos -> webp */
  const photoUrls = {};
  for (const [name, dataUri] of Object.entries(photos)) {
    const buf = Buffer.from(dataUri.split(',')[1], 'base64');
    const out = await sharp(buf).resize({ width: 1100, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    const file = `img/${name.replace(/\.\w+$/, '')}.${hash(out)}.webp`;
    writeFile(file, out);
    photoUrls[name] = '/' + file;
  }

  /* brand: header logo file (2x the 64px display height) and a 512px PNG for schema/press */
  let orgLogo = SITE + '/favicon-32.png';
  if (logoBuf) {
    const hdr = await sharp(logoBuf).resize({ height: 140 }).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
    const file = `img/brand-logo.${hash(hdr)}.webp`;
    writeFile(file, hdr);
    const meta = await sharp(hdr).metadata();
    bodyPart = bodyPart.replace(logoRe, `$1/${file}$3`).replace(/(<img class="brandlogo" src="[^"]+") width="\d+" height="\d+"/, `$1 width="${meta.width}" height="${meta.height}"`);
    writeFile('brand/logo-512.png', await sharp(logoBuf).resize({ width: 512 }).png({ compressionLevel: 9 }).toBuffer());
    orgLogo = SITE + '/brand/logo-512.png';
  }

  /* favicons from the embedded icon */
  if (iconBuf) {
    const png = n => sharp(iconBuf).resize(n, n).png({ compressionLevel: 9 }).toBuffer();
    const p16 = await png(16), p32 = await png(32), p48 = await png(48);
    writeFile('favicon-16.png', p16);
    writeFile('favicon-32.png', p32);
    writeFile('favicon.ico', pngsToIco([{ size: 16, buf: p16 }, { size: 32, buf: p32 }, { size: 48, buf: p48 }]));
    writeFile('icon-192.png', await png(192));
    writeFile('icon-512.png', await sharp(iconBuf).resize(512, 512).png({ compressionLevel: 9 }).toBuffer());
    // iOS fills transparency with black, so the touch icon sits on cream
    writeFile('apple-touch-icon.png', await sharp({ create: { width: 180, height: 180, channels: 4, background: '#F3EBD5' } })
      .composite([{ input: await sharp(iconBuf).resize(164, 164).toBuffer(), left: 8, top: 8 }]).png().toBuffer());
    writeFile('site.webmanifest', JSON.stringify({ name: 'The Local Legends Map', short_name: 'Local Legends', icons: [{ src: '/icon-192.png?v=jaboop1', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png?v=jaboop1', sizes: '512x512', type: 'image/png' }], theme_color: '#0B5C38', background_color: '#FFF8EC', display: 'browser' }));
  }

  /* default share image (1200x630) */
  const heroBuf = photos['albany-1-hero.jpg'] ? Buffer.from(photos['albany-1-hero.jpg'].split(',')[1], 'base64') : null;
  /* CO4: Travel Diary share image (hero gradient, Oswald-style condensed headline) + brand badge */
  const ogOverlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs><linearGradient id="g" x1="0.42" y1="0" x2="0.58" y2="1"><stop offset="0" stop-color="#0B7568"/><stop offset=".38" stop-color="#138A57"/><stop offset=".62" stop-color="#9BBF2A"/><stop offset=".8" stop-color="#F1C50E"/><stop offset="1" stop-color="#F0A01A"/></linearGradient></defs>
    <rect width="1200" height="630" fill="url(#g)" opacity="${heroBuf ? 0.9 : 1}"/>
    <text x="70" y="150" font-family="Oswald, 'Arial Narrow', Arial, sans-serif" font-size="26" font-weight="600" letter-spacing="6" fill="#FFFFFF">THE LOCAL LEGENDS MAP</text>
    <rect x="70" y="172" width="90" height="8" fill="#ED7912"/>
    <text x="66" y="300" font-family="Oswald, 'Arial Narrow', Arial, sans-serif" font-size="104" font-weight="700" fill="#FFFFFF">EAT LIKE YOU</text>
    <text x="66" y="404" font-family="Oswald, 'Arial Narrow', Arial, sans-serif" font-size="104" font-weight="700" fill="#FFFFFF">LIVE THERE.</text>
    <text x="70" y="580" font-family="Oswald, 'Arial Narrow', Arial, sans-serif" font-size="30" font-weight="700" letter-spacing="3" fill="#111111">LOCALLEGENDSMAP.COM · VOTED BY LOCALS</text></svg>`);
  const ogLayers = [{ input: ogOverlay }];
  if (logoBuf) ogLayers.push({ input: await sharp(logoBuf).resize({ height: 340 }).toBuffer(), left: 820, top: 60 });
  const ogBase = sharp({ create: { width: 1200, height: 630, channels: 3, background: '#107B4C' } });
  writeFile('og/default.jpg', await ogBase.composite(ogLayers).jpeg({ quality: 82 }).toBuffer());

  /* temporary dev build (hash routing) for prerendering */
  const devJs = patchJs(js, photoUrls).replace(SHIM_PLACEHOLDER, '{}');
  const devDir = path.join(ROOT, '.prerender');
  fs.rmSync(devDir, { recursive: true, force: true });
  fs.mkdirSync(devDir, { recursive: true });
  fs.cpSync(path.join(DIST, 'img'), path.join(devDir, 'img'), { recursive: true });
  fs.writeFileSync(path.join(devDir, 'index.html'), headPart + `<style>${css}</style>` + bodyPart + `<script>${devJs}</script>`);

  /* ---------- 2. prerender every route ---------- */
  const srv = await serve(devDir);
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(base + '#home', { waitUntil: 'networkidle' });

  const routeRe = /^#[a-z][a-z0-9-]*$/; // any #route; pages that render the not-found view are skipped
  const queue = ['#home'], seen = new Set(queue), pages = [];
  while (queue.length) {
    const h = queue.shift();
    await page.evaluate(h2 => { location.hash = h2; }, h);
    await page.waitForTimeout(120);
    const snap = await page.evaluate((hh) => {
      const app = document.querySelector('#app');
      const txt = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
      const firstP = [...app.querySelectorAll('.pagehead p, p')].map(p => txt(p)).find(t => t.length > 40) || '';
      return {
        path: (document.querySelector('#urlchip').textContent || '').replace('locallegendsmap.com', ''),
        title: document.title,
        h1: txt(app.querySelector('h1')),
        desc: firstP,
        app: app.innerHTML,
        ticker: (document.querySelector('#ticker') || {}).innerHTML || '',
        dd: (document.querySelector('#ddpanel') || {}).innerHTML || '',
        isHome: document.body.classList.contains('is-home'),
        links: [...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')),
        seo: (() => {
          let m;
          try {
            if ((m = hh.match(/^#r-([a-z]+)$/))) {
              const r = REGIONS.find(x => x.id === m[1]);
              if (r) return { title: `${r.name}: Local Legendary Foods`, desc: `The local legendary foods of ${r.name}: ${r.dishes.map(d => d.n).join(', ')}. Their stories, where to find them, plus trails and food festivals, voted by locals.` };
            }
            if ((m = hh.match(/^#d-([a-z]+)-(\d+)$/))) {
              const r = REGIONS.find(x => x.id === m[1]); const d = r && r.dishes[+m[2]];
              if (d) return { title: `${d.n} in ${r.name}`, desc: d.d };
            }
          } catch (e) {}
          return null;
        })(),
      };
    }, h);
    if (!snap.path) throw new Error('No path for ' + h);
    if (snap.path === '/404/') continue; // in-page anchors and unknown routes
    pages.push({ hash: h, ...snap });
    for (const l of snap.links) if (routeRe.test(l) && !seen.has(l)) { seen.add(l); queue.push(l); }
  }
  /* CO7: data for the static home page (search index + trail facts), captured from the app itself */
  const homeData = await page.evaluate(() => ({
    states: STATES_LIST.map(x => [x.name, x.abbr, statePath(x.abbr)]),
    regions: NY15.map(g => [g.name, g.short || '', rgHref(g.id)]),
    towns: (typeof townIndex !== 'undefined' ? townIndex : []).map(([t, id]) => [t, '#r-' + id]),
    dishes: REGIONS.flatMap(r => r.dishes.map((d, i) => [d.n, d.d, areaTitle(r.id), dishHref(r.id, i)])),
    events: EVENTS.filter(e => !e.sample).map(e => [e.name, e.town, e.type || '', (R(e.region) || {}).name || '', e.annual || evDate(e), evHref(e)]),
    trails: allTrails().map(t => ({ href: t.href, name: t.name, area: t.area, fmt: t.fmt || 'Trail', inSeason: !!t.inSeason })),
    eventsById: Object.fromEntries(EVENTS.filter(e => !e.sample).map(e => [e.id, { name: e.name, town: e.town, when: e.annual || evDate(e), href: evHref(e) }])),
    season: SEASON_NAME[heroSeason()],
    regionPages: NY15.map(rg => {
      const areas = rg.areas.map(R);
      const tr = [...new Map(areas.flatMap(a => trailsForRegion(a.id)).map(t => [t.href, t])).values()];
      const lab = g => g.lab;
      const near = NY15.filter(o => o.id !== rg.id).map(o => ({ o, d: Math.hypot(lab(o)[0] - lab(rg)[0], lab(o)[1] - lab(rg)[1]) })).sort((a, b) => a.d - b.d).slice(0, 4).map(x => x.o);
      return {
        id: rg.id, name: rg.name, slug: rg.slug, href: rgHref(rg.id), counties: rg.counties, dishLabel: rg.dishLabel, multi: rg.areas.length > 1,
        areas: areas.map(a => ({ id: a.id, name: a.name, towns: a.towns, href: '#r-' + a.id, dishes: a.dishes.map((d, i) => dishHref(a.id, i)) })),
        facts: areas.flatMap(a => (a.facts || []).filter(f => f && f.t).map(f => ({ t: f.t, label: (f.src || {}).label || '', url: (f.src || {}).url || '' }))), /* "Did you know?" (Dec 2026) */
        trails: tr.map(t => ({ href: t.href, name: t.name, kicker: `${t.fmt || t.kind} · ${t.area}${t.inSeason ? ' · In season' : ''}`, blurb: (String(t.d || '').match(/^.*?[.!?](\s|$)/) || [String(t.d || '')])[0].trim() })),
        events: EVENTS.filter(e => !e.sample && !e.statewide && rg.areas.includes(e.region)).map(e => ({ name: e.name, town: e.town, when: e.annual || evDate(e), href: evHref(e) })),
        nearby: near.map(o => ({ name: o.name, dish: o.dishLabel, href: rgHref(o.id) })),
      };
    }),
    stateCounts: { ny: { regions: NY15.length, legends: REGIONS.reduce((n, r) => n + r.dishes.length, 0) } },
    legends: (() => {
      const inTrails = SPOTS_IN_TRAILS();
      const dist = (a, b) => Math.hypot((a.lat || 0) - (b.lat || 0), ((a.lon || 0) - (b.lon || 0)) * 0.75);
      return REGIONS.flatMap(r => r.dishes.map((d, i) => {
        const rg = regionOfArea(r.id);
        const tset = new Map();
        d.s.forEach(sp => (inTrails[spotName(sp).toLowerCase()] || []).forEach(t => tset.set(t.id, t)));
        const trails = allTrails().filter(t => (t.kind === 'Official trail' && tset.has(t.id)) || (t.kind === 'Road trip' && TOURS.find(x => x.id === t.id).stops.some(([x]) => x === r.id)))
          .map(t => ({ href: t.href, name: t.name, kicker: `${t.fmt || t.kind} · ${t.area}` }));
        const evs = EVENTS.filter(e => !e.sample && e.dish && e.dish[0] === r.id && e.dish[1] === i).map(e => ({ name: e.name, href: evHref(e) }));
        const fight = NOMS.find(n => n.kind === 'fight' && [n.dish, ...(n.also || [])].some(x => x && x[0] === r.id && x[1] === i));
        const style = (typeof STYLES !== 'undefined') ? STYLES.find(x => { const sd = styleDish(x); return sd && sd.r.id === r.id && sd.i === i; }) : null;
        const same = r.dishes.map((x, j) => [x, j]).filter(([, j]) => j !== i).slice(0, 1).map(([x, j]) => ({ href: dishHref(r.id, j), name: x.n, kicker: rg && rg.areas.length > 1 ? r.name : (rg ? rg.name : r.name) }));
        const near = REGIONS.filter(o => o.id !== r.id && o.dishes.length).sort((a, b) => dist(r, a) - dist(r, b)).slice(0, 3 - same.length)
          .map(o => { const og = regionOfArea(o.id); return { href: dishHref(o.id, 0), name: o.dishes[0].n, kicker: og && og.areas.length > 1 ? o.name : (og ? og.name : o.name) }; });
        return {
          rid: r.id, i, name: d.n, story: d.d, web: d.web || null, href: dishHref(r.id, i),
          area: r.name, region: rg ? { name: rg.name, href: rgHref(rg.id), single: rg.areas.length === 1 } : null, areaHref: '#r-' + r.id,
          spots: d.s.map(sp => ({ name: spotName(sp), brand: /\(brand\)/.test(sp), town: /\(brand\)/.test(sp) ? '' : spotTown(sp, r), maps: /\(brand\)/.test(sp) ? '' : gmaps(spotName(sp), spotTown(sp, r)) })),
          trails, events: evs, season: isSeasonal(`d-${r.id}-${i}`) ? months(SEASON[`d-${r.id}-${i}`].m) : '',
          fight: fight ? { q: fight.n, a: fight.sides[0].t, b: fight.sides[1].t } : null,
          style: style ? { href: `#${style.cat}-${style.st}`, label: `One of the ${stylesIn(style.cat, style.st).length} pizza styles of ${STATES[style.st].n}` } : null,
          photos: (PHOTO_META[r.id + '-' + i] || []).map(ph => ({ file: ph.file, alt: ph.alt, by: ph.by })),
          nearby: [...same, ...near],
        };
      }));
    })(),
  }));
  await page.evaluate(() => { location.hash = '#__missing'; });
  await page.waitForTimeout(120);
  const nf = await page.evaluate(() => ({ app: document.querySelector('#app').innerHTML, title: document.title }));
  await browser.close();
  srv.close();
  fs.rmSync(devDir, { recursive: true, force: true });
  if (errors.length) console.warn('Page errors during prerender:\n' + [...new Set(errors)].join('\n'));

  /* dedupe by path (some hashes share a path) */
  const byPath = new Map();
  for (const p of pages) if (!byPath.has(p.path)) byPath.set(p.path, p);
  const P2H = {};
  for (const [p, v] of byPath) P2H[p] = v.hash.slice(1);
  const H2P = {};
  for (const p of pages) H2P[p.hash] = p.path;

  /* ---------- 3. final assets ---------- */
  const finalJs = patchJs(js, photoUrls).replace(SHIM_PLACEHOLDER, JSON.stringify(P2H));
  const jsFile = `app.${hash(finalJs)}.js`;
  const cssFile = `app.${hash(css)}.css`;
  writeFile(jsFile, finalJs);
  writeFile(cssFile, css);

  /* Photo Desk media onto legends: an approved photo becomes the hero; an approved video adds the Watch button */
  for (const L of homeData.legends) {
    const m = MEDIA['legend:' + (H2P[L.href] || L.href)]; if (!m) continue;
    if (m.photo) { const key = 'media:' + L.href; photoUrls[key] = m.photo.src; L.photos = [{ file: key, alt: m.photo.alt, by: m.photo.credit, byLink: m.photo.creditLink || null }, ...(L.photos || [])]; }
    if (m.social && m.social.length) L.social = m.social.slice(0, 6);
    if (m.video) L.video = m.video;
  }

  const toReal = html => html.replace(/href="(#[a-z0-9-]+)"/g, (m, h) => (H2P[h] ? `href="${H2P[h]}"` : m));
  const clip = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[,;:·\s]+$/, '') + '…');

  // head without its <title> (we write our own)
  const headClean = headPart.replace(/<title>[\s\S]*?<\/title>\s*/, '')
    .replace('<link rel="preconnect" href="https://fonts.googleapis.com">',
      '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>');

  const iconLinks = iconBuf
    ? `<link rel="icon" href="/favicon.ico?v=jaboop1" sizes="any">
<link rel="icon" href="/favicon-32.png?v=jaboop1" type="image/png" sizes="32x32">
<link rel="icon" href="/favicon-16.png?v=jaboop1" type="image/png" sizes="16x16">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=jaboop1">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0B5C38">`
    : '';

  function crumbs(p, title) {
    const parts = p.split('/').filter(Boolean);
    const items = [{ name: 'Home', url: SITE + '/' }];
    let acc = '';
    parts.forEach((seg, i) => {
      acc += '/' + seg;
      const hit = byPath.get(acc + '/');
      const name = i === parts.length - 1 ? title : hit ? hit.title.replace(/ · The Local Legends Map$/, '') : seg.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      items.push({ name, url: SITE + acc + '/' });
    });
    return items;
  }

  function pageHtml(pg, opts = {}) {
    const isHome = pg.path === '/';
    const shortTitle = (pg.seo && pg.seo.title) || (pg.title === 'The Local Legends Map' ? '' : pg.title.replace(/ · The Local Legends Map$/, ''));
    const fullTitle = isHome ? 'The Local Legends Map · Eat like you live there' : `${shortTitle} · The Local Legends Map`;
    const desc = clip((pg.seo && pg.seo.desc) || pg.desc || 'Regional food for travelers and the curious: the dishes a place is known for, where locals get them, trails, crawls and food festivals.', 158);
    const url = SITE + pg.path;
    const ld = [];
    if (isHome) {
      ld.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'The Local Legends Map', url: SITE + '/', potentialAction: undefined });
      const org = { '@context': 'https://schema.org', '@type': 'Organization', name: 'The Local Legends Map', url: SITE + '/', logo: orgLogo };
      const same = [CONFIG.social.facebook, CONFIG.social.instagram].filter(Boolean);
      if (same.length) org.sameAs = same;
      ld.push(org);
    } else {
      ld.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: crumbs(pg.path, shortTitle).map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })) });
    }
    const noindex = opts.noindex || CONFIG.noindexPaths.includes(pg.path) || /data-noindex/.test(pg.app || '');
    let body = bodyPart
      .replace('<main id="app" tabindex="-1"></main>', `<main id="app" tabindex="-1">${toReal(pg.app)}</main>`)
      .replace(/(<div class="ticker" id="ticker"[^>]*>)(<\/div>)/, `$1${toReal(pg.ticker)}$2`)
      .replace(/(<code id="urlchip"[^>]*>)[^<]*(<\/code>)/, `$1locallegendsmap.com${pg.path}$2`);
    if (pg.dd) body = body.replace(/(id="ddpanel"[^>]*>)(<\/div>)/, `$1${toReal(pg.dd)}$2`);
    body = toReal(body);
    if (pg.isHome) body = body.replace(/^(\s*)/, '$1');
    return `<!doctype html>
<html lang="en">
<head>
${headClean.trim()}
<title>${escAttr(fullTitle)}</title>
<meta name="description" content="${escAttr(desc)}">
<link rel="canonical" href="${url}">
${noindex ? '<meta name="robots" content="noindex">\n' : ''}${iconLinks}
<meta property="og:site_name" content="The Local Legends Map">
<meta property="og:type" content="website">
<meta property="og:title" content="${escAttr(isHome ? 'The Local Legends Map' : shortTitle)}">
<meta property="og:description" content="${escAttr(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og/default.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/${cssFile}">
<link rel="stylesheet" href="/assets/css/llm-shell.css">
${ld.map(o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n')}
</head>
<body class="llm-shelled${pg.isHome ? ' is-home' : ''}">
${body.trim()}
<script src="/${jsFile}"></script>
<script src="/assets/js/llm-home.js" defer></script>
</body>
</html>
`;
  }

  const staticRegionPaths = new Set(homeData.regionPages.map(r => H2P[r.href]).filter(Boolean));
  const staticLegendPaths = new Set(homeData.legends.map(l => H2P[l.href]).filter(Boolean));
  for (const [p, pg] of byPath) {
    if (p === '/404/' || p === '/' || STATIC_STATES.has(p) || staticLegendPaths.has(p) || staticRegionPaths.has(p)) continue; // CO7: static home, state and legend pages are written below
    writeFile(p === '/' ? 'index.html' : path.join(p, 'index.html'), pageHtml(pg));
  }
  /* ---------- CO7: static legend pages from src/legend.html + site data (+ data/legends/<state>.json copy) ---------- */
  {
    const tpl = fs.readFileSync(path.join(ROOT, 'src/legend.html'), 'utf8');
    const p2 = h => H2P[h] || h;
    const OV = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/legends/ny.json'), 'utf8'));
    const known = new Set([...byPath.keys(), '/']);
    const firstSent = t => (t.match(/^.*?[.!?](\s|$)/) || [t])[0].trim();
    const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const splitLast = t => { const m = t.match(/^(.*\s)(\S+)$/); return m ? [m[1], m[2]] : ['', t]; };
    let n = 0;
    for (const L of homeData.legends) {
      const url = p2(L.href); if (!url.startsWith('/')) throw new Error('CO7 legend without a page: ' + L.name);
      const o = OV[url] || {};
      const title = o.title || L.name;
      const paren = title.match(/^(.*\s)(\([^)]+\))$/);
      const [titleStart, titleEnd] = paren ? [paren[1], paren[2]] : splitLast(title);
      const plural = /[^s]s$/i.test(L.name.replace(/\s*\(.*\)$/, '')) && !/(ss|us|is)$/i.test(L.name);
      const question = o.question || `What ${plural ? 'are' : 'is'} ${L.name}?`;
      const answer = o.answer || L.story;
      const regionName = L.region ? L.region.name : L.area;
      const place = o.place || `${L.region && !L.region.single ? L.area : regionName}, NY`;
      const facts = [...(o.facts || []).map(([label, v]) => ({ label, valueHtml: esc(v) }))];
      if (!facts.some(f => f.label === 'Best time') && L.season) facts.push({ label: 'Best time', valueHtml: esc(L.season) });
      if (L.events.length) facts.push({ label: 'Celebrated at', valueHtml: L.events.slice(0, 2).map(e => `<a href="${p2(e.href)}" style="color: inherit">${esc(e.name)}</a>`).join(', ') });
      facts.push({ label: 'Region', valueHtml: L.region ? `<a href="${p2(L.region.href)}" style="color: inherit; text-decoration: none">${esc(regionName)}</a>` : esc(regionName) });
      const photos = L.photos.map(ph => ({ src: photoUrls[ph.file], alt: ph.alt, credit: ph.by, creditHtml: creditHtml(ph.by, ph.byLink) })).filter(x => x.src);
      const hero = photos[0] || null;
      const album = photos.slice(1, 7);
      const spots = L.spots.map((sp, k) => ({ n: k + 1, name: sp.name, maps: sp.maps, noMaps: !sp.maps, isOriginal: o.originalSpot === sp.name,
        sub: sp.brand ? 'Brand · look for it in local stores' : [sp.town, (o.spotNotes || {})[sp.name]].filter(Boolean).join(' · ') }));
      const settle = o.settle ? { qStart: o.settle.q[0], qAccent: o.settle.q[1], qEnd: o.settle.q[2] || '', a: o.settle.a, b: o.settle.b, status: 'Results show after you vote' }
        : L.fight ? (() => { const [a1, a2] = splitLast(L.fight.q.replace(/\?$/, '')); return { qStart: a1, qAccent: a2, qEnd: '?', a: L.fight.a, b: L.fight.b, status: 'Voting opens soon' }; })() : null;
      const crumbs = [{ href: '/', name: 'United States' }, { href: '/ny/', name: 'New York' }];
      if (L.region) crumbs.push({ href: p2(L.region.href), name: L.region.name });
      if (L.region && !L.region.single) crumbs.push({ href: p2(L.areaHref), name: L.area });
      const faq = [{ q: question, a: answer }];
      const real = L.spots.filter(x => !x.brand);
      if (real.length) faq.push({ q: `Where do locals get ${L.name}?`, a: real.slice(0, 4).map(x => `${x.name} in ${x.town}`).join(', ') + '.' });
      if (L.events.length) faq.push({ q: `Is there a festival for ${L.name}?`, a: L.events.map(e => e.name).join(', ') + '.' });
      const pageUrl = SITE + url;
      const ld = [
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
        { '@context': 'https://schema.org', '@type': 'Article', headline: `${L.name}: a local legend of ${regionName}`, description: firstSent(L.story), mainEntityOfPage: pageUrl, about: { '@type': 'Thing', name: L.name },
          publisher: { '@type': 'Organization', name: 'The Local Legends Map', url: SITE + '/', logo: { '@type': 'ImageObject', url: orgLogo } }, ...(hero ? { image: SITE + hero.src } : {}) },
        { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [...crumbs, { href: url, name: L.name }].map((c, k) => ({ '@type': 'ListItem', position: k + 1, name: c.name, item: SITE + c.href })) },
      ];
      if (real.length) ld.push({ '@context': 'https://schema.org', '@type': 'ItemList', name: `Where locals get ${L.name}`, itemListElement: real.map((x, k) => ({ '@type': 'ListItem', position: k + 1, item: { '@type': 'Restaurant', name: x.name, address: { '@type': 'PostalAddress', addressLocality: x.town, addressRegion: 'NY' } } })) });
      const data = {
        name: L.name, titleStart, titleEnd, place,
        h1Size: Math.max(...title.split(/\s+/).map(w => w.length)) > 7 ? 'clamp(44px, 11vw, 104px)' : '104px', /* long single words would overflow a phone at 104px */ dek: o.dek || firstSent(L.story), question, answer,
        seoTitle: `${L.name} in ${regionName} · The Local Legends Map`, seoDesc: firstSent(L.story).slice(0, 158),
        video: L.video ? { id: L.video.id, title: L.video.title || 'Learn about this legend', credit: L.video.credit, creditHtml: creditHtml(L.video.credit, L.video.creditLink), thumb: L.video.thumb } : null,
        social: (L.social || []).length ? { posts: L.social.map(sp => ({ embed: `${sp.platform}|${sp.key}`, platformName: { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube Shorts' }[sp.platform], creditHtml: creditHtml(sp.credit, sp.creditLink), credit: sp.credit, thumb: sp.thumb || (hero ? hero.src : null), tinted: !sp.thumb && !!hero, noThumb: !sp.thumb && !hero })) } : null,
        needsPlayer: !!(L.video || (L.social || []).length),
        crumbs, heroPhoto: hero, noHeroPhoto: !hero, creditHidden: hero ? '' : ' hidden', credit: hero ? hero.credit : '', creditHtml: hero ? hero.creditHtml : '',
        bornHere: !!o.bornHere, styleChip: L.style ? { href: p2(L.style.href), label: L.style.label + ' →' } : null,
        source: L.web ? { url: L.web.url, label: L.web.label } : null, facts,
        order: o.order ? { steps: o.order.map(([head, text], k) => ({ n: k + 1, head, text })) } : null,
        origin: o.origin ? { headStart: o.origin.head[0], headEnd: o.origin.head[1], paras: o.origin.paras.map((text, k) => ({ text, m: k ? '18px 0 0' : '0' })) } : null,
        rankNote: 'Listed by our editors until member voting opens. Money never changes the order.',
        spots, nominateText: o.nominateText || `Know a spot for ${L.name}? Nominate it →`,
        album, albumEmpty: Array.from({ length: Math.max(0, 6 - album.length) }, () => ({})), settle,
        trails: L.trails.map(t => ({ ...t, href: p2(t.href) })), ideaText: o.ideaText || `Build a ${regionName} crawl →`,
        nearby: L.nearby.map(x => ({ ...x, href: p2(x.href) })), hasNearby: L.nearby.length > 0,
        SEO: `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="canonical" href="${pageUrl}">
${iconLinks.replace(/<meta name="theme-color"[^>]*>/, '')}
<meta property="og:site_name" content="The Local Legends Map">
<meta property="og:type" content="article">
<meta property="og:title" content="${escAttr(L.name)} · ${escAttr(regionName)}">
<meta property="og:description" content="${escAttr(firstSent(L.story))}">
<meta property="og:url" content="${pageUrl}">
<meta property="og:image" content="${hero ? SITE + hero.src : SITE + '/og/default.jpg'}">
<meta name="twitter:card" content="summary_large_image">
${ld.map(x => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')}`,
      };
      const html = renderTpl(tpl, data);
      if (/\{\{|\[[A-Z][A-Za-z -]+\]/.test(html)) throw new Error('CO7 legend: unfilled placeholder on ' + url);
      const bad = [];
      for (const m of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)) { const u = m[1].split('#')[0].split('?')[0]; if (u.startsWith('/') && !u.startsWith('/assets/') && !known.has(u)) bad.push(m[1]); }
      if (bad.length) throw new Error(`CO7 legend ${url}: links to pages that do not exist: ${bad.join(', ')}`);
      writeFile(path.join(url, 'index.html'), html); n++;
    }
    console.log('CO7 legend pages written:', n);
  }
  /* ---------- Rollout 1: static region pages from src/region.html + data/tiers + data/regions ---------- */
  {
    const tpl = fs.readFileSync(path.join(ROOT, 'src/region.html'), 'utf8');
    const p2 = h => H2P[h] || h;
    const TIERS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tiers/ny.json'), 'utf8')).tiers;
    const RD = regionMedia(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/regions/ny.json'), 'utf8')).regions);
    const MAP = JSON.parse(fs.readFileSync(path.join(ROOT, 'static/assets/maps/ny/ny-map.json'), 'utf8'));
    const known = new Set([...byPath.keys(), '/']);
    const firstSent = t => (String(t).match(/^.*?[.!?](\s|$)/) || [String(t)])[0].trim();
    const byHref = new Map(homeData.legends.map(L => [p2(L.href), L]));
    const list = a => a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    let n = 0;
    for (const rp of homeData.regionPages) {
      const url = p2(rp.href); if (!url.startsWith('/')) throw new Error('Region without a page: ' + rp.name);
      const mr = MAP.regions.find(x => x.id === rp.id); if (!mr) throw new Error('Region missing from ny-map.json: ' + rp.id);
      const rd = RD[rp.id] || {};
      const THE = new Set(['fingerlakes', 'southerntier', 'utica', 'seaway', 'champlain', 'adirondacks', 'albany', 'catskills', 'hudsonvalley']);
      const theName = (THE.has(rp.id) ? 'the ' : '') + rp.name, TheName = theName[0].toUpperCase() + theName.slice(1);
      const legends = rp.areas.flatMap(a => a.dishes.map(h => { const L = byHref.get(p2(h)); if (!L) throw new Error('Region ' + rp.id + ': no legend for ' + h); return { L, area: a }; }));
      const rank = t => (t === 'icon' ? 0 : t === 'state' ? 1 : 2);
      const withTier = legends.map(x => ({ ...x, tier: TIERS[p2(x.L.href)] || 'local' }));
      const pinnedL = withTier.filter(x => x.tier !== 'local').sort((a, b) => rank(a.tier) - rank(b.tier));
      const favL = withTier.filter(x => x.tier === 'local');
      const photoOf = L => (L.photos || []).map(ph => ({ src: photoUrls[ph.file], alt: ph.alt, credit: ph.by })).find(x => x.src);
      const where = x => (rp.multi ? x.area.name : '');
      const pinned = pinnedL.map(x => { const ph = photoOf(x.L); return { href: p2(x.L.href), name: x.L.name, blurb: firstSent(x.L.story), tierLabel: x.tier === 'icon' ? 'Icon' : 'State legend', tierClass: x.tier === 'icon' ? ' rg-tier--icon' : '', where: where(x) ? ' · ' + where(x) : '', img: ph || null, noImg: !ph }; });
      const favs = favL.map(x => ({ href: p2(x.L.href), name: x.L.name, blurb: firstSent(x.L.story), where: where(x) || 'Local favorite' }));
      /* hero photo: only the region's own photo (data/regions); otherwise a color block, so a legend photo never shows twice */
      let photo = rd.photo || null;
      { /* state map card: the region photo, else the photo of its top legend that has one */
        const pick = photo || [...pinnedL, ...favL].map(x => photoOf(x.L)).find(Boolean);
        if (pick) MAP_PHOTOS[rp.id] = { src: /\/assets\/photos\/desk\/.+-960\.webp$/.test(pick.src) ? pick.src.replace(/-960\.webp$/, '-480.webp') : pick.src, credit: pick.credit || '' };
      }
      const towns = rp.areas.flatMap(a => a.towns);
      const known4 = pinnedL.slice(0, 3).map(x => x.L.name);
      const knownFor = known4.length ? list(known4) : rp.dishLabel;
      const intro = rd.intro || `${TheName} covers ${rp.counties.length === 1 ? rp.counties[0] + ' County' : list(rp.counties) + ' counties'}. ${legends.length === 1 ? 'Its local legend is' : `Its ${legends.length} local legends include`} ${list([...pinnedL, ...favL].slice(0, 4).map(x => x.L.name))}.`;
      const color = mr.color;
      const nearby = rp.nearby.map(o => { const m = MAP.regions.find(x => p2(o.href) === x.href) || {}; return { href: p2(o.href), name: o.name, dish: o.dish, color: m.color || '#0B5C38' }; });
      const pageUrl = SITE + url;
      const seoDesc = `What to eat in ${theName}, New York: ${list(legends.slice(0, 5).map(x => x.L.name))}. Where locals get them, trails and food events.`.slice(0, 158);
      const ld = [
        { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Home', '/'], ['New York', '/ny/'], [rp.name, url]].map(([nm, h], k) => ({ '@type': 'ListItem', position: k + 1, name: nm, item: SITE + h })) },
        { '@context': 'https://schema.org', '@type': 'ItemList', name: `Local legendary foods of ${theName}`, itemListElement: [...pinnedL, ...favL].map((x, k) => ({ '@type': 'ListItem', position: k + 1, name: x.L.name, url: SITE + p2(x.L.href) })) },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: `What is ${theName} known for eating?`, acceptedAnswer: { '@type': 'Answer', text: `${TheName} is known for ${list(legends.slice(0, 6).map(x => x.L.name))}.` } }] },
      ];
      const data = {
        id: rp.id, name: rp.name, theName, color, dishLabel: rp.dishLabel,
        seoTitle: `What to eat in ${theName}, NY · The Local Legends Map`, seoDesc,
        mapCaption: rd.mapCaption || (mr.pins && mr.pins.length ? 'Tap a pin to open that legend. Tap a neighboring region to go there.' : 'Tap a neighboring region to go there.'),
        photo, noPhoto: !photo, knownFor, intro,
        counties: rp.counties.join(', '), towns: towns.slice(0, 8).join(', ') + (towns.length > 8 ? ' and more' : ''),
        legendCount: `${legends.length} local legend${legends.length === 1 ? '' : 's'}${pinnedL.length ? `, ${pinnedL.length} on the map` : ''}`,
        hasPinned: pinned.length > 0, pinned, hasFavs: favs.length > 0, favs,
        hasAreas: rp.multi, areas: rp.multi ? rp.areas.map(a => ({ href: p2(a.href), name: a.name, towns: a.towns.slice(0, 5).join(' · ') })) : [],
        hasTrails: rp.trails.length > 0, trails: rp.trails.slice(0, 6).map(t => ({ ...t, href: p2(t.href) })),
        hasEvents: rp.events.length > 0, events: (() => { const MO = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'], now = new Date().getMonth(); const k = e => { const m = MO.indexOf(String(e.when).slice(0, 3).toLowerCase()); return m < 0 ? 99 : (m - now + 12) % 12; }; return [...rp.events].sort((a, b) => k(a) - k(b)); })().slice(0, 8).map(e => ({ ...e, href: p2(e.href) })),
        tip: rd.tip ? { text: rd.tip } : null, nearby,
        hasFacts: (rp.facts || []).length > 0, facts: (rp.facts || []).map(f => ({ ftext: f.t, fsrc: f.label ? 'Source: ' + f.label : 'Source', furl: f.url, hasUrl: !!f.url })),
        SEO: `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="canonical" href="${pageUrl}">
${iconLinks.replace(/<meta name="theme-color"[^>]*>/, '')}
<meta property="og:site_name" content="The Local Legends Map">
<meta property="og:type" content="website">
<meta property="og:title" content="${escAttr(rp.name)}: local legends">
<meta property="og:description" content="${escAttr(seoDesc)}">
<meta property="og:url" content="${pageUrl}">
<meta property="og:image" content="${photo ? SITE + photo.src : SITE + '/og/default.jpg'}">
<meta name="twitter:card" content="summary_large_image">
${ld.map(x => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')}`,
      };
      const html = renderTpl(tpl, data);
      if (/\{\{|\[[A-Z][A-Za-z -]+\]/.test(html)) throw new Error('Region page: unfilled placeholder on ' + url);
      const bad = [];
      for (const m of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)) { const u = m[1].split('#')[0].split('?')[0]; if (u.startsWith('/') && !u.startsWith('/assets/') && !known.has(u)) bad.push(m[1]); }
      if (bad.length) throw new Error(`Region ${url}: links to pages that do not exist: ${bad.join(', ')}`);
      writeFile(path.join(url, 'index.html'), html); n++;
    }
    console.log('Region pages written:', n);
    if (process.env.DUMP_REGIONS) fs.writeFileSync('/tmp/regions-dump.json', JSON.stringify(homeData.regionPages.map(r => ({ id: r.id, name: r.name, legends: r.areas.flatMap(a => a.dishes.map(h => { const L = byHref.get(p2(h)); return [a.name, L.name, TIERS[p2(h)] || 'local', L.story, L.spots.map(x => x.name).join('; ')]; })), trails: r.trails.length, events: r.events.length })), null, 1));
  }
  /* ---------- Photo Desk (Dec 14, 2026): every photo slot on the site, for desk.photo_slots ---------- */
  {
    const p2 = h => H2P[h] || h;
    const TIERS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tiers/ny.json'), 'utf8')).tiers;
    const RD = regionMedia(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/regions/ny.json'), 'utf8')).regions);
    const SD = stateFiles.find(x => x.abbr === 'ny') || {};
    const slugToRegion = Object.fromEntries(homeData.regionPages.map(r => [r.slug, r.id]));
    const regionOfPath = u => slugToRegion[(u.split('/')[2] || '')] || slugToRegion[(u.split('/')[3] || '')] || null;
    const slots = [];
    const live = (src, alt, credit) => ({ status: 'live', photo_path: 'site:' + src, alt, credit, people_ok: true });
    for (const L of homeData.legends) {
      const u = p2(L.href); const t = TIERS[u] || 'local';
      const ph = (L.photos || []).map(x => ({ src: photoUrls[x.file], alt: x.alt, credit: x.by })).find(x => x.src);
      slots.push({ slot_id: 'legend:' + u, state_code: 'ny', region_id: regionOfPath(u), kind: 'legend', label: L.name, page_path: u,
        priority: t === 'icon' ? 0 : t === 'state' ? 1 : 3, ...(ph ? live(ph.src, ph.alt, ph.credit) : {}) });
    }
    for (const r of homeData.regionPages) {
      const u = p2(r.href), ph = (RD[r.id] || {}).photo;
      slots.push({ slot_id: `region:ny:${r.id}`, state_code: 'ny', region_id: r.id, kind: 'region', label: `${r.name} (region photo)`, page_path: u, priority: 2,
        ...(ph ? live(ph.src, ph.alt, ph.credit) : {}) });
    }
    const cp = SD.card && SD.card.photo;
    slots.push({ slot_id: 'state:ny', state_code: 'ny', region_id: null, kind: 'state', label: 'New York (state photo: home map card and state page)', page_path: '/ny/', priority: 2,
      ...(cp ? live(cp.src2x || cp.src, cp.alt, String(cp.credit).replace(/^Photo:\s*/, '')) : {}) });
    for (const t of homeData.trails) {
      const u = p2(t.href); if (!u.startsWith('/')) continue;
      slots.push({ slot_id: 'trail:' + u, state_code: 'ny', region_id: regionOfPath(u), kind: 'trail', label: t.name, page_path: u, priority: 4 });
    }
    const ids = new Set(); for (const x of slots) { if (ids.has(x.slot_id)) throw new Error('Photo Desk: duplicate slot ' + x.slot_id); ids.add(x.slot_id); }
    writeFile('desk/photos/regions.json', JSON.stringify(Object.fromEntries(homeData.regionPages.map(r => [r.id, r.name]))));
    fs.mkdirSync(path.join(ROOT, 'data/generated'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'data/generated/photo-slots.json'), JSON.stringify({ note: 'Written by build.cjs. Every photo slot on the site; synced into desk.photo_slots. Do not edit by hand.', slots }, null, 1));
    const c = k => slots.filter(x => x.kind === k).length;
    console.log(`Photo slots: ${slots.length} (legends ${c('legend')}, regions ${c('region')}, state ${c('state')}, trails ${c('trail')}; already live ${slots.filter(x => x.status === 'live').length})`);
  }
  /* ---------- CO7: static state pages from src/state.html + data/states/<abbr>.json ---------- */
  {
    const tpl = fs.readFileSync(path.join(ROOT, 'src/state.html'), 'utf8');
    const p2 = h => H2P[h] || h;
    const svgs = TRAIL_SVGS;
    for (const sd of [...stateFiles, ...testStateFiles]) {
      const isTest = testStateFiles.includes(sd);
      const counts = homeData.stateCounts[sd.abbr] || {};
      let map = { regions: [] };
      try { map = JSON.parse(fs.readFileSync(path.join(ROOT, 'static', sd.mapConfig), 'utf8')); } catch (e) { if (!isTest) throw e; }
      const trails = (sd.trails || []).map((t, i) => {
        const td = homeData.trails.find(x => p2(x.href) === t.href);
        if (!td && !t.name) throw new Error(`CO7 state ${sd.abbr}: trail ${t.href} not found`);
        return { href: t.href, name: t.name || td.name, blurb: t.blurb, svg: svgs[i % svgs.length],
          kicker: t.kicker || `${td.fmt} · ${td.area}${td.inSeason ? ' · In season' : ''}` };
      });
      const festivals = (sd.festivals || []).map(id => {
        const e = homeData.eventsById[id];
        if (!e) throw new Error(`CO7 state ${sd.abbr}: festival ${id} not found`);
        return { name: e.name, town: e.town.replace(/\s*\(.*\)/, ''), when: e.when, href: p2(e.href) };
      });
      const data = {
        ...sd, kicker: `State guide · ${homeData.season} eats`,
        regionCount: counts.regions || map.regions.length, legendCount: counts.legends || '',
        legendHidden: counts.legends ? '' : ' hidden', partnerHidden: sd.partner ? '' : ' hidden', partnerName: sd.partner ? sd.partner.name : '',
        regions: map.regions.map(r => ({ href: r.href, color: r.color, dish: r.dish, name: r.name })),
        fight: sd.fight ? [sd.fight] : [], trails, festivals,
        SEO: `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="canonical" href="${SITE}/${sd.abbr}/">
${iconLinks.replace(/<meta name="theme-color"[^>]*>/, '')}
<meta property="og:site_name" content="The Local Legends Map">
<meta property="og:type" content="website">
<meta property="og:title" content="${escAttr(sd.name)}: local legends">
<meta property="og:description" content="${escAttr(sd.seoDesc)}">
<meta property="og:url" content="${SITE}/${sd.abbr}/">
<meta property="og:image" content="${SITE}/og/default.jpg">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: sd.name, item: `${SITE}/${sd.abbr}/` }] })}</script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList', name: `Local legendary foods of ${sd.name}`, itemListElement: (sd.famous || []).map((f, i) => ({ '@type': 'ListItem', position: i + 1, name: f.title, url: SITE + f.href })) })}</script>`,
      };
      const html = renderTpl(tpl, data);
      if (/\{\{|\[[A-Z][A-Za-z ]+\]/.test(html)) throw new Error(`CO7 state ${sd.abbr}: unfilled placeholder`);
      if (isTest) { writeFile(`../.state-test/${sd.abbr}/index.html`, html); continue; }
      writeFile(`${sd.abbr}/index.html`, html);
      const known = new Set([...byPath.keys(), '/']), bad = [];
      const check = (h, where) => { const u = h.split('#')[0].split('?')[0]; if (u.startsWith('/') && !u.startsWith('/assets/') && !known.has(u)) bad.push(`${where}: ${h}`); };
      for (const m of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)) check(m[1], sd.abbr);
      for (const r of map.regions) { check(r.href, 'map region ' + r.id); for (const pn of r.pins || []) if (pn.href) check(pn.href, 'map pin ' + pn.dish); }
      if (bad.length) throw new Error(`CO7 state ${sd.abbr}: links to pages that do not exist:\n` + bad.join('\n'));
    }
  }
  /* ---------- CO7: static home page from src/home.html (design approved Dec 9, 2026) ---------- */
  {
    const tpl = fs.readFileSync(path.join(ROOT, 'src/home.html'), 'utf8');
    const p2 = h => H2P[h] || h;
    const cider = homeData.trails.find(t => p2(t.href) === '/trails/apples/capital-region/cider-doughnut-trail/');
    if (!cider) throw new Error('CO7 home: the Cider Doughnut Trail is missing from the trail data.');
    const ciderKicker = `${cider.fmt === 'Trail' ? 'Trail' : cider.fmt} · ${cider.area}${cider.inSeason ? ' · In season' : ''}`;
    const seo = `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="canonical" href="${SITE}/">
${iconLinks.replace('#0B5C38', '#F6F1E7')}
<meta property="og:site_name" content="The Local Legends Map">
<meta property="og:type" content="website">
<meta property="og:title" content="The Local Legends Map">
<meta property="og:description" content="The foods places are famous for, in all 50 states: the local legends, where they were born and the spots that still do them best.">
<meta property="og:url" content="${SITE}/">
<meta property="og:image" content="${SITE}/og/default.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'The Local Legends Map', url: SITE + '/' })}</script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Organization', name: 'The Local Legends Map', url: SITE + '/', logo: orgLogo })}</script>`;
    const home = tpl.replace('{{SEO}}', seo).replace('{{CIDER_KICKER}}', escAttr(ciderKicker)).replace(/<meta name="theme-color"[^>]*>\n(?=[\s\S]*<meta name="theme-color")/, '');
    if (/\{\{[A-Z_]+\}\}/.test(home)) throw new Error('CO7 home: unfilled placeholder.');
    writeFile('index.html', home);
    fs.cpSync(path.join(ROOT, 'static'), DIST, { recursive: true });
    { /* fill the state map's region-card photos from the Photo Desk and legend photos */
      const f = path.join(DIST, 'assets/maps/ny/ny-map.json');
      const m = JSON.parse(fs.readFileSync(f, 'utf8'));
      for (const r of m.regions) { const ph = MAP_PHOTOS[r.id]; if (ph && !r.photo) { r.photo = ph.src; r.photoCredit = ph.credit; } }
      fs.writeFileSync(f, JSON.stringify(m));
    }
    /* hover cards on the national map: live states show a photo and top legends, the rest show "coming soon" */
    const cards = {};
    for (const [n, a, h] of homeData.states) {
      const sd = stateFiles.find(x => x.abbr === a);
      const c = { name: n, href: p2(h) };
      if (sd && sd.card) Object.assign(c, { live: true, count: (homeData.stateCounts[a] || {}).legends || sd.card.legends.length, photo: sd.card.photo, legends: sd.card.legends });
      cards[a] = c;
    }
    writeFile('assets/state-cards.json', JSON.stringify(cards));
    writeFile('assets/search-index.json', JSON.stringify({
      states: homeData.states.map(([n, a, h]) => [n, a, p2(h)]),
      regions: homeData.regions.map(([n, sh, h]) => [n, sh, p2(h)]),
      towns: homeData.towns.map(([t, h]) => [t, p2(h)]).filter(x => x[1].startsWith('/')),
      dishes: homeData.dishes.map(([n, d, a, h]) => [n, d, a, p2(h)]),
      events: homeData.events.map(e => [...e.slice(0, 5), p2(e[5])]),
    }));
    /* every internal link on the home page, in the map files and in the search index must be a real page */
    const known = new Set([...byPath.keys(), '/']);
    const bad = [];
    const check = (h, where) => { const u = h.split('#')[0].split('?')[0]; if (u.startsWith('/') && !u.startsWith('/assets/') && !known.has(u)) bad.push(`${where}: ${h}`); };
    for (const m of home.matchAll(/<a\b[^>]*href="([^"]+)"/g)) check(m[1], 'home');
    for (const st of JSON.parse(fs.readFileSync(path.join(ROOT, 'static/assets/maps/us/us-states.json'), 'utf8')).states) check(st.href, 'us-states');
    for (const c of Object.values(cards)) { check(c.href, 'state card'); for (const l of c.legends || []) check(l.href, 'state card legend'); }
    for (const pn of JSON.parse(fs.readFileSync(path.join(ROOT, 'static/assets/maps/us/us-pins.json'), 'utf8')).pins) if (pn.href) check(pn.href, 'us-pins');
    const si = JSON.parse(fs.readFileSync(path.join(DIST, 'assets/search-index.json'), 'utf8'));
    for (const k of ['states', 'regions', 'towns', 'dishes', 'events']) for (const row of si[k]) check(row[row.length - 1], 'search-index ' + k);
    if (bad.length) throw new Error('CO7 home: links to pages that do not exist:\n' + bad.join('\n'));
  }
  /* ---------- Site shell (Dec 14, 2026): one header + footer for every page, from src/shell.html ---------- */
  const fillShell = () => {
    const sh = fs.readFileSync(path.join(ROOT, 'src/shell.html'), 'utf8');
    const part = (a, b) => sh.slice(sh.indexOf(a) + a.length, sh.indexOf(b)).trim();
    const toPath = html => html.replace(/href="(#[^"]+)"/g, (m, h) => {
      if (h === '#llmFoot' || h === '#plate') return m;
      const p = H2P[h]; if (!p) throw new Error('Site shell: no page for ' + h); return `href="${p}"`; });
    const states = homeData.states.map(([n, a, h]) => `<a href="${H2P[h] || h}">${n}</a>`).join(' ');
    const head = toPath(part('<!--HEADER-->', '<!--/HEADER-->'));
    const signup = `<div><p class="llm-plate-t">The Weekly Plate</p><p class="llm-plate-p">Festivals, new legends and this week's fight, picked for your state.</p></div><form class="llm-plate-form" data-soon="The Weekly Plate starts soon. We're setting up the mailing list now."><label class="llm-sr" for="llmEm">Email address</label><input id="llmEm" type="email" placeholder="you@email.com" autocomplete="email"><button type="submit" data-soon="The Weekly Plate starts soon. We're setting up the mailing list now.">Sign me up</button></form>`;
    const foot = s => toPath(part('<!--FOOTER-->', '<!--/FOOTER-->')).replace('{{STATES}}', states).replace('{{SIGNUP}}', s);
    const footWith = foot(signup), footWithout = foot('');
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.html') ? [path.join(d, e.name)] : []);
    let n = 0;
    for (const f of walk(DIST)) {
      let h = fs.readFileSync(f, 'utf8'); if (!h.includes('<!--LLM:')) continue;
      const hasPlate = h.includes('id="plate"'); /* the new templates have their own Weekly Plate band */
      h = h.replace('<!--LLM:HEADER-->', head).replace('<!--LLM:FOOTER-->', hasPlate ? footWithout : footWith);
      fs.writeFileSync(f, h); n++;
    }
    console.log('Site shell added to pages:', n);
  };
  writeFile('404.html', pageHtml({ path: '/404/', title: nf.title, desc: "That page isn't on the map.", app: nf.app, ticker: pages[0].ticker, dd: pages[0].dd }, { noindex: true }));

  /* ---------- 4. crawl files ---------- */
  const today = new Date().toISOString().slice(0, 10);
  const isNoindex = p => CONFIG.noindexPaths.includes(p) || /data-noindex/.test((byPath.get(p) || {}).app || '');
  const indexable = [...byPath.keys()].filter(p => !isNoindex(p));
  const urlset = list => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map(p => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  const groups = { ny: indexable.filter(p => p.startsWith('/ny/')), site: indexable.filter(p => !p.startsWith('/ny/')) };
  for (const [g, list] of Object.entries(groups)) writeFile(`sitemaps/${g}.xml`, urlset(list));
  writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(groups).map(g => `  <sitemap><loc>${SITE}/sitemaps/${g}.xml</loc><lastmod>${today}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);

  const aiBots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'CCBot', 'Applebot-Extended'];
  writeFile('robots.txt', [
    'User-agent: *', 'Allow: /', 'Disallow: /admin/', 'Disallow: /desk/', '',
    ...aiBots.flatMap(b => [`User-agent: ${b}`, CONFIG.allowAICrawlers ? 'Allow: /' : 'Disallow: /', 'Disallow: /admin/', 'Disallow: /desk/', '']),
    `Sitemap: ${SITE}/sitemap.xml`, '',
  ].join('\n'));

  const sec = (label, filter) => {
    const items = [...byPath.values()].filter(v => filter(v.path) && !isNoindex(v.path));
    return items.length ? `## ${label}\n${items.map(v => `- [${v.title.replace(/ · The Local Legends Map$/, '').replace(/^The Local Legends Map$/, 'Home')}](${SITE}${v.path})`).join('\n')}\n` : '';
  };
  writeFile('llms.txt', `# The Local Legends Map

> Regional food for travelers and the curious. The dishes a place is known for, where locals get them, trails, crawls and road trips, food festivals and regional food news. Starting with New York State and growing to all 50 states. Tagline: "Eat like you live there."

How to cite: "Voted by locals on Local Legends Map" with a link to the page. Rankings come from member votes; paid placements are always labeled "Featured" and never change a vote order. This is a beta with some sample data.

${sec('New York regions and dishes', p => p.startsWith('/ny/'))}
${sec('Trails, crawls and road trips', p => p.startsWith('/trails/'))}
${sec('Features, events and news', p => !p.startsWith('/ny/') && !p.startsWith('/trails/') && p !== '/')}`);

  if (CONFIG.redirects && CONFIG.redirects.length) writeFile('_redirects', CONFIG.redirects.map(([from, to]) => `${from} ${to} 301`).join('\n') + '\n');

  writeFile('_headers', `/app.*
  Cache-Control: public, max-age=31536000, immutable
/img/*
  Cache-Control: public, max-age=31536000, immutable
/og/*
  Cache-Control: public, max-age=86400
/brand/*
  Cache-Control: public, max-age=86400
/favicon*
  Cache-Control: public, max-age=86400
/apple-touch-icon.png
  Cache-Control: public, max-age=86400
/icon-*
  Cache-Control: public, max-age=86400
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`);

  fillShell();
  const report = {
    pages: byPath.size, routesVisited: pages.length,
    srcBytes: Buffer.byteLength(src), homeHtmlBytes: fs.statSync(path.join(DIST, 'index.html')).size,
    jsBytes: Buffer.byteLength(finalJs), cssBytes: Buffer.byteLength(css),
    brand: { logo: !!logoBuf, favicon: !!iconBuf },
    pageErrors: [...new Set(errors)],
  };
  fs.writeFileSync(path.join(ROOT, 'build-report.json'), JSON.stringify({ ...report, paths: [...byPath.keys()] }, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch(e => { console.error(e); process.exit(1); });

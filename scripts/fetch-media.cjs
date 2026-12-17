/* Photo Desk -> site (the live site's photo and video publisher). Runs in GitHub Actions (see .github/workflows/publish-media.yml).
 * 1. Reads what the Photo Desk has approved (public.site_media_export: only things that are already public).
 * 2. Downloads approved photos, makes 960px and 480px WebP copies in static/assets/photos/desk/.
 * 3. Saves each approved video's still image locally, so visitors never load anything from YouTube until they press play.
 * 4. Writes data/generated/media.json. If it changed, the workflow rebuilds and publishes the site.
 * Uses the publishable key, which is designed to be public. */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const crypto = require('crypto');

/* Where a post's preview picture lives. TikTok and YouTube give one openly; for Instagram and Facebook,
   Meta's advice (since Nov 2025) is to read it from the post page's own metadata. May not always work. */
const BOT_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
async function previewUrl(p) {
  if (p.platform === 'youtube') return `https://i.ytimg.com/vi/${p.embed_key}/hqdefault.jpg`;
  if (p.platform === 'tiktok') {
    const r = await fetch('https://www.tiktok.com/oembed?url=' + encodeURIComponent(p.url));
    if (!r.ok) return null; const j = await r.json(); return j.thumbnail_url || null;
  }
  const r = await fetch(p.url, { headers: { 'User-Agent': BOT_UA, 'Accept-Language': 'en-US' }, redirect: 'follow' });
  if (!r.ok) return null;
  const html = await r.text();
  const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  return m ? m[1].replace(/&amp;/g, '&') : null;
}

const URL = 'https://ajpcezctsouujqdwykwa.supabase.co';
/* The legacy anon key (public by design; same access as the publishable key). Photo storage needs it as a sign-in header. */
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFqcGNlemN0c291dWpxZHd5a3dhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMTEzNjUsImV4cCI6MjEwNjg4NzM2NX0.lW_ivOAEZ_X1hCks8w-5OB1WHUPGbH-OvpF0B68wUco';
const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'static/assets/photos/desk');
const MEDIA = path.join(ROOT, 'data/generated/media.json');
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };

async function get(url, opts) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, opts); if (r.ok) return r; if (r.status < 500) throw new Error(`${r.status} ${await r.text()}`); }
    catch (e) { if (i === 2) throw e; }
    await new Promise(res => setTimeout(res, 2000 * (i + 1)));
  }
  throw new Error('Failed: ' + url);
}

(async () => {
  const rows = await (await get(`${URL}/rest/v1/rpc/site_media_export`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: '{}' })).json();
  if (!Array.isArray(rows)) throw new Error('Unexpected answer from the Photo Desk');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const keep = new Set(), items = {};

  for (const r of rows) {
    const it = {};
    if (r.photo_path) {
      const base = path.basename(r.photo_path).replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
      const f960 = `${base}-960.webp`, f480 = `${base}-480.webp`;
      keep.add(f960); keep.add(f480);
      if (!fs.existsSync(path.join(OUT_DIR, f960)) || !fs.existsSync(path.join(OUT_DIR, f480))) {
        const enc = r.photo_path.split('/').map(encodeURIComponent).join('/');
        const buf = Buffer.from(await (await get(`${URL}/storage/v1/object/authenticated/photo-desk/${enc}`, { headers: H })).arrayBuffer());
        await sharp(buf).rotate().resize({ width: 960, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(OUT_DIR, f960));
        await sharp(buf).rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(OUT_DIR, f480));
        console.log('Photo:', r.slot_id);
      }
      it.photo = { src: `/assets/photos/desk/${f960}`, src480: `/assets/photos/desk/${f480}`, alt: r.photo_alt, credit: r.photo_credit, creditLink: r.photo_credit_link || null };
    }
    if (r.video_id) {
      const f = `yt-${r.video_id}.webp`; keep.add(f);
      if (!fs.existsSync(path.join(OUT_DIR, f))) {
        let buf = null;
        for (const q of ['maxresdefault', 'hqdefault']) {
          try { const res = await fetch(`https://i.ytimg.com/vi/${r.video_id}/${q}.jpg`); if (res.ok) { buf = Buffer.from(await res.arrayBuffer()); if (buf.length > 2000) break; } } catch (e) {}
        }
        if (buf) { await sharp(buf).resize({ width: 960, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(OUT_DIR, f)); console.log('Video still:', r.slot_id); }
      }
      it.video = { id: r.video_id, title: r.video_title || null, credit: r.video_credit, creditLink: r.video_credit_link || null,
        thumb: fs.existsSync(path.join(OUT_DIR, f)) ? `/assets/photos/desk/${f}` : '/og/default.jpg' };
    }
    if (it.photo || it.video) items[r.slot_id] = it;
  }

  /* approved social posts (Instagram, TikTok, Facebook, YouTube Shorts): embedded, never copied */
  const posts = await (await get(`${URL}/rest/v1/rpc/site_social_export`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: '{}' })).json();
  for (const p of posts) {
    let thumb = null;
    const tag = crypto.createHash('sha1').update(p.platform + '|' + p.embed_key + '|' + (p.cover_path || 'auto')).digest('hex').slice(0, 16);
    const f = `soc-${tag}.webp`, out = path.join(OUT_DIR, f);
    if (!fs.existsSync(out)) {
      let buf = null;
      try {
        if (p.cover_path) {
          /* 1. a cover uploaded in the Photo Desk */
          const enc = p.cover_path.split('/').map(encodeURIComponent).join('/');
          buf = Buffer.from(await (await get(`${URL}/storage/v1/object/authenticated/photo-desk/${enc}`, { headers: H })).arrayBuffer());
        } else {
          /* 2. the post's own preview picture */
          const src = await previewUrl(p);
          if (src) { const res = await fetch(src, { headers: { 'User-Agent': BOT_UA } }); if (res.ok) buf = Buffer.from(await res.arrayBuffer()); }
        }
        if (buf && buf.length > 2000) { await sharp(buf).rotate().resize({ width: 480, height: 746, fit: 'cover' }).webp({ quality: 76 }).toFile(out); console.log('Post picture:', p.slot_id, p.platform); }
      } catch (e) { console.log('No post picture for', p.platform, p.embed_key, '-', e.message || e); }
    }
    if (fs.existsSync(out)) { keep.add(f); thumb = `/assets/photos/desk/${f}`; }
    const it = items[p.slot_id] = items[p.slot_id] || {};
    (it.social = it.social || []).push({ platform: p.platform, key: p.embed_key, url: p.url, credit: p.credit, creditLink: p.credit_link || null, thumb });
  }

  /* tidy: remove files for photos that were replaced or taken down */
  for (const f of fs.readdirSync(OUT_DIR)) if (!keep.has(f)) { fs.unlinkSync(path.join(OUT_DIR, f)); console.log('Removed:', f); }

  const next = JSON.stringify({ note: 'Written by scripts/fetch-media.cjs from the Photo Desk. Approved photos and videos only. Do not edit by hand.', items }, null, 1) + '\n';
  const prev = fs.existsSync(MEDIA) ? fs.readFileSync(MEDIA, 'utf8') : '';
  const changed = next !== prev;
  if (changed) { fs.mkdirSync(path.dirname(MEDIA), { recursive: true }); fs.writeFileSync(MEDIA, next); }
  console.log(`Approved items: ${Object.keys(items).length}. Changed: ${changed}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
})().catch(e => { console.error(e.message || e); process.exit(1); });

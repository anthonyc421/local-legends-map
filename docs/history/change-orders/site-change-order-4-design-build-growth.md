# Change Order #4: Travel Diary design refresh + real pages + growth features

**Paste this into the site-build chat along with the newest index.html.** It replaces Change Order #3 (which said "don't change colors"; that decision is now made). Work in the order of the parts below.

> The Local Legends Map is live in beta at https://locallegendsmap.com. This change order does three things: (1) restyles the site in a brighter "Travel Diary" look, (2) keeps the source compatible with the static-page build that gives every region, dish and trail its own real address, and (3) adds the growth features from Change Order #3. Keep every existing feature, page, data item and route working: maps, trails, votes, Featured logic, the Guide mascot, the beta notice and everything from Change Orders #1–#2. Return the full updated index.html and a list of every change.

---

## Part 1: Ground rules
- **Restyle, don't remove.** Every existing section, page, link and feature stays. If a section has no place in the new home layout, keep it lower on the page in the new style.
- **No fake content.** Never invent votes, scores, quotes, reviews, follower counts or stats. Missing data uses bracketed placeholders like [VOTES], [DATE], [HOURS]; sections that would only show placeholders stay hidden behind a flag.
- **Earned vs. paid stays separate.** Paid items are always labeled "Featured" or "Sponsored," never show a rank or score, and never change a vote order.
- **Mobile first:** 375px, 44px+ tap targets, no horizontal scroll. Check dark mode.
- **Code blocks:** new CSS in `/* === CO4 === */`, new JS in `// === CO4 ===`, settings in one `CO4_CONFIG` object.
- If something conflicts with the existing build, keep the existing behavior and list the conflict.

## Part 2: The Travel Diary design

### 2.1 Feel
Bright, clean, outdoorsy travel journal: bold color fields, big condensed white headlines, rounded photos and cards, lots of white space. Replaces the kraft-paper Field Guide look. Keep the brand motifs (push pins, trail string, ticket-style trail cards, passport stamps, plate rating) but recolor them in the new palette.

### 2.2 Color tokens (replace the existing palette variables)
```css
:root{
  --green:#107B4C;      /* primary buttons, arrow circles, footer */
  --green-dark:#0B5C38; /* hover, small green text on white */
  --orange:#ED7912;     /* crawl/trail cards, map pins, trail string, logo shield */
  --orange-text:#C9620A;/* orange TEXT on white (the bright orange fails contrast as text) */
  --yellow:#F1C50E;     /* footer accents, highlights, badges */
  --blue:#478AC9;       /* timelines, info accents (not small text) */
  --blue-text:#2F6FAE;  /* blue TEXT on white */
  --sky:#ADCCE9;        /* map water, photo placeholders */
  --land:#FFF4C7;       /* map land */
  --ink:#111111;        /* headings and body text */
  --text-2:#3D3D3D;     /* secondary text */
  --rule:#D4D4D4;       /* hairlines, input borders */
  --bg:#FFFFFF;         /* page background */
  --surface:#F7F9F7;    /* soft panels */
  --hero:linear-gradient(170deg,#0B7568 0%,#138A57 38%,#9BBF2A 62%,#F1C50E 80%,#F0A01A 100%);
  --r-card:30px; --r-photo:40px; --r-pill:999px;
}
```
Dark mode (`@media (prefers-color-scheme: dark)` and `[data-theme="dark"]`): bg `#111915`, surface `#1A2620`, ink `#F2F5F1`, text-2 `#B9C4BE`, rule `#2E3B34`, green `#2FA66E`, orange-text `#F59A4A`, blue-text `#7FB2E5`; orange cards keep `#ED7912` with ink text; the hero gradient stays.

**Contrast rules:** never white text on orange or yellow (use ink); use `--orange-text` and `--blue-text` for text on white; white text on green, the hero gradient's teal/green half, and dark panels only. Body text at least 4.5:1.

### 2.3 Type
- **Headlines, labels, buttons, nav:** Oswald 600/700, uppercase on H1/H2 and labels, letter-spacing 0.1–0.24em on small labels.
- **Body:** Libre Franklin 400/600/800, 17px minimum, line-height ~1.55.
- **Wordmark and pull quotes only:** Fraunces 800.
- Retire Literata, Caveat and Special Elite if they are still loaded. Load only these three families, with `display=swap`.

### 2.4 Components
- **Buttons:** pills (`--r-pill`), min height 48px. Primary = green with white text; on the hero = white with ink text; secondary on dark = 2px white outline.
- **Section label + heading:** small green spaced-caps label ("DESTINATION GUIDES"), then a big Oswald uppercase heading (`clamp(40px,5vw,56px)`).
- **Trail / crawl cards:** solid orange (`--orange`), `--r-card` corners, 14px inner padding, rounded photo on top (22px corners), ink text, white pill button "Read the trail." Keep the existing ticket/vote details inside the card.
- **Destination rows:** hairline-separated list: `[DATE or season] ORANGE CITY NAME`, one line of signature dishes, green circle arrow on the right.
- **Itinerary / trail timeline:** orange stop dots with a pale ring, a thin blue line connecting them, blue spaced-caps time label, Oswald stop name, one line of detail.
- **Quote cards:** white, `--r-card`, round photo with a yellow ring, Fraunces quote, green name line.
- **Photos:** rounded (`--r-photo` for large, 22–30px for cards). No hard drop shadows, no paper textures.
- **Featured / Sponsored tag:** small pill, ink background, yellow text, always visible on paid items.
- **Maps:** water `--sky`, land `--land`, region borders green, pins orange with a white ring, trail string orange (dashed on overview maps). Keep the region tint colors but lighten them to sit on the new land color. Keep map interactions exactly as they are.
- **Header:** on the home page, the nav sits on the hero gradient with white links and a white "Sign in" pill. On inner pages, a white header with ink links and a thin green bottom rule.
- **Footer:** solid green, white text, yellow accents, newsletter signup with a yellow button.

### 2.5 Home page layout (top to bottom)
1. **Hero (gradient):** kicker "A LOCAL FOOD TRAVEL DIARY · ALL 50 STATES"; H1 "Eat like you live there."; one-sentence intro; **search box** ("Where are you headed?") with quick chips below (Wings · Pizza · Fall festivals · This weekend · region chips from data); buttons "Explore the map" and "Build a crawl"; the existing state/US map in a white rounded frame on the right (stacks below on phones).
2. **This weekend** strip (Part 4.2).
3. **Destination guides:** the regions as destination rows (signature dishes from data). "All of New York →" link.
4. **Crawls & road trips:** "Grab the crew. Hit the road." with the top trails as orange cards (existing Top trails data and order; Featured rules unchanged).
5. **One day like a local:** one official trail shown as the itinerary timeline, with "Save this day as a crawl."
6. **What locals say** (gradient band with quote cards): **hidden** (`CO4_CONFIG.features.localQuotes=false`) until real member comments exist. Never placeholder quotes on the live site.
7. Remaining existing home sections (news, events, Guide mascot, beta notice, feedback, etc.) in the new style, in their current order.
8. **Footer.**

### 2.6 Inner pages
Apply the same tokens and components to region, dish, trail, road trip, events, news, vote, programs and feature pages: Oswald uppercase H1 in a page header, orange trail cards, destination-row lists, timeline for trail stops, rounded photos, green buttons. Layouts and content stay as they are.

## Part 3: Keep the source compatible with the static-page build

The deploy is now made by `build.cjs` (saved in the project at `claude/build/build.cjs`). It takes your single index.html and outputs a folder with one real page per route (`/ny/buffalo-niagara/`, `/trails/wings/buffalo-niagara/buffalo-wing-crawl/` and so on), each with its own title, description, canonical, share tags and breadcrumbs, plus a sitemap, robots.txt, llms.txt, 404 page, favicon and cache headers. The tested result loads in about 1 second on a slow phone instead of 1.6, downloads about 65 KB instead of 266 KB, and the page no longer jumps while loading.

To keep that working, the source must follow these rules:
1. **Stay a single index.html** with one `<style>` block and the app in the last `<script>` block.
2. **Keep this router line exactly:** `const h=(location.hash||"#home").slice(1)||"home";`
3. **Keep this title line exactly:** `document.title=page.title==="HOME"?"The Local Legends Map":page.title+" · The Local Legends Map";`
4. **Every page function returns `{path, title, html}`**, with `path` the clean URL (lowercase, hyphens, trailing slash). New pages need a `#hash` route in `route()` and a `path`, and must be linked from somewhere (nav, footer or another page). The build finds them automatically.
5. **Photos stay in `const PHOTO_DATA={...}` on one line** (filename → data URI). The build turns them into WebP files.
6. **Keep the ids** `#app`, `#ticker`, `#ddpanel`, `#urlchip`, `#tq`, `#topSearch`.
7. **Content that should be searchable must be in the page's `html`** (answer blocks, quick facts, Q&A). Content added later by scripts isn't captured.
8. **Internal links stay as `#hash` links** in the source. The build and a small runtime script turn them into real addresses.

If any of these must change, list it in the change notes so `build.cjs` can be updated.

## Part 4: Growth features (from Change Order #3)

### 4.1 Answer-ready content (for Google and AI answers)
On every region, dish, trail and event page, inside the page `html`:
- **Answer first:** a 40–60 word plain answer under the H1. Patterns: region "What is [region] known for eating?"; dish "Where do locals get [dish] in [region]?"; dish origin "Where was [dish] invented?"; trail "What's on the [trail]?"; event "When is [event] and what's there?"
- **Quick facts box:** name, town, address, hours, season, price range, signature order, Born Here / Local Gem status, "Last checked: [DATE]." Only fields that exist; omit the rest.
- **Short Q&A (3–5):** best time to go, open year-round, what locals order, family-friendly, parking. Skip any question the data can't answer.
- **JSON-LD added inside the page** where data exists: `ItemList` (trail stops, "best [dish] in [region]"), `TouristTrip` (trails), `Event` (events), `FAQPage` (the Q&A). No `aggregateRating` until real votes exist. (The build already adds `BreadcrumbList`, `WebSite` and `Organization`.)
- Wording everywhere: "voted by locals on Local Legends Map," never "we rank" or "our pick."

### 4.2 Planner and organizer tools
- **Hero search + chips** (Part 2.5).
- **This weekend strip:** next 7 days of events for a chosen region, 3–6 cards, "See all events →". Region remembered in localStorage (try/catch).
- **Plan a Trip** (`#plan`, path `/plan/`): pick a region and dates → events in that window, trails in that region, in-season items, legends worth a stop. "Save as a crawl" (existing builder), "Share" (choices in the URL), and a clean print style. No accounts.
- **Seasonal guides** (`#season-[id]`, paths like `/seasons/fall-food-trips-new-york/`): built from season tags in the data (fall, holiday, Lent fish fry, maple, summer festivals), each with answer-first copy, matching trails and events, and one sponsor slot.
- **Organizer hub** (`#organizers`, `/organizers/`): Submit an event (free), Host or build a crawl, Get featured (→ sponsors page), plus the earned-vs-paid rules. Buttons use form URLs from `CO4_CONFIG`; hide any whose URL is still a placeholder.

### 4.3 Sponsor and ad slots
- Render from a `SPONSORS` data object (empty by default). Slot types: **Presented by** (trail or seasonal guide), **Featured Stop** (existing trail-builder logic), **Sponsored seasonal guide** banner, **Newsletter sponsor** line, **Event spotlight** card in This weekend.
- Every slot is labeled, never shows a rank or score, never gets a share card or "Cite this," and reserves its space so the page doesn't jump.
- Empty slots are hidden, except one small "Sponsor this trail →" text link on trails and guides.
- **Businesses & sponsors page** (`#sponsors`, `/sponsors/`): who visits (the personas in plain words), the slot types with [PRICE] placeholders, the earned-vs-paid promise, and an inquiry button. Show audience stats only when real numbers exist.
- No outside ad networks.

### 4.4 Social-ready images (in the new design)
- **Share card** (from Change Order #2) in the Travel Diary style: hero gradient or white background, Oswald headline, orange accent, "LocalLegendsMap.com · Voted by locals." Two sizes: **Story 1080×1920** (keep text out of the top and bottom 250px) and **Feed 1080×1350**.
- **Event cover 1200×628** on event pages with a "Download for Facebook event" button for organizers.
- Headlines at least ~7% of image height; max ~12 words per card.
- No cards for Featured or sponsored items. UTM tags on every share and download link.

## Part 5: Config
```js
const CO4_CONFIG = {
  features: { localQuotes:false, thisWeekend:true, planTrip:true, seasonalPages:true, organizerHub:true, sponsorSlots:true, sponsorPage:true, shareCardFeed:true },
  forms: { submitEvent:"[EVENT SUBMIT FORM URL]", hostCrawl:"[HOST A CRAWL FORM URL]", sponsorInquiry:"[SPONSOR INQUIRY FORM URL]" },
  social: { facebook:"[FACEBOOK PAGE URL]", instagram:"[INSTAGRAM URL]" }
};
```

## Part 6: Done checklist
- [ ] New palette, type and components applied site-wide; Literata, Caveat and Special Elite removed.
- [ ] Home page in the Part 2.5 order; no existing feature lost; "What locals say" hidden.
- [ ] Contrast rules met (no white text on orange or yellow); dark mode checked; 375px checked.
- [ ] Maps recolored, interactions unchanged.
- [ ] Part 3 rules followed (router and title lines untouched, every page has a path, new pages linked).
- [ ] Answer, quick facts and Q&A blocks inside page html, with placeholders only where data is missing.
- [ ] This weekend, Plan a Trip, seasonal guides, organizer hub and sponsors page work on mobile.
- [ ] Sponsor slots labeled, never ranked, hidden when empty, no layout shift.
- [ ] Share card in both sizes and event cover use the new design.
- [ ] No invented numbers or quotes anywhere; full change list provided.

## After the builder returns the file
Give the new index.html back to Claude in this project. Claude runs `build.cjs` and `test.cjs` (saved under `claude/build/`), checks every page, deploys a preview, and then publishes to locallegendsmap.com once Tony approves.

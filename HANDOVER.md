# HANDOVER — جیرفت گزارش (jiroftgozaresh.ir)

Technical handover / disaster-recovery notes for the Persian local-news site **جیرفت گزارش** (Jiroft and south Kerman, Iran).
Read this whole file before changing anything. It contains **no secrets**: every credential is only named with the place it is kept.
State as of **2026-12-31** (live Worker version `ae534917`, service worker `jg-v40`).

---

## 1. What the site is

A single-page Persian (RTL) news site with server-side rendering for SEO and a built-in newsroom (editor) at `/?admin=1`.

Public features: animated red/navy header, breaking-news bar (`urgent` < 24 h), news ticker, 3-slide hero, 3D tilt cards, sections
(سیاسی، اجتماعی، اقتصادی، فرهنگ، کشاورزی، راه‌ها، آموزش، سلامت، حوادث، ویژه خبری … + چندرسانه‌ای, گزارش تصویری), story pages `?news=<id>` and short
links `/n/<id>`, photo galleries + lightbox, uploaded video (MP4/WebM/MOV ≤ 60 MB) or Aparat/YouTube embeds, tag search `?q=`, archive and
reporter pages, about/contact, views + most-read, moderated comments, polls, banner ads + ad-request form, crop prices, weather
(Open-Meteo → met.no fallback), prayer times (computed, Tehran method), dark mode, accessibility panel, PWA, Telegram/WhatsApp/Eitaa/Bale
share, Instagram story poster (1080×1920 canvas), print view, sitemap.xml, rss.xml, robots.txt, NewsArticle/WebSite JSON-LD,
e-Rasaneh trust seal (ID 100831) in every footer, Google Search Console verification meta tag.

Editor (`/?admin=1`, footer link «ورود تحریریه»): username + password login (server-verified, PBKDF2 hash in KV `admin`), write/edit/delete
stories, drafts (photos in IndexedDB), photo upload (kept original when web-ready ≤2048px ≤1.5 MB, else 2048px WebP .88 / JPEG .90, 800px
thumbs), gallery up to 12, video upload in 8 MB chunks, one-click «انتشار روی سایت», RSS collector «دریافت خبر» (drafts only), stats,
storage gauge, comment moderation, ad-request inbox, site settings, change username/password, **«دانلود پشتیبان»** (JSON backup of
stories text, settings, comments, votes, views, ad requests — no photos/videos).

## 2. Architecture

```
Visitor (Iran)
  → ArvanCloud CDN (free plan; NS j.ns.arvancdn.ir / p.ns.arvancdn.ir; Let's Encrypt cert, auto-renew; caches /img/*.jpg, /media/*.mp4, assets)
     A record @ → 104.21.16.1 (a Cloudflare anycast IP), Host header stays jiroftgozaresh.ir; www CNAME → apex
  → Cloudflare zone jiroftgozaresh.ir (Free; zone id 61c15d493c5271cf006cfdab25d4eb46; status active but NOT authoritative —
     NS point to Arvan, so Cloudflare may mark it "moved" and later delete it → see §8 "Cloudflare zone moved")
  → Worker `jiroftgozaresh` (custom domains jiroftgozaresh.ir + www.jiroftgozaresh.ir; also jiroftgozaresh.emadmir13680.workers.dev, noindex)
       ├─ KV namespace `jiroftgozaresh-news` (binding NEWS, id b28a35783e7a43c29393bda68ce23674)
       └─ Durable Object class SiteDB (SQLite, binding SITEDB, single instance idFromName('main'))
```

The Worker embeds all static files (index.html, sw.js, manifest, assets) — there is no Pages/static hosting in the live path.
(Pages direct upload failed through the original builder's proxy, so everything is one Worker.)

Visitor IP: Arvan's `ar-real-ip` is trusted only when the request comes from Arvan edge ranges / ASN 202468, 205585, 208006 (`viaArvan` in
`functions/_lib.js`). `/api/edge` shows what the Worker sees (diagnostics).

## 3. Repository layout (github.com/emad7405/jiroftgozaresh, branch `main`, PUBLIC repo)

| Path | What |
|---|---|
| `index.html` | the whole front-end + editor (~196 KB, vanilla JS, no build step) |
| `sw.js` | service worker (`CACHE='jg-vN'`) |
| `manifest.webmanifest`, `assets/` | PWA manifest, logo, background images, Vazirmatn fonts (OFL), icons |
| `news.json` | empty fallback feed (`[]`); live stories are in KV `news` |
| `functions/_lib.js` | shared server helpers (json, PBKDF2 password, lockout, Arvan IP trust, video GC) |
| `functions/api/{news,publish,setup,vid}.js`, `functions/api/img/[id].js` | API handlers (Pages-Functions style, re-used by the Worker) |
| `cloudflare/main.js` | Worker entry: routing, static files, SSR meta, /img, /media, /n, sitemap/rss/robots, security headers/CSP |
| `cloudflare/extra.js` | SiteDB Durable Object + views/comments/polls/site settings/weather/collector/admin API + SEO |
| `cloudflare/build.sh` | copies repo files into `cloudflare/src/` (git-ignored) for wrangler |
| `cloudflare/wrangler.toml` | Worker config (account id, KV id, DO binding + migration `v1`) |
| `tests/` | jsdom UI tests (`t20`–`t25`, harness `h.js`, fixture `real.json`), local worker batteries `srvtest.sh`, `vidtest.sh` |
| branch `backup-old-design` | the previous (pre-redesign) site, kept for reference |

## 4. Data

**KV `NEWS`** (Workers KV free: 1 GB storage, 1,000 writes/day, 100,000 reads/day):

| Key | Content |
|---|---|
| `news` | JSON array of all stories (`id,title,lead,body,section,tags,pic,thumb,gallery,video,vfile,poll,urgent,source,srcurl,author,rank,stamp,updated…`) |
| `site` | site settings (about, owner, contacts, socials, crop prices, ads) |
| `img:<id>` | photo bytes, metadata `{type,size}`; `img:<id>-t-<x>` = thumbnail; `img:ad-…` = ad banners |
| `vid:<id>` | video manifest `{type,size,chunk,count,at,done}`; `vidc:<id>:<n>` = 8 MB chunks; `vidt:<id>` = unfinished upload |
| `admin` | **secret** — editor username+password PBKDF2 hash. Never export or share. |
| `collect`, `wx` | caches (RSS collector, weather) — rebuilt automatically |

**Durable Object SiteDB** (SQLite): `views(id,day,n)`, `comments(cid,id,name,text,at,ok,ip-hash)`, `votes(id,opt,voter)`,
`adreqs(rid,name,phone,biz,slot,msg,at,ip-hash,seen)` — lasting; `seen`, `fails` (login lockout), `locks`, `edges` — short-lived.

**Backups**
- Editor button «دانلود پشتیبان» (stats tab) = `POST /api/admin {action:'export'}` → JSON with `db`, `news`, `site` (no binaries).
- Full backup (photos, videos too): KV via Cloudflare API (`GET …/storage/kv/namespaces/<id>/keys` then `/values/<key>`), plus the export
  above for the DO. A packaged backup with `restore.sh` (KV upload via API with metadata, checksum check, then DO import through
  `POST /api/admin {action:'import', db}` with editor credentials; `INSERT OR IGNORE`) was made on 2026-12-31 and is kept by the owner.
- Photos/videos uploaded before 2026-12-31 are stored only as ≤1280px q.72 copies — originals are not on the server.

## 5. Build, test, deploy

```bash
git clone https://github.com/emad7405/jiroftgozaresh && cd jiroftgozaresh/cloudflare
npm install                      # wrangler 4.x
export CLOUDFLARE_API_TOKEN=…    # Workers Scripts Edit + Workers KV Edit (+ Account read); never commit/paste it
bash build.sh                    # → cloudflare/src
npx wrangler dev --local --port 8799 --var SETUP_CODE:testcode123   # local, empty KV/DO
npx wrangler deploy              # live; prints the new Version ID
```
Tests: `cd tests && npm i && node t20.js` … `node t25.js` (jsdom, mock API; each prints a JSON object of checks),
`bash srvtest.sh` (security/validation battery against local wrangler dev), `bash vidtest.sh` (video upload/Range/GC; needs an mp4 in `F=`).
Also check in a real browser at 390 px and 1280–1366 px, and through Arvan (`https://jiroftgozaresh.ir`), not only workers.dev.

**Release rule (every front-end change):** bump `CACHE` in `sw.js` (`jg-v40` → `jg-v41`) **and** `register('sw.js?v=40')` in
`index.html` (→ `?v=41`) — Arvan caches `.js` for 12 h. Next release = **v41**. Commit message names the sw version and the Worker version.
After deploy: purge Arvan cache only if assets changed; verify `curl -s https://jiroftgozaresh.ir/sw.js?v=41 | head -1`.

**Rollback:** `npx wrangler deployments list` then `npx wrangler rollback <version-id>` (or Dashboard → Workers → jiroftgozaresh →
Deployments → previous → Rollback). KV/DO data are not rolled back. Recent versions: `ae534917` (2026-12-31, backup export) ←
`bce8ef13` (photo quality) ← `f20f9d96` ← `731bf0ab` ← `819c6a3a` ← `5c14fb20`.

Secrets: Worker secret `SETUP_CODE` (one-time code to set the first editor password). No other runtime secrets.

## 6. Conventions and decisions (keep them)

- Persian UI, RTL, Vazirmatn; design = live red (#E3162F) + navy (#081634), animated header/hero, 3D cards. Light/plain, dark-gold luxury and
  "Kufi/arch" designs were **rejected** by the owner.
- Separators in meta lines are a thin red bar (`.msep`), never «·» (looks like Persian zero).
- Editing a published story keeps its original date and position (adds `updated`).
- Region field removed from editor and public display (old stored values kept). Place sections جیرفت/عنبرآباد/جنوب کرمان removed; old
  `?page=` links 301 to home.
- Photos served at `/img/<id>.jpg` (Arvan caches extension paths; it BYPASSes `/api/*`). Videos at `/media/<id>.mp4` with Range/206.
- `www` 301 → apex; workers.dev sends `X-Robots-Tag: noindex`; canonical is always `https://jiroftgozaresh.ir/…`.
- Google Search Console verification `<meta name="google-site-verification" …>` must stay in `index.html` `<head>`.
- e-Rasaneh seal script stays in every footer (verifies only from Iranian IPs on the licensed domain).
- **Never re-add** read-aloud / AI voice (removed at owner's request). **Never** auto-publish scraped news or strip logos/watermarks
  from others' images (copyright / press law) — the collector only fills drafts. Push notifications skipped (FCM blocked in Iran).
- No new public endpoints that expose data; admin actions go through `POST /api/admin` with editor credentials (`user\u0001pass`) and the
  per-IP lockout (8 wrong tries / 15 min).

## 7. Accounts and where credentials live (no secrets here)

| Service | Purpose | Account / login | Cost / limits |
|---|---|---|---|
| GitHub `emad7405/jiroftgozaresh` | source code | emadmir13680@gmail.com, "Continue with Google" | free |
| Cloudflare account `4d1e15730024b1db2414dc0ff0b97cdc` | Worker, KV, DO, zone | emadmir13680@gmail.com, email + password (owner keeps it); API token "jiroftgozaresh deploy" in the owner's Hark vault | free: 100k requests/day, KV 1 GB, 1k writes/day |
| ArvanCloud | CDN/DNS/SSL in Iran | Emadmir13680@gmail.com (owner's password manager / Hark vault) | Basic free; no custom Host header, one origin IP |
| IRNIC (nic.ir) | registry for jiroftgozaresh.ir | handle em69548-irnic; secret question answer kept by owner | renewal fee |
| Google Search Console | indexing | emadmir13680@gmail.com | free |
| e-Rasaneh | press license seal 100831 | owner | — |
| Editor | `/?admin=1` | username + password set by owner; reset via `SETUP_CODE` | — |

Ask the owner for credentials through a secure channel (password manager / vault form), **never in chat**.

## 8. Emergency playbook

1. **Site down** — check in order: `https://jiroftgozaresh.ir` (header `server: ArvanCloud`?) → Arvan panel (domain active, A @ = 104.21.16.1,
   SSL valid) → `https://jiroftgozaresh.emadmir13680.workers.dev` (Worker alive?) → Cloudflare zone status (active?) and Worker custom domains →
   `wrangler tail` for errors → rollback (§5).
2. **Cloudflare zone shows "Moved"/deleted** (biggest structural risk): Arvan still sends Host jiroftgozaresh.ir to a Cloudflare IP, which
   only works while the zone exists. Fixes: (a) Cloudflare for SaaS on a zone the owner controls on Cloudflare NS (e.g. nabzesardo.ir):
   custom hostname jiroftgozaresh.ir → Worker route, TXT verification records added in Arvan DNS; (b) Arvan paid plan with custom Host
   header → origin workers.dev; (c) temporarily move NS back to Cloudflare (slow in Iran).
3. **Domain** — renew at nic.ir before expiry; NS must stay j/p.ns.arvancdn.ir.
4. **Editor locked out** — wrong tries: wait 15 min. Forgot password: `npx wrangler kv key delete admin --namespace-id b28a35783e7a43c29393bda68ce23674 --remote`,
   then `npx wrangler secret put SETUP_CODE` (new long random code), open `/?admin=1`, enter code + new username/password.
5. **Storage full** (KV 1 GB; editor stats shows the gauge): delete old videos, use Aparat/YouTube links, or move media to Arvan Object
   Storage (5 GB free) / R2.
6. **Photos/videos broken** — test `/img/<id>.jpg` and `/media/<id>.mp4` directly and via workers.dev; check KV keys exist; purge Arvan cache.

## 9. Moving to a new Cloudflare account

Create account → `npx wrangler kv namespace create NEWS` → put the new id + account id in `wrangler.toml` → `npx wrangler deploy`
(creates the SiteDB DO via migration v1) → `wrangler secret put SETUP_CODE` → restore KV from the backup (`restore.sh`) → set editor
password at `/?admin=1` → `restore.sh --db-only` (comments/views/polls/ad requests) → add zone jiroftgozaresh.ir (or SaaS hostname) and
Worker custom domains → in Arvan set the A record to the new Cloudflare IP the zone/hostname answers on → test → Search Console needs no
change (it verifies by meta tag on the same URL).

## 10. Open items (2026-12-31)

- Cloudflare zone may go "moved" (§8.2) — permanent fix not done yet.
- IRNIC expiry shown hidden in WHOIS; registered 2026-12-28 for one year (expires ~2027-12-28) — confirm in nic.ir panel.
- Editor password is weak (owner-chosen) — change it. Chat messages where passwords were typed should be deleted.
- Repo is public (GitHub Pages copy at emad7405.github.io/jiroftgozaresh is stale/unused) — consider disabling Pages and making the repo private.
- Unused, can be deleted: Netlify site jiroftgozaresh (proxy), Cloudflare Pages project jiroftgozaresh (old design, D1), Worker `emad`.
- `/api/edge` diagnostics route can be removed. Bing Webmaster Tools import from GSC not done.
- 6 older stories filed under سیاسی need re-categorising; story «نخستین شهربازی…» has a repeated paragraph.
- e-Rasaneh seal renders empty from foreign IPs — verify from an Iranian connection.

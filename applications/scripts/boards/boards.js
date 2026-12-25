#!/usr/bin/env node
// StepStone + Indeed search through a dedicated, signed-in Chrome profile.
//
// Why this exists: both boards block plain HTTP (StepStone "Challenge Validation", Indeed 403 / Cloudflare),
// so they only work in a real, signed-in browser. The Playwright MCP has exactly one such browser per
// workspace, and a second Claude session (or a batch-apply run) that is using it locks everyone else out.
// That is why searches kept ending with "StepStone and Indeed not searched". This script has its own
// profile, so it never competes with the MCP browser, and when two runs overlap the second one works from a
// snapshot of the profile instead of failing.
//
// It never solves, clicks through or bypasses a challenge: it only waits for one to clear on its own, the
// way a person would, and reports it if it doesn't.
//
// Usage (from the repo root, Git Bash or PowerShell):
//   node applications/scripts/boards/boards.js setup [--force]   copy the MCP browser's signed-in profile once
//   node applications/scripts/boards/boards.js status            check both boards (signed in, no challenge)
//   node applications/scripts/boards/boards.js login             Indeed email-code sign-in (see --help)
//   node applications/scripts/boards/boards.js search --track ft|ws --hours 24 --out DIR [--boards stepstone,indeed]
//   node applications/scripts/boards/boards.js details --in cands.json --out details.json
//
// Exit codes: 0 ok, 2 bad usage, 3 Indeed needs sign-in (run `login`), 4 challenge did not clear,
//             5 the board's edge blocks this connection ("Access Denied" / 403 on every page), 1 other error.
//
// StepStone geo-blocks connections from outside Germany/EU with an Akamai 403 "Access Denied" on every page
// (seen 2026-12-19 while the candidate was in Tunisia). That is exit 5; it works again from a German connection.
// Pacing is deliberate (StepStone 1.5-3s, Indeed 2-3.5s per page) to stay polite; do not speed it up.

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const HERE = __dirname;
const REPO = path.resolve(HERE, '../../..');
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share');
const BASE = process.env.BOARDS_HOME || path.join(LOCAL, 'job-application-agent');
const PROFILE = path.join(BASE, 'board-profile');        // the dedicated profile
const SNAPSHOT = path.join(BASE, 'board-profile-snapshot'); // last good copy, used when PROFILE is busy
const CODE_FILE = path.join(BASE, 'indeed_code.txt');      // `login` waits for the emailed code here
const MCP_PROFILES = path.join(LOCAL, 'ms-playwright-mcp');

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jitter = (a, b) => sleep(a + Math.random() * (b - a));

function args() {
  const a = { _: [] };
  const v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) {
    if (v[i].startsWith('--')) {
      const k = v[i].slice(2);
      a[k] = v[i + 1] && !v[i + 1].startsWith('--') ? v[++i] : true;
    } else a._.push(v[i]);
  }
  return a;
}

class BoardError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// ---------------------------------------------------------------- profile handling

// Cache folders are large and not needed for the session; everything else (cookies, local storage, the
// "Local State" key that decrypts the cookies) is copied.
const SKIP = new Set(['Cache', 'Code Cache', 'GPUCache', 'GrShaderCache', 'ShaderCache', 'GraphiteDawnCache',
  'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Crashpad', 'component_crx_cache', 'extensions_crx_cache',
  'optimization_guide_model_store', 'Safe Browsing', 'BrowserMetrics', 'CacheStorage', 'ScriptCache',
  'SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile', 'LOCK', 'RunningChromeVersion']);

function copyProfile(src, dst) {
  fs.rmSync(dst, { recursive: true, force: true });
  let skipped = 0;
  const walk = (s, d) => {
    fs.mkdirSync(d, { recursive: true });
    for (const e of fs.readdirSync(s, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const sp = path.join(s, e.name), dp = path.join(d, e.name);
      try {
        if (e.isDirectory()) walk(sp, dp);
        else if (e.isFile()) fs.copyFileSync(sp, dp);
      } catch { skipped++; }
    }
  };
  walk(src, dst);
  return skipped;
}

// Chrome keeps a "lockfile" open (Windows) / SingletonLock (elsewhere) while a profile is in use.
function profileBusy(dir) {
  for (const f of ['lockfile', 'SingletonLock']) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p) && !isSymlink(p)) continue;
    if (f === 'SingletonLock') return true;
    try { fs.unlinkSync(p); return false; } catch { return true; } // deletable = stale lock from a crashed run
  }
  return false;
}
function isSymlink(p) { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } }

// The MCP names its profile mcp-chrome-<hash of the workspace>; pick the one most recently used for this repo.
function findMcpProfile() {
  if (!fs.existsSync(MCP_PROFILES)) return null;
  const regDir = path.join(LOCAL, 'ms-playwright', 'b');
  const want = REPO.toLowerCase();
  let best = null;
  if (fs.existsSync(regDir)) {
    for (const f of fs.readdirSync(regDir)) {
      try {
        const p = path.join(regDir, f);
        const j = JSON.parse(fs.readFileSync(p, 'utf8'));
        const ud = j.browser && j.browser.userDataDir;
        if (!ud || (j.workspaceDir || '').toLowerCase() !== want || !fs.existsSync(ud)) continue;
        const t = fs.statSync(p).mtimeMs;
        if (!best || t > best.t) best = { dir: ud, t };
      } catch { /* not a registry entry */ }
    }
  }
  return best && best.dir;
}

function setup(force) {
  if (fs.existsSync(path.join(PROFILE, 'Local State')) && !force) {
    log('PROFILE_EXISTS', PROFILE, '(pass --force to re-copy it from the MCP browser)');
    return;
  }
  const src = findMcpProfile();
  fs.mkdirSync(BASE, { recursive: true });
  if (!src) {
    fs.mkdirSync(PROFILE, { recursive: true });
    log('NO_MCP_PROFILE: starting with an empty profile; run `login` to sign in to Indeed');
    return;
  }
  const skipped = copyProfile(src, PROFILE);
  log('COPIED', src, '->', PROFILE, skipped ? `(${skipped} locked files skipped)` : '');
  if (skipped && fs.existsSync(path.join(src, 'lockfile')))
    log('NOTE: the MCP browser is open, so some files (possibly cookies) could not be copied. Run `status`; if Indeed is not signed in, run `login`.');
}

// Launch on the dedicated profile, or, if another run holds it, on a throwaway copy of the last snapshot.
async function openBrowser() {
  if (!fs.existsSync(path.join(PROFILE, 'Local State'))) setup(false);
  let dir = PROFILE, temp = null;
  if (profileBusy(PROFILE)) {
    const from = fs.existsSync(path.join(SNAPSHOT, 'Local State')) ? SNAPSHOT : PROFILE;
    temp = path.join(BASE, `board-profile-run-${process.pid}`);
    const skipped = copyProfile(from, temp);
    log('PROFILE_BUSY: another run is using the board profile; working from a copy', skipped ? `(${skipped} files skipped)` : '');
    dir = temp;
  }
  // Same launch options as the Playwright MCP browser the profile comes from (headed, system Chrome).
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome', headless: false, viewport: null, locale: 'de-DE',
    args: ['--disable-blink-features=AutomationControlled', '--window-size=1280,900'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.setDefaultTimeout(30000);
  const close = async (good) => {
    try { await ctx.close(); } catch { /* already closed */ }
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
    else if (good) { try { copyProfile(PROFILE, SNAPSHOT); } catch { /* snapshot is best effort */ } }
  };
  return { ctx, page, close };
}

// ---------------------------------------------------------------- challenge handling (wait only)

const BLOCKED_RE = /<TITLE>Access Denied<\/TITLE>|^Access Denied|You don't have permission to access|Reference #\d/i;
const CHALLENGE_RE = /Challenge Validation|Just a moment|Einen Moment|Security Check|Sicherheitsüberprüfung|Zusätzliche Verifizierung|Additional Verification|Verify you are human|Bestätigen Sie, dass Sie ein Mensch sind/i;

async function pageText(page) {
  try { return (await page.title()) + ' ' + (await page.evaluate(() => (document.body && document.body.innerText || '').slice(0, 1500))); }
  catch { return ''; }
}

// Wait up to `ms` for an interstitial to go away by itself. Never clicks anything on it.
async function waitOutChallenge(page, ms, label) {
  const until = Date.now() + ms;
  let saw = false;
  while (Date.now() < until) {
    const t = await pageText(page);
    if (!CHALLENGE_RE.test(t)) { if (saw) log(label, 'challenge cleared by itself'); return true; }
    if (!saw) { log(label, 'challenge page, waiting for it to clear on its own...'); saw = true; }
    await sleep(2000);
  }
  return false;
}

// ---------------------------------------------------------------- StepStone

function ssAge(hours) { return hours <= 24 ? 'age_1' : hours <= 168 ? 'age_7' : null; }

// Positive check: the page must carry the result-list state, not merely lack a challenge banner.
async function stepstoneReady(page) {
  const resp = await page.goto('https://www.stepstone.de/jobs/data-analyst?sort=2', { waitUntil: 'domcontentloaded' });
  if (resp && resp.status() === 403 || BLOCKED_RE.test(await pageText(page)))
    throw new BoardError(5, 'StepStone answers 403 Access Denied to this connection (StepStone blocks connections from outside Germany; works again from a German connection)');
  if (!await waitOutChallenge(page, 60000, 'StepStone')) throw new BoardError(4, 'StepStone challenge did not clear within 60s');
  const ok = await page.waitForFunction(() => window.__PRELOADED_STATE__ && window.__PRELOADED_STATE__['app-unifiedResultlist'], null, { timeout: 20000 }).then(() => true, () => false);
  if (!ok) throw new BoardError(1, 'StepStone loaded but has no result list (page layout changed?): ' + (await page.title()));
  await jitter(1500, 2500);
}

// In-page fetch of a results page: same origin, same cookies, and the HTML carries the full result list.
async function stepstonePage(page, term, ag, n) {
  const slug = term.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const url = `/jobs/${encodeURIComponent(slug)}?sort=2${ag ? '&ag=' + ag : ''}&page=${n}`;
  // A single transient network error ("Failed to fetch") used to abort a 45-minute run and lose every card;
  // retry it a few times with a growing pause before giving up.
  let html;
  for (let t = 1; ; t++) {
    try { html = await page.evaluate(async u => { const r = await fetch(u, { credentials: 'include' }); return r.status + '\n' + await r.text(); }, url); break; }
    catch (e) { if (t >= 4 || !/Failed to fetch|NetworkError|net::/i.test(e.message)) throw e; log(`StepStone fetch failed (${term} p${n}), retry ${t}/3`); await sleep(5000 * t); }
  }
  const status = +html.slice(0, html.indexOf('\n'));
  if (status === 403 || BLOCKED_RE.test(html.slice(0, 3000))) throw new BoardError(5, 'StepStone started answering 403 Access Denied mid-run; stopped to avoid extending the block');
  const m = html.match(/window\.__PRELOADED_STATE__\["app-unifiedResultlist"\]\s*=\s*(\{[\s\S]*?\});\s*\n/);
  if (!m) {
    if (CHALLENGE_RE.test(html.slice(0, 5000))) return { challenge: true };
    return { items: [], status };
  }
  const state = JSON.parse(m[1]);
  return { items: (state.searchResults && state.searchResults.items) || [], status };
}

async function searchStepstone(page, terms, hours) {
  await stepstoneReady(page);
  const cutoff = Date.now() - hours * 3600e3, out = {};
  const ag = ssAge(hours);
  for (const [i, term] of terms.entries()) {
    for (let n = 1; n <= 25; n++) {
      let r = await stepstonePage(page, term, ag, n);
      if (r.challenge) { await stepstoneReady(page); r = await stepstonePage(page, term, ag, n); if (r.challenge) throw new BoardError(4, 'StepStone challenge came back and did not clear'); }
      if (!r.items.length) break;
      let old = 0;
      for (const x of r.items) {
        const d = Date.parse(x.datePosted || '');
        if (d && d < cutoff) { old++; continue; }
        const id = 'ss' + x.id;
        if (out[id]) continue;
        out[id] = { board: 'stepstone', id: String(x.id), title: x.title, company: x.companyName || '', location: x.location || '',
          date: x.datePosted || '', url: new URL(x.url, 'https://www.stepstone.de').href,
          quick: (x.labels || []).some(l => l.type === 'QUICK_APPLY'), term };
      }
      if (old === r.items.length) break;
      await jitter(1500, 3000);
    }
    await jitter(1500, 3000);
    if ((i + 1) % 10 === 0 || i === terms.length - 1) log(`StepStone [${i + 1}/${terms.length}] ${Object.keys(out).length} cards`);
  }
  return Object.values(out);
}

// ---------------------------------------------------------------- Indeed

const SIGNIN_RE = /secure\.indeed\.com|\/account\/login|\/auth\?/;

async function indeedGoto(page, url) {
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded' });
  await jitter(2000, 3500);
  if (resp && resp.status() === 403 && BLOCKED_RE.test(await pageText(page))) throw new BoardError(5, 'Indeed answers 403 Access Denied to this connection');
  if (SIGNIN_RE.test(page.url())) throw new BoardError(3, 'Indeed wants a sign-in (' + page.url().slice(0, 90) + ')');
  if (!await waitOutChallenge(page, 45000, 'Indeed')) {
    if (SIGNIN_RE.test(page.url())) throw new BoardError(3, 'Indeed wants a sign-in');
    throw new BoardError(4, 'Indeed verification page did not clear within 45s');
  }
  if (SIGNIN_RE.test(page.url())) throw new BoardError(3, 'Indeed wants a sign-in');
}

async function indeedCards(page) {
  return page.evaluate(() => {
    const pub = {};
    const res = (((window.mosaic || {}).providerData || {})['mosaic-provider-jobcards'] || {}).metaData;
    for (const x of (res && res.mosaicProviderJobCardsModel && res.mosaicProviderJobCardsModel.results) || []) pub[x.jobkey] = x.pubDate || x.createDate || 0;
    return Array.from(document.querySelectorAll('.job_seen_beacon')).map(c => {
    const a = c.querySelector('a.jcs-JobTitle, h2.jobTitle a, a[data-jk]');
    const txt = c.innerText || '';
    return { jk: a && (a.getAttribute('data-jk') || (a.href.match(/jk=([0-9a-f]+)/) || [])[1]), title: a && a.innerText.trim(),
      company: (c.querySelector('[data-testid="company-name"]') || {}).innerText || '',
      location: (c.querySelector('[data-testid="text-location"]') || {}).innerText || '',
      quick: /Einfach bewerben|Easily apply/i.test(txt) };
  }).filter(c => c.jk && /^[0-9a-f]{16}$/.test(c.jk) && c.jk !== 'cdef0123456789ab') // last one is a template card
    .map(c => ({ ...c, pub: pub[c.jk] || 0 }));
  });
}

// Indeed's date filter only knows 1, 3, 7 and 14 days; any other fromage value is silently ignored. Use the
// smallest one that covers the window, and past 14 days sort by date unfiltered and cut on each card's pubDate.
async function searchIndeed(page, terms, hours) {
  const days = Math.ceil(hours / 24);
  const fromage = [1, 3, 7, 14].find(d => d >= days);
  const cutoff = Date.now() - hours * 3600e3;
  const out = {};
  for (const [i, term] of terms.entries()) {
    for (let start = 0; start < 300; start += 10) {
      await indeedGoto(page, `https://de.indeed.com/jobs?q=${encodeURIComponent(term)}&l=Deutschland${fromage ? '&fromage=' + fromage : ''}&sort=date&start=${start}`);
      const cards = await indeedCards(page);
      if (!cards.length) break;
      let fresh = 0, old = 0;
      for (const c of cards) {
        if (c.pub && c.pub < cutoff) { old++; continue; }
        if (out[c.jk]) continue;
        out[c.jk] = { board: 'indeed', id: c.jk, title: c.title, company: c.company.trim(), location: c.location.trim(),
          date: c.pub ? new Date(c.pub).toISOString() : '',
          url: `https://de.indeed.com/viewjob?jk=${c.jk}`, quick: c.quick, term };
        fresh++;
      }
      if (cards.length < 10 || old === cards.length || (fresh === 0 && !old)) break;
    }
    if ((i + 1) % 10 === 0 || i === terms.length - 1) log(`Indeed [${i + 1}/${terms.length}] ${Object.keys(out).length} cards`);
  }
  return Object.values(out);
}

async function indeedSignedIn(page) {
  // Page 2 of any search is the sign-in gate: it only loads for a signed-in account.
  try { await indeedGoto(page, 'https://de.indeed.com/jobs?q=data+analyst&l=Deutschland&start=10'); return (await indeedCards(page)).length > 0; }
  catch (e) { if (e.code === 3) return false; throw e; }
}

function candidateEmail() {
  const t = fs.readFileSync(path.join(REPO, 'profile', 'candidate.md'), 'utf8');
  const m = t.match(/\*\*Email\*\*\s*\|\s*([^\s|]+@[^\s|]+)/) || t.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  if (!m) throw new BoardError(1, 'no email found in profile/candidate.md');
  return m[1] || m[0];
}

async function login(page) {
  if (await indeedSignedIn(page)) { log('ALREADY_SIGNED_IN'); return; }
  fs.rmSync(CODE_FILE, { force: true });
  await page.goto('https://secure.indeed.com/auth?hl=de_DE&continue=https%3A%2F%2Fde.indeed.com%2F', { waitUntil: 'domcontentloaded' });
  if (!await waitOutChallenge(page, 60000, 'Indeed sign-in')) throw new BoardError(4, 'the Indeed sign-in page shows a verification that did not clear');
  const email = page.locator('input[type=email], input[name="__email"]').first();
  await email.waitFor({ timeout: 30000 });
  await email.fill(candidateEmail());
  await page.locator('button[type=submit]').first().click();
  await jitter(4000, 5000);
  const codeLink = page.getByText(/mit (einem )?Code anmelden|sign in with (a )?(login )?code|Code anmelden|Anmeldecode/i).first();
  if (await codeLink.count()) { await codeLink.click(); await jitter(3000, 4000); }
  log('WAITING_FOR_CODE: put the 6-digit code from the newest Gmail message from login@indeed.com into', CODE_FILE);
  for (let i = 0; i < 300 && !fs.existsSync(CODE_FILE); i++) await sleep(1000);
  if (!fs.existsSync(CODE_FILE)) throw new BoardError(1, 'no code arrived within 5 minutes');
  const code = fs.readFileSync(CODE_FILE, 'utf8').trim();
  fs.rmSync(CODE_FILE, { force: true });
  const input = page.locator('input[autocomplete="one-time-code"], input[name*="code" i], input[inputmode="numeric"]').first();
  await input.fill(code);
  // The code page's "Anmelden" button is not type=submit (found 2026-12-23), so match it by name too.
  const submit = page.locator('button[type=submit]').or(page.getByRole('button', { name: /^(Anmelden|Sign in|Weiter|Continue)$/i })).first();
  if (await submit.count()) await submit.click(); else await input.press('Enter');
  await jitter(6000, 7000);
  const later = page.getByText(/^(Später|Nicht jetzt|Not now|Überspringen|Skip)$/i).first();
  if (await later.count()) { await later.click(); await jitter(3000, 4000); } // passkey prompt
  if (!await indeedSignedIn(page)) throw new BoardError(3, 'sign-in did not stick (wrong or expired code?)');
  log('LOGIN_DONE');
}

// ---------------------------------------------------------------- details

// Resumable: rows already in `outFile` (without an error) are kept and skipped, and the file is rewritten
// after every page, so a challenge that stops the run loses nothing. Re-run the same command to continue.
async function details(page, cands, outFile) {
  const key = c => c.id || c.url;
  let prev = [];
  try { prev = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch { prev = []; }
  const done = new Map(prev.filter(r => !r.error).map(r => [key(r), r]));
  if (done.size) log(`details: resuming, ${done.size} already fetched`);
  const res = [];
  const save = () => fs.writeFileSync(outFile, JSON.stringify([...res, ...cands.slice(res.length).filter(c => done.has(key(c))).map(c => done.get(key(c)))], null, 1));
  let ssReady = false;
  for (const [i, c] of cands.entries()) {
    if (done.has(key(c))) { res.push(done.get(key(c))); continue; }
    const board = c.board || (/stepstone/.test(c.url) ? 'stepstone' : 'indeed');
    let d = { desc: '', apply: '' };
    try {
      if (board === 'stepstone') {
        if (!ssReady) { await stepstoneReady(page); ssReady = true; }
        const html = await page.evaluate(async u => (await fetch(u, { credentials: 'include' })).text(), c.url);
        const ld = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
          .map(m => { try { return JSON.parse(m[1]); } catch { return null; } }).find(j => j && /JobPosting/.test(JSON.stringify(j['@type'] || '')));
        d.desc = ld ? String(ld.description || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ') : '';
        d.datePosted = ld && ld.datePosted || '';
        d.quick = /Schnelle Bewerbung|QUICK_APPLY/.test(html);
      } else {
        const jk = c.id || (c.url.match(/jk=([0-9a-f]+)/) || [])[1];
        await indeedGoto(page, `https://de.indeed.com/viewjob?jk=${jk}`);
        d = await page.evaluate(() => {
          const el = document.querySelector('[data-testid="viewjob-job-content"], #jobDescriptionText');
          const btn = document.querySelector('[data-testid="primary-apply-action"]');
          const a = btn && (btn.closest('a') || btn.querySelector('a'));
          return { desc: el ? el.innerText.replace(/\s+/g, ' ') : '', apply: a ? a.href : '', applyText: btn ? btn.innerText.trim() : '' };
        });
        d.quick = /Einfach bewerben|Easily apply/i.test(d.applyText || '');
      }
    } catch (e) {
      if (e.code >= 3) { save(); log(`details: stopped at ${i}/${cands.length}, progress saved; re-run later to continue`); throw e; }
      d.error = e.message.slice(0, 200);
    }
    res.push({ ...c, ...d });
    save();
    if ((i + 1) % 20 === 0) log(`details ${i + 1}/${cands.length}`);
    if (board === 'indeed') await jitter(2500, 4500); else await jitter(800, 1600);
  }
  return res;
}

// ---------------------------------------------------------------- main

async function main() {
  const a = args();
  const cmd = a._[0];
  if (!cmd || a.help) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 30).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); return 0; }
  if (cmd === 'setup') { setup(!!a.force); return 0; }
  if (!['status', 'login', 'search', 'details'].includes(cmd)) { console.error('unknown command', cmd); return 2; }

  let boards = ['stepstone', 'indeed'], terms, hours, outDir, cands;
  if (cmd === 'search') {
    if (!['ft', 'ws'].includes(a.track) || !a.out) { console.error('search needs --track ft|ws and --out DIR'); return 2; }
    hours = +(a.hours || 24);
    if (a.boards) boards = String(a.boards).split(',');
    terms = a.terms ? JSON.parse(fs.readFileSync(a.terms, 'utf8')) : JSON.parse(fs.readFileSync(path.join(HERE, 'terms.json'), 'utf8'))[a.track];
    outDir = path.resolve(a.out); fs.mkdirSync(outDir, { recursive: true });
  }
  if (cmd === 'details') {
    if (!a.in || !a.out) { console.error('details needs --in FILE --out FILE'); return 2; }
    cands = JSON.parse(fs.readFileSync(a.in, 'utf8'));
    if (!Array.isArray(cands)) cands = Object.values(cands);
  }

  const { page, close } = await openBrowser();
  let code = 0;
  try {
    if (cmd === 'status') {
      try { await stepstoneReady(page); log('STEPSTONE_OK'); } catch (e) { log('STEPSTONE_FAIL', e.message); code = e.code || 1; }
      try { if (await indeedSignedIn(page)) log('INDEED_OK (signed in)'); else { log('INDEED_NEEDS_LOGIN: run `boards.js login`'); code = code || 3; } }
      catch (e) { log('INDEED_FAIL', e.message); code = code || e.code || 1; }
    }
    if (cmd === 'login') await login(page);
    if (cmd === 'search') {
      const summary = {};
      for (const b of boards) {
        try {
          const cards = b === 'stepstone' ? await searchStepstone(page, terms, hours) : await searchIndeed(page, terms, hours);
          fs.writeFileSync(path.join(outDir, `${b}.json`), JSON.stringify(cards, null, 1));
          summary[b] = { status: 'ok', cards: cards.length };
        } catch (e) {
          summary[b] = { status: { 3: 'needs_login', 4: 'challenge', 5: 'blocked' }[e.code] || 'error', error: e.message };
          code = code || e.code || 1;
          log(b.toUpperCase(), 'FAILED:', e.message);
        }
      }
      fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ track: a.track, hours, terms: terms.length, at: new Date().toISOString(), boards: summary }, null, 1));
      log('BOARD_SUMMARY', Object.entries(summary).map(([b, s]) => `${b}=${s.status === 'ok' ? s.cards : s.status}`).join(' '));
    }
    if (cmd === 'details') {
      const res = await details(page, cands, a.out);
      fs.writeFileSync(a.out, JSON.stringify(res, null, 1));
      log('DETAILS_DONE', res.length, 'errors', res.filter(r => r.error).length);
    }
  } catch (e) {
    log('ERROR', e.message);
    code = e.code || 1;
  } finally {
    await close(code === 0);
  }
  return code;
}

main().then(c => process.exit(c), e => { console.error(e); process.exit(1); });

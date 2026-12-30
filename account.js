/* Optional sign-in: keeps saved hymns, playlists and recently played on every device.
   Without an account nothing here runs against the network and the app works as before. */
(() => {
'use strict';
const CFG = self.APP_CONFIG || {};
const URL_ = String(CFG.supabaseUrl || '').trim().replace(/\/+$/, ''), KEY = String(CFG.supabaseKey || '').trim();
if (!/^https?:\/\//.test(URL_) || !KEY) return;
if (/^sb_secret_/.test(KEY)) { console.error('config.js holds a SECRET key. Use the publishable key instead.'); return; }

/* ---------- storage ---------- */
const rawSet = Storage.prototype.setItem;
const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const write = (k, v) => { try { rawSet.call(localStorage, k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const drop = (...ks) => ks.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
const WATCH = ['favs', 'playlists', 'recent'], S_SESSION = 'acct', S_BASE = 'acctBase', S_PENDING = 'acctPending';
const session = () => read(S_SESSION, null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- cleaning: never trust the shape of stored data ---------- */
const strs = a => [...new Set((Array.isArray(a) ? a : []).filter(x => typeof x === 'string' && x.length < 80))];
const cleanPl = a => {
  const seen = new Set();
  return (Array.isArray(a) ? a : []).filter(p => p && typeof p.id === 'string' && !seen.has(p.id) && seen.add(p.id))
    .map(p => ({ id: p.id, name: String(p.name || 'Playlist').slice(0, 200), ids: strs(p.ids) }));
};
const clean = o => ({ favs: strs(o && o.favs), playlists: cleanPl(o && o.playlists), recent: strs(o && o.recent).slice(0, 12) });
const local = () => clean({ favs: read('favs', []), playlists: read('playlists', []), recent: read('recent', []) });

/* ---------- merging: "base" is what both sides had at the last sync ---------- */
function mergeIds(base, mine, theirs) {      // keeps additions and removals from both devices
  if (same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  const b = new Set(base), m = new Set(mine), t = new Set(theirs);
  return [...theirs.filter(x => m.has(x) || !b.has(x)), ...mine.filter(x => !t.has(x) && !b.has(x))];
}
function mergePl(base, mine, theirs) {
  const by = a => new Map(a.map(p => [p.id, p])), B = by(base), M = by(mine), T = by(theirs), out = [];
  for (const id of new Set([...T.keys(), ...M.keys()])) {
    const b = B.get(id), m = M.get(id), t = T.get(id);
    if (m && t) out.push({ id, name: b && m.name === b.name ? t.name : m.name, ids: mergeIds(b ? b.ids : [], m.ids, t.ids) });
    else { const p = m || t; if (!b || !same(p, b)) out.push(p); }   // new, or edited on one device after being deleted on the other: keep it
  }
  return out;
}
function merge(base, mine, theirs) {
  return {
    favs: mergeIds(base.favs, mine.favs, theirs.favs),
    playlists: mergePl(base.playlists, mine.playlists, theirs.playlists),
    recent: same(mine.recent, base.recent) ? theirs.recent : [...new Set([...mine.recent, ...theirs.recent])].slice(0, 12)
  };
}

/* ---------- talking to Supabase ---------- */
class ApiError extends Error { constructor(status, code, msg) { super(msg || code || 'Error ' + status); this.status = status; this.code = code || ''; } }
async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
  const h = { apikey: KEY, ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
  let r;
  try { r = await fetch(URL_ + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: ac.signal, cache: 'no-store' }); }
  catch (e) { throw new ApiError(0, 'offline'); }
  finally { clearTimeout(t); }
  let d = null; try { d = await r.json(); } catch (e) {}
  if (!r.ok) throw new ApiError(r.status, d && (d.error_code || d.code || d.error), d && (d.msg || d.message || d.error_description));
  return d;
}
const keep = d => {
  if (!d || !d.access_token || !d.refresh_token || !d.user) throw new ApiError(500, 'bad_session');
  const s = { at: d.access_token, rt: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, uid: d.user.id, email: d.user.email || '' };
  write(S_SESSION, s); return s;
};
let chain = Promise.resolve();
const locked = (name, fn) => {               // one at a time, also across browser tabs
  if (navigator.locks) return navigator.locks.request('mezmur-' + name, fn);
  const p = chain.then(fn, fn); chain = p.catch(() => {}); return p;
};
async function token(force) {
  const s = session(); if (!s) throw new ApiError(401, 'signed_out');
  if (!force && s.exp - Date.now() > 60000) return s.at;
  const work = async () => {
    const n = session(); if (!n) throw new ApiError(401, 'signed_out');
    if (n.at !== s.at && n.exp - Date.now() > 60000) return n.at;   // another tab already renewed it
    try { return keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: n.rt } })).at; }
    catch (e) { if ([400, 401, 403, 404].includes(e.status)) { drop(S_SESSION); note = 'You were signed out. Sign in again to keep your hymns backed up.'; draw(); throw new ApiError(401, 'signed_out'); } throw e; }
  };
  return navigator.locks ? navigator.locks.request('mezmur-token', work) : work();
}
async function authed(path, o) {
  try { return await call(path, { ...o, token: await token() }); }
  catch (e) { if (e.status !== 401 || e.code === 'signed_out') throw e; return call(path, { ...o, token: await token(true) }); }
}

/* ---------- sync ---------- */
let note = '', state = 'idle', timer = 0, waiting = false, lastSync = 0;
// The app keeps its lists in memory, so changes from another device need a reload. Never do that during a hymn or while someone is typing.
const busy = () => /^#\/play\//.test(location.hash) || document.getElementById('sheetbox') || document.getElementById('reader') ||
  (document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName));
function mayReload() {
  try { const t = JSON.parse(sessionStorage.getItem('acctReloads') || '[]').filter(x => Date.now() - x < 60000); if (t.length >= 3) return false; t.push(Date.now()); rawSet.call(sessionStorage, 'acctReloads', JSON.stringify(t)); return true; } catch (e) { return false; }
}
async function syncOnce() {
  const s = session(); if (!s) return;
  for (let tries = 0; tries < 6; tries++) {
    const row = (await authed('/rest/v1/user_data?select=favs,playlists,recent,rev&user_id=eq.' + s.uid))[0];
    const saved = read(S_BASE, null), other = saved && saved.uid !== s.uid;
    const base = clean(other ? null : saved), before = local();
    const mine = other ? clean(null) : before;            // lists left by a different account are never mixed in
    const theirs = clean(row), all = merge(base, mine, theirs);
    if (!row) {
      try { await authed('/rest/v1/user_data', { method: 'POST', body: { user_id: s.uid, ...all, rev: 1 }, headers: { Prefer: 'return=minimal' } }); }
      catch (e) {
        if (e.code === '23505') continue;                 // another device created it first
        if (e.code === '23503') { drop(S_SESSION); note = 'This account was deleted.'; draw(); return; }
        throw e;
      }
    } else if (!same(all, theirs)) {
      const done = await authed('/rest/v1/user_data?user_id=eq.' + s.uid + '&rev=eq.' + row.rev, { method: 'PATCH', body: { ...all, rev: row.rev + 1 }, headers: { Prefer: 'return=representation' } });
      if (!done || !done.length) continue;                // another device saved in between: merge again
    }
    const now = session(); if (!now || now.uid !== s.uid) return;
    if (!same(local(), before)) continue;                 // something changed here while we were talking
    const lists = !same(all.favs, before.favs) || !same(all.playlists, before.playlists);
    if (lists && busy()) { waiting = true; return; }
    if (lists && !mayReload()) { waiting = true; clearTimeout(timer); timer = setTimeout(sync, 60000); return; }
    waiting = false;
    write('favs', all.favs); write('playlists', all.playlists); write('recent', all.recent); write(S_BASE, { uid: s.uid, ...all });
    if (lists) { location.reload(); await new Promise(() => {}); }
    return;
  }
  throw new ApiError(409, 'busy');
}
async function sync() {
  clearTimeout(timer); timer = 0; if (!session()) return true;
  state = 'syncing'; status();
  try { await locked('sync', syncOnce); state = 'ok'; lastSync = Date.now(); status(); return true; }
  catch (e) { state = e.code === 'offline' ? 'offline' : 'error'; status(); return false; }
}
Storage.prototype.setItem = function (k, v) {
  rawSet.call(this, k, v);
  if (this === localStorage && WATCH.includes(k) && session()) { clearTimeout(timer); timer = setTimeout(sync, 1500); }
};
document.addEventListener('visibilitychange', () => {
  if (!session()) return;
  if (document.visibilityState === 'hidden') { if (timer) sync(); }
  else if (Date.now() - lastSync > 30000) sync();
});
addEventListener('online', () => sync());
addEventListener('hashchange', () => { if (waiting) setTimeout(() => { if (waiting && !busy()) sync(); }, 400); });

/* ---------- the Account card on the More page ---------- */
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const btn = (label, cls, fn) => { const b = el('button', 'btn ' + (cls || ''), label); b.type = 'button'; b.onclick = fn; return b; };
const st = el('style'); st.textContent = '#acct .field{margin-bottom:12px}#acct .btn{width:100%;flex:none}#acct .dlg-actions{margin-top:12px}#acct .dlg-actions .btn{flex:1;width:auto}#acct .who{color:var(--ink);font-weight:600;overflow-wrap:anywhere}#acct .err{color:#D6453D;margin:0 0 12px}:root[data-theme="dark"] #acct .err{color:#FF8A80}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) #acct .err{color:#FF8A80}}#acct .links{display:flex;justify-content:space-between;gap:12px;margin-top:8px}#acct .links button{background:none;border:0;color:var(--accent);font:inherit;font-weight:600;min-height:44px;padding:0}'; document.head.append(st);
let step = 'home', err = '', working = false, tick = 0;
const pending = () => { const p = read(S_PENDING, null); return p && Date.now() - p.at < 3600000 ? p : null; };
const SAY = {
  oauth_failed: 'That sign-in didn’t go through. Try again, or use your email.', storage: 'This browser is blocking storage, so sign-in can’t work here.',
  offline: 'You’re offline. Connect to the internet and try again.',
  over_email_send_rate_limit: 'Too many codes were sent just now. Wait a few minutes and try again.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.',
  otp_expired: 'That code is wrong or has expired. Check it, or send a new one.',
  email_address_invalid: 'That email address doesn’t look right.', validation_failed: 'That email address doesn’t look right.',
  email_address_not_authorized: 'Sign-in emails aren’t set up yet. Please try again later.'
};
const say = e => SAY[e.code] || (e.status === 429 ? SAY.over_request_rate_limit : 'Something went wrong. Please try again.');
const run = async fn => { if (working) return; working = true; err = ''; draw(); try { await fn(); } catch (e) { err = say(e); } working = false; draw(); };

const sendCode = email => run(async () => {
  await call('/auth/v1/otp', { method: 'POST', body: { email, create_user: true } });
  write(S_PENDING, { email, at: Date.now() });
});
const checkCode = (email, code) => run(async () => {
  keep(await call('/auth/v1/verify', { method: 'POST', body: { type: 'email', email, token: code } }));
  drop(S_PENDING); note = ''; step = 'home'; working = false; if (document.activeElement) document.activeElement.blur(); draw();
  await sync();
});

/* ---------- Continue with Apple / Google ---------- */
const S_OAUTH = 'acctOauth', S_PROV = 'acctProviders', NAMES = { apple: 'Apple', google: 'Google' };
const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());   // the store apps need their own native sign-in, so the web buttons stay hidden there
const providers = () => isNative ? [] : (read(S_PROV, null) || []).filter(k => NAMES[k]);
async function loadProviders() {             // a button appears only once that service is switched on in Supabase
  if (isNative || session()) return;
  try {
    const d = await call('/auth/v1/settings'), on = Object.keys(NAMES).filter(k => d && d.external && d.external[k]);
    if (!same(on, providers())) { write(S_PROV, on); if (page && !working && !pending() && !typed) draw(); }
  } catch (e) {}
}
const b64 = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const oauth = provider => run(async () => {
  const v = b64(crypto.getRandomValues(new Uint8Array(48)));      // proof that the answer comes back to the same device that asked
  const ch = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  if (!write(S_OAUTH, { v, provider, at: Date.now() })) throw new ApiError(0, 'storage');
  location.assign(URL_ + '/auth/v1/authorize?' + new URLSearchParams({ provider, redirect_to: location.origin + location.pathname, code_challenge: ch, code_challenge_method: 's256' }));
  await new Promise(r => setTimeout(r, 8000));                      // the page is leaving; if it never does, the buttons come back
});
function oauthReturn() {                     // back from Apple or Google
  const q = new URLSearchParams(location.search), h = new URLSearchParams(/^#.*error/.test(location.hash) ? location.hash.slice(1) : '');
  const code = q.get('code'), bad = q.get('error') || h.get('error'), o = read(S_OAUTH, null);
  if (!code && !bad) return false;
  if (!o && !bad) return false;
  drop(S_OAUTH, S_PENDING); history.replaceState(null, '', location.pathname + '#/home');
  if (session()) return true;
  openLogin();
  const name = o && NAMES[o.provider] || 'That service';
  if (bad || Date.now() - o.at > 900000) { err = bad === 'access_denied' ? 'Sign-in was cancelled.' : name + ' sign-in didn’t work. Try again, or use your email.'; draw(); return true; }
  run(async () => {
    try { keep(await call('/auth/v1/token?grant_type=pkce', { method: 'POST', body: { auth_code: code, code_verifier: o.v } })); }
    catch (e) { if (e.code !== 'offline') e.code = 'oauth_failed'; throw e; }
    note = ''; step = 'home'; working = false; draw(); await sync();
  });
  return true;
}
addEventListener('pageshow', e => { if (e.persisted && working && page) { working = false; draw(); } });   // pressed Back on Apple's or Google's page
const leave = force => run(async () => {
  if (!force && !(await sync())) { step = 'unsaved'; return; }
  const s = session(); if (s) { try { await call('/auth/v1/logout?scope=local', { method: 'POST', token: await token() }); } catch (e) {} }
  drop(S_SESSION, S_BASE, ...WATCH); location.reload(); await new Promise(() => {});
});
const erase = () => run(async () => { await authed('/rest/v1/rpc/delete_account', { method: 'POST', body: {} }); drop(S_SESSION, S_BASE); step = 'home'; note = 'Your account was deleted. The hymns on this phone are still here.'; });

const LINE = { idle: '', syncing: 'Saving…', ok: 'Your hymns are backed up.', offline: 'You’re offline. Changes will be saved when you’re back.', error: 'Couldn’t save just now. We’ll try again.' };
function status() { const p = document.querySelector('#acct .sync'); if (p) p.textContent = LINE[state]; }
function ask(c, text, yes, danger, fn) {
  c.append(el('p', '', text)); const a = el('div', 'dlg-actions');
  a.append(btn('Cancel', '', () => { step = 'home'; err = ''; draw(); }), btn(yes, danger ? 'danger' : 'primary', fn)); c.append(a);
}
function fill(c) {
  c.replaceChildren(el('h3', '', 'Account'));
  const s = session();
  if (note && !s) c.append(el('p', '', note));
  const oops = () => { if (err) { const e = el('p', 'err', err); e.setAttribute('role', 'alert'); c.append(e); } };
  if (s) {
    if (step === 'out') { oops(); ask(c, 'Sign out? Your hymns stay in your account and are removed from this device.', 'Sign out', false, () => leave(false)); }
    else if (step === 'unsaved') ask(c, 'Your latest changes couldn’t be saved to your account. If you sign out now, you’ll lose them.', 'Sign out anyway', true, () => leave(true));
    else if (step === 'del') { oops(); ask(c, 'Delete your account? Your email and everything saved in the account are erased for good. Hymns on this phone stay.', 'Delete', true, erase); }
    else {
      const line = el('p', 'sync', LINE[state]); line.setAttribute('role', 'status'); c.append(el('p', 'who', s.email), line);
      const l = el('div', 'links'), a = el('button', '', 'Sign out'), d = el('button', '', 'Delete account'); a.type = d.type = 'button';
      a.onclick = () => { step = 'out'; draw(); }; d.onclick = () => { step = 'del'; draw(); }; l.append(a, d); c.append(l);
    }
  } else {
    if (!note) c.append(el('p', '', 'Sign in to keep your saved hymns and playlists on all your devices.'));
    c.append(btn('Sign in', 'primary', openLogin));
  }
  c.querySelectorAll('.dlg-actions button').forEach(b => { b.disabled = working; });
}

/* ---------- the full-screen sign-in page (same artwork background as Home, on glass) ---------- */
let typed = '', page = null, cameFrom = null;
const S_SEEN = 'acctSeen';
function openLogin() {
  if (page || session()) return;
  cameFrom = document.activeElement; err = ''; loadProviders();
  page = el('div'); page.id = 'login'; page.setAttribute('role', 'dialog'); page.setAttribute('aria-modal', 'true'); page.setAttribute('aria-labelledby', 'loginTitle');
  document.body.append(page); document.documentElement.classList.add('login-open');
  drawLogin(); page.querySelector('h1').focus({ preventScroll: true });
}
function closeLogin() {
  if (!page) return;
  clearInterval(tick); page.remove(); page = null; write(S_SEEN, true); err = '';
  document.documentElement.classList.remove('login-open');
  if (cameFrom && cameFrom.isConnected && cameFrom !== document.body) cameFrom.focus({ preventScroll: true });
  draw();
}
// A braided gold ring, after the interlaced "harag" borders of Ge'ez manuscripts
function braid() {
  const N = 14, R = 82, A = 5.2, f = n => n.toFixed(1), at = (r, a) => f(100 + r * Math.cos(a)) + ' ' + f(100 + r * Math.sin(a));
  const strand = ph => { let d = ''; for (let k = 0; k <= 420; k++) { const a = k / 420 * Math.PI * 2; d += (k ? 'L' : 'M') + at(R + A * Math.sin(N * a + ph), a); } return d + 'Z'; };
  let dots = ''; for (let k = 0; k < N * 2; k++) { const [x, y] = at(R, (k + .5) * Math.PI / N).split(' '); dots += `<circle cx="${x}" cy="${y}" r="1.5"/>`; }
  return `<svg class="lg-ring" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="lgGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE9B0"/><stop offset=".45" stop-color="#E0A93B"/><stop offset="1" stop-color="#9C6A17"/></linearGradient></defs><g fill="none" stroke="url(#lgGold)"><circle cx="100" cy="100" r="92.5" stroke-width="1"/><circle cx="100" cy="100" r="71.5" stroke-width="1"/><path d="${strand(0)}" stroke-width="2.3"/><path d="${strand(Math.PI)}" stroke-width="2.3"/></g><g fill="#F2CB74">${dots}</g></svg>`;
}
function drawLogin() {
  clearInterval(tick);
  const p = pending(), box = el('div', 'lg-in' + (working ? ' busy' : '')), arch = el('div', 'lg-arch'), seal = el('div', 'lg-seal'), logo = el('img', 'lg-logo');
  const h = el('h1', '', p ? 'Check your email' : 'Mezmur Debter Tewahedo'), lead = el('p', 'lg-lead'), f = el('form'), i = el('input'); f.noValidate = true;
  seal.innerHTML = braid(); logo.src = 'icons/icon-192.png'; logo.alt = ''; seal.append(logo); h.id = 'loginTitle'; h.tabIndex = -1;
  const oops = () => { if (err) { const e = el('p', 'err', err); e.setAttribute('role', 'alert'); f.append(e); } };
  arch.append(seal, h, lead);
  if (p) {
    lead.append('Enter the 6-digit code we sent to ', el('b', '', p.email));
    const w = el('div', 'lg-code'), cells = Array.from({ length: 6 }, () => el('span')); let sent = false;
    Object.assign(i, { type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 12, className: 'code', disabled: working }); i.setAttribute('aria-label', '6-digit code');
    const paint = () => { const v = i.value.replace(/\D/g, '').slice(0, 6); cells.forEach((c, n) => { c.textContent = v[n] || ''; c.className = n === Math.min(v.length, 5) ? 'on' : ''; }); return v; };
    const go = () => { const v = paint(); if (v.length < 6) { err = 'Enter all 6 digits from the email.'; draw(); return; } if (!sent) { sent = true; checkCode(p.email, v); } };
    i.oninput = () => { if (paint().length === 6) go(); };
    f.onsubmit = e => { e.preventDefault(); go(); };
    w.append(...cells, i); paint(); f.append(w); oops();
    const l = el('div', 'links'), a = el('button', '', 'Change email'), r = el('button'); a.type = r.type = 'button';
    a.onclick = () => { drop(S_PENDING); err = ''; typed = p.email; draw(); }; r.onclick = () => sendCode(p.email);
    const left = () => { const n = Math.ceil((p.at + 60000 - Date.now()) / 1000); r.disabled = working || n > 0; r.textContent = n > 0 ? 'New code in ' + n + 's' : 'Send a new code'; if (n <= 0) clearInterval(tick); };
    left(); tick = setInterval(left, 1000);
    f.append(el('p', 'lg-hint', working ? 'Signing you in…' : 'Not there? Look in your spam folder.')); l.append(a, r); f.append(l);
  } else {
    lead.textContent = 'Keep your saved hymns and playlists on every device.';
    const ps = providers();
    if (ps.length) {
      const o = el('div', 'lg-with');
      ps.forEach(k => { const x = el('button', 'lg-pill ' + k); x.type = 'button'; x.disabled = working; const im = new Image(); im.alt = ''; im.onload = () => x.prepend(im); im.src = 'icons/' + k + '.png'; x.append(el('span', '', 'Continue with ' + NAMES[k])); x.onclick = () => oauth(k); o.append(x); });
      arch.append(o, el('p', 'lg-or', 'or'));
    }
    const w = el('div', 'lg-mail'), b = el('button', 'lg-go'); b.type = 'submit'; b.disabled = working; b.setAttribute('aria-label', 'Send me a code');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    Object.assign(i, { type: 'email', inputMode: 'email', autocomplete: 'email', placeholder: 'Your email', value: typed }); i.setAttribute('aria-label', 'Your email'); i.setAttribute('enterkeyhint', 'send'); i.oninput = () => { typed = i.value; };
    f.onsubmit = e => { e.preventDefault(); const m = i.value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(m)) { err = 'Enter your email address.'; draw(); return; } sendCode(m); };
    w.append(i, b); f.append(w); oops(); f.append(el('p', 'lg-hint', working ? 'One moment…' : 'We’ll email you a 6-digit code. No password.'));
  }
  arch.append(f);
  const skip = el('button', 'lg-skip', 'Continue without an account'); skip.type = 'button'; skip.onclick = closeLogin;
  const legal = el('p', 'lg-legal', 'Accounts are for people 13 and older. '), pr = el('a', '', 'Privacy policy'); pr.href = 'privacy.html'; pr.target = '_blank'; pr.rel = 'noopener'; legal.append(pr);
  box.append(arch, skip, legal); page.replaceChildren(box);
  if (p && !working) i.focus({ preventScroll: true }); else if (err) i.focus();
}
document.addEventListener('keydown', e => { if (!page) return; if (e.key === 'Escape') closeLogin(); });
addEventListener('hashchange', closeLogin);
const lgCss = el('style'); lgCss.textContent = `
.login-open #bar,.login-open #scroll,.login-open #tabs,.login-open #pinbar{visibility:hidden!important}
.login-open #tabs *,.login-open #scroll *{visibility:hidden!important}
.login-open body::after,.login-open #toast{display:none}
#login{--gold:#8A5A12;--foil:linear-gradient(135deg,#FFE7A8,#E0A93B 48%,#B97F1E);position:fixed;inset:0;z-index:70;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;padding:calc(20px + env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) calc(14px + env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left))}
:root[data-theme="dark"] #login{--gold:#F0C871}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) #login{--gold:#F0C871}}
#login *{box-sizing:border-box}
#login .lg-in{width:100%;max-width:380px;margin:auto;text-align:center}
#login .lg-arch{position:relative;padding:30px 24px 24px;border-radius:190px 190px 36px 36px;background:var(--glass-bg);box-shadow:inset 0 1px 0 var(--glass-hi),var(--glass-sh);-webkit-backdrop-filter:blur(24px) saturate(1.7);backdrop-filter:blur(24px) saturate(1.7)}
#login .lg-arch::before,#login .lg-arch::after{content:"";position:absolute;pointer-events:none;border-radius:inherit;inset:0;padding:1.5px;background:linear-gradient(165deg,#FFE9B0,#E0A93B 30%,rgba(224,169,59,.18) 62%,#E0A93B);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
#login .lg-arch::after{inset:7px;padding:1px;border-radius:183px 183px 29px 29px;opacity:.42}
#login .lg-seal{position:relative;width:158px;height:158px;margin:0 auto 14px}
#login .lg-ring{position:absolute;inset:0;width:100%;height:100%;animation:lgTurn 90s linear infinite}
#login .busy .lg-ring{animation-duration:5s}
@keyframes lgTurn{to{transform:rotate(360deg)}}
#login .lg-logo{position:absolute;inset:25px;width:108px;height:108px;border-radius:50%;object-fit:cover}
#login h1{margin:0 0 6px;font:600 1.42rem/1.25 var(--geez);outline:none;text-wrap:balance}
#login .lg-lead{margin:0 auto 20px;max-width:30ch;font-size:.95rem;text-wrap:balance;overflow-wrap:anywhere}
#login .lg-with{display:grid;gap:10px}
#login .lg-pill{display:flex;align-items:center;justify-content:center;gap:10px;height:52px;border-radius:26px;border:1px solid #747775;background:#fff;color:#1F1F1F;font:inherit;font-weight:600;transition:transform .15s}
#login .lg-pill.apple{background:#000;color:#fff;border-color:#000}
#login .lg-pill img{width:20px;height:20px;object-fit:contain}
#login .lg-pill:active,#login .lg-go:active{transform:scale(.97)}
#login .lg-or{display:flex;align-items:center;gap:12px;margin:12px 8px;font-size:.9rem}
#login .lg-or::before,#login .lg-or::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--gold))}
#login .lg-or::after{transform:scaleX(-1)}
#login .lg-mail{display:flex;align-items:center;height:54px;border-radius:27px;padding:0 5px 0 20px;background:var(--glass-cell);border:1px solid var(--glass-bd);transition:border-color .2s,box-shadow .2s}
#login .lg-mail:focus-within{border-color:var(--gold);box-shadow:0 0 0 3px rgba(224,169,59,.28)}
#login .lg-mail input{flex:1;min-width:0;height:100%;border:0;background:none;outline:none;color:var(--ink);font:inherit;font-size:16px;padding:0;-webkit-appearance:none;appearance:none}
#login .lg-mail input::placeholder{color:var(--ink);opacity:.7}
#login .lg-go{flex:none;width:44px;height:44px;border:0;border-radius:50%;background:var(--foil);display:grid;place-items:center;transition:transform .15s}
#login .lg-go svg{width:22px;height:22px;fill:none;stroke:#1B2644;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
#login .lg-code{position:relative;display:grid;grid-template-columns:repeat(6,1fr);gap:7px}
#login .lg-code span{height:56px;border-radius:14px;background:var(--glass-cell);border:1px solid var(--glass-bd);display:grid;place-items:center;font-size:1.5rem;font-weight:600}
#login .lg-code:focus-within .on{border-color:var(--gold);box-shadow:0 0 0 3px rgba(224,169,59,.28)}
#login .lg-code input{position:absolute;inset:0;width:100%;height:100%;border:0;padding:0;background:none;color:transparent;caret-color:transparent;outline:none;font-size:16px;letter-spacing:2em}
#login button[disabled]{opacity:.55}
#login .lg-hint{margin:10px 0 0;font-size:.85rem;color:var(--ink);opacity:.82}
#login .err{margin:10px 0 0;font-size:.92rem;font-weight:500;color:#9B1C14}
:root[data-theme="dark"] #login .err{color:#FFC2BA}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) #login .err{color:#FFC2BA}}
#login .links{display:flex;justify-content:space-between;gap:12px;margin:4px 0 -10px}
#login .links button,#login .lg-skip{background:none;border:0;color:var(--ink);font:inherit;font-weight:600;min-height:44px;padding:0 4px}
#login .links button{font-size:.92rem}#login .links button[disabled]{font-weight:400}
#login .lg-skip{margin-top:10px;padding:0 16px}
#login .lg-legal{margin:0;font-size:.8rem;color:var(--ink);opacity:.8}#login .lg-legal a{color:inherit}
#login button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
#acct .btn.primary{color:var(--onacc)}
@media (max-height:700px){#login .lg-arch{padding-top:20px}#login .lg-seal{width:124px;height:124px;margin-bottom:8px}#login .lg-logo{inset:20px;width:84px;height:84px}#login .lg-lead{margin-bottom:14px}}
@media (prefers-reduced-motion:reduce){#login .lg-ring{animation:none}}`;
document.head.append(lgCss);
function draw() { const c = document.getElementById('acct'); if (c) fill(c); if (page) { if (session()) closeLogin(); else drawLogin(); } }
function place() {
  const v = document.getElementById('view'); if (!v || !/^#\/more\b/.test(location.hash) || document.getElementById('acct')) return;
  const first = v.querySelector('.group'); if (!first) return;
  step = 'home'; err = '';
  const c = el('section', 'group'); c.id = 'acct'; fill(c); first.before(c);
  v.querySelectorAll('.group p').forEach(p => { if (/^This app has no accounts/.test(p.textContent)) p.textContent = 'You can use the app without an account. If you sign in, we keep your email, saved hymns, playlists and recently played, only to sync your devices.'; });
}
function start() {
  const v = document.getElementById('view'); if (!v) return;
  new MutationObserver(place).observe(v, { childList: true }); place(); sync(); loadProviders();
  if (oauthReturn()) return;
  // First time the app is opened: show the sign-in page once. Never on a shared hymn or playlist link, so those open straight away.
  if (!session() && (pending() || !read(S_SEEN, false)) && /^(#\/?(home)?)?$/.test(location.hash)) openLogin();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

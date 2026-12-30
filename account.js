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
const st = el('style'); st.textContent = '#acct .field{margin-bottom:12px}#acct .btn{width:100%;flex:none}#acct .dlg-actions{margin-top:12px}#acct .dlg-actions .btn{flex:1;width:auto}#acct .who{color:var(--ink);font-weight:600;overflow-wrap:anywhere}#acct .code{letter-spacing:.3em;text-align:center;font-size:20px}#acct .err{color:#D6453D;margin:0 0 12px}:root[data-theme="dark"] #acct .err{color:#FF8A80}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) #acct .err{color:#FF8A80}}#acct .links{display:flex;justify-content:space-between;gap:12px;margin-top:8px}#acct .links button{background:none;border:0;color:var(--accent);font:inherit;font-weight:600;min-height:44px;padding:0}#acct .links button[disabled]{color:var(--muted);font-weight:400}'; document.head.append(st);
let step = 'home', err = '', working = false, tick = 0;
const pending = () => { const p = read(S_PENDING, null); return p && Date.now() - p.at < 3600000 ? p : null; };
const SAY = {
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
  clearInterval(tick); c.replaceChildren(el('h3', '', 'Account'));
  const s = session(), p = pending();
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
  } else if (p) {
    c.append(el('p', '', 'We sent a code to ' + p.email + '. It can take a minute; check your spam folder too.')); oops();
    const f = el('form'), i = el('input', 'field code'); Object.assign(i, { type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 12, placeholder: '••••••' }); i.setAttribute('aria-label', 'Code from the email');
    const b = el('button', 'btn primary', working ? 'Checking…' : 'Sign in'); b.type = 'submit'; b.disabled = working;
    f.noValidate = true; f.onsubmit = e => { e.preventDefault(); const code = i.value.replace(/\D/g, ''); if (code.length < 6) { err = 'Enter the whole code from the email.'; draw(); return; } checkCode(p.email, code); };
    f.append(i, b); c.append(f);
    const l = el('div', 'links'), a = el('button', '', 'Use another email'), r = el('button'); a.type = r.type = 'button';
    a.onclick = () => { drop(S_PENDING); err = ''; draw(); }; r.onclick = () => sendCode(p.email);
    const left = () => { const n = Math.ceil((p.at + 60000 - Date.now()) / 1000); r.disabled = working || n > 0; r.textContent = n > 0 ? 'New code in ' + n + 's' : 'Send a new code'; if (n <= 0) clearInterval(tick); };
    left(); tick = setInterval(left, 1000); l.append(a, r); c.append(l);
  } else {
    c.append(el('p', '', 'Sign in to keep your saved hymns and playlists on all your devices. You don’t need an account to use the app.')); oops();
    const f = el('form'), i = el('input', 'field'); Object.assign(i, { type: 'email', inputMode: 'email', autocomplete: 'email', placeholder: 'Your email', value: typed }); i.setAttribute('aria-label', 'Your email'); i.oninput = () => { typed = i.value; };
    const b = el('button', 'btn primary', working ? 'Sending…' : 'Send me a code'); b.type = 'submit'; b.disabled = working;
    f.noValidate = true; f.onsubmit = e => { e.preventDefault(); const m = i.value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(m)) { err = 'Enter your email address.'; draw(); return; } sendCode(m); };
    f.append(i, b); c.append(f);
  }
  c.querySelectorAll('.dlg-actions button').forEach(b => { b.disabled = working; });
}
let typed = '';
function draw() { const c = document.getElementById('acct'); if (c) fill(c); }
function place() {
  const v = document.getElementById('view'); if (!v || !/^#\/more\b/.test(location.hash) || document.getElementById('acct')) return;
  const first = v.querySelector('.group'); if (!first) return;
  step = 'home'; err = '';
  const c = el('section', 'group'); c.id = 'acct'; fill(c); first.before(c);
  v.querySelectorAll('.group p').forEach(p => { if (/^This app has no accounts/.test(p.textContent)) p.textContent = 'You can use the app without an account. If you sign in, we keep your email, saved hymns, playlists and recently played, only to sync your devices.'; });
}
function start() {
  const v = document.getElementById('view'); if (!v) return;
  new MutationObserver(place).observe(v, { childList: true }); place(); sync();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

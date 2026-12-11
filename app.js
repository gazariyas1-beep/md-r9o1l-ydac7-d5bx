(() => {
'use strict';

/* ---------- store-app hooks (inactive in the browser) ---------- */
const Cap = window.Capacitor;
const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const LN = isNative && Cap.Plugins && Cap.Plugins.LocalNotifications;
const REMOTE = 'https://mezmurdebterapp.gazariyas1.workers.dev/';   // the live site; the store apps read the daily video list from here

/* ---------- new-hymn alerts (OneSignal) ---------- */
const OS_ID = (window.APP_CONFIG && window.APP_CONFIG.oneSignalAppId) || '';
const nativeOS = isNative && window.plugins && window.plugins.OneSignal;     // the store apps use OneSignal's plugin
window.OneSignalDeferred = window.OneSignalDeferred || [];
const pushAvailable = !!OS_ID && (isNative ? !!nativeOS : true);
if (OS_ID && !isNative) {
  const sc = document.createElement('script'); sc.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'; sc.defer = true; document.head.append(sc);
  window.OneSignalDeferred.push(async OneSignal => {
    await OneSignal.init({ appId: OS_ID, serviceWorkerPath: new URL('sw.js', location.href).pathname, serviceWorkerParam: { scope: new URL('./', location.href).pathname } });
  });
} else if (OS_ID && nativeOS) { try { nativeOS.initialize(OS_ID); } catch (e) {} }
const push = {
  web() { return new Promise(res => window.OneSignalDeferred.push(os => res(os))); },
  async isOn() {
    try {
      if (nativeOS) return !!(await nativeOS.User.pushSubscription.getOptInAsync());
      const os = await this.web(); return !!os.User.PushSubscription.optedIn;
    } catch (e) { return false; }
  },
  async turnOn() {
    try {
      if (nativeOS) { await nativeOS.Notifications.requestPermission(true); return this.isOn(); }
      const os = await this.web(); await os.Notifications.requestPermission(); await os.User.PushSubscription.optIn(); return !!os.User.PushSubscription.optedIn;
    } catch (e) { return false; }
  },
  async turnOff() {
    try { if (nativeOS) await nativeOS.User.pushSubscription.optOut(); else (await this.web()).User.PushSubscription.optOut(); } catch (e) {}
  }
};

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const ICON = {
  home: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  hymns: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  saints: '<path d="M12 2.6v18.8M10.1 5.1h3.8M6.6 8.7h10.8M9 16.4l6 2.4"/>',
  saved: '<path d="M12 20s-7-4.6-9-9.2C1.8 7.4 3.8 4 7.2 4c2 0 3.4 1 4.8 2.8C13.4 5 14.8 4 16.8 4 20.2 4 22.2 7.4 21 10.8 19 15.4 12 20 12 20z"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  library: '<path d="M4 6h10M4 11h10M4 16h6"/><path d="M19 14V5l-5 1.2"/><circle cx="17" cy="16" r="2.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  shuffle: '<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  play: '<path d="M8 5.5v13l11-6.5z" style="fill:currentColor;stroke:none"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>'
};
const svg = (n, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
let toastTimer;
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); };

/* ---------- data ---------- */
let byId = {}, SAINT_LIST = [];
// English or Amharic: an English name that sits beside an Amharic name means an English video; an Amharic main name means an Amharic video
const ENW = /\b(the|of|my|your|you|our|in|to|for|who|his|her|from|with|all|and|an|is|are|me|we|us|on|at|by|he|she|that|this|there|was|be|not|but|or|so|if|when|how|what|why|where|english)\b/i;
function langOf(s) {
  const main = (s.t.split('||').map(x => x.trim()).filter(Boolean)[0]) || '';
  if (/[\u1200-\u137F]/.test(main)) return 'am';
  if (/Guragigna|Tigrigna|Tigrinya|Oromo/i.test(s.t)) return '';
  if (/[\u1200-\u137F]/.test(s.t)) return 'en';
  if (ENW.test(s.t.replace(/Ethiopian|Orthodox|Tewahedo|Tewahdo|Zetewahedo|Eritrean/gi, ''))) return 'en';
  const ly = LYRICS[s.id];
  if (ly) { const w = (ly.join(' ').toLowerCase().match(/[a-z']+/g) || []); if (w.length > 20 && w.filter(x => ENW.test(x)).length / w.length > 0.12) return 'en'; }
  return 'am';
}
function engLyrics(s) {
  const ly = LYRICS[s.id]; if (!ly) return false;
  const w = ly.join(' ').toLowerCase().match(/[a-z']+/g) || [];
  return w.length >= 8 && w.filter(x => ENW.test(x)).length / w.length > 0.12;
}
function prep(s) {
  const p = s.t.split('||').map(x => x.trim()).filter(Boolean);
  s.main = p[0] || ('Hymn ' + s.id.replace(/\D/g, ''));
  s.sub = p.slice(1).join(' · ');
  s.q = s.t.toLowerCase();
  s.topics = Object.keys(TOPICS).filter(k => TOPICS[k][1].test(s.t));
  s.lang = langOf(s);
}
// Amharic names for the saints and feasts, shown under the English names
const SAINT_AM = { trinity: 'ቅድስት ሥላሴ', medhane: 'መድኃኔ ዓለም', mary: 'ቅድስት ድንግል ማርያም', michael: 'ቅዱስ ሚካኤል', gabriel: 'ቅዱስ ገብርኤል', raphael: 'ቅዱስ ሩፋኤል', george: 'ቅዱስ ጊዮርጊስ', peterpaul: 'ጴጥሮስና ጳውሎስ', tekle: 'አቡነ ተክለ ሃይማኖት', gebre: 'አቡነ ገብረ መንፈስ ቅዱስ', newyear: 'እንቁጣጣሽ', meskel: 'መስቀል', lidet: 'ልደት (ገና)', timket: 'ጥምቀት', hosanna: 'ሆሣዕና', passion: 'ሕማማት', tinsae: 'ትንሣኤ', ascension: 'ዕርገት', pentecost: 'ጰራቅሊጦስ', transfig: 'ደብረ ታቦር' };
const saintCount = k => SONGS.filter(s => s.topics.includes(k)).length;
function rebuild() {
  SONGS.forEach(prep);
  byId = Object.fromEntries(SONGS.map(s => [s.id, s]));
  // lyrics saved by name for hymns that arrive with the daily update
  const nameKey = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  if (typeof LYRICS_BY_NAME !== 'undefined') SONGS.forEach(s => {
    if (LYRICS[s.id]) return;
    for (const part of s.t.split('||')) {
      const pk = nameKey(part); let l = LYRICS_BY_NAME[pk];
      if (!l && pk.length >= 12) for (const k in LYRICS_BY_NAME) if (k.length >= 12 && (pk.includes(k) || k.includes(pk))) { l = LYRICS_BY_NAME[k]; break; }   // the title only has to contain the key words
      if (l) { LYRICS[s.id] = l; break; }
    }
  });
  SONGS.forEach(s => { s.en = s.lang === 'en' || engLyrics(s) || (typeof ENGLISH_IDS !== 'undefined' && ENGLISH_IDS.includes(s.id)); });   // English video, or translated into English
  SAINT_LIST = SAINTS.filter(([k]) => TOPICS[k] && saintCount(k) > 0);
}
rebuild();
const thumb = s => 'https://i.ytimg.com/vi/' + encodeURIComponent(s.v) + '/mqdefault.jpg';
const art = s => s.b ? 'b/' + s.id + '.jpg' : thumb(s);

/* ---------- saved + recent ---------- */
let favs = new Set(store.get('favs', []));
let recent = store.get('recent', []);
const saveFavs = () => { store.set('favs', [...favs]); acctPush(); };

/* ---------- playlists (kept on the phone) ---------- */
let playlists = store.get('playlists', []);
const savePL = () => { store.set('playlists', playlists); acctPush(); };
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const plById = id => playlists.find(p => p.id === id);
const secs = d => (d || '').split(':').filter(Boolean).reduce((x, n) => x * 60 + (Number(n) || 0), 0);
const fmtDur = sec => { const m = Math.max(1, Math.round(sec / 60)); return m >= 60 ? Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; };
function plMeta(ids) { const ss = ids.map(id => byId[id]).filter(Boolean), t = ss.reduce((x, s) => x + secs(s.d), 0); return ss.length + ' hymn' + (ss.length === 1 ? '' : 's') + (t ? ' · ' + fmtDur(t) : ''); }
const coverUrl = s => s.b ? art(s) : 'https://i.ytimg.com/vi/' + encodeURIComponent(s.v) + '/mqdefault.jpg';
function mosaic(ids, size) {
  const m = el('span', 'mos ' + size), ss = ids.map(id => byId[id]).filter(Boolean).slice(0, 4);
  if (!ss.length) { m.classList.add('empty'); m.innerHTML = svg('library'); return m; }
  m.classList.add('n' + ss.length);
  ss.forEach(s => { const i = el('img'); i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.src = coverUrl(s); i.onerror = () => { i.style.visibility = 'hidden'; }; m.append(i); });
  return m;
}
function encodeShared(p) { return btoa(unescape(encodeURIComponent(JSON.stringify({ n: p.name, i: p.ids })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function decodeShared(arg) {
  try {
    const j = JSON.parse(decodeURIComponent(escape(atob(String(arg).replace(/-/g, '+').replace(/_/g, '/')))));
    if (!j || !Array.isArray(j.i)) return null;
    return { n: String(j.n || 'Shared playlist').slice(0, 60), i: j.i.filter(x => typeof x === 'string' && /^[hv][A-Za-z0-9_-]{1,20}$/.test(x)).slice(0, 300) };
  } catch (e) { return null; }
}
function setFav(b) {
  const id = b.dataset.id, on = favs.has(id), s = byId[id];
  b.setAttribute('aria-pressed', on);
  b.setAttribute('aria-label', (on ? 'Remove from saved: ' : 'Save: ') + s.main);
  b.innerHTML = svg('saved', on ? 'on' : '') + (b.dataset.text ? `<span>${on ? 'Saved' : 'Save'}</span>` : '');
}
function favBtn(id, text, cls) {
  const b = el('button', cls || 'fav'); b.type = 'button'; b.dataset.id = id; if (text) b.dataset.text = '1'; setFav(b); return b;
}
function toggleFav(id) {
  favs.has(id) ? favs.delete(id) : favs.add(id);
  saveFavs();
  document.querySelectorAll('.fav[data-id="' + id + '"]').forEach(setFav);
  if (route.name === 'saved') views.saved($('#view'));
  toast(favs.has(id) ? 'Saved' : 'Removed from saved');
}

/* ---------- pieces ---------- */
function img(src, fallbackHide, eager) {
  const i = el('img'); i.src = src; i.alt = ''; i.loading = eager ? 'eager' : 'lazy'; i.decoding = 'async';
  if (fallbackHide) i.onerror = () => { i.style.visibility = 'hidden'; };
  return i;
}
// YouTube cover at the best quality it has: full-size first, then the standard one
function ytImg(s, big, eager) {
  const i = el('img'); i.alt = ''; i.loading = eager ? 'eager' : 'lazy'; i.decoding = 'async';
  const urls = [];
  if (big && s.id[0] === 'v') urls.push((isNative ? REMOTE : '') + 'b/' + s.v + '.jpg');            // our own saved copy, if the daily update made one
  (big ? ['maxresdefault', 'sddefault', 'hqdefault'] : ['hqdefault']).forEach(n => urls.push('https://i.ytimg.com/vi/' + encodeURIComponent(s.v) + '/' + n + '.jpg'));
  let k = 0;
  const load = () => { i.src = urls[k]; };
  i.onerror = () => { if (++k < urls.length) load(); else i.style.visibility = 'hidden'; };
  i.onload = () => { if (i.naturalWidth < 200 && k + 1 < urls.length) { k++; load(); } };   // YouTube's tiny "no picture" placeholder
  load(); return i;
}
function thumbBox(s, big, eager) {
  const w = el('span', 'thumb'); w.append(s.b ? img(art(s), true, eager) : ytImg(s, big, eager));
  if (s.d) w.append(el('em', 'dur', s.d));
  return w;
}
function row(s) {
  const r = el('div', 'row'), a = el('a', 'rl'); a.href = '#/play/' + s.id;
  const t = el('span', 'rt'); t.append(el('b', '', s.main)); if (s.sub) t.append(el('small', '', s.sub)); if (s.c) t.append(el('i', 'tag', 'Collection'));
  a.append(thumbBox(s), t); r.append(a, favBtn(s.id)); return r;
}
function card(s, eager) {
  const a = el('a', 'card'); a.href = '#/play/' + s.id;
  a.append(thumbBox(s, true, eager), el('b', '', s.main)); if (s.sub) a.append(el('small', '', s.sub)); return a;
}
function listInto(box, songs, emptyText) {
  box._ids = songs.map(s => s.id); box.classList.add('ctxlist'); box.replaceChildren();
  if (!songs.length) { box.append(el('p', 'empty', emptyText)); return; }
  const f = document.createDocumentFragment(); songs.forEach(s => f.append(row(s))); box.append(f);
}
function scroller(songs) {
  const b = el('div', 'scroller ctxlist'); b._ids = songs.map(s => s.id); songs.forEach((s, i) => b.append(card(s, i < 4))); return b;
}
function section(title, node, moreHref, moreText) {
  const h = el('h2', 'sec'); h.append(el('span', '', title));
  if (moreHref) { const a = el('a', '', moreText || 'See all'); a.href = moreHref; h.append(a); }
  const f = document.createDocumentFragment(); f.append(h, node); return f;
}
function empty(icon, text) {
  const d = el('div', 'empty'); d.innerHTML = svg(icon); d.append(el('p', '', text)); return d;
}

/* ---------- skeleton screens: grey shapes of what is coming, shown while it loads ---------- */
function skel(kind) {
  const d = el('div', 'skel ' + kind); d.setAttribute('role', 'status');
  d.append(el('span', 'vh', 'Loading…'));
  const bone = (cls, box) => { const x = el('span', 'sk ' + cls); x.setAttribute('aria-hidden', 'true'); (box || d).append(x); return x; };
  const skRow = () => { const r = el('div', 'sk-r'); bone('sk-thumb', r); const t = el('div', 'sk-t'); bone('sk-line w80', t); bone('sk-line w50 sm', t); r.append(t); d.append(r); };
  if (kind === 'play') {
    bone('sk-video'); bone('sk-line w70 lg'); bone('sk-line w40');
    const r = el('div', 'sk-acts'); bone('sk-btn', r); bone('sk-btn', r); d.append(r);
    bone('sk-line w30 lg gap'); [90, 75, 85, 60, 80, 70].forEach(w => bone('sk-line w' + w));
  } else if (kind === 'acct') {
    const r = el('div', 'sk-r'); bone('sk-avatar', r); const t = el('div', 'sk-t'); bone('sk-line w60', t); bone('sk-line w40 sm', t); r.append(t); d.append(r);
    bone('sk-line w90'); bone('sk-btn wide');
  } else { for (let i = 0; i < 6; i++) skRow(); }
  return d;
}
// Pictures shimmer until they arrive; one that cannot load settles to a plain tile instead of shimmering forever
document.addEventListener('load', e => { const i = e.target; if (i.tagName === 'IMG') { i.classList.add('ld'); if (i.parentNode && i.parentNode.classList) i.parentNode.classList.add('ld'); } }, true);
document.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG') setTimeout(() => { if (i.style.visibility === 'hidden') { i.classList.add('noimg'); if (i.parentNode && i.parentNode.classList) i.parentNode.classList.add('noimg'); } }, 0); }, true);

/* ---------- install ---------- */
const ua = navigator.userAgent;
const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInApp = /FBAN|FBAV|Instagram|TikTok|Snapchat|Line\/|Telegram|Twitter|LinkedInApp|MicroMessenger|; wv\)/i.test(ua);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; fillSlots(); });
addEventListener('appinstalled', () => { deferred = null; fillSlots(); toast('Installed'); });
function installCard(force) {
  if (standalone) return null;
  if (!force && store.get('installDismissed', false)) return null;
  let msg, action;
  if (deferred) { msg = 'Install Mezmur Debter on your phone for quick access.'; action = 'Install'; }
  else if (isInApp) { msg = isIOS ? 'To install, open this page in Safari, then tap Share and Add to Home Screen.' : 'To install, open this page in Chrome, then tap Install app.'; }
  else if (isIOS) { msg = 'To install, tap the Share button, then Add to Home Screen.'; }
  else return null;
  const c = el('div', 'install'); c.append(el('p', '', msg));
  if (action) { const b = el('button', 'go', action); b.type = 'button'; b.onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; fillSlots(); }; c.append(b); }
  if (!force) { const x = el('button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Dismiss'); x.onclick = () => { store.set('installDismissed', true); fillSlots(); }; c.append(x); }
  return c;
}
function slot(force) { const s = el('div', 'install-slot'); s.dataset.force = force ? '1' : ''; fill(s); return s; }
function fill(s) { s.replaceChildren(); const c = installCard(!!s.dataset.force); if (c) s.append(c); }
function fillSlots() { document.querySelectorAll('.install-slot').forEach(fill); }

/* ---------- theme ---------- */
function applyTheme() {
  const m = store.get('theme', 'system'), r = document.documentElement;
  m === 'system' ? r.removeAttribute('data-theme') : (r.dataset.theme = m);
  const dark = m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name="theme-color"]').content = dark ? '#070B1D' : '#1B2644';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

/* ---------- screens ---------- */
const views = {};
let ctx = null, ctxInfo = null, syncing = true, playToken = 0, wantAutoplay = false;
const HAS_CAL = typeof ECAL !== 'undefined';
const jdnOf = d => ECAL.jdnG(d.getFullYear(), d.getMonth() + 1, d.getDate());
// hymns that belong to the saints and feasts of a day: feast hymns first, then the monthly saint; hymns with lyrics before those without
function hymnsFor(its) {
  const seen = new Set(), out = [];
  [...its].sort((x, y) => (y.feast ? 1 : 0) - (x.feast ? 1 : 0)).forEach(it => {
    SONGS.filter(s => it.keys.some(k => s.topics.includes(k)) || (it.rx && it.rx.test(s.t)))
      .sort((x, y) => (LYRICS[y.id] ? 1 : 0) - (LYRICS[x.id] ? 1 : 0) || (x.c ? 1 : 0) - (y.c ? 1 : 0))
      .forEach(s => { if (!seen.has(s.id)) { seen.add(s.id); out.push(s); } });
  });
  return out;
}
function hymnOfDay(d = new Date()) {
  const all = SONGS.filter(s => LYRICS[s.id] && !s.c);
  if (HAS_CAL) {
    const j = jdnOf(d), list = hymnsFor(ECAL.items(j)).filter(s => !s.c), withL = list.filter(s => LYRICS[s.id]), pool = withL.length ? withL : list;
    if (pool.length) return pool[((j % pool.length) + pool.length) % pool.length];
  }
  if (!all.length) return null;
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return all[((day % all.length) + all.length) % all.length];
}

/* ---------- the calendar: today, and a month at a time ---------- */
function dayChip(i) { const c = el('span', 'daychip' + (i.feast ? ' feast' : '')); c.append(el('b', '', i.en), el('em', 'am', i.am)); return c; }
const dayHash = j => { const e = ECAL.ethFromJdn(j); return '#/day/' + e.y + '-' + e.m + '-' + e.d; };
// the page for one day: its date, saint or feast, the hymn of the day and more hymns for it
function dayCard(j) {
  const e = ECAL.ethFromJdn(j), g = ECAL.gFromJdn(j), when = new Date(g.y, g.m - 1, g.d), its = ECAL.items(j), box = el('div', 'today'), M = ECAL.MONTHS[e.m - 1];
  const head = el('div', 'today-head');
  head.append(el('b', '', M[0] + ' ' + e.d + ', ' + e.y), el('span', 'am', M[1] + ' ' + e.d), el('small', '', when.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })));
  box.append(head);
  if (its.length) { const names = el('div', 'today-names'); its.forEach(i => names.append(dayChip(i))); box.append(names); }
  else box.append(el('p', 'muted today-note', 'No saint is assigned to this day.'));
  const list = hymnsFor(its), hd = hymnOfDay(when);
  if (hd) {
    box.append(el('h3', 'today-h', 'Hymn of the day'));
    const one = el('div', 'list ctxlist'); one._ids = [hd.id]; one.append(row(hd)); box.append(one);
    if (!list.length) box.append(el('p', 'muted today-note', 'No hymns are saved for this day’s saint yet, so here is a hymn to start with.'));
    const more = list.filter(s => s.id !== hd.id);
    if (more.length) { box.append(el('h3', 'today-h', 'More for this day')); const ml = el('div', 'list ctxlist'); ml._ids = more.map(s => s.id); more.slice(0, 12).forEach(s => ml.append(row(s))); box.append(ml); }
  }
  return box;
}
views.day = v => {
  const m = /^(\d+)-(\d+)-(\d+)$/.exec(route.arg || ''), y = m && +m[1], mo = m && +m[2], d = m && +m[3];
  if (!m || mo < 1 || mo > 13 || d < 1 || d > ECAL.daysIn(y, mo)) { v.append(empty('library', 'That day was not found.')); return; }
  const j = ECAL.jdnE(y, mo, d); v.append(dayCard(j));
  const nav = el('div', 'day-nav');
  [['Previous day', -1, 'back'], ['Next day', 1, 'chev']].forEach(([label, dj, ic]) => { const b = el('button', 'btn glassbtn'); b.type = 'button'; b.innerHTML = (dj < 0 ? svg(ic) : '') + '<span>' + label + '</span>' + (dj > 0 ? svg(ic) : ''); b.onclick = () => go(dayHash(j + dj)); nav.append(b); });
  v.append(nav);
};
let calY = null, calM = null;
// a month at a time; tapping a day opens that day's page
function calendarBlock() {
  const now = new Date(), t = ECAL.ethFromJdn(jdnOf(now));
  if (calY === null) { calY = t.y; calM = t.m; }
  const box = el('div', 'cal-block');
  function draw() {
    box.replaceChildren();
    const nd = ECAL.daysIn(calY, calM), M = ECAL.MONTHS[calM - 1];
    const nav = el('div', 'cal-nav');
    const step = (label, dm) => { const b = el('button', 'iconbtn cal-btn'); b.type = 'button'; b.setAttribute('aria-label', label); b.innerHTML = svg(dm < 0 ? 'back' : 'chev'); b.onclick = () => { calM += dm; if (calM < 1) { calM = 13; calY--; } if (calM > 13) { calM = 1; calY++; } draw(); }; return b; };
    const title = el('div', 'cal-title'); title.append(el('b', '', M[0] + ' ' + calY), el('span', 'am', M[1]));
    nav.append(step('Previous month', -1), title, step('Next month', 1)); box.append(nav);
    if (!(calY === t.y && calM === t.m)) { const tb = el('button', 'chip'); tb.type = 'button'; tb.textContent = 'Back to today'; tb.style.marginBottom = '12px'; tb.onclick = () => { calY = t.y; calM = t.m; draw(); }; box.append(tb); }
    const grid = el('div', 'cal-grid');
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(w => grid.append(el('span', 'cal-wd', w)));
    for (let i = 0, f = ECAL.weekday(ECAL.jdnE(calY, calM, 1)); i < f; i++) grid.append(el('span', 'cal-blank'));
    for (let d = 1; d <= nd; d++) {
      const j = ECAL.jdnE(calY, calM, d), its = ECAL.items(j), feast = its.some(i => i.feast), has = hymnsFor(its).length > 0;
      const b = el('button', 'cal-day' + (feast ? ' feast' : '') + (calY === t.y && calM === t.m && d === t.d ? ' today' : '')); b.type = 'button'; b.textContent = d;
      b.setAttribute('aria-label', M[0] + ' ' + d + (its.length ? ': ' + its.map(i => i.en).join(', ') : ''));
      if (feast || has) b.append(el('i', 'dot'));
      b.onclick = () => go(dayHash(j)); grid.append(b);
    }
    box.append(grid);
    const feasts = []; for (let d = 1; d <= nd; d++) ECAL.items(ECAL.jdnE(calY, calM, d)).forEach(i => { if (i.feast) feasts.push([d, i]); });
    if (feasts.length) {
      box.append(el('h3', 'today-h', 'Feasts this month'));
      const fl = el('div', 'cal-feasts');
      feasts.forEach(([d, i]) => { const b = el('button', 'feastrow'); b.type = 'button'; b.append(el('b', '', String(d)), el('span', '', i.en), el('em', 'am', i.am)); b.onclick = () => go(dayHash(ECAL.jdnE(calY, calM, d))); fl.append(b); });
      box.append(fl);
    }
  }
  draw(); return box;
}
views.calendar = v => v.append(calendarBlock());

let hq = '', hf = 'all';

function heroCard(s) {
  const a = el('a', 'hero'); a.href = '#/play/' + s.id; a.setAttribute('aria-label', 'Play ' + s.main);
  const hi = s.b ? img(art(s), true, true) : ytImg(s, true, true);
  hi.classList.add('fade'); hi.setAttribute('fetchpriority', 'high');          // fade in once loaded: no blank box or broken-picture flash
  const bg = el('img', 'hero-bg'); bg.alt = ''; bg.setAttribute('aria-hidden', 'true');
  hi.addEventListener('load', () => { if (hi.naturalWidth >= 200) { hi.classList.add('on'); bg.src = hi.currentSrc || hi.src; } });
  a.append(bg);
  const box = el('div', 'hero-img'); box.append(hi, el('span', 'hero-new', 'New')); a.append(box);
  const bar = el('div', 'hero-bar');
  const txt = el('span', 'hero-txt'); txt.append(el('b', '', s.main));
  const meta = [s.sub, s.d].filter(Boolean).join(' \u00b7 '); if (meta) txt.append(el('small', '', meta));
  const pb = el('span', 'hero-play'); pb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
  bar.append(txt, pb); a.append(bar);
  return a;
}
views.home = v => {
  v.append(slot(false));
  if (SONGS[0]) v.append(heroCard(SONGS[0]));
  { const hd = hymnOfDay(); if (hd) { const box = el('div', 'list ctxlist'); box._ids = [hd.id]; box.append(row(hd)); v.append(section('Hymn of the day', box)); } }
  const av = el('div', 'scroller');
  SAINT_LIST.forEach(([k, label]) => {
    const a = el('a', 'av'); a.href = '#/saint/' + k; a.append(img('s/' + k + '.jpg', false, true), el('span', '', label), el('em', 'am', SAINT_AM[k] || ''), el('small', '', saintCount(k) + ' hymn' + (saintCount(k) === 1 ? '' : 's'))); av.append(a);
  });
  v.append(section('Saints and feasts', av, '#/saints'));
  if (SONGS.length > 1) v.append(section('More new hymns', scroller(SONGS.slice(1, 11)), '#/hymns'));
  const rec = recent.slice(0, 10).map(id => byId[id]).filter(Boolean);
  if (rec.length) v.append(section('Recently played', scroller(rec)));
  if (HAS_CAL) v.append(section('Calendar', calendarBlock()));
  const all = el('a', 'btn', 'See all ' + SONGS.length + ' hymns'); all.href = '#/hymns'; all.style.marginTop = '24px'; v.append(all);
  const vf = el('div', 'verse-foot'); vf.append(el('p', '', '“Now therefore write this song for yourselves, and teach it to the children.”'), el('small', '', 'Deuteronomy 31:19')); v.append(vf);
};

views.hymns = v => {
  const tools = el('div', 'tools');
  const q = el('input', 'search'); q.type = 'search'; q.placeholder = 'Search hymns'; q.value = hq; q.setAttribute('aria-label', 'Search hymns'); q.enterKeyHint = 'search'; q.autocomplete = 'off';
  const chips = el('div', 'chips');
  [['all', 'All'], ['en', 'English'], ['am', 'Amharic'], ['lyr', 'With lyrics'], ['col', 'Collections']].forEach(([k, label]) => {
    const b = el('button', 'chip type', label); b.type = 'button'; b.setAttribute('aria-pressed', hf === k);
    b.onclick = () => { hf = k; chips.querySelectorAll('.type').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); };
    chips.append(b);
  });
  tools.append(q, chips);
  const count = el('p', 'count'), list = el('div', 'list');
  v.append(tools, count, list);
  function draw() {
    const term = hq.trim().toLowerCase();
    const hits = SONGS.filter(s => (hf === 'all' || (hf === 'en' && s.en) || (hf === 'am' && s.lang === 'am') || (hf === 'col' && s.c) || (hf === 'lyr' && LYRICS[s.id])) && s.q.includes(term));
    count.textContent = hits.length + ' hymn' + (hits.length === 1 ? '' : 's');
    listInto(list, hits, 'No hymns match that search. Try a different word.');
  }
  q.oninput = () => { hq = q.value; draw(); };
  draw();
};

views.saints = v => {
  const p = el('p', 'muted', 'Tap a painting to see every hymn for it.'); p.style.marginTop = '0';
  const g = el('div', 'tiles');
  SAINT_LIST.forEach(([k, label]) => {
    const a = el('a', 'tile'); a.href = '#/saint/' + k;
    const n = saintCount(k);
    a.append(img('s/' + k + '.jpg'), el('span', '', label), el('em', 'am', SAINT_AM[k] || ''), el('small', '', n + ' hymn' + (n === 1 ? '' : 's'))); g.append(a);
  });
  v.append(p, g);
};

views.saint = v => {
  const k = route.arg, entry = SAINT_LIST.find(x => x[0] === k);
  if (!entry) { v.append(empty('saints', 'That topic was not found.')); return; }
  const hits = SONGS.filter(s => s.topics.includes(k));
  const h = el('div', 'shead'); const box = el('div');
  box.append(el('h2', '', entry[1]), el('p', 'am-sub', SAINT_AM[k] || ''), el('p', 'muted', hits.length + ' hymn' + (hits.length === 1 ? '' : 's')));
  h.append(img('s/' + k + '.jpg'), box);
  const list = el('div', 'list'); v.append(h, list); listInto(list, hits, 'No hymns yet.');
};

views.library = v => {
  const nb = el('button', 'btn newpl'); nb.type = 'button'; nb.innerHTML = svg('plus') + '<span>New playlist</span>';
  nb.onclick = () => dialog('New playlist', '', 'Create', { input: true }, n => { const p = { id: newId(), name: n, ids: [] }; playlists.push(p); savePL(); go('#/playlist/' + p.id); });
  v.append(nb);
  const lrow = (href, cover, name, sub) => { const a = el('a', 'lrow'); a.href = href; const tx = el('span', 'pltext'); tx.append(el('b', '', name), el('small', '', sub)); const ch = el('span', 'lchev'); ch.innerHTML = svg('chev'); a.append(cover, tx, ch); return a; };
  const nSaved = [...favs].filter(id => byId[id]).length, ft = el('span', 'mos s64 favtile'); ft.innerHTML = svg('saved', 'on');
  v.append(lrow('#/saved', ft, 'Saved hymns', nSaved + ' hymn' + (nSaved === 1 ? '' : 's')));
  if (accountOn && !acct.user && !store.get('signedIn', false)) { const n = el('a', 'link synclink', 'Sign in to keep these on all your devices'); n.href = '#/login'; v.append(n); }
  v.append(el('h2', 'sec', 'Your playlists'));
  if (!playlists.length) v.append(el('p', 'muted pl-hint', 'Make a playlist to group hymns for Sunday, a fasting season, or the car. Open any hymn and tap Add to playlist.'));
  playlists.forEach(p => v.append(lrow('#/playlist/' + p.id, mosaic(p.ids, 's64'), p.name, plMeta(p.ids))));
};

let plEdit = false;
function playList(ids, name, id, shuf) {
  ids = ids.filter(x => byId[x]); if (!ids.length) return;
  if (shuf) for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  ctx = ids; ctxInfo = { name, id }; wantAutoplay = true; go('#/play/' + ids[0]);
}
function plHead(v, name, ids) {
  const top = el('div', 'pl-top'), info = el('div', 'pl-info'); info.append(el('h1', 'pl-name', name), el('p', 'muted', plMeta(ids))); top.append(mosaic(ids, 's128'), info); v.append(top);
  const acts = el('div', 'pl-acts'), pa = el('button', 'btn primary'), sf = el('button', 'btn');
  pa.type = sf.type = 'button'; pa.innerHTML = svg('play') + '<span>Play all</span>'; sf.innerHTML = svg('shuffle') + '<span>Shuffle</span>';
  if (!ids.some(x => byId[x])) pa.disabled = sf.disabled = true;
  pa.onclick = () => playList([...ids], name, null, false); sf.onclick = () => playList([...ids], name, null, true);
  acts.append(pa, sf); v.append(acts);
}
views.playlist = v => {
  const p = plById(route.arg); if (!p) { v.append(empty('library', 'That playlist was not found.')); return; }
  plHead(v, p.name, p.ids);
  const tools = el('div', 'pl-tools');
  const tb = (label, fn) => { const b = el('button', 'chip', label); b.type = 'button'; b.onclick = fn; tools.append(b); return b; };
  tb('Rename', () => dialog('Rename playlist', '', 'Save', { input: true, value: p.name }, n => { p.name = n; savePL(); render(); }));
  tb(plEdit ? 'Done' : 'Reorder', () => { plEdit = !plEdit; render(); });
  tb('Share', () => sendShare({ title: p.name, text: p.name + ' · a playlist from Mezmur Debter Tewahedo', url: appUrl() + '#/shared/' + encodeShared(p) }));
  tb('Delete', () => dialog('Delete this playlist?', 'The hymns stay in the app. Only this list is deleted.', 'Delete', { danger: true }, () => { playlists = playlists.filter(x => x !== p); savePL(); location.replace('#/library'); }));
  v.append(tools);
  const list = el('div', 'list ctxlist'); const songs = p.ids.map(id => byId[id]).filter(Boolean);
  list._ids = songs.map(s => s.id); list._info = { name: p.name, id: p.id };
  if (!songs.length) { list.append(el('p', 'empty', 'No hymns yet. Open a hymn and tap Add to playlist.')); }
  songs.forEach(s => {
    if (!plEdit) { list.append(row(s)); return; }
    const r = el('div', 'row'), a = el('a', 'rl'); a.href = '#/play/' + s.id;
    const t = el('span', 'rt'); t.append(el('b', '', s.main)); if (s.sub) t.append(el('small', '', s.sub)); a.append(thumbBox(s), t); r.append(a);
    const idx = p.ids.indexOf(s.id);
    [['up', 'Move up', () => { if (idx > 0) { [p.ids[idx - 1], p.ids[idx]] = [p.ids[idx], p.ids[idx - 1]]; savePL(); render(); } }], ['down', 'Move down', () => { if (idx < p.ids.length - 1) { [p.ids[idx + 1], p.ids[idx]] = [p.ids[idx], p.ids[idx + 1]]; savePL(); render(); } }], ['close', 'Remove from playlist', () => { p.ids = p.ids.filter(x => x !== s.id); savePL(); render(); }]]
      .forEach(([ic, lab, fn]) => { const b = el('button', 'fav'); b.type = 'button'; b.setAttribute('aria-label', lab + ': ' + s.main); b.innerHTML = svg(ic); b.onclick = fn; r.append(b); });
    list.append(r);
  });
  v.append(list);
};
views.shared = v => {
  const d = decodeShared(route.arg); if (!d) { v.append(empty('library', 'This playlist link is not valid.')); return; }
  plHead(v, d.n, d.i);
  const keep = el('button', 'btn'); keep.type = 'button'; keep.style.marginTop = '12px'; keep.innerHTML = svg('plus') + '<span>Save to my playlists</span>';
  keep.onclick = () => { const p = { id: newId(), name: d.n, ids: d.i.filter(x => byId[x]) }; playlists.push(p); savePL(); toast('Saved to your playlists'); go('#/playlist/' + p.id); };
  v.append(keep);
  const list = el('div', 'list ctxlist'); const songs = d.i.map(id => byId[id]).filter(Boolean); list._ids = songs.map(s => s.id); list._info = { name: d.n, id: null };
  songs.forEach(s => list.append(row(s))); v.append(list);
};

views.saved = v => {
  v.replaceChildren();
  const ids = [...favs].reverse().map(id => byId[id]).filter(Boolean);
  if (!ids.length) { v.append(empty('saved', 'Tap the heart on any hymn to save it here.')); return; }
  v.append(el('p', 'count', ids.length + ' saved'));
  const list = el('div', 'list'); v.append(list); listInto(list, ids, '');
};

views.more = v => {
  const mode = store.get('theme', 'system');
  const g1 = el('div', 'group'); g1.append(el('h3', '', 'Appearance'));
  const seg = el('div', 'seg');
  [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].forEach(([k, label]) => {
    const b = el('button', '', label); b.type = 'button'; b.setAttribute('aria-pressed', mode === k);
    b.onclick = () => { store.set('theme', k); applyTheme(); seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
    seg.append(b);
  });
  g1.append(seg);
  const ZOOMS = [['Standard', 1], ['Large', 1.15], ['Larger', 1.3], ['Largest', 1.5]], curZ = store.get('zoom', 1);
  const gz = el('div', 'group'); gz.append(el('h3', '', 'Display size'), el('p', '', 'Make everything in the app bigger.'));
  const zs = el('div', 'seg');
  ZOOMS.forEach(([label, z]) => {
    const b = el('button', '', label); b.type = 'button'; b.setAttribute('aria-pressed', curZ === z);
    b.onclick = () => { store.set('zoom', z); applyZoom(); zs.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
    zs.append(b);
  });
  gz.append(zs);
  const ga = accountGroup(); if (ga) v.append(ga);
  v.append(g1, gz, slot(true));
  const g2 = el('div', 'group'); g2.append(el('h3', '', 'About'), el('p', '', 'Mezmur Debter Tewahedo shares Ethiopian and Eritrean Orthodox Tewahedo hymns. Every hymn here plays its video inside the app, and the words are written out so you can sing along.'));
  const g4 = el('div', 'group'); g4.append(el('h3', '', 'Share the app'), el('p', '', 'Send the app to family and friends.'));
  const sb = el('button', 'btn'); sb.type = 'button'; sb.innerHTML = svg('share') + '<span>Share the app</span>';
  sb.onclick = () => sendShare({ title: 'Mezmur Debter Tewahedo', text: 'Hymns with lyrics · Mezmur Debter Tewahedo', url: appUrl() }); g4.append(sb);
  v.append(g2, g4);
  const g3 = el('div', 'group'); g3.append(el('h3', '', 'Contact'), el('p', '', 'Questions or corrections to a hymn’s words? Send a message through the YouTube channel.'));
  const a = el('a', 'link', 'Open the YouTube channel'); a.href = 'https://www.youtube.com/@mezmurdebterzetewahedo'; a.target = '_blank'; a.rel = 'noopener'; g3.append(a);
  if (LN) {
    const cfg = store.get('remind', { on: false, time: '08:00' });
    const g5 = el('div', 'group'); g5.append(el('h3', '', 'Daily hymn reminder'), el('p', '', 'A gentle reminder each day with the hymn of the day.'));
    const r = el('div', 'row2');
    const sg = el('div', 'seg'); sg.style.flex = '1';
    [[false, 'Off'], [true, 'On']].forEach(([val, label]) => {
      const b = el('button', '', label); b.type = 'button'; b.setAttribute('aria-pressed', cfg.on === val);
      b.onclick = async () => {
        if (val) { try { const p = await LN.requestPermissions(); if (p.display !== 'granted') { toast('Turn on notifications for this app in your phone settings'); return; } } catch (e) { return; } }
        cfg.on = val; store.set('remind', cfg); sg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); scheduleReminders();
      };
      sg.append(b);
    });
    const tm = el('input', 'time'); tm.type = 'time'; tm.value = cfg.time; tm.setAttribute('aria-label', 'Reminder time');
    tm.onchange = () => { cfg.time = tm.value || '08:00'; store.set('remind', cfg); scheduleReminders(); };
    r.append(sg, tm); g5.append(r); v.append(g5);
  }
  if (pushAvailable) {
    const g7 = el('div', 'group'); g7.append(el('h3', '', 'New hymn alerts'), el('p', '', 'Get a notification when a new hymn is added.'));
    const sg2 = el('div', 'seg');
    const bOff = el('button', '', 'Off'), bOn = el('button', '', 'On'); bOff.type = bOn.type = 'button';
    const show = on => { bOn.setAttribute('aria-pressed', on); bOff.setAttribute('aria-pressed', !on); };
    show(false); push.isOn().then(show);
    bOn.onclick = async () => {
      const ok = await push.turnOn(); show(ok);
      toast(ok ? 'You will get new hymn alerts' : (isIOS && !standalone ? 'On iPhone, add the app to your Home Screen first' : 'Allow notifications for this app in your settings'));
    };
    bOff.onclick = async () => { await push.turnOff(); show(false); toast('New hymn alerts are off'); };
    sg2.append(bOff, bOn); g7.append(sg2); v.append(g7);
  }
  const g6 = el('div', 'group'); g6.append(el('h3', '', 'Privacy'), el('p', '', accountOn ? 'Accounts are optional. If you sign in, your email and your saved hymns and playlists are stored so they sync between your devices. Nothing else is collected.' : 'This app has no accounts and collects no personal information.'));
  const pa = el('a', 'link', 'Read the privacy policy'); pa.href = 'privacy.html'; pa.target = '_blank'; pa.rel = 'noopener'; g6.append(pa);
  v.append(g3, g6, el('p', 'foot', 'ይህችን መዝሙር ለእናንተ ጻፉ'));
};

views.play = v => {
  const s = byId[route.arg];
  if (!s) { v.append(syncing ? skel('play') : empty('hymns', 'That hymn was not found.')); return; }
  recent = [s.id, ...recent.filter(x => x !== s.id)].slice(0, 12); store.set('recent', recent);
  if (!ctx || !ctx.includes(s.id)) { ctx = SONGS.map(x => x.id); ctxInfo = null; }
  const token = ++playToken, ci = ctx.indexOf(s.id), nextSong = byId[ctx[ci + 1]], auto = !!ctxInfo && !isNative && store.get('autoNext', true);

  showFrame(s, token, nextSong, auto);
  if (ctxInfo) { const pf = el('p', 'playfrom'); pf.append(document.createTextNode('Playing from '), el('b', '', ctxInfo.name + ' · ' + (ci + 1) + ' of ' + ctx.length)); v.append(pf); }
  v.append(el('h1', 'ptitle', s.main));
  if (s.sub) v.append(el('p', 'psub', s.sub));
  if (s.d) v.append(el('p', 'psub', s.d + (s.c ? ' · Collection' : '')));

  const acts = el('div', 'acts');
  const ap = el('button', 'btn'); ap.type = 'button'; ap.innerHTML = svg('library') + '<span>Add to playlist</span>'; ap.onclick = () => openAddSheet(s);
  acts.append(favBtn(s.id, true, 'btn fav'), ap); v.append(acts);

  const i = ctx.indexOf(s.id), pv = byId[ctx[i - 1]], nx = byId[ctx[i + 1]];
  const pn = el('div', 'pn');
  const mk = (cls, x, label, icon, first) => {
    const a = el('a', cls + (x ? '' : ' off')); if (x) a.href = '#/play/' + x.id;
    const t = el('span'); t.append(el('small', '', label), el('b', '', x ? x.main : '—'));
    a.innerHTML = first ? svg(icon) : ''; a.append(t); if (!first) a.insertAdjacentHTML('beforeend', svg(icon)); return a;
  };
  pn.append(mk('prev', pv, 'Previous', 'prev', true), mk('next', nx, 'Next', 'next', false)); v.append(pn);
  if (ctxInfo && !isNative) {
    const on = store.get('autoNext', true), sr = el('button', 'switchrow'); sr.type = 'button'; sr.setAttribute('aria-pressed', on);
    sr.innerHTML = '<span>Play the next hymn automatically</span><span class="sw' + (on ? ' on' : '') + '"></span>';
    sr.onclick = () => { store.set('autoNext', !on); render(); };
    v.append(sr);
  }
  if (ctxInfo && ctx.length > ci + 1) {
    v.append(el('h2', 'sec', 'Up next'));
    const un = el('div', 'list ctxlist'); un._ids = ctx; un._info = ctxInfo;
    ctx.slice(ci + 1, ci + 6).forEach(id => { if (byId[id]) un.append(row(byId[id])); }); v.append(un);
  }

  const lines = LYRICS[s.id];
  const head = el('div', 'lyhead'); head.append(el('h2', '', 'Lyrics'));
  if (lines && lines.length) {
    const sz = el('div', 'sz');
    [['A−', -.1], ['A+', .1]].forEach(([l, d]) => { const b = el('button', '', l); b.type = 'button'; b.setAttribute('aria-label', d < 0 ? 'Smaller text' : 'Larger text'); b.onclick = () => { const n = Math.min(2, Math.max(.9, (store.get('lyr', 1.2)) + d)); store.set('lyr', n); document.documentElement.style.setProperty('--lyr', n + 'rem'); }; sz.append(b); });
    const rb = el('button', 'rdbtn', 'Reading mode'); rb.type = 'button'; rb.onclick = () => openReader(s, lines);
    head.append(rb, sz);
  }
  v.append(head);
  const ly = el('div', 'lyrics');
  if (lines && lines.length) lines.forEach(t => { const c = t.startsWith('*'); ly.append(el('p', c ? 'ch' : '', c ? t.slice(1) : t)); });
  else ly.append(el('p', 'muted', 'Lyrics coming soon.'));
  v.append(ly);
};

function closeSheet() { const o = $('#sheetbox'); if (o) o.remove(); }
function openOverlay(center) {
  closeSheet();
  const o = el('div', 'overlay' + (center ? ' center' : '')); o.id = 'sheetbox';
  o.addEventListener('click', e => { if (e.target === o) closeSheet(); });
  const box = el('div', 'sheet' + (center ? ' dialog' : '')); o.append(box); document.body.append(o); return box;
}
function dialog(title, msg, label, { input, value, danger } = {}, cb) {
  const box = openOverlay(true); box.append(el('h3', '', title)); if (msg) box.append(el('p', 'muted', msg));
  let inp = null;
  if (input) { inp = el('input', 'field'); inp.type = 'text'; inp.value = value || ''; inp.maxLength = 60; inp.placeholder = 'Playlist name'; inp.setAttribute('aria-label', 'Playlist name'); box.append(inp); }
  const row = el('div', 'dlg-actions'), c = el('button', 'btn', 'Cancel'), ok = el('button', 'btn ' + (danger ? 'danger' : 'primary'), label);
  c.type = ok.type = 'button'; c.onclick = closeSheet;
  const go = () => { const n = inp ? inp.value.trim() : true; if (!n) { inp.focus(); return; } closeSheet(); cb(n); };
  ok.onclick = go; if (inp) inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  row.append(c, ok); box.append(row); if (inp) setTimeout(() => inp.focus(), 60);
}
function openAddSheet(s) {
  const box = openOverlay(false); box.append(el('div', 'grab'), el('h3', '', 'Add to playlist'));
  const list = el('div', 'pl-sheet'); box.append(list);
  const draw = () => {
    list.replaceChildren();
    playlists.forEach(p => {
      const on = p.ids.includes(s.id), b = el('button', 'plrow'); b.type = 'button'; b.setAttribute('aria-pressed', on);
      const tx = el('span', 'pltext'); tx.append(el('b', '', p.name), el('small', '', plMeta(p.ids)));
      const ck = el('span', 'plck' + (on ? ' on' : '')); ck.innerHTML = on ? svg('check') : '';
      b.append(mosaic(p.ids, 's48'), tx, ck);
      b.onclick = () => { p.ids = on ? p.ids.filter(x => x !== s.id) : [...p.ids, s.id]; savePL(); toast((on ? 'Removed from ' : 'Added to ') + p.name); draw(); };
      list.append(b);
    });
    const nb = el('button', 'plrow'); nb.type = 'button';
    nb.innerHTML = '<span class="plnew">' + svg('plus') + '</span><span class="pltext"><b class="acc">New playlist</b></span>';
    nb.onclick = () => dialog('New playlist', '', 'Create', { input: true }, n => { playlists.push({ id: newId(), name: n, ids: [s.id] }); savePL(); toast('Added to ' + n); openAddSheet(s); });
    list.append(nb);
  };
  draw();
}


// The video lives outside the page view, so when a hymn ends the SAME player loads the next one.
// (A brand-new frame is blocked from autoplaying by phones; the same player is allowed to carry on.)
let ytPlayer = null, curNext = null, curToken = 0, advancing = false, frameApi = false;
function hideFrame() {
  const w = $('#pwrap'); if (!w) return;
  w.hidden = true; if (ytPlayer) { try { ytPlayer.destroy(); } catch (e) {} } ytPlayer = null; frameApi = false; w.firstChild.replaceChildren();
}
function showFrame(s, token, nextSong, auto) {
  const w = $('#pwrap'), box = w.firstChild; w.hidden = false;
  curNext = auto ? nextSong : null; curToken = token;
  if (advancing && ytPlayer && frameApi && ytPlayer.loadVideoById) {
    advancing = false; wantAutoplay = false;
    try { ytPlayer.loadVideoById(s.v); box.querySelector('iframe').title = s.main; return; } catch (e) {}
  }
  advancing = false;
  if (ytPlayer) { try { ytPlayer.destroy(); } catch (e) {} ytPlayer = null; }
  box.replaceChildren(); frameApi = false;
  if (!navigator.onLine) { box.append(el('p', '', 'Connect to the internet to play this video.')); return; }
  const f = el('iframe'); const wantApi = auto && !!nextSong;
  f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(s.v) + '?playsinline=1&rel=0' + (wantApi ? '&enablejsapi=1&origin=' + encodeURIComponent(location.origin) : '') + (wantAutoplay ? '&autoplay=1' : '');
  wantAutoplay = false;
  f.title = s.main; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
  box.append(f);
  if (wantApi) { frameApi = true; loadYT().then(YT => {
    if (!f.isConnected) return;
    ytPlayer = new YT.Player(f, { events: { onStateChange: e => {
      if (e.data === 0 && curNext && store.get('autoNext', true)) { advancing = true; go('#/play/' + curNext.id); }
    } } });
  }).catch(() => {}); }
}

let ytP = null;
function loadYT() {
  if (ytP) return ytP;
  ytP = new Promise(res => {
    if (window.YT && window.YT.Player) return res(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(window.YT); };
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.append(sc);
  });
  return ytP;
}

let wake = null;
async function keepAwake(on) {
  try {
    if (on && navigator.wakeLock) wake = await navigator.wakeLock.request('screen');
    else if (wake) { await wake.release(); wake = null; }
  } catch (e) {}
}
function closeReader() {
  const r = $('#reader'); if (r) r.remove();
  document.body.style.overflow = ''; keepAwake(false);
}
function openReader(s, lines) {
  closeReader();
  const o = el('div', 'reader'); o.id = 'reader'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Reading mode');
  const top = el('div', 'rtop');
  const x = el('button', 'iconbtn'); x.type = 'button'; x.setAttribute('aria-label', 'Close reading mode'); x.innerHTML = svg('back'); x.onclick = closeReader;
  const t = el('div', 'rt1', s.main);
  const sz = el('div', 'sz');
  [['A−', -.1], ['A+', .1]].forEach(([l, d]) => { const b = el('button', '', l); b.type = 'button'; b.setAttribute('aria-label', d < 0 ? 'Smaller text' : 'Larger text'); b.onclick = () => { const n = Math.min(2, Math.max(.9, store.get('lyr', 1.2) + d)); store.set('lyr', n); document.documentElement.style.setProperty('--lyr', n + 'rem'); }; sz.append(b); });
  top.append(x, t, sz);
  const body = el('div', 'rbody'), ly = el('div', 'lyrics');
  lines.forEach(l => { const c = l.startsWith('*'); ly.append(el('p', c ? 'ch' : '', c ? l.slice(1) : l)); });
  body.append(ly); o.append(top, body); document.body.append(o);
  document.body.style.overflow = 'hidden'; keepAwake(true);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && $('#reader')) keepAwake(true); });

async function scheduleReminders() {
  if (!LN) return;
  const cfg = store.get('remind', { on: false, time: '08:00' });
  try {
    const pend = await LN.getPending();
    if (pend.notifications && pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    if (!cfg.on) return;
    const [hh, mm] = cfg.time.split(':').map(Number), now = new Date(), items = [];
    for (let i = 0; i < 30; i++) {          // the next 30 days, each with that day's hymn
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hh, mm, 0);
      if (d <= now) continue;
      const s = hymnOfDay(d); if (!s) break;
      items.push({ id: 100 + i, title: 'Hymn of the day', body: s.main, schedule: { at: d, allowWhileIdle: true } });
    }
    if (items.length) await LN.schedule({ notifications: items });
  } catch (e) {}
}

async function sendShare(data) {
  if (navigator.share) {
    try { await navigator.share(data); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }      // closed the share sheet on purpose
  }
  try { await navigator.clipboard.writeText(data.url); toast('Link copied'); }
  catch (e) { prompt('Copy this link', data.url); }
}
const appUrl = () => location.origin + location.pathname;
const share = s => sendShare({ title: s.main, text: s.main + ' · Mezmur Debter Tewahedo', url: appUrl() + '#/play/' + s.id });

/* ---------- account: optional sign-in that keeps saved hymns and playlists on every device ----------
   Uses Firebase (set APP_CONFIG.firebase in config.js). With no Firebase settings, none of this shows.
   On the website, Google and Apple open their usual sign-in window, and email gets a sign-in link.
   In the store apps, the @capacitor-firebase/authentication plugin shows the phone's own Google and
   Apple sign-in; without that plugin the store apps show no sign-in. */
const FB = (window.APP_CONFIG && window.APP_CONFIG.firebase) || null;
const APPLE_ON = !!(window.APP_CONFIG && window.APP_CONFIG.appleSignIn);
const FB_SDK = 'https://www.gstatic.com/firebasejs/11.0.2/';
const FBA = isNative && Cap.Plugins && Cap.Plugins.FirebaseAuthentication;     // native sign-in plugin (store apps)
const accountOn = !!(FB && FB.apiKey) && (!isNative || !!FBA);
const acct = { user: null, ready: false, failed: false, loading: null, api: null, auth: null, db: null, unsub: null, timer: null };
const ID_OK = x => typeof x === 'string' && /^[hv][A-Za-z0-9_-]{1,20}$/.test(x);
function cleanData(d) {
  d = d || {};
  const f = Array.isArray(d.favs) ? d.favs.filter(ID_OK) : [];
  const p = (Array.isArray(d.playlists) ? d.playlists : []).filter(x => x && typeof x.id === 'string').map(x => ({ id: x.id.slice(0, 40), name: String(x.name || 'Playlist').slice(0, 60), ids: (Array.isArray(x.ids) ? x.ids : []).filter(ID_OK) }));
  return { favs: [...new Set(f)], playlists: p };
}
const localData = () => cleanData({ favs: [...favs], playlists });
function mergeData(remote, local) {         // first sign-in on this phone: keep everything from both sides
  const favsM = [...remote.favs, ...local.favs.filter(id => !remote.favs.includes(id))];
  const pls = remote.playlists.map(p => { const l = local.playlists.find(x => x.id === p.id); return l ? { ...p, ids: [...p.ids, ...l.ids.filter(i => !p.ids.includes(i))] } : p; });
  local.playlists.forEach(l => { if (!pls.some(p => p.id === l.id)) pls.push(l); });
  return { favs: favsM, playlists: pls };
}
function applyData(d) {
  if (JSON.stringify(d) === JSON.stringify(localData())) return;
  favs = new Set(d.favs); playlists = d.playlists;
  store.set('favs', d.favs); store.set('playlists', d.playlists);
  document.querySelectorAll('.fav[data-id]').forEach(b => { if (byId[b.dataset.id]) setFav(b); });
  if (['library', 'saved', 'playlist'].includes(route.name) && !$('#sheetbox')) render();
}
function acctStart() {
  if (!accountOn) return Promise.resolve(false);
  if (acct.loading) return acct.loading;
  acct.loading = (async () => {
    const [app, auth, fs] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => import(FB_SDK + f)));
    const a = app.initializeApp(FB);
    acct.api = { ...auth, ...fs }; acct.db = fs.getFirestore(a);
    // Inside the store apps, getAuth() waits forever for a pop-up helper that cannot load there
    acct.auth = isNative ? auth.initializeAuth(a, { persistence: auth.indexedDBLocalPersistence }) : auth.getAuth(a);
    auth.onAuthStateChanged(acct.auth, onUser);
    finishEmailLink();
    return true;
  })().catch(() => { acct.failed = true; acct.ready = true; acctRefresh(); return false; });
  return acct.loading;
}
async function onUser(u) {
  if (acct.unsub) { acct.unsub(); acct.unsub = null; }
  acct.user = u; store.set('signedIn', !!u);
  if (u) {
    const { doc, getDoc, setDoc, onSnapshot, serverTimestamp } = acct.api, ref = doc(acct.db, 'users', u.uid);
    try {
      const snap = await getDoc(ref), remote = snap.exists() ? cleanData(snap.data()) : null;
      const linked = store.get('acctUid', '') === u.uid;      // this phone already holds a copy of this account
      const data = remote ? (linked ? remote : mergeData(remote, localData())) : localData();
      applyData(data);
      if (!remote || !linked) await setDoc(ref, { ...data, updated: serverTimestamp() });
      store.set('acctUid', u.uid);
      acct.unsub = onSnapshot(ref, s => { if (s.exists() && !s.metadata.hasPendingWrites) applyData(cleanData(s.data())); });
    } catch (e) { toast('Could not sync your saved hymns right now'); }
  }
  acct.ready = true; acctRefresh();
}
function acctPush() {
  if (!acct.user || !acct.api) return;
  clearTimeout(acct.timer);
  acct.timer = setTimeout(() => {
    const { doc, setDoc, serverTimestamp } = acct.api;
    setDoc(doc(acct.db, 'users', acct.user.uid), { ...localData(), updated: serverTimestamp() }).catch(() => {});
  }, 600);
}
function acctRefresh() { if (route.name === 'more' || route.name === 'login') { const v = $('#view'); v.replaceChildren(); views[route.name](v); } }
const AUTH_MSG = {
  'auth/invalid-email': 'Check the email address and try again.',
  'auth/network-request-failed': 'No internet connection. Try again when you are online.',
  'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/invalid-action-code': 'This sign-in link has expired or was already used. Ask for a new one.',
  'auth/expired-action-code': 'This sign-in link has expired. Ask for a new one.',
  'auth/unauthorized-domain': 'Sign-in is not set up for this web address yet.',
  'auth/operation-not-allowed': 'This way of signing in is not turned on yet.',
  'auth/account-exists-with-different-credential': 'You already have an account with this email. Sign in the way you did before.'
};
const cancelled = e => ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(e && e.code) || /cancel/i.test((e && (e.message || e.code)) || '');
const authErr = e => AUTH_MSG[e && e.code] || 'Something went wrong. Please try again.';
// which: 'google' or 'apple'
async function signInWith(which) {
  if (!(await acctStart())) { toast('Sign-in is not available right now'); return; }
  const { GoogleAuthProvider, OAuthProvider, signInWithPopup, signInWithCredential } = acct.api;
  try {
    if (isNative) {
      // The phone's own sign-in sheet, then the same account is opened in Firebase here
      if (which === 'apple') {
        const r = await FBA.signInWithApple({ skipNativeAuth: true });
        const c = new OAuthProvider('apple.com').credential({ idToken: r.credential && r.credential.idToken, rawNonce: r.credential && r.credential.nonce });
        await signInWithCredential(acct.auth, c);
      } else {
        const r = await FBA.signInWithGoogle({ skipNativeAuth: true });
        await signInWithCredential(acct.auth, GoogleAuthProvider.credential(r.credential && r.credential.idToken));
      }
    } else {
      let pv;
      if (which === 'apple') { pv = new OAuthProvider('apple.com'); pv.addScope('email'); pv.addScope('name'); }
      else pv = new GoogleAuthProvider();
      await signInWithPopup(acct.auth, pv);
    }
    toast('Signed in'); go('#/more');
  } catch (e) { if (!cancelled(e)) toast(authErr(e)); }
}
async function sendEmailLink(email) {
  if (!(await acctStart())) throw { code: 'unavailable' };
  await acct.api.sendSignInLinkToEmail(acct.auth, email, { url: appUrl() + '?signin=1', handleCodeInApp: true });
  store.set('signinEmail', email);
}
async function finishEmailLink() {
  const { isSignInWithEmailLink, signInWithEmailLink } = acct.api, href = location.href;
  if (!isSignInWithEmailLink(acct.auth, href)) return;
  history.replaceState(null, '', appUrl() + '#/more');
  let email = store.get('signinEmail', '');
  if (!email) email = await new Promise(res => {
    dialog('Confirm your email', 'You opened the sign-in link on a different phone or browser. Type the email you used.', 'Sign in', { input: true, value: '' }, res);
    const inp = $('#sheetbox input'); if (inp) { inp.type = 'email'; inp.maxLength = 200; inp.placeholder = 'you@example.com'; inp.setAttribute('aria-label', 'Email'); inp.autocomplete = 'email'; }
    const cancel = $('#sheetbox .btn'); if (cancel) cancel.addEventListener('click', () => res(''));
    const ov = $('#sheetbox'); if (ov) ov.addEventListener('click', e => { if (e.target === ov) res(''); });
  });
  if (email) {
    try { await signInWithEmailLink(acct.auth, email, href); store.set('signinEmail', ''); toast('Signed in'); }
    catch (e) { toast(authErr(e)); }
  }
  render();
}
async function signOutNow() {
  if (!acct.api) return;
  if (acct.unsub) { acct.unsub(); acct.unsub = null; }
  await acct.api.signOut(acct.auth); if (FBA) FBA.signOut().catch(() => {}); store.set('acctUid', ''); toast('Signed out. Your saved hymns stay on this phone.');
}
async function deleteAccount() {
  const u = acct.user; if (!u) return;
  const { doc, deleteDoc, deleteUser } = acct.api;
  try {
    if (acct.unsub) { acct.unsub(); acct.unsub = null; }
    await deleteDoc(doc(acct.db, 'users', u.uid));
    await deleteUser(u);
    if (FBA) FBA.signOut().catch(() => {});
    store.set('acctUid', ''); toast('Your account was deleted');
  } catch (e) {
    if (e.code === 'auth/requires-recent-login') { await signOutNow(); toast('For your safety, sign in again, then tap Delete account once more'); go('#/login'); }
    else toast(authErr(e));
  }
}
const initials = u => ((u.displayName || u.email || '?').trim().split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('') || '?').toUpperCase();
const A_LOGO = '<svg class="alogo" viewBox="0 0 17 20" aria-hidden="true"><path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9C3.6 4.8 2 5.8 1 7.4c-1.9 3.3-.5 8.2 1.4 10.9.9 1.3 2 2.8 3.4 2.7 1.4-.1 1.9-.9 3.5-.9s2.1.9 3.5.9c1.5 0 2.4-1.3 3.3-2.7 1-1.5 1.5-3 1.5-3.1-.1 0-2.9-1.1-3.5-4.6zM11.5 3c.7-.9 1.2-2.1 1.1-3.3-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.2 1.2.1 2.3-.6 3-1.5z"/></svg>';
const G_LOGO = '<svg class="glogo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';

views.login = v => {
  const w = el('div', 'auth'), logo = el('img', 'auth-logo'); logo.src = 'icons/icon-192.png'; logo.alt = '';
  w.append(logo, el('h2', '', 'Mezmur Debter'), el('p', 'muted', 'Sign in to keep your saved hymns and playlists on all your devices.'));
  v.append(w);
  if (!accountOn) { w.append(el('p', 'auth-note', 'Sign-in is not available yet.')); return; }
  acctStart();
  if (acct.user) {
    w.append(el('p', 'auth-note', 'You are signed in as ' + (acct.user.email || acct.user.displayName || 'you') + '.'));
    const b = el('a', 'btn primary', 'Go to my account'); b.href = '#/more'; w.append(b); return;
  }
  if (isInApp) w.append(el('p', 'auth-note', 'To sign in with Google or Apple, open this page in Safari or Chrome. You can still sign in with your email below.'));
  else {
    const pb = (cls, logo, label, which) => { const b = el('button', 'btn ' + cls); b.type = 'button'; b.innerHTML = logo + '<span>' + label + '</span>'; b.onclick = async () => { b.disabled = true; await signInWith(which); b.disabled = false; }; w.append(b); };
    if (APPLE_ON) pb('abtn', A_LOGO, 'Continue with Apple', 'apple');      // Apple's rules: shown as prominently as Google
    pb('gbtn', G_LOGO, 'Continue with Google', 'google');
    if (isNative) {                                      // an emailed link would open the browser, not the app
      const not = el('button', 'link linkbtn', 'Not now'); not.type = 'button'; not.onclick = () => location.replace(stack.pop() || '#/more'); w.append(not); return;
    }
    const or = el('div', 'auth-or'); or.append(el('span', '', 'or'));
    w.append(or);
  }
  const box = el('div', 'auth-email');
  const drawForm = () => {
    box.replaceChildren();
    const f = el('form'); f.noValidate = true;
    const lab = el('label', 'auth-label', 'Email'); lab.htmlFor = 'authEmail';
    const inp = el('input', 'search'); inp.id = 'authEmail'; inp.type = 'email'; inp.autocomplete = 'email'; inp.inputMode = 'email'; inp.placeholder = 'you@example.com'; inp.value = store.get('signinEmail', '');
    const err = el('p', 'auth-err'); err.setAttribute('role', 'alert');
    const b = el('button', 'btn primary', 'Email me a sign-in link'); b.type = 'submit';
    f.append(lab, inp, err, b);
    f.onsubmit = async e => {
      e.preventDefault(); err.textContent = '';
      const email = inp.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = 'Type a full email address, like name@gmail.com.'; inp.focus(); return; }
      b.disabled = true; b.textContent = 'Sending…';
      try { await sendEmailLink(email); drawSent(email); }
      catch (x) { err.textContent = x.code === 'unavailable' ? 'Sign-in is not available right now.' : authErr(x); b.disabled = false; b.textContent = 'Email me a sign-in link'; }
    };
    box.append(f);
  };
  const drawSent = email => {
    box.replaceChildren();
    const c = el('div', 'auth-sent'); c.innerHTML = svg('check');
    const t = el('p'); t.append('We sent a sign-in link to ', el('b', '', email), '. Open it on this phone to finish signing in. Check your spam folder if you do not see it.');
    const again = el('button', 'link linkbtn', 'Use a different email'); again.type = 'button'; again.onclick = drawForm;
    c.append(t, again); box.append(c);
  };
  drawForm(); w.append(box);
  const not = el('button', 'link linkbtn', 'Not now'); not.type = 'button'; not.onclick = () => location.replace(stack.pop() || '#/more');
  const pp = el('p', 'auth-fine'); const pl = el('a', '', 'privacy policy'); pl.href = 'privacy.html'; pl.target = '_blank'; pl.rel = 'noopener';
  pp.append('Signing in is optional. See our ', pl, '.');
  w.append(not, pp);
};
function accountGroup() {
  if (!accountOn) return null;
  const g = el('div', 'group acct'); g.append(el('h3', '', 'Account'));
  if (!acct.ready && store.get('signedIn', false)) { acctStart(); g.append(skel('acct')); return g; }
  if (acct.user) {
    const u = acct.user, who = el('div', 'acct-who'), av = el('span', 'avatar', initials(u)), tx = el('span');
    tx.append(el('b', '', u.displayName || u.email || 'Signed in'), el('small', '', u.displayName ? (u.email || '') : 'Signed in'));
    who.append(av, tx); g.append(who, el('p', '', 'Your saved hymns and playlists are kept on this account and show up on every device you sign in on.'));
    const r = el('div', 'dlg-actions'), so = el('button', 'btn', 'Sign out'), del = el('button', 'btn danger', 'Delete account');
    so.type = del.type = 'button';
    so.onclick = () => signOutNow();
    del.onclick = () => dialog('Delete your account?', 'This deletes your account and the saved hymns and playlists stored with it. They stay on this phone.', 'Delete', { danger: true }, deleteAccount);
    r.append(so, del); g.append(r); return g;
  }
  g.append(el('p', '', 'Sign in to keep your saved hymns and playlists on all your devices. It is optional.'));
  const b = el('a', 'btn primary', 'Sign in'); b.href = '#/login'; g.append(b); return g;
}

/* ---------- router + chrome ---------- */
const TABS = [['home', 'Home'], ['hymns', 'Hymns'], ['saints', 'Saints'], ['library', 'Library'], ['more', 'More']];
const TAB_OF = { login: 'more', home: 'home', hymns: 'hymns', play: 'hymns', saints: 'saints', saint: 'saints', saved: 'library', library: 'library', playlist: 'library', shared: 'library', calendar: 'home', day: 'home', more: 'more' };
const TITLE = { login: 'Sign in', hymns: 'Hymns', saints: 'Saints and feasts', saved: 'Saved hymns', library: 'Library', calendar: 'Calendar', more: 'More', play: 'Now playing' };
const PARENT = { login: '#/more', play: '#/hymns', saint: '#/saints', saved: '#/library', playlist: '#/library', shared: '#/library', calendar: '#/home', day: '#/home' };
let route = { name: 'home', arg: null }, navCount = 0, curKey = location.hash, scrolls = {};
// Moving between pages replaces the address instead of adding to the browser history, so there is no swipe-back to a previous page
const stack = [];
const here = () => location.hash || '#/home';
function go(h) { if (h === here()) return; stack.push(here()); location.replace(h); }

function parse() {
  const h = location.hash.replace(/^#\/?/, ''), [name, arg] = h.split('/');
  return { name: views[name] ? name : 'home', arg: arg ? decodeURIComponent(arg) : null };
}
function drawTabs() {
  const n = $('#tabs');
  if (!n.children.length) {                      // built once, so the glass highlight can slide from tab to tab
    const ind = el('span', 'glass-ind'); ind.setAttribute('aria-hidden', 'true'); n.append(ind);
    TABS.forEach(([k, label]) => { const a = el('a'); a.href = '#/' + k; a.dataset.k = k; a.innerHTML = `<span class="pill">${svg(k)}</span><span>${label}</span>`; n.append(a); });
  }
  const idx = TABS.findIndex(([k]) => k === TAB_OF[route.name]);
  n.querySelectorAll('a').forEach(a => { if (idx >= 0 && a.dataset.k === TABS[idx][0]) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const ind = n.querySelector('.glass-ind'); ind.style.opacity = idx < 0 ? '0' : '1'; if (idx >= 0) ind.style.setProperty('--i', idx);
}
function drawBar() {
  const bar = $('#bar'); bar.replaceChildren();
  const inner = el('div', 'barin'), h = el('h1');
  if (route.name === 'home') {
    const m = el('img', 'mark'); m.src = 'icons/icon-192.png'; m.alt = '';
    h.innerHTML = 'Mezmur Debter<small>Tewahedo</small>'; inner.append(m, h);
  } else {
    const hasBack = PARENT[route.name];
    if (hasBack) {
      const b = el('button', 'iconbtn'); b.type = 'button'; b.setAttribute('aria-label', 'Back'); b.innerHTML = svg('back');
      b.onclick = () => { const prev = stack.pop(); location.replace(prev || PARENT[route.name]); }; inner.append(b);
    } else h.style.paddingLeft = '8px';
    let t = TITLE[route.name] || '';
    if (route.name === 'playlist') { const pp = plById(route.arg); t = pp ? pp.name : 'Playlist'; }
    if (route.name === 'shared') t = 'Shared playlist';
    if (route.name === 'day') { const dm = /^(\d+)-(\d+)-(\d+)$/.exec(route.arg || ''), n = new Date(), te = ECAL.ethFromJdn(jdnOf(n)); t = dm ? ((+dm[1] === te.y && +dm[2] === te.m && +dm[3] === te.d) ? 'Today' : (ECAL.MONTHS[dm[2] - 1] || ['Day'])[0] + ' ' + dm[3]) : 'Day'; }
    if (route.name === 'saint') { const e = SAINT_LIST.find(x => x[0] === route.arg); t = e ? e[1] : 'Saints and feasts'; }
    h.textContent = t; inner.append(h);
    if (route.name === 'play' && byId[route.arg]) {
      const sb = el('button', 'iconbtn'); sb.type = 'button'; sb.setAttribute('aria-label', 'Share'); sb.innerHTML = svg('share'); sb.onclick = () => share(byId[route.arg]); inner.append(sb);
    }
  }
  bar.append(inner);
}
let artKey = '';
function artBg() {   // soft blurred cover behind the whole app: the playing hymn, otherwise the newest one
  const a = $('#artbg'), s = (route.name === 'play' && byId[route.arg]) || SONGS[0]; if (!a || !s) return;
  const u = art(s); if (u === artKey) return; artKey = u;
  const im = new Image(); im.onload = () => { a.style.backgroundImage = 'url("' + u + '")'; a.classList.add('on'); }; im.src = u;
}
function render() {
  route = parse();
  const v = $('#view'); v.replaceChildren();
  document.title = route.name === 'play' && byId[route.arg] ? byId[route.arg].main + ' · Mezmur Debter' : 'Mezmur Debter Tewahedo';
  if (route.name !== 'play') hideFrame();
  drawBar(); drawTabs(); views[route.name](v); artBg();
  const y = route.name === 'play' ? 0 : (scrolls[location.hash] || 0);
  requestAnimationFrame(() => window.scrollTo(0, y));
}
addEventListener('hashchange', () => { closeReader(); closeSheet(); scrolls[curKey] = window.scrollY; curKey = location.hash; navCount++; render(); });

document.addEventListener('click', e => {
  const fb = e.target.closest('.fav'); if (fb) { e.preventDefault(); toggleFav(fb.dataset.id); return; }
  const pl = e.target.closest('a[href^="#/play/"]');
  if (pl) { const box = pl.closest('.ctxlist'); if (box) { ctx = box._ids; ctxInfo = box._info || null; } else if (!pl.closest('.pn')) { ctx = null; ctxInfo = null; } }
  const tab = e.target.closest('#tabs a');
  if (tab && tab.getAttribute('href') === here()) window.scrollTo({ top: 0, behavior: 'smooth' });
  const link = e.target.closest('a[href^="#/"]');
  if (link) { e.preventDefault(); go(link.getAttribute('href')); }
});
// No long-press menus on phones (they make the app feel like a web page)
document.addEventListener('contextmenu', e => { if (matchMedia('(pointer: coarse)').matches && !e.target.closest('input, .lyrics')) e.preventDefault(); });

document.documentElement.style.setProperty('--lyr', store.get('lyr', 1.2) + 'rem');
applyTheme();
// Stop pinch-zoom (iPhone ignores the page setting, so block the gesture itself)
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault()));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
function applyZoom() { const z = store.get('zoom', 1); document.documentElement.style.zoom = z === 1 ? '' : String(z); }
applyZoom();
// Offline notice
const offBar = $('#offline'), updOff = () => { if (offBar) offBar.hidden = navigator.onLine; };
addEventListener('online', updOff); addEventListener('offline', updOff); updOff();
scheduleReminders();
// Hymns found last time show up instantly, before the network answers
const cachedList = store.get('videosCache', null);
if (Array.isArray(cachedList)) { const r0 = mergeVideos(cachedList); if (r0.added || r0.filled) rebuild(); }
render();
// Signed in before, or arriving from an email sign-in link: start the account in the background
if (accountOn && (store.get('signedIn', false) || /[?&]oobCode=/.test(location.search))) acctStart();

/* ---------- daily video list (videos.json is kept up to date by the GitHub Action) ---------- */
function mergeVideos(list) {
  const have = new Map(SONGS.map(s => [s.v, s]));
  const fresh = []; let filled = false;
  list.forEach(x => {
    if (!x || !x.id || !x.title) return;
    const s = have.get(x.id);
    if (s) { if (!s.t.trim()) { s.t = x.title; filled = true; } }
    else if (!fresh.some(f => f.v === x.id)) fresh.push({ id: 'v' + x.id, v: x.id, t: x.title, d: x.dur || '', c: /ስብስብ|collection/i.test(x.title) ? 1 : 0 });
  });
  if (fresh.length) SONGS.unshift(...fresh);
  return { added: fresh.length, filled };
}
async function syncVideos() {
  try {
    const r = await fetch((isNative ? REMOTE : '') + 'videos.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const list = await r.json();
    if (!Array.isArray(list)) return;
    const wasMissing = route.name === 'play' && !byId[route.arg];
    store.set('videosCache', list);
    const res = mergeVideos(list);
    if (!res.added && !res.filled) return;
    rebuild();
    if (route.name !== 'play' || wasMissing) { render(); if (res.added && route.name !== 'play') toast(res.added + ' new hymn' + (res.added === 1 ? '' : 's')); }
  } catch (e) {
  } finally {
    syncing = false;
    if (route.name === 'play' && !byId[route.arg]) render();
  }
}
syncVideos();
// Also check again when the app comes back to the screen (at most every 6 hours)
let lastSync = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - lastSync > 6 * 3600 * 1000) { lastSync = Date.now(); syncVideos(); }
});
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();

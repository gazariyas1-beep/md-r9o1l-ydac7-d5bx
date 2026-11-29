// App feel: the page itself never scrolls; the area between the top bar and tab bar does.
// app.js scrolls with window.scrollTo / window.scrollY, so point those at that area.
(() => {
  const sc = document.getElementById('scroll');
  if (!sc) return;
  window.scrollTo = (a, b) => { if (a && typeof a === 'object') sc.scrollTo(a); else sc.scrollTo(a || 0, b || 0); };
  try {
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => sc.scrollTop });
    Object.defineProperty(window, 'pageYOffset', { configurable: true, get: () => sc.scrollTop });
  } catch (e) {}
})();

// Small additions on top of app.js, applied after it draws each screen:
// Home: "New" label above the title, a one-line Today strip instead of the big calendar,
//       no repeat of the featured hymn in Recently played.
// Library: a Recently played list.
// Everywhere: pictures with black side bars get a blurred fill instead.
(() => {
  'use strict';
  const view = document.getElementById('view');
  if (!view) return;
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const route = () => (location.hash.replace(/^#\/?/, '').split('/')[0] || 'home');
  const heading = name => [...view.querySelectorAll(':scope > h2.sec')]
    .find(h => (h.firstChild && h.firstChild.textContent || h.textContent).trim() === name);
  const songs = () => (typeof SONGS !== 'undefined' ? SONGS : []);
  const HEART = '<path d="M12 20s-7-4.6-9-9.2C1.8 7.4 3.8 4 7.2 4c2 0 3.4 1 4.8 2.8C13.4 5 14.8 4 16.8 4 20.2 4 22.2 7.4 21 10.8 19 15.4 12 20 12 20z"/>';

  /* ---------- Home ---------- */
  function homeNew() {
    const nb = view.querySelector('.hero .hero-new'), txt = view.querySelector('.hero .hero-txt');
    if (nb && txt && nb.parentNode !== txt) txt.prepend(nb);
  }

  function todayStrip() {
    if (typeof ECAL === 'undefined') return;
    const cal = heading('Calendar');
    if (cal) { const body = cal.nextElementSibling; cal.remove(); if (body) body.remove(); }
    const hero = view.querySelector(':scope > .hero');
    if (!hero || view.querySelector(':scope > .today-strip')) return;
    let j, e, M, its;
    try {
      const d = new Date();
      j = ECAL.jdnG(d.getFullYear(), d.getMonth() + 1, d.getDate());
      e = ECAL.ethFromJdn(j); M = ECAL.MONTHS[e.m - 1]; its = ECAL.items(j) || [];
    } catch (err) { return; }
    const it = its.find(i => i.feast) || its[0];
    const a = el('a', 'today-strip'); a.href = '#/calendar';
    a.setAttribute('aria-label', 'Today, ' + M[0] + ' ' + e.d + (it ? ': ' + it.en : '') + '. Open the calendar');
    const dd = el('span', 'ts-day'); dd.append(el('b', '', String(e.d)), el('small', '', M[1]));
    const tx = el('span', 'ts-txt'); tx.append(el('small', 'ts-k', 'Today · ' + M[0] + ' ' + e.d + ', ' + e.y));
    if (it) { tx.append(el('b', '', it.en)); if (it.am) tx.append(el('em', '', it.am)); }
    else tx.append(el('b', '', 'Open the calendar'));
    const ch = el('span', 'ts-chev'); ch.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
    a.append(dd, tx, ch);
    hero.after(a);
  }

  function noRepeat() {
    const hero = view.querySelector(':scope > .hero'), rp = heading('Recently played');
    if (!hero || !rp) return;
    const box = rp.nextElementSibling, href = hero.getAttribute('href');
    if (!box) return;
    box.querySelectorAll(':scope > a.card').forEach(c => { if (c.getAttribute('href') === href) c.remove(); });
    if (Array.isArray(box._ids)) box._ids = box._ids.filter(id => '#/play/' + id !== href);
    if (!box.querySelector('a.card')) { rp.remove(); box.remove(); }
  }

  /* ---------- Library ---------- */
  function libraryRecent() {
    if (view.querySelector(':scope > .lib-recent')) return;
    const list = songs(), byId = Object.fromEntries(list.map(s => [s.id, s]));
    const ids = read('recent', []).filter(id => byId[id]).slice(0, 6);
    if (!ids.length) return;
    const favs = new Set(read('favs', []));
    const h = el('h2', 'sec'); h.append(el('span', '', 'Recently played'));
    const box = el('div', 'list ctxlist lib-recent'); box._ids = ids.slice();
    ids.forEach(id => {
      const s = byId[id], parts = s.t.split('||').map(x => x.trim()).filter(Boolean);
      const r = el('div', 'row'), a = el('a', 'rl'); a.href = '#/play/' + s.id;
      const th = el('span', 'thumb'), im = el('img'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
      im.src = s.b ? 'b/' + s.id + '.jpg' : 'https://i.ytimg.com/vi/' + encodeURIComponent(s.v) + '/mqdefault.jpg';
      th.append(im); if (s.d) th.append(el('em', 'dur', s.d));
      const t = el('span', 'rt'); t.append(el('b', '', parts[0] || 'Hymn')); if (parts[1]) t.append(el('small', '', parts.slice(1).join(' · ')));
      a.append(th, t);
      const f = el('button', 'fav'), on = favs.has(s.id); f.type = 'button'; f.dataset.id = s.id;   // app.js handles taps on .fav
      f.setAttribute('aria-pressed', on); f.setAttribute('aria-label', (on ? 'Remove from saved: ' : 'Save: ') + (parts[0] || 'hymn'));
      f.innerHTML = '<svg class="ic ' + (on ? 'on' : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + HEART + '</svg>';
      r.append(a, f); box.append(r);
    });
    view.append(h, box);
  }

  /* ---------- pictures with black side bars ---------- */
  const seen = new WeakSet();
  function fixBars(img) {
    if (seen.has(img)) return;
    const check = () => {
      if (seen.has(img) || !img.naturalWidth) return;
      seen.add(img);
      let u; try { u = new URL(img.currentSrc || img.src, location.href); } catch (e) { return; }
      if (u.origin !== location.origin) return;               // other sites' pictures can't be measured
      const W = 64, H = 36, c = document.createElement('canvas'); c.width = W; c.height = H;
      let px; try { const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H); px = g.getImageData(0, 0, W, H).data; } catch (e) { return; }
      const colDark = x => { let s = 0; for (let y = 0; y < H; y++) { const i = (y * W + x) * 4; s += px[i] + px[i + 1] + px[i + 2]; } return s / (H * 3) < 22; };
      let x0 = 0, x1 = W - 1;
      while (x0 < W / 2 && colDark(x0)) x0++;
      while (x1 > W / 2 && colDark(x1)) x1--;
      const left = x0, right = W - 1 - x1;
      if (left < W * 0.08 || right < W * 0.08 || Math.abs(left - right) > 3) return;   // only real black bars: on both sides, the same width
      const box = img.parentElement; if (!box) return;
      const r = img.naturalWidth / img.naturalHeight, R = 16 / 9;   // picture boxes are always 16:9; measuring them fails before they are laid out
      const cx = ((x0 + x1 + 1) / 2) / W, wPct = (r / R) * 100;
      // the blurred fill is the picture part only, enlarged to cover the whole box
      const cw = (x1 - x0 + 1) / W, s = Math.max(1, 100 / (wPct * cw)), fw = wPct * s;
      const bg = el('img', 'bars-fill'); bg.alt = ''; bg.setAttribute('aria-hidden', 'true'); bg.src = img.currentSrc || img.src;
      bg.style.width = fw + '%'; bg.style.height = (100 * s) + '%';
      bg.style.left = (50 - cx * fw) + '%'; bg.style.top = (50 - 50 * s) + '%';
      box.prepend(bg);
      img.classList.add('bars-fixed');
      img.style.width = wPct + '%';
      img.style.left = (50 - cx * wPct) + '%';
      img.style.clipPath = 'inset(0 ' + ((1 - (x1 + 1) / W) * 100) + '% 0 ' + (x0 / W * 100) + '%)';   // hide the black bars themselves
    };
    if (img.complete) check(); else img.addEventListener('load', check, { once: true });
  }
  function pictures() { view.querySelectorAll('.thumb img:not(.bars-fill)').forEach(fixBars); }

  /* ---------- Saints tab: Gondar cross ---------- */
  const GONDAR = '<path d="M12 5.5v13M7.5 10h9"/><path d="M12 2.5c1.2 1 1.2 2 0 3-1.2-1-1.2-2 0-3zM12 18.5c1.2 1 1.2 2 0 3-1.2-1-1.2-2 0-3zM4.5 10c1-1.2 2-1.2 3 0-1 1.2-2 1.2-3 0zM16.5 10c1-1.2 2-1.2 3 0-1 1.2-2 1.2-3 0z"/>';
  function saintsIcon() {
    const s = document.querySelector('#tabs a[href="#/saints"] svg');
    if (s && !s.dataset.gondar) { s.innerHTML = GONDAR; s.dataset.gondar = '1'; }
  }
  const tabsEl = document.getElementById('tabs');
  if (tabsEl) new MutationObserver(saintsIcon).observe(tabsEl, { childList: true, subtree: true });
  saintsIcon();

  /* ---------- Hymns: search and filters pinned under the top bar, outside the scrolling list ---------- */
  let pin = document.getElementById('pinbar');
  if (!pin) { pin = el('div'); pin.id = 'pinbar'; pin.hidden = true; const bar = document.getElementById('bar'); if (bar) bar.after(pin); }
  const setPin = () => document.documentElement.style.setProperty('--pin', (pin.hidden ? 0 : pin.offsetHeight) + 'px');
  function pinTools() {
    const tools = view.querySelector(':scope > .tools');
    if (route() === 'hymns' && tools) { pin.replaceChildren(tools); pin.hidden = false; setPin(); }
    else if (route() !== 'hymns' && !pin.hidden) { pin.replaceChildren(); pin.hidden = true; setPin(); }
  }
  addEventListener('resize', setPin);

  /* ---------- run after every screen the app draws ---------- */
  let busy = false;
  function run() {
    if (busy) return; busy = true;
    try {
      const r = route();
      if (r === 'home') { homeNew(); todayStrip(); noRepeat(); }
      if (r === 'library') libraryRecent();
      pinTools();
      pictures();
    } finally { busy = false; }
  }
  new MutationObserver(run).observe(view, { childList: true, subtree: true });
  run();
})();

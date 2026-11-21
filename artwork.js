// Background: the hymn's own picture, blurred and dimmed, behind the whole app.
// Shows the hymn that is open; on other pages, the last hymn played (or the newest hymn).
(() => {
  'use strict';
  const root = document.createElement('div');
  root.id = 'artbg';
  root.setAttribute('aria-hidden', 'true');
  const layers = [document.createElement('i'), document.createElement('i')];
  root.append(layers[0], layers[1]);
  document.body.prepend(root);
  let top = 0, current = '';

  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const ok = id => typeof id === 'string' && /^[hv][A-Za-z0-9_-]{1,20}$/.test(id);
  const yt = v => 'https://i.ytimg.com/vi/' + encodeURIComponent(v) + '/mqdefault.jpg';

  function pictureFor(id) {
    const list = typeof SONGS !== 'undefined' ? SONGS : [];
    const s = list.find(x => x.id === id);
    if (s) return s.b ? 'b/' + s.id + '.jpg' : yt(s.v);
    return id[0] === 'v' ? yt(id.slice(1)) : '';
  }
  function pick() {
    const m = location.hash.match(/^#\/play\/([^/]+)/);
    if (m && ok(m[1])) return m[1];
    const r = read('recent', []);
    if (Array.isArray(r) && ok(r[0])) return r[0];
    return typeof SONGS !== 'undefined' && SONGS[0] ? SONGS[0].id : '';
  }
  function update() {
    const id = pick(), url = id ? pictureFor(id) : '';
    if (!url || url === current) return;
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth < 200) return;   // YouTube's tiny "no picture" placeholder
      current = url;
      top ^= 1;
      layers[top].style.backgroundImage = 'url("' + url + '")';
      layers[top].classList.add('on');
      layers[top ^ 1].classList.remove('on');
      root.classList.add('ready');
    };
    img.src = url;
  }
  addEventListener('hashchange', update);
  update();
})();

// Home layout: keep the original order (featured hymn, Saints and feasts, More new hymns)
// by moving "Hymn of the day" down to sit after "More new hymns".
(() => {
  'use strict';
  const view = document.getElementById('view');
  if (!view) return;
  const isHome = () => !location.hash || /^#\/?(home)?$/.test(location.hash);
  const heading = name => [...view.querySelectorAll(':scope > h2.sec')]
    .find(h => (h.firstChild && h.firstChild.textContent || h.textContent).trim() === name);

  function arrange() {
    if (!isHome()) return;
    const day = heading('Hymn of the day'), more = heading('More new hymns');
    if (!day || !more) return;
    if (day.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_PRECEDING) return;   // already moved
    const dayBody = day.nextElementSibling, moreBody = more.nextElementSibling;
    if (!dayBody || !moreBody) return;
    moreBody.after(day, dayBody);
  }
  new MutationObserver(arrange).observe(view, { childList: true });
  arrange();
})();

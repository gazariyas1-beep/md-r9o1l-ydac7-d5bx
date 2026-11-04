// thumb-fix.js — drop-in fix for half-loaded YouTube thumbnails.
// Switches every i.ytimg.com thumbnail to the small 16:9 mqdefault size,
// retries once on failure, then falls back to other sizes.
(function () {
  // Sharpest first; each one falls back to the next if missing or broken
  const SIZES = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault', 'default'];
  const YT = /^https?:\/\/i\d?\.ytimg\.com\/vi(?:_webp)?\/([^/?#]+)\//i;

  function setSrc(img, url) {
    img.dataset.ownSrc = url;               // remember our own changes so the observer ignores them
    img.src = url;
  }

  function urlFor(img, step, bust) {
    return 'https://i.ytimg.com/vi/' + img.dataset.vid + '/' + SIZES[step] + '.jpg' + (bust ? '?r=' + Date.now() : '');
  }

  function fix(img) {
    const src = img.getAttribute('src') || '';
    if (src === img.dataset.ownSrc) return;   // our own change
    const m = src.match(YT);
    if (!m) return;

    img.dataset.vid = m[1];
    img.dataset.step = '0';
    img.dataset.retried = '';

    if (!img.dataset.thumbHooked) {
      img.dataset.thumbHooked = '1';
      img.addEventListener('error', onError);
      img.addEventListener('load', onLoad);
      img.removeAttribute('loading');       // iOS can stall lazy images in horizontal scrollers
      img.decoding = 'async';
      if (!img.style.aspectRatio) img.style.aspectRatio = '16 / 9';
      if (!img.style.objectFit) img.style.objectFit = 'cover';
    }
    setSrc(img, urlFor(img, 0));
  }

  function next(img) {
    const step = Number(img.dataset.step) + 1;
    if (step >= SIZES.length) return;       // give up; card background shows
    img.dataset.step = String(step);
    img.dataset.retried = '';
    setSrc(img, urlFor(img, step));
  }

  function onError(e) {
    const img = e.currentTarget;
    if (!img.dataset.retried) {             // one cache-busting retry first
      img.dataset.retried = '1';
      setSrc(img, urlFor(img, Number(img.dataset.step), true));
    } else {
      next(img);
    }
  }

  function onLoad(e) {
    const img = e.currentTarget;
    // YouTube returns a 120x90 grey placeholder when a size doesn't exist
    if (img.naturalWidth === 120 && img.naturalHeight === 90 && SIZES[img.dataset.step] !== 'default') next(img);
  }

  function scan(node) {
    if (node.tagName === 'IMG') fix(node);
    if (node.querySelectorAll) node.querySelectorAll('img').forEach(fix);
  }

  function start() {
    scan(document);
    new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'attributes') fix(m.target);
        else m.addedNodes.forEach(n => n.nodeType === 1 && scan(n));
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

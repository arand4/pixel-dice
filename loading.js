/* Loading animations, shared by every webapp (copied into each app by Webapps/Hub/icons/install_icons.py).
 *
 * Shows, on its own, without the app having to do anything:
 *  - a thin moving bar along the top of the page while data is being fetched (fetch / XMLHttpRequest),
 *  - a spinner over a map while its tiles or map picture load (Leaflet tile layers and image overlays,
 *    SVG <image> map pictures), e.g. after switching map layers,
 *  - a soft shimmer in the place of a picture until it has arrived (<img>).
 * Nothing shows for loads that finish within a moment, so quick things don't flicker.
 * Colour: the page's --accent colour when it has one.
 * Apps can also call  Loading.start('name') / Loading.done('name')  for their own slow work.
 */
(() => {
  'use strict';
  if (window.Loading) return;
  const DELAY = 250;                                 // ms before anything shows
  const QUIET = /\/api\/(rev|version|sizes|ping|health)\b|[?&]poll=/;   // background checks: never show the bar

  // ---------------------------------------------------------------- styles
  const css = `
#ld-bar{position:fixed;left:0;right:0;top:0;height:3px;z-index:2147483646;pointer-events:none;overflow:hidden;
  opacity:0;transition:opacity .3s}
#ld-bar.on{opacity:1}
#ld-bar::before,#ld-bar::after{content:"";position:absolute;top:0;bottom:0;border-radius:3px;
  background:linear-gradient(90deg,transparent,var(--ld-c),var(--ld-c),transparent);box-shadow:0 0 8px var(--ld-c)}
#ld-bar::before{left:-40%;width:40%;animation:ld-run 1.25s cubic-bezier(.45,.05,.55,.95) infinite}
#ld-bar::after{left:-25%;width:25%;animation:ld-run 1.25s cubic-bezier(.45,.05,.55,.95) .55s infinite}
@keyframes ld-run{to{left:110%}}
.ld-spin{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;z-index:1000;pointer-events:none;
  border-radius:50%;background:rgba(12,14,18,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
  box-shadow:0 4px 18px rgba(0,0,0,.35);opacity:0;transform:scale(.85);transition:opacity .3s,transform .3s}
.ld-spin.on{opacity:1;transform:none}
.ld-spin::before{content:"";position:absolute;inset:12px;border-radius:50%;border:3.5px solid rgba(255,255,255,.16);
  border-top-color:var(--ld-c);border-right-color:var(--ld-c);animation:ld-turn .8s linear infinite}
.ld-spin::after{content:"";position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;
  background:var(--ld-c);animation:ld-pulse 1.6s ease-in-out infinite}
@keyframes ld-turn{to{transform:rotate(360deg)}}
@keyframes ld-pulse{50%{transform:scale(.4);opacity:.5}}
img.ld-img{background-color:rgba(127,127,127,.14);
  background-image:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.22) 50%,transparent 70%);
  background-size:220% 100%;animation:ld-shine 1.4s ease-in-out infinite}
@keyframes ld-shine{from{background-position:120% 0}to{background-position:-120% 0}}
@media (prefers-reduced-motion:reduce){
  #ld-bar::before,#ld-bar::after{animation-duration:3s}
  .ld-spin::before{animation-duration:2.4s}
  img.ld-img{animation:none}
}`;
  function colour() {
    const cs = getComputedStyle(document.documentElement);
    const c = (cs.getPropertyValue('--accent') || cs.getPropertyValue('--ld-colour') || '').trim();
    document.documentElement.style.setProperty('--ld-c', c || '#ffb14a');
  }
  function mount() {
    if (document.getElementById('ld-style')) return;
    const s = document.createElement('style'); s.id = 'ld-style'; s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
    const bar = document.createElement('div'); bar.id = 'ld-bar'; bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    colour();
    update();                                    // loads that began before the page was ready
  }

  // ---------------------------------------------------------------- the top bar (named jobs)
  const jobs = new Map();                        // name -> count
  let barTimer = 0;
  function update() {
    const busy = [...jobs.values()].some(n => n > 0);
    const bar = document.getElementById('ld-bar');
    if (!bar) return;
    clearTimeout(barTimer);
    if (busy) barTimer = setTimeout(() => { colour(); bar.classList.add('on'); }, bar.classList.contains('on') ? 0 : DELAY);
    else bar.classList.remove('on');
    document.documentElement.toggleAttribute('aria-busy', busy);
  }
  const Loading = {
    start(name = 'app') { jobs.set(name, (jobs.get(name) || 0) + 1); update(); },
    done(name = 'app') { jobs.set(name, Math.max(0, (jobs.get(name) || 0) - 1)); update(); },
    spinner: spinOn, spinnerDone: spinOff,
  };
  window.Loading = Loading;

  // fetch
  const realFetch = window.fetch;
  if (realFetch) window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    const show = !QUIET.test(url) && !(init && init.quiet);
    if (show) Loading.start(method === 'GET' ? 'fetch' : 'save');
    const p = realFetch.apply(this, arguments);
    if (show) p.then(() => Loading.done(method === 'GET' ? 'fetch' : 'save'), () => Loading.done(method === 'GET' ? 'fetch' : 'save'));
    return p;
  };
  // XMLHttpRequest
  const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, url) { this._ldShow = !QUIET.test(String(url)); return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    if (this._ldShow) { Loading.start('xhr'); this.addEventListener('loadend', () => Loading.done('xhr'), { once: true }); }
    return XS.apply(this, arguments);
  };

  // ---------------------------------------------------------------- spinners over maps
  const spins = new WeakMap();                   // container -> {el, n, timer}
  function holder(el) {                          // the box to centre the spinner in
    let c = el.closest('.leaflet-container') || (el.ownerSVGElement || el).parentElement;
    while (c && c !== document.body && getComputedStyle(c).position === 'static') c = c.parentElement;
    return c && c !== document.body ? c : (el.ownerSVGElement || el).parentElement;
  }
  function spinOn(box) {
    if (!box) return;
    let s = spins.get(box);
    if (!s) {
      s = { el: document.createElement('div'), n: 0, timer: 0 };
      s.el.className = 'ld-spin'; s.el.setAttribute('role', 'status'); s.el.setAttribute('aria-label', 'Loading');
      spins.set(box, s);
    }
    if (s.n++ === 0) {
      if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
      clearTimeout(s.timer);
      s.timer = setTimeout(() => { colour(); box.appendChild(s.el); requestAnimationFrame(() => s.el.classList.add('on')); }, DELAY);
    }
  }
  function spinOff(box) {
    const s = box && spins.get(box);
    if (!s || s.n === 0) return;
    if (--s.n === 0) {
      clearTimeout(s.timer);
      s.el.classList.remove('on');
      s.timer = setTimeout(() => s.el.remove(), 320);
    }
  }

  // Leaflet: catch window.L the moment Leaflet defines it, and hook its tile layers and image overlays.
  function hookLeaflet(L) {
    if (!L || L._ldHooked || !L.GridLayer) return;
    L._ldHooked = true;
    L.GridLayer.addInitHook(function () {
      this.on('loading', () => { if (this._map && !this._ld) { this._ld = 1; spinOn(this._map.getContainer()); } });
      this.on('load remove', () => { if (this._map && this._ld) { this._ld = 0; spinOff(this._map.getContainer()); } });
    });
    if (L.ImageOverlay) L.ImageOverlay.addInitHook(function () {
      this.on('add', () => {
        const img = this.getElement && this.getElement();
        if (img && !img.complete && this._map) {
          const box = this._map.getContainer(); spinOn(box);
          const end = () => spinOff(box);
          img.addEventListener('load', end, { once: true }); img.addEventListener('error', end, { once: true });
        }
      });
    });
  }
  if (window.L) hookLeaflet(window.L);
  else {
    let val;
    try {
      Object.defineProperty(window, 'L', {
        configurable: true, enumerable: true,
        get() { return val; },
        set(v) { val = v; try { hookLeaflet(v); } catch (e) { /* never break the page */ } },
      });
    } catch (e) { /* ignore */ }
  }

  // SVG <image> map pictures (compendium maps): spinner until the picture is loaded.
  const seenHref = new WeakMap();
  function watchSvgImage(im) {
    const href = im.getAttribute('href') || im.getAttribute('xlink:href');
    if (!href || href.startsWith('data:') || seenHref.get(im) === href) return;
    seenHref.set(im, href);
    const box = holder(im);
    const probe = new Image();
    let ended = false;
    const end = () => { if (!ended) { ended = true; spinOff(box); } };
    spinOn(box);
    probe.onload = probe.onerror = end;
    probe.src = new URL(href, document.baseURI).href;
    if (probe.complete) end();
  }

  // <img>: shimmer until loaded (only for pictures that take up room on the page)
  function watchImg(img) {
    if (img.complete || img.classList.contains('ld-img') || img.closest('.leaflet-pane, .leaflet-control')) return;
    img.classList.add('ld-img');
    const end = () => img.classList.remove('ld-img');
    img.addEventListener('load', end, { once: true });
    img.addEventListener('error', end, { once: true });
  }

  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.tagName === 'IMG') watchImg(root);
    else if (root.tagName === 'image') watchSvgImage(root);
    root.querySelectorAll && root.querySelectorAll('img, image').forEach(el => el.tagName === 'IMG' ? watchImg(el) : watchSvgImage(el));
  }
  function start() {
    mount();
    scan(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'attributes') {
          if (m.target.tagName === 'IMG') watchImg(m.target); else watchSvgImage(m.target);
        } else m.addedNodes.forEach(scan);
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href'] });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });

  // ---------------------------------------------------------------- server indicator (Webapp Hub only)
  // A small dot in the bottom-left corner: green = live, amber = this app's server is asleep (it wakes by
  // itself on the next change, so the page keeps working), red = the hub can't be reached and the page is
  // showing what it already had in memory. The label slides out on changes and on hover/tap.
  // Shown only when the page comes from the Webapp Hub (it answers /api/hub/status).
  // Apps can report changes they still have to send: Loading.unsaved(n).
  if (window.top !== window) return;
  const appId = (location.pathname.match(/^\/app\/([^/]+)/) || [])[1] || '';
  const statusUrl = '/api/hub/status?app=' + encodeURIComponent(appId) + '&poll=1';
  let state = '', unsaved = 0, pill = null, shown = false, hideTimer = 0, checkTimer = 0;
  const TEXT = {
    live: 'Live',
    starting: 'Server waking up…',
    asleep: 'Server asleep · it wakes when you change something',
    offline: 'Offline · showing what is in memory',
  };
  const pillCss = `
#ld-net{position:fixed;left:10px;bottom:10px;z-index:2147483645;display:flex;align-items:center;gap:7px;height:22px;
  padding:0 7px;border-radius:11px;background:rgba(12,14,18,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
  color:#e8edf5;font:600 11.5px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.01em;
  box-shadow:0 2px 10px rgba(0,0,0,.25);cursor:default;user-select:none;-webkit-user-select:none;
  opacity:.8;transition:opacity .25s}
#ld-net:hover,#ld-net.open{opacity:1}
#ld-net i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--ld-n);box-shadow:0 0 6px var(--ld-n)}
#ld-net span{max-width:0;overflow:hidden;white-space:nowrap;transition:max-width .35s ease}
#ld-net.open span,#ld-net:hover span{max-width:420px}
#ld-net.live{--ld-n:#4fd47a} #ld-net.asleep{--ld-n:#f0b43c} #ld-net.offline{--ld-n:#ff5d5d}
#ld-net.starting{--ld-n:#f0b43c} #ld-net.starting i{animation:ld-pulse 1s ease-in-out infinite}
@media print{#ld-net{display:none}}`;
  function paint() {
    if (!pill) {
      const s = document.createElement('style'); s.textContent = pillCss;
      (document.head || document.documentElement).appendChild(s);
      pill = document.createElement('div'); pill.id = 'ld-net'; pill.setAttribute('role', 'status');
      pill.innerHTML = '<i></i><span></span>';
      pill.addEventListener('click', () => { open(4000); check(); });
      document.body.appendChild(pill);
    }
    let text = TEXT[state] || '';
    if (unsaved && state === 'offline') text += ` · ${unsaved} change${unsaved > 1 ? 's' : ''} kept here, sent when it's back`;
    pill.className = state + (pill.classList.contains('open') ? ' open' : '');
    pill.querySelector('span').textContent = text;
    pill.title = text;
  }
  function open(ms) {
    if (!pill) return;
    pill.classList.add('open');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => pill.classList.remove('open'), ms);
  }
  function setState(next) {
    if (next === state) return;
    const first = !state;
    state = next;
    shown = true;
    paint();
    // say it out loud when something changes, but not "Live" on every page load
    if (!(first && next === 'live')) open(next === 'live' ? 2500 : 6000);
  }
  async function check() {
    clearTimeout(checkTimer);
    try {
      const r = await realFetch(statusUrl, { cache: 'no-store' });
      if (r.ok) {
        const s = await r.json();
        if (s && s.hub) setState(s.server === 'asleep' ? 'asleep' : s.server === 'starting' ? 'starting' : 'live');
      } else if (r.status === 404 && !shown) return;   // not served by the hub (e.g. GitHub Pages): stop asking

    } catch (e) {
      if (shown) setState('offline');
    }
    checkTimer = setTimeout(check, document.hidden ? 60000 : state === 'live' ? 15000 : 5000);
  }
  // follow the page's own requests: a failed one may mean the hub is gone, a change may wake a server
  if (realFetch) {
    const wrapped = window.fetch;
    window.fetch = function (input, init) {
      const p = wrapped.apply(this, arguments);
      const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      p.then((r) => {
        if (!shown) return;
        if (r.headers && r.headers.get('X-Hub-Asleep')) setState('asleep');
        else if (state === 'offline' || method !== 'GET') { clearTimeout(checkTimer); checkTimer = setTimeout(check, method === 'GET' ? 50 : 800); }
      }, () => { if (shown) { clearTimeout(checkTimer); checkTimer = setTimeout(check, 50); } });
      return p;
    };
  }
  Loading.unsaved = (n) => { unsaved = Math.max(0, n | 0); if (pill) paint(); };
  addEventListener('online', () => check());
  addEventListener('offline', () => { if (shown) setState('offline'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  if (document.body) check(); else document.addEventListener('DOMContentLoaded', check, { once: true });
})();

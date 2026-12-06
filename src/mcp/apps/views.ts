/**
 * The MCP Apps views (plan-w7.md, Views): one self-contained HTML document each, no network access, all
 * text inserted with textContent. The script speaks the host handshake over postMessage JSON-RPC:
 * ui/initialize → ui/notifications/initialized; it renders ui/notifications/tool-result, opens webUrl
 * through ui/open-link and reports its height with ui/notifications/size-changed.
 */

const STYLE = `
:root {
  color-scheme: light;
  --bg: #ffffff; --fg: #1c1c1e; --muted: #62626b; --card: #f5f5f7; --border: #dedee3;
  --accent: #1d4ed8; --badge-bg: #fef3c7; --badge-fg: #854d0e; --skel: #e9e9ee;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --bg: #1c1c1e; --fg: #f2f2f5; --muted: #a6a6b0; --card: #2a2a2e; --border: #3b3b42;
    --accent: #8fb0ff; --badge-bg: #47300a; --badge-fg: #fcd34d; --skel: #34343a;
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #1c1c1e; --fg: #f2f2f5; --muted: #a6a6b0; --card: #2a2a2e; --border: #3b3b42;
  --accent: #8fb0ff; --badge-bg: #47300a; --badge-fg: #fcd34d; --skel: #34343a;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--bg); color: var(--fg); }
body { font: 15px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
main { padding: 14px; }
h1 { margin: 0; font-size: 1.2rem; line-height: 1.3; }
button { font: inherit; color: inherit; }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.crumb { margin: 0 0 2px; color: var(--muted); font-size: .85rem; overflow-wrap: anywhere; }
.title { padding: 0; border: 0; background: none; cursor: pointer; text-align: left; font-weight: 700;
  overflow-wrap: anywhere; }
.title:hover { text-decoration: underline; }
.sub { margin: 4px 0 12px; color: var(--muted); font-size: .9rem; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 0 0 12px; padding: 0; }
.chip { padding: 4px 12px; border: 1px solid var(--border); border-radius: 999px; background: transparent;
  cursor: pointer; }
.chip:hover { border-color: var(--accent); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px;
  list-style: none; margin: 0; padding: 0; }
.grid li { display: flex; }
.card { display: flex; flex: 1; flex-direction: column; min-width: 0; padding: 0; overflow: hidden;
  border: 1px solid var(--border); border-radius: 12px; background: var(--card); cursor: pointer;
  text-align: left; }
.card:hover { border-color: var(--accent); }
.thumb { display: block; width: 100%; aspect-ratio: 1 / 1; object-fit: cover; background: var(--skel); }
.placeholder { display: flex; align-items: center; justify-content: center; color: var(--muted);
  font-size: 2rem; font-weight: 600; }
.card-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 8px 10px 10px; }
.name { font-weight: 600; overflow-wrap: anywhere; }
.meta { color: var(--muted); font-size: .85rem; overflow-wrap: anywhere; }
.badge { align-self: flex-start; margin-top: 4px; padding: 1px 8px; border-radius: 999px;
  background: var(--badge-bg); color: var(--badge-fg); font-size: .75rem; font-weight: 600; }
.empty, .error { margin: 8px 0; color: var(--muted); }
.error { color: var(--fg); }
.strip { display: flex; gap: 8px; margin: 0 0 12px; padding: 0; overflow-x: auto; list-style: none;
  scroll-snap-type: x mandatory; }
.strip li { flex: none; scroll-snap-align: start; }
.strip img { display: block; height: 180px; width: auto; max-width: 80vw; border-radius: 10px;
  object-fit: cover; background: var(--skel); }
.hero { width: 120px; margin: 0 0 12px; border-radius: 10px; }
.facts { display: grid; grid-template-columns: max-content 1fr; gap: 4px 14px; margin: 12px 0 0; }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; overflow-wrap: anywhere; }
.desc { margin: 12px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.skel { border-radius: 8px; background: var(--skel); animation: pulse 1.2s ease-in-out infinite; }
.skel-line { height: 14px; width: 40%; margin-bottom: 10px; }
.skel-title { height: 22px; width: 60%; margin-bottom: 14px; }
.skel-block { height: 160px; }
@keyframes pulse { 50% { opacity: .5; } }
@media (prefers-reduced-motion: reduce) { .skel { animation: none; } }
`;

const SCRIPT = `
(function () {
  'use strict';
  var root = document.documentElement;
  var main = document.getElementById('app');
  var THUMBS = 'possessions/thumbnails';
  var COVERS = 'possessions/covers';
  var WEBP = 'data:image/webp;base64,';
  var KINDS = { location: 'Location', area: 'Area', container: 'Container' };
  var seq = 0;
  var pending = {};
  var lastHeight = -1;

  function post(msg) { window.parent.postMessage(msg, '*'); }
  function request(method, params) {
    var id = ++seq;
    post({ jsonrpc: '2.0', id: id, method: method, params: params });
    return new Promise(function (resolve) { pending[id] = resolve; });
  }
  function notify(method, params) { post({ jsonrpc: '2.0', method: method, params: params }); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function str(v) { return typeof v === 'string' && v.length > 0 ? v : null; }
  function title(s) { return s.charAt(0) + s.slice(1).toLowerCase(); }

  function reportSize() {
    var h = Math.ceil(document.body.getBoundingClientRect().height);
    if (h === lastHeight) return;
    lastHeight = h;
    notify('ui/notifications/size-changed', { height: h });
  }

  function applyContext(ctx) {
    if (!ctx || typeof ctx !== 'object') return;
    if (ctx.theme === 'light' || ctx.theme === 'dark') root.setAttribute('data-theme', ctx.theme);
  }

  function openLink(url) {
    var safe = false;
    try {
      var p = new URL(url).protocol;
      safe = p === 'https:' || p === 'http:';
    } catch (e) { safe = false; }
    if (safe) request('ui/open-link', { url: url });
  }

  function opener(tag, cls, text, url) {
    var b = el(tag, cls, text);
    b.type = 'button';
    b.addEventListener('click', function () { openLink(url); });
    return b;
  }

  function image(src, alt, cls) {
    if (typeof src !== 'string' || src.indexOf(WEBP) !== 0) return null;
    var img = el('img', cls);
    img.alt = alt;
    img.decoding = 'async';
    img.src = src;
    return img;
  }

  function placeholder(name, cls) {
    var d = el('div', cls + ' placeholder', (str(name) || '?').charAt(0).toUpperCase());
    d.setAttribute('aria-hidden', 'true');
    return d;
  }

  function badge(state) {
    return str(state) && state !== 'ACTIVE' ? el('span', 'badge', title(state)) : null;
  }

  function itemCard(item, thumbs, covers, showPath) {
    var li = el('li');
    var b = opener('button', 'card', null, item.webUrl);
    var src = thumbs[covers[item.id]];
    b.appendChild(image(src, 'Photo of ' + item.name, 'thumb') || placeholder(item.name, 'thumb'));
    var body = el('span', 'card-body');
    body.appendChild(el('span', 'name', item.name));
    if (str(item.category)) body.appendChild(el('span', 'meta', item.category));
    if (showPath && str(item.path)) body.appendChild(el('span', 'meta', item.path));
    var s = badge(item.state);
    if (s) body.appendChild(s);
    b.appendChild(body);
    li.appendChild(b);
    return li;
  }

  function count(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }

  function renderGrid(data, meta) {
    var thumbs = meta[THUMBS] || {};
    var covers = meta[COVERS] || {};
    var items = Array.isArray(data.items) ? data.items : [];
    var place = data.place;
    var header = el('header');
    if (place) {
      if (str(place.path) && place.path !== place.name) header.appendChild(el('p', 'crumb', place.path));
      var h = el('h1');
      h.appendChild(opener('button', 'title', place.name, place.webUrl));
      header.appendChild(h);
      header.appendChild(el('p', 'sub', (KINDS[place.kind] || 'Place') + ' · ' + count(items.length, 'item')));
    } else {
      header.appendChild(el('h1', null, count(items.length, 'item')));
      header.appendChild(el('p', 'sub', data.nextCursor ? 'More results: ask for the next page' : 'Search results'));
    }
    main.appendChild(header);
    var children = place && Array.isArray(data.children) ? data.children : [];
    if (children.length) {
      var chips = el('ul', 'chips');
      chips.setAttribute('aria-label', 'Places inside');
      children.forEach(function (c) {
        var li = el('li');
        li.appendChild(opener('button', 'chip', c.name, c.webUrl));
        chips.appendChild(li);
      });
      main.appendChild(chips);
    }
    if (!items.length) {
      main.appendChild(el('p', 'empty', place ? 'No items directly here.' : 'No items match.'));
      return;
    }
    var grid = el('ul', 'grid');
    grid.setAttribute('aria-label', 'Items');
    items.forEach(function (it) { grid.appendChild(itemCard(it, thumbs, covers, !place)); });
    main.appendChild(grid);
  }

  function fact(dl, label, value) {
    if (value === null || value === undefined || value === '') return;
    dl.appendChild(el('dt', null, label));
    dl.appendChild(el('dd', null, value));
  }

  function renderItem(data, meta) {
    var thumbs = meta[THUMBS] || {};
    var photos = (Array.isArray(data.photos) ? data.photos : []).filter(function (p) { return thumbs[p.id]; });
    if (photos.length) {
      var strip = el('ul', 'strip');
      strip.setAttribute('aria-label', 'Photos');
      photos.forEach(function (p, i) {
        var img = image(thumbs[p.id], data.name + ', photo ' + (i + 1) + ' of ' + photos.length);
        if (!img) return;
        var li = el('li');
        li.appendChild(img);
        strip.appendChild(li);
      });
      main.appendChild(strip);
    } else {
      main.appendChild(placeholder(data.name, 'thumb hero'));
    }
    if (str(data.path)) main.appendChild(el('p', 'crumb', data.path));
    var h = el('h1');
    h.appendChild(opener('button', 'title', data.name, data.webUrl));
    main.appendChild(h);
    var s = badge(data.state);
    if (s) main.appendChild(s);
    var dl = el('dl', 'facts');
    fact(dl, 'Category', str(data.category));
    fact(dl, 'State', str(data.state) ? title(data.state) + (str(data.stateNote) ? ' — ' + data.stateNote : '') : null);
    fact(dl, 'Quantity', typeof data.quantity === 'number' ? String(data.quantity) : null);
    fact(dl, 'Value', typeof data.value === 'number' ? data.value.toLocaleString() : null);
    var docs = Array.isArray(data.documents) ? data.documents.length : 0;
    fact(dl, 'Documents', count(docs, 'document'));
    main.appendChild(dl);
    if (str(data.description)) main.appendChild(el('p', 'desc', data.description));
  }

  function message(text, cls) {
    main.replaceChildren(el('p', cls, text));
    main.removeAttribute('aria-busy');
    reportSize();
  }

  function render(result) {
    if (!result || typeof result !== 'object') return;
    var sc = result.structuredContent;
    if (result.isError) {
      var text = sc && str(sc.message);
      if (!text && Array.isArray(result.content)) {
        result.content.forEach(function (c) { if (!text && c && c.type === 'text') text = str(c.text); });
      }
      message(text || 'The tool call failed.', 'error');
      return;
    }
    if (!sc || typeof sc !== 'object') { message('Nothing to show.', 'empty'); return; }
    main.replaceChildren();
    main.removeAttribute('aria-busy');
    var meta = result._meta && typeof result._meta === 'object' ? result._meta : {};
    if (VIEW === 'item') renderItem(sc, meta); else renderGrid(sc, meta);
    reportSize();
  }

  window.addEventListener('message', function (ev) {
    if (ev.source !== window.parent) return;
    var m = ev.data;
    if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0') return;
    if (m.method === undefined) {
      var done = pending[m.id];
      if (done) { delete pending[m.id]; done(m); }
      return;
    }
    switch (m.method) {
      case 'ui/notifications/tool-result': render(m.params); break;
      case 'ui/notifications/host-context-changed': applyContext(m.params); break;
      case 'ui/notifications/tool-cancelled': message('The tool call was cancelled.', 'empty'); break;
      case 'ui/resource-teardown':
      case 'ping': post({ jsonrpc: '2.0', id: m.id, result: {} }); break;
      default:
        if (m.id !== undefined) post({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found' } });
    }
  });

  if (window.ResizeObserver) new ResizeObserver(reportSize).observe(document.body);
  request('ui/initialize', {
    protocolVersion: '2026-01-26',
    appInfo: { name: 'possessions-' + VIEW, version: '1.0.0' },
    appCapabilities: {}
  }).then(function (m) {
    applyContext(m.result && m.result.hostContext);
    notify('ui/notifications/initialized', {});
    reportSize();
  });
})();
`;

const SKELETON = `<div class="skel skel-line"></div><div class="skel skel-title"></div><div class="skel skel-block"></div>`;

const page = (view: 'grid' | 'item', title: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${STYLE}</style>
</head>
<body>
<main id="app" aria-busy="true" aria-live="polite">${SKELETON}</main>
<script>
var VIEW = '${view}';
${SCRIPT}</script>
</body>
</html>
`;

export const PLACE_GRID_HTML = page('grid', 'Possessions place');
export const ITEM_CARD_HTML = page('item', 'Possessions item');

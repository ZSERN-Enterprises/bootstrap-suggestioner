// Designer surface for the React Preview webview (WPF-like): a toolbox of Bootstrap elements that can be
// dragged onto the rendered preview. Dropping posts { type: 'insert', item, src, position } to the extension,
// which writes the JSX into the source file. Clicking an element reveals its JSX in the editor.
// Runs inside the webview; window.__RP_DESIGNER__ = { categories, items } is set before this script.
(function () {
  'use strict';
  var config = window.__RP_DESIGNER__;
  if (!config) return;
  var vscode = window.__rpVscode || (window.__rpVscode = acquireVsCodeApi());
  var SRC_ATTR = 'data-rp-src';
  var MIME = 'application/x-react-preview-item';
  // elements that accept dropped children; anything else (button, h1, p, input…) only gets before/after
  var CONTAINERS = { div: 1, section: 1, main: 1, article: 1, aside: 1, header: 1, footer: 1, nav: 1, form: 1, ul: 1, ol: 1, li: 1,
    td: 1, th: 1, fieldset: 1, figure: 1, dl: 1, dd: 1, details: 1, dialog: 1, body: 1 };

  // ---- shadow DOM host: our UI is isolated from the project's CSS (e.g. Bootstrap) -----------------
  var host = document.createElement('div');
  host.id = '__rp-designer';
  document.body.appendChild(host);
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' +
    ':host { all: initial; }' +
    '.palette { position: fixed; z-index: 2147483646; box-sizing: border-box; overflow-y: auto; overflow-x: hidden;' +
    '  background: var(--vscode-sideBar-background, #252526); color: var(--vscode-foreground, #ccc);' +
    '  font: 12px/1.4 var(--vscode-font-family, sans-serif); border-color: var(--vscode-panel-border, #444); }' +
    '.palette.side { left: 0; top: 0; bottom: 0; width: 180px; border-right: 1px solid; }' +
    '.palette.top { left: 0; right: 0; top: 0; max-height: 45vh; border-bottom: 1px solid; }' +
    '.head { position: sticky; top: 0; padding: 6px; background: inherit; display: flex; gap: 6px; align-items: center; }' +
    '.head strong { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; opacity: .8; white-space: nowrap; }' +
    'input { flex: 1; min-width: 0; box-sizing: border-box; padding: 3px 6px; font: inherit; color: var(--vscode-input-foreground, #ccc);' +
    '  background: var(--vscode-input-background, #3c3c3c); border: 1px solid var(--vscode-input-border, transparent); outline: none; }' +
    'input:focus { border-color: var(--vscode-focusBorder, #007fd4); }' +
    '.cat { padding: 6px 8px 2px; font-size: 11px; font-weight: 600; opacity: .7; }' +
    '.items { display: flex; flex-direction: column; padding: 0 4px 4px; }' +
    '.top .items { flex-direction: row; flex-wrap: wrap; gap: 3px; }' +
    '.item { padding: 3px 6px; border-radius: 3px; cursor: grab; user-select: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border: 1px solid transparent; }' +
    '.top .item { border-color: var(--vscode-panel-border, #444); }' +
    '.item:hover { background: var(--vscode-list-hoverBackground, #2a2d2e); }' +
    '.item .js { opacity: .6; font-size: 10px; margin-left: 4px; }' +
    '.status { padding: 6px 8px; font-size: 11px; opacity: .85; }' +
    '.status.error { color: var(--vscode-errorForeground, #f48771); opacity: 1; }' +
    '.box { position: fixed; z-index: 2147483645; pointer-events: none; display: none; box-sizing: border-box; }' +
    '.box.inside { outline: 2px dashed #0d6efd; background: rgba(13,110,253,.08); }' +
    '.box.hover { outline: 1px solid rgba(13,110,253,.7); }' +
    '.box.selected { outline: 2px solid #0d6efd; }' +
    '.line { position: fixed; z-index: 2147483645; pointer-events: none; display: none; height: 3px; background: #0d6efd; border-radius: 2px; }' +
    '.tag { position: fixed; z-index: 2147483646; pointer-events: none; display: none; padding: 1px 5px; font: 11px/1.4 var(--vscode-editor-font-family, monospace);' +
    '  background: #0d6efd; color: #fff; border-radius: 2px; white-space: nowrap; }' +
    '</style>' +
    '<div class="palette" part="palette">' +
    '  <div class="head"><strong>Przybornik</strong><input type="search" placeholder="Szukaj…" /></div>' +
    '  <div class="list"></div>' +
    '  <div class="status">Przeciągnij element na podgląd. Kliknij element podglądu, aby przejść do jego kodu.</div>' +
    '</div>' +
    '<div class="box"></div><div class="line"></div><div class="tag"></div>';

  var palette = root.querySelector('.palette');
  var list = root.querySelector('.list');
  var search = root.querySelector('input');
  var status = root.querySelector('.status');
  var box = root.querySelector('.box');
  var line = root.querySelector('.line');
  var tag = root.querySelector('.tag');

  function render(filter) {
    var f = (filter || '').toLowerCase();
    list.innerHTML = '';
    config.categories.forEach(function (cat) {
      var items = config.items.filter(function (i) {
        return i.category === cat.id && (!f || i.label.toLowerCase().indexOf(f) >= 0 || i.id.indexOf(f) >= 0);
      });
      if (!items.length) return;
      var h = document.createElement('div');
      h.className = 'cat';
      h.textContent = cat.label;
      list.appendChild(h);
      var wrap = document.createElement('div');
      wrap.className = 'items';
      items.forEach(function (i) {
        var el = document.createElement('div');
        el.className = 'item';
        el.draggable = true;
        el.dataset.item = i.id;
        el.title = i.js ? 'Wymaga JavaScriptu Bootstrapa (bootstrap.bundle.js)' : i.label;
        el.textContent = i.label;
        if (i.js) {
          var s = document.createElement('span');
          s.className = 'js';
          s.textContent = 'JS';
          el.appendChild(s);
        }
        wrap.appendChild(el);
      });
      list.appendChild(wrap);
    });
  }
  render('');
  search.addEventListener('input', function () { render(search.value); });

  // ---- layout: side column when wide, top strip when narrow (sidebar) -------------------------------
  function layout() {
    if (typeof hideIndicators === 'function') hideIndicators();
    var side = window.innerWidth >= 520;
    palette.className = 'palette ' + (side ? 'side' : 'top');
    var html = document.documentElement.style;
    if (side) {
      html.setProperty('padding-left', '180px', 'important');
      html.setProperty('padding-top', '0px', 'important');
    } else {
      html.setProperty('padding-left', '0px', 'important');
      html.setProperty('padding-top', palette.offsetHeight + 'px', 'important');
    }
  }
  window.addEventListener('resize', layout);
  layout();
  if (window.ResizeObserver) new ResizeObserver(layout).observe(palette);

  // ---- targeting ---------------------------------------------------------------------------------
  function targetAt(x, y) {
    var el = document.elementFromPoint(x, y);
    if (!el || el === host) return null;
    return el.closest('[' + SRC_ATTR + ']');
  }

  function describe(el) {
    var t = el.tagName.toLowerCase();
    var cls = (el.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean)[0];
    return '<' + t + (cls ? '.' + cls : '') + '>';
  }

  function positionFor(el, y) {
    var r = el.getBoundingClientRect();
    var rel = r.height > 0 ? (y - r.top) / r.height : 0.5;
    if (!CONTAINERS[el.tagName.toLowerCase()]) return rel < 0.5 ? 'before' : 'after';
    if (rel < 0.25) return 'before';
    if (rel > 0.75) return 'after';
    return 'inside';
  }

  function hideIndicators() {
    box.style.display = line.style.display = tag.style.display = 'none';
  }

  var LABELS = { before: 'przed', inside: 'wewnątrz', after: 'za' };
  function showIndicator(el, position) {
    var r = el.getBoundingClientRect();
    tag.textContent = LABELS[position] + ' ' + describe(el);
    tag.style.display = 'block';
    tag.style.left = Math.max(0, r.left) + 'px';
    if (position === 'inside') {
      line.style.display = 'none';
      box.className = 'box inside';
      Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      tag.style.top = Math.max(0, r.top - 18) + 'px';
    } else {
      box.className = 'box hover';
      Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      var yy = position === 'before' ? r.top - 2 : r.bottom - 1;
      Object.assign(line.style, { display: 'block', left: r.left + 'px', top: yy + 'px', width: Math.max(r.width, 20) + 'px' });
      tag.style.top = (position === 'before' ? Math.max(0, r.top - 20) : r.bottom + 3) + 'px';
    }
  }

  function setStatus(text, isError) {
    status.textContent = text;
    status.className = 'status' + (isError ? ' error' : '');
  }

  // ---- drag & drop -------------------------------------------------------------------------------
  var dragging = null;
  root.addEventListener('dragstart', function (e) {
    var item = e.target.closest && e.target.closest('.item');
    if (!item) return;
    dragging = item.dataset.item;
    e.dataTransfer.setData(MIME, dragging);
    e.dataTransfer.setData('text/plain', dragging);
    e.dataTransfer.effectAllowed = 'copy';
  });
  root.addEventListener('dragend', function () {
    dragging = null;
    hideIndicators();
  });

  function isOurDrag(e) {
    return dragging || (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], MIME) >= 0);
  }

  document.addEventListener('dragover', function (e) {
    if (!isOurDrag(e)) return;
    var el = targetAt(e.clientX, e.clientY);
    if (!el) {
      hideIndicators();
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    showIndicator(el, positionFor(el, e.clientY));
  }, true);

  document.addEventListener('dragleave', function (e) {
    if (!e.relatedTarget) hideIndicators();
  }, true);

  document.addEventListener('drop', function (e) {
    if (!isOurDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    var item = (e.dataTransfer && e.dataTransfer.getData(MIME)) || dragging;
    var el = targetAt(e.clientX, e.clientY);
    hideIndicators();
    dragging = null;
    if (!el || !item) return;
    var position = positionFor(el, e.clientY);
    setStatus('Wstawiam ' + LABELS[position] + ' ' + describe(el) + '…');
    vscode.postMessage({ type: 'insert', item: item, src: el.getAttribute(SRC_ATTR), position: position });
  }, true);

  // ---- click to select + reveal source (design mode is not interactive, like a designer surface) -----
  document.addEventListener('mousemove', function (e) {
    if (dragging) return;
    var el = targetAt(e.clientX, e.clientY);
    if (!el) {
      if (box.className.indexOf('selected') < 0) hideIndicators();
      return;
    }
    var r = el.getBoundingClientRect();
    box.className = 'box hover';
    Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    line.style.display = 'none';
    tag.textContent = describe(el);
    Object.assign(tag.style, { display: 'block', left: Math.max(0, r.left) + 'px', top: Math.max(0, r.top - 18) + 'px' });
  }, true);

  document.addEventListener('click', function (e) {
    if (host.contains(e.target) || e.composedPath().indexOf(host) >= 0) return;
    var el = targetAt(e.clientX, e.clientY);
    e.preventDefault();
    e.stopPropagation();
    if (!el) return;
    vscode.postMessage({ type: 'reveal', src: el.getAttribute(SRC_ATTR) });
  }, true);
  document.addEventListener('submit', function (e) { e.preventDefault(); }, true);

  window.addEventListener('message', function (e) {
    var m = e.data || {};
    if (m.type === 'insert-result') setStatus(m.ok ? m.message : 'Błąd: ' + m.message, !m.ok);
  });

  window.__rpDesigner = { positionFor: positionFor, targetAt: targetAt };
})();

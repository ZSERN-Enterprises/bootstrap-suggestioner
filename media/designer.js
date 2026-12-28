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
  var CONTAINERS = Object.assign(Object.create(null), { div: 1, section: 1, main: 1, article: 1, aside: 1, header: 1, footer: 1, nav: 1, form: 1, ul: 1, ol: 1, li: 1,
    td: 1, th: 1, fieldset: 1, figure: 1, dl: 1, dd: 1, details: 1, dialog: 1, body: 1 });

  // ---- shadow DOM host: our UI is isolated from the project's CSS (e.g. Bootstrap) -----------------
  var host = document.createElement('div');
  host.id = '__rp-designer';
  document.body.appendChild(host);
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' +
    ':host { all: initial; }' +
    '.palette { position: fixed; z-index: 2147483646; box-sizing: border-box; display: flex; flex-direction: column;' +
    '  background: var(--vscode-sideBar-background, #252526); color: var(--vscode-sideBar-foreground, var(--vscode-foreground, #cccccc));' +
    '  font-family: var(--vscode-font-family, system-ui, "Segoe UI", sans-serif); font-size: 13px; line-height: 1.45;' +
    '  border: 0 solid var(--vscode-sideBar-border, var(--vscode-panel-border, rgba(128,128,128,.35)));' +
    '  box-shadow: 0 0 8px rgba(0,0,0,.25); }' +
    '.palette * { box-sizing: border-box; }' +
    '.palette.side { left: 0; top: 0; bottom: 0; width: 210px; border-right-width: 1px; }' +
    '.palette.top { left: 0; right: 0; top: 0; max-height: 42vh; border-bottom-width: 1px; }' +
    '.palette.collapsed .list, .palette.collapsed .status, .palette.collapsed input { display: none; }' +
    '.head { flex: none; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;' +
    '  border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border, rgba(128,128,128,.25)); }' +
    '.top .head { flex-direction: row; align-items: center; }' +
    '.title { display: flex; align-items: center; justify-content: space-between; gap: 8px; white-space: nowrap; }' +
    '.title strong { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em;' +
    '  color: var(--vscode-sideBarTitle-foreground, inherit); }' +
    'button { font: inherit; font-size: 12px; cursor: pointer; padding: 1px 8px; border-radius: 3px; line-height: 1.5;' +
    '  color: var(--vscode-button-secondaryForeground, inherit); background: var(--vscode-button-secondaryBackground, rgba(128,128,128,.2));' +
    '  border: 1px solid var(--vscode-button-border, transparent); }' +
    'button:hover { background: var(--vscode-button-secondaryHoverBackground, rgba(128,128,128,.3)); }' +
    'button:focus-visible { outline: 1px solid var(--vscode-focusBorder, #007fd4); outline-offset: 1px; }' +
    '.side button.toggle { display: none; }' +
    'input { width: 100%; min-width: 0; padding: 4px 8px; font: inherit; border-radius: 2px;' +
    '  color: var(--vscode-input-foreground, #cccccc); background: var(--vscode-input-background, #3c3c3c);' +
    '  border: 1px solid var(--vscode-input-border, rgba(128,128,128,.4)); outline: none; }' +
    'input::placeholder { color: var(--vscode-input-placeholderForeground, rgba(204,204,204,.6)); }' +
    'input:focus { border-color: var(--vscode-focusBorder, #007fd4); }' +
    '.list { flex: 1 1 auto; overflow-y: auto; overflow-x: hidden; padding-bottom: 6px; min-height: 0; }' +
    '.cat { padding: 10px 10px 4px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em;' +
    '  color: var(--vscode-sideBarSectionHeader-foreground, inherit); opacity: .85; }' +
    '.items { display: flex; flex-direction: column; gap: 1px; padding: 0 6px; }' +
    '.top .items { flex-direction: row; flex-wrap: wrap; gap: 4px; }' +
    '.item { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 3px; cursor: grab; user-select: none;' +
    '  white-space: nowrap; border: 1px solid transparent; }' +
    '.item .label { overflow: hidden; text-overflow: ellipsis; flex: 1 1 auto; }' +
    '.top .item { border-color: var(--vscode-panel-border, rgba(128,128,128,.4)); background: var(--vscode-input-background, rgba(128,128,128,.12)); }' +
    '.item:hover { background: var(--vscode-list-hoverBackground, #2a2d2e); color: var(--vscode-list-hoverForeground, inherit);' +
    '  border-color: var(--vscode-focusBorder, #007fd4); }' +
    '.item:active { cursor: grabbing; }' +
    '.item .js { flex: none; font-size: 10px; font-weight: 600; line-height: 1.4; padding: 0 5px; border-radius: 8px;' +
    '  color: var(--vscode-badge-foreground, #fff); background: var(--vscode-badge-background, #4d4d4d); }' +
    '.empty { padding: 10px; opacity: .8; }' +
    '.status { flex: none; padding: 8px 10px; font-size: 12px; color: var(--vscode-descriptionForeground, inherit);' +
    '  border-top: 1px solid var(--vscode-sideBarSectionHeader-border, rgba(128,128,128,.25)); }' +
    '.top .status { padding: 4px 10px; }' +
    '.status.error { display: block; color: var(--vscode-errorForeground, #f48771); }' +
    '.box { position: fixed; z-index: 2147483645; pointer-events: none; display: none; box-sizing: border-box; }' +
    '.box.inside { outline: 2px dashed #0d6efd; background: rgba(13,110,253,.08); }' +
    '.box.hover { outline: 1px solid rgba(13,110,253,.7); }' +
    '.box.selected { outline: 2px solid #0d6efd; }' +
    '.line { position: fixed; z-index: 2147483645; pointer-events: none; display: none; height: 3px; background: #0d6efd; border-radius: 2px; }' +
    '.tag { position: fixed; z-index: 2147483646; pointer-events: none; display: none; padding: 2px 6px;' +
    '  font: 12px/1.4 var(--vscode-editor-font-family, Consolas, monospace);' +
    '  background: #0d6efd; color: #fff; border-radius: 3px; white-space: nowrap; box-shadow: 0 1px 3px rgba(0,0,0,.3); }' +
    '.tabs { display: flex; gap: 2px; }' +
    '.tab { flex: 1 1 0; padding: 3px 6px; border-radius: 3px 3px 0 0; background: transparent; border: 0; border-bottom: 2px solid transparent;' +
    '  color: var(--vscode-descriptionForeground, inherit); }' +
    '.tab:hover { background: var(--vscode-list-hoverBackground, rgba(128,128,128,.15)); }' +
    '.tab.on { color: var(--vscode-foreground, inherit); border-bottom-color: var(--vscode-focusBorder, #007fd4); font-weight: 600; }' +
    '.top .tabs { flex: none; }' +
    '.top .tab { flex: none; }' +
    '.selinfo { padding: 8px 10px 2px; }' +
    '.selinfo code, .cname, .chip { font-family: var(--vscode-editor-font-family, Consolas, monospace); font-size: 12px; }' +
    '.selinfo code { color: var(--vscode-textPreformat-foreground, inherit); }' +
    '.selinfo .where { display: block; font-size: 11px; color: var(--vscode-descriptionForeground, inherit); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }' +
    '.chips { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px 10px 2px; }' +
    '.chip { display: inline-flex; align-items: center; gap: 2px; padding: 0 2px 0 7px; border-radius: 10px; line-height: 20px;' +
    '  color: var(--vscode-badge-foreground, #fff); background: var(--vscode-badge-background, #4d4d4d); }' +
    '.chip.other { opacity: .75; }' +
    '.chip button { padding: 0 5px; border: 0; border-radius: 8px; background: transparent; color: inherit; line-height: 18px; font-size: 13px; }' +
    '.chip button:hover { background: rgba(255,255,255,.2); }' +
    '.crow { display: flex; align-items: baseline; gap: 8px; padding: 3px 8px; margin: 0 6px; border-radius: 3px; cursor: pointer; border: 1px solid transparent; }' +
    '.crow:hover { background: var(--vscode-list-hoverBackground, #2a2d2e); border-color: var(--vscode-focusBorder, #007fd4); }' +
    '.cname { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }' +
    '.cgroup { flex: none; font-size: 11px; color: var(--vscode-descriptionForeground, inherit); }' +
    '.top .classes-list { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 6px; }' +
    '.top .crow { margin: 0; border-color: var(--vscode-panel-border, rgba(128,128,128,.4)); }' +
    '.top .cgroup { display: none; }' +
    '.more { padding: 6px 10px; font-size: 12px; color: var(--vscode-descriptionForeground, inherit); }' +
    '.section { display: flex; align-items: center; gap: 6px; width: 100%; margin: 6px 0 0; padding: 6px 10px; border: 0; border-radius: 0;' +
    '  font-size: 12px; font-weight: 700; text-align: left; color: var(--vscode-sideBarSectionHeader-foreground, inherit);' +
    '  background: var(--vscode-sideBarSectionHeader-background, rgba(128,128,128,.15));' +
    '  border-top: 1px solid var(--vscode-sideBarSectionHeader-border, rgba(128,128,128,.25)); }' +
    '.section:first-child { margin-top: 0; }' +
    '.section .chev { width: 10px; }' +
    '.section .name { flex: 1 1 auto; }' +
    '.section .count { font-weight: 400; font-size: 11px; color: var(--vscode-descriptionForeground, inherit); }' +
    '.top .section { width: 100%; }' +
    '.sel { position: fixed; z-index: 2147483644; pointer-events: none; display: none; box-sizing: border-box; outline: 2px solid #0d6efd; outline-offset: 1px; }' +
    '</style>' +
    '<div class="palette" part="palette">' +
    '  <div class="head">' +
    '    <div class="title"><strong>Przybornik</strong><button type="button" class="toggle" title="Zwiń / rozwiń przybornik"></button></div>' +
    '    <div class="tabs" role="tablist"><button type="button" class="tab" data-tab="elements" role="tab">Elementy</button>' +
    '<button type="button" class="tab" data-tab="classes" role="tab" title="Klasy Bootstrapa zaznaczonego elementu">Klasy</button></div>' +
    '    <input type="search" placeholder="Szukaj elementu…" aria-label="Szukaj elementu" />' +
    '  </div>' +
    '  <div class="list"></div>' +
    '  <div class="status"></div>' +
    '</div>' +
    '<div class="sel"></div><div class="box"></div><div class="line"></div><div class="tag"></div>';

  var palette = root.querySelector('.palette');
  var list = root.querySelector('.list');
  var search = root.querySelector('input');
  var status = root.querySelector('.status');
  var box = root.querySelector('.box');
  var line = root.querySelector('.line');
  var tag = root.querySelector('.tag');
  var toggle = root.querySelector('.toggle');
  var selBox = root.querySelector('.sel');
  var tabs = root.querySelectorAll('.tab');

  // ---- state kept across re-renders of the preview (it is rebuilt after every save) ---------------
  function getState() {
    return (vscode.getState && vscode.getState()) || {};
  }
  function saveState(patch) {
    if (vscode.setState) vscode.setState(Object.assign({}, getState(), patch));
  }

  // ---- Bootstrap classes of the selected element ---------------------------------------------------
  // config.bootstrapClasses = { groups: [{ label, tags }], classes: [[name, groupIndex, familyIndex]] }, most used first
  var CLS = config.bootstrapClasses || { groups: [], classes: [] };
  var clsByName = Object.create(null);
  CLS.classes.forEach(function (c, i) { clsByName[c[0]] = { name: c[0], group: c[1], fam: c[2], rank: i }; });
  var MAX_ROWS = 200;
  var tab = getState().paletteTab === 'classes' ? 'classes' : 'elements';
  var queries = { elements: '', classes: '' };
  var selected = null;
  var previewing = null;

  // same as tagKey() in src/bsclasses.js
  function tagKey(el) {
    var t = el.tagName.toLowerCase();
    if (t !== 'input') return t;
    var ty = (el.getAttribute('type') || 'text').toLowerCase();
    if (ty === 'button' || ty === 'submit' || ty === 'reset') return 'input:button';
    if (ty === 'checkbox' || ty === 'radio') return 'input:check';
    if (ty === 'range') return 'input:range';
    return 'input:text';
  }

  function classesOf(el) {
    return (el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
  }

  /** Catalog classes that fit the element: by tag, or because it already uses a class of that group. */
  function applicable(el) {
    var t = tagKey(el);
    var used = Object.create(null);
    classesOf(el).forEach(function (c) { if (clsByName[c]) used[clsByName[c].group] = 1; });
    return CLS.classes.filter(function (c) {
      var g = CLS.groups[c[1]];
      return !g || !g.tags || g.tags.indexOf(t) >= 0 || used[c[1]];
    });
  }

  /** Classes of the element that `name` replaces (same family: btn-primary / btn-danger, mt-2 / mt-4…). */
  function conflicts(el, name) {
    var e = clsByName[name];
    if (!e || e.fam < 0) return [];
    return classesOf(el).filter(function (c) { return c !== name && clsByName[c] && clsByName[c].fam === e.fam; });
  }

  function previewClass(name, removing) {
    if (!selected) return;
    endPreview();
    previewing = { el: selected, original: selected.getAttribute('class') };
    if (removing) {
      selected.classList.remove(name);
    } else {
      conflicts(selected, name).forEach(function (c) { selected.classList.remove(c); });
      selected.classList.add(name);
    }
    placeSelection();
  }

  function endPreview() {
    if (!previewing) return;
    if (previewing.original === null) previewing.el.removeAttribute('class');
    else previewing.el.setAttribute('class', previewing.original);
    previewing = null;
    placeSelection();
  }

  function changeClasses(add, remove) {
    if (!selected) return;
    endPreview();
    remove.forEach(function (c) { selected.classList.remove(c); });
    add.forEach(function (c) { selected.classList.add(c); });
    var parts = [];
    if (add.length) parts.push('+' + add.join(' +'));
    if (remove.length) parts.push('−' + remove.join(' −'));
    setStatus('Zmieniam klasy: ' + parts.join(' ') + '…');
    vscode.postMessage({ type: 'classes', src: selected.getAttribute(SRC_ATTR), add: add, remove: remove });
    render();
    placeSelection();
  }

  function select(el) {
    endPreview();
    selected = el;
    saveState({ selectedSrc: el ? el.getAttribute(SRC_ATTR) : null });
    placeSelection();
    if (tab === 'classes') render();
  }

  function placeSelection() {
    if (!selected || !document.documentElement.contains(selected)) {
      selBox.style.display = 'none';
      return;
    }
    var r = selected.getBoundingClientRect();
    Object.assign(selBox.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  }
  window.addEventListener('scroll', placeSelection, true);

  function mk(tagName, className, text) {
    var e = document.createElement(tagName);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function renderClasses(filter) {
    if (!CLS.classes.length) {
      list.appendChild(mk('div', 'empty', 'Brak katalogu klas Bootstrapa.'));
      return;
    }
    if (!selected) {
      list.appendChild(mk('div', 'empty', 'Kliknij element w podglądzie, aby zobaczyć i zmienić jego klasy Bootstrapa.'));
      return;
    }
    var info = mk('div', 'selinfo');
    info.appendChild(mk('code', '', describe(selected)));
    info.appendChild(mk('span', 'where', selected.getAttribute(SRC_ATTR) || ''));
    list.appendChild(info);

    var current = classesOf(selected);
    list.appendChild(mk('div', 'cat', 'Obecne klasy'));
    var chips = mk('div', 'chips');
    if (!current.length) chips.appendChild(mk('span', 'more', 'brak'));
    current.forEach(function (c) {
      var chip = mk('span', 'chip' + (clsByName[c] ? '' : ' other'));
      chip.title = clsByName[c] ? CLS.groups[clsByName[c].group].label : 'Klasa spoza Bootstrapa';
      chip.appendChild(mk('span', '', c));
      var x = mk('button', '', '×');
      x.type = 'button';
      x.title = 'Usuń klasę „' + c + '” (najedź, aby zobaczyć efekt)';
      x.dataset.remove = c;
      chip.appendChild(x);
      chips.appendChild(chip);
    });
    list.appendChild(chips);

    var f = (filter || '').trim().toLowerCase();
    var cands = applicable(selected).filter(function (c) {
      if (current.indexOf(c[0]) >= 0) return false;
      if (!f) return true;
      return c[0].indexOf(f) >= 0 || (CLS.groups[c[1]] && CLS.groups[c[1]].label.toLowerCase().indexOf(f) >= 0);
    });
    if (f) {
      // names starting with the query first, then the rest; each part keeps the most-used-first order
      cands = cands.filter(function (c) { return c[0].indexOf(f) === 0; })
        .concat(cands.filter(function (c) { return c[0].indexOf(f) !== 0; }));
    }
    list.appendChild(mk('div', 'cat', 'Pasujące klasy (' + cands.length + ')'));
    if (!cands.length) {
      list.appendChild(mk('div', 'empty', f ? 'Brak klas pasujących do „' + filter + '”.' : 'Brak klas do dodania.'));
      return;
    }
    var wrap = mk('div', 'classes-list');
    cands.slice(0, MAX_ROWS).forEach(function (c) {
      var row = mk('div', 'crow');
      row.dataset.cls = c[0];
      var repl = conflicts(selected, c[0]);
      row.title = 'Najedź: podgląd na elemencie. Kliknij: dodaj do className' + (repl.length ? ' (zastąpi: ' + repl.join(' ') + ')' : '') + '.';
      row.appendChild(mk('span', 'cname', c[0]));
      var g = CLS.groups[c[1]];
      // utilities fit any element, so only component classes get a group label
      if (g && g.tags) row.appendChild(mk('span', 'cgroup', g.label));
      wrap.appendChild(row);
    });
    list.appendChild(wrap);
    if (cands.length > MAX_ROWS) {
      list.appendChild(mk('div', 'more', '…i ' + (cands.length - MAX_ROWS) + ' więcej. Wpisz fragment nazwy, aby zawęzić listę.'));
    }
  }

  list.addEventListener('mouseover', function (e) {
    var t = e.target.closest && e.target.closest('[data-cls],[data-remove]');
    if (!t) return;
    if (t.dataset.cls) previewClass(t.dataset.cls, false);
    else previewClass(t.dataset.remove, true);
  });
  list.addEventListener('mouseout', function (e) {
    var t = e.target.closest && e.target.closest('[data-cls],[data-remove]');
    if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) endPreview();
  });
  list.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-cls],[data-remove]');
    if (!t || !selected) return;
    if (t.dataset.cls) changeClasses([t.dataset.cls], conflicts(selected, t.dataset.cls));
    else changeClasses([], [t.dataset.remove]);
  });

  var HINTS = {
    elements: 'Przeciągnij element na podgląd. Kliknij element podglądu, aby przejść do jego kodu i zmienić klasy.',
    classes: 'Najedź na klasę, aby zobaczyć efekt. Kliknij, aby dodać ją do className (zastępuje klasę tego samego rodzaju).',
  };

  function setTab(name) {
    queries[tab] = search.value;
    tab = name;
    saveState({ paletteTab: tab });
    search.value = queries[tab] || '';
    search.placeholder = tab === 'classes' ? 'Szukaj klasy (np. btn, mt-, shadow)…' : 'Szukaj elementu…';
    search.setAttribute('aria-label', search.placeholder);
    Array.prototype.forEach.call(tabs, function (b) {
      b.className = 'tab' + (b.dataset.tab === tab ? ' on' : '');
      b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
    });
    if (status.className.indexOf('error') < 0) status.textContent = HINTS[tab];
    render();
  }
  Array.prototype.forEach.call(tabs, function (b) {
    b.addEventListener('click', function () { setTab(b.dataset.tab); });
  });

  function render() {
    list.innerHTML = '';
    if (tab === 'classes') renderClasses(search.value);
    else renderElements(search.value);
  }

  // sections of the "Elementy" tab: Bootstrap and React snippets, each one a collapsible list
  var SECTIONS = [{ id: 'bootstrap', label: 'Bootstrap', categories: config.categories, items: config.items }];
  if (config.react && config.react.items && config.react.items.length) {
    SECTIONS.push({ id: 'react', label: 'React', categories: config.react.categories, items: config.react.items });
  }

  function renderElements(filter) {
    var f = (filter || '').toLowerCase();
    var closed = getState().closedSections || {};
    var shown = 0;
    SECTIONS.forEach(function (sec) {
      var cats = sec.categories.map(function (cat) {
        return {
          cat: cat,
          items: sec.items.filter(function (i) {
            return i.category === cat.id && (!f || i.label.toLowerCase().indexOf(f) >= 0 || i.id.indexOf(f) >= 0);
          }),
        };
      }).filter(function (c) { return c.items.length; });
      if (!cats.length) return;
      var count = cats.reduce(function (n, c) { return n + c.items.length; }, 0);
      shown += count;
      // while searching every section is open, so no match is hidden
      var open = !!f || !closed[sec.id];
      if (SECTIONS.length > 1) {
        var head = mk('button', 'section' + (open ? ' open' : ''));
        head.type = 'button';
        head.dataset.section = sec.id;
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
        head.appendChild(mk('span', 'chev', open ? '▾' : '▸'));
        head.appendChild(mk('span', 'name', sec.label));
        head.appendChild(mk('span', 'count', String(count)));
        list.appendChild(head);
      }
      if (!open) return;
      cats.forEach(function (c) {
        list.appendChild(mk('div', 'cat', c.cat.label));
        var wrap = mk('div', 'items');
        c.items.forEach(function (i) {
          var el = mk('div', 'item');
          el.draggable = true;
          el.dataset.item = i.id;
          el.title = i.js ? 'Wymaga JavaScriptu Bootstrapa (bootstrap.bundle.js)' : i.label;
          el.appendChild(mk('span', 'label', i.label));
          if (i.js) el.appendChild(mk('span', 'js', 'JS'));
          wrap.appendChild(el);
        });
        list.appendChild(wrap);
      });
    });
    if (!shown) list.appendChild(mk('div', 'empty', 'Brak elementów pasujących do „' + filter + '”.'));
  }

  list.addEventListener('click', function (e) {
    var head = e.target.closest && e.target.closest('[data-section]');
    if (!head) return;
    var closed = Object.assign({}, getState().closedSections || {});
    closed[head.dataset.section] = head.getAttribute('aria-expanded') === 'true';
    saveState({ closedSections: closed });
    render();
  });
  setTab(tab);
  search.addEventListener('input', function () { render(); });

  // after a save the preview is rebuilt: select the same JSX element again once React has rendered it
  (function restoreSelection(tries) {
    var src = getState().selectedSrc;
    if (!src) return;
    var found = null;
    var all = document.querySelectorAll('[' + SRC_ATTR + ']');
    for (var i = 0; i < all.length; i++) if (all[i].getAttribute(SRC_ATTR) === src) { found = all[i]; break; }
    if (found) select(found);
    else if (tries > 0) setTimeout(function () { restoreSelection(tries - 1); }, 100);
  })(30);

  // ---- layout: side column when wide, top strip when narrow (sidebar) -------------------------------
  // in the narrow (top) layout the toolbox can be collapsed to one line; the choice survives re-renders
  var saved = getState();
  var collapsed = !!saved.paletteCollapsed;
  toggle.addEventListener('click', function () {
    collapsed = !collapsed;
    saveState({ paletteCollapsed: collapsed });
    layout();
  });

  function layout() {
    if (typeof hideIndicators === 'function') hideIndicators();
    var side = window.innerWidth >= 520;
    palette.className = 'palette ' + (side ? 'side' : 'top') + (!side && collapsed ? ' collapsed' : '');
    toggle.textContent = collapsed ? 'Rozwiń ▾' : 'Zwiń ▴';
    var html = document.documentElement.style;
    if (side) {
      html.setProperty('padding-left', '210px', 'important');
      html.setProperty('padding-top', '0px', 'important');
    } else {
      html.setProperty('padding-left', '0px', 'important');
      html.setProperty('padding-top', palette.offsetHeight + 'px', 'important');
    }
    // the page background must reach the bottom of the view, without a scrollbar caused by the padding above
    document.body.style.minHeight = side ? '100vh' : 'calc(100vh - ' + palette.offsetHeight + 'px)';
  }
  window.addEventListener('resize', function () { layout(); placeSelection(); });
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
    select(el);
    if (CLS.classes.length && tab !== 'classes') setTab('classes');
    vscode.postMessage({ type: 'reveal', src: el.getAttribute(SRC_ATTR) });
  }, true);
  document.addEventListener('submit', function (e) { e.preventDefault(); }, true);

  window.addEventListener('message', function (e) {
    var m = e.data || {};
    if (m.type === 'insert-result' || m.type === 'classes-result') setStatus(m.ok ? m.message : 'Błąd: ' + m.message, !m.ok);
  });

  window.__rpDesigner = { positionFor: positionFor, targetAt: targetAt, select: select, setTab: setTab, applicable: applicable };
})();

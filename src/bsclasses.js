'use strict';

/**
 * Catalog of Bootstrap classes for the designer's "Klasy" panel.
 * The class names come from the bundled media/vendor/bootstrap/css/bootstrap.css (offline), each one gets:
 * - a group (which elements it fits: component classes only fit some tags, utilities fit any element),
 * - a rank (most used first: a hand-made list of popular classes, then their responsive variants, then the rest),
 * - a family: classes of one family replace each other (btn-primary / btn-danger, mt-2 / mt-4, d-flex / d-none).
 */
const fs = require('fs');
const path = require('path');

const CSS_FILE = path.join(__dirname, '..', 'media', 'vendor', 'bootstrap', 'css', 'bootstrap.css');

const BP = '(?:sm|md|lg|xl|xxl)';
const COLOR =
  '(?:primary|secondary|success|danger|warning|info|light|dark)(?:-subtle|-emphasis)?|white|black|body(?:-secondary|-tertiary|-emphasis)?|muted|transparent|reset|black-50|white-50';

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const BLOCKS = ['div', 'section', 'main', 'article', 'aside', 'header', 'footer', 'nav', 'form', 'ul', 'ol', 'li'];

/**
 * Groups in matching order. `tags`: elements the group fits (null = any element). An element also fits a group
 * when it already has one of the group's classes (a <section class="card"> gets card-*).
 */
const GROUPS = [
  { id: 'btn-group', label: 'Grupa przycisków', re: /^btn-(group|toolbar)/, tags: ['div'] },
  { id: 'btn-close', label: 'Przycisk zamknięcia', re: /^btn-close/, tags: ['button'] },
  { id: 'btn', label: 'Przycisk', re: /^btn(-|$)/, tags: ['button', 'a', 'input:button', 'label'] },
  { id: 'form-control', label: 'Pole formularza', re: /^form-control/, tags: ['input:text', 'textarea'] },
  { id: 'form-range', label: 'Suwak', re: /^form-range$/, tags: ['input:range'] },
  { id: 'form-select', label: 'Lista wyboru', re: /^form-select/, tags: ['select'] },
  { id: 'form-check', label: 'Pole wyboru', re: /^form-(check|switch)/, tags: ['div', 'input:check', 'label'] },
  { id: 'form', label: 'Formularz', re: /^(form-|col-form-label|input-group|valid-|invalid-|was-validated|needs-validation|is-valid|is-invalid)/,
    tags: ['div', 'label', 'span', 'small', 'p', 'form', 'input:text', 'input:check', 'textarea', 'select'] },
  { id: 'table', label: 'Tabela', re: /^table(-|$)|^caption-top$/, tags: ['table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'div'] },
  { id: 'navbar', label: 'Pasek nawigacji', re: /^navbar/, tags: ['nav', 'div', 'ul', 'a', 'span', 'header'] },
  { id: 'nav', label: 'Nawigacja', re: /^nav(-|$)|^tab-(content|pane)$/, tags: ['nav', 'ul', 'ol', 'li', 'a', 'div'] },
  { id: 'list-group', label: 'Lista grupowa', re: /^list-group/, tags: ['ul', 'ol', 'div', 'li', 'a', 'button'] },
  { id: 'card', label: 'Karta', re: /^card(-|$)/, tags: ['div', 'img', 'a', 'p', 'ul', 'header', 'footer', 'section', 'article'].concat(HEADINGS) },
  { id: 'alert', label: 'Alert', re: /^alert(-|$)/, tags: ['div', 'a', 'h4', 'p'] },
  { id: 'badge', label: 'Plakietka', re: /^badge$/, tags: ['span', 'a', 'div', 'button'] },
  { id: 'breadcrumb', label: 'Okruszki', re: /^breadcrumb/, tags: ['ol', 'ul', 'li', 'nav'] },
  { id: 'pagination', label: 'Stronicowanie', re: /^(pagination|page-)/, tags: ['ul', 'li', 'a', 'nav', 'span'] },
  { id: 'dropdown', label: 'Menu rozwijane', re: /^(dropdown|dropup|dropstart|dropend|dropdown-center|dropup-center)/, tags: ['div', 'ul', 'li', 'a', 'button', 'hr', 'h6', 'span'] },
  { id: 'modal', label: 'Okno modalne', re: /^modal/, tags: ['div', 'button'].concat(HEADINGS) },
  { id: 'accordion', label: 'Akordeon', re: /^accordion/, tags: ['div', 'button', 'h2', 'h3'] },
  { id: 'carousel', label: 'Karuzela', re: /^carousel/, tags: ['div', 'img', 'button', 'span'] },
  { id: 'progress', label: 'Pasek postępu', re: /^progress/, tags: ['div'] },
  { id: 'spinner', label: 'Spinner', re: /^spinner/, tags: ['div', 'span'] },
  { id: 'toast', label: 'Powiadomienie', re: /^toast/, tags: ['div', 'button', 'strong', 'small'] },
  { id: 'offcanvas', label: 'Panel wysuwany', re: /^offcanvas/, tags: ['div'].concat(HEADINGS) },
  { id: 'popover', label: 'Dymek', re: /^(tooltip|popover|bs-tooltip|bs-popover)/, tags: ['div'] },
  { id: 'placeholder', label: 'Zaślepka', re: /^placeholder/, tags: ['span', 'p', 'div', 'a', 'button'] },
  { id: 'figure', label: 'Ilustracja', re: /^figure/, tags: ['figure', 'img', 'figcaption'] },
  { id: 'img', label: 'Obraz', re: /^img-/, tags: ['img', 'svg', 'picture', 'video'] },
  { id: 'container', label: 'Kontener', re: /^container/, tags: BLOCKS },
  { id: 'grid', label: 'Siatka', re: /^(row|col|g|gx|gy|offset|row-cols)(-|$)|^g-col/, tags: BLOCKS.concat(['label']) },
  { id: 'typography', label: 'Typografia', re: /^(display-\d|lead|small|mark|initialism|blockquote|list-unstyled|list-inline|h[1-6])(-|$)/,
    tags: ['p', 'div', 'span', 'small', 'ul', 'ol', 'li', 'blockquote', 'figcaption', 'footer', 'abbr', 'cite', 'a', 'mark', 'label'].concat(HEADINGS) },
  { id: 'helpers', label: 'Pomocnicze', re: /^(clearfix|ratio|fixed-|sticky-|hstack|vstack|stretched-link|text-truncate|vr|visually-hidden|focus-ring|icon-link|link-)/, tags: null },
  { id: 'state', label: 'Stan', re: /^(active|disabled|show|fade|collapse|collapsing|hiding|showing|was-validated)$/, tags: null },
  { id: 'utilities', label: 'Narzędziowe', re: /./, tags: null },
];

/** Most used classes first (from common Bootstrap 5 usage; utilities and the basic components). */
const POPULAR = `
container row col btn btn-primary d-flex text-center mb-3 mt-3 form-control form-label mb-0 card card-body
justify-content-between align-items-center btn-secondary mb-2 me-2 p-3 w-100 text-muted btn-outline-primary
container-fluid col-md-6 py-3 mt-4 mb-4 ms-auto justify-content-center navbar nav-link nav-item navbar-nav
navbar-brand card-title card-text btn-sm text-white bg-light fw-bold my-4 mx-auto py-2 px-3 p-2 gap-2
btn-success btn-danger alert alert-primary alert-danger alert-success table form-select form-check
form-check-input form-check-label d-none d-block flex-column img-fluid rounded shadow-sm border bg-primary
bg-dark text-dark list-group list-group-item badge text-primary col-12 col-md-4 col-lg-4 col-sm-6 col-6
mt-2 mb-1 mb-5 mt-5 me-3 ms-2 ms-3 px-4 py-4 py-5 p-4 p-0 m-0 h-100 fs-5 fw-semibold small lead
display-4 h1 h4 h5 text-end text-start text-secondary text-danger text-success btn-lg btn-light btn-dark
btn-outline-secondary btn-warning btn-info btn-link card-header card-footer card-img-top card-subtitle
shadow rounded-3 rounded-circle rounded-pill border-0 border-bottom border-top g-3 g-4 gap-3 row-cols-1
row-cols-md-3 align-items-start flex-wrap flex-grow-1 position-relative position-absolute top-0 end-0
text-decoration-none text-uppercase text-nowrap text-truncate fs-4 fs-6 fw-normal fw-light bg-white bg-secondary
bg-success bg-danger bg-warning text-bg-primary list-unstyled list-inline list-inline-item table-striped
table-hover table-bordered table-responsive table-dark table-light input-group input-group-text form-text
form-switch form-floating invalid-feedback valid-feedback is-invalid is-valid btn-group dropdown
dropdown-toggle dropdown-menu dropdown-item dropdown-divider navbar-expand-lg navbar-toggler
navbar-toggler-icon navbar-collapse collapse nav nav-tabs nav-pills modal modal-dialog modal-content
modal-header modal-title modal-body modal-footer btn-close active disabled show fade breadcrumb
breadcrumb-item pagination page-item page-link progress progress-bar spinner-border accordion
accordion-item accordion-header accordion-button accordion-collapse accordion-body visually-hidden
vstack hstack overflow-hidden overflow-auto mh-100 mw-100 w-50 w-75 w-25 h-50 vh-100 min-vh-100 fixed-top
sticky-top z-3 opacity-50 align-middle align-self-center justify-content-end justify-content-around
d-inline-block d-inline d-grid d-md-flex d-md-none d-lg-block d-md-block order-1 order-2 offset-md-2
col-auto col-lg-6 col-lg-3 col-md-3 col-md-8 col-lg-8 col-sm-12 col-xl-4 row-cols-2 row-cols-lg-4
mx-2 mx-3 my-2 my-3 my-5 mt-1 mt-auto me-1 me-auto ms-1 pt-3 pb-3 pt-2 pb-2 ps-3 pe-3 px-2 px-5 p-1 p-5
border-primary border-secondary border-light border-start border-end rounded-0 rounded-top rounded-bottom
shadow-lg shadow-none text-light text-warning text-info text-body text-black-50 text-white-50 link-primary
fst-italic text-lowercase text-capitalize text-wrap lh-sm lh-lg font-monospace fs-1 fs-2 fs-3 display-1
display-5 display-6 h2 h3 h6 mark initialism blockquote blockquote-footer figure figure-img figure-caption
img-thumbnail ratio ratio-16x9 clearfix stretched-link float-end float-start user-select-none pe-none
object-fit-cover bg-info bg-body bg-body-tertiary bg-transparent bg-gradient bg-opacity-50 text-bg-dark
text-bg-light alert-warning alert-info alert-dismissible alert-heading alert-link toast toast-header toast-body
offcanvas offcanvas-header offcanvas-body offcanvas-title carousel carousel-inner carousel-item
carousel-control-prev carousel-control-next placeholder placeholder-glow spinner-grow tab-content tab-pane
nav-fill nav-justified navbar-dark navbar-text btn-toolbar btn-group-sm btn-group-vertical
form-control-lg form-control-sm form-select-sm form-range form-check-inline col-form-label input-group-sm
list-group-flush list-group-item-action table-sm table-borderless table-group-divider card-img card-group
card-link card-img-overlay vr
`
  .split(/\s+/)
  .filter(Boolean);

/** Family key: classes with one key replace each other (only one btn colour, one mt-* per breakpoint…). */
const FAMILIES = [
  [new RegExp(`^btn-(?:outline-)?(?:${COLOR})$`), () => 'btn-color'],
  [/^(btn|form-control|form-select|input-group|pagination|btn-group|modal|table)-(sm|lg|xl)$/, (m) => `${m[1]}-size`],
  [new RegExp(`^(text-bg|text|bg|border|alert|table|list-group-item|link|link-underline|focus-ring|navbar)-(?:${COLOR})$`), (m) => `${m[1]}-color`],
  [/^pe-(?:none|auto)$/, () => 'pe'],
  [new RegExp(`^(m[tbsexy]?)-(?:(${BP})-)?(?:n?[0-5]|auto)$`), (m) => `${m[1]}-${m[2] || ''}`],
  [new RegExp(`^(p[tbsexy]?)-(?:(${BP})-)?[0-5]$`), (m) => `${m[1]}-${m[2] || ''}`],
  [new RegExp(`^d-(?:(${BP})-)?(?:none|inline|inline-block|block|grid|inline-grid|table|table-row|table-cell|flex|inline-flex)$`), (m) => `d-${m[1] || ''}`],
  [new RegExp(`^text-(?:(${BP})-)?(?:start|end|center)$`), (m) => `text-align-${m[1] || ''}`],
  [/^text-(?:lowercase|uppercase|capitalize)$/, () => 'text-transform'],
  [/^text-(?:wrap|nowrap)$/, () => 'text-wrap'],
  [/^text-opacity-\d+$/, () => 'text-opacity'],
  [/^bg-opacity-\d+$/, () => 'bg-opacity'],
  [/^border-opacity-\d+$/, () => 'border-opacity'],
  [new RegExp(`^float-(?:(${BP})-)?(?:start|end|none)$`), (m) => `float-${m[1] || ''}`],
  [new RegExp(`^(justify-content|align-items|align-self|align-content)-(?:(${BP})-)?[a-z]+$`), (m) => `${m[1]}-${m[2] || ''}`],
  [new RegExp(`^flex-(?:(${BP})-)?(?:row|row-reverse|column|column-reverse)$`), (m) => `flex-dir-${m[1] || ''}`],
  [new RegExp(`^flex-(?:(${BP})-)?(?:wrap|nowrap|wrap-reverse)$`), (m) => `flex-wrap-${m[1] || ''}`],
  [new RegExp(`^flex-(?:(${BP})-)?grow-[01]$`), (m) => `flex-grow-${m[1] || ''}`],
  [new RegExp(`^flex-(?:(${BP})-)?shrink-[01]$`), (m) => `flex-shrink-${m[1] || ''}`],
  [new RegExp(`^(order|gap|row-gap|column-gap|g|gx|gy|row-cols|offset)-(?:(${BP})-)?[a-z0-9]+$`), (m) => `${m[1]}-${m[2] || ''}`],
  [new RegExp(`^col(?:-(${BP}))?(?:-(?:\\d+|auto))?$`), (m) => `col-${m[1] || ''}`],
  [new RegExp(`^container(?:-(?:${BP}|fluid))?$`), () => 'container'],
  [new RegExp(`^object-fit-(?:(${BP})-)?(?:contain|cover|fill|scale|none)$`), (m) => `object-fit-${m[1] || ''}`],
  [/^spinner-(?:border|grow)$/, () => 'spinner-kind'],
  [/^placeholder-(?:xs|sm|lg)$/, () => 'placeholder-size'],
  [/^placeholder-(?:glow|wave)$/, () => 'placeholder-anim'],
  [/^(fs|fw|fst|lh|display|z|opacity|position|overflow-x|overflow-y|overflow|user-select|w|h|mw|mh|vw|vh|min-vw|min-vh|ratio|shadow|top|bottom|start|end)-[a-z0-9x-]+$/,
    (m) => m[1]],
  [/^shadow$/, () => 'shadow'],
  [/^rounded(?:-(?:[0-5]|circle|pill))?$/, () => 'rounded'],
  [/^border-[0-5]$/, () => 'border-width'],
  [/^h[1-6]$/, () => 'heading'],
];

function familyOf(cls) {
  for (const [re, key] of FAMILIES) {
    const m = re.exec(cls);
    if (m) return key(m);
  }
  return null;
}

/** All class names defined in a stylesheet, in order of first appearance. */
function classNamesFromCss(css) {
  let c = css.replace(/\/\*[\s\S]*?\*\//g, '');
  c = c.replace(/\{[^{}]*\}/g, ';'); // drop declaration blocks, keep selectors and @media headers
  const seen = new Set();
  for (const m of c.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) seen.add(m[1]);
  return [...seen];
}

/** The base class of a responsive variant: mt-md-3 -> mt-3, col-lg-6 -> col-6, d-xl-none -> d-none. */
function withoutBreakpoint(cls) {
  return cls.replace(new RegExp(`-${BP}(?=-|$)`), '');
}

function naturalCompare(a, b) {
  return a.localeCompare(b, 'en', { numeric: true });
}

let cached;

/**
 * @returns {{ groups: { id: string, label: string, tags: string[]|null }[],
 *             classes: { name: string, group: number, rank: number, family: string|null }[] }}
 * classes are sorted from the most used to the least used.
 */
function catalog() {
  if (cached) return cached;
  const names = classNamesFromCss(fs.readFileSync(CSS_FILE, 'utf8'));
  const popular = new Map();
  POPULAR.forEach((n, i) => {
    if (!popular.has(n)) popular.set(n, i);
  });
  const classes = names.map((name) => {
    const group = GROUPS.findIndex((g) => g.re.test(name));
    let rank;
    if (popular.has(name)) rank = popular.get(name);
    else if (popular.has(withoutBreakpoint(name)) && withoutBreakpoint(name) !== name) rank = 2000 + popular.get(withoutBreakpoint(name));
    else rank = 5000 + (name === withoutBreakpoint(name) ? 0 : 3000) + group * 10;
    return { name, group, rank, family: familyOf(name) };
  });
  classes.sort((a, b) => a.rank - b.rank || naturalCompare(a.name, b.name));
  cached = { groups: GROUPS.map(({ id, label, tags }) => ({ id, label, tags })), classes };
  return cached;
}

/** Compact form for the webview: [name, groupIndex, familyIndex|-1] in rank order, plus groups and families. */
function designerCatalog() {
  const { groups, classes } = catalog();
  const families = [];
  const famIndex = new Map();
  const list = classes.map((c) => {
    let f = -1;
    if (c.family) {
      if (!famIndex.has(c.family)) {
        famIndex.set(c.family, families.length);
        families.push(c.family);
      }
      f = famIndex.get(c.family);
    }
    return [c.name, c.group, f];
  });
  return { groups, classes: list };
}

/**
 * Tag key of an element for GROUPS[].tags: the tag name, and for <input> its kind
 * (input:button for button/submit/reset, input:check for checkbox/radio, input:range, input:text otherwise).
 */
function tagKey(tag, type) {
  const t = String(tag).toLowerCase();
  if (t !== 'input') return t;
  const ty = String(type || 'text').toLowerCase();
  if (ty === 'button' || ty === 'submit' || ty === 'reset') return 'input:button';
  if (ty === 'checkbox' || ty === 'radio') return 'input:check';
  if (ty === 'range') return 'input:range';
  return 'input:text';
}

/**
 * Which catalog classes fit an element: by tag key, or because the element already uses its group.
 * Used by the tests; media/designer.js does the same in the webview.
 */
function classesFor(tag, current = [], type) {
  const { groups, classes } = catalog();
  const t = tagKey(tag, type);
  const usedGroups = new Set(current.map((c) => classes.find((x) => x.name === c)).filter(Boolean).map((x) => x.group));
  return classes.filter((c) => {
    const g = groups[c.group];
    return !g.tags || g.tags.includes(t) || usedGroups.has(c.group);
  });
}

module.exports = { tagKey, catalog, designerCatalog, classesFor, familyOf, classNamesFromCss, POPULAR, GROUPS };

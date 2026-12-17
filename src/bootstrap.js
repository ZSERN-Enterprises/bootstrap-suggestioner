'use strict';

// Bootstrap 5 shipped inside the extension (media/vendor/bootstrap, MIT) so previews and the toolbox are styled
// offline even when the project does not load Bootstrap, plus "add Bootstrap to the project" support.

const fs = require('fs');
const path = require('path');

const VENDOR_DIR = path.join(__dirname, '..', 'media', 'vendor', 'bootstrap');
const VENDOR_CSS = path.join(VENDOR_DIR, 'css', 'bootstrap.min.css');
const VENDOR_JS = path.join(VENDOR_DIR, 'js', 'bootstrap.bundle.min.js');

let vendorCache;
function vendor() {
  if (!vendorCache) {
    const css = fs.readFileSync(VENDOR_CSS, 'utf8');
    vendorCache = {
      css,
      js: fs.readFileSync(VENDOR_JS, 'utf8'),
      version: (/Bootstrap\s+v([\d.]+)/.exec(css) || [])[1] || '5',
    };
  }
  return vendorCache;
}

function hasBootstrapCss(css) {
  return /Bootstrap\s+v\d|--bs-body-font-family/.test(css || '');
}

function hasBootstrapJs(js, scripts = []) {
  const sig = /\.bs\.dropdown|bs\.dropdown/;
  return sig.test(js || '') || scripts.some((s) => sig.test(s.code || ''));
}

/**
 * Adds the bundled Bootstrap to a build result when the project does not load Bootstrap CSS itself.
 * The bundled CSS goes first, so the project's own CSS still overrides it.
 * @returns {{ css: string, scripts: {file: string, code: string}[], injected: boolean, version: string }}
 */
function withBundledBootstrap(result, enabled = true) {
  const scripts = result.scripts || [];
  if (!enabled || hasBootstrapCss(result.css)) {
    return { css: result.css, scripts, injected: false, version: undefined };
  }
  const v = vendor();
  const extraScripts = hasBootstrapJs(result.js, scripts) ? [] : [{ file: VENDOR_JS, code: v.js }];
  return {
    css: `${v.css}\n${result.css || ''}`,
    scripts: [...extraScripts, ...scripts],
    injected: true,
    version: v.version,
  };
}

const ENTRY_CANDIDATES = [
  'src/main.jsx', 'src/main.tsx', 'src/main.js', 'src/main.ts',
  'src/index.jsx', 'src/index.tsx', 'src/index.js', 'src/index.ts',
];

/** The app entry (Vite: src/main.*, CRA: src/index.*), or undefined. */
function findEntryFile(root) {
  return ENTRY_CANDIDATES.map((p) => path.join(root, p)).find((p) => fs.existsSync(p));
}

function hasNpmBootstrap(root) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const declared = Object.assign({}, pkg.dependencies, pkg.devDependencies).bootstrap;
    return !!declared && fs.existsSync(path.join(root, 'node_modules', 'bootstrap', 'dist', 'css', 'bootstrap.min.css'));
  } catch {
    return false;
  }
}

function relImport(fromFile, target) {
  let rel = path.relative(path.dirname(fromFile), target).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
}

/**
 * Plans adding Bootstrap to a project: uses the npm package when installed, otherwise copies the bundled
 * files into src/assets/bootstrap (offline). Imports go to the top of the entry file so the app's CSS wins.
 * Nothing is written; see applyPlan.
 * @param {string} root project folder (with package.json)
 * @param {string} fallbackFile file to put the imports in when there is no src/main.* / src/index.*
 */
function planAddBootstrap(root, fallbackFile) {
  const entryFile = findEntryFile(root) || fallbackFile;
  if (!entryFile) throw new Error('Nie znaleziono pliku startowego aplikacji (src/main.jsx, src/index.js…).');
  const entryText = fs.readFileSync(entryFile, 'utf8');
  const eol = entryText.includes('\r\n') ? '\r\n' : '\n';

  if (/import\s+['"][^'"]*bootstrap[^'"]*\.css['"]/.test(entryText)) {
    return { entryFile, alreadyThere: true, copies: [], imports: [], source: 'existing' };
  }

  let copies = [];
  let imports;
  let source;
  if (hasNpmBootstrap(root)) {
    source = 'npm';
    imports = ['bootstrap/dist/css/bootstrap.min.css', 'bootstrap/dist/js/bootstrap.bundle.min.js'];
  } else {
    source = 'bundled';
    const base = fs.existsSync(path.join(root, 'src')) ? path.join(root, 'src', 'assets', 'bootstrap') : path.join(root, 'assets', 'bootstrap');
    const cssTarget = path.join(base, 'css', 'bootstrap.min.css');
    const jsTarget = path.join(base, 'js', 'bootstrap.bundle.min.js');
    copies = [
      { from: VENDOR_CSS, to: cssTarget },
      { from: VENDOR_JS, to: jsTarget },
      { from: path.join(VENDOR_DIR, 'LICENSE'), to: path.join(base, 'LICENSE') },
    ];
    imports = [relImport(entryFile, cssTarget), relImport(entryFile, jsTarget)];
  }

  // follow the file's quote style (whichever quote is used more)
  const singles = (entryText.match(/'/g) || []).length;
  const doubles = (entryText.match(/"/g) || []).length;
  const quote = singles >= doubles ? "'" : '"';
  const semi = /;\s*$/m.test(entryText) || !entryText.trim() ? ';' : '';
  const header = imports.map((i) => `import ${quote}${i}${quote}${semi}`).join(eol) + eol;

  // after a leading "use client"/"use strict" directive, otherwise at the very top
  const directive = /^(\s*(['"])use [a-z]+\2;?[ \t]*\r?\n)/.exec(entryText);
  const offset = directive ? directive[1].length : 0;
  return { entryFile, alreadyThere: false, copies, imports, source, insert: { offset, text: header } };
}

/** Executes a plan from planAddBootstrap with plain fs (the extension applies the entry edit through VS Code). */
function applyPlan(plan) {
  for (const c of plan.copies) {
    fs.mkdirSync(path.dirname(c.to), { recursive: true });
    if (!fs.existsSync(c.to)) fs.copyFileSync(c.from, c.to);
  }
  if (plan.insert) {
    const text = fs.readFileSync(plan.entryFile, 'utf8');
    fs.writeFileSync(plan.entryFile, text.slice(0, plan.insert.offset) + plan.insert.text + text.slice(plan.insert.offset));
  }
}

module.exports = {
  VENDOR_DIR,
  hasBootstrapCss,
  hasBootstrapJs,
  withBundledBootstrap,
  findEntryFile,
  planAddBootstrap,
  applyPlan,
  vendorVersion: () => vendor().version,
};

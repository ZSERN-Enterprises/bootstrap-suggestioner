'use strict';
// Import items from the toolbox.  Usage: node test/imports-test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const esbuild = require('esbuild');
const { planImport, applyImportPlan } = require('../src/imports');
const { ITEMS, itemPreviewText } = require('../src/toolbox');
const { hasBootstrapCss } = require('../src/bootstrap');

function tmpProject(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-imp-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}
const plan = (root, file, spec, clause) =>
  planImport({ text: fs.readFileSync(path.join(root, file), 'utf8'), fileName: path.join(root, file), root, spec, clause });
const apply = (root, file, p) => applyImportPlan(path.join(root, file), p);
const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8');
const dirs = [];

// 1. npm bootstrap installed -> exactly the npm path, after the last import, file's quote style
{
  const npmRoot = path.join(__dirname, '..', 'example-react-app'); // has node_modules/bootstrap
  const root = tmpProject({
    'package.json': '{}',
    'src/App.jsx': 'import { useState } from "react";\nimport "./App.css";\n\nexport default function App() {\n  return <div />;\n}\n',
  });
  dirs.push(root);
  fs.symlinkSync(path.join(npmRoot, 'node_modules'), path.join(root, 'node_modules'), 'junction');
  const p = plan(root, 'src/App.jsx', 'bootstrap/dist/css/bootstrap.css');
  assert.ok(!p.local && !p.unresolved && p.copies.length === 0, JSON.stringify(p));
  apply(root, 'src/App.jsx', p);
  assert.strictEqual(read(root, 'src/App.jsx'),
    'import { useState } from "react";\nimport "./App.css";\nimport "bootstrap/dist/css/bootstrap.css";\n\nexport default function App() {\n  return <div />;\n}\n');
  console.log('OK  npm: import "bootstrap/dist/css/bootstrap.css"; za ostatnim importem');

  // same import again -> already there
  assert.strictEqual(plan(root, 'src/App.jsx', 'bootstrap/dist/css/bootstrap.css').already, true);
  console.log('OK  duplikat pominięty');

  // named/namespace import
  const p2 = plan(root, 'src/App.jsx', 'bootstrap', '* as bootstrap');
  apply(root, 'src/App.jsx', p2);
  assert.ok(read(root, 'src/App.jsx').includes('import "bootstrap/dist/css/bootstrap.css";\nimport * as bootstrap from "bootstrap";\n'));
  console.log('OK  import * as bootstrap from "bootstrap";');
}

// 2. no npm bootstrap -> bundled copy into src/assets + relative import, project builds offline
{
  const root = tmpProject({
    'package.json': '{}',
    'src/components/Panel.jsx': "import React from 'react'\n\nexport default function Panel() {\n  return <div className='card' />\n}\n",
  });
  dirs.push(root);
  const p = plan(root, 'src/components/Panel.jsx', 'bootstrap/dist/css/bootstrap.css');
  assert.ok(p.local && p.spec === '../assets/bootstrap/css/bootstrap.css', JSON.stringify(p));
  apply(root, 'src/components/Panel.jsx', p);
  assert.strictEqual(read(root, 'src/components/Panel.jsx'),
    "import React from 'react'\nimport '../assets/bootstrap/css/bootstrap.css'\n\nexport default function Panel() {\n  return <div className='card' />\n}\n");
  assert.ok(fs.existsSync(path.join(root, 'src/assets/bootstrap/css/bootstrap.css')) && fs.existsSync(path.join(root, 'src/assets/bootstrap/LICENSE')));
  console.log("OK  bez npm: kopia do src/assets/bootstrap + import '../assets/bootstrap/css/bootstrap.css' (pojedyncze cudzysłowy, bez średników)");

  // dragging the npm path again after the local copy exists -> recognised as the same import
  assert.strictEqual(plan(root, 'src/components/Panel.jsx', 'bootstrap/dist/css/bootstrap.css').already, true);
  console.log('OK  ponowne przeciągnięcie tej samej ścieżki -> „już jest”');

  // Bootstrap Icons: CSS + fonts folder copied, font URLs resolve when bundling
  const pi = plan(root, 'src/components/Panel.jsx', 'bootstrap-icons/font/bootstrap-icons.css');
  apply(root, 'src/components/Panel.jsx', pi);
  assert.ok(fs.existsSync(path.join(root, 'src/assets/bootstrap-icons/fonts/bootstrap-icons.woff2')));
  const out = esbuild.buildSync({
    entryPoints: [path.join(root, 'src/components/Panel.jsx')], bundle: true, write: false, outdir: path.join(root, 'out'),
    jsx: 'automatic', external: ['react', 'react/jsx-runtime'], loader: { '.woff': 'dataurl', '.woff2': 'dataurl' }, logLevel: 'silent',
  });
  const css = out.outputFiles.find((f) => f.path.endsWith('.css')).text;
  assert.ok(hasBootstrapCss(css) && css.includes('.bi-heart-fill') && css.includes('data:font/woff2'));
  console.log('OK  Bootstrap Icons: CSS + fonty skopiowane, projekt buduje się offline');

  // JS bundle and "* as bootstrap" without npm -> bundled UMD; esbuild exposes its classes
  const pj = plan(root, 'src/components/Panel.jsx', 'bootstrap', '* as bootstrap');
  assert.strictEqual(pj.spec, '../assets/bootstrap/js/bootstrap.bundle.min.js');
  apply(root, 'src/components/Panel.jsx', pj);
  const js = esbuild.buildSync({
    stdin: { contents: `import * as bootstrap from ${JSON.stringify(pj.spec)}; window.__bootstrapModal = typeof bootstrap.Modal;`, resolveDir: path.join(root, 'src/components') },
    bundle: true, write: false, format: 'iife', logLevel: 'silent',
  }).outputFiles[0].text;
  // checked in a real browser: window.__bootstrapModal === 'function'
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'import-object.html'), `<!doctype html><body><script>${js.replace(/<\/script/gi, '<\\/script')}</script></body>`);
  assert.ok(js.includes('Modal'));
  console.log('OK  import * as bootstrap bez npm -> lokalny bundle (test/out/import-object.html do sprawdzenia w przeglądarce)');
}

// 3. directive stays first; file without imports; CRLF
{
  const root = tmpProject({ 'package.json': '{}', 'src/A.jsx': "'use client';\r\nexport const A = () => null;\r\n", 'src/B.jsx': 'export const B = () => null\n' });
  dirs.push(root);
  apply(root, 'src/A.jsx', plan(root, 'src/A.jsx', 'bootstrap/dist/css/bootstrap-grid.css'));
  assert.strictEqual(read(root, 'src/A.jsx'), "'use client';\r\nimport './assets/bootstrap/css/bootstrap-grid.css';\r\nexport const A = () => null;\r\n");
  apply(root, 'src/B.jsx', plan(root, 'src/B.jsx', 'bootstrap/dist/css/bootstrap-reboot.css'));
  assert.strictEqual(read(root, 'src/B.jsx'), 'import "./assets/bootstrap/css/bootstrap-reboot.css"\n\nexport const B = () => null\n');
  console.log('OK  "use client" pierwsza linia, CRLF, plik bez importów');
}

// 3b. imports with single quotes + JSX attributes with double quotes -> follows the imports
{
  const { codeStyle } = require('../src/imports');
  const t = "import a from 'a';\nimport './b.css';\nexport const X = () => <div className=\"x\" id=\"y\" title=\"z\" />;\n";
  assert.strictEqual(codeStyle(t).quote, "'");
  assert.strictEqual(codeStyle('import "a"\nconst s = \'x\' + \'y\' + \'z\'\n').quote, '"');
  console.log('OK  styl cudzysłowów z importów, nie z atrybutów JSX');
}

// 4. unknown package without npm -> inserted as written, flagged unresolved
{
  const root = tmpProject({ 'package.json': '{}', 'src/C.jsx': 'export const C = () => null;\n' });
  dirs.push(root);
  const p = plan(root, 'src/C.jsx', 'some-lib/style.css');
  assert.ok(p.unresolved && p.spec === 'some-lib/style.css');
  console.log('OK  nieznany pakiet -> wstawiony jak jest, oznaczony jako nierozwiązany');
}

// 5. every import item has a bundled fallback (works offline)
for (const item of ITEMS.filter((i) => i.import)) {
  const root = tmpProject({ 'package.json': '{}', 'src/X.jsx': 'export const X = () => null;\n' });
  dirs.push(root);
  const p = plan(root, 'src/X.jsx', item.import.spec, item.import.clause);
  assert.ok(p.local && !p.unresolved, `${item.id}: brak wbudowanej kopii`);
  assert.ok(itemPreviewText(item).startsWith('import '));
}
console.log(`OK  każdy z ${ITEMS.filter((i) => i.import).length} importów ma wbudowaną kopię (offline)`);

// 6. grid-only project counts as "has Bootstrap" (no full Bootstrap injected into the preview)
assert.ok(hasBootstrapCss(fs.readFileSync(path.join(__dirname, '..', 'media/vendor/bootstrap/css/bootstrap-grid.css'), 'utf8')));
console.log('OK  sama siatka (grid) = projekt ma Bootstrapa');

for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
console.log('\nWszystkie testy importów przeszły.');

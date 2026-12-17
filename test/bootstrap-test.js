'use strict';
// Bundled Bootstrap fallback + "add Bootstrap to the project".  Usage: node test/bootstrap-test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const esbuild = require('esbuild');
const { bundleComponent } = require('../src/bundler');
const { previewHtml } = require('../src/html');
const bs = require('../src/bootstrap');

const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

function tmpProject(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-bs-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}

(async () => {
  // 1. project without Bootstrap -> preview gets the bundled one (CSS first, JS as a classic script)
  const fixture = path.join(__dirname, 'fixtures', 'local-bootstrap-app');
  const plain = await bundleComponent({ root: fixture, file: 'src/Plain.jsx', indexHtml: false });
  assert.ok(!bs.hasBootstrapCss(plain.css), 'fixture bez index.html nie ma Bootstrapa');
  const styled = bs.withBundledBootstrap(plain);
  assert.ok(styled.injected && styled.version === '5.3.9', 'wstrzyknięty Bootstrap 5.3.9');
  assert.ok(styled.css.startsWith('@charset') && bs.hasBootstrapCss(styled.css), 'CSS Bootstrapa na początku');
  assert.ok(styled.scripts.length === 1 && bs.hasBootstrapJs('', styled.scripts), 'JS Bootstrapa dołączony');
  fs.writeFileSync(path.join(out, 'bundled-bootstrap.html'), previewHtml({ js: plain.js, css: styled.css, scripts: styled.scripts, cspSource: "'self'" }));
  console.log('OK  projekt bez Bootstrapa -> podgląd z wbudowanym Bootstrapem', styled.version);

  // 2. setting off -> untouched
  assert.strictEqual(bs.withBundledBootstrap(plain, false).injected, false);
  console.log('OK  ustawienie wyłączone -> bez zmian');

  // 3. project that loads its own Bootstrap -> untouched (its version wins)
  const own = await bundleComponent({ root: fixture, file: 'src/Plain.jsx' }); // index.html links local Bootstrap
  const ownStyled = bs.withBundledBootstrap(own);
  assert.ok(!ownStyled.injected && ownStyled.css === own.css && ownStyled.scripts === own.scripts);
  console.log('OK  projekt z własnym Bootstrapem -> nic nie dokładamy');

  // 4. add to a project without npm bootstrap -> copies bundled files + imports at the top of src/main.jsx
  const app = tmpProject({
    'package.json': '{ "name": "x", "dependencies": { "react": "^19.0.0" } }',
    'src/main.jsx': "import { createRoot } from 'react-dom/client';\nimport App from './App.jsx';\nimport './index.css';\n\ncreateRoot(document.getElementById('root')).render(<App />);\n",
    'src/App.jsx': "export default function App() { return <button className=\"btn btn-primary\">x</button>; }\n",
    'src/index.css': 'body { margin: 0 }\n',
  });
  const plan = bs.planAddBootstrap(app, path.join(app, 'src', 'App.jsx'));
  assert.strictEqual(plan.source, 'bundled');
  assert.strictEqual(path.relative(app, plan.entryFile).replace(/\\/g, '/'), 'src/main.jsx');
  assert.deepStrictEqual(plan.imports, ['./assets/bootstrap/css/bootstrap.min.css', './assets/bootstrap/js/bootstrap.bundle.min.js']);
  bs.applyPlan(plan);
  const main = fs.readFileSync(plan.entryFile, 'utf8');
  assert.ok(main.startsWith("import './assets/bootstrap/css/bootstrap.min.css';\nimport './assets/bootstrap/js/bootstrap.bundle.min.js';\nimport { createRoot }"), main);
  for (const f of ['css/bootstrap.min.css', 'js/bootstrap.bundle.min.js', 'LICENSE']) {
    assert.ok(fs.existsSync(path.join(app, 'src', 'assets', 'bootstrap', f)), f);
  }
  // the real app bundle now contains Bootstrap CSS before the app's own CSS
  const built = await esbuild.build({
    entryPoints: [plan.entryFile], bundle: true, write: false, outdir: path.join(app, 'dist'),
    jsx: 'automatic', external: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client'], logLevel: 'silent',
  });
  const css = built.outputFiles.find((f) => f.path.endsWith('.css')).text;
  assert.ok(bs.hasBootstrapCss(css) && css.indexOf('--bs-body-font-family') < css.indexOf('margin: 0'), 'Bootstrap przed CSS aplikacji');
  console.log('OK  dodanie do projektu bez npm: kopia w src/assets/bootstrap + importy w src/main.jsx, aplikacja się buduje');

  // 5. second run -> nothing to do
  assert.strictEqual(bs.planAddBootstrap(app).alreadyThere, true);
  console.log('OK  ponowne dodanie -> „już jest”');

  // 6. npm bootstrap installed -> import from the package, no copies; CRA entry src/index.js, double quotes, no semicolons
  const npmApp = tmpProject({
    'package.json': '{ "name": "y", "dependencies": { "bootstrap": "^5.3.0" } }',
    'node_modules/bootstrap/dist/css/bootstrap.min.css': '/*! Bootstrap  v5 */',
    'src/index.js': 'import React from "react"\nimport App from "./App"\n',
  });
  const npmPlan = bs.planAddBootstrap(npmApp);
  assert.strictEqual(npmPlan.source, 'npm');
  assert.deepStrictEqual(npmPlan.copies, []);
  bs.applyPlan(npmPlan);
  assert.ok(fs.readFileSync(npmPlan.entryFile, 'utf8').startsWith('import "bootstrap/dist/css/bootstrap.min.css"\nimport "bootstrap/dist/js/bootstrap.bundle.min.js"\nimport React'));
  console.log('OK  bootstrap z npm -> import z pakietu, zachowany styl cudzysłowów i brak średników');

  // 7. "use client" directive stays first; CRLF kept; no entry file -> previewed file
  const dirApp = tmpProject({ 'package.json': '{}', 'src/Widget.jsx': "'use client';\r\nexport default function W() { return null; }\r\n" });
  const dirPlan = bs.planAddBootstrap(dirApp, path.join(dirApp, 'src', 'Widget.jsx'));
  bs.applyPlan(dirPlan);
  const w = fs.readFileSync(path.join(dirApp, 'src', 'Widget.jsx'), 'utf8');
  assert.ok(w.startsWith("'use client';\r\nimport './assets/bootstrap/css/bootstrap.min.css';\r\n"), JSON.stringify(w.slice(0, 120)));
  console.log('OK  dyrektywa "use client" pierwsza, CRLF zachowane, brak src/main -> plik podglądu');

  for (const d of [app, npmApp, dirApp]) fs.rmSync(d, { recursive: true, force: true });
  console.log('\nWszystkie testy Bootstrapa przeszły.');
})().catch((e) => {
  console.error('BŁĄD:', e.message);
  process.exit(1);
});

'use strict';
// Bundles the example app's components and writes HTML pages that can be opened in a browser.
// Usage: node test/bundle-test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { bundleComponent, describeError } = require('../src/bundler');
const { previewHtml, messageHtml } = require('../src/html');

const root = path.join(__dirname, '..', 'example-react-app');
const outDir = path.join(__dirname, 'out');
fs.mkdirSync(outDir, { recursive: true });

function write(name, html) {
  const p = path.join(outDir, name);
  fs.writeFileSync(p, html);
  console.log('  ->', p);
}

(async () => {
  // 1. App with CSS import, child component and bootstrap extra import
  const app = await bundleComponent({
    root,
    file: 'src/App.jsx',
    extraImports: ['bootstrap/dist/css/bootstrap.min.css'],
  });
  assert.ok(app.js.includes('Przyk'), 'bundle zawiera kod App');
  assert.ok(app.css.includes('.app-title'), 'CSS z App.css jest w pakiecie');
  assert.ok(app.css.includes('.btn-primary'), 'CSS z bootstrapa jest w pakiecie');
  assert.ok(app.inputs.some((p) => p.endsWith('Card.jsx')), 'Card.jsx jest wśród wejść');
  console.log('OK  App.jsx', `(js ${app.js.length} B, css ${app.css.length} B)`);
  write('app.html', previewHtml({ js: app.js, css: app.css, cspSource: "'self'", background: '#fff' }));

  // 2. Runtime error is reported in the page, not thrown at build time
  const broken = await bundleComponent({ root, file: 'src/components/Broken.jsx' });
  console.log('OK  Broken.jsx bundles (error appears at runtime)');
  write('broken.html', previewHtml({ js: broken.js, css: broken.css, cspSource: "'self'" }));

  // 3. Syntax error -> readable message with location
  const tmp = path.join(root, 'src', '__syntax_error.jsx');
  fs.writeFileSync(tmp, 'export default function X() { return <div>; }\n');
  try {
    await bundleComponent({ root, file: tmp });
    assert.fail('powinien być błąd składni');
  } catch (err) {
    const text = describeError(err);
    assert.ok(text.includes('__syntax_error.jsx:'), 'komunikat zawiera lokalizację: ' + text);
    console.log('OK  błąd składni ->', text.split('\n')[0]);
    write('syntax-error.html', messageHtml({ cspSource: "'self'", title: 'Nie udało się zbudować podglądu', details: text }));
  } finally {
    fs.unlinkSync(tmp);
  }

  // 4. Missing file
  await assert.rejects(bundleComponent({ root, file: 'src/Nope.jsx' }), (e) => e.kind === 'missing-file');
  console.log('OK  brak pliku');

  // 5. Missing react-dom -> clear no-react error
  const noDomDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-nodom-'));
  try {
    fs.mkdirSync(path.join(noDomDir, 'node_modules', 'react'), { recursive: true });
    fs.mkdirSync(path.join(noDomDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(noDomDir, 'node_modules', 'react', 'package.json'), '{"name":"react","version":"19.0.0"}');
    fs.writeFileSync(path.join(noDomDir, 'src', 'A.jsx'), 'export default function A() { return <div />; }\n');
    await assert.rejects(
      bundleComponent({ root: noDomDir, file: 'src/A.jsx' }),
      (e) => e.kind === 'no-react' && e.message.includes('react-dom'),
    );
    console.log('OK  brak react-dom -> błąd no-react');
  } finally {
    fs.rmSync(noDomDir, { recursive: true, force: true });
  }

  // 6. Background CSS injection fallback
  const safeHtml = previewHtml({ js: '', css: '', cspSource: "'self'", background: 'red; } body { display:none' });
  assert.ok(safeHtml.includes('background: #ffffff;') && !safeHtml.includes('display:none'), 'niebezpieczne tło odrzucone');
  console.log('OK  sanityzacja CSS background');

  console.log('\nWszystkie testy przeszły.');
})().catch((e) => {
  console.error('BŁĄD:', describeError(e));
  process.exit(1);
});

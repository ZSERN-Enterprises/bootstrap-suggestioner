'use strict';
// Locally downloaded Bootstrap (dist zip copied into the project, no npm package, no network).
// Usage: node test/local-bootstrap-test.js   -> also writes test/out/local-*.html for browser checks
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { bundleComponent, describeError } = require('../src/bundler');
const { previewHtml } = require('../src/html');

const root = path.join(__dirname, 'fixtures', 'local-bootstrap-app');
const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

// fixture must not be able to fall back to an npm bootstrap
assert.throws(() => require.resolve('bootstrap/package.json', { paths: [root] }), 'fixture nie może mieć bootstrapa z npm');

const scenarios = [
  {
    name: 'A-import-w-komponencie',
    file: 'src/ImportInComponent.jsx',
    opts: { indexHtml: false },
    expect: { srcCss: true, publicCss: false, bsJs: 'bundle', icons: true },
  },
  {
    name: 'B-extraImports-src',
    file: 'src/Plain.jsx',
    opts: {
      indexHtml: false,
      extraImports: [
        'src/assets/bootstrap/css/bootstrap.min.css',
        'src/assets/bootstrap/js/bootstrap.bundle.min.js',
        'src/assets/bootstrap-icons/bootstrap-icons.css',
      ],
    },
    expect: { srcCss: true, publicCss: false, bsJs: 'bundle', icons: true },
  },
  {
    name: 'C-extraImports-sciezka-public',
    file: 'src/Plain.jsx',
    opts: { indexHtml: false, extraImports: ['/bootstrap/css/bootstrap.min.css', '/bootstrap/js/bootstrap.bundle.min.js'] },
    expect: { srcCss: false, publicCss: true, bsJs: 'bundle', icons: false },
  },
  {
    name: 'D-link-w-index-html',
    file: 'src/Plain.jsx',
    opts: {},
    expect: { srcCss: false, publicCss: true, bsJs: 'script', icons: false },
  },
  {
    name: 'E-index-html-wylaczony',
    file: 'src/Plain.jsx',
    opts: { indexHtml: false },
    expect: { srcCss: false, publicCss: false, bsJs: 'none', icons: false },
  },
];

(async () => {
  for (const s of scenarios) {
    let r;
    try {
      r = await bundleComponent({ root, file: s.file, ...s.opts });
    } catch (e) {
      throw new Error(`${s.name}: ${describeError(e)}`);
    }
    const inBundle = r.js.includes('bs.dropdown');
    const inScript = r.scripts.some((x) => x.code.includes('bs.dropdown'));
    const got = {
      srcCss: r.css.includes('marker-src-assets'),
      publicCss: r.css.includes('marker-public'),
      bsJs: inBundle ? 'bundle' : inScript ? 'script' : 'none',
      icons: r.css.includes('.bi-heart-fill') && /url\(["']?data:font\/woff2/.test(r.css),
    };
    assert.deepStrictEqual(got, s.expect, s.name);
    // offline: nothing in the page may point at the network
    assert.ok(!/url\(["']?https?:/i.test(r.css), `${s.name}: CSS odwołuje się do sieci`);
    assert.ok(!r.warnings.some((w) => /should-be-ignored/.test(w)), 'zdalny <link> ma być cicho pominięty');
    fs.writeFileSync(path.join(out, `local-${s.name}.html`), previewHtml({ js: r.js, css: r.css, scripts: r.scripts, cspSource: "'self'" }));
    console.log('OK ', s.name.padEnd(30), JSON.stringify(got));
  }
  console.log('\nWszystkie scenariusze lokalnego Bootstrapa przeszły.');
})().catch((e) => {
  console.error('BŁĄD:', e.message);
  process.exit(1);
});

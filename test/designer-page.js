'use strict';
// Builds test/out/designer.html: the preview of example-react-app/src/App.jsx with the designer on and a fake
// acquireVsCodeApi() that records posted messages in window.__posted (for browser checks).
const fs = require('fs');
const path = require('path');
const { bundleComponent } = require('../src/bundler');
const { previewHtml } = require('../src/html');
const toolbox = require('../src/toolbox');

(async () => {
  const r = await bundleComponent({
    root: path.join(__dirname, '..', 'example-react-app'),
    file: 'src/App.jsx',
    extraImports: ['bootstrap/dist/css/bootstrap.min.css'],
  });
  const designer = { categories: toolbox.CATEGORIES.filter((c) => c.id !== 'imports'), items: toolbox.ITEMS.filter((i) => i.jsx).map(({ id, category, label, js }) => ({ id, category, label, js: !!js })) };
  let html = previewHtml({ js: r.js, css: r.css, scripts: r.scripts, cspSource: "'self'", designer });
  const nonce = /nonce="([^"]+)"/.exec(html)[1];
  html = html.replace('</head>', `<script nonce="${nonce}">window.__posted=[];window.acquireVsCodeApi=()=>({postMessage:(m)=>window.__posted.push(m)});</script></head>`);
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'designer.html'), html);
  console.log('ok');
})();

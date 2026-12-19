'use strict';
// Builds test/out/designer.html: the preview of example-react-app/src/App.jsx with the designer on and a fake
// acquireVsCodeApi() that records posted messages in window.__posted (for browser checks).
// Also builds *-vscode.html variants that imitate a VS Code webview in the Dark Modern theme: VS Code puts its
// own default stylesheet at the top of every webview and defines --vscode-* colour variables.
const fs = require('fs');
const path = require('path');
const { bundleComponent } = require('../src/bundler');
const { previewHtml, messageHtml } = require('../src/html');
const toolbox = require('../src/toolbox');
const bsclasses = require('../src/bsclasses');
const reactSnippets = require('../src/reactsnippets');

// Trimmed copy of the stylesheet VS Code injects into webviews, with Dark Modern colours.
const VSCODE_DARK = `<style id="_defaultStyles">
html { --vscode-font-family: "Segoe WPC", "Segoe UI", sans-serif; --vscode-font-size: 13px; --vscode-font-weight: normal;
  --vscode-editor-font-family: Consolas, "Courier New", monospace; --vscode-foreground: #cccccc; --vscode-editor-foreground: #cccccc;
  --vscode-descriptionForeground: #9d9d9d; --vscode-errorForeground: #f85149; --vscode-sideBar-background: #181818;
  --vscode-sideBar-foreground: #cccccc; --vscode-sideBar-border: #2b2b2b; --vscode-sideBarTitle-foreground: #cccccc;
  --vscode-sideBarSectionHeader-foreground: #cccccc; --vscode-sideBarSectionHeader-border: #2b2b2b; --vscode-panel-border: #2b2b2b;
  --vscode-input-background: #313131; --vscode-input-foreground: #cccccc; --vscode-input-border: #3c3c3c;
  --vscode-input-placeholderForeground: #989898; --vscode-focusBorder: #0078d4; --vscode-list-hoverBackground: #2a2d2e;
  --vscode-badge-background: #616161; --vscode-badge-foreground: #f8f8f8; --vscode-button-secondaryBackground: #313131;
  --vscode-button-secondaryForeground: #cccccc; --vscode-button-secondaryHoverBackground: #3c3c3c; --vscode-button-border: #ffffff12;
  --vscode-textLink-foreground: #4daafc; --vscode-textPreformat-foreground: #d0d0d0; --vscode-textPreformat-background: #3c3c3c;
  --vscode-textBlockQuote-background: #2b2b2b; --vscode-textBlockQuote-border: #616161;
  --vscode-inputValidation-errorBackground: #5a1d1d; --vscode-inputValidation-errorBorder: #be1100; background: #1f1f1f; }
body { background-color: transparent; color: var(--vscode-editor-foreground); font-family: var(--vscode-font-family);
  font-weight: var(--vscode-font-weight); font-size: var(--vscode-font-size); margin: 0; padding: 0 20px; }
img, video { max-width: 100%; max-height: 100%; }
a, a code { color: var(--vscode-textLink-foreground); }
code { font-family: var(--vscode-editor-font-family); color: var(--vscode-textPreformat-foreground);
  background-color: var(--vscode-textPreformat-background); padding: 1px 3px; border-radius: 4px; }
blockquote { background: var(--vscode-textBlockQuote-background); border-color: var(--vscode-textBlockQuote-border); }
</style>`;

function asVsCode(html) {
  return html.replace(/<head>/, '<head>' + VSCODE_DARK);
}

(async () => {
  const r = await bundleComponent({
    root: path.join(__dirname, '..', 'example-react-app'),
    file: 'src/App.jsx',
    extraImports: ['bootstrap/dist/css/bootstrap.min.css'],
  });
  const designer = { categories: toolbox.CATEGORIES.filter((c) => c.id !== 'imports'), items: toolbox.ITEMS.filter((i) => i.jsx).map(({ id, category, label, js }) => ({ id, category, label, js: !!js })), bootstrapClasses: bsclasses.designerCatalog(),
    react: {
      categories: reactSnippets.CATEGORIES.filter((c) => reactSnippets.ITEMS.some((i) => i.category === c.id && i.kind === 'jsx')),
      items: reactSnippets.ITEMS.filter((i) => i.kind === 'jsx').map(({ id, category, label }) => ({ id: reactSnippets.ID_PREFIX + id, category, label })),
    } };
  let html = previewHtml({ js: r.js, css: r.css, scripts: r.scripts, cspSource: "'self'", designer });
  const nonce = /nonce="([^"]+)"/.exec(html)[1];
  html = html.replace('</head>', `<script nonce="${nonce}">window.__posted=[];window.acquireVsCodeApi=()=>({postMessage:(m)=>window.__posted.push(m),getState:()=>window.__state,setState:(v)=>{window.__state=v}});</script></head>`);
  const out = path.join(__dirname, 'out');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'designer.html'), html);
  fs.writeFileSync(path.join(out, 'designer-vscode.html'), asVsCode(html));
  fs.writeFileSync(
    path.join(out, 'message-vscode.html'),
    asVsCode(
      messageHtml({
        cspSource: "'self'",
        title: 'Nie udało się zbudować podglądu',
        body: '<code>src/App.jsx</code>',
        details: 'src/App.jsx:7:4: ERROR: Unexpected "}"',
      })
    )
  );
  console.log('ok');
})();

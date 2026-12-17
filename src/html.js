'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let designerScript;
function designerJs() {
  if (designerScript === undefined) {
    designerScript = fs.readFileSync(path.join(__dirname, '..', 'media', 'designer.js'), 'utf8');
  }
  return designerScript;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Rejects CSS property values that could break out of a declaration (semicolons, braces, newlines). */
function safeCssValue(value, fallback) {
  const s = value == null ? '' : String(value).trim();
  if (!s || /[;{}<>\r\n]/.test(s)) return fallback;
  return escapeHtml(s);
}

/** Keeps bundled code from closing the surrounding <script>/<style> tag early. */
function escapeTagContent(code, tag) {
  return code.replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1');
}

const BASE_STYLE = `
  html, body { margin: 0; padding: 0; }
  #__rp-error {
    display: none; margin: 0; padding: 10px 12px; white-space: pre-wrap; word-break: break-word;
    font: 12px/1.5 Consolas, "Courier New", monospace;
    color: #5c0b0b; background: #fde8e8; border-bottom: 1px solid #f1aeb5; border-left: 4px solid #dc3545;
  }
  #__rp-error.visible { display: block; }
`;

/**
 * VS Code puts its own stylesheet at the top of every webview (13px editor font, theme colours, a dark
 * background under <code>, link and blockquote colours…). In the preview the page must look like in a
 * browser, so these rules undo it back to the browser defaults. They come after VS Code's rules (same
 * specificity, later wins) and before the project's CSS, which still overrides them.
 */
const PREVIEW_RESET = `
  body { font-family: revert; font-size: revert; font-weight: revert; line-height: revert; }
  a, a code, a:hover { color: revert; }
  a:focus, input:focus, select:focus, textarea:focus { outline: revert; outline-offset: revert; }
  code { font-family: revert; color: revert; background-color: revert; padding: revert; border-radius: revert; }
  blockquote { background: revert; border-color: revert; }
  kbd { font-family: revert; color: revert; background-color: revert; border: revert; border-radius: revert;
    box-shadow: revert; padding: revert; vertical-align: revert; }
  img, video { max-width: revert; max-height: revert; }
`;

const MESSAGE_STYLE = `
  body {
    padding: 16px; box-sizing: border-box;
    font-family: var(--vscode-font-family, system-ui, sans-serif); font-size: var(--vscode-font-size, 13px);
    line-height: 1.5; color: var(--vscode-foreground, #ccc);
  }
  .__rp-message { max-width: 560px; }
  .__rp-message strong { display: block; font-size: 1.15em; font-weight: 600; margin-bottom: 6px; }
  .__rp-message p { margin: 0 0 8px; color: var(--vscode-descriptionForeground, inherit); }
  .__rp-message b { color: var(--vscode-foreground, inherit); }
  .__rp-message code {
    font-family: var(--vscode-editor-font-family, Consolas, monospace); font-size: .95em;
    padding: 1px 5px; border-radius: 4px; word-break: break-all;
    color: var(--vscode-textPreformat-foreground, inherit);
    background: var(--vscode-textPreformat-background, rgba(128,128,128,.2));
  }
  .__rp-message pre {
    white-space: pre-wrap; word-break: break-word; margin: 10px 0 0; padding: 10px 12px; border-radius: 4px;
    font: 12px/1.5 var(--vscode-editor-font-family, Consolas, monospace);
    color: var(--vscode-foreground, inherit);
    background: var(--vscode-textCodeBlock-background, rgba(128,128,128,.12));
    border-left: 3px solid var(--vscode-errorForeground, #f14c4c);
  }
`;

function csp(cspSource, nonce) {
  return [
    `default-src 'none'`,
    `img-src ${cspSource} data: blob: https: http:`,
    `media-src ${cspSource} data: blob: https:`,
    `font-src ${cspSource} data: https:`,
    `style-src ${cspSource} 'unsafe-inline' https:`,
    `script-src 'nonce-${nonce}'`,
    `connect-src https: http: ws: wss:`,
  ].join('; ');
}

/**
 * Page that renders a bundled component.
 * `designer` ({ categories, items }) turns on the WPF-like design surface with the Bootstrap toolbox.
 */
function previewHtml({ js, css, scripts = [], cspSource, background, designer }) {
  const nonce = crypto.randomBytes(16).toString('base64');
  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(cspSource, nonce)}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>${BASE_STYLE}${PREVIEW_RESET}
  body { background: ${safeCssValue(background, '#ffffff')}; color: #000; min-height: 100vh; }
</style>
<style>${escapeTagContent(css || '', 'style')}</style>
</head>
<body>
<pre id="__rp-error"></pre>
<div id="root"></div>
<script nonce="${nonce}">
  (function () {
    var box = document.getElementById('__rp-error');
    window.__reportPreviewError = function (err) {
      var text = err && (err.stack || err.message) ? (err.stack || err.message) : String(err);
      box.textContent = 'Błąd podczas renderowania:\\n' + text;
      box.classList.add('visible');
    };
    window.addEventListener('error', function (e) { window.__reportPreviewError(e.error || e.message); });
    window.addEventListener('unhandledrejection', function (e) { window.__reportPreviewError(e.reason); });
  })();
</script>
${scripts.map((s) => `<script nonce="${nonce}">${escapeTagContent(s.code, 'script')}</script>`).join('\n')}
<script nonce="${nonce}">${escapeTagContent(js, 'script')}</script>
${
  designer
    ? `<script nonce="${nonce}">window.__RP_DESIGNER__ = ${JSON.stringify(designer).replace(/</g, '\\u003c')};</script>
<script nonce="${nonce}">${escapeTagContent(designerJs(), 'script')}</script>`
    : ''
}
</body>
</html>`;
}

/** Page with a plain message (loading, no file, bundling error). */
function messageHtml({ cspSource, title, body, details }) {
  const nonce = crypto.randomBytes(16).toString('base64');
  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(cspSource, nonce)}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>${BASE_STYLE}${MESSAGE_STYLE}</style>
</head>
<body>
<div class="__rp-message">
  <strong>${escapeHtml(title)}</strong>
  ${body ? `<p>${body}</p>` : ''}
  ${details ? `<pre>${escapeHtml(details)}</pre>` : ''}
</div>
</body>
</html>`;
}

module.exports = { previewHtml, messageHtml, escapeHtml };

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

/** Keeps bundled code from closing the surrounding <script>/<style> tag early. */
function escapeTagContent(code, tag) {
  return code.replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1');
}

const BASE_STYLE = `
  html, body { margin: 0; padding: 0; }
  #__rp-error {
    display: none; margin: 0; padding: 10px 12px; white-space: pre-wrap; word-break: break-word;
    font: 12px/1.45 var(--vscode-editor-font-family, Consolas, monospace);
    color: var(--vscode-errorForeground, #f14c4c);
    background: var(--vscode-inputValidation-errorBackground, rgba(241,76,76,.1));
    border-bottom: 1px solid var(--vscode-inputValidation-errorBorder, #be1100);
  }
  #__rp-error.visible { display: block; }
  .__rp-message {
    padding: 12px; font-family: var(--vscode-font-family, sans-serif); font-size: 13px;
    color: var(--vscode-foreground, #ccc);
  }
  .__rp-message code { font-family: var(--vscode-editor-font-family, monospace); }
  .__rp-message pre {
    white-space: pre-wrap; word-break: break-word; margin: 8px 0 0;
    font: 12px/1.45 var(--vscode-editor-font-family, monospace);
    color: var(--vscode-errorForeground, #f14c4c);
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
<style>${BASE_STYLE}
  body { background: ${escapeHtml(background || '#ffffff')}; color: #000; }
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
<style>${BASE_STYLE}</style>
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

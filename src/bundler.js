'use strict';

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ASSET_LOADERS = {
  '.png': 'dataurl',
  '.jpg': 'dataurl',
  '.jpeg': 'dataurl',
  '.gif': 'dataurl',
  '.webp': 'dataurl',
  '.avif': 'dataurl',
  '.bmp': 'dataurl',
  '.ico': 'dataurl',
  '.svg': 'dataurl',
  '.woff': 'dataurl',
  '.woff2': 'dataurl',
  '.ttf': 'dataurl',
  '.otf': 'dataurl',
  '.eot': 'dataurl',
  '.mp3': 'dataurl',
  '.mp4': 'dataurl',
  '.webm': 'dataurl',
  // CRA allows JSX in plain .js files
  '.js': 'jsx',
};

/** Major version of a package installed in the project, or null if it cannot be resolved. */
function packageMajor(root, name) {
  try {
    const pkgPath = require.resolve(`${name}/package.json`, { paths: [root] });
    const { version } = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return parseInt(String(version).split('.')[0], 10) || null;
  } catch {
    return null;
  }
}

const toPosix = (p) => p.replace(/\\/g, '/');

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * Finds a local file for a path written the way a browser/dev server sees it.
 * "/bootstrap/css/x.css" is a URL served from `public/` (CRA, Vite) or from the project root (Vite).
 */
function resolveLocalPath(root, spec, baseDir = root) {
  const clean = spec.replace(/^%PUBLIC_URL%/, '').split(/[?#]/)[0];
  const candidates = [];
  if (/^[a-zA-Z]:[\\/]/.test(clean) || clean.startsWith('\\\\')) {
    candidates.push(clean); // real absolute Windows path
  } else if (clean.startsWith('/')) {
    candidates.push(clean); // real absolute POSIX path
    candidates.push(path.join(root, 'public', clean), path.join(root, clean));
  } else {
    candidates.push(path.resolve(baseDir, clean), path.join(root, 'public', clean));
  }
  return candidates.find(isFile);
}

/** Turns an entry of `extraImports` into an import specifier for the generated entry file. */
function resolveExtraImport(root, spec) {
  const local = resolveLocalPath(root, spec);
  if (local) return toPosix(local);
  return spec; // bare module name, e.g. bootstrap/dist/css/bootstrap.min.css
}

const isRemote = (url) => /^([a-z]+:)?\/\//i.test(url) || /^(data|blob):/i.test(url);

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] ?? m[3] ?? m[4]) : undefined;
}

/**
 * Local stylesheets and classic scripts linked from the project's index.html
 * (Vite: ./index.html, CRA: ./public/index.html), e.g. a downloaded Bootstrap.
 * Module scripts are skipped: they are the app entry (main.jsx) and would mount the whole app.
 */
function readIndexHtmlAssets(root) {
  const result = { htmlFile: undefined, styles: [], scripts: [], missing: [] };
  const htmlFile = [path.join(root, 'index.html'), path.join(root, 'public', 'index.html')].find(isFile);
  if (!htmlFile) return result;
  result.htmlFile = htmlFile;
  const html = fs.readFileSync(htmlFile, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const baseDir = path.dirname(htmlFile);

  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (attr(tag, 'rel') || '').toLowerCase().split(/\s+/);
    const href = attr(tag, 'href');
    if (!href || !rel.includes('stylesheet') || isRemote(href)) continue;
    const file = resolveLocalPath(root, href, baseDir);
    if (file) result.styles.push(file);
    else result.missing.push(href);
  }
  for (const m of html.matchAll(/<script\b[^>]*>/gi)) {
    const tag = m[0];
    const src = attr(tag, 'src');
    const type = (attr(tag, 'type') || '').toLowerCase();
    if (!src || type === 'module' || isRemote(src)) continue;
    const file = resolveLocalPath(root, src, baseDir);
    if (file) result.scripts.push(file);
    else result.missing.push(src);
  }
  return result;
}

const SOURCE_TAG_RUNTIME = '__react_preview_jsx';
const SOURCE_ATTR = 'data-rp-src';

/**
 * JSX runtime shim: forwards to the project's react/jsx-dev-runtime and tags every DOM element
 * with data-rp-src="<file>:<line>:<column>" (column 1-based, file relative to the project root),
 * so the designer knows which JSX element produced it.
 */
function sourceTagPlugin(root) {
  return {
    name: 'react-preview-source-tags',
    setup(build) {
      build.onResolve({ filter: new RegExp(`^${SOURCE_TAG_RUNTIME}/jsx-dev-runtime$`) }, () => ({
        path: 'jsx-dev-runtime',
        namespace: 'react-preview-jsx',
      }));
      build.onLoad({ filter: /.*/, namespace: 'react-preview-jsx' }, () => ({
        resolveDir: root,
        loader: 'js',
        contents: `
import * as R from "react/jsx-dev-runtime";
export const Fragment = R.Fragment;
export function jsxDEV(type, props, key, isStatic, source, self) {
  if (typeof type === "string" && source && source.fileName && props) {
    props = Object.assign({}, props, { ${JSON.stringify(SOURCE_ATTR)}: source.fileName + ":" + source.lineNumber + ":" + source.columnNumber });
  }
  return R.jsxDEV(type, props, key, isStatic, source, self);
}
`,
      }));
    },
  };
}

/** Parses a data-rp-src value into an absolute file path and a 1-based line/column. */
function parseSourceTag(root, value) {
  const m = /^(.*):(\d+):(\d+)$/.exec(value || '');
  if (!m) return undefined;
  return { file: path.resolve(root, m[1]), line: Number(m[2]), column: Number(m[3]) };
}

function buildEntry({ target, extras, reactMajor }) {
  const useClient = reactMajor === null || reactMajor >= 18;
  const lines = [];
  extras.forEach((spec) => lines.push(`import ${JSON.stringify(spec)};`));
  lines.push(
    `import * as __previewModule from ${JSON.stringify(target)};`,
    `import * as React from "react";`,
    useClient
      ? `import { createRoot } from "react-dom/client";`
      : `import * as ReactDOM from "react-dom";`,
    '',
    `const __pick = (m) => {`,
    `  if (m.default !== undefined) return m.default;`,
    `  const named = Object.entries(m).find(([k, v]) => /^[A-Z]/.test(k) && (typeof v === "function" || (v && typeof v === "object" && v.$$typeof)));`,
    `  return named ? named[1] : undefined;`,
    `};`,
    `const __Component = __pick(__previewModule);`,
    '',
    `class __PreviewBoundary extends React.Component {`,
    `  constructor(p) { super(p); this.state = { error: null }; }`,
    `  static getDerivedStateFromError(error) { return { error }; }`,
    `  componentDidCatch(error) { window.__reportPreviewError && window.__reportPreviewError(error); }`,
    `  render() { return this.state.error ? null : this.props.children; }`,
    `}`,
    '',
    `const __container = document.getElementById("root");`,
    `if (__Component === undefined) {`,
    `  window.__reportPreviewError && window.__reportPreviewError(new Error("Plik nie eksportuje komponentu (brak eksportu default ani nazwanego komponentu zaczynającego się wielką literą)."));`,
    `} else {`,
    `  const __el = React.isValidElement(__Component)`,
    `    ? __Component`,
    `    : React.createElement(__PreviewBoundary, null, React.createElement(__Component));`,
    useClient
      ? `  createRoot(__container).render(__el);`
      : `  ReactDOM.render(__el, __container);`,
    `}`,
  );
  return lines.join('\n');
}

/**
 * Bundles a React component file from a project so it can be rendered in a browser.
 * @param {{ root: string, file: string, extraImports?: string[] }} opts
 * @returns {Promise<{ js: string, css: string, warnings: string[], inputs: string[] }>}
 */
async function bundleComponent({ root: rootIn, file, extraImports = [], indexHtml = true }) {
  const root = path.resolve(rootIn);
  const absFile = path.isAbsolute(file) ? file : path.resolve(root, file);
  if (!fs.existsSync(absFile)) {
    const err = new Error(`Nie znaleziono pliku: ${absFile}`);
    err.kind = 'missing-file';
    throw err;
  }

  const reactVersion = packageMajor(root, 'react');
  const reactMajor = packageMajor(root, 'react-dom');
  if (reactVersion === null || reactMajor === null) {
    const missingPkg = reactVersion === null ? 'react' : 'react-dom';
    const err = new Error(
      `W projekcie nie znaleziono pakietu "${missingPkg}" (katalog: ${root}). Uruchom "npm install" w projekcie.`,
    );
    err.kind = 'no-react';
    throw err;
  }

  const index = indexHtml ? readIndexHtmlAssets(root) : { styles: [], scripts: [], missing: [] };
  const extras = [
    ...index.styles.map(toPosix),
    ...extraImports.filter(Boolean).map((s) => resolveExtraImport(root, s)),
  ];
  const contents = buildEntry({
    target: absFile.replace(/\\/g, '/'),
    extras,
    reactMajor,
  });

  const automaticJsx = reactMajor === null || reactMajor >= 17;
  const result = await esbuild.build({
    stdin: {
      contents,
      resolveDir: root,
      sourcefile: '__react_preview_entry.jsx',
      loader: 'jsx',
    },
    absWorkingDir: root,
    bundle: true,
    write: false,
    outdir: path.join(root, '.react-preview-out'), // virtual: write is false
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    ...(automaticJsx
      ? { jsx: 'automatic', jsxDev: true, jsxImportSource: SOURCE_TAG_RUNTIME, plugins: [sourceTagPlugin(root)] }
      : { jsx: 'transform' }),
    loader: ASSET_LOADERS,
    define: {
      'process.env.NODE_ENV': '"development"',
      'import.meta.env': '{"MODE":"development","DEV":true,"PROD":false,"SSR":false,"BASE_URL":"/"}',
    },
    metafile: true,
    logLevel: 'silent',
  });

  let js = '';
  let css = '';
  for (const out of result.outputFiles) {
    if (out.path.endsWith('.js')) js += out.text;
    else if (out.path.endsWith('.css')) css += out.text;
  }

  // Classic <script src> from index.html run as plain scripts (before the bundle), exactly as in
  // the browser, so globals like window.bootstrap keep working.
  const scripts = index.scripts.map((f) => ({ file: f, code: fs.readFileSync(f, 'utf8') }));
  const warnings = result.warnings.map(formatMessage);
  index.missing.forEach((ref) =>
    warnings.push(`${index.htmlFile}: nie znaleziono lokalnego pliku "${ref}" (pominięto w podglądzie)`),
  );

  return {
    js,
    css,
    scripts,
    warnings,
    inputs: [
      ...Object.keys(result.metafile.inputs).map((p) => path.resolve(root, p)),
      ...(index.htmlFile ? [index.htmlFile] : []),
      ...index.scripts,
    ],
  };
}

function formatMessage(msg) {
  const loc = msg.location;
  const where = loc ? `${loc.file}:${loc.line}:${loc.column + 1}\n  ${loc.lineText}\n  ${' '.repeat(loc.column)}^\n` : '';
  return `${where}${msg.text}`;
}

/** Human-readable text for an error thrown by bundleComponent. */
function describeError(err) {
  if (err && Array.isArray(err.errors) && err.errors.length) {
    return err.errors.map(formatMessage).join('\n\n');
  }
  return (err && err.message) || String(err);
}

module.exports = { bundleComponent, describeError, parseSourceTag, SOURCE_ATTR };

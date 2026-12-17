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

/** Turns an entry of `extraImports` into an import specifier for the generated entry file. */
function resolveExtraImport(root, spec) {
  const candidate = path.isAbsolute(spec) ? spec : path.resolve(root, spec);
  if (fs.existsSync(candidate)) {
    return candidate.replace(/\\/g, '/');
  }
  return spec; // bare module name, e.g. bootstrap/dist/css/bootstrap.min.css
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
async function bundleComponent({ root, file, extraImports = [] }) {
  const absFile = path.isAbsolute(file) ? file : path.resolve(root, file);
  if (!fs.existsSync(absFile)) {
    const err = new Error(`Nie znaleziono pliku: ${absFile}`);
    err.kind = 'missing-file';
    throw err;
  }

  const reactMajor = packageMajor(root, 'react-dom');
  if (packageMajor(root, 'react') === null) {
    const err = new Error(
      `W projekcie nie znaleziono pakietu "react" (katalog: ${root}). Uruchom "npm install" w projekcie.`,
    );
    err.kind = 'no-react';
    throw err;
  }

  const extras = extraImports.filter(Boolean).map((s) => resolveExtraImport(root, s));
  const contents = buildEntry({
    target: absFile.replace(/\\/g, '/'),
    extras,
    reactMajor,
  });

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
    jsx: reactMajor !== null && reactMajor < 17 ? 'transform' : 'automatic',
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

  return {
    js,
    css,
    warnings: result.warnings.map(formatMessage),
    inputs: Object.keys(result.metafile.inputs).map((p) => path.resolve(root, p)),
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

module.exports = { bundleComponent, describeError };

'use strict';

// Import statements from the toolbox (e.g. import "bootstrap/dist/css/bootstrap.css";).
// They go to the file's import block (deduplicated, in the file's quote/semicolon style). When the npm package
// is not installed, the same file is copied from the extension's bundled copy (offline) and imported by a
// relative path, so the project still builds without `npm install`.

const fs = require('fs');
const path = require('path');
const { parseSource } = require('./inserter');

const VENDOR = path.join(__dirname, '..', 'media', 'vendor');

/** npm package -> where its files live in media/vendor and in the project's local copy. */
const PACKAGES = {
  bootstrap: {
    dir: 'bootstrap',
    sub: (sub) => sub.replace(/^dist\//, ''), // bootstrap/dist/css/x.css -> css/x.css
    bare: 'js/bootstrap.bundle.min.js', // import * as bootstrap from "bootstrap"
  },
  'bootstrap-icons': {
    dir: 'bootstrap-icons',
    sub: (sub) => sub.replace(/^font\//, ''), // bootstrap-icons/font/x.css -> x.css
    withFolder: 'fonts', // the CSS references ./fonts/*
  },
};

function splitSpec(spec) {
  const parts = spec.split('/');
  const pkg = parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  return { pkg, sub: spec.slice(pkg.length + 1) };
}

/** True when `spec` resolves from `fromDir` through node_modules (package installed and file present). */
function isInstalled(fromDir, spec) {
  const { pkg, sub } = splitSpec(spec);
  try {
    const pkgJson = require.resolve(`${pkg}/package.json`, { paths: [fromDir] });
    return !sub || fs.existsSync(path.join(path.dirname(pkgJson), sub));
  } catch {
    return false;
  }
}

/** Bundled copy of `spec`: { file, extraFiles, target(root) } or undefined. */
function bundledCopy(spec) {
  const { pkg, sub } = splitSpec(spec);
  const info = PACKAGES[pkg];
  if (!info) return undefined;
  const rel = sub ? info.sub(sub) : info.bare;
  if (!rel) return undefined;
  const file = path.join(VENDOR, info.dir, rel);
  if (!fs.existsSync(file)) return undefined;
  const extra = [];
  if (info.withFolder && /\.css$/.test(rel)) {
    const folder = path.join(VENDOR, info.dir, path.dirname(rel), info.withFolder);
    if (fs.existsSync(folder)) {
      for (const f of fs.readdirSync(folder)) extra.push(path.join(path.dirname(rel), info.withFolder, f));
    }
  }
  const license = path.join(VENDOR, info.dir, 'LICENSE');
  return { pkgDir: info.dir, rel, file, extra, license: fs.existsSync(license) ? license : undefined };
}

function relImport(fromFile, target) {
  let rel = path.relative(path.dirname(fromFile), target).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
}

/** Quote, semicolon and line-ending style of a source file. */
function codeStyle(text) {
  // existing imports decide; JSX attributes (className="…") must not outvote them
  const importQuotes = [...text.matchAll(/^[ \t]*import\b[^'"\n]*(['"])/gm)].map((m) => m[1]);
  let quote;
  if (importQuotes.length) {
    const singles = importQuotes.filter((q) => q === "'").length;
    quote = singles * 2 >= importQuotes.length ? "'" : '"';
  } else {
    const singles = (text.match(/'/g) || []).length;
    const doubles = (text.match(/"/g) || []).length;
    quote = singles > doubles ? "'" : '"';
  }
  return {
    quote,
    semi: !text.trim() || /;[ \t]*\r?$/m.test(text) ? ';' : '',
    eol: text.includes('\r\n') ? '\r\n' : '\n',
  };
}

function importStatement(spec, clause, style) {
  const q = style.quote;
  return clause ? `import ${clause} from ${q}${spec}${q}${style.semi}` : `import ${q}${spec}${q}${style.semi}`;
}

/** Import sources already in the file, plus the end offset of the last top-level import. */
function scanImports(text, fileName) {
  try {
    const ast = parseSource(text, fileName);
    const imports = ast.program.body.filter((n) => n.type === 'ImportDeclaration');
    const directives = ast.program.directives || [];
    return {
      sources: imports.map((n) => n.source.value),
      lastEnd: imports.length ? imports[imports.length - 1].end : undefined,
      directiveEnd: directives.length ? directives[directives.length - 1].end : undefined,
    };
  } catch {
    // unparsable file: fall back to line scanning
    const sources = [];
    let lastEnd;
    const re = /^import\b[^\n]*?['"]([^'"]+)['"][^\n]*$/gm;
    let m;
    while ((m = re.exec(text))) {
      sources.push(m[1]);
      lastEnd = m.index + m[0].replace(/\r$/, '').length;
    }
    return { sources, lastEnd, directiveEnd: undefined };
  }
}

/**
 * Plans inserting the import of a toolbox item into a file.
 * @param {{ text: string, fileName: string, root: string, spec: string, clause?: string }} opts
 *   spec: module as written for npm, e.g. "bootstrap/dist/css/bootstrap.css"; clause: e.g. "* as bootstrap"
 * @returns {{ already: boolean, spec: string, statement?: string, local: boolean, unresolved: boolean,
 *             copies: {from: string, to: string}[], insert?: {offset: number, text: string} }}
 */
function planImport({ text, fileName, root, spec, clause }) {
  const fromDir = path.dirname(fileName);
  let finalSpec = spec;
  let copies = [];
  let local = false;
  let unresolved = false;

  if (!isInstalled(fromDir, spec) && !isInstalled(root, spec)) {
    const copy = bundledCopy(spec);
    if (copy) {
      const base = fs.existsSync(path.join(root, 'src')) ? path.join(root, 'src', 'assets') : path.join(root, 'assets');
      const destDir = path.join(base, copy.pkgDir);
      const target = path.join(destDir, copy.rel);
      copies = [{ from: copy.file, to: target }, ...copy.extra.map((r) => ({ from: path.join(VENDOR, copy.pkgDir, r), to: path.join(destDir, r) }))];
      if (copy.license) copies.push({ from: copy.license, to: path.join(destDir, 'LICENSE') });
      finalSpec = relImport(fileName, target);
      local = true;
    } else {
      unresolved = true;
    }
  }

  const scan = scanImports(text, fileName);
  const norm = (s) => s.replace(/\\/g, '/');
  if (scan.sources.some((s) => norm(s) === norm(finalSpec) || norm(s) === norm(spec))) {
    return { already: true, spec: finalSpec, local, unresolved, copies: [] };
  }

  const style = codeStyle(text);
  const statement = importStatement(finalSpec, clause, style);
  let insert;
  if (scan.lastEnd !== undefined) {
    insert = { offset: scan.lastEnd, text: style.eol + statement };
  } else if (scan.directiveEnd !== undefined) {
    insert = { offset: scan.directiveEnd, text: style.eol + statement };
  } else {
    insert = { offset: 0, text: statement + style.eol + (text.startsWith('\n') || text.startsWith('\r\n') || !text ? '' : style.eol) };
  }
  return { already: false, spec: finalSpec, statement, local, unresolved, copies, insert };
}

/** Applies a plan with plain fs (tests); the extension applies it through a WorkspaceEdit. */
function applyImportPlan(fileName, plan) {
  for (const c of plan.copies) {
    fs.mkdirSync(path.dirname(c.to), { recursive: true });
    if (!fs.existsSync(c.to)) fs.copyFileSync(c.from, c.to);
  }
  if (plan.insert) {
    const text = fs.readFileSync(fileName, 'utf8');
    fs.writeFileSync(fileName, text.slice(0, plan.insert.offset) + plan.insert.text + text.slice(plan.insert.offset));
  }
}

/**
 * Plans adding named imports (e.g. useState) from a module (default 'react') to a file:
 * merges them into an existing `import … { … } from 'react'`, adds `{ … }` after a default import
 * (`import React from 'react'`), or adds a new import line after the import block.
 * @returns {{ already: boolean, names: string[], insert?: { offset: number, text: string } }}
 */
function planNamedImports({ text, fileName, names, from = 'react' }) {
  const wanted = [...new Set(names || [])];
  if (!wanted.length) return { already: true, names: [] };
  const style = codeStyle(text);
  let decls = [];
  try {
    decls = parseSource(text, fileName).program.body.filter((n) => n.type === 'ImportDeclaration' && n.importKind !== 'type');
  } catch {
    decls = [];
  }
  const same = decls.filter((d) => d.source.value === from);
  const have = new Set();
  for (const d of same) {
    for (const sp of d.specifiers) {
      if (sp.type === 'ImportSpecifier' && sp.importKind !== 'type') have.add(sp.local.name);
    }
  }
  const missing = wanted.filter((n) => !have.has(n));
  if (!missing.length) return { already: true, names: [] };

  const withNamed = same.find((d) => d.specifiers.some((sp) => sp.type === 'ImportSpecifier'));
  if (withNamed) {
    const last = withNamed.specifiers.filter((sp) => sp.type === 'ImportSpecifier').pop();
    return { already: false, names: missing, insert: { offset: last.end, text: ', ' + missing.join(', ') } };
  }
  const withDefault = same.find((d) => d.specifiers.length === 1 && d.specifiers[0].type === 'ImportDefaultSpecifier');
  if (withDefault) {
    return { already: false, names: missing, insert: { offset: withDefault.specifiers[0].end, text: ', { ' + missing.join(', ') + ' }' } };
  }
  const statement = importStatement(from, '{ ' + missing.join(', ') + ' }', style);
  const scan = scanImports(text, fileName);
  let insert;
  if (scan.lastEnd !== undefined) insert = { offset: scan.lastEnd, text: style.eol + statement };
  else if (scan.directiveEnd !== undefined) insert = { offset: scan.directiveEnd, text: style.eol + statement };
  else insert = { offset: 0, text: statement + style.eol + (text.startsWith('\n') || text.startsWith('\r\n') || !text ? '' : style.eol) };
  return { already: false, names: missing, insert };
}

module.exports = { planNamedImports, planImport, applyImportPlan, codeStyle, isInstalled, bundledCopy, importStatement };

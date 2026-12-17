'use strict';

const { parse } = require('@babel/parser');
const { indentSnippet } = require('./toolbox');

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr',
  'textarea', 'select', // children are not meaningful for these in JSX
]);

function parseSource(text, fileName) {
  const ts = /\.(tsx?|mts|cts)$/i.test(fileName || '');
  return parse(text, {
    sourceType: 'module',
    errorRecovery: true,
    allowReturnOutsideFunction: true,
    plugins: ts ? ['jsx', 'typescript'] : ['jsx'],
  });
}

/** JSXElement whose opening `<` is at 1-based line / column. */
function findElementAt(ast, line, column) {
  let found;
  const stack = [ast];
  while (stack.length && !found) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const n of node) stack.push(n);
      continue;
    }
    if (node.type === 'JSXElement' && node.loc.start.line === line && node.loc.start.column === column - 1) {
      found = node;
      break;
    }
    for (const key in node) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra' || key === 'comments') continue;
      const v = node[key];
      if (v && typeof v === 'object') stack.push(v);
    }
  }
  return found;
}

function lineStartOf(text, offset) {
  return text.lastIndexOf('\n', offset - 1) + 1;
}

function leadingWhitespace(text, offset) {
  const start = lineStartOf(text, offset);
  return /^[ \t]*/.exec(text.slice(start))[0];
}

/** True when only whitespace precedes `offset` on its line. */
function startsLine(text, offset) {
  return /^[ \t]*$/.test(text.slice(lineStartOf(text, offset), offset));
}

function detectIndentUnit(text) {
  if (/^\t/m.test(text)) return '\t';
  const m = text.match(/^( +)\S/m);
  return m && m[1].length <= 8 ? m[1] : '  ';
}

/**
 * Computes the text edit that inserts `snippet` relative to the JSX element at line/column.
 * @param {string} text source of the file
 * @param {{ line: number, column: number }} at 1-based position of the element's `<`
 * @param {'before'|'inside'|'after'} position
 * @param {string} snippet JSX to insert (lines indented relative to its first line)
 * @param {{ fileName?: string, indentUnit?: string }} [opts]
 * @returns {{ start: number, end: number, text: string, position: string }} replace [start, end) with text
 */
function computeInsertion(text, at, position, snippet, opts = {}) {
  const ast = parseSource(text, opts.fileName);
  const el = findElementAt(ast, at.line, at.column);
  if (!el) {
    const err = new Error(`Nie znaleziono elementu JSX w ${opts.fileName || 'pliku'}:${at.line}:${at.column}. Zapisz plik i odśwież podgląd.`);
    err.kind = 'not-found';
    throw err;
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const unit = opts.indentUnit || detectIndentUnit(text);
  const indent = leadingWhitespace(text, el.start);
  const opening = el.openingElement;
  const tagName = text.slice(opening.name.start, opening.name.end);
  const isVoid = VOID_TAGS.has(tagName.toLowerCase());

  if (position === 'inside' && isVoid) position = 'after';

  if (position === 'before') {
    const own = startsLine(text, el.start);
    const body = indentSnippet(snippet, indent).replace(/\n/g, eol);
    return { start: el.start, end: el.start, text: own ? body + eol + indent : body, position };
  }

  if (position === 'after') {
    const own = startsLine(text, el.start);
    const body = indentSnippet(snippet, indent).replace(/\n/g, eol);
    return { start: el.end, end: el.end, text: own ? eol + indent + body : body, position };
  }

  // inside: append as the last child
  const childIndent = indent + unit;
  const body = indentSnippet(snippet, childIndent).replace(/\n/g, eol);

  if (opening.selfClosing) {
    const openText = text.slice(opening.start, opening.end);
    const slash = opening.start + openText.lastIndexOf('/');
    // keep the attributes, drop whitespace before "/>"
    let start = slash;
    while (start > opening.start && /[ \t]/.test(text[start - 1])) start--;
    return {
      start,
      end: opening.end,
      text: `>${eol}${childIndent}${body}${eol}${indent}</${tagName}>`,
      position,
    };
  }

  const closing = el.closingElement;
  if (startsLine(text, closing.start)) {
    // "    </div>" -> insert a new line above the closing tag
    const closingIndent = leadingWhitespace(text, closing.start);
    const lineStart = lineStartOf(text, closing.start);
    // last child line: childIndent relative to the closing tag's own indentation
    const childIndentHere = closingIndent + unit;
    const bodyHere = indentSnippet(snippet, childIndentHere).replace(/\n/g, eol);
    return { start: lineStart, end: lineStart, text: `${childIndentHere}${bodyHere}${eol}`, position };
  }
  // "<p>Text</p>" -> "<p>Text\n  <snippet />\n</p>"
  return { start: closing.start, end: closing.start, text: `${eol}${childIndent}${body}${eol}${indent}`, position };
}

/** Applies an edit from computeInsertion to a string (used by tests). */
function applyInsertion(text, edit) {
  return text.slice(0, edit.start) + edit.text + text.slice(edit.end);
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Edits a run of class names (the text of a string or a template part) by removing and adding whole tokens.
 * `atStart` / `atEnd`: whether the edges of `value` are edges of the whole class string (a template part next
 * to `${…}` is not, so a token touching that edge is not a whole class name).
 */
function editClassText(value, remove, add, atStart = true, atEnd = true) {
  let out = value;
  for (const cls of remove) {
    const re = new RegExp(`(${atStart ? '^|' : ''}\\s)${escapeRe(cls)}(?=\\s${atEnd ? '|$' : ''})`, 'g');
    out = out.replace(re, (m, pre) => (pre && /\s/.test(pre) ? pre : ''));
  }
  out = out.replace(/[ \t]{2,}/g, ' ');
  if (atStart) out = out.replace(/^[ \t]+/, '');
  if (atEnd) out = out.replace(/[ \t]+$/, '');
  const present = new Set(out.split(/\s+/).filter(Boolean));
  const extra = add.filter((c) => !present.has(c));
  if (extra.length) {
    const sep = (out && !/\s$/.test(out)) || (!out && !atStart) ? ' ' : '';
    if (atEnd) out = out + sep + extra.join(' ');
    else out = extra.join(' ') + ' ' + out;
  }
  return out;
}

/**
 * Computes the text edit that adds and removes class names in the className (or class) attribute of the JSX
 * element at line/column. Works with className="…", className={'…'} and className={`… ${x} …`}; other
 * expressions (cx(...), variables) are refused with an error, because the classes are not written in the file.
 * @param {string} text source of the file
 * @param {{ line: number, column: number }} at 1-based position of the element's `<`
 * @param {{ add?: string[], remove?: string[] }} change
 * @returns {{ start: number, end: number, text: string }} replace [start, end) with text
 */
function computeClassEdit(text, at, change, opts = {}) {
  const add = (change.add || []).filter((c) => /^[\w-]+$/.test(c));
  const remove = (change.remove || []).filter((c) => /^[\w-]+$/.test(c));
  const ast = parseSource(text, opts.fileName);
  const el = findElementAt(ast, at.line, at.column);
  if (!el) {
    const err = new Error(`Nie znaleziono elementu JSX w ${opts.fileName || 'pliku'}:${at.line}:${at.column}. Zapisz plik i odśwież podgląd.`);
    err.kind = 'not-found';
    throw err;
  }
  const opening = el.openingElement;
  const attr = opening.attributes.find(
    (a) => a.type === 'JSXAttribute' && a.name && (a.name.name === 'className' || a.name.name === 'class')
  );
  if (!attr) {
    if (!add.length) return { start: opening.name.end, end: opening.name.end, text: '' };
    return { start: opening.name.end, end: opening.name.end, text: ` className="${add.join(' ')}"` };
  }
  let v = attr.value;
  if (!v) {
    return { start: attr.end, end: attr.end, text: add.length ? `="${add.join(' ')}"` : '' };
  }
  if (v.type === 'JSXExpressionContainer') v = v.expression;
  if (v.type === 'StringLiteral') {
    const quote = text[v.start];
    const value = editClassText(v.value, remove, add);
    const escaped = quote === '"' || quote === "'" ? value.replace(new RegExp(quote, 'g'), '') : value;
    return { start: v.start + 1, end: v.end - 1, text: escaped };
  }
  if (v.type === 'TemplateLiteral') {
    // edit the static parts; new classes go to the end of the last part (or the start of the first one)
    const quasis = v.quasis;
    const edits = quasis.map((q, i) => {
      const raw = text.slice(q.start, q.end);
      const last = i === quasis.length - 1;
      const value = editClassText(raw, remove, last ? add : [], i === 0, last);
      return { start: q.start, end: q.end, text: value };
    });
    // one replacement covering the whole template, so the result is a single edit
    let out = '';
    let pos = quasis[0].start;
    for (const e of edits) {
      out += text.slice(pos, e.start) + e.text;
      pos = e.end;
    }
    return { start: quasis[0].start, end: pos, text: out };
  }
  const err = new Error('Klasy tego elementu są wyliczane w kodzie (className jest wyrażeniem). Zmień je ręcznie w pliku.');
  err.kind = 'expression';
  throw err;
}

module.exports = { computeClassEdit, editClassText, computeInsertion, applyInsertion, findElementAt, parseSource, VOID_TAGS };

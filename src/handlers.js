'use strict';
// Wires Bootstrap toolbox JSX to the component it is inserted into: buttons get onClick handlers,
// inputs / textareas / selects / checkboxes get useState + onChange, forms with a submit button get
// onSubmit. The declarations go into the enclosing top-level component, right above the statement
// that receives the JSX (usually `return`). Pure string/AST work, testable without VS Code.

const { parseSource } = require('./inserter');

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Top-level function (component) whose block body contains `offset`, and the body statement holding it. */
function findComponentStatement(ast, offset) {
  const inside = (n) => n && n.start <= offset && offset <= n.end;
  const fnOf = (node) => {
    if (!node) return undefined;
    if (node.type === 'FunctionDeclaration') return node;
    if (node.type === 'ExportDefaultDeclaration' || node.type === 'ExportNamedDeclaration') return fnOf(node.declaration);
    if (node.type === 'VariableDeclaration') {
      for (const d of node.declarations) {
        const init = d.init && d.init.type === 'CallExpression' ? d.init.arguments[0] : d.init; // memo(() => …)
        if (init && (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression') && inside(init)) return init;
      }
    }
    if (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') return node;
    return undefined;
  };
  for (const stmt of ast.program.body) {
    if (!inside(stmt)) continue;
    const fn = fnOf(stmt);
    if (!fn || !fn.body || fn.body.type !== 'BlockStatement' || !inside(fn.body)) return undefined;
    const target = fn.body.body.find(inside);
    return target ? { fn, statement: target } : undefined;
  }
  return undefined;
}

function identifiers(ast) {
  const names = new Set();
  const stack = [ast.program];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const n of node) stack.push(n);
      continue;
    }
    if (node.type === 'Identifier') names.add(node.name);
    for (const key in node) {
      if (key === 'loc' || key === 'extra' || key === 'comments' || key === 'leadingComments' || key === 'trailingComments') continue;
      const v = node[key];
      if (v && typeof v === 'object') stack.push(v);
    }
  }
  return names;
}

function attr(tag, name) {
  const m = new RegExp(`\\s${name}=(?:"([^"]*)"|\\{([^}]*)\\})`).exec(tag);
  return m ? (m[1] !== undefined ? m[1] : m[2]) : undefined;
}

/** Adds ` extra` before the end of an opening tag (`>` or `/>`). */
function addAttrs(tag, extra) {
  const selfClosing = /\/>$/.test(tag);
  const head = tag.replace(/\s*\/?>$/, '');
  return `${head} ${extra}${selfClosing ? ' />' : '>'}`;
}

const STATE_BASE = { email: 'email', password: 'password', number: 'number', search: 'search', tel: 'phone', url: 'url', date: 'date' };

/**
 * @param {string} jsx JSX of a toolbox item (unique ids already filled in)
 * @param {{ text: string, offset: number, fileName?: string, indentUnit?: string }} target
 *   file text and the offset where the JSX goes
 * @returns {{ jsx: string, decl?: { offset: number, text: string }, imports: string[] }}
 *   unchanged JSX (no decl) when there is nothing to wire or no enclosing component with a block body
 */
function wireHandlers(jsx, target) {
  const unchanged = { jsx, imports: [] };
  if (!/<(button|input|textarea|select|form)\b/.test(jsx)) return unchanged;
  let ast;
  try {
    ast = parseSource(target.text, target.fileName);
  } catch {
    return unchanged;
  }
  const where = findComponentStatement(ast, target.offset);
  if (!where) return unchanged;

  const taken = identifiers(ast); // real identifiers only, not words in strings / class names
  const unique = (base) => {
    let name = base;
    for (let i = 2; taken.has(name) || taken.has(`set${cap(name)}`) || taken.has(`handle${cap(name)}`); i++) name = `${base}${i}`;
    taken.add(name);
    return name;
  };

  const states = []; // { name, initial }
  const handlers = []; // { name, params, body: string[] }
  const hasSubmit = /<button\b[^>]*type="submit"/.test(jsx);
  let formHandler;
  let out = jsx.replace(/<(button|input|textarea|select|form)\b[^>]*>/g, (tag, name) => {
    if (/\son[A-Z]\w*=/.test(tag)) return tag; // already wired
    if (name === 'form') {
      if (!hasSubmit) return tag;
      formHandler = { name: `handle${cap(unique('submit'))}`, params: '(e)', body: null };
      handlers.push(formHandler);
      return addAttrs(tag, `onSubmit={${formHandler.name}}`);
    }
    if (name === 'button') {
      if (/\sdata-bs-(toggle|dismiss)=/.test(tag) || attr(tag, 'type') === 'submit') return tag; // Bootstrap JS / form submit
      const h = { name: `handle${cap(unique('click'))}`, params: '()', body: null };
      handlers.push(h);
      h.tag = tag;
      return addAttrs(tag, `onClick={${h.name}}`);
    }
    const type = (attr(tag, 'type') || (name === 'input' ? 'text' : name)).toLowerCase();
    if (type === 'checkbox' || type === 'radio') {
      const v = unique(attr(tag, 'role') === 'switch' ? 'enabled' : 'checked');
      states.push({ name: v, initial: 'false' });
      return addAttrs(tag, `checked={${v}} onChange={(e) => set${cap(v)}(e.target.checked)}`);
    }
    if (/^(button|submit|reset|file|hidden|image)$/.test(type)) return tag;
    const base = name === 'select' ? 'selected' : name === 'textarea' ? 'message' : STATE_BASE[type] || 'text';
    const v = unique(base);
    states.push({ name: v, initial: "''" });
    const clean = name === 'select' ? tag.replace(/\sdefaultValue=(?:"[^"]*"|\{[^}]*\})/, '') : tag;
    return addAttrs(clean, `value={${v}} onChange={(e) => set${cap(v)}(e.target.value)}`);
  });

  // button labels for the console.log in click handlers
  for (const h of handlers) {
    if (!h.tag) continue;
    const at = out.indexOf(`onClick={${h.name}}`);
    const label = at >= 0 ? (/>([^<]*)</.exec(out.slice(at)) || [])[1] : undefined;
    h.body = [`console.log('Kliknięto: ${(label || 'przycisk').trim().replace(/'/g, "\\'") || 'przycisk'}');`];
  }
  if (formHandler) {
    formHandler.body = ['e.preventDefault();', states.length ? `console.log({ ${states.map((s) => s.name).join(', ')} });` : "console.log('Wysłano formularz');"];
  }
  if (!states.length && !handlers.length) return unchanged;

  const text = target.text;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lineStart = text.lastIndexOf('\n', where.statement.start - 1) + 1;
  const indent = /^[ \t]*/.exec(text.slice(lineStart))[0];
  const unit = target.indentUnit || (/^\t/m.test(text) ? '\t' : '  ');
  const lines = [];
  for (const s of states) lines.push(`const [${s.name}, set${cap(s.name)}] = useState(${s.initial});`);
  for (const h of handlers) {
    lines.push(`const ${h.name} = ${h.params} => {`);
    for (const b of h.body) lines.push(unit + b);
    lines.push('};');
  }
  const declText = lines.map((l) => indent + l).join(eol) + eol + eol;
  return { jsx: out, decl: { offset: lineStart, text: declText }, imports: states.length ? ['useState'] : [] };
}

module.exports = { wireHandlers, findComponentStatement };

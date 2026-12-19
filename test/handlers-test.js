'use strict';
// Bootstrap toolbox items wired to the component: onClick / onChange + useState / onSubmit.
// Usage: node test/handlers-test.js
const assert = require('assert');
const esbuild = require('esbuild');
const toolbox = require('../src/toolbox');
const { wireHandlers } = require('../src/handlers');
const { planNamedImports } = require('../src/imports');

let n = 0;
function ok(name) {
  n++;
  console.log('OK  ' + name);
}

/** Applies a wiring result like the extension does (all offsets refer to the original text). */
function apply(text, offset, jsx, wired) {
  const edits = [{ at: offset, text: wired.decl ? wired.jsx : jsx }];
  if (wired.decl) edits.push({ at: wired.decl.offset, text: wired.decl.text });
  if (wired.imports.length) {
    const plan = planNamedImports({ text, fileName: 'App.jsx', names: wired.imports });
    if (!plan.already) edits.push({ at: plan.insert.offset, text: plan.insert.text });
  }
  edits.sort((a, b) => b.at - a.at);
  for (const e of edits) text = text.slice(0, e.at) + e.text + text.slice(e.at);
  return text;
}

const APP = `import { useState } from "react";

function App() {
  const [text, setText] = useState('');

  return (
    <>
      <h1>Hej</h1>
    </>
  );
}

export default App;
`;
const at = APP.indexOf('<h1>');

// ---- every toolbox item: result compiles, each handler / state used is declared ----------------------
for (const item of toolbox.ITEMS.filter((i) => i.jsx)) {
  const jsx = toolbox.itemJsx(item.id);
  const wired = wireHandlers(jsx, { text: APP, offset: at, fileName: 'App.jsx' });
  const out = apply(APP, at, jsx, wired);
  try {
    esbuild.transformSync(out, { loader: 'jsx', jsx: 'automatic' });
  } catch (e) {
    assert.fail(`${item.id}: nie kompiluje się\n${out}\n${e.message}`);
  }
  for (const m of wired.jsx.matchAll(/\{(handle\w+|set\w+)\b/g)) {
    assert.ok(new RegExp(`const (\\[\\w+, )?${m[1]}\\b`).test(out), `${item.id}: brak deklaracji ${m[1]}\n${out}`);
  }
}
ok('wszystkie elementy przybornika: kod się kompiluje, funkcje i stan są zadeklarowane');

// ---- button: onClick + handler above return ------------------------------------------------------------
{
  const jsx = toolbox.itemJsx('btn-primary');
  const w = wireHandlers(jsx, { text: APP, offset: at, fileName: 'App.jsx' });
  assert.ok(w.jsx.includes('onClick={handleClick}'), w.jsx);
  const out = apply(APP, at, jsx, w);
  assert.ok(/const handleClick = \(\) => \{\n {4}console\.log\('Kliknięto: Przycisk'\);\n {2}\};\n\n {2}return \(/.test(out), out);
  assert.deepStrictEqual(w.imports, []);
  ok('przycisk: onClick={handleClick} i funkcja nad return');
}

// ---- input: name taken -> text2, useState import kept single -------------------------------------------
{
  const jsx = toolbox.itemJsx('input');
  const w = wireHandlers(jsx, { text: APP, offset: at, fileName: 'App.jsx' });
  assert.ok(w.jsx.includes('value={text2} onChange={(e) => setText2(e.target.value)}'), w.jsx);
  const out = apply(APP, at, jsx, w);
  assert.ok(out.includes("const [text2, setText2] = useState('');"), out);
  assert.strictEqual(out.match(/import \{ useState \}/g).length, 1, out);
  ok('pole tekstowe: value + onChange, unikalna nazwa stanu (text2), jeden import useState');
}

// ---- login form: onSubmit, states for email and password, submit button untouched ----------------------
{
  const jsx = toolbox.itemJsx('login-form');
  const noImport = APP.replace('import { useState } from "react";\n\n', '');
  const pos = noImport.indexOf('<h1>');
  const w = wireHandlers(jsx, { text: noImport, offset: pos, fileName: 'App.jsx' });
  assert.ok(w.jsx.startsWith('<form onSubmit={handleSubmit}>'), w.jsx);
  assert.ok(w.jsx.includes('<button type="submit" className="btn btn-primary">Zaloguj</button>'), w.jsx);
  const out = apply(noImport, pos, jsx, w);
  assert.ok(out.startsWith("import { useState } from 'react';\n"), out);
  assert.ok(out.includes('e.preventDefault();') && out.includes('console.log({ email, password });'), out);
  ok('formularz: onSubmit z preventDefault, stan email/password, dopisany import useState');
}

// ---- checkbox / select ----------------------------------------------------------------------------------
{
  const w1 = wireHandlers(toolbox.itemJsx('checkbox'), { text: APP, offset: at, fileName: 'App.jsx' });
  assert.ok(w1.jsx.includes('checked={checked} onChange={(e) => setChecked(e.target.checked)}') && w1.decl.text.includes('useState(false)'), w1.jsx);
  const w2 = wireHandlers(toolbox.itemJsx('select'), { text: APP, offset: at, fileName: 'App.jsx' });
  assert.ok(!w2.jsx.includes('defaultValue') && w2.jsx.includes('value={selected}'), w2.jsx);
  ok('checkbox: checked + e.target.checked; select: value zamiast defaultValue');
}

// ---- Bootstrap JS buttons and non-interactive items stay as they are -----------------------------------
{
  for (const id of ['alert-dismissible', 'accordion', 'dropdown', 'navbar', 'alert', 'badge']) {
    if (!toolbox.getItem(id)) continue;
    const jsx = toolbox.itemJsx(id);
    const w = wireHandlers(jsx, { text: APP, offset: at, fileName: 'App.jsx' });
    assert.ok(!/onClick=\{handle/.test(w.jsx) || !/data-bs-/.test(jsx), `${id}\n${w.jsx}`);
  }
  ok('przyciski Bootstrap JS (data-bs-toggle / dismiss) bez onClick');
}

// ---- no component with a block body -> unchanged ---------------------------------------------------------
{
  const jsx = toolbox.itemJsx('btn-primary');
  const arrow = 'const App = () => (\n  <div>\n  </div>\n);\n';
  assert.deepStrictEqual(wireHandlers(jsx, { text: arrow, offset: arrow.indexOf('</div>'), fileName: 'App.jsx' }), { jsx, imports: [] });
  const top = '<div />;\n';
  assert.deepStrictEqual(wireHandlers(jsx, { text: top, offset: 0, fileName: 'App.jsx' }), { jsx, imports: [] });
  // inside a .map callback the declarations go into the component, not the callback
  const map = 'export default function List() {\n  return (\n    <ul>{[1].map((i) => {\n      return <li key={i}></li>;\n    })}</ul>\n  );\n}\n';
  const w = wireHandlers(jsx, { text: map, offset: map.indexOf('</li>'), fileName: 'List.jsx' });
  assert.strictEqual(w.decl.offset, map.indexOf('  return ('), JSON.stringify(w.decl));
  ok('bez komponentu z ciałem { } wstawia sam JSX; w .map() deklaracje trafiają do komponentu');
}

// ---- CRLF + tabs ---------------------------------------------------------------------------------------------
{
  const crlf = APP.replace(/\n/g, '\r\n').replace(/^ {2}/gm, '\t');
  const pos = crlf.indexOf('<h1>');
  const w = wireHandlers(toolbox.itemJsx('btn-primary'), { text: crlf, offset: pos, fileName: 'App.jsx' });
  assert.ok(w.decl.text === "\tconst handleClick = () => {\r\n\t\tconsole.log('Kliknięto: Przycisk');\r\n\t};\r\n\r\n", JSON.stringify(w.decl.text));
  ok('CRLF i tabulatory w deklaracjach');
}

console.log(`\n${n} testów OK`);

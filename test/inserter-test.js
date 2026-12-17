'use strict';
// Unit tests for inserting toolbox JSX into source files.  Usage: node test/inserter-test.js
const assert = require('assert');
const esbuild = require('esbuild');
const { computeInsertion, applyInsertion } = require('../src/inserter');
const { ITEMS, itemJsx } = require('../src/toolbox');

const BTN = '<button type="button" className="btn btn-primary">Przycisk</button>';
const CARD = '<div className="card">\n  <div className="card-body">X</div>\n</div>';

const SRC = [
  'export default function App() {',          // 1
  '  return (',                               // 2
  '    <div className="container">',          // 3
  '      <h1>Tytuł</h1>',                     // 4
  '      <p>Tekst</p>',                       // 5
  '      <input className="form-control" />', // 6
  '      <div className="box" />',            // 7
  '    </div>',                               // 8
  '  );',                                     // 9
  '}',                                        // 10
  '',
].join('\n');

let n = 0;
function check(name, text, at, position, snippet, expected, fileName = 'App.jsx') {
  const edit = computeInsertion(text, at, position, snippet, { fileName });
  const out = applyInsertion(text, edit);
  assert.strictEqual(out, expected, `${name}\n--- got ---\n${out}`);
  // result must still be valid JSX
  esbuild.transformSync(out, { loader: fileName.endsWith('.tsx') ? 'tsx' : 'jsx' });
  n++;
  console.log('OK ', name);
}

const lines = SRC.split('\n');
const withLines = (i, ...newLines) => [...lines.slice(0, i), ...newLines, ...lines.slice(i)].join('\n');

// inside container (closing tag on its own line) -> becomes last child
check('inside: ostatnie dziecko kontenera', SRC, { line: 3, column: 5 }, 'inside', BTN,
  withLines(7, '      ' + BTN));

// multi-line snippet inside, indentation preserved
check('inside: wielowierszowy fragment', SRC, { line: 3, column: 5 }, 'inside', CARD,
  withLines(7, '      <div className="card">', '        <div className="card-body">X</div>', '      </div>'));

// before / after h1
check('before: przed nagłówkiem', SRC, { line: 4, column: 7 }, 'before', BTN, withLines(3, '      ' + BTN));
check('after: za nagłówkiem', SRC, { line: 4, column: 7 }, 'after', BTN, withLines(4, '      ' + BTN));

// inside <p> with inline text -> expands
check('inside: element z tekstem w jednej linii', SRC, { line: 5, column: 7 }, 'inside', BTN,
  [...lines.slice(0, 4), '      <p>Tekst', '        ' + BTN, '      </p>', ...lines.slice(5)].join('\n'));

// inside a void element -> falls back to after
check('inside: input (void) -> za elementem', SRC, { line: 6, column: 7 }, 'inside', BTN, withLines(6, '      ' + BTN));

// inside self-closing div -> opened up
check('inside: samozamykający <div />', SRC, { line: 7, column: 7 }, 'inside', BTN,
  [...lines.slice(0, 6), '      <div className="box">', '        ' + BTN, '      </div>', ...lines.slice(7)].join('\n'));

// before / after root element -> wraps in React fragment so result stays valid JSX
check('before: przed elementem głównym (fragment)', SRC, { line: 3, column: 5 }, 'before', BTN,
  [
    'export default function App() {',
    '  return (',
    '    <>',
    '      ' + BTN,
    '      <div className="container">',
    '        <h1>Tytuł</h1>',
    '        <p>Tekst</p>',
    '        <input className="form-control" />',
    '        <div className="box" />',
    '      </div>',
    '    </>',
    '  );',
    '}',
    '',
  ].join('\n'));

check('after: za elementem głównym (fragment)', SRC, { line: 3, column: 5 }, 'after', BTN,
  [
    'export default function App() {',
    '  return (',
    '    <>',
    '      <div className="container">',
    '        <h1>Tytuł</h1>',
    '        <p>Tekst</p>',
    '        <input className="form-control" />',
    '        <div className="box" />',
    '      </div>',
    '      ' + BTN,
    '    </>',
    '  );',
    '}',
    '',
  ].join('\n'));

// inside standalone void element -> falls back to after and wraps in fragment
check('inside: samodzielny <input /> (void) -> fragment', 'const Solo = () => <input />;\n', { line: 1, column: 20 }, 'inside', BTN,
  'const Solo = () => <>\n  <input />\n  ' + BTN + '\n</>;\n');

// CRLF files keep CRLF
const crlf = SRC.replace(/\n/g, '\r\n');
{
  const edit = computeInsertion(crlf, { line: 3, column: 5 }, 'inside', CARD, { fileName: 'App.jsx' });
  const out = applyInsertion(crlf, edit);
  assert.ok(!/[^\r]\n/.test(out), 'CRLF zachowane');
  n++;
  console.log('OK  CRLF zachowane');
}

// TSX with types
const TSX = 'type P = { a: number };\nexport const X = (p: P) => (\n  <section>\n    <span>{p.a as number}</span>\n  </section>\n);\n';
check('TSX: inside <section>', TSX, { line: 3, column: 3 }, 'inside', BTN,
  'type P = { a: number };\nexport const X = (p: P) => (\n  <section>\n    <span>{p.a as number}</span>\n    ' + BTN + '\n  </section>\n);\n', 'X.tsx');

// tab-indented file uses tabs for the child level
const TABS = 'export const T = () => (\n\t<div>\n\t\t<p>a</p>\n\t</div>\n);\n';
check('wcięcia tabulatorami', TABS, { line: 2, column: 2 }, 'inside', BTN, 'export const T = () => (\n\t<div>\n\t\t<p>a</p>\n\t\t' + BTN + '\n\t</div>\n);\n');

// wrong position -> clear error
assert.throws(() => computeInsertion(SRC, { line: 1, column: 1 }, 'inside', BTN, { fileName: 'App.jsx' }), (e) => e.kind === 'not-found');
n++;
console.log('OK  zła pozycja -> czytelny błąd');

// every toolbox item is valid JSX on its own and inside a container
for (const item of ITEMS.filter((i) => i.jsx)) {
  const jsx = itemJsx(item.id);
  assert.ok(!jsx.includes('$ID'), item.id);
  esbuild.transformSync(`const x = (\n${jsx}\n);`, { loader: 'jsx' });
  const edit = computeInsertion(SRC, { line: 3, column: 5 }, 'inside', jsx, { fileName: 'App.jsx' });
  esbuild.transformSync(applyInsertion(SRC, edit), { loader: 'jsx' });
}
n++;
console.log(`OK  wszystkie ${ITEMS.filter((i) => i.jsx).length} elementy przybornika to poprawny JSX`);

console.log(`\nWszystkie testy wstawiania przeszły (${n}).`);

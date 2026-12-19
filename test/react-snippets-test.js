'use strict';
// Tests for the "Snippety React" list and adding named React imports.  Usage: node test/react-snippets-test.js
const assert = require('assert');
const esbuild = require('esbuild');
const rs = require('../src/reactsnippets');
const { planNamedImports } = require('../src/imports');
const { computeInsertion, applyInsertion } = require('../src/inserter');

let n = 0;
function ok(name) {
  n++;
  console.log('OK  ' + name);
}

// ---- library ----------------------------------------------------------------------------------------
const ids = new Set();
for (const item of rs.ITEMS) {
  assert.ok(!ids.has(item.id), 'powtórzone id ' + item.id);
  ids.add(item.id);
  assert.ok(rs.CATEGORIES.some((c) => c.id === item.category), item.id);
  assert.ok(item.kind === 'jsx' || item.kind === 'code', item.id);
}
assert.ok(rs.CATEGORIES.every((c) => rs.ITEMS.some((i) => i.category === c.id)), 'pusta kategoria');
ok(`${rs.ITEMS.length} snippetów w ${rs.CATEGORIES.length} kategoriach, unikalne id`);

for (const item of rs.ITEMS) {
  const plain = rs.plainBody(item.body);
  assert.ok(!/\$\{?\d/.test(plain), `${item.id}: zostały znaczniki snippetu\n${plain}`);
  const imp = item.imports ? `import { ${item.imports.join(', ')} } from 'react';\n` : '';
  let code;
  if (item.kind === 'jsx') code = `${imp}const x = (<div>\n${plain}\n</div>);`;
  else if (/^(export |function |const \w+ = |const \w+Context)/.test(plain)) code = imp + plain;
  else code = `${imp}function Host() {\n${plain}\nreturn null;\n}`;
  esbuild.transformSync(code, { loader: 'jsx' });
}
ok('każdy snippet po wypełnieniu domyślnymi wartościami to poprawny kod');

// JSX snippets render on their own: no free variables other than globals
const jsxOnly = rs.ITEMS.filter((i) => i.kind === 'jsx');
for (const item of jsxOnly) {
  const plain = rs.plainBody(item.body);
  assert.ok(!/\{\s*(items|warunek|dane)\b/.test(plain), item.id);
}
assert.strictEqual(rs.plainBody('${1:a ${2:b}} $0 \\$x'), 'a b  $x');
assert.ok(rs.isReactId('react:use-state') && !rs.isReactId('alert'));
assert.strictEqual(rs.getItem('react:use-state').label, 'useState');
ok('snippety JSX są samodzielne, plainBody i identyfikatory react:');

// a JSX snippet dropped on the preview goes in like a Bootstrap element
const SRC = 'export default function App() {\n  return (\n    <div className="container">\n      <p>X</p>\n    </div>\n  );\n}\n';
const map = rs.plainBody(rs.getItem('jsx-map').body);
const out = applyInsertion(SRC, computeInsertion(SRC, { line: 3, column: 5 }, 'inside', map, { fileName: 'App.jsx' }));
assert.ok(out.includes("      <ul>\n        {['Pierwszy', 'Drugi', 'Trzeci'].map((element) => ("), out);
esbuild.transformSync(out, { loader: 'jsx' });
ok('snippet JSX upuszczony na podgląd: wcięty i poprawny');

// ---- named imports from 'react' ---------------------------------------------------------------------
function withImports(text, names, fileName = 'App.jsx') {
  const plan = planNamedImports({ text, fileName, names });
  return plan.already ? text : text.slice(0, plan.insert.offset) + plan.insert.text + text.slice(plan.insert.offset);
}
assert.strictEqual(withImports("import { useState } from 'react';\nimport A from './A';\n", ['useState', 'useEffect']),
  "import { useState, useEffect } from 'react';\nimport A from './A';\n");
assert.strictEqual(withImports("import React from 'react'\nx()\n", ['useRef']), "import React, { useRef } from 'react'\nx()\n");
assert.strictEqual(withImports("import './a.css';\n\nexport default 1;\n", ['useState']), "import './a.css';\nimport { useState } from 'react';\n\nexport default 1;\n");
assert.strictEqual(withImports("'use client';\nexport default 1;\n", ['memo']), "'use client';\nimport { memo } from 'react';\nexport default 1;\n");
assert.strictEqual(withImports("import * as React from 'react';\n", ['useId']), "import * as React from 'react';\nimport { useId } from 'react';\n");
assert.strictEqual(withImports("import { useState } from 'react';\n", ['useState']), "import { useState } from 'react';\n");
assert.ok(withImports('export default 1;\n', ['useState']).startsWith('import { useState } from "react";'));
ok('importy z react: dopisanie do { }, do importu domyślnego, nowa linia, "use client", już jest');

const crlf = "import { useState } from 'react';\r\nimport A from './A';\r\n";
assert.strictEqual(withImports("import './a.css';\r\n", ['useState']), "import './a.css';\r\nimport { useState } from 'react';\r\n");
assert.strictEqual(withImports(crlf, ['useMemo']), "import { useState, useMemo } from 'react';\r\nimport A from './A';\r\n");
const ts = "import type { FC } from 'react';\nexport const A: FC = () => null;\n";
assert.strictEqual(withImports(ts, ['useState'], 'A.tsx'), "import type { FC } from 'react';\nimport { useState } from 'react';\nexport const A: FC = () => null;\n");
ok('CRLF zachowane, import type w TS nie jest mieszany z wartościami');

console.log(`\nWszystkie testy snippetów React przeszły (${n}).`);

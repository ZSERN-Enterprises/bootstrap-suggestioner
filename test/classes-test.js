'use strict';
// Tests for the "Klasy" panel: the Bootstrap class catalog and editing className.  Usage: node test/classes-test.js
const assert = require('assert');
const esbuild = require('esbuild');
const bs = require('../src/bsclasses');
const { computeClassEdit, applyInsertion } = require('../src/inserter');

let n = 0;
function ok(name) {
  n++;
  console.log('OK  ' + name);
}

// ---- catalog --------------------------------------------------------------------------------------
const { classes, groups } = bs.catalog();
assert.ok(classes.length > 1500, `za mało klas: ${classes.length}`);
for (const c of ['btn', 'btn-primary', 'mt-3', 'mt-md-3', 'd-flex', 'col-lg-6', 'card-body', 'form-control', 'table-striped', 'shadow-sm']) {
  assert.ok(classes.find((x) => x.name === c), c);
}
ok(`katalog z wbudowanego bootstrap.css: ${classes.length} klas, offline`);

const missing = bs.POPULAR.filter((p) => !classes.find((x) => x.name === p));
assert.deepStrictEqual(missing, [], 'popularne klasy, których nie ma w Bootstrapie 5.3');
const rank = (c) => classes.findIndex((x) => x.name === c);
assert.ok(rank('container') < rank('btn-primary'));
assert.ok(rank('btn-primary') < rank('btn-info'));
assert.ok(rank('mt-3') < rank('mt-md-3'), 'wariant responsywny za klasą bazową');
assert.ok(rank('mt-md-3') < rank('link-offset-3-hover') || rank('link-offset-3-hover') < 0);
assert.ok(rank('d-none') < rank('btn-lg'), 'd-none nie jest zdegradowane przez duplikat w POPULAR');
ok('kolejność: od najczęściej używanych, warianty responsywne dalej');

const names = (tag, cur, type) => bs.classesFor(tag, cur, type).map((c) => c.name);
assert.ok(names('button').includes('btn-primary'));
assert.ok(!names('button').includes('navbar-nav'));
assert.ok(!names('input').includes('btn'), 'pole tekstowe bez klas przycisku');
assert.ok(names('input', [], 'submit').includes('btn'));
assert.ok(names('input').includes('form-control'));
assert.ok(names('input', [], 'checkbox').includes('form-check-input'));
assert.ok(!names('div').includes('form-control'));
assert.ok(names('div').includes('mt-3') && names('span').includes('mt-3'), 'klasy narzędziowe pasują do wszystkiego');
assert.ok(names('section', ['card']).includes('card-body'), 'grupa po obecnej klasie');
assert.ok(groups.every((g) => g.label));
ok('dopasowanie do elementu: button, input (tekst / submit / checkbox), div, obecne klasy');

const fam = bs.familyOf;
assert.strictEqual(fam('btn-primary'), fam('btn-outline-danger'));
assert.notStrictEqual(fam('btn-primary'), fam('btn-lg'));
assert.strictEqual(fam('mt-2'), fam('mt-5'));
assert.notStrictEqual(fam('mt-2'), fam('mt-md-2'));
assert.notStrictEqual(fam('mt-2'), fam('mb-2'));
assert.strictEqual(fam('d-flex'), fam('d-none'));
assert.notStrictEqual(fam('flex-row'), fam('flex-wrap'));
assert.strictEqual(fam('col'), fam('col-6'));
assert.strictEqual(fam('border'), null);
assert.notStrictEqual(fam('spinner-border'), fam('spinner-border-sm'));
assert.strictEqual(fam('spinner-border'), fam('spinner-grow'));
assert.strictEqual(fam('progress-bar-striped'), null);
assert.strictEqual(fam('progress-bar-animated'), null);
assert.notStrictEqual(fam('overflow-x-auto'), fam('overflow-y-hidden'));
assert.strictEqual(fam('pe-auto'), fam('pe-none'));
assert.notStrictEqual(fam('pe-auto'), fam('pe-3'));
assert.notStrictEqual(fam('object-fit-cover'), fam('object-fit-md-cover'));
assert.notStrictEqual(fam('placeholder-glow'), fam('placeholder-sm'));
ok('rodziny klas: btn-primary zastępuje btn-danger, mt-2 zastępuje mt-5, d-flex zastępuje d-none');

const compact = bs.designerCatalog();
assert.strictEqual(compact.classes.length, classes.length);
assert.ok(JSON.stringify(compact).length < 120000);
ok('katalog dla podglądu jest zwarty');

// ---- className edits -------------------------------------------------------------------------------
function edit(src, change, at = { line: 1, column: 1 }) {
  const out = applyInsertion(src, computeClassEdit(src, at, change, { fileName: 'App.jsx' }));
  esbuild.transformSync(/^export /.test(src) ? out : `const x = (${out});`, { loader: 'jsx' });
  return out;
}
assert.strictEqual(edit('<button className="btn btn-primary">x</button>', { add: ['btn-danger'], remove: ['btn-primary'] }),
  '<button className="btn btn-danger">x</button>');
assert.strictEqual(edit("<p className='lead'>x</p>", { add: ['mb-0'] }), "<p className='lead mb-0'>x</p>");
assert.strictEqual(edit('<div>x</div>', { add: ['mt-3'] }), '<div className="mt-3">x</div>');
assert.strictEqual(edit('<input type="text" />', { add: ['form-control'] }), '<input className="form-control" type="text" />');
assert.strictEqual(edit('<p className="">x</p>', { add: ['p-3'] }), '<p className="p-3">x</p>');
assert.strictEqual(edit('<p className="a b c">x</p>', { remove: ['b'] }), '<p className="a c">x</p>');
assert.strictEqual(edit('<p className="mt-3">x</p>', { add: ['mt-3'] }), '<p className="mt-3">x</p>');
assert.strictEqual(edit("<p className={'lead'}>x</p>", { add: ['mb-0'] }), "<p className={'lead mb-0'}>x</p>");
ok('className="…", {\'…\'}, brak atrybutu, duplikat, usuwanie');

assert.strictEqual(edit('<p className={`card ${a} mb-2`}>x</p>', { add: ['p-3'], remove: ['card', 'mb-2'] }), '<p className={`${a} p-3`}>x</p>');
assert.strictEqual(edit('<p className={`btn-${a}`}>x</p>', { remove: ['btn'] }), '<p className={`btn-${a}`}>x</p>');
assert.strictEqual(edit('<p className={`${a} mb-2 ${b}`}>x</p>', { remove: ['mb-2'] }), '<p className={`${a} ${b}`}>x</p>');
assert.strictEqual(edit('<p className={`btn ${a}`}>x</p>', { add: ['btn', 'mt-2'] }), '<p className={`btn ${a} mt-2`}>x</p>');
ok('szablon `…${x}…`: zmienia tylko stałe części');

assert.throws(() => edit('<p className={cx(a)}>x</p>', { add: ['p-3'] }), /wyrażeniem/);
assert.throws(() => edit('<p>x</p>', { add: ['p-3'] }, { line: 5, column: 1 }), /Nie znaleziono/);
ok('className jako wyrażenie / zła pozycja -> czytelny błąd');

const SRC = ['export default function App() {', '  return (', '    <div className="container">', '      <h1 className="h3">T</h1>', '    </div>', '  );', '}', ''].join('\r\n');
const out = edit(SRC, { add: ['text-primary'] }, { line: 4, column: 7 });
assert.ok(out.includes('<h1 className="h3 text-primary">') && out.includes('\r\n') && !/[^\r]\n/.test(out));
ok('element w środku pliku, CRLF zachowane');

console.log(`\nWszystkie testy klas przeszły (${n}).`);

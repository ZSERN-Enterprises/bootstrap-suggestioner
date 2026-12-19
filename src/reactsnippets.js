'use strict';

/**
 * React snippets for the "Snippety React" list (a separate tree from the Bootstrap toolbox).
 * `body` uses VS Code snippet syntax (${1:name} placeholders, $0 = final cursor); plainBody() turns it into
 * plain code with the defaults filled in. Bodies avoid JS template literals, so no `${` needs escaping.
 * `kind`: 'jsx' = goes inside JSX and works on its own (can be dropped on the preview in design mode),
 *         'code' = statements or declarations (component, hook call, handler…), only for the editor.
 * `imports`: named imports from 'react' added to the file's import block.
 */
const CATEGORIES = [
  { id: 'components', label: 'Komponenty', icon: 'symbol-class' },
  { id: 'hooks', label: 'Hooki', icon: 'symbol-event' },
  { id: 'jsx', label: 'JSX i renderowanie', icon: 'code' },
  { id: 'events', label: 'Zdarzenia i formularze', icon: 'symbol-method' },
  { id: 'data', label: 'Dane i kontekst', icon: 'database' },
];

const ITEMS = [
  // ---- Komponenty
  {
    id: 'component',
    category: 'components',
    label: 'Komponent funkcyjny',
    kind: 'code',
    body: `export default function \${1:Komponent}() {
  return (
    <div>
      $0
    </div>
  );
}`,
  },
  {
    id: 'component-props',
    category: 'components',
    label: 'Komponent z propsami',
    kind: 'code',
    body: `function \${1:Karta}({ \${2:tytul}, children }) {
  return (
    <section>
      <h2>{\${2:tytul}}</h2>
      {children}
    </section>
  );
}`,
  },
  {
    id: 'component-arrow',
    category: 'components',
    label: 'Komponent strzałkowy',
    kind: 'code',
    body: `const \${1:Komponent} = () => {
  return <div>$0</div>;
};

export default \${1:Komponent};`,
  },
  {
    id: 'component-memo',
    category: 'components',
    label: 'Komponent z memo',
    kind: 'code',
    imports: ['memo'],
    body: `const \${1:Komponent} = memo(function \${1:Komponent}({ \${2:wartosc} }) {
  return <div>{\${2:wartosc}}</div>;
});`,
  },
  {
    id: 'component-forwardref',
    category: 'components',
    label: 'Komponent z forwardRef',
    kind: 'code',
    imports: ['forwardRef'],
    body: `const \${1:Pole} = forwardRef(function \${1:Pole}(props, ref) {
  return <input ref={ref} {...props} />;
});`,
  },
  {
    id: 'component-children',
    category: 'components',
    label: 'Komponent opakowujący (children)',
    kind: 'code',
    body: `function \${1:Ramka}({ children }) {
  return <div className="\${2:border rounded p-3}">{children}</div>;
}`,
  },

  // ---- Hooki
  {
    id: 'use-state',
    category: 'hooks',
    label: 'useState',
    kind: 'code',
    imports: ['useState'],
    body: 'const [${1:wartosc}, set${2:Wartosc}] = useState(${3:0});',
  },
  {
    id: 'use-effect',
    category: 'hooks',
    label: 'useEffect',
    kind: 'code',
    imports: ['useEffect'],
    body: `useEffect(() => {
  $0
}, [\${1}]);`,
  },
  {
    id: 'use-effect-cleanup',
    category: 'hooks',
    label: 'useEffect z czyszczeniem',
    kind: 'code',
    imports: ['useEffect'],
    body: `useEffect(() => {
  const id = setInterval(() => {
    $0
  }, \${1:1000});
  return () => clearInterval(id);
}, []);`,
  },
  {
    id: 'use-ref',
    category: 'hooks',
    label: 'useRef',
    kind: 'code',
    imports: ['useRef'],
    body: 'const ${1:ref} = useRef(${2:null});',
  },
  {
    id: 'use-memo',
    category: 'hooks',
    label: 'useMemo',
    kind: 'code',
    imports: ['useMemo'],
    body: `const \${1:wynik} = useMemo(() => {
  return \${2:obliczenia};
}, [\${3}]);`,
  },
  {
    id: 'use-callback',
    category: 'hooks',
    label: 'useCallback',
    kind: 'code',
    imports: ['useCallback'],
    body: `const \${1:handleClick} = useCallback(() => {
  $0
}, [\${2}]);`,
  },
  {
    id: 'use-reducer',
    category: 'hooks',
    label: 'useReducer z reducerem',
    kind: 'code',
    imports: ['useReducer'],
    body: `function \${1:reducer}(state, action) {
  switch (action.type) {
    case '\${2:zwieksz}':
      return { ...state, licznik: state.licznik + 1 };
    default:
      return state;
  }
}

const [state, dispatch] = useReducer(\${1:reducer}, { licznik: 0 });`,
  },
  {
    id: 'use-context',
    category: 'hooks',
    label: 'useContext',
    kind: 'code',
    imports: ['useContext'],
    body: 'const ${1:wartosc} = useContext(${2:MojKontekst});',
  },
  {
    id: 'use-id',
    category: 'hooks',
    label: 'useId (id pola formularza)',
    kind: 'code',
    imports: ['useId'],
    body: 'const ${1:id} = useId();',
  },
  {
    id: 'custom-hook',
    category: 'hooks',
    label: 'Własny hook',
    kind: 'code',
    imports: ['useState'],
    body: `function use\${1:Przelacznik}(\${2:poczatkowa} = false) {
  const [wartosc, setWartosc] = useState(\${2:poczatkowa});
  const przelacz = () => setWartosc((v) => !v);
  return [wartosc, przelacz];
}`,
  },

  // ---- JSX (self-contained: they render without any extra variables)
  {
    id: 'jsx-map',
    category: 'jsx',
    label: 'Lista z map()',
    kind: 'jsx',
    body: `<ul>
  {[\${1:'Pierwszy', 'Drugi', 'Trzeci'}].map((\${2:element}) => (
    <li key={\${2:element}}>{\${2:element}}</li>
  ))}
</ul>`,
  },
  {
    id: 'jsx-and',
    category: 'jsx',
    label: 'Warunek && (pokaż, gdy prawda)',
    kind: 'jsx',
    body: '{${1:true} && <p>${2:Widoczne, gdy warunek jest spełniony}</p>}',
  },
  {
    id: 'jsx-ternary',
    category: 'jsx',
    label: 'Warunek ? : (jedno albo drugie)',
    kind: 'jsx',
    body: '{${1:true} ? <p>${2:Tak}</p> : <p>${3:Nie}</p>}',
  },
  {
    id: 'jsx-fragment',
    category: 'jsx',
    label: 'Fragment <>…</>',
    kind: 'jsx',
    body: `<>
  \${0:<p>Treść</p>}
</>`,
  },
  {
    id: 'jsx-style',
    category: 'jsx',
    label: 'Styl inline (style={{…}})',
    kind: 'jsx',
    body: `<div style={{ padding: \${1:16}, background: '\${2:#f8f9fa}', borderRadius: \${3:8} }}>
  \${0:Treść}
</div>`,
  },
  {
    id: 'jsx-onclick',
    category: 'jsx',
    label: 'Przycisk z onClick',
    kind: 'jsx',
    body: `<button type="button" onClick={() => \${1:console.log('Kliknięto')}}>
  \${2:Kliknij}
</button>`,
  },
  {
    id: 'jsx-comment',
    category: 'jsx',
    label: 'Komentarz w JSX',
    kind: 'jsx',
    body: '{/* ${1:komentarz} */}',
  },
  {
    id: 'jsx-image',
    category: 'jsx',
    label: 'Obraz z alt',
    kind: 'jsx',
    body: '<img src="${1:/logo.png}" alt="${2:Opis obrazu}" width={${3:120}} />',
  },

  // ---- Zdarzenia i formularze
  {
    id: 'handler',
    category: 'events',
    label: 'Funkcja obsługi zdarzenia',
    kind: 'code',
    body: `const \${1:handleClick} = (event) => {
  $0
};`,
  },
  {
    id: 'handler-submit',
    category: 'events',
    label: 'Obsługa wysłania formularza',
    kind: 'code',
    body: `const \${1:handleSubmit} = (event) => {
  event.preventDefault();
  $0
};`,
  },
  {
    id: 'controlled-input',
    category: 'events',
    label: 'Pole kontrolowane (stan + input)',
    kind: 'code',
    imports: ['useState'],
    body: `const [\${1:tekst}, set\${2:Tekst}] = useState('');

// w JSX:
// <input value={\${1:tekst}} onChange={(e) => set\${2:Tekst}(e.target.value)} />`,
  },
  {
    id: 'form-component',
    category: 'events',
    label: 'Formularz kontrolowany (komponent)',
    kind: 'code',
    imports: ['useState'],
    body: `function \${1:Formularz}() {
  const [dane, setDane] = useState({ imie: '', email: '' });

  const zmien = (e) => setDane({ ...dane, [e.target.name]: e.target.value });

  const wyslij = (e) => {
    e.preventDefault();
    console.log(dane);
  };

  return (
    <form onSubmit={wyslij}>
      <input name="imie" value={dane.imie} onChange={zmien} placeholder="Imię" />
      <input name="email" type="email" value={dane.email} onChange={zmien} placeholder="E-mail" />
      <button type="submit">Wyślij</button>
    </form>
  );
}`,
  },

  // ---- Dane i kontekst
  {
    id: 'fetch-effect',
    category: 'data',
    label: 'Pobieranie danych w useEffect',
    kind: 'code',
    imports: ['useState', 'useEffect'],
    body: `const [dane, setDane] = useState(null);
const [blad, setBlad] = useState(null);

useEffect(() => {
  let anulowano = false;
  fetch('\${1:/api/dane}')
    .then((r) => r.json())
    .then((json) => { if (!anulowano) setDane(json); })
    .catch((e) => { if (!anulowano) setBlad(e); });
  return () => { anulowano = true; };
}, []);`,
  },
  {
    id: 'context',
    category: 'data',
    label: 'Kontekst: createContext + Provider + hook',
    kind: 'code',
    imports: ['createContext', 'useContext', 'useState'],
    body: `const \${1:Motyw}Context = createContext(null);

export function \${1:Motyw}Provider({ children }) {
  const [\${2:wartosc}, set\${3:Wartosc}] = useState(\${4:'jasny'});
  return (
    <\${1:Motyw}Context.Provider value={{ \${2:wartosc}, set\${3:Wartosc} }}>
      {children}
    </\${1:Motyw}Context.Provider>
  );
}

export function use\${1:Motyw}() {
  return useContext(\${1:Motyw}Context);
}`,
  },
  {
    id: 'lazy',
    category: 'data',
    label: 'Leniwe ładowanie (lazy + Suspense)',
    kind: 'code',
    imports: ['lazy', 'Suspense'],
    body: `const \${1:Strona} = lazy(() => import('\${2:./Strona.jsx}'));

// w JSX:
// <Suspense fallback={<p>Ładowanie…</p>}>
//   <\${1:Strona} />
// </Suspense>`,
  },
];

const ID_PREFIX = 'react:';

function getItem(id) {
  const key = String(id || '').replace(ID_PREFIX, '');
  return ITEMS.find((i) => i.id === key);
}

const isReactId = (id) => String(id || '').startsWith(ID_PREFIX);

/**
 * Snippet syntax -> plain code with the defaults: ${1:abc} -> abc, ${1} / $1 / $0 -> '', \$ -> $.
 * Placeholders may nest (${0:<p>x</p>}), so it repeats until nothing changes.
 */
function plainBody(body) {
  let out = body;
  let prev;
  do {
    prev = out;
    out = out.replace(/\$\{\d+:([^{}]*)\}/g, '$1');
  } while (out !== prev);
  return out.replace(/\$\{\d+\}/g, '').replace(/\$\d+/g, '').replace(/\\\$/g, '$');
}

module.exports = { CATEGORIES, ITEMS, ID_PREFIX, getItem, isReactId, plainBody };

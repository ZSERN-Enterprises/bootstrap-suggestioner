'use strict';

/**
 * Ready-made Bootstrap 5 elements as JSX (className, htmlFor, self-closed void tags).
 * `$ID` is replaced with a short unique suffix on every insert, so ids/for/data-bs-target stay paired.
 * `js: true` marks elements that need Bootstrap's JavaScript (bootstrap.bundle.js) to be interactive.
 */
const CATEGORIES = [
  { id: 'imports', label: 'Importy', icon: 'references' },
  { id: 'layout', label: 'Układ', icon: 'layout' },
  { id: 'text', label: 'Tekst', icon: 'symbol-text' },
  { id: 'buttons', label: 'Przyciski', icon: 'debug-stop' },
  { id: 'forms', label: 'Formularze', icon: 'symbol-field' },
  { id: 'components', label: 'Komponenty', icon: 'extensions' },
  { id: 'navigation', label: 'Nawigacja', icon: 'compass' },
];

const ITEMS = [
  // ---- Importy: `import` goes to the file's import block, not to the drop position
  { id: 'import-css', category: 'imports', label: 'Bootstrap CSS', import: { spec: 'bootstrap/dist/css/bootstrap.css' } },
  { id: 'import-css-min', category: 'imports', label: 'Bootstrap CSS (zminifikowany)', import: { spec: 'bootstrap/dist/css/bootstrap.min.css' } },
  { id: 'import-js', category: 'imports', label: 'Bootstrap JS (bundle z Popperem)', import: { spec: 'bootstrap/dist/js/bootstrap.bundle.js' } },
  { id: 'import-js-min', category: 'imports', label: 'Bootstrap JS (zminifikowany)', import: { spec: 'bootstrap/dist/js/bootstrap.bundle.min.js' } },
  { id: 'import-js-object', category: 'imports', label: 'Bootstrap JS jako obiekt (Modal, Tooltip…)', import: { spec: 'bootstrap', clause: '* as bootstrap' } },
  { id: 'import-grid', category: 'imports', label: 'Tylko siatka (grid)', import: { spec: 'bootstrap/dist/css/bootstrap-grid.css' } },
  { id: 'import-reboot', category: 'imports', label: 'Tylko reboot (reset stylów)', import: { spec: 'bootstrap/dist/css/bootstrap-reboot.css' } },
  { id: 'import-utilities', category: 'imports', label: 'Tylko klasy pomocnicze (utilities)', import: { spec: 'bootstrap/dist/css/bootstrap-utilities.css' } },
  { id: 'import-icons', category: 'imports', label: 'Bootstrap Icons', import: { spec: 'bootstrap-icons/font/bootstrap-icons.css' } },

  // ---- Układ
  {
    id: 'container',
    category: 'layout',
    label: 'Container',
    jsx: `<div className="container">
  <p>Treść</p>
</div>`,
  },
  {
    id: 'row-2',
    category: 'layout',
    label: 'Wiersz: 2 kolumny',
    jsx: `<div className="row g-3">
  <div className="col-md-6">Kolumna 1</div>
  <div className="col-md-6">Kolumna 2</div>
</div>`,
  },
  {
    id: 'row-3',
    category: 'layout',
    label: 'Wiersz: 3 kolumny',
    jsx: `<div className="row g-3">
  <div className="col-md-4">Kolumna 1</div>
  <div className="col-md-4">Kolumna 2</div>
  <div className="col-md-4">Kolumna 3</div>
</div>`,
  },
  {
    id: 'stack',
    category: 'layout',
    label: 'Stos pionowy (vstack)',
    jsx: `<div className="vstack gap-2">
  <div className="p-2 border">Element 1</div>
  <div className="p-2 border">Element 2</div>
</div>`,
  },
  {
    id: 'hr',
    category: 'layout',
    label: 'Linia pozioma',
    jsx: `<hr />`,
  },

  // ---- Tekst
  { id: 'h1', category: 'text', label: 'Nagłówek H1', jsx: `<h1>Nagłówek</h1>` },
  { id: 'h3', category: 'text', label: 'Nagłówek H3', jsx: `<h3>Nagłówek sekcji</h3>` },
  { id: 'p', category: 'text', label: 'Akapit', jsx: `<p>Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>` },
  { id: 'lead', category: 'text', label: 'Akapit wyróżniony (lead)', jsx: `<p className="lead">Krótkie, wyróżnione wprowadzenie.</p>` },
  {
    id: 'blockquote',
    category: 'text',
    label: 'Cytat',
    jsx: `<figure>
  <blockquote className="blockquote">
    <p>Cytat.</p>
  </blockquote>
  <figcaption className="blockquote-footer">Autor</figcaption>
</figure>`,
  },

  // ---- Przyciski
  { id: 'btn-primary', category: 'buttons', label: 'Przycisk główny', jsx: `<button type="button" className="btn btn-primary">Przycisk</button>` },
  { id: 'btn-secondary', category: 'buttons', label: 'Przycisk drugorzędny', jsx: `<button type="button" className="btn btn-secondary">Przycisk</button>` },
  { id: 'btn-outline', category: 'buttons', label: 'Przycisk konturowy', jsx: `<button type="button" className="btn btn-outline-primary">Przycisk</button>` },
  { id: 'btn-danger', category: 'buttons', label: 'Przycisk „usuń”', jsx: `<button type="button" className="btn btn-danger">Usuń</button>` },
  {
    id: 'btn-group',
    category: 'buttons',
    label: 'Grupa przycisków',
    jsx: `<div className="btn-group" role="group">
  <button type="button" className="btn btn-outline-primary">Lewy</button>
  <button type="button" className="btn btn-outline-primary">Środek</button>
  <button type="button" className="btn btn-outline-primary">Prawy</button>
</div>`,
  },

  // ---- Formularze
  {
    id: 'input',
    category: 'forms',
    label: 'Pole tekstowe z etykietą',
    jsx: `<div className="mb-3">
  <label htmlFor="input-$ID" className="form-label">Etykieta</label>
  <input type="text" className="form-control" id="input-$ID" placeholder="Wpisz tekst" />
</div>`,
  },
  {
    id: 'email',
    category: 'forms',
    label: 'Pole e-mail',
    jsx: `<div className="mb-3">
  <label htmlFor="email-$ID" className="form-label">E-mail</label>
  <input type="email" className="form-control" id="email-$ID" placeholder="nazwa@przyklad.pl" />
</div>`,
  },
  {
    id: 'textarea',
    category: 'forms',
    label: 'Pole wielowierszowe',
    jsx: `<div className="mb-3">
  <label htmlFor="textarea-$ID" className="form-label">Opis</label>
  <textarea className="form-control" id="textarea-$ID" rows={3} />
</div>`,
  },
  {
    id: 'select',
    category: 'forms',
    label: 'Lista wyboru',
    jsx: `<select className="form-select" defaultValue="">
  <option value="" disabled>Wybierz…</option>
  <option value="1">Opcja 1</option>
  <option value="2">Opcja 2</option>
</select>`,
  },
  {
    id: 'checkbox',
    category: 'forms',
    label: 'Pole wyboru',
    jsx: `<div className="form-check">
  <input className="form-check-input" type="checkbox" id="check-$ID" />
  <label className="form-check-label" htmlFor="check-$ID">Zaznacz mnie</label>
</div>`,
  },
  {
    id: 'switch',
    category: 'forms',
    label: 'Przełącznik',
    jsx: `<div className="form-check form-switch">
  <input className="form-check-input" type="checkbox" role="switch" id="switch-$ID" />
  <label className="form-check-label" htmlFor="switch-$ID">Włącz</label>
</div>`,
  },
  {
    id: 'login-form',
    category: 'forms',
    label: 'Formularz logowania',
    jsx: `<form>
  <div className="mb-3">
    <label htmlFor="login-email-$ID" className="form-label">E-mail</label>
    <input type="email" className="form-control" id="login-email-$ID" />
  </div>
  <div className="mb-3">
    <label htmlFor="login-password-$ID" className="form-label">Hasło</label>
    <input type="password" className="form-control" id="login-password-$ID" />
  </div>
  <button type="submit" className="btn btn-primary">Zaloguj</button>
</form>`,
  },

  // ---- Komponenty
  {
    id: 'card',
    category: 'components',
    label: 'Karta',
    jsx: `<div className="card">
  <div className="card-body">
    <h5 className="card-title">Tytuł karty</h5>
    <p className="card-text">Krótki opis zawartości karty.</p>
    <button type="button" className="btn btn-primary">Akcja</button>
  </div>
</div>`,
  },
  { id: 'alert', category: 'components', label: 'Alert', jsx: `<div className="alert alert-primary" role="alert">Informacja dla użytkownika.</div>` },
  {
    id: 'alert-dismiss',
    category: 'components',
    label: 'Alert z zamknięciem',
    js: true,
    jsx: `<div className="alert alert-warning alert-dismissible fade show" role="alert">
  Uwaga!
  <button type="button" className="btn-close" data-bs-dismiss="alert" aria-label="Zamknij" />
</div>`,
  },
  { id: 'badge', category: 'components', label: 'Znaczek (badge)', jsx: `<span className="badge text-bg-primary">Nowe</span>` },
  {
    id: 'list-group',
    category: 'components',
    label: 'Lista',
    jsx: `<ul className="list-group">
  <li className="list-group-item">Pozycja 1</li>
  <li className="list-group-item">Pozycja 2</li>
  <li className="list-group-item">Pozycja 3</li>
</ul>`,
  },
  {
    id: 'table',
    category: 'components',
    label: 'Tabela',
    jsx: `<table className="table table-striped">
  <thead>
    <tr>
      <th>#</th>
      <th>Imię</th>
      <th>Nazwisko</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>1</td>
      <td>Jan</td>
      <td>Kowalski</td>
    </tr>
  </tbody>
</table>`,
  },
  {
    id: 'progress',
    category: 'components',
    label: 'Pasek postępu',
    jsx: `<div className="progress" role="progressbar" aria-valuenow={50} aria-valuemin={0} aria-valuemax={100}>
  <div className="progress-bar" style={{ width: '50%' }}>50%</div>
</div>`,
  },
  {
    id: 'spinner',
    category: 'components',
    label: 'Wskaźnik ładowania',
    jsx: `<div className="spinner-border" role="status">
  <span className="visually-hidden">Ładowanie…</span>
</div>`,
  },
  {
    id: 'accordion',
    category: 'components',
    label: 'Akordeon',
    js: true,
    jsx: `<div className="accordion" id="accordion-$ID">
  <div className="accordion-item">
    <h2 className="accordion-header">
      <button className="accordion-button" type="button" data-bs-toggle="collapse" data-bs-target="#accordion-$ID-1">
        Sekcja 1
      </button>
    </h2>
    <div id="accordion-$ID-1" className="accordion-collapse collapse show" data-bs-parent="#accordion-$ID">
      <div className="accordion-body">Treść sekcji 1.</div>
    </div>
  </div>
  <div className="accordion-item">
    <h2 className="accordion-header">
      <button className="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#accordion-$ID-2">
        Sekcja 2
      </button>
    </h2>
    <div id="accordion-$ID-2" className="accordion-collapse collapse" data-bs-parent="#accordion-$ID">
      <div className="accordion-body">Treść sekcji 2.</div>
    </div>
  </div>
</div>`,
  },
  {
    id: 'dropdown',
    category: 'components',
    label: 'Lista rozwijana (dropdown)',
    js: true,
    jsx: `<div className="dropdown">
  <button className="btn btn-secondary dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">
    Menu
  </button>
  <ul className="dropdown-menu">
    <li><a className="dropdown-item" href="#">Akcja</a></li>
    <li><a className="dropdown-item" href="#">Inna akcja</a></li>
  </ul>
</div>`,
  },

  // ---- Nawigacja
  {
    id: 'navbar',
    category: 'navigation',
    label: 'Pasek nawigacji',
    js: true,
    jsx: `<nav className="navbar navbar-expand-lg bg-body-tertiary">
  <div className="container-fluid">
    <a className="navbar-brand" href="#">Marka</a>
    <button className="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbar-$ID" aria-label="Menu">
      <span className="navbar-toggler-icon" />
    </button>
    <div className="collapse navbar-collapse" id="navbar-$ID">
      <ul className="navbar-nav">
        <li className="nav-item"><a className="nav-link active" href="#">Start</a></li>
        <li className="nav-item"><a className="nav-link" href="#">O nas</a></li>
      </ul>
    </div>
  </div>
</nav>`,
  },
  {
    id: 'nav-tabs',
    category: 'navigation',
    label: 'Zakładki',
    jsx: `<ul className="nav nav-tabs">
  <li className="nav-item"><a className="nav-link active" href="#">Zakładka 1</a></li>
  <li className="nav-item"><a className="nav-link" href="#">Zakładka 2</a></li>
</ul>`,
  },
  {
    id: 'breadcrumb',
    category: 'navigation',
    label: 'Ścieżka (breadcrumb)',
    jsx: `<nav aria-label="breadcrumb">
  <ol className="breadcrumb">
    <li className="breadcrumb-item"><a href="#">Start</a></li>
    <li className="breadcrumb-item active" aria-current="page">Strona</li>
  </ol>
</nav>`,
  },
  {
    id: 'pagination',
    category: 'navigation',
    label: 'Stronicowanie',
    jsx: `<nav>
  <ul className="pagination">
    <li className="page-item"><a className="page-link" href="#">«</a></li>
    <li className="page-item active"><a className="page-link" href="#">1</a></li>
    <li className="page-item"><a className="page-link" href="#">2</a></li>
    <li className="page-item"><a className="page-link" href="#">»</a></li>
  </ul>
</nav>`,
  },
];

function getItem(id) {
  return ITEMS.find((i) => i.id === id);
}

/** Text shown for an item: its JSX, or the import statement for import items. */
function itemPreviewText(item) {
  if (item.import) {
    const { spec, clause } = item.import;
    return clause ? `import ${clause} from "${spec}";` : `import "${spec}";`;
  }
  return item.jsx.replace(/\$ID/g, '1');
}

const isImportItem = (item) => !!(item && item.import);

/** JSX of an item with a fresh unique id suffix (undefined for import items). */
function itemJsx(id) {
  const item = getItem(id);
  if (!item || !item.jsx) return undefined;
  const suffix = Math.random().toString(36).slice(2, 6);
  return item.jsx.replace(/\$ID/g, suffix);
}

/** Re-indents a multi-line snippet: the first line is placed as-is, the others get `indent` prepended. */
function indentSnippet(jsx, indent) {
  return jsx
    .split('\n')
    .map((line, i) => (i === 0 || line === '' ? line : indent + line))
    .join('\n');
}

module.exports = { CATEGORIES, ITEMS, getItem, itemJsx, indentSnippet, itemPreviewText, isImportItem };

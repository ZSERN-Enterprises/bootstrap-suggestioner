# Bootstrap Suggestioner: zasady projektu

Identyfikator wtyczki: `ZSERN-Enterprises.bootstrap-suggestioner`. Ustawienia i komendy nadal mają prefiks `reactPreview.`.

## NAJWAŻNIEJSZE: wtyczka musi działać w 100% offline

Wtyczka ma działać na komputerze bez dostępu do internetu: zarówno po instalacji z pliku `.vsix`, jak i przy codziennym użyciu. Każda zmiana musi to zachować.

- **Żadnych pobrań w czasie działania ani instalacji.** Bez CDN, bez `fetch`/`http` do internetu, bez skryptów `postinstall`, które coś ściągają. Plik binarny esbuild jest zapakowany w `.vsix` (`node_modules/@esbuild/<platforma>`).
- **Wszystko, co trafia do podglądu, pochodzi z dysku:** React z `node_modules` projektu użytkownika, CSS, JS, obrazy i fonty z plików projektu. Obrazy i fonty są wstawiane jako `data:` URL, więc webview nie musi niczego ładować.
- **Lokalne paczki (np. pobrany ręcznie Bootstrap) to podstawowy przypadek użycia**, a nie wyjątek. Muszą działać, gdy są:
  - importowane w komponencie (`import './assets/bootstrap/css/bootstrap.min.css'`),
  - podane w `reactPreview.extraImports` (także jako ścieżka `/bootstrap/...`, która wskazuje na `public/`),
  - podlinkowane w `index.html` / `public/index.html` przez `<link rel="stylesheet">` i `<script src>`.
- **Zdalne adresy (http/https, `//cdn...`) w `index.html` są pomijane.** Nie wolno uzależniać podglądu od nich ani próbować ich pobierać.
- Webview nie może ładować zasobów z sieci, żeby podgląd wyglądał poprawnie. Jeśli komponent sam odwołuje się do internetu, to jego sprawa, a nie wtyczki.
- Narzędzia deweloperskie, które potrzebują sieci (`npm install`, `@vscode/test-electron` pobierający VS Code do testów, `vsce`), są dozwolone tylko przy budowaniu i testowaniu, nigdy w samej wtyczce.

Przy każdej nowej funkcji sprawdź: czy zadziała z wyłączonym internetem?

## Struktura

- `src/extension.js`: rejestracja widoku w pasku bocznym, komendy, odświeżanie po zapisie.
- `src/bundler.js`: pakowanie komponentu przez esbuild i zasoby z `index.html` (bez zależności od API VS Code, testowalne w Node).
- `src/html.js`: HTML webview (CSP z nonce).
- `src/bootstrap.js` + `media/vendor/` (Bootstrap 5.3.9, Bootstrap Icons 1.13.2): wbudowany Bootstrap (dołączany do podglądu, gdy projekt go nie ma) oraz „Dodaj Bootstrap do projektu” (npm albo kopia offline do `src/assets/bootstrap`).
- `src/imports.js`: elementy „Importy” w przyborniku. Import trafia do bloku importów; gdy pakietu npm nie ma, kopiuje plik z `media/vendor/` do `src/assets/` i wstawia ścieżkę względną (offline).
- `src/toolbox.js`: biblioteka gotowych elementów Bootstrap 5 (JSX), `$ID` to unikalny sufiks.
- `src/reactsnippets.js`: snippety React (osobny widok „Snippety React”): komponenty, hooki, JSX, zdarzenia, dane. `body` w składni snippetów VS Code, `kind: 'jsx'` = samodzielny JSX (można upuścić na podgląd), `imports` = nazwane importy dopisywane do `import { … } from 'react'` (`planNamedImports` w `src/imports.js`).
- `src/handlers.js`: przyciski i pola z przybornika Bootstrap dostają `onClick` / `onChange` (+ `useState`) / `onSubmit`; funkcje i stan trafiają do komponentu nad instrukcją, w którą wstawiono JSX (ustawienie `reactPreview.toolboxHandlers`).
- `src/inserter.js`: wstawianie JSX do pliku (przed / wewnątrz / za elementem) oraz edycja `className` (`computeClassEdit`) przez `@babel/parser` (offline, w `.vsix`).
- `src/bsclasses.js`: katalog klas Bootstrapa 5 z wbudowanego `bootstrap.css` (grupy pasujące do tagów, ranking popularności i rodziny wzajemnie zastępujących się klas) dla zakładki **Klasy**.
- `media/designer.js`: projektant w webview (przybornik w Shadow DOM, drag & drop, panel **Klasy**, kliknięcie otwiera kod). Elementy DOM mają `data-rp-src="plik:linia:kolumna"` z shima `jsx-dev-runtime` w `bundler.js`.
- `example-react-app/`: przykład z Bootstrapem z npm.
- `test/fixtures/local-bootstrap-app/`: przykład z lokalnie pobraną paczką Bootstrap i Bootstrap Icons, bez sieci i bez npm-owego bootstrapa.

## Testy

- `npm test`: bundler, wstawianie JSX (`test/inserter-test.js`), klasy Bootstrapa (`test/classes-test.js`), lokalny i wbudowany Bootstrap (`test/bootstrap-test.js`), importy (`test/imports-test.js`), snippety React (`test/react-snippets-test.js`), obsługa zdarzeń (`test/handlers-test.js`).
- `npm run test:classes`: katalog klas Bootstrapa i edycja `className`.
- `npm run test:local-bootstrap`: scenariusze lokalnego Bootstrapa.
- `npm run test:integration`: test w prawdziwym VS Code (pobiera VS Code do `.vscode-test/`, potrzebna sieć tylko przy pierwszym uruchomieniu).
- `npm run package`: buduje `.vsix` (esbuild tylko dla bieżącej platformy).

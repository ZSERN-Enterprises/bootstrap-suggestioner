<p align="center">
  <img src="media/logo.jpg" alt="ZSERN — Bootstrap Suggestioner" width="220" />
</p>

# Bootstrap Suggestioner

Na liście rozszerzeń: **Bootstrap Suggestioner** (`ZSERN-Enterprises.bootstrap-suggestioner`), na pasku aktywności: **Bootstrap Suggestioner**.

Wtyczka VS Code, która dodaje ikonę **Bootstrap Suggestioner** do paska bocznego (Activity Bar). Po kliknięciu ikony w panelu bocznym pojawia się **wyrenderowany podgląd** wybranego komponentu React z otwartego projektu.

## Jak działa

- Wybrany plik pakuje [esbuild](https://esbuild.github.io/) razem z Reactem **zainstalowanym w Twoim projekcie** (`node_modules`), a wynik renderuje się w widoku webview.
- Renderowany jest eksport `default`. Gdy go nie ma, wtyczka bierze pierwszy nazwany eksport zaczynający się wielką literą.
- Obsługiwane są pliki `.jsx`, `.tsx`, `.js` (JSX) i `.ts`, importy CSS oraz obrazy i fonty (wstawiane jako data URL).
- Po zapisaniu pliku, z którego korzysta podgląd, podgląd odświeża się sam.
- Błędy kompilacji pokazują plik, linię i kolumnę. Błędy w trakcie działania wyświetlają się nad podglądem.

## Przybornik Bootstrap: przeciąganie elementów jak w WPF

W pasku bocznym, pod podglądem, jest widok **Przybornik Bootstrap** z gotowymi elementami Bootstrap 5 w JSX (36 sztuk w kategoriach: układ, tekst, przyciski, formularze, komponenty, nawigacja) i 9 gotowymi importami (patrz niżej). Elementy oznaczone **JS** (dropdown, akordeon, navbar, alert z zamknięciem) potrzebują `bootstrap.bundle.js`, żeby były interaktywne.

Elementy można wstawiać na trzy sposoby:

1. **Przeciągnięcie do edytora.** Złap element w przyborniku i upuść w pliku `.jsx`/`.tsx`. JSX zostanie wstawiony w miejscu upuszczenia i dopasowany do wcięcia linii.
2. **Przeciągnięcie na podgląd (projektant).** Kliknij 🛠 **Tryb projektowania** na pasku podglądu. Obok podglądu pojawi się przybornik. Przeciągnij element na wyrenderowany komponent, a niebieski wskaźnik pokaże, gdzie trafi:
   - górna część elementu: **przed** nim,
   - dolna część: **za** nim,
   - środek kontenera (`div`, `form`, `ul`, `li`, `nav`…): **wewnątrz**, jako ostatnie dziecko.

   Wtyczka dopisuje JSX do właściwego pliku źródłowego, także do komponentu potomnego (np. `Card.jsx`), zapisuje go i odświeża podgląd. Zmianę cofa się zwykłym Ctrl+Z w tym pliku.
   **Kliknięcie** elementu w trybie projektowania otwiera jego kod i przełącza przybornik na zakładkę **Klasy**, gdzie można na żywo podejrzeć (po najechaniu) i dodawać lub usuwać klasy Bootstrapa w `className` (konfliktujące klasy z tej samej rodziny, np. `btn-primary` i `btn-danger`, podmieniają się automatycznie). Aby znowu klikać przyciski w podglądzie, wyłącz tryb projektowania (▶).
3. **Wstaw w miejscu kursora.** Użyj przycisku przy elemencie przybornika albo menu kontekstowego.

### Importy (ścieżki do Bootstrapa)

Kategoria **Importy** w przyborniku zawiera gotowe instrukcje `import`:

| Element | Wstawia |
|---|---|
| Bootstrap CSS | `import "bootstrap/dist/css/bootstrap.css";` |
| Bootstrap CSS (zminifikowany) | `import "bootstrap/dist/css/bootstrap.min.css";` |
| Bootstrap JS (bundle z Popperem) | `import "bootstrap/dist/js/bootstrap.bundle.js";` |
| Bootstrap JS (zminifikowany) | `import "bootstrap/dist/js/bootstrap.bundle.min.js";` |
| Bootstrap JS jako obiekt | `import * as bootstrap from "bootstrap";` |
| Tylko siatka / reboot / klasy pomocnicze | `bootstrap/dist/css/bootstrap-grid.css`, `-reboot.css`, `-utilities.css` |
| Bootstrap Icons | `import "bootstrap-icons/font/bootstrap-icons.css";` |

- Import przeciągnięty do pliku (albo wstawiony przyciskiem) trafia **na górę pliku, za ostatni import**, niezależnie od miejsca upuszczenia. Duplikaty są pomijane, a cudzysłowy, średniki i końce linii dopasowują się do pliku.
- **Pakiet npm jest w projekcie:** ścieżka zostaje dokładnie taka, jak w tabeli.
- **Pakietu nie ma:** wtyczka kopiuje ten sam plik z wbudowanej paczki do `src/assets/bootstrap/` (lub `src/assets/bootstrap-icons/` z fontami) i wstawia ścieżkę względną, np. `import "./assets/bootstrap/css/bootstrap.css";`. Projekt buduje się wtedy bez `npm install` i bez internetu.

Jeśli plik ma niezapisane zmiany, projektant poprosi o zapisanie go, bo pozycje elementów pochodzą z ostatniej zbudowanej wersji.

## Wbudowany Bootstrap: wszystko ostylowane

Wtyczka ma w sobie **Bootstrap 5.3.9** (CSS w wersjach: pełny, zminifikowany, grid, reboot, utilities; JS bundle) oraz **Bootstrap Icons 1.13.2** z fontami. Wszystko na licencji MIT i działa offline.

- **Gdy projekt nie ładuje Bootstrapa**, podgląd dołącza wbudowany, więc elementy z przybornika od razu wyglądają jak trzeba. Opis widoku pokazuje wtedy **„· Bootstrap z wtyczki”**, a wtyczka proponuje dodanie Bootstrapa do projektu. Możesz to wyłączyć ustawieniem `reactPreview.bundledBootstrap`.
- **Dodaj Bootstrap do projektu** (przycisk ➕ na pasku przybornika lub paleta komend) sprawia, że ostylowana jest też prawdziwa aplikacja:
  - jeśli w projekcie jest pakiet npm `bootstrap`, wtyczka dodaje importy z niego;
  - jeśli go nie ma, kopiuje pliki do `src/assets/bootstrap/` (bez internetu).

  Importy CSS i JS trafiają na górę `src/main.jsx` / `src/index.js`, więc Twój własny CSS nadal nadpisuje Bootstrapa.
- Gdy projekt ma własnego Bootstrapa, wtyczka niczego nie dokłada i podgląd używa wersji z projektu.

## Działa offline

Wtyczka nie potrzebuje internetu. esbuild jest zapakowany w `.vsix`, React pochodzi z `node_modules` Twojego projektu, a obrazy i fonty są wstawiane do podglądu jako `data:` URL.

## Lokalnie pobrany Bootstrap (bez npm)

Gdy Bootstrap jest pobraną paczką (np. `bootstrap-5.3.x-dist.zip` rozpakowany w projekcie), podgląd go znajdzie, jeśli jest:

- **podlinkowany w `index.html`** (Vite) lub `public/index.html` (CRA): `<link rel="stylesheet" href="/bootstrap/css/bootstrap.min.css">` i `<script src="/bootstrap/js/bootstrap.bundle.min.js">`. Wtyczka wczytuje go automatycznie (ustawienie `reactPreview.indexHtmlAssets`). Skrypty uruchamiają się jak w przeglądarce, więc działa `window.bootstrap`. Adresy z CDN i skrypty `type="module"` są pomijane.
- **importowany w komponencie**: `import './assets/bootstrap/css/bootstrap.min.css'`.
- **podany w `reactPreview.extraImports`**: `"src/assets/bootstrap/css/bootstrap.min.css"` albo `"/bootstrap/css/bootstrap.min.css"` (ścieżka z `/` oznacza folder `public/` lub katalog projektu).

Fonty z `url(...)` w lokalnym CSS (np. Bootstrap Icons) są wbudowywane w podgląd.

## Użycie

1. Otwórz folder z projektem React i zainstaluj zależności (`npm install`).
2. Kliknij ikonę Bootstrap Suggestioner na pasku bocznym.
3. Wskaż plik ikoną **Wybierz plik do podglądu** (📄) na pasku widoku albo kliknij plik prawym przyciskiem w Eksploratorze i wybierz **Pokaż w Bootstrap Suggestioner**.

Przyciski na pasku widoku: wybór pliku, odświeżenie, otwarcie podglądu w dużej karcie edytora i otwarcie pliku źródłowego. W menu „…” jest też ukrywanie wtyczki (Ctrl+Alt+H).

## Ukrywanie do zrzutów ekranu

**Ctrl+Alt+H** (na Macu Cmd+Alt+H) lub komenda **Bootstrap Suggestioner: Ukryj/pokaż Bootstrap Suggestioner** chowa całą wtyczkę: ikonę na pasku aktywności, podgląd, przybornik, podglądy otwarte w edytorze i nakładki trybu projektowania. Ponowne **Ctrl+Alt+H** przywraca wszystko tak, jak było. Stan nie jest zapamiętywany, więc po przeładowaniu okna wtyczka jest znów widoczna. Skrót można zmienić w *Plik → Preferencje → Skróty klawiaturowe*.

VS Code nie dostaje informacji o tym, że robisz zrzut ekranu, więc ukrywanie trzeba włączyć samemu przed zrzutem.

## Ustawienia

| Ustawienie | Domyślnie | Opis |
|---|---|---|
| `reactPreview.file` | `src/App.jsx` | Plik do podglądu, ścieżka względem folderu projektu |
| `reactPreview.extraImports` | `[]` | Style i moduły globalne ładowane przed komponentem, np. `["bootstrap/dist/css/bootstrap.min.css", "src/index.css"]` |
| `reactPreview.indexHtmlAssets` | `true` | Wczytuj lokalne `<link rel="stylesheet">` i `<script src>` z `index.html` / `public/index.html` |
| `reactPreview.bundledBootstrap` | `true` | Dołączaj wbudowany Bootstrap do podglądu, gdy projekt go nie ładuje |
| `reactPreview.autoRefresh` | `true` | Odświeżanie po zapisie |
| `reactPreview.background` | `#ffffff` | Tło podglądu |

## Ograniczenia

- Projektant wstawia elementy tylko obok elementów HTML zapisanych w JSX projektu. Elementów wyrenderowanych przez biblioteki z `node_modules` nie da się wskazać bezpośrednio.
- Komponent renderuje się bez propsów, więc taki, który ich wymaga, najlepiej podglądać przez opakowanie (np. plik `*.preview.jsx`, który przekazuje przykładowe dane).
- Brak obsługi specyfiki konkretnych bundlerów, np. `import { ReactComponent } from './x.svg'` z CRA czy `?url`/`?raw` z Vite.
- Komponent, który wymaga providerów (router, store), trzeba opakować w nie w pliku podglądu.

## Budowanie

```powershell
npm install
npm test                      # bundler + wstawianie JSX + panel klas + lokalny i wbudowany Bootstrap
npm run test:inserter         # tylko wstawianie JSX z przybornika
npm run test:classes          # katalog i edycja klas Bootstrapa
npm run test:imports          # importy Bootstrapa (npm / lokalna kopia)
npm run test:local-bootstrap  # lokalnie pobrany Bootstrap (bez npm, bez sieci)
npm run test:integration      # test w prawdziwym VS Code
npm run package    # tworzy bootstrap-suggestioner-<wersja>.vsix
code --install-extension bootstrap-suggestioner-0.1.0.vsix
```

W folderze `example-react-app` jest przykładowy projekt do testów. Uruchom w nim `npm install` i otwórz go w VS Code — albo otwórz katalog główny wtyczki i naciśnij **F5**, aby uruchomić ją bezpośrednio na `example-react-app`.

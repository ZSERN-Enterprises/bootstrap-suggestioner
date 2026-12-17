# React File Preview

Wtyczka VS Code, która dodaje ikonę **React Preview** do paska bocznego (Activity Bar). Po kliknięciu ikony w panelu bocznym pojawia się **wyrenderowany podgląd** wybranego komponentu React z otwartego projektu.

## Jak działa

- Wybrany plik pakuje [esbuild](https://esbuild.github.io/) razem z Reactem **zainstalowanym w Twoim projekcie** (`node_modules`), a wynik renderuje się w widoku webview.
- Renderowany jest eksport `default`. Gdy go nie ma, wtyczka bierze pierwszy nazwany eksport zaczynający się wielką literą.
- Obsługiwane są pliki `.jsx`, `.tsx`, `.js` (JSX) i `.ts`, importy CSS oraz obrazy i fonty (wstawiane jako data URL).
- Po zapisaniu pliku, z którego korzysta podgląd, podgląd odświeża się sam.
- Błędy kompilacji pokazują plik, linię i kolumnę. Błędy w trakcie działania wyświetlają się nad podglądem.

## Użycie

1. Otwórz folder z projektem React i zainstaluj zależności (`npm install`).
2. Kliknij ikonę React Preview na pasku bocznym.
3. Wskaż plik ikoną **Wybierz plik do podglądu** (📄) na pasku widoku albo kliknij plik prawym przyciskiem w Eksploratorze i wybierz **Pokaż w React Preview**.

Przyciski na pasku widoku: wybór pliku, odświeżenie, otwarcie podglądu w dużej karcie edytora i otwarcie pliku źródłowego.

## Ustawienia

| Ustawienie | Domyślnie | Opis |
|---|---|---|
| `reactPreview.file` | `src/App.jsx` | Plik do podglądu, ścieżka względem folderu projektu |
| `reactPreview.extraImports` | `[]` | Style i moduły globalne ładowane przed komponentem, np. `["bootstrap/dist/css/bootstrap.min.css", "src/index.css"]` |
| `reactPreview.autoRefresh` | `true` | Odświeżanie po zapisie |
| `reactPreview.background` | `#ffffff` | Tło podglądu |

## Ograniczenia

- Komponent renderuje się bez propsów, więc taki, który ich wymaga, najlepiej podglądać przez opakowanie (np. plik `*.preview.jsx`, który przekazuje przykładowe dane).
- Brak obsługi specyfiki konkretnych bundlerów, np. `import { ReactComponent } from './x.svg'` z CRA czy `?url`/`?raw` z Vite.
- Komponent, który wymaga providerów (router, store), trzeba opakować w nie w pliku podglądu.

## Budowanie

```powershell
npm install
npm test           # test bundlera na example-react-app
npm run package    # tworzy react-file-preview-<wersja>.vsix
code --install-extension react-file-preview-0.1.0.vsix
```

W folderze `example-react-app` jest przykładowy projekt do testów. Uruchom w nim `npm install` i otwórz go w VS Code.

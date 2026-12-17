# Historia zmian (Changelog)

Wszystkie istotne zmiany w rozszerzeniu **React File Preview-code** są dokumentowane w tym pliku.

## [0.1.0] - 2026-12-17

### Dodano
- Podgląd komponentów React (`.jsx`, `.tsx`, `.js`, `.ts`) na pasku bocznym oraz w karcie edytora, pakowany przez `esbuild` **w 100% offline** z wykorzystaniem Reacta z `node_modules` projektu.
- Obsługa lokalnych arkuszy CSS, obrazów i fontów (osadzanych jako `data:` URL) oraz automatyczne ładowanie lokalnych zasobów z `index.html` / `public/index.html` z pominięciem zewnętrznych adresów CDN.
- Projektant wizualny (**Tryb projektowania**) przypominający WPF w Shadow DOM:
  - przeciąganie 36 gotowych elementów Bootstrapa 5 z przybornika bezpośrednio na wyrenderowany podgląd (przed, wewnątrz lub za elementem) lub do edytora kodu,
  - wstawianie 9 gotowych importów Bootstrapa i Bootstrap Icons z automatycznym kopiowaniem plików lokalnie offline, gdy w projekcie brak pakietów npm,
  - panel **Klasy** dla zaznaczonego elementu z podglądem klas na żywo po najechaniu i automatyczną podmianą konfliktujących klas z tej samej rodziny.
- Wbudowany **Bootstrap 5.3.9** i **Bootstrap Icons 1.13.2** (licencja MIT) do stylowania podglądu oraz komenda **Dodaj Bootstrap do projektu**.
- Ukrywanie całej wtyczki do zrzutów ekranu skrótem **Ctrl+Alt+H** (`Cmd+Alt+H` na macOS).
- Konfiguracja launch (`.vscode/launch.json`) do szybkiego uruchamiania wtyczki na `example-react-app` klawiszem **F5**.

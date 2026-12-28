# Plan wideo /brag: Bootstrap Suggestioner

## 1. Analiza projektu (9 pytań)

1. **Czym jest projekt (1 zdanie)?**  
   Rozszerzenie VS Code **Bootstrap Suggestioner** (`ZSERN-Enterprises.bootstrap-suggestioner`), które dodaje panel z podglądem komponentów Reacta na żywo oraz przybornik Bootstrap 5 działający jak projektant WPF — w 100% offline.
2. **Dla kogo jest i co daje użytkownikowi?**  
   Dla programistów React + Bootstrap w VS Code: pozwala podglądać komponenty `.jsx`/`.tsx`/`.js`/`.ts` bez stawiania dev serwera w przeglądarce oraz przeciągać elementy Bootstrap 5 i edytować ich klasy w `className` bez ręcznego pisania szablonowego JSX.
3. **Co wyróżnia go na tle innych rozwiązań?**  
   Działa **100% offline** (`esbuild` spakowany w `.vsix`, wbudowany **Bootstrap 5.3.9** i **Bootstrap Icons 1.13.2**), zapisuje czysty JSX bezpośrednio do właściwego pliku źródłowego (nawet komponentu potomnego) z obsługą `Ctrl+Z`, a przy braku `npm` kopiuje pliki lokalnie do `src/assets/bootstrap/`.
4. **Najmocniejsze / najbardziej konkretne fakty z kodu i README:**  
   - **36 gotowych elementów** Bootstrap 5 w 6 kategoriach + **9 gotowych importów** (`src/toolbox.js`)
   - **Zakładka Klasy**: podgląd na żywo po najechaniu i automatyczna podmiana konfliktujących klas z tej samej rodziny (np. `btn-primary` → `btn-success`)
   - **0 sieci / 100% offline**: `esbuild`, Bootstrap 5.3.9 i Bootstrap Icons 1.13.2 wewnątrz `.vsix`
   - **Ctrl+Alt+H**: błyskawiczne ukrycie i przywrócenie całej wtyczki do zrzutów ekranu
5. **Haczyk wizualny (Hook):**  
   Logo ZSERN `{B}` i ikona paska aktywności w VS Code w ciemnym studiu + natychmiastowe zestawienie: *„React + Bootstrap 5. Jak w projektancie WPF.”*
6. **Jaki prawdziwy UI i przepływ pokazujemy?**  
   Prawdziwy scenariusz pracy z `example-react-app/src/App.jsx` i `Card.jsx`:
   1. Przeciągnięcie elementu **Alert** z Przybornika na żywy podgląd (`🛠 Tryb projektowania`) nad `.card-body` → niebieska ramka z `media/designer.js` (`wewnątrz <div.card-body>`) → zrzut wstawia prawdziwy Bootstrapowy alert w podglądzie i czysty JSX do `src/App.jsx`.
   2. Przełączenie na zakładkę **Klasy** dla przycisku `Kliknij` → podgląd po najechaniu (`btn-danger`), kliknięcie `btn-success` (automatyczna podmiana `btn-primary`) oraz dodanie `btn-lg` — natychmiastowa aktualizacja podglądu i kodu w `App.jsx:12`.
7. **Jaki ton pasuje?**  
   `polished` / `default` w języku polskim (spójnym z polskim interfejsem wtyczki i `README.md`): dynamiczne wejścia na mocnych akcentach muzyki, potem długie, czytelne zatrzymania na prawdziwym interfejsie.
8. **Źródłowe pliki wykorzystane bezpośrednio:**  
   - `media/logo.jpg`, `media/icon.svg`
   - `media/vendor/bootstrap/css/bootstrap.min.css` (Bootstrap 5.3.9)
   - `media/designer.js` (kolory `#252526`, `#0d6efd`, układ `Przybornik`, zakładki `Elementy` / `Klasy`, ramka `.box.inside`, znacznik `.sel`)
   - `example-react-app/src/App.jsx`, `example-react-app/src/components/Card.jsx`, `src/toolbox.js`
9. **Jednolinijkowy podpis do publikacji (`share-copy.txt`):**  
   Podgląd Reacta w VS Code połączony z projektantem Bootstrap 5 jak w WPF — przeciągasz komponent na podgląd, a czysty JSX trafia prosto do pliku, w 100% offline.

---

## 2. Identyfikacja wizualna

- **Format:** `1920×1080` (`landscape`), `30 fps`, całkowity czas: **`20.50 s`** (`615` klatek).
- **Paleta:**
  - Tło studia i edytora VS Code: `#0e1117`, `#1e1e1e`, Przybornik `#252526` (`media/designer.js`)
  - Akcent projektanta: Bootstrap Blue `#0d6efd`
  - Akcent marki ZSERN: Crimson `#D1001F` (z `media/logo.jpg`)
  - Akcent Reacta: `#61dafb` (`example-react-app/src/App.css`)
  - Powierzchnia podglądu / plansza końcowa: `#ffffff` / `#f8f9fa` (`galleryBanner`)
- **Typografia:** `Inter` / `Inter Display` (UI i nagłówki) + `JetBrains Mono` (kod JSX i klasy Bootstrapa).
- **Warstwa audio-reaktywna:** subtelna — wyliczona z RMS ścieżki muzycznej (`brag-output/work/rms.json`) moduluje miękką poświatę tła i halo wokół logo (bez wykresów i equalizerów).

---

## 3. Ścieżka muzyczna i synchronizacja (Beat Sync)

- **Utwór:** `happy-beats-business-moves-vol-11-by-ende-dot-app.mp3`
- **Licencja:** `Music: Sascha Ende, ende.app (CC BY 4.0)`
- **Tempo:** `114.84 BPM`
- **SFX (Kenney, CC0):**
  - `sfx/impact/impactSoft_medium_001.ogg` — przejścia scen (`3.70s`, `10.01s`, `14.76s`)
  - `sfx/interface/click_003.ogg` — chwycenie elementu i kliknięcia (`4.23s`, `10.54s`, `12.65s`, `13.18s`)
  - `sfx/interface/switch_007.ogg` — podgląd klasy po najechaniu (`11.06s`, `12.12s`)
  - `sfx/casino/card-slide-1.ogg` — wejście 3 kart możliwości na siatce bitu (`15.28s`, `15.81s`, `16.34s`)
  - `sfx/impact/impactBell_heavy_000.ogg` — wstawienie JSX (`6.34s`) i finałowa plansza marki (`17.91s`)

---

## 4. Scenopis (20.50 s = 615 klatek @ 30 fps)

| Scena | Czas | Długość | Akcja wizualna & synchronizacja | Tekst na ekranie (czas zatrzymania) |
|---|---|---|---|---|
| **1. Hook** | `0.00s – 3.70s` | `3.70s` | Wejście ikony wtyczki (`icon.svg`) i sygnetu ZSERN (`logo.jpg`), poświata reaktywna z RMS. Na mocny akcent `1.60s` (`// beat-locked: 1.60s`) wjeżdża główny nagłówek i trzyma się wyraźnie do `3.50s`. | `VS CODE EXTENSION · 100% OFFLINE`<br>**`React + Bootstrap 5. Jak w projektancie WPF.`**<br>`Przeciągasz komponent na podgląd — czysty JSX trafia do pliku.` (`> 1.9s` czytania) |
| **2. Projektant Drag & Drop** | `3.70s – 10.01s` | `6.31s` | Czyste wejście (`// beat-locked: 3.70s`) okna VS Code: pasek aktywności (`icon.svg`) + **Przybornik** (`Elementy`) + edytor `src/App.jsx` + **Podgląd** (`Tryb projektowania`, Bootstrap 5.3.9). `4.23s` kursor chwyta **`Alert`**, `5.80s` (`// beat-locked: 5.80s`) podświetla `.box.inside` (`wewnątrz <div.card-body>`), `6.34s` (`// beat-locked: 6.34s`) upuszcza → prawdziwy Alert pojawia się w karcie, a kod w `App.jsx:15` dopisuje `<div className="alert alert-primary" ...>`. | `Przeciągnij z Przybornika → czysty JSX trafia do App.jsx` + pełne zatrzymanie po zrzucie `6.80s–9.84s` (`3.0s`) |
| **3. Zakładka Klasy na żywo** | `10.01s – 14.76s` | `4.75s` | Przejście (`// beat-locked: 10.01s`) do przybliżonego widoku **Przybornik → Klasy** + podgląd przycisku `Kliknij` + pasek `App.jsx:12`. `10.54s` zaznaczenie `.sel`, `11.06s` najechanie `btn-danger` (podgląd na żywo na czerwono), `12.12s` najechanie `btn-success`, `12.65s` (`// beat-locked: 12.65s`) kliknięcie `btn-success` (auto-podmiana `btn-primary`!), `13.18s` kliknięcie `btn-lg`. | `Zakładka Klasy — podgląd po najechaniu, konflikty podmieniają się same` (`3.9s` ekspozycji, `1.2s` zatrzymania po ostatnim kliknięciu) |
| **4. Możliwości Offline** | `14.76s – 17.91s` | `3.15s` | 3 karty bento wchodzą po kolei na siatce bitu (`// beat-grid: 15.28s, 15.81s, 16.34s`) i zostają razem na ekranie do `17.74s` (`1.4s`). | 1) **`36 + 9`** · `36 elementów i 9 importów` · `Wbudowany Bootstrap 5.3.9 + Bootstrap Icons 1.13.2`<br>2) **`0 CDN`** · `100% offline` · `esbuild spakowany w .vsix · działa bez internetu`<br>3) **`Ctrl+Alt+H`** · `Ukrywanie do zrzutów` · `Chowa i przywraca całą wtyczkę jednym skrótem` |
| **5. Outro marki** | `17.91s – 20.50s` | `2.59s` | Przejście na akcent `17.91s` (`// beat-locked: 17.91s`) na jasną planszę (`#f8f9fa`): duże logo `media/logo.jpg`, nazwa i ID w Marketplace. Pełne zatrzymanie `18.30s–20.50s` (`2.2s`). | **`Bootstrap Suggestioner`**<br>`ZSERN-Enterprises.bootstrap-suggestioner`<br>`Visual Studio Code Marketplace · Free · MIT` |

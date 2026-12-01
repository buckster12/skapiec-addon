# Skąpiec Plus

Rozszerzenie przeglądarki dodające do [skapiec.pl](https://www.skapiec.pl) brakujące funkcje konta użytkownika — bez backendu, wszystko lokalnie w przeglądarce.

Projekt na własny użytek (lokalna przeglądarka: Firefox, opcjonalnie Chrome).

## Funkcje

| # | Funkcja | Status |
|---|---------|--------|
| 1 | **Ulubione** — dodawanie/usuwanie produktów z listy wyników i strony produktu, osobna lista | ✅ |
| 2 | **Automatyczny e-mail** — uzupełnianie adresu w formularzu alertu cenowego (bez wysyłania) | ✅ |
| 3 | **Moje alerty** — lokalny rejestr utworzonych alertów cenowych | ✅ |
| 4 | **Zapisane wyszukiwania** — szybki dostęp z popupu | ✅ |
| 5 | **Ostatnio oglądane** — historia odwiedzonych produktów (z możliwością wyłączenia) | ✅ |
| 6 | **Kopia zapasowa** — eksport/import wszystkich danych do pliku JSON (strona opcji) | ✅ |

## Stack

- [WXT](https://wxt.dev) + TypeScript, Manifest V3
- Vanilla JS/CSS (bez frameworka UI)
- Jeden kod źródłowy, osobne buildy dla Firefoksa i Chrome'a

## Zasady

- Brak backendu i telemetrii; dane w `browser.storage.local` (dane) i `browser.storage.sync` (ustawienia).
- Minimalne uprawnienia: `storage` + content script tylko dla `skapiec.pl`.
- Selektory DOM w jednym miejscu (`src/lib/selectors.ts`), oparte na rzeczywistym DOM-ie — patrz [docs/DOM.md](docs/DOM.md).
- Interfejs po polsku, wygląd zgodny z natywnym UI Skąpca.
- Import/eksport danych w JSON (`about:addons` → Skąpiec Plus → Opcje, albo ⚙ w panelu). Plik kopii: `{ app: "skapiec-plus", version: 1, settings, favorites, alerts, savedSearches, recent }`; przy imporcie niepoprawne wpisy i linki spoza skapiec.pl są pomijane.

## Plan prac

1. ✅ Szkielet projektu (WXT, TypeScript, ESLint, Vitest), pusty content script, build Firefox/Chrome.
2. ✅ Warstwa danych: typy, storage, centralne selektory, parsowanie produktów (testy na fixture'ach z prawdziwego HTML).
3. ✅ Panel „Mój Skąpiec”: przycisk w nagłówku strony, przechodzący w pływający przycisk w prawym górnym rogu po przewinięciu; rozwijany panel z zakładkami Ulubione / Alerty / Wyszukiwania / Ostatnie.
4. ✅ Ulubione — ♡ na kartach (siatka i lista), przycisk na stronie produktu, ostatnia znana cena.
5. ✅ Automatyczny e-mail — ustawienia (⚙) w panelu, wypełnianie obu wariantów formularza alertu, bez wysyłania.
6. ✅ Moje alerty — zapis po wysłaniu formularza, potwierdzenie/usunięcie z linku w mailu, plakietka nad „Historia cen”.
7. ✅ Zapisane wyszukiwania + popup — przycisk „Zapisz wyszukiwanie” na stronie wyników, popup z wyszukiwarką i tymi samymi zakładkami co panel.
8. ✅ Ostatnio oglądane — zapis odwiedzonych stron produktów, usuwanie pojedynczych wpisów, w ⚙ włącznik i limit historii.
9. ✅ Strona opcji — ustawienia, liczniki danych, eksport do JSON, import (dołącz / zastąp) z walidacją pliku, usuwanie wszystkich danych. Otwierana z ⚙ w panelu i popupie (link z content scriptu idzie przez skrypt w tle).
10. Buildy produkcyjne, instalacja w przeglądarce.

## Rozwój

Wymagania: Node.js ≥ 22.

```sh
npm install           # instaluje zależności i generuje typy WXT (.wxt/)
npm run dev:firefox   # Firefox z załadowanym rozszerzeniem i hot-reload
npm run dev           # to samo dla Chrome
npm run check         # tsc + ESLint + Vitest
npm run lint:firefox  # walidacja manifestu i kodu przez web-ext lint
npm run e2e:firefox -- '<url skapiec.pl>'  # prawdziwy Firefox (headless, czysty profil) + stan UI rozszerzenia
```

## Buildy

```sh
npm run build:firefox   # → .output/firefox-mv3/
npm run build           # → .output/chrome-mv3/
npm run zip:firefox     # paczka .zip do podpisania w AMO
npm run zip             # paczka .zip dla Chrome
```

### Instalacja lokalna

- **Chrome / Brave:** `chrome://extensions` → „Tryb dewelopera” → „Załaduj rozpakowane” → `.output/chrome-mv3`.
- **Firefox (tymczasowo):** `about:debugging#/runtime/this-firefox` → „Załaduj tymczasowy dodatek” → `.output/firefox-mv3/manifest.json`. Znika po restarcie przeglądarki.
- **Firefox (na stałe):** wymaga podpisu Mozilli (kanał *unlisted*, bez publikacji w katalogu) — opis zostanie dodany w etapie 9.

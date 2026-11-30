# Skąpiec Plus

Rozszerzenie przeglądarki dodające do [skapiec.pl](https://www.skapiec.pl) brakujące funkcje konta użytkownika — bez backendu, wszystko lokalnie w przeglądarce.

Projekt na własny użytek (lokalna przeglądarka: Firefox, opcjonalnie Chrome).

## Funkcje

| # | Funkcja | Status |
|---|---------|--------|
| 1 | **Ulubione** — dodawanie/usuwanie produktów z listy wyników i strony produktu, osobna lista | ⏳ MVP |
| 2 | **Automatyczny e-mail** — uzupełnianie adresu w formularzu alertu cenowego (bez wysyłania) | ⏳ MVP |
| 3 | **Moje alerty** — lokalny rejestr utworzonych alertów cenowych | ⏳ |
| 4 | **Zapisane wyszukiwania** — szybki dostęp z popupu | ⏳ |
| 5 | **Ostatnio oglądane** — historia odwiedzonych produktów (z możliwością wyłączenia) | ⏳ |

## Stack

- [WXT](https://wxt.dev) + TypeScript, Manifest V3
- Vanilla JS/CSS (bez frameworka UI)
- Jeden kod źródłowy, osobne buildy dla Firefoksa i Chrome'a

## Zasady

- Brak backendu i telemetrii; dane w `browser.storage.local` (dane) i `browser.storage.sync` (ustawienia).
- Minimalne uprawnienia: `storage` + content script tylko dla `skapiec.pl`.
- Selektory DOM w jednym miejscu, oparte na rzeczywistym DOM-ie — patrz [docs/DOM.md](docs/DOM.md).
- Interfejs po polsku, wygląd zgodny z natywnym UI Skąpca.
- Import/eksport danych w JSON.

## Plan prac

1. Szkielet projektu (WXT, TypeScript, ESLint, Vitest), pusty content script, build Firefox/Chrome.
2. Warstwa danych: typy, storage, centralne selektory.
3. Ulubione.
4. Automatyczny e-mail.
5. Moje alerty.
6. Zapisane wyszukiwania + popup.
7. Ostatnio oglądane.
8. Panel opcji, import/eksport JSON.
9. Buildy produkcyjne, instalacja w przeglądarce.

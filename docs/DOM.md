# skapiec.pl — notatki z analizy DOM

Zebrane 2026-11-30 z SSR HTML (desktop UA) i bundli JS (`ocdn.eu/front/p4/...`).
Jeszcze **nie** zweryfikowane w wyrenderowanej przeglądarce — do sprawdzenia przy pierwszym uruchomieniu.

Strona to SSR React (Ringier „p4”), hydratacja po stronie klienta, modale przez ReactModal (portal w `body`).
Nawigacja między stronami — zwykłe przeładowania (linki `<a href>`).

## Typy stron

| Strona | URL |
|---|---|
| Produkt | `/site/cat/<catId>/comp/<productId>` |
| Wyszukiwarka | `/szukaj?query=<q>` (+ np. `&categoryId=a2`) |
| Kategoria | `/cat/200-telefony-komorkowe.html`, `/cat/200/1.13` (filtry) |
| Przekierowanie do sklepu | `/site/red/<shopId>/<productId>/<offerId>` |

ID produktu = liczba po `/comp/`.

## Karty produktów na listach

### Siatka (wyszukiwarka, domyślnie) — `.product-box-narrow-container`

```html
<div class="col product-item">
  <div class="product-box-narrow-container">                       <!-- position: relative -->
    <a href="/site/cat/200/comp/952872056" class="product-box-narrow-link" aria-label="…"></a>  <!-- pusty link-nakładka na całą kartę -->
    <div class="product-box-narrow">
      <div class="product-box-narrow__photo-box">
        <div class="product-box-narrow__photo-box-image"><img src="…"></div>
        <div class="product-box-narrow__photo-box-badges"></div>
      </div>
      <a href="/site/cat/200/comp/952872056" class="product-box-narrow__title"><h2 title="Nazwa">Nazwa</h2></a>
      <div class="product-box-narrow__price">od <span class="price …">4 479<!-- -->,00 zł</span>…</div>
      …
```

### Lista (kategorie; przełącznik „lines” w wyszukiwarce — do sprawdzenia) — `.product-box-wide-d`

```html
<div class="product-box-wide-d">
  <a class="product-box-wide-d-container" href="/site/cat/200/comp/952872056" aria-label="…"></a>   <!-- nakładka -->
  <div class="product-box-wide-d-image"><a …><img src="…"></a><div class="product-box-wide-d-badges"></div></div>
  <div class="product-box-wide-d-main">
    <div class="product-box-wide-d-desc">
      <a href="/site/cat/200/comp/…"><h2 class="product-box-wide-d-main__title">Nazwa</h2></a>
      <div class="product-box-wide-d-price">od <span class="price …">4 479,00 zł</span>…</div>
```

**Uwaga:**
- Karty mają pusty link-nakładkę na całą powierzchnię → przycisk „ulubione” musi mieć wyższy `z-index` oraz `preventDefault()` + `stopPropagation()`.
- Karty z jedną ofertą linkują bezpośrednio do `/site/red/<shop>/<productId>/<offer>` — brak linku do strony produktu w DOM (w stanie strony jest `/site/cat/<cat>/comp/<id>`, ale nie wolno go syntetyzować).
- Cena w tekście zawiera komentarze React (`<!-- -->`) i spacje nierozdzielające; parsować `textContent`.

## Strona produktu

```html
<div class="box box--lg product-top-section">
  <div class="image">…<img src="…"></div>
  <div class="main">
    <div class="main__info">
      <a class="gtm_or_title" href="/site/red/…"><h1 class="name">Nazwa</h1></a>
      <div class="rating md product-top-section__rating">…</div>
      <a class="… best-offer …"> <span class="label">Promowana oferta:</span> <span class="price …">1 799,00 zł</span> …</a>
    </div>
    <div class="main__price-history price-history-section">
      <h2>Historia cen</h2> … <img alt="Sprawdź historię i ustaw alert cenowy"> …
```

- `best-offer` to **promowana** oferta, nie zawsze najniższa.
- Najniższa cena: stan strony `window.__APP__` → `"minPrice":1799` (pierwsze wystąpienie = bieżący produkt), niedostępny bezpośrednio z content scriptu (izolowany świat). JSON-LD `Product` (sku = productId) zawiera listę ofert, ale ceny mogą się różnić od wyświetlanych (1845 vs 1 799) — na stronie są też bloki JSON-LD innych produktów.
- Lista ofert: `.product-offer`, cena `.product-offer__pricing-and-cta__price`.

## Wyszukiwarka

- Formularz w nagłówku: `form.search-content__form[action="/szukaj"]`, `input[name="query"]`.
- Nagłówek wyników: `.search-page__header` → `.search-page__header--left` (przełącznik `.view-type`, `.page-details`).

## Alert cenowy (chunk `1942.b0bff3.js`, lazy)

Otwierany z sekcji „Historia cen” (modal `PRICE_HISTORY_MODAL`). Dwa warianty formularza:

**Nowy** — `form.price-alert-form` (react-hook-form, `mode: "onChange"`, przycisk wyłączony dopóki formularz niepoprawny):
- radio `name="priceRange"`: wartości `cena−5%`, `−15%`, `−25%`, `"custom"`
- `input[name="price"][aria-label="price"]` — oczekiwana cena (ustawiana z radio)
- `input[name="email"][aria-label="email"]` (komponent `Input`, `class="input input--small"`)
- submit: `button.gtm_ua_ph_submit` „Ustaw alert”
- przy montowaniu: `reset({ email: "", price, priceRange })` — może nadpisać zbyt wczesne wypełnienie

**Stary** — `form.price-alert-form-old`:
- `input[type="email"][name="email"][aria-label="email"]`, `input[aria-label="price"]`
- submit „Powiadom mnie”

**Uwaga:** na każdej stronie jest też `form.newsletter-form` z `input[name="email"]` — nie wypełniać! Selektor zawsze zawężony do formularza alertu.

Wypełnianie: ustawić wartość przez natywny setter `HTMLInputElement.prototype.value` i wysłać bubbling `input` (+ `change`).

### Przepływ

1. Submit → `POST /alert-cenowy/create` (JSON `{ email, price, productId }`, nagłówek `X-Requested-With: XMLHttpRequest`).
2. Hook `post` rozwiązuje się przy **każdej** odpowiedzi JSON (także błędzie) → otwiera modal `.price-alert-modal-confirm` („Jeszcze tylko potwierdzenie adresu e-mail.”). Czyli modal = „wysłano, oczekuje na potwierdzenie”, nie gwarancja sukcesu.
3. Link z maila wraca na stronę z hashem `#…?popup=<status>&cena=<cena>`:
   - `alert-cenowy-potwierdzony` → modal `.price-alert-modal-success`
   - `alert-cenowy-usuniety` → `.price-alert-modal-removed`
   - `alert-cenowy-nie-ustawiony&blad=<msg>` → `.price-alert-modal-failed`
   Strona usuwa hash (`history.pushState`) w efekcie po hydratacji → czytać w content scripcie `document_start`.
4. Cenę docelową trzeba złapać z formularza przy `submit` — modal potwierdzenia jej nie zawiera.

## Styl natywny

- Font: `Lato, Arial, sans-serif`; tło strony `#f7f8fa`; karty `#fff`, `border-radius: 4px`.
- Primary `#0c6ff9` (hover `#084690`), secondary/tekst cen `#084690`, szary ikon `#6e7687`, obramowanie inputów `#d3d7de`, czerwony `#da3c0c`.
- Przyciski: `.button.button--primary|--transparent.button--md.button--fw-500`, `border-radius: 8px`.
- Ikony: font `skapiec-icons`, klasy `skp-ico skp-ico-<nazwa>` (m.in. `heart`, `bell`, `bookmark`, `star`), modyfikatory `skp-ico--size-<n>`, `skp-ico--color-primary|secondary`.

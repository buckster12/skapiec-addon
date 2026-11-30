/**
 * Wszystkie selektory DOM skapiec.pl w jednym miejscu.
 * Źródło i przykłady markupu: docs/DOM.md. Przy zmianie layoutu Skąpca poprawiać tylko tutaj.
 */
export const SEL = {
  header: {
    root: 'header.header',
    partial: 'header.header .header__partial',
    searchForm: 'form.search-content__form',
    searchInput: 'form.search-content__form input[name="query"]',
    /** Wybrana kategoria w wyszukiwarce (np. „Telefony komórkowe”). */
    searchCategory: 'form.search-content__form .search-categories .dropdown__placeholder',
  },

  /** Karty produktów na listach (wyszukiwarka, kategorie). */
  card: {
    /** Kontenery kart — do nich wstrzykujemy przycisk „ulubione”. */
    roots: ['.product-box-narrow-container', '.product-box-wide-d'].join(','),
    /** Pusty link-nakładka na całą kartę (pierwszy link w karcie). */
    overlayLink: 'a.product-box-narrow-link, a.product-box-wide-d-container',
    title: '.product-box-narrow__title h2, .product-box-wide-d-main__title',
    image: '.product-box-narrow__photo-box-image img, .product-box-wide-d-image img',
    price: '.product-box-narrow__price .price, .product-box-wide-d-price .price',
  },

  product: {
    topSection: '.product-top-section',
    name: '.product-top-section h1.name',
    image: '.product-top-section .image img',
    info: '.product-top-section .main__info',
    rating: '.product-top-section__rating',
    /** Ceny ofert na liście — bierzemy minimum. */
    offerPrices: '.product-offer__pricing-and-cta__price',
    /** Promowana oferta — fallback, gdy lista ofert jeszcze się nie wyrenderowała. */
    bestOfferPrice: '.product-top-section .best-offer .price',
    priceHistory: '.price-history-section',
    priceHistoryHeader: '.price-history-section__header',
  },

  search: {
    header: '.search-page__header',
    headerLeft: '.search-page__header--left',
  },

  /** Formularze alertu cenowego (chunk lazy, modal). NIE mylić z form.newsletter-form! */
  alert: {
    forms: 'form.price-alert-form, form.price-alert-form-old',
    email: 'input[aria-label="email"]',
    price: 'input[aria-label="price"]',
    confirmModal: '.price-alert-modal-confirm',
  },
} as const;

/** Wzorce URL-i. */
export const URLS = {
  origin: 'https://www.skapiec.pl',
  /** `/site/cat/<catId>/comp/<productId>` */
  productPath: /^\/site\/cat\/\d+\/comp\/(\d+)\/?$/,
  /** `/site/red/<shopId>/<productId>/<offerId>` — przekierowanie do sklepu. */
  redirectPath: /^\/site\/red\/\d+\/(\d+)\/\d+/,
  searchPath: /^\/szukaj\/?$/,
} as const;

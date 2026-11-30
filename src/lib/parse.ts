import { SEL, URLS } from './selectors';
import type { ProductRef } from './types';

/** „4 479,00 zł” / „od 1 799,00 zł” → 4479 / 1799. Zwraca undefined, gdy brak liczby. */
export function parsePrice(text: string | null | undefined): number | undefined {
  if (!text) return undefined;
  const m = text.replace(/[\s\u00a0\u202f]/g, '').match(/\d+(?:[.,]\d+)?/);
  if (!m) return undefined;
  const n = Number(m[0].replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

/** Format jak na Skąpcu: 1799 → „1 799,00 zł”. */
export function formatPrice(n: number): string {
  return (
    n.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }).replace(/[\u00a0\u202f]/g, ' ') +
    ' zł'
  );
}

function toUrl(href: string, base: string = URLS.origin): URL | undefined {
  try {
    return new URL(href, base);
  } catch {
    return undefined;
  }
}

/** ID produktu z linku do strony produktu albo przekierowania do sklepu. */
export function productIdFromUrl(href: string): string | undefined {
  const url = toUrl(href);
  if (!url) return undefined;
  return url.pathname.match(URLS.productPath)?.[1] ?? url.pathname.match(URLS.redirectPath)?.[1];
}

/** Czy URL to strona produktu (`/site/cat/<cat>/comp/<id>`). */
export function isProductPageUrl(href: string): boolean {
  const url = toUrl(href);
  return !!url && URLS.productPath.test(url.pathname);
}

export function isSearchPageUrl(href: string): boolean {
  const url = toUrl(href);
  return !!url && URLS.searchPath.test(url.pathname);
}

function text(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Dane produktu z karty na liście wyników / kategorii. */
export function extractCardProduct(card: Element): ProductRef | undefined {
  const link = card.querySelector<HTMLAnchorElement>(SEL.card.overlayLink);
  const href = link?.getAttribute('href');
  if (!href) return undefined;
  const id = productIdFromUrl(href);
  if (!id) return undefined;
  const titleEl = card.querySelector(SEL.card.title);
  const name = titleEl?.getAttribute('title') || text(titleEl) || link?.getAttribute('aria-label') || '';
  const img = card.querySelector<HTMLImageElement>(SEL.card.image);
  return {
    id,
    url: toUrl(href)!.href,
    name,
    image: img?.getAttribute('src') || undefined,
    price: parsePrice(card.querySelector(SEL.card.price)?.textContent),
  };
}

/** Dane produktu ze strony produktu. */
export function extractProductPage(doc: Document, href: string): ProductRef | undefined {
  const url = toUrl(href);
  const id = url?.pathname.match(URLS.productPath)?.[1];
  if (!url || !id) return undefined;
  const name = text(doc.querySelector(SEL.product.name));
  if (!name) return undefined;
  const offerPrices = [...doc.querySelectorAll(SEL.product.offerPrices)]
    .map((el) => parsePrice(el.textContent))
    .filter((n): n is number => n !== undefined);
  const price = offerPrices.length
    ? Math.min(...offerPrices)
    : parsePrice(doc.querySelector(SEL.product.bestOfferPrice)?.textContent);
  return {
    id,
    url: url.origin + url.pathname,
    name,
    image: doc.querySelector<HTMLImageElement>(SEL.product.image)?.getAttribute('src') || undefined,
    price,
  };
}

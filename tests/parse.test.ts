import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extractCardProduct,
  extractProductPage,
  formatPrice,
  isProductPageUrl,
  isSearchPageUrl,
  parsePrice,
  productIdFromUrl,
} from '../src/lib/parse';
import { SEL } from '../src/lib/selectors';

const fixture = (name: string) => readFileSync(join(process.cwd(), 'tests/fixtures', name), 'utf8');

function mount(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body;
}

describe('parsePrice', () => {
  it.each([
    ['4 479,00 zł', 4479],
    ['od 1\u00a0799,00 zł', 1799],
    ['1 709,05', 1709.05],
    ['12,5 zł', 12.5],
    ['999', 999],
  ])('%s → %d', (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
  });

  it('returns undefined without digits', () => {
    expect(parsePrice('brak')).toBeUndefined();
    expect(parsePrice(null)).toBeUndefined();
  });
});

describe('formatPrice', () => {
  it('formats like Skąpiec', () => {
    expect(formatPrice(1799)).toBe('1 799,00 zł');
    expect(formatPrice(12.5)).toBe('12,50 zł');
  });
});

describe('URL helpers', () => {
  it('extracts product id from product and redirect URLs', () => {
    expect(productIdFromUrl('/site/cat/200/comp/927187529')).toBe('927187529');
    expect(productIdFromUrl('https://www.skapiec.pl/site/cat/200/comp/927187529')).toBe('927187529');
    expect(productIdFromUrl('https://www.skapiec.pl/site/red/7928/972745983/413867364')).toBe('972745983');
    expect(productIdFromUrl('/cat/200-telefony-komorkowe.html')).toBeUndefined();
  });

  it('detects page types', () => {
    expect(isProductPageUrl('https://www.skapiec.pl/site/cat/200/comp/927187529')).toBe(true);
    expect(isProductPageUrl('https://www.skapiec.pl/szukaj?query=x')).toBe(false);
    expect(isSearchPageUrl('https://www.skapiec.pl/szukaj?query=iphone')).toBe(true);
    expect(isSearchPageUrl('https://www.skapiec.pl/')).toBe(false);
  });
});

describe('extractCardProduct', () => {
  it('reads a grid (narrow) card from search', () => {
    const card = mount(fixture('search-card-narrow.html')).querySelector(SEL.card.roots)!;
    expect(extractCardProduct(card)).toEqual({
      id: '952872056',
      url: 'https://www.skapiec.pl/site/cat/200/comp/952872056',
      name: 'Apple iPhone 17 Pro 256GB Kosmiczny pomarańcz',
      image: expect.stringContaining('https://ocdn.eu/'),
      price: 4479,
    });
  });

  it('reads a single-offer card (redirect link, no product page)', () => {
    const card = mount(fixture('search-card-single-offer.html')).querySelector(SEL.card.roots)!;
    const p = extractCardProduct(card)!;
    expect(p.id).toBe('972745983');
    expect(p.url).toBe('https://www.skapiec.pl/site/red/7928/972745983/413867364');
    expect(p.name).toContain('iPhone 15 Pro');
    expect(p.price).toBeGreaterThan(0);
  });

  it('reads a list (wide) card from category', () => {
    const card = mount(fixture('category-card-wide.html')).querySelector(SEL.card.roots)!;
    const p = extractCardProduct(card)!;
    expect(p.id).toBe('952872056');
    expect(p.url).toBe('https://www.skapiec.pl/site/cat/200/comp/952872056');
    expect(p.name).toBe('Apple iPhone 17 Pro 256GB Kosmiczny pomarańcz');
    expect(p.price).toBe(4479);
    expect(p.image).toContain('https://ocdn.eu/');
  });
});

describe('extractProductPage', () => {
  const href = 'https://www.skapiec.pl/site/cat/200/comp/927187529';

  it('falls back to promoted offer price without offer list', () => {
    mount(fixture('product-top-section.html'));
    expect(extractProductPage(document, href)).toEqual({
      id: '927187529',
      url: href,
      name: 'Apple iPhone 15 5G 128GB Różowy',
      image: expect.stringContaining('https://ocdn.eu/'),
      price: 1799,
    });
  });

  it('uses the lowest offer price when offers are rendered', () => {
    const offer = (p: string) =>
      `<span class="price product-offer__pricing-and-cta__price">${p}<!-- -->,00 zł</span>`;
    mount(fixture('product-top-section.html') + offer('1 845') + offer('1 749') + offer('1 849'));
    expect(extractProductPage(document, href)?.price).toBe(1749);
  });

  it('ignores non-product URLs', () => {
    mount(fixture('product-top-section.html'));
    expect(extractProductPage(document, 'https://www.skapiec.pl/szukaj?query=x')).toBeUndefined();
  });
});

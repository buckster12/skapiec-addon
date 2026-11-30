import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { mergeSeen, toggleFavorite } from '../src/lib/favorites';
import { favoritesItem } from '../src/lib/storage';
import type { Favorite } from '../src/lib/types';
import { initFavorites } from '../src/modules/favorites';

const fixture = (name: string) => readFileSync(join(process.cwd(), 'tests/fixtures', name), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const PRODUCT_URL = 'https://www.skapiec.pl/site/cat/200/comp/927187529';

let ac: AbortController;
beforeEach(() => {
  fakeBrowser.reset();
  ac = new AbortController();
  history.replaceState(null, '', '/');
});
afterEach(() => ac.abort());

describe('toggleFavorite', () => {
  it('adds with price snapshot, then removes', async () => {
    const p = { id: '1', url: 'u', name: 'n', price: 100 };
    expect(await toggleFavorite(p, 5)).toBe(true);
    expect(await favoritesItem.getValue()).toEqual([
      { ...p, addedAt: 5, priceAtAdd: 100, priceUpdatedAt: 5 },
    ]);
    expect(await toggleFavorite(p)).toBe(false);
    expect(await favoritesItem.getValue()).toEqual([]);
  });
});

describe('mergeSeen', () => {
  const fav: Favorite = {
    id: '1',
    url: 'https://www.skapiec.pl/site/red/1/1/2',
    name: 'A',
    price: 100,
    priceAtAdd: 100,
    addedAt: 1,
  };

  it('returns undefined when nothing changed', () => {
    expect(mergeSeen([fav], [{ id: '1', url: fav.url, name: 'A', price: 100 }])).toBeUndefined();
    expect(mergeSeen([fav], [{ id: '2', url: 'x', name: 'B', price: 1 }])).toBeUndefined();
  });

  it('updates price and upgrades redirect URL to product page', () => {
    const next = mergeSeen(
      [fav],
      [{ id: '1', url: 'https://www.skapiec.pl/site/cat/9/comp/1', name: 'A', price: 90 }],
      7,
    )!;
    expect(next[0]).toMatchObject({
      price: 90,
      priceAtAdd: 100,
      priceUpdatedAt: 7,
      url: 'https://www.skapiec.pl/site/cat/9/comp/1',
    });
  });
});

describe('favorites on listing pages', () => {
  beforeEach(() => {
    document.body.innerHTML = [
      fixture('search-card-narrow.html'),
      fixture('search-card-single-offer.html'),
      fixture('category-card-wide.html').replace(/952872056/g, '111'),
    ].join('');
  });

  it('adds one heart per card, without duplicates after re-renders', async () => {
    await initFavorites(ac.signal);
    expect(document.querySelectorAll('.skp-plus-fav--card')).toHaveLength(3);
    document.body.append(document.createElement('div')); // mutacja → ponowny przebieg
    await wait(200);
    expect(document.querySelectorAll('.skp-plus-fav--card')).toHaveLength(3);
  });

  it('heart is placed above the overlay link and does not navigate', async () => {
    await initFavorites(ac.signal);
    const btn = document.querySelector<HTMLButtonElement>('.skp-plus-fav--card')!;
    expect(btn.parentElement?.classList.contains('product-box-narrow-container')).toBe(true);
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    let bubbled = false;
    document.body.addEventListener('click', () => (bubbled = true), { once: true });
    btn.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(bubbled).toBe(false);
  });

  it('toggles favorite from a card and syncs state', async () => {
    await initFavorites(ac.signal);
    const btn = document.querySelector<HTMLButtonElement>('[data-product-id="952872056"]')!;
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    btn.click();
    await wait(10);
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(await favoritesItem.getValue()).toMatchObject([
      { id: '952872056', name: 'Apple iPhone 17 Pro 256GB Kosmiczny pomarańcz', price: 4479, priceAtAdd: 4479 },
    ]);

    await favoritesItem.setValue([]); // np. usunięte z panelu
    await wait(10);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('refreshes last known price of favorites seen on the page', async () => {
    await favoritesItem.setValue([
      { id: '952872056', url: 'u', name: 'X', price: 5000, priceAtAdd: 5000, addedAt: 1 },
    ]);
    await initFavorites(ac.signal);
    await wait(10);
    expect((await favoritesItem.getValue())[0]).toMatchObject({ price: 4479, priceAtAdd: 5000 });
  });

  it('cleans up on abort', async () => {
    await initFavorites(ac.signal);
    ac.abort();
    expect(document.querySelectorAll('.skp-plus-fav')).toHaveLength(0);
  });
});

describe('favorites on product page', () => {
  beforeEach(() => {
    history.replaceState(null, '', new URL(PRODUCT_URL).pathname);
    document.body.innerHTML = fixture('product-top-section.html');
  });

  it('inserts button after rating and toggles', async () => {
    await initFavorites(ac.signal);
    const btn = document.querySelector<HTMLButtonElement>('.skp-plus-fav--page')!;
    expect(btn.previousElementSibling?.classList.contains('product-top-section__rating')).toBe(true);
    expect(btn.textContent).toBe('Dodaj do ulubionych');
    btn.click();
    await wait(10);
    expect(btn.textContent).toBe('W ulubionych');
    expect(await favoritesItem.getValue()).toMatchObject([
      { id: '927187529', name: 'Apple iPhone 15 5G 128GB Różowy', price: 1799, url: PRODUCT_URL },
    ]);
  });
});

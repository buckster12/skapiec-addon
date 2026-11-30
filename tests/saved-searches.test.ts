import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { normalizeSearchUrl, searchLabel, toggleSavedSearch } from '../src/lib/searches';
import { savedSearchesItem } from '../src/lib/storage';
import { mountPopup } from '../src/entrypoints/popup/main';
import { initSavedSearches } from '../src/modules/saved-searches';

const fixture = (name: string) => readFileSync(join(process.cwd(), 'tests/fixtures', name), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('normalizeSearchUrl', () => {
  it('keeps search params, drops paging and tracking, sorts', () => {
    expect(
      normalizeSearchUrl('https://www.skapiec.pl/szukaj?query=iphone%2015&page=3&utm_source=x&categoryId=a2'),
    ).toBe('https://www.skapiec.pl/szukaj?categoryId=a2&query=iphone+15');
    expect(normalizeSearchUrl('/szukaj?query=+pixel+')).toBe('https://www.skapiec.pl/szukaj?query=pixel');
  });

  it('rejects non-search pages and empty queries', () => {
    expect(normalizeSearchUrl('https://www.skapiec.pl/szukaj?query=')).toBeUndefined();
    expect(normalizeSearchUrl('https://www.skapiec.pl/szukaj')).toBeUndefined();
    expect(normalizeSearchUrl('https://www.skapiec.pl/cat/200-telefony-komorkowe.html')).toBeUndefined();
  });
});

describe('searchLabel', () => {
  it('adds category only when the search is narrowed', () => {
    expect(searchLabel('https://www.skapiec.pl/szukaj?query=iphone+15', 'Telefony')).toBe('iphone 15');
    expect(searchLabel('https://www.skapiec.pl/szukaj?categoryId=a2&query=iphone+15', 'RTV')).toBe('iphone 15 · RTV');
  });
});

describe('toggleSavedSearch', () => {
  beforeEach(() => fakeBrowser.reset());

  it('saves once per normalized URL and toggles off', async () => {
    expect(await toggleSavedSearch('/szukaj?query=iphone%2015&page=2', undefined, 5)).toBe(true);
    expect(await savedSearchesItem.getValue()).toEqual([
      {
        id: 'query=iphone+15',
        url: 'https://www.skapiec.pl/szukaj?query=iphone+15',
        query: 'iphone 15',
        label: 'iphone 15',
        createdAt: 5,
      },
    ]);
    expect(await toggleSavedSearch('/szukaj?query=iphone%2015')).toBe(false);
    expect(await savedSearchesItem.getValue()).toEqual([]);
  });
});

describe('save button on the search page', () => {
  let ac: AbortController;
  beforeEach(() => {
    fakeBrowser.reset();
    ac = new AbortController();
    document.body.innerHTML = fixture('header.html') + fixture('search-header.html');
  });
  afterEach(() => ac.abort());

  it('is added once next to the results count and toggles', async () => {
    history.replaceState(null, '', '/szukaj?query=iphone%2015');
    await initSavedSearches(ac.signal);
    const btns = document.querySelectorAll<HTMLButtonElement>('.search-page__header--left .skp-plus-save-search');
    expect(btns).toHaveLength(1);
    const btn = btns[0]!;
    expect(btn.textContent).toBe('Zapisz wyszukiwanie');
    btn.click();
    await wait(10);
    expect(btn.textContent).toBe('Zapisane');
    expect((await savedSearchesItem.getValue())[0]?.label).toBe('iphone 15');

    await savedSearchesItem.setValue([]); // usunięte z panelu
    await wait(10);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('is not shown outside the search page', async () => {
    history.replaceState(null, '', '/cat/200-telefony-komorkowe.html');
    await initSavedSearches(ac.signal);
    expect(document.querySelector('.skp-plus-save-search')).toBeNull();
  });
});

describe('popup', () => {
  let ac: AbortController;
  beforeEach(async () => {
    fakeBrowser.reset();
    ac = new AbortController();
    document.body.innerHTML = '<div id="app"></div>';
    await savedSearchesItem.setValue([
      { id: 'query=pixel', url: 'https://www.skapiec.pl/szukaj?query=pixel', query: 'pixel', label: 'pixel', createdAt: 1 },
    ]);
  });
  afterEach(() => ac.abort());

  it('opens on saved searches and opens links in a new tab', async () => {
    const create = vi.spyOn(fakeBrowser.tabs, 'create').mockResolvedValue({} as never);
    vi.spyOn(window, 'close').mockImplementation(() => {});
    mountPopup(document.getElementById('app')!, ac.signal);
    await wait(10);
    const link = document.querySelector<HTMLAnchorElement>('.item__link')!;
    expect(link.textContent).toBe('pixel');
    link.click();
    expect(create).toHaveBeenCalledWith({ url: 'https://www.skapiec.pl/szukaj?query=pixel', active: true });
  });

  it('searches Skąpiec from the popup', async () => {
    const create = vi.spyOn(fakeBrowser.tabs, 'create').mockResolvedValue({} as never);
    vi.spyOn(window, 'close').mockImplementation(() => {});
    mountPopup(document.getElementById('app')!, ac.signal);
    document.querySelector<HTMLInputElement>('.popup-search__input')!.value = ' ekspres do kawy ';
    document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(create).toHaveBeenCalledWith({
      url: 'https://www.skapiec.pl/szukaj?query=ekspres%20do%20kawy',
      active: true,
    });
  });
});

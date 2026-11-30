import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { favoritesItem, getSettings, updateList, updateSettings } from '../src/lib/storage';
import { DEFAULT_SETTINGS } from '../src/lib/types';

beforeEach(() => fakeBrowser.reset());

describe('settings', () => {
  it('returns defaults when empty', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('merges patches and stores in sync', async () => {
    await updateSettings({ email: 'a@b.pl' });
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, email: 'a@b.pl' });
    expect(await fakeBrowser.storage.sync.get('settings')).toHaveProperty('settings.email', 'a@b.pl');
  });

  it('fills keys missing from older stored settings', async () => {
    await fakeBrowser.storage.sync.set({ settings: { email: 'x@y.pl' } });
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, email: 'x@y.pl' });
  });
});

describe('lists', () => {
  it('stores favorites in local storage', async () => {
    await updateList(favoritesItem, (l) => [...l, { id: '1', url: 'u', name: 'n', addedAt: 1 }]);
    expect(await favoritesItem.getValue()).toHaveLength(1);
    expect(await fakeBrowser.storage.local.get('favorites')).toHaveProperty('favorites');
  });
});

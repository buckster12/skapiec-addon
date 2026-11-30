import { storage } from 'wxt/utils/storage';
import {
  DEFAULT_SETTINGS,
  type Favorite,
  type PriceAlert,
  type RecentItem,
  type SavedSearch,
  type Settings,
} from './types';

/**
 * Ustawienia — małe, w storage.sync (synchronizują się z kontem przeglądarki).
 * Dane — w storage.local (brak limitu 8 KB/element jak w sync).
 */
export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: DEFAULT_SETTINGS,
});

export const favoritesItem = storage.defineItem<Favorite[]>('local:favorites', { fallback: [] });
export const alertsItem = storage.defineItem<PriceAlert[]>('local:alerts', { fallback: [] });
export const savedSearchesItem = storage.defineItem<SavedSearch[]>('local:savedSearches', {
  fallback: [],
});
export const recentItem = storage.defineItem<RecentItem[]>('local:recent', { fallback: [] });

export async function getSettings(): Promise<Settings> {
  // Uzupełnia brakujące klucze po aktualizacji rozszerzenia.
  return { ...DEFAULT_SETTINGS, ...(await settingsItem.getValue()) };
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await settingsItem.setValue(next);
  return next;
}

/** Atomowa (w obrębie jednego kontekstu) modyfikacja listy. */
export async function updateList<T>(
  item: { getValue(): Promise<T[]>; setValue(v: T[]): Promise<void> },
  fn: (list: T[]) => T[],
): Promise<T[]> {
  const next = fn(await item.getValue());
  await item.setValue(next);
  return next;
}

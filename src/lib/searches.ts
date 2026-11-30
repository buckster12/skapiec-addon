import { URLS } from './selectors';
import { savedSearchesItem, updateList } from './storage';
import type { SavedSearch } from './types';

/** Parametry, które nie zmieniają samego wyszukiwania (paginacja, kampanie). */
const IGNORED_PARAMS = [/^page$/, /^utm_/, /^gclid$/, /^fbclid$/];

/**
 * Kanoniczny URL wyszukiwania: tylko /szukaj z niepustym `query`, bez paginacji i utm,
 * parametry posortowane — żeby ten sam wynik nie zapisywał się dwa razy.
 */
export function normalizeSearchUrl(href: string): string | undefined {
  let url: URL;
  try {
    url = new URL(href, URLS.origin);
  } catch {
    return undefined;
  }
  if (!URLS.searchPath.test(url.pathname)) return undefined;
  const query = url.searchParams.get('query')?.trim();
  if (!query) return undefined;
  // forEach zamiast [...entries()] — w content scripcie Firefoksa iterator URLSearchParams
  // (Xray) nie jest iterowalny: „searchParams.entries() is not iterable”.
  const params: [string, string][] = [];
  url.searchParams.forEach((v, k) => {
    if (v !== '' && !IGNORED_PARAMS.some((re) => re.test(k))) params.push([k, k === 'query' ? v.trim() : v]);
  });
  params.sort(([a], [b]) => a.localeCompare(b));
  return `${URLS.origin}/szukaj?${new URLSearchParams(params).toString()}`;
}

/** „iphone 15” albo „iphone 15 · Telefony komórkowe”, gdy wyszukiwanie zawężone do kategorii. */
export function searchLabel(normalizedUrl: string, categoryName?: string): string {
  const url = new URL(normalizedUrl);
  const query = url.searchParams.get('query') ?? '';
  const category = url.searchParams.has('categoryId') ? categoryName?.trim() : undefined;
  return category ? `${query} · ${category}` : query;
}

export function searchId(normalizedUrl: string): string {
  return normalizedUrl.slice(normalizedUrl.indexOf('?') + 1);
}

/** Zapisuje lub usuwa wyszukiwanie. Zwraca true, gdy po operacji jest zapisane. */
export async function toggleSavedSearch(
  href: string,
  categoryName?: string,
  now = Date.now(),
): Promise<boolean> {
  const url = normalizeSearchUrl(href);
  if (!url) return false;
  const id = searchId(url);
  let saved = false;
  await updateList(savedSearchesItem, (list): SavedSearch[] => {
    if (list.some((s) => s.id === id)) return list.filter((s) => s.id !== id);
    saved = true;
    const query = new URL(url).searchParams.get('query') ?? '';
    return [...list, { id, url, query, label: searchLabel(url, categoryName), createdAt: now }];
  });
  return saved;
}

import { isProductPageUrl } from './parse';
import { favoritesItem, updateList } from './storage';
import type { Favorite, ProductRef } from './types';

export async function getFavorites(): Promise<Favorite[]> {
  return favoritesItem.getValue();
}

/** Dodaje lub usuwa produkt. Zwraca nowy stan (true = w ulubionych). */
export async function toggleFavorite(product: ProductRef, now = Date.now()): Promise<boolean> {
  let added = false;
  await updateList(favoritesItem, (list) => {
    if (list.some((f) => f.id === product.id)) return list.filter((f) => f.id !== product.id);
    added = true;
    return [...list, { ...product, addedAt: now, priceAtAdd: product.price, priceUpdatedAt: now }];
  });
  return added;
}

/**
 * Odświeża dane ulubionych na podstawie produktów widocznych na stronie:
 * ostatnia znana cena, brakująca nazwa/zdjęcie, link do strony produktu zamiast przekierowania do sklepu.
 * Zapisuje tylko przy faktycznej zmianie.
 */
export function mergeSeen(list: Favorite[], seen: ProductRef[], now = Date.now()): Favorite[] | undefined {
  const byId = new Map(seen.map((p) => [p.id, p]));
  let changed = false;
  const next = list.map((f) => {
    const p = byId.get(f.id);
    if (!p) return f;
    const upd: Favorite = { ...f };
    if (p.price !== undefined && p.price !== f.price) {
      upd.price = p.price;
      upd.priceUpdatedAt = now;
    }
    if (p.name && !f.name) upd.name = p.name;
    if (p.image && !f.image) upd.image = p.image;
    if (isProductPageUrl(p.url) && !isProductPageUrl(f.url)) upd.url = p.url;
    if (JSON.stringify(upd) !== JSON.stringify(f)) changed = true;
    return upd;
  });
  return changed ? next : undefined;
}

export async function refreshFavorites(seen: ProductRef[]): Promise<void> {
  if (!seen.length) return;
  const list = await favoritesItem.getValue();
  const next = mergeSeen(list, seen);
  if (next) await favoritesItem.setValue(next);
}

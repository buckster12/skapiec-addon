import { getSettings, recentItem, updateList } from './storage';
import type { ProductRef, RecentItem } from './types';

/** Dopuszczalne limity historii (wybór w ustawieniach). */
export const RECENT_LIMITS = [20, 50, 100, 200] as const;

/**
 * Dopisuje produkt na początek historii: ten sam produkt nie występuje dwa razy,
 * brakujące dane (zdjęcie, cena) uzupełnia z poprzedniego wpisu, nadmiar ponad limit odcina.
 */
export function recordView(list: RecentItem[], product: ProductRef, now: number, limit: number): RecentItem[] {
  const prev = list.find((r) => r.id === product.id);
  const entry: RecentItem = {
    ...product,
    image: product.image ?? prev?.image,
    price: product.price ?? prev?.price,
    viewedAt: now,
  };
  return [entry, ...list.filter((r) => r.id !== product.id)].slice(0, Math.max(0, limit));
}

/** Zapisuje wizytę na stronie produktu, jeśli historia jest włączona. Zwraca true, gdy zapisano. */
export async function trackRecentView(product: ProductRef, now = Date.now()): Promise<boolean> {
  const { trackRecent, recentLimit } = await getSettings();
  if (!trackRecent) return false;
  await updateList(recentItem, (list) => recordView(list, product, now, recentLimit));
  return true;
}

/** Przycina historię po zmniejszeniu limitu. */
export async function trimRecent(limit: number): Promise<void> {
  const list = await recentItem.getValue();
  if (list.length > limit) await recentItem.setValue(list.slice(0, limit));
}

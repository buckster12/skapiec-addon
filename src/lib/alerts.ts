import type { PriceAlert, ProductRef } from './types';

/**
 * Link z maila `/alert-cenowy/potwierdz/<token>` przekierowuje (302) na
 * `/site/cat/<cat>/comp/<id>#?popup=alert-cenowy-potwierdzony&cena=1519.05`.
 * Strona usuwa ten hash po hydratacji, więc czytamy go w content scripcie na document_start.
 */
export type AlertHashEvent =
  | { type: 'confirmed'; price?: number }
  | { type: 'removed'; price?: number }
  | { type: 'failed'; error?: string };

export function parseAlertHash(hash: string): AlertHashEvent | undefined {
  const q = hash.indexOf('?');
  if (q < 0) return undefined;
  const params = new URLSearchParams(hash.slice(q + 1));
  const popup = params.get('popup') ?? '';
  const cena = params.get('cena');
  const price = cena !== null && cena !== '' && Number.isFinite(Number(cena)) ? Number(cena) : undefined;
  if (popup.includes('alert-cenowy-potwierdzony')) return { type: 'confirmed', price };
  if (popup.includes('alert-cenowy-usuniety')) return { type: 'removed', price };
  if (popup.includes('alert-cenowy-nie-ustawiony')) return { type: 'failed', error: params.get('blad') ?? undefined };
  return undefined;
}

const samePrice = (a: number, b: number | undefined) => b !== undefined && Math.abs(a - b) < 0.01;
const newest = (list: PriceAlert[]) => [...list].sort((a, b) => b.createdAt - a.createdAt)[0];

export interface SubmittedAlert {
  product: ProductRef;
  targetPrice: number;
  email: string;
}

/** Formularz wysłany i Skąpiec pokazał „potwierdź adres e-mail” → alert oczekujący. */
export function addSubmitted(list: PriceAlert[], s: SubmittedAlert, now = Date.now()): PriceAlert[] {
  // Ponowne ustawienie tego samego alertu (ten sam produkt, e-mail i cena) — odświeżamy, bez duplikatu.
  const existing = list.find(
    (a) =>
      a.productId === s.product.id &&
      a.email === s.email &&
      a.status !== 'removed' &&
      samePrice(a.targetPrice, s.targetPrice),
  );
  const alert: PriceAlert = {
    id: existing?.id ?? `${s.product.id}-${now}`,
    productId: s.product.id,
    productName: s.product.name,
    productUrl: s.product.url,
    image: s.product.image,
    targetPrice: s.targetPrice,
    priceAtCreate: s.product.price,
    email: s.email,
    createdAt: now,
    status: existing?.status === 'confirmed' ? 'confirmed' : 'pending',
  };
  return existing ? list.map((a) => (a === existing ? alert : a)) : [...list, alert];
}

/**
 * Zdarzenie z hasha (potwierdzenie / usunięcie) dla produktu ze strony.
 * Gdy nie mamy lokalnego wpisu (np. alert ustawiony przed instalacją rozszerzenia lub na innym
 * urządzeniu), przy potwierdzeniu tworzymy nowy — nazwę uzupełni `enrichAlerts` po załadowaniu strony.
 */
export function applyHashEvent(
  list: PriceAlert[],
  event: AlertHashEvent,
  page: { productId: string; productUrl: string; email: string },
  now = Date.now(),
): PriceAlert[] | undefined {
  if (event.type === 'failed') return undefined;
  const forProduct = list.filter((a) => a.productId === page.productId);
  const byPrice = event.price !== undefined ? forProduct.filter((a) => samePrice(a.targetPrice, event.price)) : [];

  if (event.type === 'confirmed') {
    const target =
      newest(byPrice.filter((a) => a.status === 'pending')) ??
      newest(byPrice) ??
      (event.price === undefined ? newest(forProduct.filter((a) => a.status === 'pending')) : undefined);
    if (target) {
      if (target.status === 'confirmed') return undefined; // ponowne kliknięcie linku
      return list.map((a) => (a === target ? { ...a, status: 'confirmed', statusChangedAt: now } : a));
    }
    if (event.price === undefined) return undefined;
    return [
      ...list,
      {
        id: `${page.productId}-${now}`,
        productId: page.productId,
        productName: '',
        productUrl: page.productUrl,
        targetPrice: event.price,
        email: page.email,
        createdAt: now,
        status: 'confirmed',
        statusChangedAt: now,
      },
    ];
  }

  // removed
  const active = (byPrice.length ? byPrice : forProduct).filter((a) => a.status !== 'removed');
  const target = newest(active);
  if (!target) return undefined;
  return list.map((a) => (a === target ? { ...a, status: 'removed', statusChangedAt: now } : a));
}

/** Uzupełnia nazwę/zdjęcie/link alertów utworzonych z hasha, gdy jesteśmy na stronie produktu. */
export function enrichAlerts(list: PriceAlert[], product: ProductRef): PriceAlert[] | undefined {
  let changed = false;
  const next = list.map((a) => {
    if (a.productId !== product.id || (a.productName && a.image)) return a;
    changed = true;
    return {
      ...a,
      productName: a.productName || product.name,
      image: a.image ?? product.image,
      productUrl: product.url,
      priceAtCreate: a.priceAtCreate ?? product.price,
    };
  });
  return changed ? next : undefined;
}

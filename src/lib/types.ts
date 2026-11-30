/** Podstawowe dane produktu odczytane ze strony. */
export interface ProductRef {
  /** ID produktu Skąpca (liczba z `/comp/<id>`), jako string. */
  id: string;
  /** Link do strony produktu (lub przekierowania do sklepu, gdy produkt ma jedną ofertę). */
  url: string;
  name: string;
  image?: string;
  /** Najniższa znana cena w zł. */
  price?: number;
}

export interface Favorite extends ProductRef {
  addedAt: number;
  /** Cena w momencie dodania — do pokazania zmiany. */
  priceAtAdd?: number;
  /** Kiedy ostatnio odświeżono `price`. */
  priceUpdatedAt?: number;
}

/**
 * pending   — formularz wysłany, Skąpiec wysłał maila z potwierdzeniem
 * confirmed — użytkownik kliknął link z maila (`popup=alert-cenowy-potwierdzony`)
 * removed   — alert usunięty linkiem z maila (`popup=alert-cenowy-usuniety`)
 */
export type AlertStatus = 'pending' | 'confirmed' | 'removed';

export interface PriceAlert {
  id: string;
  productId: string;
  productName: string;
  productUrl: string;
  image?: string;
  targetPrice: number;
  /** Cena produktu w chwili ustawienia alertu. */
  priceAtCreate?: number;
  email: string;
  createdAt: number;
  status: AlertStatus;
  statusChangedAt?: number;
}

export interface SavedSearch {
  id: string;
  label: string;
  /** Pełny URL wyszukiwania (z filtrami). */
  url: string;
  query: string;
  createdAt: number;
}

export interface RecentItem extends ProductRef {
  viewedAt: number;
}

export interface Settings {
  email: string;
  autoFillEmail: boolean;
  trackRecent: boolean;
  recentLimit: number;
}

export const DEFAULT_SETTINGS: Settings = {
  email: '',
  autoFillEmail: true,
  trackRecent: true,
  recentLimit: 50,
};

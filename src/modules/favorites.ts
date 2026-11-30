import { refreshFavorites, toggleFavorite } from '../lib/favorites';
import { onDomChange } from '../lib/observe';
import { extractCardProduct, extractProductPage } from '../lib/parse';
import { SEL } from '../lib/selectors';
import { favoritesItem } from '../lib/storage';
import type { ProductRef } from '../lib/types';
import { icon } from '../ui/icons';
import './favorites.css';

/** Atrybut na kontenerach, w których już jest nasz przycisk — chroni przed duplikatami. */
const MARK = 'data-skp-plus-fav';
const BTN_CLASS = 'skp-plus-fav';

const LABEL_ADD = 'Dodaj do ulubionych';
const LABEL_REMOVE = 'Usuń z ulubionych';

function setButtonState(btn: HTMLButtonElement, active: boolean): void {
  btn.setAttribute('aria-pressed', String(active));
  const label = active ? LABEL_REMOVE : LABEL_ADD;
  btn.title = label;
  btn.setAttribute('aria-label', label);
  const text = btn.querySelector('.skp-plus-fav__text');
  if (text) text.textContent = active ? 'W ulubionych' : LABEL_ADD;
}

function createButton(product: ProductRef, variant: 'card' | 'page', isFav: boolean): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `${BTN_CLASS} ${BTN_CLASS}--${variant}`;
  btn.dataset.productId = product.id;
  const iconEl = document.createElement('span');
  iconEl.className = 'skp-plus-fav__icon';
  iconEl.innerHTML = icon('heart', variant === 'card' ? 20 : 18); // stały markup SVG
  btn.append(iconEl);
  if (variant === 'page') {
    const text = document.createElement('span');
    text.className = 'skp-plus-fav__text';
    btn.append(text);
  }
  setButtonState(btn, isFav);

  // Karta ma link-nakładkę na całą powierzchnię — nie pozwalamy kliknięciu nawigować.
  const stop = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  btn.addEventListener('mousedown', (e) => e.stopPropagation());
  btn.addEventListener('click', async (e) => {
    stop(e);
    // Przy kliknięciu bierzemy świeże dane (cena mogła się zmienić po hydratacji).
    const fresh = (variant === 'card' ? extractCardProduct(btn.parentElement!) : undefined) ?? product;
    const active = await toggleFavorite(fresh);
    setButtonState(btn, active);
  });
  return btn;
}

/** Wstrzykuje przyciski w nowe karty; zwraca produkty widoczne na stronie. */
function decorateCards(favIds: Set<string>): ProductRef[] {
  const seen: ProductRef[] = [];
  for (const card of document.querySelectorAll<HTMLElement>(SEL.card.roots)) {
    const product = extractCardProduct(card);
    if (!product) continue;
    seen.push(product);
    if (card.hasAttribute(MARK) && card.querySelector(`:scope > .${BTN_CLASS}`)) continue;
    card.setAttribute(MARK, '');
    if (getComputedStyle(card).position === 'static') card.classList.add('skp-plus-relative');
    card.append(createButton(product, 'card', favIds.has(product.id)));
  }
  return seen;
}

function decorateProductPage(favIds: Set<string>): ProductRef | undefined {
  const product = extractProductPage(document, location.href);
  if (!product) return undefined;
  const info = document.querySelector<HTMLElement>(SEL.product.info);
  if (info && !info.querySelector(`.${BTN_CLASS}--page`)) {
    const btn = createButton(product, 'page', favIds.has(product.id));
    const rating = info.querySelector(SEL.product.rating);
    if (rating) rating.after(btn);
    else info.append(btn);
  }
  return product;
}

function syncButtons(favIds: Set<string>): void {
  for (const btn of document.querySelectorAll<HTMLButtonElement>(`.${BTN_CLASS}`)) {
    setButtonState(btn, favIds.has(btn.dataset.productId ?? ''));
  }
}

export async function initFavorites(signal: AbortSignal): Promise<void> {
  let favIds = new Set((await favoritesItem.getValue()).map((f) => f.id));
  let lastSeenKey = '';

  onDomChange(() => {
    const seen = decorateCards(favIds);
    const page = decorateProductPage(favIds);
    if (page) seen.push(page);
    // Aktualizacja „ostatniej znanej ceny” tylko gdy zestaw widocznych produktów/cen się zmienił.
    const key = seen.map((p) => `${p.id}:${p.price ?? ''}`).join(',');
    if (key !== lastSeenKey) {
      lastSeenKey = key;
      void refreshFavorites(seen);
    }
  }, signal);

  const unwatch = favoritesItem.watch((list) => {
    favIds = new Set(list.map((f) => f.id));
    syncButtons(favIds);
  });
  signal.addEventListener('abort', () => {
    unwatch();
    document.querySelectorAll(`.${BTN_CLASS}`).forEach((el) => el.remove());
    document.querySelectorAll(`[${MARK}]`).forEach((el) => el.removeAttribute(MARK));
  });
}

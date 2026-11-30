import { formatPrice } from '../lib/parse';
import type { AlertStatus, Favorite, PriceAlert, RecentItem, SavedSearch } from '../lib/types';
import { h, trusted } from './dom';
import { formatDate, relativeTime } from './format';
import { icon } from './icons';

export type TabId = 'favorites' | 'alerts' | 'searches' | 'recent';

export interface PanelData {
  favorites: Favorite[];
  alerts: PriceAlert[];
  searches: SavedSearch[];
  recent: RecentItem[];
}

export interface PanelActions {
  removeFavorite(id: string): void;
  removeAlert(id: string): void;
  removeSearch(id: string): void;
  clearRecent(): void;
}

export const TABS: { id: TabId; label: string; count: (d: PanelData) => number }[] = [
  { id: 'favorites', label: 'Ulubione', count: (d) => d.favorites.length },
  { id: 'alerts', label: 'Alerty', count: (d) => d.alerts.filter((a) => a.status !== 'removed').length },
  { id: 'searches', label: 'Wyszukiwania', count: (d) => d.searches.length },
  { id: 'recent', label: 'Ostatnie', count: (d) => d.recent.length },
];

const STATUS_LABEL: Record<AlertStatus, string> = {
  pending: 'Czeka na potwierdzenie e-mail',
  confirmed: 'Aktywny',
  removed: 'Usunięty',
};

function empty(text: string): HTMLElement {
  return h('p', { class: 'empty' }, text);
}

function removeButton(title: string, onClick: () => void): HTMLButtonElement {
  const btn = h('button', { type: 'button', class: 'icon-btn', title, 'aria-label': title });
  btn.append(trusted('span', 'icon', icon('x', 16)));
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return btn;
}

function thumb(src: string | undefined): HTMLElement {
  return src ? h('img', { class: 'thumb', src, alt: '', loading: 'lazy' }) : h('span', { class: 'thumb' });
}

function priceChange(now?: number, before?: number): HTMLElement | null {
  if (now === undefined || before === undefined || now === before) return null;
  const down = now < before;
  const pct = Math.round((Math.abs(now - before) / before) * 100);
  return h(
    'span',
    { class: `change ${down ? 'change--down' : 'change--up'}`, title: `Przy dodaniu: ${formatPrice(before)}` },
    `${down ? '↓' : '↑'} ${pct || '<1'}%`,
  );
}

export function favoritesView(list: Favorite[], actions: PanelActions): HTMLElement {
  if (!list.length) return empty('Brak ulubionych. Kliknij ♡ przy produkcie, aby go dodać.');
  return h(
    'ul',
    { class: 'list' },
    ...[...list]
      .sort((a, b) => b.addedAt - a.addedAt)
      .map((f) =>
        h(
          'li',
          { class: 'item' },
          h(
            'a',
            { class: 'item__link', href: f.url },
            thumb(f.image),
            h(
              'span',
              { class: 'item__body' },
              h('span', { class: 'item__name', title: f.name }, f.name),
              h(
                'span',
                { class: 'item__meta' },
                f.price !== undefined ? h('span', { class: 'price' }, formatPrice(f.price)) : null,
                priceChange(f.price, f.priceAtAdd),
              ),
            ),
          ),
          removeButton('Usuń z ulubionych', () => actions.removeFavorite(f.id)),
        ),
      ),
  );
}

export function alertsView(list: PriceAlert[], actions: PanelActions): HTMLElement {
  if (!list.length) return empty('Brak alertów. Ustaw alert cenowy w sekcji „Historia cen” na stronie produktu.');
  return h(
    'ul',
    { class: 'list' },
    ...[...list]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((a) =>
        h(
          'li',
          { class: `item${a.status === 'removed' ? ' item--muted' : ''}` },
          h(
            'a',
            { class: 'item__link', href: a.productUrl },
            thumb(a.image),
            h(
              'span',
              { class: 'item__body' },
              h('span', { class: 'item__name', title: a.productName }, a.productName),
              h(
                'span',
                { class: 'item__meta' },
                h('span', { class: 'price' }, `≤ ${formatPrice(a.targetPrice)}`),
                h('span', { class: `badge badge--${a.status}` }, STATUS_LABEL[a.status]),
              ),
              h('span', { class: 'item__sub' }, `${formatDate(a.createdAt)} · ${a.email}`),
            ),
          ),
          removeButton('Usuń z listy (nie anuluje alertu w Skąpcu)', () => actions.removeAlert(a.id)),
        ),
      ),
  );
}

export function searchesView(list: SavedSearch[], actions: PanelActions): HTMLElement {
  if (!list.length) return empty('Brak zapisanych wyszukiwań. Użyj przycisku „Zapisz wyszukiwanie” na stronie wyników.');
  return h(
    'ul',
    { class: 'list' },
    ...[...list]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((s) =>
        h(
          'li',
          { class: 'item item--compact' },
          h(
            'a',
            { class: 'item__link', href: s.url },
            trusted('span', 'item__icon', icon('search', 18)),
            h('span', { class: 'item__body' }, h('span', { class: 'item__name', title: s.url }, s.label)),
          ),
          removeButton('Usuń wyszukiwanie', () => actions.removeSearch(s.id)),
        ),
      ),
  );
}

export function recentView(list: RecentItem[], actions: PanelActions): HTMLElement {
  if (!list.length) return empty('Historia jest pusta.');
  const clear = h('button', { type: 'button', class: 'link-btn' }, 'Wyczyść historię');
  clear.addEventListener('click', () => actions.clearRecent());
  return h(
    'div',
    {},
    h(
      'ul',
      { class: 'list' },
      ...[...list]
        .sort((a, b) => b.viewedAt - a.viewedAt)
        .map((r) =>
          h(
            'li',
            { class: 'item' },
            h(
              'a',
              { class: 'item__link', href: r.url },
              thumb(r.image),
              h(
                'span',
                { class: 'item__body' },
                h('span', { class: 'item__name', title: r.name }, r.name),
                h(
                  'span',
                  { class: 'item__meta' },
                  r.price !== undefined ? h('span', { class: 'price' }, formatPrice(r.price)) : null,
                  h('span', { class: 'item__sub' }, relativeTime(r.viewedAt)),
                ),
              ),
            ),
          ),
        ),
    ),
    h('div', { class: 'panel__actions' }, clear),
  );
}

export function tabView(tab: TabId, data: PanelData, actions: PanelActions): HTMLElement {
  switch (tab) {
    case 'favorites':
      return favoritesView(data.favorites, actions);
    case 'alerts':
      return alertsView(data.alerts, actions);
    case 'searches':
      return searchesView(data.searches, actions);
    case 'recent':
      return recentView(data.recent, actions);
  }
}

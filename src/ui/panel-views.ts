import { formatPrice } from '../lib/parse';
import { RECENT_LIMITS } from '../lib/recent';
import type { AlertStatus, Favorite, PriceAlert, RecentItem, SavedSearch, Settings } from '../lib/types';
import { h } from './dom';
import { formatDate, relativeTime } from './format';
import { iconSpan } from './icons';

export type TabId = 'favorites' | 'alerts' | 'searches' | 'recent' | 'settings';

export interface PanelData {
  favorites: Favorite[];
  alerts: PriceAlert[];
  searches: SavedSearch[];
  recent: RecentItem[];
  settings: Settings;
}

export interface PanelActions {
  removeFavorite(id: string): void;
  removeAlert(id: string): void;
  removeSearch(id: string): void;
  removeRecent(id: string): void;
  clearRecent(): void;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  /** Strona opcji (kopia zapasowa); brak — link nie jest pokazywany (np. na samej stronie opcji). */
  openOptions?: () => void;
}

/** Zakładki z listami; zakładka ustawień (⚙) jest osobno, bez licznika. */
export const TABS: { id: Exclude<TabId, 'settings'>; label: string; count: (d: PanelData) => number }[] = [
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
  btn.append(iconSpan('icon', 'x', 16));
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
              h('span', { class: 'item__name', title: a.productName }, a.productName || `Produkt #${a.productId}`),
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
            iconSpan('item__icon', 'search', 18),
            h('span', { class: 'item__body' }, h('span', { class: 'item__name', title: s.url }, s.label)),
          ),
          removeButton('Usuń wyszukiwanie', () => actions.removeSearch(s.id)),
        ),
      ),
  );
}

export function recentView(list: RecentItem[], settings: Settings, actions: PanelActions): HTMLElement {
  const off = settings.trackRecent
    ? null
    : h('p', { class: 'notice' }, 'Zapisywanie historii jest wyłączone — włączysz je w ustawieniach (⚙).');
  if (!list.length) return off ?? empty('Historia jest pusta. Tu pojawią się produkty, które oglądasz na Skąpcu.');
  const clear = h('button', { type: 'button', class: 'link-btn' }, 'Wyczyść historię');
  clear.addEventListener('click', () => actions.clearRecent());
  return h(
    'div',
    {},
    off,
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
            removeButton('Usuń z historii', () => actions.removeRecent(r.id)),
          ),
        ),
    ),
    h('div', { class: 'panel__actions' }, clear),
  );
}

const EMAIL_RE = /^\S+@\S+\.\S+$/; // ten sam wzorzec co w formularzu Skąpca

export function settingsView(
  settings: Settings,
  actions: Pick<PanelActions, 'updateSettings' | 'openOptions'>,
): HTMLElement {
  const status = h('span', { class: 'field__status', 'aria-live': 'polite' });
  const email = h('input', {
    type: 'email',
    class: 'input',
    id: 'skp-plus-email',
    value: settings.email,
    placeholder: 'np. jan@example.pl',
    autocomplete: 'email',
  });
  const saveEmail = async () => {
    const value = email.value.trim();
    if (value && !EMAIL_RE.test(value)) {
      status.textContent = 'Niepoprawny adres e-mail';
      status.className = 'field__status field__status--error';
      return;
    }
    if (value === settings.email) return;
    await actions.updateSettings({ email: value });
    settings = { ...settings, email: value };
    status.textContent = value ? 'Zapisano ✓' : 'Usunięto';
    status.className = 'field__status field__status--ok';
  };
  email.addEventListener('change', () => void saveEmail());
  email.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void saveEmail();
  });

  const autoFill = h('input', { type: 'checkbox', id: 'skp-plus-autofill', checked: settings.autoFillEmail });
  autoFill.addEventListener('change', () => void actions.updateSettings({ autoFillEmail: autoFill.checked }));

  const track = h('input', { type: 'checkbox', id: 'skp-plus-track-recent', checked: settings.trackRecent });
  track.addEventListener('change', () => void actions.updateSettings({ trackRecent: track.checked }));

  const limit = h(
    'select',
    { class: 'select', id: 'skp-plus-recent-limit', 'aria-label': 'Limit historii' },
    ...RECENT_LIMITS.map((n) => h('option', { value: String(n), selected: n === settings.recentLimit }, String(n))),
  );
  limit.addEventListener('change', () => void actions.updateSettings({ recentLimit: Number(limit.value) }));

  return h(
    'div',
    { class: 'settings' },
    h(
      'div',
      { class: 'field' },
      h('label', { class: 'field__label', for: 'skp-plus-email' }, 'Adres e-mail do alertów cenowych'),
      email,
      status,
    ),
    h(
      'label',
      { class: 'check' },
      autoFill,
      h(
        'span',
        {},
        'Automatycznie wpisuj e-mail w formularzu alertu cenowego',
        h('small', {}, 'Formularz nigdy nie jest wysyłany automatycznie.'),
      ),
    ),
    h(
      'label',
      { class: 'check' },
      track,
      h(
        'span',
        {},
        'Zapisuj ostatnio oglądane produkty',
        h('small', {}, 'Historia jest przechowywana tylko w tej przeglądarce.'),
      ),
    ),
    h(
      'div',
      { class: 'field field--inline' },
      h('label', { class: 'field__label', for: 'skp-plus-recent-limit' }, 'Pamiętaj ostatnich produktów'),
      limit,
    ),
    actions.openOptions ? optionsLink(actions.openOptions) : null,
  );
}

function optionsLink(open: () => void): HTMLElement {
  const btn = h('button', { type: 'button', class: 'link-btn options-link' }, 'Kopia zapasowa (import/eksport JSON) →');
  btn.addEventListener('click', () => open());
  return btn;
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
      return recentView(data.recent, data.settings, actions);
    case 'settings':
      return settingsView(data.settings, actions);
  }
}

import { SEL } from '../lib/selectors';
import {
  alertsItem,
  favoritesItem,
  getSettings,
  recentItem,
  savedSearchesItem,
  settingsItem,
  updateList,
  updateSettings,
} from '../lib/storage';
import { DEFAULT_SETTINGS } from '../lib/types';
import { h, trusted } from './dom';
import { icon } from './icons';
import panelCss from './panel.css?inline';
import { TABS, tabView, type PanelActions, type PanelData, type TabId } from './panel-views';

export const HOST_TAG = 'skapiec-plus-panel';
const PANEL_GAP = 4;

/**
 * Przycisk „Mój Skąpiec” + rozwijany panel.
 * Siedzi w nagłówku strony; gdy nagłówek zniknie z widoku, przechodzi w tryb pływający (prawy górny róg).
 * Shadow DOM izoluje style od strony.
 */
export function mountPanel(signal: AbortSignal): void {
  if (document.querySelector(HOST_TAG)) return; // bez duplikatów

  const host = document.createElement(HOST_TAG);
  const root = host.attachShadow({ mode: 'open' });
  root.append(h('style', {}, panelCss));

  const badge = h('span', { class: 'launcher__badge', hidden: true });
  const launcher = h(
    'button',
    { type: 'button', class: 'launcher', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
    trusted('span', 'icon', icon('user', 18)),
    h('span', { class: 'launcher__label' }, 'Mój Skąpiec'),
    badge,
  );

  const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
  const body = h('div', { class: 'panel__body', role: 'tabpanel' });
  const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zamknij', title: 'Zamknij' });
  closeBtn.append(trusted('span', 'icon', icon('x', 18)));
  const panel = h(
    'div',
    { class: 'panel', role: 'dialog', 'aria-label': 'Mój Skąpiec', hidden: true },
    h('div', { class: 'panel__header' }, h('h2', { class: 'panel__title' }, 'Mój Skąpiec'), closeBtn),
    tabsEl,
    body,
  );
  root.append(launcher, panel);

  // ---------- Stan ----------
  let activeTab: TabId = 'favorites';
  let data: PanelData = { favorites: [], alerts: [], searches: [], recent: [], settings: DEFAULT_SETTINGS };

  const actions: PanelActions = {
    removeFavorite: (id) => void updateList(favoritesItem, (l) => l.filter((x) => x.id !== id)),
    removeAlert: (id) => void updateList(alertsItem, (l) => l.filter((x) => x.id !== id)),
    removeSearch: (id) => void updateList(savedSearchesItem, (l) => l.filter((x) => x.id !== id)),
    clearRecent: () => void recentItem.setValue([]),
    updateSettings: async (patch) => void (await updateSettings(patch)),
  };

  /** `body: false` — nie przebudowuj treści (np. żeby pole w ustawieniach nie straciło fokusu). */
  function render({ body: rebuildBody = true } = {}) {
    const favCount = data.favorites.length;
    badge.textContent = String(favCount);
    badge.hidden = favCount === 0;
    launcher.title = favCount ? `Ulubione: ${favCount}` : 'Mój Skąpiec';

    tabsEl.replaceChildren(
      ...TABS.map((t) => {
        const btn = h(
          'button',
          { type: 'button', class: 'tab', role: 'tab', 'aria-selected': String(t.id === activeTab) },
          t.label,
          h('span', { class: 'tab__count' }, String(t.count(data))),
        );
        btn.addEventListener('click', () => {
          activeTab = t.id;
          render();
        });
        return btn;
      }),
      settingsTab(),
    );
    if (isOpen() && rebuildBody) body.replaceChildren(tabView(activeTab, data, actions));
  }

  function settingsTab() {
    const btn = h('button', {
      type: 'button',
      class: 'tab tab--icon',
      role: 'tab',
      title: 'Ustawienia',
      'aria-label': 'Ustawienia',
      'aria-selected': String(activeTab === 'settings'),
    });
    btn.append(trusted('span', 'icon', icon('settings', 18)));
    btn.addEventListener('click', () => {
      activeTab = 'settings';
      render();
    });
    return btn;
  }

  async function load() {
    const [favorites, alerts, searches, recent, settings] = await Promise.all([
      favoritesItem.getValue(),
      alertsItem.getValue(),
      savedSearchesItem.getValue(),
      recentItem.getValue(),
      getSettings(),
    ]);
    data = { favorites, alerts, searches, recent, settings };
    render();
  }

  const unwatch = [
    favoritesItem.watch((v) => ((data = { ...data, favorites: v }), render())),
    alertsItem.watch((v) => ((data = { ...data, alerts: v }), render())),
    savedSearchesItem.watch((v) => ((data = { ...data, searches: v }), render())),
    recentItem.watch((v) => ((data = { ...data, recent: v }), render())),
    settingsItem.watch((v) => {
      data = { ...data, settings: { ...DEFAULT_SETTINGS, ...v } };
      render({ body: activeTab !== 'settings' });
    }),
  ];

  // ---------- Otwieranie / zamykanie ----------
  const isOpen = () => panel.hidden !== true;

  function positionPanel() {
    // Panel tuż pod przyciskiem, wyrównany do jego prawej krawędzi.
    const r = launcher.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    panel.style.top = `${Math.round(r.bottom + PANEL_GAP)}px`;
    panel.style.right = `${Math.max(8, Math.round(viewportWidth - r.right))}px`;
  }

  function setOpen(open: boolean) {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    if (open) {
      positionPanel();
      render();
    }
  }

  launcher.addEventListener('click', () => setOpen(!isOpen()));
  closeBtn.addEventListener('click', () => setOpen(false));
  document.addEventListener(
    'click',
    (e) => {
      if (isOpen() && !e.composedPath().includes(host)) setOpen(false);
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && isOpen()) setOpen(false);
    },
    { signal },
  );
  window.addEventListener('scroll', () => isOpen() && positionPanel(), { passive: true, signal });
  window.addEventListener('resize', () => isOpen() && positionPanel(), { signal });

  // ---------- Umiejscowienie: nagłówek ↔ pływający ----------
  const headerPartial = document.querySelector<HTMLElement>(SEL.header.partial);
  const header = document.querySelector<HTMLElement>(SEL.header.root);
  if (headerPartial && header) {
    if (getComputedStyle(headerPartial).position === 'static') headerPartial.style.position = 'relative';
    headerPartial.append(host);
    const io = new IntersectionObserver(([entry]) => {
      host.dataset.mode = entry?.isIntersecting ? 'header' : 'floating';
      if (isOpen()) positionPanel();
    });
    io.observe(header);
    signal.addEventListener('abort', () => io.disconnect());
  } else {
    host.dataset.mode = 'floating';
    document.body.append(host);
  }

  signal.addEventListener('abort', () => {
    unwatch.forEach((fn) => fn());
    host.remove();
  });

  void load();
}

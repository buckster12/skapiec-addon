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
import { openOptionsPage } from '../lib/messages';
import { trimRecent } from '../lib/recent';
import { DEFAULT_SETTINGS, type Settings } from '../lib/types';
import { h } from './dom';
import { iconSpan } from './icons';
import { TABS, tabView, type PanelActions, type PanelData, type TabId } from './panel-views';

export interface MySkapiecView {
  /** Pasek zakładek. */
  tabs: HTMLElement;
  /** Treść aktywnej zakładki. */
  body: HTMLElement;
  /** Przebudowuje widok (np. po otwarciu panelu). */
  refresh(): void;
  /** Resolves po pierwszym wczytaniu danych. */
  ready: Promise<void>;
}

export interface MySkapiecOptions {
  signal: AbortSignal;
  initialTab?: TabId;
  /** Czy treść jest widoczna — jeśli nie, nie przebudowujemy jej przy każdej zmianie danych. */
  isVisible?: () => boolean;
  /** Wywoływane po każdej zmianie danych (np. licznik na przycisku). */
  onData?: (data: PanelData) => void;
}

/** Zapis ustawień z panelu/opcji; mniejszy limit od razu przycina historię. */
export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await updateSettings(patch);
  if (patch.recentLimit !== undefined) await trimRecent(patch.recentLimit);
}

/**
 * Zakładki Ulubione / Alerty / Wyszukiwania / Ostatnie / ⚙ z danymi ze storage, aktualizowane na żywo.
 * Używane przez panel na stronie i przez popup rozszerzenia.
 */
export function createMySkapiecView({
  signal,
  initialTab = 'favorites',
  isVisible = () => true,
  onData,
}: MySkapiecOptions): MySkapiecView {
  const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
  const body = h('div', { class: 'panel__body', role: 'tabpanel' });

  let activeTab: TabId = initialTab;
  let data: PanelData = { favorites: [], alerts: [], searches: [], recent: [], settings: DEFAULT_SETTINGS };

  const actions: PanelActions = {
    removeFavorite: (id) => void updateList(favoritesItem, (l) => l.filter((x) => x.id !== id)),
    removeAlert: (id) => void updateList(alertsItem, (l) => l.filter((x) => x.id !== id)),
    removeSearch: (id) => void updateList(savedSearchesItem, (l) => l.filter((x) => x.id !== id)),
    removeRecent: (id) => void updateList(recentItem, (l) => l.filter((x) => x.id !== id)),
    clearRecent: () => void recentItem.setValue([]),
    updateSettings: (patch) => saveSettings(patch),
    openOptions: openOptionsPage,
  };

  function tabButton(id: TabId, selected: boolean, ...content: (Node | string)[]) {
    const btn = h(
      'button',
      { type: 'button', class: 'tab', role: 'tab', 'aria-selected': String(selected) },
      ...content,
    );
    btn.addEventListener('click', () => {
      activeTab = id;
      render();
    });
    return btn;
  }

  /** `body: false` — nie przebudowuj treści (np. żeby pole w ustawieniach nie straciło fokusu). */
  function render({ body: rebuildBody = true } = {}) {
    onData?.(data);
    const settingsBtn = tabButton('settings', activeTab === 'settings', iconSpan('icon', 'settings', 18));
    settingsBtn.classList.add('tab--icon');
    settingsBtn.title = 'Ustawienia';
    settingsBtn.setAttribute('aria-label', 'Ustawienia');
    tabsEl.replaceChildren(
      ...TABS.map((t) =>
        tabButton(t.id, t.id === activeTab, t.label, h('span', { class: 'tab__count' }, String(t.count(data)))),
      ),
      settingsBtn,
    );
    if (isVisible() && rebuildBody) body.replaceChildren(tabView(activeTab, data, actions));
  }

  const ready = Promise.all([
    favoritesItem.getValue(),
    alertsItem.getValue(),
    savedSearchesItem.getValue(),
    recentItem.getValue(),
    getSettings(),
  ]).then(([favorites, alerts, searches, recent, settings]) => {
    data = { favorites, alerts, searches, recent, settings };
    render();
  });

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
  signal.addEventListener('abort', () => unwatch.forEach((fn) => fn()));

  render();
  return { tabs: tabsEl, body, refresh: () => render(), ready };
}

import { onDomChange } from '../lib/observe';
import { normalizeSearchUrl, searchId, toggleSavedSearch } from '../lib/searches';
import { SEL } from '../lib/selectors';
import { savedSearchesItem } from '../lib/storage';
import { iconSpan } from '../ui/icons';
import './saved-searches.css';

const BTN_CLASS = 'skp-plus-save-search';

function categoryName(): string | undefined {
  return document.querySelector(SEL.header.searchCategory)?.textContent?.trim() || undefined;
}

function setState(btn: HTMLButtonElement, saved: boolean): void {
  btn.setAttribute('aria-pressed', String(saved));
  btn.title = saved ? 'Usuń z zapisanych wyszukiwań' : 'Zapisz to wyszukiwanie w „Mój Skąpiec”';
  btn.querySelector(`.${BTN_CLASS}__text`)!.textContent = saved ? 'Zapisane' : 'Zapisz wyszukiwanie';
}

export async function initSavedSearches(signal: AbortSignal): Promise<void> {
  if (!normalizeSearchUrl(location.href)) return; // tylko strona wyników z zapytaniem

  let ids = new Set((await savedSearchesItem.getValue()).map((s) => s.id));
  const currentId = () => {
    const url = normalizeSearchUrl(location.href);
    return url ? searchId(url) : '';
  };

  onDomChange(() => {
    const container = document.querySelector<HTMLElement>(SEL.search.headerLeft);
    if (!container || container.querySelector(`.${BTN_CLASS}`)) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = BTN_CLASS;
    const text = document.createElement('span');
    text.className = `${BTN_CLASS}__text`;
    btn.append(iconSpan(`${BTN_CLASS}__icon`, 'bookmark', 16), text);
    setState(btn, ids.has(currentId()));
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      setState(btn, await toggleSavedSearch(location.href, categoryName()));
    });
    container.append(btn);
  }, signal);

  const unwatch = savedSearchesItem.watch((list) => {
    ids = new Set(list.map((s) => s.id));
    const btn = document.querySelector<HTMLButtonElement>(`.${BTN_CLASS}`);
    if (btn) setState(btn, ids.has(currentId()));
  });
  signal.addEventListener('abort', () => {
    unwatch();
    document.querySelector(`.${BTN_CLASS}`)?.remove();
  });
}

import { URLS } from '../../lib/selectors';
import { h } from '../../ui/dom';
import { iconSpan } from '../../ui/icons';
import { createMySkapiecView } from '../../ui/my-skapiec';
import '../../ui/panel.css';
import './style.css';

/** Linki w popupie otwieramy w kartach przeglądarki (inaczej nawigowałby sam popup). */
function openUrl(url: string, background: boolean): void {
  void browser.tabs.create({ url, active: !background });
  if (!background) window.close();
}

export function mountPopup(app: HTMLElement, signal: AbortSignal): void {
  const input = h('input', {
    type: 'search',
    class: 'popup-search__input',
    name: 'query',
    placeholder: 'Znajdź produkt na Skąpcu…',
    'aria-label': 'Znajdź produkt',
    autocomplete: 'off',
  });
  const submit = h('button', { type: 'submit', class: 'popup-search__submit', 'aria-label': 'Wyszukaj' });
  submit.append(iconSpan('icon', 'search', 18));
  const form = h('form', { class: 'popup-search' }, input, submit);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q) openUrl(`${URLS.origin}/szukaj?query=${encodeURIComponent(q)}`, false);
  });

  const view = createMySkapiecView({ signal, initialTab: 'searches' });

  app.replaceChildren(
    h('header', { class: 'popup-header' }, h('h1', { class: 'popup-header__title' }, 'Mój Skąpiec'), form),
    view.tabs,
    view.body,
  );

  app.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element).closest?.('a[href]');
      if (!a) return;
      e.preventDefault();
      openUrl((a as HTMLAnchorElement).href, e.ctrlKey || e.metaKey || e.button === 1);
    },
    { signal },
  );
  app.addEventListener(
    'auxclick',
    (e) => {
      const a = (e.target as Element).closest?.('a[href]');
      if (!a || e.button !== 1) return;
      e.preventDefault();
      openUrl((a as HTMLAnchorElement).href, true);
    },
    { signal },
  );
}

const app = document.getElementById('app');
if (app) mountPopup(app, new AbortController().signal);

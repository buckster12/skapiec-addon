import { SEL } from '../lib/selectors';
import { h } from './dom';
import { iconSpan } from './icons';
import { createMySkapiecView } from './my-skapiec';
import panelCss from './panel.css?inline';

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
    iconSpan('icon', 'user', 18),
    h('span', { class: 'launcher__label' }, 'Mój Skąpiec'),
    badge,
  );

  let open = false;
  const isOpen = () => open;

  const view = createMySkapiecView({
    signal,
    isVisible: isOpen,
    onData: (data) => {
      const favCount = data.favorites.length;
      badge.textContent = String(favCount);
      badge.hidden = favCount === 0;
      launcher.title = favCount ? `Ulubione: ${favCount}` : 'Mój Skąpiec';
    },
  });

  const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zamknij', title: 'Zamknij' });
  closeBtn.append(iconSpan('icon', 'x', 18));
  const panel = h(
    'div',
    { class: 'panel', role: 'dialog', 'aria-label': 'Mój Skąpiec', hidden: true },
    h('div', { class: 'panel__header' }, h('h2', { class: 'panel__title' }, 'Mój Skąpiec'), closeBtn),
    view.tabs,
    view.body,
  );
  root.append(launcher, panel);

  // ---------- Otwieranie / zamykanie ----------

  function positionPanel() {
    // Panel tuż pod przyciskiem, wyrównany do jego prawej krawędzi.
    const r = launcher.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    panel.style.top = `${Math.round(r.bottom + PANEL_GAP)}px`;
    panel.style.right = `${Math.max(8, Math.round(viewportWidth - r.right))}px`;
  }

  function setOpen(value: boolean) {
    open = value;
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    if (open) {
      positionPanel();
      view.refresh();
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

  signal.addEventListener('abort', () => host.remove());
}

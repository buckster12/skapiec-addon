import { addSubmitted, enrichAlerts, type SubmittedAlert } from '../lib/alerts';
import { onDomChange } from '../lib/observe';
import { extractProductPage, formatPrice, parsePrice } from '../lib/parse';
import { SEL } from '../lib/selectors';
import { alertsItem, updateList } from '../lib/storage';
import type { PriceAlert } from '../lib/types';
import { iconSpan } from '../ui/icons';
import './alerts.css';

/** Ile czekamy na modal „potwierdź adres e-mail” po wysłaniu formularza. */
export const CONFIRM_TIMEOUT = 30_000;

const BADGE_CLASS = 'skp-plus-alert-badge';
const STATUS_TEXT: Record<PriceAlert['status'], string> = {
  pending: 'czeka na potwierdzenie e-mail',
  confirmed: 'aktywny',
  removed: 'usunięty',
};

/** Odczyt danych z formularza alertu w chwili wysłania (modal potwierdzenia ich nie zawiera). */
export function readAlertForm(form: HTMLFormElement): { email: string; targetPrice: number } | undefined {
  const email = form.querySelector<HTMLInputElement>(SEL.alert.email)?.value.trim() ?? '';
  const targetPrice = parsePrice(form.querySelector<HTMLInputElement>(SEL.alert.price)?.value);
  if (!email || targetPrice === undefined) return undefined;
  return { email, targetPrice: Math.round(targetPrice * 100) / 100 };
}

function renderBadge(list: PriceAlert[], productId: string): void {
  const header = document.querySelector<HTMLElement>(SEL.product.priceHistoryHeader);
  const alert = [...list]
    .filter((a) => a.productId === productId && a.status !== 'removed')
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  let badge = document.querySelector<HTMLElement>(`.${BADGE_CLASS}`);
  if (!header || !alert) {
    badge?.remove();
    return;
  }
  if (!badge) {
    // Osobny wiersz NAD nagłówkiem — nagłówek to flex (h2 + przyciski 14d/3m/6m/1r),
    // wstawienie do środka rozjeżdżało przyciski.
    badge = document.createElement('div');
    badge.className = BADGE_CLASS;
    header.before(badge);
  }
  badge.dataset.status = alert.status;
  badge.title = `Alert ustawiony ${new Date(alert.createdAt).toLocaleDateString('pl-PL')} na ${alert.email || 'Twój e-mail'}`;
  badge.replaceChildren(iconSpan(`${BADGE_CLASS}__icon`, 'bell', 14), `Twój alert: ≤ ${formatPrice(alert.targetPrice)} · ${STATUS_TEXT[alert.status]}`);
}

export async function initAlerts(signal: AbortSignal): Promise<void> {
  let submitted: (SubmittedAlert & { at: number }) | undefined;

  // Faza capture — przed handlerem Reacta; formularza nie blokujemy.
  document.addEventListener(
    'submit',
    (e) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement) || !form.matches(SEL.alert.forms)) return;
      const data = readAlertForm(form);
      const product = extractProductPage(document, location.href);
      submitted = data && product ? { ...data, product, at: Date.now() } : undefined;
    },
    { capture: true, signal },
  );

  const product = extractProductPage(document, location.href);
  let list = await alertsItem.getValue();

  const enrich = async () => {
    if (!product) return;
    const next = enrichAlerts(list, product);
    if (next) await alertsItem.setValue(next);
  };

  onDomChange(() => {
    if (submitted && document.querySelector(SEL.alert.confirmModal)) {
      const s = submitted;
      submitted = undefined;
      if (Date.now() - s.at <= CONFIRM_TIMEOUT) void updateList(alertsItem, (l) => addSubmitted(l, s));
    }
    if (product && !document.querySelector(`.${BADGE_CLASS}`)) renderBadge(list, product.id);
  }, signal);

  const unwatch = alertsItem.watch((v) => {
    list = v;
    if (product) renderBadge(list, product.id);
    void enrich();
  });
  signal.addEventListener('abort', () => {
    unwatch();
    document.querySelector(`.${BADGE_CLASS}`)?.remove();
  });

  await enrich();
}

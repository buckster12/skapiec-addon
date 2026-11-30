import { applyHashEvent, parseAlertHash } from '../lib/alerts';
import { productIdFromUrl } from '../lib/parse';
import { alertsItem, getSettings } from '../lib/storage';

/**
 * Łapie hash `#?popup=alert-cenowy-…` po kliknięciu linku z maila, zanim strona go usunie
 * (robi to history.pushState zaraz po hydratacji).
 */
export default defineContentScript({
  matches: ['https://www.skapiec.pl/*', 'https://skapiec.pl/*'],
  runAt: 'document_start',
  async main() {
    const event = parseAlertHash(location.hash);
    if (!event) return;
    const productId = productIdFromUrl(location.href);
    if (!productId) return;
    const { email } = await getSettings();
    const list = await alertsItem.getValue();
    const next = applyHashEvent(list, event, {
      productId,
      productUrl: location.origin + location.pathname,
      email,
    });
    if (next) await alertsItem.setValue(next);
  },
});

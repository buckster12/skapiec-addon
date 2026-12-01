import { onDomChange } from '../lib/observe';
import { extractProductPage, isProductPageUrl } from '../lib/parse';
import { trackRecentView } from '../lib/recent';

/**
 * Historia oglądanych produktów: zapis przy wejściu na stronę produktu.
 * Treść strony może się dorysować (hydratacja, ceny ofert) — zapisujemy ponownie
 * tylko gdy zmieniły się dane produktu, bez przesuwania go co chwilę na górę listy.
 */
export async function initRecent(signal: AbortSignal): Promise<void> {
  if (!isProductPageUrl(location.href)) return;
  let lastKey = '';
  onDomChange(() => {
    const product = extractProductPage(document, location.href);
    if (!product) return;
    const key = JSON.stringify(product);
    if (key === lastKey) return;
    lastKey = key;
    void trackRecentView(product);
  }, signal);
}

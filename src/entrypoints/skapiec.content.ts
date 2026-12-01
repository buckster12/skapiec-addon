import { initAlerts } from '../modules/alerts';
import { initAutoEmail } from '../modules/auto-email';
import { initFavorites } from '../modules/favorites';
import { initRecent } from '../modules/recent';
import { initSavedSearches } from '../modules/saved-searches';
import { mountPanel } from '../ui/panel';

export default defineContentScript({
  matches: ['https://www.skapiec.pl/*', 'https://skapiec.pl/*'],
  runAt: 'document_idle',
  main(ctx) {
    document.documentElement.dataset.skapiecPlus = 'ready';

    // AbortSignal WXT — sprząta przy przeładowaniu/odinstalowaniu rozszerzenia.
    mountPanel(ctx.signal);
    void initFavorites(ctx.signal);
    void initAutoEmail(ctx.signal);
    void initAlerts(ctx.signal);
    void initSavedSearches(ctx.signal);
    void initRecent(ctx.signal);
  },
});

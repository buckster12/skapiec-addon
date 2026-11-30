export default defineContentScript({
  matches: ['https://www.skapiec.pl/*', 'https://skapiec.pl/*'],
  runAt: 'document_idle',
  main() {
    // Znacznik do weryfikacji, że content script działa — moduły funkcji dojdą w kolejnych etapach.
    document.documentElement.dataset.skapiecPlus = 'ready';
  },
});

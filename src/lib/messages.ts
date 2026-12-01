/** Wiadomości content script → tło. */
export const OPEN_OPTIONS = 'skp-plus:open-options';

/**
 * Otwiera stronę opcji. W popupie/opcjach API jest dostępne bezpośrednio;
 * content script go nie ma, więc prosi o to skrypt w tle.
 */
export function openOptionsPage(): void {
  if (typeof browser.runtime.openOptionsPage === 'function') void browser.runtime.openOptionsPage();
  else void browser.runtime.sendMessage({ type: OPEN_OPTIONS });
}

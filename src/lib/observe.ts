/**
 * Wywołuje `callback` od razu i po każdej serii zmian w DOM (debounce).
 * Obsługuje dynamicznie renderowaną treść (hydratacja React, przełączanie widoku, lazy-load).
 */
export function onDomChange(callback: () => void, signal: AbortSignal, delay = 150): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    timer = undefined;
    if (!signal.aborted) callback();
  };
  const observer = new MutationObserver(() => {
    if (timer === undefined) timer = setTimeout(run, delay);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    if (timer !== undefined) clearTimeout(timer);
  });
  callback();
}

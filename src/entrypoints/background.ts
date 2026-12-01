import { OPEN_OPTIONS } from '../lib/messages';

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: unknown) => {
    if ((message as { type?: unknown } | null)?.type === OPEN_OPTIONS) return browser.runtime.openOptionsPage();
    return undefined;
  });
});

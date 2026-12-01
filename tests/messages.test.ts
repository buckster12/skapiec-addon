import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import background from '../src/entrypoints/background';
import { OPEN_OPTIONS, openOptionsPage } from '../src/lib/messages';
import { HOST_TAG, mountPanel } from '../src/ui/panel';

describe('opening the options page', () => {
  let ac: AbortController;
  beforeEach(() => {
    fakeBrowser.reset();
    ac = new AbortController();
  });
  afterEach(() => {
    ac.abort();
    vi.restoreAllMocks();
  });

  it('content script asks the background, which opens options', async () => {
    const open = vi.fn(async () => {});
    const original = fakeBrowser.runtime.openOptionsPage;
    // W content scripcie runtime.openOptionsPage nie istnieje.
    (fakeBrowser.runtime as { openOptionsPage?: unknown }).openOptionsPage = undefined;
    const send = vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockResolvedValue(undefined);

    document.body.innerHTML = '<header class="header"><div class="header__partial"></div></header>';
    mountPanel(ac.signal);
    await new Promise((r) => setTimeout(r, 0));
    const root = document.querySelector(HOST_TAG)!.shadowRoot!;
    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    root.querySelector<HTMLButtonElement>('.tab--icon')!.click();
    root.querySelector<HTMLButtonElement>('.options-link')!.click();
    expect(send).toHaveBeenCalledWith({ type: OPEN_OPTIONS });

    fakeBrowser.runtime.openOptionsPage = open;
    background.main();
    await fakeBrowser.runtime.onMessage.trigger({ type: 'other' }, {}, () => {});
    expect(open).not.toHaveBeenCalled();
    await fakeBrowser.runtime.onMessage.trigger({ type: OPEN_OPTIONS }, {}, () => {});
    expect(open).toHaveBeenCalledOnce();
    fakeBrowser.runtime.openOptionsPage = original;
  });

  it('calls the API directly where available (popup, options)', () => {
    const open = vi.fn(async () => {});
    fakeBrowser.runtime.openOptionsPage = open;
    openOptionsPage();
    expect(open).toHaveBeenCalledOnce();
  });
});

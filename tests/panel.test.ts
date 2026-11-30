import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { favoritesItem, getSettings, recentItem, updateSettings } from '../src/lib/storage';
import type { Favorite } from '../src/lib/types';
import { HOST_TAG, mountPanel } from '../src/ui/panel';

const headerHtml = readFileSync(join(process.cwd(), 'tests/fixtures/header.html'), 'utf8');
const tick = () => new Promise((r) => setTimeout(r, 0));

const fav = (id: string, extra: Partial<Favorite> = {}): Favorite => ({
  id,
  url: `https://www.skapiec.pl/site/cat/200/comp/${id}`,
  name: `Produkt ${id}`,
  addedAt: Number(id),
  ...extra,
});

let ac: AbortController;

beforeEach(() => {
  fakeBrowser.reset();
  document.body.innerHTML = headerHtml;
  ac = new AbortController();
});

afterEach(() => ac.abort());

function shadow() {
  const host = document.querySelector(HOST_TAG)!;
  return { host, root: host.shadowRoot! };
}

describe('Mój Skąpiec panel', () => {
  it('mounts once inside the native header', () => {
    mountPanel(ac.signal);
    mountPanel(ac.signal);
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(1);
    expect(shadow().host.closest('.header__partial')).not.toBeNull();
    expect(shadow().root.querySelector('.launcher')?.textContent).toContain('Mój Skąpiec');
  });

  it('falls back to floating mode without a header', () => {
    document.body.innerHTML = '<main></main>';
    mountPanel(ac.signal);
    expect((shadow().host as HTMLElement).dataset.mode).toBe('floating');
  });

  it('shows favorites count badge and list, updates live', async () => {
    await favoritesItem.setValue([fav('1', { price: 1799, priceAtAdd: 1999 })]);
    mountPanel(ac.signal);
    await tick();
    const { root } = shadow();
    const badge = root.querySelector<HTMLElement>('.launcher__badge')!;
    expect(badge.hidden).toBe(false);
    expect(badge.textContent).toBe('1');

    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    expect(root.querySelector<HTMLElement>('.panel')!.hidden).toBe(false);
    expect(root.querySelector('.item__name')?.textContent).toBe('Produkt 1');
    expect(root.querySelector('.price')?.textContent).toBe('1 799,00 zł');
    expect(root.querySelector('.change--down')?.textContent).toBe('↓ 10%');

    await favoritesItem.setValue([fav('1'), fav('2')]);
    await tick();
    expect(badge.textContent).toBe('2');
    expect(root.querySelectorAll('.item')).toHaveLength(2);
  });

  it('removes a favorite from the panel', async () => {
    await favoritesItem.setValue([fav('1'), fav('2')]);
    mountPanel(ac.signal);
    await tick();
    const { root } = shadow();
    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    root.querySelector<HTMLButtonElement>('.item .icon-btn')!.click();
    await tick();
    expect((await favoritesItem.getValue()).map((f) => f.id)).toEqual(['1']);
  });

  it('switches tabs and shows empty states', async () => {
    mountPanel(ac.signal);
    await tick();
    const { root } = shadow();
    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    expect(root.querySelector('.empty')?.textContent).toContain('Brak ulubionych');
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('.tab')];
    expect(tabs.map((t) => t.firstChild?.textContent || t.getAttribute('aria-label'))).toEqual([
      'Ulubione',
      'Alerty',
      'Wyszukiwania',
      'Ostatnie',
      'Ustawienia',
    ]);
    tabs[3]!.click();
    expect(root.querySelector('.empty')?.textContent).toContain('Historia jest pusta');
  });

  it('clears recent history', async () => {
    await recentItem.setValue([{ id: '1', url: 'u', name: 'n', viewedAt: Date.now() }]);
    mountPanel(ac.signal);
    await tick();
    const { root } = shadow();
    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    root.querySelectorAll<HTMLButtonElement>('.tab')[3]!.click();
    root.querySelector<HTMLButtonElement>('.link-btn')!.click();
    await tick();
    expect(await recentItem.getValue()).toEqual([]);
  });

  it('closes on Escape and outside click', async () => {
    mountPanel(ac.signal);
    const { root } = shadow();
    const panel = root.querySelector<HTMLElement>('.panel')!;
    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panel.hidden).toBe(true);
    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    document.body.click();
    expect(panel.hidden).toBe(true);
  });

  it('removes itself on abort', () => {
    mountPanel(ac.signal);
    ac.abort();
    expect(document.querySelector(HOST_TAG)).toBeNull();
  });
});

describe('panel position', () => {
  it('opens right under the launcher, aligned to its right edge', () => {
    mountPanel(ac.signal);
    const { root } = shadow();
    const launcher = root.querySelector<HTMLButtonElement>('.launcher')!;
    launcher.getBoundingClientRect = () => ({ top: 20, bottom: 60, left: 800, right: 950, width: 150, height: 40, x: 800, y: 20, toJSON: () => ({}) });
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1200 });
    launcher.click();
    const panel = root.querySelector<HTMLElement>('.panel')!;
    expect(panel.style.top).toBe('64px');
    expect(panel.style.right).toBe('250px');
  });

  it('host CSS has no transform (it would break position: fixed of the panel)', () => {
    mountPanel(ac.signal);
    const css = shadow().root.querySelector('style')!.textContent!;
    expect(css).not.toMatch(/^\s*transform\s*:/m);
  });
});

describe('settings tab', () => {
  async function openSettings() {
    mountPanel(ac.signal);
    await tick();
    const { root } = shadow();
    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    root.querySelector<HTMLButtonElement>('.tab--icon')!.click();
    return root;
  }

  it('saves a valid email to sync settings', async () => {
    const root = await openSettings();
    const email = root.querySelector<HTMLInputElement>('#skp-plus-email')!;
    email.value = 'jan@example.pl';
    email.dispatchEvent(new Event('change'));
    await tick();
    await tick();
    expect((await getSettings()).email).toBe('jan@example.pl');
    expect(root.querySelector('.field__status')?.textContent).toBe('Zapisano ✓');
    // pole nie jest przebudowywane po zapisie (zachowuje fokus)
    expect(root.querySelector('#skp-plus-email')).toBe(email);
  });

  it('rejects an invalid email', async () => {
    const root = await openSettings();
    const email = root.querySelector<HTMLInputElement>('#skp-plus-email')!;
    email.value = 'jan@';
    email.dispatchEvent(new Event('change'));
    await tick();
    expect((await getSettings()).email).toBe('');
    expect(root.querySelector('.field__status--error')).not.toBeNull();
  });

  it('shows stored values and toggles auto-fill', async () => {
    await updateSettings({ email: 'a@b.pl' });
    const root = await openSettings();
    expect(root.querySelector<HTMLInputElement>('#skp-plus-email')!.value).toBe('a@b.pl');
    const box = root.querySelector<HTMLInputElement>('#skp-plus-autofill')!;
    expect(box.checked).toBe(true);
    box.click();
    await tick();
    expect((await getSettings()).autoFillEmail).toBe(false);
  });
});

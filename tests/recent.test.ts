import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { recordView, trackRecentView } from '../src/lib/recent';
import { getSettings, recentItem, updateSettings } from '../src/lib/storage';
import type { RecentItem } from '../src/lib/types';
import { initRecent } from '../src/modules/recent';
import { HOST_TAG, mountPanel } from '../src/ui/panel';

const fixture = (name: string) => readFileSync(join(process.cwd(), 'tests/fixtures', name), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const item = (id: string, viewedAt: number, extra: Partial<RecentItem> = {}): RecentItem => ({
  id,
  url: `https://www.skapiec.pl/site/cat/200/comp/${id}`,
  name: `Produkt ${id}`,
  viewedAt,
  ...extra,
});

let ac: AbortController;
beforeEach(() => {
  fakeBrowser.reset();
  ac = new AbortController();
  history.replaceState(null, '', '/');
});
afterEach(() => ac.abort());

describe('recordView', () => {
  it('moves a re-viewed product to the top without duplicates', () => {
    const next = recordView([item('1', 1), item('2', 2)], { id: '2', url: 'u2', name: 'B', price: 10 }, 9, 50);
    expect(next.map((r) => r.id)).toEqual(['2', '1']);
    expect(next[0]).toMatchObject({ name: 'B', price: 10, viewedAt: 9 });
  });

  it('keeps known image/price when the page has none yet', () => {
    const next = recordView([item('1', 1, { image: 'img', price: 5 })], { id: '1', url: 'u', name: 'A' }, 2, 50);
    expect(next[0]).toMatchObject({ image: 'img', price: 5, viewedAt: 2 });
  });

  it('trims to the limit, dropping the oldest', () => {
    const list = [item('3', 3), item('2', 2), item('1', 1)];
    expect(recordView(list, { id: '4', url: 'u', name: 'D' }, 4, 3).map((r) => r.id)).toEqual(['4', '3', '2']);
  });
});

describe('trackRecentView', () => {
  it('respects the trackRecent setting and the limit', async () => {
    await updateSettings({ trackRecent: false });
    expect(await trackRecentView({ id: '1', url: 'u', name: 'A' })).toBe(false);
    expect(await recentItem.getValue()).toEqual([]);

    await updateSettings({ trackRecent: true, recentLimit: 2 });
    for (const id of ['1', '2', '3']) await trackRecentView({ id, url: 'u', name: id }, Number(id));
    expect((await recentItem.getValue()).map((r) => r.id)).toEqual(['3', '2']);
  });
});

describe('product page tracking', () => {
  it('records the viewed product once', async () => {
    history.replaceState(null, '', '/site/cat/200/comp/927187529');
    document.body.innerHTML = fixture('product-top-section.html');
    await initRecent(ac.signal);
    await wait(200);
    document.body.append(document.createElement('div')); // kolejna mutacja bez zmiany danych
    await wait(200);
    const list = await recentItem.getValue();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: '927187529',
      url: 'https://www.skapiec.pl/site/cat/200/comp/927187529',
    });
    expect(list[0]!.name).toBeTruthy();
  });

  it('does nothing outside product pages', async () => {
    history.replaceState(null, '', '/szukaj?query=x');
    document.body.innerHTML = fixture('product-top-section.html');
    await initRecent(ac.signal);
    await wait(200);
    expect(await recentItem.getValue()).toEqual([]);
  });
});

describe('recent tab and settings', () => {
  async function openPanel() {
    document.body.innerHTML = fixture('header.html');
    mountPanel(ac.signal);
    await wait();
    const root = document.querySelector(HOST_TAG)!.shadowRoot!;
    root.querySelector<HTMLButtonElement>('.launcher')!.click();
    return root;
  }

  it('removes a single item and warns when tracking is off', async () => {
    await recentItem.setValue([item('1', 1), item('2', 2)]);
    await updateSettings({ trackRecent: false });
    const root = await openPanel();
    root.querySelectorAll<HTMLButtonElement>('.tab')[3]!.click();
    expect(root.querySelector('.notice')?.textContent).toContain('wyłączone');
    root.querySelector<HTMLButtonElement>('.item .icon-btn')!.click(); // najnowszy: '2'
    await wait();
    expect((await recentItem.getValue()).map((r) => r.id)).toEqual(['1']);
  });

  it('toggles tracking and lowers the limit (trimming history)', async () => {
    await recentItem.setValue([item('3', 3), item('2', 2), item('1', 1)]);
    const root = await openPanel();
    root.querySelector<HTMLButtonElement>('.tab--icon')!.click();
    const track = root.querySelector<HTMLInputElement>('#skp-plus-track-recent')!;
    expect(track.checked).toBe(true);
    track.click();
    await wait();
    expect((await getSettings()).trackRecent).toBe(false);

    const limit = root.querySelector<HTMLSelectElement>('#skp-plus-recent-limit')!;
    expect(limit.value).toBe('50');
    limit.value = '20';
    limit.dispatchEvent(new Event('change'));
    await wait(10);
    expect((await getSettings()).recentLimit).toBe(20);
    expect(await recentItem.getValue()).toHaveLength(3); // 3 < 20 — nic nie ucięte
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { BackupError, backupFileName, exportData, importData, parseBackup, type Backup } from '../src/lib/backup';
import {
  alertsItem,
  favoritesItem,
  getSettings,
  recentItem,
  savedSearchesItem,
  updateSettings,
} from '../src/lib/storage';
import type { Favorite, PriceAlert, RecentItem } from '../src/lib/types';
import { describeImport, mountOptions } from '../src/entrypoints/options/main';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const URL_ = (id: string) => `https://www.skapiec.pl/site/cat/200/comp/${id}`;

const fav = (id: string): Favorite => ({ id, url: URL_(id), name: `P${id}`, addedAt: Number(id), price: 10 });
const rec = (id: string, viewedAt: number): RecentItem => ({ id, url: URL_(id), name: `P${id}`, viewedAt });
const alert = (id: string): PriceAlert => ({
  id,
  productId: id,
  productName: `P${id}`,
  productUrl: URL_(id),
  targetPrice: 99.5,
  email: 'a@b.pl',
  createdAt: 1,
  status: 'confirmed',
});

function file(data: { [K in keyof Backup]?: unknown }): string {
  return JSON.stringify({ app: 'skapiec-plus', version: 1, exportedAt: '', ...data });
}

beforeEach(() => fakeBrowser.reset());

describe('export', () => {
  it('round-trips through parseBackup unchanged', async () => {
    await favoritesItem.setValue([fav('1')]);
    await alertsItem.setValue([alert('2')]);
    await savedSearchesItem.setValue([
      { id: 'query=x', url: 'https://www.skapiec.pl/szukaj?query=x', query: 'x', label: 'x', createdAt: 3 },
    ]);
    await recentItem.setValue([rec('4', 4)]);
    await updateSettings({ email: 'jan@example.pl', recentLimit: 20 });
    const data = await exportData(new Date('2026-12-01T10:00:00Z'));
    expect(data.exportedAt).toBe('2026-12-01T10:00:00.000Z');
    const { backup, skipped } = parseBackup(JSON.stringify(data));
    expect(skipped).toBe(0);
    expect(backup).toEqual(data);
  });

  it('names the file by date', () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe('skapiec-plus-2026-01-05.json');
  });
});

describe('parseBackup', () => {
  it('rejects non-JSON, foreign and newer files', () => {
    expect(() => parseBackup('nope')).toThrow(BackupError);
    expect(() => parseBackup('{"favorites":[]}')).toThrow('To nie jest kopia danych Skąpiec Plus.');
    expect(() => parseBackup(file({ version: 99 }))).toThrow('nowszej wersji');
    expect(() => parseBackup(file({ favorites: 'x' }))).toThrow(BackupError);
  });

  it('drops invalid entries and non-Skąpiec links, keeps the rest', () => {
    const { backup, skipped } = parseBackup(
      file({
        favorites: [
          fav('1'),
          { ...fav('2'), url: 'javascript:alert(1)' },
          { ...fav('3'), url: 'https://evil.example/site/cat/1/comp/3' },
          { ...fav('4'), image: 'http://insecure/img.jpg' }, // zdjęcie odrzucone, wpis zostaje
          fav('1'), // duplikat id
          null,
        ],
        alerts: [alert('5'), { ...alert('6'), status: 'weird' }],
        settings: { email: ' x@y.pl ', recentLimit: 'lots', autoFillEmail: 'yes' },
      }),
    );
    expect(backup.favorites.map((f) => f.id)).toEqual(['1', '4']);
    expect(backup.favorites[1]).not.toHaveProperty('image');
    expect(backup.alerts.map((a) => a.id)).toEqual(['5']);
    expect(skipped).toBe(5);
    expect(backup.settings).toEqual({ email: 'x@y.pl', autoFillEmail: true, trackRecent: true, recentLimit: 50 });
    expect(backup.savedSearches).toEqual([]);
  });

  it('resolves relative images and snaps the history limit to the allowed values', () => {
    const { backup } = parseBackup(
      file({ recent: [{ ...rec('1', 1), image: '/img/a.jpg' }], settings: { recentLimit: 70 } }),
    );
    expect(backup.recent[0]!.image).toBe('https://www.skapiec.pl/img/a.jpg');
    expect(backup.settings.recentLimit).toBe(50);
    expect(parseBackup(file({ settings: { recentLimit: 5000 } })).backup.settings.recentLimit).toBe(200);
  });
});

describe('importData', () => {
  it('merge adds only new entries and keeps the current email', async () => {
    await favoritesItem.setValue([{ ...fav('1'), name: 'mine' }]);
    await updateSettings({ email: 'mine@x.pl' });
    const { backup } = parseBackup(
      file({
        favorites: [{ ...fav('1'), name: 'theirs' }, fav('2')],
        alerts: [alert('3')],
        settings: { email: 'theirs@x.pl', autoFillEmail: false, trackRecent: false, recentLimit: 20 },
      }),
    );
    const result = await importData(backup, 'merge');
    expect(result).toEqual({ favorites: 1, alerts: 1, savedSearches: 0, recent: 0, skipped: 0 });
    expect((await favoritesItem.getValue()).map((f) => f.name)).toEqual(['mine', 'P2']);
    expect(await getSettings()).toMatchObject({ email: 'mine@x.pl', autoFillEmail: true, recentLimit: 50 });
  });

  it('merge fills a missing email and merges history by newest visit within the limit', async () => {
    await updateSettings({ recentLimit: 3 });
    await recentItem.setValue([rec('1', 10), rec('2', 5)]);
    const { backup } = parseBackup(
      file({
        recent: [rec('2', 20), rec('3', 1), rec('4', 15)],
        settings: { email: 'theirs@x.pl', autoFillEmail: true, trackRecent: true, recentLimit: 50 },
      }),
    );
    const result = await importData(backup, 'merge');
    expect((await recentItem.getValue()).map((r) => `${r.id}@${r.viewedAt}`)).toEqual(['2@20', '4@15', '1@10']);
    expect(result.recent).toBe(1); // tylko '4' jest nowy (3 wypadł przez limit)
    expect((await getSettings()).email).toBe('theirs@x.pl');
  });

  it('replace overwrites everything', async () => {
    await favoritesItem.setValue([fav('1')]);
    await alertsItem.setValue([alert('9')]);
    const { backup } = parseBackup(
      file({
        favorites: [fav('2')],
        settings: { email: 'r@x.pl', autoFillEmail: false, trackRecent: true, recentLimit: 20 },
      }),
    );
    await importData(backup, 'replace');
    expect((await favoritesItem.getValue()).map((f) => f.id)).toEqual(['2']);
    expect(await alertsItem.getValue()).toEqual([]);
    expect(await getSettings()).toEqual({ email: 'r@x.pl', autoFillEmail: false, trackRecent: true, recentLimit: 20 });
  });

  it('describes the result in Polish', () => {
    expect(describeImport({ favorites: 2, alerts: 0, savedSearches: 1, recent: 0, skipped: 3 }, 'merge')).toBe(
      'Dodano — ulubione: 2, alerty: 0, wyszukiwania: 1, historia: 0. Pominięto 3 niepoprawne wpisy.',
    );
  });
});

describe('options page', () => {
  let ac: AbortController;
  beforeEach(() => {
    ac = new AbortController();
    document.body.innerHTML = '<div id="app"></div>';
  });
  afterEach(() => {
    ac.abort();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function mount() {
    const app = document.getElementById('app')!;
    await mountOptions(app, ac.signal);
    return app;
  }

  it('shows settings without the options link, and data counts', async () => {
    await favoritesItem.setValue([fav('1'), fav('2')]);
    const app = await mount();
    expect(app.querySelector('#skp-plus-email')).not.toBeNull();
    expect(app.querySelector('.options-link')).toBeNull();
    expect([...app.querySelectorAll('.counts__value')].map((e) => e.textContent)).toEqual(['2', '0', '0', '0']);
    await alertsItem.setValue([alert('3')]);
    await wait(10);
    expect(app.querySelectorAll('.counts__value')[1]!.textContent).toBe('1');
  });

  it('exports a JSON file', async () => {
    URL.createObjectURL ??= () => '';
    URL.revokeObjectURL ??= () => {};
    let blob: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => ((blob = b as Blob), 'blob:x'));
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toMatch(/^skapiec-plus-\d{4}-\d\d-\d\d\.json$/);
    });
    await favoritesItem.setValue([fav('1')]);
    const app = await mount();
    app.querySelector<HTMLButtonElement>('#skp-plus-export')!.click();
    await wait(10);
    expect(clicked).toHaveBeenCalledOnce();
    expect(JSON.parse(await blob!.text()).favorites).toHaveLength(1);
  });

  async function importFile(app: HTMLElement, text: string) {
    const input = app.querySelector<HTMLInputElement>('#skp-plus-import')!;
    const f = new File([text], 'backup.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { configurable: true, value: [f] });
    input.dispatchEvent(new Event('change'));
    await wait(20);
  }

  it('imports (merge by default) and reports errors', async () => {
    const app = await mount();
    await importFile(app, file({ favorites: [fav('7')] }));
    expect((await favoritesItem.getValue()).map((f) => f.id)).toEqual(['7']);
    expect(app.querySelector('.status--ok')?.textContent).toContain('ulubione: 1');

    await importFile(app, '{oops');
    expect(app.querySelector('.status--error')?.textContent).toBe('To nie jest poprawny plik JSON.');
  });

  it('asks before replacing and before clearing', async () => {
    await favoritesItem.setValue([fav('1')]);
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    const app = await mount();
    app.querySelector<HTMLInputElement>('input[value="replace"]')!.checked = true;
    await importFile(app, file({ favorites: [] }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(await favoritesItem.getValue()).toHaveLength(1);

    confirm.mockReturnValue(true);
    app.querySelector<HTMLButtonElement>('#skp-plus-clear')!.click();
    await wait(10);
    expect(await favoritesItem.getValue()).toEqual([]);
  });
});

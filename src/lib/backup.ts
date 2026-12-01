import { RECENT_LIMITS, recordView } from './recent';
import { URLS } from './selectors';
import {
  alertsItem,
  favoritesItem,
  getSettings,
  recentItem,
  savedSearchesItem,
  settingsItem,
} from './storage';
import {
  DEFAULT_SETTINGS,
  type AlertStatus,
  type Favorite,
  type PriceAlert,
  type RecentItem,
  type SavedSearch,
  type Settings,
} from './types';

export const BACKUP_APP = 'skapiec-plus';
export const BACKUP_VERSION = 1;

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  settings: Settings;
  favorites: Favorite[];
  alerts: PriceAlert[];
  savedSearches: SavedSearch[];
  recent: RecentItem[];
}

export type ImportMode = 'merge' | 'replace';

export interface ImportResult {
  /** Ile wpisów przybyło (merge) lub jest po imporcie (replace), per lista. */
  favorites: number;
  alerts: number;
  savedSearches: number;
  recent: number;
  /** Ile wpisów z pliku pominięto jako niepoprawne. */
  skipped: number;
}

export class BackupError extends Error {}

export async function exportData(now = new Date()): Promise<Backup> {
  const [settings, favorites, alerts, savedSearches, recent] = await Promise.all([
    getSettings(),
    favoritesItem.getValue(),
    alertsItem.getValue(),
    savedSearchesItem.getValue(),
    recentItem.getValue(),
  ]);
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    settings,
    favorites,
    alerts,
    savedSearches,
    recent,
  };
}

export function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `skapiec-plus-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

// ---------- walidacja ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string';
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const optNum = (v: unknown) => (num(v) ? v : undefined);
const ALERT_STATUSES: AlertStatus[] = ['pending', 'confirmed', 'removed'];

/** Tylko linki do Skąpca — plik mógł przyjść z zewnątrz, a linki trafiają do panelu na stronie. */
function skapiecUrl(v: unknown): string | undefined {
  if (!str(v)) return undefined;
  try {
    const url = new URL(v);
    return url.protocol === 'https:' && /(^|\.)skapiec\.pl$/.test(url.hostname) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Zdjęcia są na CDN (ocdn.eu), więc dowolny host — ale tylko https; względne liczone od skapiec.pl. */
function httpsUrl(v: unknown): string | undefined {
  if (!str(v) || !v) return undefined;
  try {
    const url = new URL(v, URLS.origin);
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Limit historii jak w ustawieniach (20/50/100/200) — najbliższa dozwolona wartość. */
function recentLimit(v: unknown): number {
  if (!num(v)) return DEFAULT_SETTINGS.recentLimit;
  return RECENT_LIMITS.reduce((best, n) => (Math.abs(n - v) < Math.abs(best - v) ? n : best));
}

function product(o: Obj) {
  const url = skapiecUrl(o.url);
  if (!str(o.id) || !o.id || !url || !str(o.name)) return undefined;
  return { id: o.id, url, name: o.name, image: httpsUrl(o.image), price: optNum(o.price) };
}

function favorite(v: unknown): Favorite | undefined {
  if (!isObj(v) || !num(v.addedAt)) return undefined;
  const p = product(v);
  return p && { ...p, addedAt: v.addedAt, priceAtAdd: optNum(v.priceAtAdd), priceUpdatedAt: optNum(v.priceUpdatedAt) };
}

function alert(v: unknown): PriceAlert | undefined {
  if (!isObj(v)) return undefined;
  const productUrl = skapiecUrl(v.productUrl);
  const status = ALERT_STATUSES.find((s) => s === v.status);
  if (
    !str(v.id) || !v.id || !str(v.productId) || !productUrl || !status ||
    !num(v.targetPrice) || !num(v.createdAt) || !str(v.email)
  ) {
    return undefined;
  }
  return {
    id: v.id,
    productId: v.productId,
    productName: str(v.productName) ? v.productName : '',
    productUrl,
    image: httpsUrl(v.image),
    targetPrice: v.targetPrice,
    priceAtCreate: optNum(v.priceAtCreate),
    email: v.email,
    createdAt: v.createdAt,
    status,
    statusChangedAt: optNum(v.statusChangedAt),
  };
}

function savedSearch(v: unknown): SavedSearch | undefined {
  if (!isObj(v)) return undefined;
  const url = skapiecUrl(v.url);
  if (!str(v.id) || !v.id || !url || !str(v.label) || !str(v.query) || !num(v.createdAt)) return undefined;
  return { id: v.id, url, label: v.label, query: v.query, createdAt: v.createdAt };
}

function recent(v: unknown): RecentItem | undefined {
  if (!isObj(v) || !num(v.viewedAt)) return undefined;
  const p = product(v);
  return p && { ...p, viewedAt: v.viewedAt };
}

function settings(v: unknown): Settings {
  const o = isObj(v) ? v : {};
  return {
    email: str(o.email) ? o.email.trim() : DEFAULT_SETTINGS.email,
    autoFillEmail: typeof o.autoFillEmail === 'boolean' ? o.autoFillEmail : DEFAULT_SETTINGS.autoFillEmail,
    trackRecent: typeof o.trackRecent === 'boolean' ? o.trackRecent : DEFAULT_SETTINGS.trackRecent,
    recentLimit: recentLimit(o.recentLimit),
  };
}

/** Undefined-y wycinamy, żeby obiekty były identyczne z zapisywanymi przez rozszerzenie. */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

function list<T extends object>(v: unknown, parse: (x: unknown) => T | undefined, skipped: { n: number }): T[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new BackupError('Plik ma niepoprawną strukturę.');
  const out: T[] = [];
  const ids = new Set<unknown>();
  for (const x of v) {
    const parsed = parse(x);
    const id = (parsed as { id?: unknown } | undefined)?.id;
    if (!parsed || ids.has(id)) skipped.n++;
    else {
      ids.add(id);
      out.push(clean(parsed));
    }
  }
  return out;
}

/** Parsuje i sprawdza plik kopii. Niepoprawne wpisy pomija (licznik `skipped`). */
export function parseBackup(text: string): { backup: Backup; skipped: number } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('To nie jest poprawny plik JSON.');
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP) throw new BackupError('To nie jest kopia danych Skąpiec Plus.');
  if (!num(raw.version) || raw.version > BACKUP_VERSION) {
    throw new BackupError('Kopia pochodzi z nowszej wersji rozszerzenia — zaktualizuj je.');
  }
  const skipped = { n: 0 };
  const backup: Backup = {
    app: BACKUP_APP,
    version: raw.version,
    exportedAt: str(raw.exportedAt) ? raw.exportedAt : '',
    settings: settings(raw.settings),
    favorites: list(raw.favorites, favorite, skipped),
    alerts: list(raw.alerts, alert, skipped),
    savedSearches: list(raw.savedSearches, savedSearch, skipped),
    recent: list(raw.recent, recent, skipped),
  };
  return { backup, skipped: skipped.n };
}

/** Dokleja wpisy o nowych id; istniejące zostają bez zmian. */
function mergeById<T extends { id: string }>(current: T[], incoming: T[]): { list: T[]; added: number } {
  const ids = new Set(current.map((x) => x.id));
  const fresh = incoming.filter((x) => !ids.has(x.id));
  return { list: [...current, ...fresh], added: fresh.length };
}

/**
 * merge   — dodaje brakujące wpisy, nic nie nadpisuje; e-mail z kopii tylko gdy w ustawieniach go brak.
 * replace — zastępuje wszystkie dane i ustawienia zawartością kopii.
 */
export async function importData(backup: Backup, mode: ImportMode, skipped = 0): Promise<ImportResult> {
  if (mode === 'replace') {
    const limited = backup.recent.slice(0, backup.settings.recentLimit);
    await Promise.all([
      settingsItem.setValue(backup.settings),
      favoritesItem.setValue(backup.favorites),
      alertsItem.setValue(backup.alerts),
      savedSearchesItem.setValue(backup.savedSearches),
      recentItem.setValue(limited),
    ]);
    return {
      favorites: backup.favorites.length,
      alerts: backup.alerts.length,
      savedSearches: backup.savedSearches.length,
      recent: limited.length,
      skipped,
    };
  }

  const [current, favorites, alerts, searches, recentList] = await Promise.all([
    getSettings(),
    favoritesItem.getValue(),
    alertsItem.getValue(),
    savedSearchesItem.getValue(),
    recentItem.getValue(),
  ]);
  const fav = mergeById(favorites, backup.favorites);
  const al = mergeById(alerts, backup.alerts);
  const ss = mergeById(searches, backup.savedSearches);

  // Historia: nowsze wizyty wygrywają, kolejność od najnowszej, przycięta do limitu.
  const knownIds = new Set(recentList.map((r) => r.id));
  let rec = [...recentList].sort((a, b) => b.viewedAt - a.viewedAt);
  for (const r of [...backup.recent].sort((a, b) => a.viewedAt - b.viewedAt)) {
    const existing = rec.find((x) => x.id === r.id);
    if (existing && existing.viewedAt >= r.viewedAt) continue;
    const { viewedAt, ...product } = r;
    rec = recordView(rec, product, viewedAt, Number.MAX_SAFE_INTEGER);
  }
  rec.sort((a, b) => b.viewedAt - a.viewedAt);
  rec = rec.slice(0, current.recentLimit);
  const recAdded = rec.filter((r) => !knownIds.has(r.id)).length;

  await Promise.all([
    !current.email && backup.settings.email
      ? settingsItem.setValue({ ...current, email: backup.settings.email })
      : undefined,
    fav.added ? favoritesItem.setValue(fav.list) : undefined,
    al.added ? alertsItem.setValue(al.list) : undefined,
    ss.added ? savedSearchesItem.setValue(ss.list) : undefined,
    JSON.stringify(rec) !== JSON.stringify(recentList) ? recentItem.setValue(rec) : undefined,
  ]);
  return { favorites: fav.added, alerts: al.added, savedSearches: ss.added, recent: recAdded, skipped };
}

/** Usuwa wszystkie dane rozszerzenia (ustawienia wracają do domyślnych). */
export async function clearAllData(): Promise<void> {
  await Promise.all([
    settingsItem.setValue(DEFAULT_SETTINGS),
    favoritesItem.setValue([]),
    alertsItem.setValue([]),
    savedSearchesItem.setValue([]),
    recentItem.setValue([]),
  ]);
}

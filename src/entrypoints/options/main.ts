import {
  BackupError,
  backupFileName,
  clearAllData,
  exportData,
  importData,
  parseBackup,
  type ImportMode,
  type ImportResult,
} from '../../lib/backup';
import {
  alertsItem,
  favoritesItem,
  getSettings,
  recentItem,
  savedSearchesItem,
  settingsItem,
} from '../../lib/storage';
import { h } from '../../ui/dom';
import { saveSettings } from '../../ui/my-skapiec';
import { settingsView } from '../../ui/panel-views';
import '../../ui/panel.css';
import './style.css';

const COUNTS = [
  { label: 'Ulubione', item: favoritesItem },
  { label: 'Alerty', item: alertsItem },
  { label: 'Zapisane wyszukiwania', item: savedSearchesItem },
  { label: 'Ostatnio oglądane', item: recentItem },
] as const;

function section(title: string, ...children: (Node | null)[]): HTMLElement {
  return h('section', { class: 'card' }, h('h2', { class: 'card__title' }, title), ...children);
}

function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return `${n} ${one}`;
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
}

export function describeImport(r: ImportResult, mode: ImportMode): string {
  const parts = [
    `ulubione: ${r.favorites}`,
    `alerty: ${r.alerts}`,
    `wyszukiwania: ${r.savedSearches}`,
    `historia: ${r.recent}`,
  ].join(', ');
  const head = mode === 'merge' ? `Dodano — ${parts}.` : `Dane zastąpione — ${parts}.`;
  return r.skipped ? `${head} Pominięto ${plural(r.skipped, 'niepoprawny wpis', 'niepoprawne wpisy', 'niepoprawnych wpisów')}.` : head;
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mountOptions(app: HTMLElement, signal: AbortSignal): Promise<void> {
  // ---------- ustawienia ----------
  const settingsBox = h('div', { class: 'settings-box' });
  const renderSettings = async () =>
    settingsBox.replaceChildren(settingsView(await getSettings(), { updateSettings: saveSettings }));

  // ---------- dane ----------
  const counts = h('ul', { class: 'counts' });
  const renderCounts = async () => {
    const values = await Promise.all(COUNTS.map((c) => c.item.getValue()));
    counts.replaceChildren(
      ...COUNTS.map((c, i) =>
        h('li', {}, h('span', {}, c.label), h('strong', { class: 'counts__value' }, String(values[i]!.length))),
      ),
    );
  };

  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const say = (text: string, kind: 'ok' | 'error') => {
    status.textContent = text;
    status.className = `status status--${kind}`;
  };

  const exportBtn = h('button', { type: 'button', class: 'btn btn--primary', id: 'skp-plus-export' }, 'Eksportuj do pliku JSON');
  exportBtn.addEventListener('click', async () => {
    const data = await exportData();
    download(backupFileName(), JSON.stringify(data, null, 2));
    say('Plik kopii został zapisany.', 'ok');
  });

  const mode = (value: ImportMode, label: string, hint: string, checked = false) =>
    h(
      'label',
      { class: 'check' },
      h('input', { type: 'radio', name: 'import-mode', value, checked }),
      h('span', {}, label, h('small', {}, hint)),
    );
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', id: 'skp-plus-import', class: 'visually-hidden' });
  const importBtn = h('label', { class: 'btn', for: 'skp-plus-import' }, 'Importuj z pliku…');
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    const chosen = (app.querySelector<HTMLInputElement>('input[name="import-mode"]:checked')?.value ?? 'merge') as ImportMode;
    try {
      const { backup, skipped } = parseBackup(await file.text());
      if (
        chosen === 'replace' &&
        !window.confirm('Zastąpić wszystkie obecne dane i ustawienia zawartością pliku? Tej operacji nie można cofnąć.')
      ) {
        return;
      }
      say(describeImport(await importData(backup, chosen, skipped), chosen), 'ok');
    } catch (e) {
      say(e instanceof BackupError ? e.message : 'Nie udało się wczytać pliku.', 'error');
    }
  });

  const clearBtn = h('button', { type: 'button', class: 'btn btn--danger', id: 'skp-plus-clear' }, 'Usuń wszystkie dane');
  clearBtn.addEventListener('click', async () => {
    if (!window.confirm('Usunąć ulubione, alerty, wyszukiwania, historię i ustawienia? Tej operacji nie można cofnąć.')) return;
    await clearAllData();
    say('Wszystkie dane zostały usunięte.', 'ok');
  });

  app.replaceChildren(
    h(
      'header',
      { class: 'page-header' },
      h('h1', {}, 'Skąpiec Plus'),
      h('p', {}, 'Ustawienia i kopia zapasowa danych rozszerzenia.'),
    ),
    section('Ustawienia', settingsBox),
    section(
      'Twoje dane',
      counts,
      h('div', { class: 'actions' }, exportBtn),
      h(
        'fieldset',
        { class: 'import' },
        h('legend', { class: 'field__label' }, 'Import z pliku'),
        mode('merge', 'Dołącz do obecnych danych', 'Dodaje brakujące wpisy, niczego nie nadpisuje.', true),
        mode('replace', 'Zastąp obecne dane', 'Usuwa obecne dane i ustawienia, wczytuje te z pliku.'),
        h('div', { class: 'actions' }, fileInput, importBtn),
      ),
      status,
      h('div', { class: 'actions actions--end' }, clearBtn),
    ),
    h(
      'p',
      { class: 'privacy' },
      'Dane są przechowywane wyłącznie w Twojej przeglądarce (ustawienia synchronizują się z kontem przeglądarki). ' +
        'Rozszerzenie nie wysyła ich nigdzie.',
    ),
  );

  const unwatch = [
    ...COUNTS.map((c) => c.item.watch(() => void renderCounts())),
    // Ustawienia zmienione gdzie indziej (panel, import) — ale nie w trakcie edycji pola na tej stronie.
    settingsItem.watch(() => {
      if (!settingsBox.contains(document.activeElement)) void renderSettings();
    }),
  ];
  signal.addEventListener('abort', () => unwatch.forEach((fn) => fn()));

  return Promise.all([renderSettings(), renderCounts()]).then(() => undefined);
}

const app = document.getElementById('app');
if (app) void mountOptions(app, new AbortController().signal);

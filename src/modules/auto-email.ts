import { onDomChange } from '../lib/observe';
import { SEL } from '../lib/selectors';
import { getSettings, settingsItem } from '../lib/storage';
import { DEFAULT_SETTINGS, type Settings } from '../lib/types';

const MARK = 'skpPlusEmail'; // data-skp-plus-email

/**
 * Po ilu ms próbujemy wpisać e-mail. Formularz (react-hook-form) przy montowaniu robi
 * reset({ email: "" }), który może skasować zbyt wczesne wypełnienie — więc ponawiamy,
 * dopóki pole jest puste i użytkownik sam niczego nie wpisał.
 */
export const FILL_DELAYS = [50, 300, 800, 1500];

/**
 * Ustawia wartość tak, żeby React/react-hook-form ją zauważył: natywny setter (omija tracker
 * wartości Reacta) + zdarzenia input/change z bubblingiem. Formularz NIE jest wysyłany.
 */
export function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function watchInput(input: HTMLInputElement, getSettings: () => Settings, signal: AbortSignal): void {
  let userTouched = false;
  const onUser = (e: Event) => {
    if (e.isTrusted) userTouched = true;
  };
  input.addEventListener('input', onUser, { signal });
  input.addEventListener('keydown', onUser, { signal });

  const timers = FILL_DELAYS.map((ms) =>
    setTimeout(() => {
      const { email, autoFillEmail } = getSettings();
      if (signal.aborted || userTouched || !autoFillEmail || !email) return;
      if (!input.isConnected || input.value !== '') return;
      setInputValue(input, email);
    }, ms),
  );
  signal.addEventListener('abort', () => timers.forEach(clearTimeout));
}

export async function initAutoEmail(signal: AbortSignal): Promise<void> {
  let settings = await getSettings();
  const unwatch = settingsItem.watch((v) => (settings = { ...DEFAULT_SETTINGS, ...v }));
  signal.addEventListener('abort', unwatch);

  onDomChange(() => {
    // Tylko formularze alertu — newsletter na każdej stronie też ma pole e-mail.
    for (const form of document.querySelectorAll<HTMLFormElement>(SEL.alert.forms)) {
      const input = form.querySelector<HTMLInputElement>(SEL.alert.email);
      if (!input || input.dataset[MARK]) continue;
      input.dataset[MARK] = '';
      watchInput(input, () => settings, signal);
    }
  }, signal);
}

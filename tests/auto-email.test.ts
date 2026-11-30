import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { updateSettings } from '../src/lib/storage';
import { FILL_DELAYS, initAutoEmail, setInputValue } from '../src/modules/auto-email';

const formsHtml = readFileSync(join(process.cwd(), 'tests/fixtures/price-alert-forms.html'), 'utf8');
const EMAIL = 'jan@example.pl';
const LAST = FILL_DELAYS.at(-1)!;

const input = (form: string) => document.querySelector<HTMLInputElement>(`form.${form} input[aria-label="email"]`)!;

let ac: AbortController;
beforeEach(async () => {
  fakeBrowser.reset();
  ac = new AbortController();
  document.body.innerHTML = '';
  await updateSettings({ email: EMAIL });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  ac.abort();
  vi.useRealTimers();
});

async function openModalAndWait() {
  document.body.innerHTML = formsHtml; // modal renderuje formularz po inicjalizacji
  await vi.advanceTimersByTimeAsync(200); // debounce MutationObserver
  await vi.advanceTimersByTimeAsync(LAST);
}

describe('setInputValue', () => {
  it('sets value and fires bubbling input + change', () => {
    document.body.innerHTML = '<form><input /></form>';
    const el = document.querySelector('input')!;
    const events: string[] = [];
    document.body.addEventListener('input', () => events.push('input'));
    document.body.addEventListener('change', () => events.push('change'));
    setInputValue(el, 'x@y.pl');
    expect(el.value).toBe('x@y.pl');
    expect(events).toEqual(['input', 'change']);
  });
});

describe('auto email', () => {
  it('fills both alert form variants, never the newsletter', async () => {
    await initAutoEmail(ac.signal);
    await openModalAndWait();
    expect(input('price-alert-form').value).toBe(EMAIL);
    expect(input('price-alert-form-old').value).toBe(EMAIL);
    expect(input('newsletter-form').value).toBe('');
  });

  it('does not submit the form', async () => {
    await initAutoEmail(ac.signal);
    const submit = vi.fn((e: Event) => e.preventDefault());
    document.addEventListener('submit', submit);
    await openModalAndWait();
    expect(submit).not.toHaveBeenCalled();
    document.removeEventListener('submit', submit);
  });

  it('re-fills after the form resets the field on mount', async () => {
    await initAutoEmail(ac.signal);
    document.body.innerHTML = formsHtml;
    await vi.advanceTimersByTimeAsync(200 + FILL_DELAYS[0]!);
    const el = input('price-alert-form');
    expect(el.value).toBe(EMAIL);
    el.value = ''; // reset({ email: "" }) z react-hook-form
    await vi.advanceTimersByTimeAsync(LAST);
    expect(el.value).toBe(EMAIL);
  });

  it('does not override what the user typed', async () => {
    await initAutoEmail(ac.signal);
    document.body.innerHTML = formsHtml;
    await vi.advanceTimersByTimeAsync(200);
    const el = input('price-alert-form');
    el.value = 'inny@adres.pl';
    await vi.advanceTimersByTimeAsync(LAST);
    expect(el.value).toBe('inny@adres.pl');
  });

  it('does nothing when disabled or no email configured', async () => {
    await updateSettings({ autoFillEmail: false });
    await initAutoEmail(ac.signal);
    await openModalAndWait();
    expect(input('price-alert-form').value).toBe('');

    ac.abort();
    ac = new AbortController();
    await updateSettings({ autoFillEmail: true, email: '' });
    await initAutoEmail(ac.signal);
    await openModalAndWait();
    expect(input('price-alert-form').value).toBe('');
  });

  it('picks up settings changed while the page is open', async () => {
    await updateSettings({ email: '' });
    await initAutoEmail(ac.signal);
    await updateSettings({ email: 'nowy@adres.pl' });
    await openModalAndWait();
    expect(input('price-alert-form').value).toBe('nowy@adres.pl');
  });
});

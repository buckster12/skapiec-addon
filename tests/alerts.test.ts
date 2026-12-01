import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { addSubmitted, applyHashEvent, enrichAlerts, parseAlertHash } from '../src/lib/alerts';
import { alertsItem, updateSettings } from '../src/lib/storage';
import type { PriceAlert } from '../src/lib/types';
import alertHashScript from '../src/entrypoints/alert-hash.content';
import { initAlerts, readAlertForm } from '../src/modules/alerts';

const fixture = (name: string) => readFileSync(join(process.cwd(), 'tests/fixtures', name), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const PRODUCT = {
  id: '927187529',
  url: 'https://www.skapiec.pl/site/cat/200/comp/927187529',
  name: 'Apple iPhone 15 5G 128GB Różowy',
  image: 'img',
  price: 1799,
};
const PAGE = { productId: PRODUCT.id, productUrl: PRODUCT.url, email: 'jan@example.pl' };

const alert = (extra: Partial<PriceAlert>): PriceAlert => ({
  id: 'a1',
  productId: PRODUCT.id,
  productName: PRODUCT.name,
  productUrl: PRODUCT.url,
  targetPrice: 1709.05,
  email: 'jan@example.pl',
  createdAt: 100,
  status: 'pending',
  ...extra,
});

describe('parseAlertHash', () => {
  it('parses the real confirmation redirect hash', () => {
    // 302 z /alert-cenowy/potwierdz/<token> (sprawdzone 2026-11-30)
    expect(parseAlertHash('#?popup=alert-cenowy-potwierdzony&cena=1519.05')).toEqual({
      type: 'confirmed',
      price: 1519.05,
    });
  });

  it('parses removed and failed', () => {
    expect(parseAlertHash('#?popup=alert-cenowy-usuniety')).toEqual({ type: 'removed', price: undefined });
    expect(parseAlertHash('#?popup=alert-cenowy-nie-ustawiony&blad=Z%C5%82y%20token')).toEqual({
      type: 'failed',
      error: 'Zły token',
    });
  });

  it('ignores unrelated hashes', () => {
    expect(parseAlertHash('')).toBeUndefined();
    expect(parseAlertHash('#opis')).toBeUndefined();
    expect(parseAlertHash('#?popup=cos-innego')).toBeUndefined();
  });
});

describe('addSubmitted', () => {
  it('adds a pending alert with product snapshot', () => {
    expect(addSubmitted([], { product: PRODUCT, targetPrice: 1709.05, email: 'jan@example.pl' }, 5)).toEqual([
      {
        id: `${PRODUCT.id}-5`,
        productId: PRODUCT.id,
        productName: PRODUCT.name,
        productUrl: PRODUCT.url,
        image: 'img',
        targetPrice: 1709.05,
        priceAtCreate: 1799,
        email: 'jan@example.pl',
        createdAt: 5,
        status: 'pending',
      },
    ]);
  });

  it('does not duplicate the same alert', () => {
    const list = [alert({ status: 'confirmed' })];
    const next = addSubmitted(list, { product: PRODUCT, targetPrice: 1709.05, email: 'jan@example.pl' }, 9);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ id: 'a1', createdAt: 9, status: 'confirmed' });
  });

  it('keeps a different target price as a separate alert', () => {
    const next = addSubmitted([alert({})], { product: PRODUCT, targetPrice: 1500, email: 'jan@example.pl' }, 9);
    expect(next).toHaveLength(2);
  });
});

describe('applyHashEvent', () => {
  it('confirms the matching pending alert', () => {
    const next = applyHashEvent([alert({})], { type: 'confirmed', price: 1709.05 }, PAGE, 7)!;
    expect(next[0]).toMatchObject({ status: 'confirmed', statusChangedAt: 7 });
  });

  it('creates a confirmed alert when there is no local record', () => {
    const next = applyHashEvent([], { type: 'confirmed', price: 1519.05 }, PAGE, 7)!;
    expect(next).toEqual([
      {
        id: `${PRODUCT.id}-7`,
        productId: PRODUCT.id,
        productName: '',
        productUrl: PRODUCT.url,
        targetPrice: 1519.05,
        email: 'jan@example.pl',
        createdAt: 7,
        status: 'confirmed',
        statusChangedAt: 7,
      },
    ]);
  });

  it('is a no-op when the link is clicked again', () => {
    expect(applyHashEvent([alert({ status: 'confirmed' })], { type: 'confirmed', price: 1709.05 }, PAGE)).toBeUndefined();
  });

  it('marks removal', () => {
    const next = applyHashEvent([alert({ status: 'confirmed' })], { type: 'removed' }, PAGE, 8)!;
    expect(next[0]).toMatchObject({ status: 'removed', statusChangedAt: 8 });
  });

  it('ignores failures and other products', () => {
    expect(applyHashEvent([alert({})], { type: 'failed' }, PAGE)).toBeUndefined();
    expect(applyHashEvent([alert({})], { type: 'removed' }, { ...PAGE, productId: '1' })).toBeUndefined();
  });
});

describe('enrichAlerts', () => {
  it('fills name and image of alerts created from the hash', () => {
    const next = enrichAlerts([alert({ productName: '', image: undefined })], PRODUCT)!;
    expect(next[0]).toMatchObject({ productName: PRODUCT.name, image: 'img', priceAtCreate: 1799 });
    expect(enrichAlerts(next, PRODUCT)).toBeUndefined();
  });
});

describe('readAlertForm', () => {
  beforeEach(() => {
    document.body.innerHTML = fixture('price-alert-forms.html');
  });

  it('reads email and target price from both variants', () => {
    for (const cls of ['price-alert-form', 'price-alert-form-old']) {
      const form = document.querySelector<HTMLFormElement>(`form.${cls}`)!;
      form.querySelector<HTMLInputElement>('input[aria-label="email"]')!.value = ' jan@example.pl ';
      expect(readAlertForm(form)).toEqual({
        email: 'jan@example.pl',
        targetPrice: cls === 'price-alert-form' ? 1709.05 : 1619,
      });
    }
  });

  it('returns undefined without email', () => {
    expect(readAlertForm(document.querySelector<HTMLFormElement>('form.price-alert-form')!)).toBeUndefined();
  });
});

describe('alerts on the product page', () => {
  let ac: AbortController;
  beforeEach(() => {
    fakeBrowser.reset();
    ac = new AbortController();
    history.replaceState(null, '', '/site/cat/200/comp/927187529');
    document.body.innerHTML = fixture('product-top-section.html');
  });
  afterEach(() => ac.abort());

  function submitAlertForm() {
    document.body.insertAdjacentHTML('beforeend', fixture('price-alert-forms.html'));
    const form = document.querySelector<HTMLFormElement>('form.price-alert-form')!;
    form.querySelector<HTMLInputElement>('input[aria-label="email"]')!.value = 'jan@example.pl';
    form.addEventListener('submit', (e) => e.preventDefault()); // jak react-hook-form
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  it('records a pending alert only after the confirm modal appears', async () => {
    await initAlerts(ac.signal);
    submitAlertForm();
    await wait(200);
    expect(await alertsItem.getValue()).toEqual([]);

    document.body.insertAdjacentHTML('beforeend', '<div class="price-alert-modal-confirm">Jeszcze tylko…</div>');
    await wait(200);
    expect(await alertsItem.getValue()).toMatchObject([
      { productId: PRODUCT.id, productName: PRODUCT.name, targetPrice: 1709.05, status: 'pending' },
    ]);
  });

  it('shows a badge in its own row above the "Historia cen" header', async () => {
    await alertsItem.setValue([alert({ status: 'confirmed', targetPrice: 1519.05 })]);
    await initAlerts(ac.signal);
    const badge = document.querySelector('.skp-plus-alert-badge')!;
    expect(badge.nextElementSibling?.classList.contains('price-history-section__header')).toBe(true);
    expect(badge.parentElement?.classList.contains('price-history-section')).toBe(true);
    expect(badge.textContent).toBe('Twój alert: ≤ 1 519,05 zł · aktywny');
  });

  it('enriches alerts created from the confirmation hash', async () => {
    await alertsItem.setValue([alert({ productName: '', image: undefined })]);
    await initAlerts(ac.signal);
    expect((await alertsItem.getValue())[0]?.productName).toBe(PRODUCT.name);
  });
});

describe('alert-hash content script (document_start)', () => {
  beforeEach(() => fakeBrowser.reset());

  it('captures confirmation from the redirect URL', async () => {
    await updateSettings({ email: 'jan@example.pl' });
    history.replaceState(null, '', '/site/cat/200/comp/932171811#?popup=alert-cenowy-potwierdzony&cena=1519.05');
    expect(alertHashScript.runAt).toBe('document_start');
    await alertHashScript.main({} as never);
    expect(await alertsItem.getValue()).toMatchObject([
      { productId: '932171811', targetPrice: 1519.05, status: 'confirmed', email: 'jan@example.pl' },
    ]);
  });
});

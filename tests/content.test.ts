import { describe, expect, it } from 'vitest';
import contentScript from '../src/entrypoints/skapiec.content';

describe('skapiec content script', () => {
  it('matches only skapiec.pl', () => {
    expect(contentScript.matches).toEqual(['https://www.skapiec.pl/*', 'https://skapiec.pl/*']);
  });

  it('marks the document as ready', () => {
    contentScript.main({} as never);
    expect(document.documentElement.dataset.skapiecPlus).toBe('ready');
  });
});

/* global $effect */

import { flushSync } from 'svelte';
import { expect, it } from 'vitest';

import { _reset, addMessages, format } from './index.svelte.js';

it('updates a formatted value as locales and messages are added', () => {
  _reset();

  /** @type {string[]} */
  const seen = [];

  const stop = $effect.root(() => {
    $effect(() => {
      seen.push(`${format('a', { locale: 'en' })}|${format('toString', { locale: 'en' })}`);
    });
  });

  flushSync();
  addMessages('en', { b: 'B' });
  flushSync();
  addMessages('en', { a: 'A', toString: 'S' });
  flushSync();
  stop();

  expect(seen[0]).toBe('a|toString');
  expect(seen.at(-1)).toBe('A|S');
});

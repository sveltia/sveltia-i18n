/* global $effect */

import { flushSync } from 'svelte';
import { expect, it } from 'vitest';

import {
  _reset,
  addMessages,
  dictionary,
  format,
  registerMessageFunction,
} from './index.svelte.js';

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

it('registers messages from an effect about as fast as from anywhere else', () => {
  _reset();

  const map = Object.fromEntries(
    Array.from({ length: 3000 }, (_item, index) => [`key${index}`, `Message ${index} {$name}`]),
  );

  const locales = ['en', 'fr', 'de', 'es', 'it', 'pt', 'nl', 'sv', 'da', 'fi', 'pl', 'cs'];

  /**
   * Register every locale, and time it.
   * @param {string} suffix Appended to the locale codes, so each run registers new locales.
   * @returns {number} Milliseconds taken.
   */
  const register = (suffix) => {
    const start = performance.now();

    locales.forEach((code) => {
      addMessages(`${code}-${suffix}`, map);
    });

    return performance.now() - start;
  };

  // Warm up the message compiler, so the two runs below are comparable
  register('Zzzz');

  const outside = register('Latn');
  let inside = 0;

  const stop = $effect.root(() => {
    $effect(() => {
      inside = register('Cyrl');
    });
  });

  flushSync();
  stop();

  // A reactive signal per message, created in the effect, made this more than five times slower
  expect(inside).toBeLessThan(outside * 3 + 50);
});

it('tells the readers of a locale once when many messages are added', () => {
  _reset();
  addMessages('en', { a: 'A' });

  let runs = 0;

  const stop = $effect.root(() => {
    $effect(() => {
      format('a', { locale: 'en' });
      runs += 1;
    });
  });

  flushSync();
  addMessages('en', { b: 'B', c: 'C', d: 'D' });
  flushSync();
  stop();

  expect(runs).toBe(2);
});

it('settles when one effect both reads a message and registers messages', () => {
  _reset();

  let runs = 0;
  let seen = '';

  const stop = $effect.root(() => {
    $effect(() => {
      runs += 1;
      seen = format('a', { locale: 'en' });
      addMessages('en', { a: 'A', b: 'B' });
    });
  });

  flushSync();
  stop();

  // Once for the messages it registered itself, and no more
  expect(runs).toBe(2);
  expect(seen).toBe('A');
});

it('compiles a message again once a custom function is registered', () => {
  _reset();
  addMessages('en', { a: '{$x :shout}' });

  const before = dictionary.en.a;

  addMessages('en', { a: '{$x :shout}' });
  expect(dictionary.en.a).toBe(before);

  registerMessageFunction('shout', (_ctx, _options, input) => ({
    type: 'shout',
    // eslint-disable-next-line jsdoc/require-jsdoc
    toString: () => String(input).toUpperCase(),
  }));
  addMessages('en', { a: '{$x :shout}' });
  expect(dictionary.en.a).not.toBe(before);
});

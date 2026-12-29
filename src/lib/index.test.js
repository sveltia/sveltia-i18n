/* eslint-disable jsdoc/require-jsdoc, max-classes-per-file */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  _,
  _reset,
  addMessages,
  date,
  dictionary,
  format,
  getLocaleFromHash,
  getLocaleFromHostname,
  getLocaleFromNavigator,
  getLocaleFromPathname,
  getLocaleFromQueryString,
  init,
  isLoading,
  isRTL,
  json,
  locale,
  locales,
  negotiateLocale,
  number,
  register,
  registerMessageFunction,
  t,
  time,
  waitLocale,
} from './index.svelte.js';

// MF2 wraps resolved values in Unicode bidi-isolation characters (U+2068 / U+2069).
const stripBidi = (/** @type {string} */ s) => s.replace(/[\u2068\u2069]/g, '');

beforeEach(() => {
  _reset();
});

describe('locale', () => {
  it('starts empty', () => {
    expect(locale.current).toBe('');
  });

  it('set() updates current', () => {
    locale.set('en-US');
    expect(locale.current).toBe('en-US');
  });

  it('throws when value is not a string', () => {
    expect(() => locale.set(/** @type {any} */ (null))).toThrow(TypeError);
    expect(() => locale.set(/** @type {any} */ (42))).toThrow(TypeError);
  });
});

describe('isLoading', () => {
  it('returns false when no locale is set', () => {
    expect(isLoading()).toBe(false);
  });

  it('returns true when locale is set but its messages are not yet available', () => {
    locale.set('en-US');
    expect(isLoading()).toBe(true);
  });

  it('returns false when dictionary has entries but locale is empty', () => {
    addMessages('en-US', { hello: 'Hello!' });
    expect(isLoading()).toBe(false);
  });

  it('returns false once messages for the active locale are loaded', () => {
    addMessages('en-US', { hello: 'Hello!' });
    locale.set('en-US');
    expect(isLoading()).toBe(false);
  });

  it('returns true while an async loader is in-flight, false once it settles', async () => {
    /** @type {(value?: any) => void} */
    let resolve = /** @type {any} */ (undefined);

    const pending = new Promise((res) => {
      resolve = res;
    });

    register('zh', () => pending.then(() => ({ ni: 'Nǐ hǎo' })));
    locale.set('zh');

    expect(isLoading()).toBe(true);
    resolve();
    await waitLocale('zh');
    expect(isLoading()).toBe(false);
  });
});

describe('isRTL', () => {
  it('returns false when no locale is set', () => {
    expect(isRTL()).toBe(false);
  });

  it('returns false for LTR locales', () => {
    locale.set('en-US');
    expect(isRTL()).toBe(false);
  });

  it('returns false for LTR locales (ja)', () => {
    locale.set('ja');
    expect(isRTL()).toBe(false);
  });

  it('returns true for RTL locales (ar)', () => {
    locale.set('ar');
    expect(isRTL()).toBe(true);
  });

  it('returns true for RTL locales (he)', () => {
    locale.set('he');
    expect(isRTL()).toBe(true);
  });

  it('returns true for RTL locales (fa)', () => {
    locale.set('fa');
    expect(isRTL()).toBe(true);
  });

  it('returns true for RTL locales (ur)', () => {
    locale.set('ur');
    expect(isRTL()).toBe(true);
  });

  it('returns false for an invalid locale tag', () => {
    locale.set('!!!invalid!!!');
    expect(isRTL()).toBe(false);
  });

  it('accepts an explicit locale argument (RTL)', () => {
    expect(isRTL('ar')).toBe(true);
    expect(isRTL('he')).toBe(true);
  });

  it('accepts an explicit locale argument (LTR)', () => {
    expect(isRTL('en-US')).toBe(false);
    expect(isRTL('ja')).toBe(false);
  });

  it('explicit locale overrides the active locale', () => {
    locale.set('ar');
    expect(isRTL('en-US')).toBe(false);
    locale.set('en-US');
    expect(isRTL('ar')).toBe(true);
  });

  it('returns false for an invalid explicit locale tag', () => {
    expect(isRTL('!!!invalid!!!')).toBe(false);
  });
});

describe('getLocaleFromNavigator', () => {
  it('returns the first preferred language from navigator.languages', () => {
    vi.stubGlobal('navigator', { languages: ['fr', 'en-US'], language: 'en-US' });
    expect(getLocaleFromNavigator()).toBe('fr');
    vi.unstubAllGlobals();
  });

  it('falls back to navigator.language when languages is empty', () => {
    vi.stubGlobal('navigator', { languages: [], language: 'ja' });
    expect(getLocaleFromNavigator()).toBe('ja');
    vi.unstubAllGlobals();
  });

  it('falls back to navigator.language when languages is not defined', () => {
    vi.stubGlobal('navigator', { language: 'de' });
    expect(getLocaleFromNavigator()).toBe('de');
    vi.unstubAllGlobals();
  });

  it('returns undefined on the server (no navigator)', () => {
    vi.stubGlobal('navigator', undefined);
    expect(getLocaleFromNavigator()).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('negotiates the preferred languages against the registered locales', () => {
    addMessages('en-US', { greeting: 'Hello' });
    addMessages('ja', { greeting: 'こんにちは' });
    // `fr-FR` is unavailable, so the second choice wins — and is returned as `ja`, not `ja-JP`
    vi.stubGlobal('navigator', { languages: ['fr-FR', 'ja-JP'], language: 'fr-FR' });
    expect(getLocaleFromNavigator()).toBe('ja');
    vi.unstubAllGlobals();
  });

  it('skips a language that is only available in another script', () => {
    addMessages('en-US', { greeting: 'Hello' });
    addMessages('zh-CN', { greeting: '你好' });
    addMessages('ja', { greeting: 'こんにちは' });
    vi.stubGlobal('navigator', { languages: ['zh-TW', 'ja'], language: 'zh-TW' });
    expect(getLocaleFromNavigator()).toBe('ja');
    vi.unstubAllGlobals();
  });

  it('returns the first preferred language when none of them is available', () => {
    addMessages('en-US', { greeting: 'Hello' });
    // `locale.set()` negotiates again and applies the fallback locale
    vi.stubGlobal('navigator', { languages: ['de-DE', 'fr'], language: 'de-DE' });
    expect(getLocaleFromNavigator()).toBe('de-DE');
    vi.unstubAllGlobals();
  });
});

describe('init', () => {
  it('sets locale to initialLocale', () => {
    init({ fallbackLocale: 'en-US', initialLocale: 'fr' });
    expect(locale.current).toBe('fr');
  });

  it('falls back to fallbackLocale when initialLocale is not a registered locale', () => {
    addMessages('en-US', { hello: 'Hello!' });
    init({ fallbackLocale: 'en-US', initialLocale: 'fr' });
    expect(locale.current).toBe('en-US');
  });

  it('does not change locale when initialLocale is omitted', () => {
    init({ fallbackLocale: 'en-US' });
    expect(locale.current).toBe('');
  });

  it('second call updates fallbackLocale without wiping existing messages', () => {
    addMessages('en-US', { hello: 'Hello!' });
    init({ fallbackLocale: 'en-US' });
    init({ fallbackLocale: 'fr' });
    addMessages('fr', { hello: 'Bonjour !' });
    locale.set('de');
    // fallback is now 'fr', but en-US messages still exist
    expect(format('hello')).toBe('Bonjour !');
    expect(dictionary['en-US'].hello).toBeDefined();
  });

  it('throws when fallbackLocale is not a string', () => {
    expect(() => init(/** @type {any} */ ({ fallbackLocale: null }))).toThrow(TypeError);
    expect(() => init(/** @type {any} */ ({ fallbackLocale: 42 }))).toThrow(TypeError);
    expect(() => init(/** @type {any} */ ({}))).toThrow(TypeError);
  });

  it('throws when initialLocale is not a string', () => {
    expect(() => init(/** @type {any} */ ({ fallbackLocale: 'en', initialLocale: 42 }))).toThrow(
      TypeError,
    );
    expect(() => init(/** @type {any} */ ({ fallbackLocale: 'en', initialLocale: null }))).toThrow(
      TypeError,
    );
  });

  it('throws when handleMissingMessage is not a function', () => {
    expect(() =>
      init(/** @type {any} */ ({ fallbackLocale: 'en', handleMissingMessage: 'handler' })),
    ).toThrow(TypeError);
    expect(() =>
      init(/** @type {any} */ ({ fallbackLocale: 'en', handleMissingMessage: 42 })),
    ).toThrow(TypeError);
  });
});

describe('addMessages', () => {
  it('registers the locale in the locales array', () => {
    addMessages('en-US', { hello: 'Hello!' });
    expect(locales).toContain('en-US');
  });

  it('does not add duplicate locales', () => {
    addMessages('en-US', { hello: 'Hello!' });
    addMessages('en-US', { world: 'World!' });
    expect(locales).toHaveLength(1);
  });

  it('merges new keys into an existing locale entry', () => {
    addMessages('en-US', { hello: 'Hello!' });
    addMessages('en-US', { world: 'World!' });
    expect(dictionary['en-US'].hello).toBeDefined();
    expect(dictionary['en-US'].world).toBeDefined();
  });

  it('stores a MessageFormat instance for each key', () => {
    addMessages('en-US', { hello: 'Hello!' });
    expect(typeof dictionary['en-US'].hello.format).toBe('function');
  });

  it('accepts multiple dict arguments and merges them (variadic)', () => {
    addMessages('en-US', { a: 'A' }, { b: 'B' }, { c: 'C' });
    locale.set('en-US');
    expect(format('a')).toBe('A');
    expect(format('b')).toBe('B');
    expect(format('c')).toBe('C');
  });

  it('coerces non-string leaf values to strings (e.g. YAML numbers/booleans)', () => {
    addMessages('en-US', { count: /** @type {any} */ (42), flag: /** @type {any} */ (true) });
    locale.set('en-US');
    expect(format('count')).toBe('42');
    expect(format('flag')).toBe('true');
  });

  it('throws when localeCode is not a non-empty string', () => {
    expect(() => addMessages(/** @type {any} */ (null), {})).toThrow(TypeError);
    expect(() => addMessages(/** @type {any} */ (42), {})).toThrow(TypeError);
    expect(() => addMessages('', {})).toThrow(TypeError);
  });

  it('throws when a map is not a plain object', () => {
    expect(() => addMessages('en', /** @type {any} */ (null))).toThrow(TypeError);
    expect(() => addMessages('en', /** @type {any} */ ('string'))).toThrow(TypeError);
    expect(() => addMessages('en', /** @type {any} */ ([{ a: '1' }]))).toThrow(TypeError);
    expect(() => addMessages('en', {}, /** @type {any} */ (42))).toThrow(TypeError);
  });

  it('re-settles the locale when addMessages() is called after init()', () => {
    init({ fallbackLocale: 'en', initialLocale: 'fr' });
    expect(locale.current).toBe('fr'); // unresolved — no locales registered yet

    addMessages('en', { hello: 'Hello!' });
    expect(locale.current).toBe('en'); // should fall back to 'en'
    expect(isLoading()).toBe(false);
    expect(format('hello')).toBe('Hello!');
  });

  it('switches to the requested locale once it is registered after a fallback', () => {
    init({ fallbackLocale: 'en', initialLocale: 'fr' });
    addMessages('en', { hello: 'Hello!' });
    expect(locale.current).toBe('en'); // temporarily falls back

    addMessages('fr', { hello: 'Bonjour !' });
    expect(locale.current).toBe('fr');
    expect(format('hello')).toBe('Bonjour !');
  });
});

describe('format / _', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
    addMessages('en-US', {
      hello: 'Hello!',
      greeting: 'Hello, {$name}!',
    });
  });

  it('_ is an alias for format', () => {
    expect(_).toBe(format);
  });

  it('formats a simple message', () => {
    expect(format('hello')).toBe('Hello!');
  });

  it('formats a message with variable substitution', () => {
    expect(stripBidi(format('greeting', { values: { name: 'World' } }))).toBe('Hello, World!');
  });

  it('returns the default string for a missing key', () => {
    expect(format('missing', { default: 'Fallback' })).toBe('Fallback');
  });

  it('returns the key itself when no default is provided for a missing key', () => {
    expect(format('missing')).toBe('missing');
  });

  it('does not resolve keys to Object.prototype members', () => {
    expect(format('constructor')).toBe('constructor');
    expect(format('toString', { default: 'Fallback' })).toBe('Fallback');
  });

  it('falls back to the fallback locale when the active locale has no entry', () => {
    locale.set('fr');
    expect(format('hello')).toBe('Hello!');
  });

  it('resolves fallbackLocale subtag when looking up missing keys (en → en-US)', () => {
    // fallbackLocale is 'en' but messages are stored under 'en-US'
    addMessages('fr', { world: 'Monde' });
    init({ fallbackLocale: 'en', initialLocale: 'fr' });
    expect(format('hello')).toBe('Hello!');
  });

  it('resolves fallbackLocale subtag when looking up missing keys (en-US → en)', () => {
    addMessages('en', { hello: 'Hello!' });
    addMessages('fr', { world: 'Monde' });
    init({ fallbackLocale: 'en-US', initialLocale: 'fr' });
    locale.set('fr');
    expect(format('hello')).toBe('Hello!');
  });

  it('prefers the active locale over the fallback', () => {
    addMessages('fr', { hello: 'Bonjour !' });
    locale.set('fr');
    expect(format('hello')).toBe('Bonjour !');
  });

  it('accepts an options-only object as the first argument (object-first signature)', () => {
    expect(format({ id: 'hello' })).toBe('Hello!');
  });

  it('object-first signature passes values correctly', () => {
    expect(stripBidi(format({ id: 'greeting', values: { name: 'Alice' } }))).toBe('Hello, Alice!');
  });

  it('object-first signature respects locale override', () => {
    addMessages('fr', { greeting: 'Bonjour, {$name}!' });
    expect(stripBidi(format({ id: 'greeting', locale: 'fr', values: { name: 'Alice' } }))).toBe(
      'Bonjour, Alice!',
    );
  });

  it('object-first signature returns default for missing key', () => {
    expect(format({ id: 'missing', default: 'N/A' })).toBe('N/A');
  });

  it('throws when key is null or undefined', () => {
    expect(() => format(/** @type {any} */ (null))).toThrow(TypeError);
    expect(() => format(/** @type {any} */ (undefined))).toThrow(TypeError);
  });

  it('throws when object-first signature has undefined id', () => {
    expect(() => format(/** @type {any} */ ({ id: undefined }))).toThrow(TypeError);
  });
});

describe('pluralization via :integer', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
    addMessages('en-US', {
      notifications:
        '.input {$count :integer}\n.match $count\n0   {{You have no notifications.}}\none {{You have {$count} notification.}}\n*   {{You have {$count} notifications.}}',
    });
  });

  it('formats the zero case', () => {
    expect(format('notifications', { values: { count: 0 } })).toBe('You have no notifications.');
  });

  it('formats the singular case', () => {
    expect(stripBidi(format('notifications', { values: { count: 1 } }))).toBe(
      'You have 1 notification.',
    );
  });

  it('formats the plural case', () => {
    expect(stripBidi(format('notifications', { values: { count: 5 } }))).toBe(
      'You have 5 notifications.',
    );
  });
});

describe(':date formatting', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
    addMessages('en-US', { today: 'Today is {$date :date}.' });
  });

  it('formats a date without time component', () => {
    const result = format('today', { values: { date: new Date('2022-02-02T12:00:00Z') } });

    expect(result).toMatch(/Feb/);
    expect(result).toMatch(/2022/);
    expect(result).not.toMatch(/:/);
  });
});

// ---------------------------------------------------------------------------
// Variables — https://messageformat.unicode.org/docs/reference/variables/
// ---------------------------------------------------------------------------

describe('.local declarations', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('binds a literal value', () => {
    addMessages('en-US', { msg: '.local $count = {42}\n{{The count is: {$count}}}' });
    expect(stripBidi(format('msg'))).toBe('The count is: 42');
  });

  it('chains: second local references first local', () => {
    addMessages('en-US', {
      msg: '.local $score = {0.42}\n.local $score_percent = {$score :percent}\n{{Your score was {$score_percent}.}}',
    });
    expect(stripBidi(format('msg'))).toBe('Your score was 42%.');
  });

  it('shadows an external variable with the same name', () => {
    // .local $count = {42} ignores the runtime count=32 value
    addMessages('en-US', { msg: '.local $count = {42}\n{{The count is: {$count}}}' });
    expect(stripBidi(format('msg', { values: { count: 32 } }))).toBe('The count is: 42');
  });
});

describe('.input declarations', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('uses the external variable value', () => {
    addMessages('en-US', { msg: '.input {$count :number}\n{{The count is: {$count}}}' });
    expect(stripBidi(format('msg', { values: { count: 32 } }))).toBe('The count is: 32');
  });

  it('applies formatting options declared on the input', () => {
    addMessages('en-US', {
      msg: '.input {$amount :currency currency=USD}\n{{The price is: {$amount}.}}',
    });
    expect(stripBidi(format('msg', { values: { amount: 32 } }))).toBe('The price is: $32.00.');
  });

  it('carries selector options from .input into .match (ordinal)', () => {
    addMessages('en-US', {
      msg: [
        '.input {$rank :number select=ordinal}',
        '.match $rank',
        'one {{This is the {$rank}st most expensive item}}',
        'two {{This is the {$rank}nd most expensive item}}',
        'few {{This is the {$rank}rd most expensive item}}',
        '*   {{This is the {$rank}th most expensive item}}',
      ].join('\n'),
    });
    expect(stripBidi(format('msg', { values: { rank: 2 } }))).toBe(
      'This is the 2nd most expensive item',
    );
    expect(stripBidi(format('msg', { values: { rank: 32 } }))).toBe(
      'This is the 32nd most expensive item',
    );
  });
});

// ---------------------------------------------------------------------------
// Literals — https://messageformat.unicode.org/docs/reference/literals/
// ---------------------------------------------------------------------------

describe('literals', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('unquoted number literal is treated as a string value', () => {
    addMessages('en-US', { msg: '.local $x = {42}\n{{{$x}}}' });
    expect(stripBidi(format('msg'))).toBe('42');
  });

  it('quoted literal preserves spaces and special characters', () => {
    addMessages('en-US', { msg: '.local $x = {|hello world|}\n{{The value is {$x}}}' });
    expect(stripBidi(format('msg'))).toBe('The value is hello world');
  });

  it('quoted option value with hyphen (fields=|year-month-day|)', () => {
    addMessages('en-US', { msg: '{$date :date fields=|year-month-day|}' });

    const result = stripBidi(format('msg', { values: { date: new Date('2024-06-06') } }));

    expect(result).toMatch(/2024/);
  });
});

// ---------------------------------------------------------------------------
// Patterns — https://messageformat.unicode.org/docs/reference/patterns/
// ---------------------------------------------------------------------------

describe('patterns', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('escapes backslash as \\\\', () => {
    addMessages('en-US', { msg: 'Backslash: \\\\' });
    expect(format('msg')).toBe('Backslash: \\');
  });

  it('escapes left curly brace as \\{', () => {
    addMessages('en-US', { msg: 'Left brace: \\{' });
    expect(format('msg')).toBe('Left brace: {');
  });

  it('escapes right curly brace as \\}', () => {
    addMessages('en-US', { msg: 'Right brace: \\}' });
    expect(format('msg')).toBe('Right brace: }');
  });

  it('preserves leading and trailing whitespace in a quoted pattern', () => {
    addMessages('en-US', { msg: '.input {$num :number}\n{{   value {$num}   }}' });
    expect(stripBidi(format('msg', { values: { num: 5 } }))).toBe('   value 5   ');
  });
});

// ---------------------------------------------------------------------------
// :number formatting — https://messageformat.unicode.org/docs/reference/functions/
// ---------------------------------------------------------------------------

describe(':number formatting options', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('style=percent multiplies by 100 and appends % (use :percent function)', () => {
    addMessages('en-US', { msg: '{$num :percent}' });
    expect(stripBidi(format('msg', { values: { num: 0.42 } }))).toBe('42%');
  });

  it('signDisplay=always prefixes positive numbers with +', () => {
    addMessages('en-US', { msg: '{$num :number signDisplay=always}' });
    expect(stripBidi(format('msg', { values: { num: 42 } }))).toBe('+42');
  });

  it('minimumFractionDigits pads decimal places', () => {
    addMessages('en-US', { msg: '{$num :number minimumFractionDigits=2}' });
    expect(stripBidi(format('msg', { values: { num: 1 } }))).toBe('1.00');
  });

  it('minimumIntegerDigits pads with leading zeros', () => {
    addMessages('en-US', { msg: '{$num :number minimumIntegerDigits=4}' });
    expect(stripBidi(format('msg', { values: { num: 7 } }))).toBe('0,007');
  });
});

// ---------------------------------------------------------------------------
// :number selection — https://messageformat.unicode.org/docs/reference/functions/
// ---------------------------------------------------------------------------

describe(':number selection', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('select=ordinal matches ordinal plural categories', () => {
    addMessages('en-US', {
      msg: [
        '.input {$num :number select=ordinal}',
        '.match $num',
        'one  {{You are {$num}st}}',
        'two  {{You are {$num}nd}}',
        'few  {{You are {$num}rd}}',
        '*    {{You are {$num}th}}',
      ].join('\n'),
    });
    expect(stripBidi(format('msg', { values: { num: 1 } }))).toBe('You are 1st');
    expect(stripBidi(format('msg', { values: { num: 2 } }))).toBe('You are 2nd');
    expect(stripBidi(format('msg', { values: { num: 3 } }))).toBe('You are 3rd');
    expect(stripBidi(format('msg', { values: { num: 4 } }))).toBe('You are 4th');
  });

  it('select=exact matches literal numeric keys', () => {
    addMessages('en-US', {
      msg: [
        '.input {$num :number select=exact}',
        '.match $num',
        '1 {{one!}}',
        '2 {{two!}}',
        '3 {{three!}}',
        '* {{other!}}',
      ].join('\n'),
    });
    expect(format('msg', { values: { num: 1 } })).toBe('one!');
    expect(format('msg', { values: { num: 2 } })).toBe('two!');
    expect(format('msg', { values: { num: 99 } })).toBe('other!');
  });
});

// ---------------------------------------------------------------------------
// :string function — https://messageformat.unicode.org/docs/reference/functions/
// ---------------------------------------------------------------------------

describe(':string function', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
    addMessages('en-US', {
      msg: [
        '.input {$val :string}',
        '.match $val',
        'foo {{Foo}}',
        'bar {{Bar}}',
        '*   {{Other}}',
      ].join('\n'),
    });
  });

  it('matches its exact string value', () => {
    expect(format('msg', { values: { val: 'foo' } })).toBe('Foo');
    expect(format('msg', { values: { val: 'bar' } })).toBe('Bar');
  });

  it('falls through to * when no key matches', () => {
    expect(format('msg', { values: { val: 'baz' } })).toBe('Other');
  });
});

// ---------------------------------------------------------------------------
// :date and :time functions — https://messageformat.unicode.org/docs/reference/functions/
// ---------------------------------------------------------------------------

describe(':date and :time functions', () => {
  const testDate = new Date('2006-01-02T15:04:06');

  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it(':date omits the time component', () => {
    addMessages('en-US', { msg: '{$date :date length=short}' });

    const result = stripBidi(format('msg', { values: { date: testDate } }));

    expect(result).toMatch(/1\/2\/2006/);
  });

  it(':time omits the date component', () => {
    addMessages('en-US', { msg: '{$date :time style=short}' });

    const result = stripBidi(format('msg', { values: { date: testDate } }));

    // short time e.g. "3:04 PM" — just assert it has no year
    expect(result).not.toMatch(/2006/);
    expect(result).toMatch(/:/);
  });
});

// ---------------------------------------------------------------------------
// Multiple selectors — https://messageformat.unicode.org/docs/reference/matchers/
// ---------------------------------------------------------------------------

describe('multiple selectors', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
    addMessages('en-US', {
      party: [
        '.input {$hostGender :string}',
        '.input {$guestCount :number}',
        '.match $hostGender $guestCount',
        '  female 0 {{{$hostName} does not give a party.}}',
        '  female 1 {{{$hostName} invites {$guestName} to her party.}}',
        '  female * {{{$hostName} invites {$guestCount} people, including {$guestName}, to her party.}}',
        '  male   0 {{{$hostName} does not give a party.}}',
        '  male   1 {{{$hostName} invites {$guestName} to his party.}}',
        '  male   * {{{$hostName} invites {$guestCount} people, including {$guestName}, to his party.}}',
        '  *      0 {{{$hostName} does not give a party.}}',
        '  *      1 {{{$hostName} invites {$guestName} to their party.}}',
        '  *      * {{{$hostName} invites {$guestCount} people, including {$guestName}, to their party.}}',
      ].join('\n'),
    });
  });

  it('matches female + exact count 1', () => {
    expect(
      stripBidi(
        format('party', {
          values: { hostGender: 'female', hostName: 'Alice', guestCount: 1, guestName: 'Bob' },
        }),
      ),
    ).toBe('Alice invites Bob to her party.');
  });

  it('matches male + wildcard count', () => {
    expect(
      stripBidi(
        format('party', {
          values: { hostGender: 'male', hostName: 'Carlos', guestCount: 5, guestName: 'Dana' },
        }),
      ),
    ).toBe('Carlos invites 5 people, including Dana, to his party.');
  });

  it('matches wildcard gender + zero count', () => {
    expect(
      stripBidi(
        format('party', {
          values: { hostGender: 'other', hostName: 'Sam', guestCount: 0, guestName: 'X' },
        }),
      ),
    ).toBe('Sam does not give a party.');
  });
});

// ---------------------------------------------------------------------------
// Errors — https://messageformat.unicode.org/docs/reference/errors/
// ---------------------------------------------------------------------------

describe('errors', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('returns fallback output when an unknown function is used', () => {
    addMessages('en-US', { msg: '{$x :unknownFn}' });

    const result = format('msg', { values: { x: 'test' } });

    expect(stripBidi(result)).toBe('{$x}');
  });

  it('returns fallback output when a bad operand is passed to :number', () => {
    addMessages('en-US', { msg: '.local $horse = {|horse| :number}\n{{You have a {$horse}.}}' });

    const result = format('msg');

    expect(stripBidi(result)).toContain('{$horse}');
  });

  it('returns fallback output when a bad operand is passed to :datetime', () => {
    addMessages('en-US', {
      msg: '.local $horse = {|horse| :datetime}\n{{You have a {$horse}.}}',
    });

    const result = format('msg');

    expect(stripBidi(result)).toContain('{$horse}');
  });
});

// ---------------------------------------------------------------------------
// t alias
// ---------------------------------------------------------------------------

describe('t alias', () => {
  it('is the same function as format and _', () => {
    expect(t).toBe(format);
    expect(t).toBe(_);
  });
});

// ---------------------------------------------------------------------------
// Per-call locale override
// ---------------------------------------------------------------------------

describe('format with locale override', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
    addMessages('en-US', { hi: 'Hello' });
    addMessages('fr', { hi: 'Bonjour' });
  });

  it('uses the override locale instead of the current locale', () => {
    expect(format('hi', { locale: 'fr' })).toBe('Bonjour');
  });

  it('does not change the current locale', () => {
    format('hi', { locale: 'fr' });
    expect(locale.current).toBe('en-US');
  });

  it('falls back to the fallback locale when the override locale has no entry', () => {
    expect(format('hi', { locale: 'de' })).toBe('Hello');
  });
});

// ---------------------------------------------------------------------------
// handleMissingMessage
// ---------------------------------------------------------------------------

describe('handleMissingMessage', () => {
  it('calls the handler when a key is missing', () => {
    const handler = vi.fn(() => 'MISSING');

    init({ fallbackLocale: 'en-US', initialLocale: 'en-US', handleMissingMessage: handler });
    expect(format('no.such.key')).toBe('MISSING');
    expect(handler).toHaveBeenCalledWith('no.such.key', 'en-US', undefined);
  });

  it('passes the default value to the handler', () => {
    const handler = vi.fn(() => undefined);

    init({ fallbackLocale: 'en-US', initialLocale: 'en-US', handleMissingMessage: handler });
    format('no.such.key', { default: 'Fallback' });
    expect(handler).toHaveBeenCalledWith('no.such.key', 'en-US', 'Fallback');
  });

  it('falls back to key when handler returns undefined', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      handleMissingMessage: () => undefined,
    });
    expect(format('no.such.key')).toBe('no.such.key');
  });

  it('falls back to default when handler returns undefined', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      handleMissingMessage: () => undefined,
    });
    expect(format('no.such.key', { default: 'Fallback' })).toBe('Fallback');
  });

  it('is not invoked when a key exists', () => {
    const handler = vi.fn();

    init({ fallbackLocale: 'en-US', initialLocale: 'en-US', handleMissingMessage: handler });
    addMessages('en-US', { exists: 'Found it' });
    expect(format('exists')).toBe('Found it');
    expect(handler).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// register + waitLocale
// ---------------------------------------------------------------------------

describe('register + waitLocale', () => {
  it('adds the locale to the locales array immediately', () => {
    register('ko', () => Promise.resolve({}));
    expect(locales).toContain('ko');
  });

  it('loads messages via the async loader', async () => {
    register('de', () => Promise.resolve({ hello: 'Hallo' }));
    await waitLocale('de');
    locale.set('de');
    expect(format('hello')).toBe('Hallo');
  });

  it('returns the same promise on repeated waitLocale calls', () => {
    register('nl', () => Promise.resolve({ hello: 'Hoi' }));

    const p1 = waitLocale('nl');
    const p2 = waitLocale('nl');

    expect(p1).toBe(p2);
  });

  it('resolves immediately when no loader is registered for the locale', async () => {
    await expect(waitLocale('sv')).resolves.toBeUndefined();
  });

  it('resolves immediately when localeCode is empty', async () => {
    await expect(waitLocale('')).resolves.toBeUndefined();
  });

  it('throws when localeCode is not a string', async () => {
    expect(() => waitLocale(/** @type {any} */ (42))).toThrow(TypeError);
    expect(() => waitLocale(/** @type {any} */ (null))).toThrow(TypeError);
  });

  it('uses the current locale when called with no argument', async () => {
    register('ro', () => Promise.resolve({ buna: 'Bună' }));
    await locale.set('ro');
    // waitLocale() with no argument should resolve against the already-loaded locale
    await expect(waitLocale()).resolves.toBeUndefined();
    expect(format('buna')).toBe('Bună');
  });

  it('uses the new loader when register is called again for the same locale', async () => {
    register('fi', () => Promise.resolve({ hi: 'Hei' }));
    await waitLocale('fi');
    register('fi', () => Promise.resolve({ hi: 'Moi' }));
    await waitLocale('fi');
    locale.set('fi');
    expect(format('hi')).toBe('Moi');
  });

  it('clears the cached promise when the loader rejects, allowing retry', async () => {
    let shouldFail = true;

    register('it', () =>
      shouldFail ? Promise.reject(new Error('load failed')) : Promise.resolve({ ciao: 'Ciao' }),
    );

    // First call: loader rejects — waitLocale should still resolve (not reject)
    await waitLocale('it');

    // Cached promise should have been cleared; register again with a working loader
    shouldFail = false;
    register('it', () => Promise.resolve({ ciao: 'Ciao' }));
    await waitLocale('it');

    locale.set('it');
    expect(format('ciao')).toBe('Ciao');
  });

  it('falls back from stuck locale when loader rejects and fallback is available', async () => {
    addMessages('en', { hello: 'Hello' });
    init({ fallbackLocale: 'en', initialLocale: 'en' });

    register('fr', () => Promise.reject(new Error('network error')));
    await locale.set('fr');

    // After rejection, locale should fall back to 'en' so isLoading() is false
    expect(isLoading()).toBe(false);
    expect(locale.current).toBe('en');
  });

  it('loads the fallback locale’s messages when the loader rejects', async () => {
    init({ fallbackLocale: 'en' });
    register('en', () => Promise.resolve({ hello: 'Hello' }));
    register('fr', () => Promise.reject(new Error('network error')));
    await locale.set('fr');

    expect(locale.current).toBe('en');
    expect(isLoading()).toBe(false);
    expect(format('hello')).toBe('Hello');
    expect(document.documentElement.lang).toBe('en');
  });

  it('re-settles the locale when register() is called after init()', async () => {
    init({ fallbackLocale: 'en', initialLocale: 'fr' });
    expect(locale.current).toBe('fr'); // unresolved — no locales registered yet

    register('en', () => Promise.resolve({ hello: 'Hello!' }));
    expect(locale.current).toBe('en'); // should fall back to 'en'

    await waitLocale();
    expect(isLoading()).toBe(false);
    expect(format('hello')).toBe('Hello!');
  });

  it('throws when localeCode is not a non-empty string', () => {
    expect(() => register(/** @type {any} */ (null), () => Promise.resolve({}))).toThrow(TypeError);
    expect(() => register('', () => Promise.resolve({}))).toThrow(TypeError);
  });

  it('throws when loader is not a function', () => {
    expect(() => register('en', /** @type {any} */ ('not-a-function'))).toThrow(TypeError);
    expect(() => register('en', /** @type {any} */ (null))).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
// getLocaleFromHostname
// ---------------------------------------------------------------------------

describe('getLocaleFromHostname', () => {
  it('extracts locale from a subdomain', () => {
    vi.stubGlobal('location', { hostname: 'fr.example.com', pathname: '/', search: '', hash: '' });
    expect(getLocaleFromHostname(/^(.*?)\./)).toBe('fr');
    vi.unstubAllGlobals();
  });

  it('returns undefined when the pattern does not match', () => {
    vi.stubGlobal('location', { hostname: 'example.com', pathname: '/', search: '', hash: '' });
    expect(getLocaleFromHostname(/^xx\.(.*)/)).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('returns undefined when location is not available (SSR)', () => {
    vi.stubGlobal('location', undefined);
    expect(getLocaleFromHostname(/^(.*?)\./)).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('throws when hostnamePattern is not a RegExp', () => {
    expect(() => getLocaleFromHostname(/** @type {any} */ ('fr\\.'))).toThrow(TypeError);
    expect(() => getLocaleFromHostname(/** @type {any} */ (null))).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
// getLocaleFromPathname
// ---------------------------------------------------------------------------

describe('getLocaleFromPathname', () => {
  it('extracts locale from the first path segment', () => {
    vi.stubGlobal('location', {
      hostname: 'example.com',
      pathname: '/en-US/about',
      search: '',
      hash: '',
    });
    expect(getLocaleFromPathname(/^\/([\w-]+)\//)).toBe('en-US');
    vi.unstubAllGlobals();
  });

  it('returns undefined when the pattern does not match', () => {
    vi.stubGlobal('location', {
      hostname: 'example.com',
      pathname: '/about',
      search: '',
      hash: '',
    });
    expect(getLocaleFromPathname(/^\/([\w-]+)\/(.*)/)).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('returns undefined when location is not available (SSR)', () => {
    vi.stubGlobal('location', undefined);
    expect(getLocaleFromPathname(/^\/([.\w-]+)\//)).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('throws when pathnamePattern is not a RegExp', () => {
    expect(() => getLocaleFromPathname(/** @type {any} */ ('/en/.*'))).toThrow(TypeError);
    expect(() => getLocaleFromPathname(/** @type {any} */ (null))).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
// getLocaleFromQueryString
// ---------------------------------------------------------------------------

describe('getLocaleFromQueryString', () => {
  it('extracts locale from a query parameter', () => {
    vi.stubGlobal('location', {
      hostname: 'example.com',
      pathname: '/',
      search: '?lang=ja',
      hash: '',
    });
    expect(getLocaleFromQueryString('lang')).toBe('ja');
    vi.unstubAllGlobals();
  });

  it('returns undefined when the key is absent', () => {
    vi.stubGlobal('location', {
      hostname: 'example.com',
      pathname: '/',
      search: '?foo=bar',
      hash: '',
    });
    expect(getLocaleFromQueryString('lang')).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('returns undefined when location is not available (SSR)', () => {
    vi.stubGlobal('location', undefined);
    expect(getLocaleFromQueryString('lang')).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('throws when queryKey is not a non-empty string', () => {
    expect(() => getLocaleFromQueryString(/** @type {any} */ (null))).toThrow(TypeError);
    expect(() => getLocaleFromQueryString('')).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
// getLocaleFromHash
// ---------------------------------------------------------------------------

describe('getLocaleFromHash', () => {
  it('extracts locale from a hash key=value pair', () => {
    vi.stubGlobal('location', {
      hostname: 'example.com',
      pathname: '/',
      search: '',
      hash: '#lang=fr',
    });
    expect(getLocaleFromHash('lang')).toBe('fr');
    vi.unstubAllGlobals();
  });

  it('returns undefined when the key is absent', () => {
    vi.stubGlobal('location', {
      hostname: 'example.com',
      pathname: '/',
      search: '',
      hash: '#foo=bar',
    });
    expect(getLocaleFromHash('lang')).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('returns undefined when location is not available (SSR)', () => {
    vi.stubGlobal('location', undefined);
    expect(getLocaleFromHash('lang')).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('throws when hashKey is not a non-empty string', () => {
    expect(() => getLocaleFromHash(/** @type {any} */ (null))).toThrow(TypeError);
    expect(() => getLocaleFromHash('')).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
// locale.set — auto-update <html lang> and auto-trigger loaders
// ---------------------------------------------------------------------------

describe('locale.set — <html lang> update', () => {
  it('updates document.documentElement.lang when the locale changes', () => {
    locale.set('fr');
    expect(document.documentElement.lang).toBe('fr');
  });

  it('sets document.documentElement.dir to ltr for LTR locales', () => {
    locale.set('en-US');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('sets document.documentElement.dir to rtl for RTL locales', () => {
    locale.set('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('does not touch lang or dir when locale is set to empty string', () => {
    locale.set('ja');

    const prevLang = document.documentElement.lang;
    const prevDir = document.documentElement.dir;

    locale.set('');
    // empty string should leave attributes unchanged (guard skips the block)
    expect(document.documentElement.lang).toBe(prevLang);
    expect(document.documentElement.dir).toBe(prevDir);
  });
});

describe('locale.set — auto-trigger registered loader', () => {
  it('returns a promise that resolves when the loader finishes', async () => {
    register('pt', () => Promise.resolve({ ola: 'Olá' }));
    await locale.set('pt');
    expect(format('ola')).toBe('Olá');
  });

  it('returns a resolved promise when no loader is registered', async () => {
    await expect(locale.set('cs')).resolves.toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// negotiateLocale
// ---------------------------------------------------------------------------

describe('negotiateLocale', () => {
  it('returns an exact match', () => {
    expect(negotiateLocale('en-GB', ['en-US', 'en-GB'])).toBe('en-GB');
  });

  it('picks the most likely region for a bare language (en → en-US)', () => {
    expect(negotiateLocale('en', ['en-CA', 'en-GB', 'en-US'])).toBe('en-US');
  });

  it('matches a locale in the requested script (zh-Hant → zh-TW)', () => {
    expect(negotiateLocale('zh-Hant', ['zh-CN', 'zh-TW'])).toBe('zh-TW');
  });

  it('returns the requested value as is when nothing matches', () => {
    expect(negotiateLocale('de', ['en-US', 'ja'])).toBe('de');
  });

  it('returns an underscore tag as is', () => {
    expect(negotiateLocale('zh_Hans', ['zh-CN', 'zh-TW'])).toBe('zh_Hans');
  });
});

// ---------------------------------------------------------------------------
// addMessages — nested (deep) dictionary keys
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// locale negotiation
// ---------------------------------------------------------------------------

describe('locale negotiation', () => {
  beforeEach(() => {
    addMessages('en-US', { greeting: 'Hello' });
    addMessages('fr', { greeting: 'Bonjour' });
    addMessages('ja', { greeting: 'こんにちは' });
  });

  it('keeps exact match unchanged', () => {
    locale.set('en-US');
    expect(locale.current).toBe('en-US');
  });

  it('negotiates regional variant to available language match (en-CA → en-US)', () => {
    locale.set('en-CA');
    expect(locale.current).toBe('en-US');
  });

  it('negotiates base language to available regional variant (en → en-US)', () => {
    locale.set('en');
    expect(locale.current).toBe('en-US');
  });

  it('negotiates regional variant to available base language (en-US → en when only en is registered)', () => {
    _reset();
    addMessages('en', { greeting: 'Hello' });
    addMessages('fr', { greeting: 'Bonjour' });
    locale.set('en-US');
    expect(locale.current).toBe('en');
  });

  it('formats messages using the negotiated locale', () => {
    locale.set('en-GB');
    expect(format('greeting')).toBe('Hello');
  });

  it('keeps the value unchanged when no language match exists', () => {
    locale.set('de');
    expect(locale.current).toBe('de');
  });

  it('does not substitute a locale written in another script (zh-TW → not zh-CN)', () => {
    _reset();
    addMessages('en-US', { greeting: 'Hello' });
    addMessages('zh-CN', { greeting: '你好' });
    // Simplified Chinese is no use to a reader of Traditional Chinese
    locale.set('zh-TW');
    expect(locale.current).toBe('zh-TW');
    locale.set('zh-Hant');
    expect(locale.current).toBe('zh-Hant');
  });

  it('matches a locale in any script when the tag has no script or region (zh → zh-CN)', () => {
    _reset();
    addMessages('en-US', { greeting: 'Hello' });
    addMessages('zh-CN', { greeting: '你好' });
    locale.set('zh');
    expect(locale.current).toBe('zh-CN');
  });

  it('matches a locale in the requested script (zh-Hant → zh-TW)', () => {
    _reset();
    addMessages('en-US', { greeting: 'Hello' });
    addMessages('zh-TW', { greeting: '你好' });
    locale.set('zh-Hant');
    expect(locale.current).toBe('zh-TW');
    locale.set('zh-MO');
    expect(locale.current).toBe('zh-TW');
  });

  it('matches regional variants sharing a script (pt-PT → pt-BR)', () => {
    _reset();
    addMessages('pt-BR', { greeting: 'Olá' });
    locale.set('pt-PT');
    expect(locale.current).toBe('pt-BR');
    locale.set('fr-CA');
    expect(locale.current).toBe('fr-CA');
  });

  it('prefers the most likely region over registration order (en → en-US)', () => {
    _reset();
    addMessages('en-GB', { greeting: 'Hello' });
    addMessages('en-CA', { greeting: 'Hello' });
    addMessages('en-US', { greeting: 'Hello' });
    // CLDR considers `US` the most likely region for a bare `en`, so the locale registered last
    // still wins over the two that share its language and script
    locale.set('en');
    expect(locale.current).toBe('en-US');
  });

  it('prefers the most likely region regardless of registration order (es → es-ES)', () => {
    _reset();
    addMessages('es-AR', { greeting: 'Hola' });
    addMessages('es-ES', { greeting: 'Hola' });
    addMessages('es-CO', { greeting: 'Hola' });
    locale.set('es');
    expect(locale.current).toBe('es-ES');

    // The same request resolves the same way when the candidates are registered in another order
    _reset();
    addMessages('es-CL', { greeting: 'Hola' });
    addMessages('es-CO', { greeting: 'Hola' });
    addMessages('es-ES', { greeting: 'Hola' });
    locale.set('es');
    expect(locale.current).toBe('es-ES');
  });

  it('prefers the region most likely for the requested script (zh-Hant → zh-TW)', () => {
    _reset();
    addMessages('zh-MO', { greeting: '你好' });
    addMessages('zh-HK', { greeting: '你好' });
    addMessages('zh-TW', { greeting: '你好' });
    // `zh-Hant` names no region, and CLDR pairs Traditional Chinese with `TW`. Ranking on the
    // language alone would say `CN`, which none of these candidates matches.
    locale.set('zh-Hant');
    expect(locale.current).toBe('zh-TW');
  });

  it('prefers the requested region over the most likely one (en-GB → en-GB)', () => {
    _reset();
    addMessages('en-US', { greeting: 'Hello' });
    addMessages('en-GB', { greeting: 'Hello' });
    // Exercises the ranking rather than the exact-match shortcut, which `locale.set('en-GB')`
    // would take before negotiation ever runs
    locale.set('en-GB-u-ca-gregory');
    expect(locale.current).toBe('en-GB');
  });

  it('falls back to the language’s most likely region when the requested one is absent (en-CA → en-US)', () => {
    _reset();
    addMessages('en-GB', { greeting: 'Hello' });
    addMessages('en-US', { greeting: 'Hello' });
    // No `en-CA` to match, so the second tier picks `US`, the most likely region for `en`
    locale.set('en-CA');
    expect(locale.current).toBe('en-US');
  });

  it('falls back to registration order when no candidate matches a likely region', () => {
    _reset();
    addMessages('en-NZ', { greeting: 'Hello' });
    addMessages('en-IE', { greeting: 'Hello' });
    // Neither candidate is `CA` (requested) nor `US` (most likely for `en`), so the first
    // registered wins and an app keeps a say in the outcome
    locale.set('en-CA');
    expect(locale.current).toBe('en-NZ');
  });

  it('parses a tag that spells out both its script and its region (zh-Hant-TW)', () => {
    _reset();
    addMessages('zh-Hant-TW', { greeting: '你好' });
    addMessages('zh-Hans-CN', { greeting: '你好' });
    // Nothing is left for CLDR to infer here, so parsing takes the shortcut that skips
    // `maximize()`. The script filter still tells the two candidates apart.
    locale.set('zh-Hant');
    expect(locale.current).toBe('zh-Hant-TW');
  });

  it('falls back to registration order for a language CLDR has no likely region for', () => {
    _reset();
    addMessages('tlh-US', { greeting: 'nuqneH' });
    addMessages('tlh-DE', { greeting: 'nuqneH' });
    // `tlh` is a well-formed tag, but CLDR pairs no region with it, so neither ranking tier has
    // anything to go on and the first registered locale wins
    locale.set('tlh');
    expect(locale.current).toBe('tlh-US');
  });

  it('never lets region ranking override the script filter (zh-TW → not zh-CN)', () => {
    _reset();
    addMessages('zh-CN', { greeting: '你好' });
    addMessages('zh-SG', { greeting: '你好' });
    // Both candidates are Simplified Chinese, and `CN` is the most likely region for `zh` — but
    // neither is any use to a reader of Traditional Chinese, so ranking must not reach them
    locale.set('zh-TW');
    expect(locale.current).toBe('zh-TW');
  });

  it('bypasses negotiation when locales list is empty', () => {
    _reset();
    locale.set('en-CA');
    expect(locale.current).toBe('en-CA');
  });

  it('skips malformed entries in the locales list without throwing', () => {
    // An invalid BCP 47 tag makes new Intl.Locale() throw inside the inner catch.
    // Use 'zh-TW' so no valid language match exists and the loop reaches '!!!'.
    // Register '!!!' via register() so it appears in the locales list without being parsed.
    register('!!!', () => Promise.resolve({}));
    locale.set('zh-TW');
    // No 'zh' entry — negotiation falls back to the original value.
    expect(locale.current).toBe('zh-TW');
  });

  it('returns the requested value unchanged when it is itself an invalid tag', () => {
    // Triggers the outer catch — new Intl.Locale(requested) throws.
    locale.set('!!!');
    expect(locale.current).toBe('!!!');
  });

  it('does not silently clear locale when fallbackLocale has no registered match', () => {
    addMessages('en-US', { greeting: 'Hello' });
    init({ fallbackLocale: 'zh', initialLocale: 'en-US' });
    // 'de' has no match, and fallback 'zh' is not registered either.
    // locale should keep 'de' instead of being silently set to ''.
    locale.set('de');
    expect(locale.current).toBe('de');
    expect(locale.current).not.toBe('');
  });
});

describe('addMessages — nested keys', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('flattens one level of nesting with dot separator', () => {
    addMessages('en-US', { field: { name: 'Name', birth: 'Date of birth' } });
    expect(format('field.name')).toBe('Name');
    expect(format('field.birth')).toBe('Date of birth');
  });

  it('flattens deeply nested objects', () => {
    addMessages('en-US', { a: { b: { c: 'deep' } } });
    expect(format('a.b.c')).toBe('deep');
  });

  it('keeps flat keys with dots as-is', () => {
    addMessages('en-US', { 'already.flat': 'Flat' });
    expect(format('already.flat')).toBe('Flat');
  });

  it('mixes flat and nested keys correctly', () => {
    addMessages('en-US', {
      title: 'Title',
      nav: { home: 'Home', about: 'About' },
    });
    expect(format('title')).toBe('Title');
    expect(format('nav.home')).toBe('Home');
    expect(format('nav.about')).toBe('About');
  });
});

describe('json', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
    addMessages('en-US', { nav: { home: 'Home', about: 'About', contact: 'Contact' } });
  });

  it('returns an object of formatted strings for a group prefix', () => {
    expect(json('nav')).toEqual({ home: 'Home', about: 'About', contact: 'Contact' });
  });

  it('returns undefined for an unknown prefix', () => {
    expect(json('unknown')).toBeUndefined();
  });

  it('respects locale override', () => {
    addMessages('fr', { nav: { home: 'Accueil', about: '\u00c0 propos', contact: 'Contact' } });
    expect(json('nav', { locale: 'fr' })).toEqual({
      home: 'Accueil',
      about: '\u00c0 propos',
      contact: 'Contact',
    });
  });

  it('falls back to fallbackLocale dict when active locale has no messages', () => {
    init({ fallbackLocale: 'en-US', initialLocale: 'fr' });
    expect(json('nav')).toEqual({ home: 'Home', about: 'About', contact: 'Contact' });
  });

  it('falls back to fallbackLocale dict when locale override has no messages', () => {
    // 'de' has no messages; should fall through to fallback 'en-US'
    expect(json('nav', { locale: 'de' })).toEqual({
      home: 'Home',
      about: 'About',
      contact: 'Contact',
    });
  });

  it('throws when prefix is not a non-empty string', () => {
    expect(() => json(/** @type {any} */ (null))).toThrow(TypeError);
    expect(() => json('')).toThrow(TypeError);
    expect(() => json(/** @type {any} */ (42))).toThrow(TypeError);
  });

  it('merges fallback entries with active overriding per-key, ignoring non-matching keys', () => {
    // 'fr' only has `nav.home`; other keys should fall back to 'en-US'.
    // Also add an unrelated key in the fallback to exercise the `key.startsWith(pfx)` false branch.
    addMessages('en-US', { footer: { copyright: '©' } });
    addMessages('fr', { nav: { home: 'Accueil' } });
    expect(json('nav', { locale: 'fr' })).toEqual({
      home: 'Accueil',
      about: 'About',
      contact: 'Contact',
    });
  });
});

describe('json — empty dictionary', () => {
  it('returns undefined when neither active nor fallback locale has a dictionary', () => {
    // global beforeEach clears dictionary; no addMessages called here
    // exercises the `?? {}` branch in: dictionary[active] ?? dictionary[fallback] ?? {}
    expect(json('nav')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// date() / time() / number() standalone formatters
// ---------------------------------------------------------------------------

describe('registerMessageFunction', () => {
  const testDate = new Date('2026-03-15T14:05:00Z');

  /**
   * Format a date as a weekday name, honouring a `weekday` option from the message.
   * @type {import('./index.svelte.js').MessageFunction}
   */
  const weekdayFn = (ctx, options, operand) => {
    const dtf = new Intl.DateTimeFormat(ctx.locales, {
      weekday: /** @type {any} */ (options.weekday ?? 'short'),
      timeZone: 'UTC',
    });

    return { type: 'string', dir: 'ltr', toString: () => dtf.format(/** @type {any} */ (operand)) };
  };

  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('makes a custom function callable from a message', () => {
    registerMessageFunction('weekday', weekdayFn);
    addMessages('en-US', { today: 'Today is {$d :weekday}.' });

    expect(stripBidi(_('today', { values: { d: testDate } }))).toBe('Today is Sun.');
  });

  it('passes message expression options to the handler', () => {
    registerMessageFunction('weekday', weekdayFn);
    addMessages('en-US', { today: 'Today is {$d :weekday weekday=long}.' });

    expect(stripBidi(_('today', { values: { d: testDate } }))).toBe('Today is Sunday.');
  });

  it('replaces a built-in function of the same name', () => {
    registerMessageFunction('date', weekdayFn);
    addMessages('en-US', { today: 'Today is {$d :date}.' });

    expect(stripBidi(_('today', { values: { d: testDate } }))).toBe('Today is Sun.');
  });

  it('does not apply to messages added before the registration', () => {
    addMessages('en-US', { today: 'Today is {$d :weekday}.' });
    registerMessageFunction('weekday', weekdayFn);

    // Documented limitation: MF2 captures the available functions when a message is compiled
    expect(stripBidi(_('today', { values: { d: testDate } }))).toBe('Today is {$d}.');
  });

  it('applies to messages added after the registration only', () => {
    addMessages('en-US', { before: '{$d :weekday}' });
    registerMessageFunction('weekday', weekdayFn);
    addMessages('en-US', { after: '{$d :weekday}' });

    expect(stripBidi(_('before', { values: { d: testDate } }))).toBe('{$d}');
    expect(stripBidi(_('after', { values: { d: testDate } }))).toBe('Sun');
  });

  it('leaves the per-call formats option working for unreplaced functions', () => {
    registerMessageFunction('weekday', weekdayFn);
    addMessages('en-US', { registered: 'On {$d :date length=short}' });

    const result = _('registered', {
      values: { d: testDate },
      formats: { date: { locale: 'en-CA', year: 'numeric', month: '2-digit', day: '2-digit' } },
    });

    expect(stripBidi(result)).toBe('On 2026-03-15');
  });

  it('is cleared by _reset()', () => {
    registerMessageFunction('weekday', weekdayFn);
    _reset();
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
    addMessages('en-US', { today: 'Today is {$d :weekday}.' });

    expect(stripBidi(_('today', { values: { d: testDate } }))).toBe('Today is {$d}.');
  });

  it('throws when name is not a non-empty string', () => {
    expect(() => registerMessageFunction(/** @type {any} */ (''), weekdayFn)).toThrow(TypeError);
    expect(() => registerMessageFunction(/** @type {any} */ (null), weekdayFn)).toThrow(TypeError);
    expect(() => registerMessageFunction(/** @type {any} */ (42), weekdayFn)).toThrow(TypeError);
  });

  it('throws when fn is not a function', () => {
    expect(() => registerMessageFunction('x', /** @type {any} */ ('nope'))).toThrow(TypeError);
    expect(() => registerMessageFunction('x', /** @type {any} */ (undefined))).toThrow(TypeError);
  });
});

describe('format() with _default applied to MF2 placeholders', () => {
  const testDate = new Date('2026-03-15T14:05:00Z');

  beforeEach(() => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: {
        date: { _default: { locale: 'en-CA', year: 'numeric', month: '2-digit', day: '2-digit' } },
        number: { _default: { minimumFractionDigits: 2 } },
      },
    });
    addMessages('en-US', {
      plain: 'On {$d :date}',
      short: 'On {$d :date length=short}',
      total: 'Total: {$n :number}',
      items: '.input {$n :integer}\n.match $n\none {{{$n} item}}\n* {{{$n} items}}',
    });
  });

  it('applies _default to a placeholder', () => {
    expect(stripBidi(_('plain', { values: { d: testDate } }))).toBe('On 2026-03-15');
  });

  it('applies _default even when the placeholder declares its own options', () => {
    // `_default` replaces the options MF2 resolved, so `length=short` no longer has an effect
    expect(stripBidi(_('short', { values: { d: testDate } }))).toBe('On 2026-03-15');
  });

  it('lets a per-call formats entry win over _default', () => {
    const result = _('plain', {
      values: { d: testDate },
      formats: { date: { locale: 'fr-FR', dateStyle: 'full' } },
    });

    expect(stripBidi(result)).toBe('On dimanche 15 mars 2026');
  });

  it('applies a number _default to :number', () => {
    expect(stripBidi(_('total', { values: { n: 1234.5 } }))).toBe('Total: 1,234.50');
  });

  it('applies a number _default to plural counts, keeping selection intact', () => {
    expect(stripBidi(_('items', { values: { n: 1 } }))).toBe('1.00 item');
    expect(stripBidi(_('items', { values: { n: 3 } }))).toBe('3.00 items');
  });
});

describe('format() with a time preset that doesn’t say what to show', () => {
  const values = { t: new Date('2026-03-15T14:05:00') };

  beforeEach(() => {
    addMessages('en-US', { at: 'At {$t :time}.' });
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('uses the short format when _default only carries a locale', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { time: { _default: { locale: 'de-DE' } } },
    });

    expect(format('at', { values })).toBe('At 14:05.');
  });

  it('uses the short format when an inline preset only carries a locale', () => {
    expect(format('at', { values, formats: { time: { locale: 'de-DE' } } })).toBe('At 14:05.');
  });

  it('uses the short format when a preset only changes the clock', () => {
    expect(format('at', { values, formats: { time: { hourCycle: 'h23' } } })).toBe('At 14:05.');
  });

  it('does not add the short format to a preset that says what to show', () => {
    expect(format('at', { values, formats: { time: { locale: 'de-DE', hour: 'numeric' } } })).toBe(
      'At 14 Uhr.',
    );
    // `timeStyle` can’t be combined with `hour` or `minute`
    expect(format('at', { values, formats: { time: { timeStyle: 'medium' } } })).toBe(
      'At 2:05:00 PM.',
    );
  });
});

describe('format() with per-call MF2 format overrides', () => {
  const testDate = new Date('2026-03-15T14:05:00Z');

  beforeEach(() => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: {
        date: { YMD: { locale: 'en-CA', year: 'numeric', month: '2-digit', day: '2-digit' } },
        number: { EUR: { style: 'currency', currency: 'EUR' } },
        datetime: { FR: { locale: 'fr-FR', dateStyle: 'short', timeStyle: 'short' } },
      },
    });
    addMessages('en-US', {
      registered: 'Registered on {$d :date length=short}',
      at: 'At {$d :time precision=minute}',
      appointment: 'Appointment: {$d :datetime}',
      total: 'Total: {$n :number}',
      count: 'Count: {$n :integer}',
    });
  });

  it('formats without overrides by default', () => {
    expect(stripBidi(_('registered', { values: { d: testDate } }))).toBe('Registered on 3/15/2026');
    expect(stripBidi(_('total', { values: { n: 1234.5 } }))).toBe('Total: 1,234.5');
  });

  it('applies a custom preset name to :date', () => {
    const result = _('registered', { values: { d: testDate }, formats: { date: 'YMD' } });

    expect(stripBidi(result)).toBe('Registered on 2026-03-15');
  });

  it('applies a built-in preset name to :date', () => {
    const result = _('registered', { values: { d: testDate }, formats: { date: 'medium' } });

    expect(stripBidi(result)).toBe('Registered on Mar 15, 2026');
  });

  it('applies an inline preset object to :date', () => {
    const result = _('registered', {
      values: { d: testDate },
      formats: { date: { locale: 'fr-FR', dateStyle: 'full' } },
    });

    expect(stripBidi(result)).toBe('Registered on dimanche 15 mars 2026');
  });

  it('applies an override to :time', () => {
    const result = _('at', {
      values: { d: testDate },
      formats: { time: { locale: 'de-DE', hour: 'numeric', minute: 'numeric' } },
    });

    expect(stripBidi(result)).toMatch(/^At \d{2}:05$/);
  });

  it('applies an override to :datetime', () => {
    const result = _('appointment', { values: { d: testDate }, formats: { datetime: 'FR' } });

    expect(stripBidi(result)).toMatch(/^Appointment: 15\/03\/2026 /);
  });

  it('applies an override to :number', () => {
    const result = _('total', { values: { n: 1234.5 }, formats: { number: 'EUR' } });

    expect(stripBidi(result)).toBe('Total: €1,234.50');
  });

  it('applies the number override to :integer as well', () => {
    const result = _('count', { values: { n: 7 }, formats: { number: 'EUR' } });

    expect(stripBidi(result)).toBe('Count: €7.00');
  });

  it('ignores an unknown preset name', () => {
    const result = _('registered', { values: { d: testDate }, formats: { date: 'unknown' } });

    expect(stripBidi(result)).toBe('Registered on 3/15/2026');
  });

  it('leaves other placeholder kinds untouched', () => {
    const result = _('registered', { values: { d: testDate }, formats: { number: 'EUR' } });

    expect(stripBidi(result)).toBe('Registered on 3/15/2026');
  });

  it('does not leak overrides into the next call', () => {
    _('registered', { values: { d: testDate }, formats: { date: 'YMD' } });

    expect(stripBidi(_('registered', { values: { d: testDate } }))).toBe('Registered on 3/15/2026');
  });

  it('clears overrides even when formatting throws', () => {
    addMessages('en-US', { bad: 'Value: {$n :number}' });
    // A non-numeric operand makes :number throw, which MF2 catches and reports
    _('bad', { values: { n: 'abc' }, formats: { number: 'EUR' } });

    expect(stripBidi(_('total', { values: { n: 1234.5 } }))).toBe('Total: 1,234.5');
  });

  it('keeps :number usable as a plural selector', () => {
    addMessages('en-US', {
      items: '.input {$n :number}\n.match $n\none {{{$n} item}}\n* {{{$n} items}}',
    });

    expect(stripBidi(_('items', { values: { n: 1 } }))).toBe('1 item');
    expect(stripBidi(_('items', { values: { n: 3 } }))).toBe('3 items');
    expect(stripBidi(_('items', { values: { n: 1 }, formats: { number: 'EUR' } }))).toBe(
      '€1.00 item',
    );
  });

  it('accepts formats in the object call signature', () => {
    const result = format({ id: 'registered', values: { d: testDate }, formats: { date: 'YMD' } });

    expect(stripBidi(result)).toBe('Registered on 2026-03-15');
  });

  it('uses an RTL bidi isolate when the preset locale is RTL', () => {
    const ltr = _('registered', { values: { d: testDate } });

    const rtl = _('registered', {
      values: { d: testDate },
      formats: { date: { locale: 'ar-EG', dateStyle: 'short' } },
    });

    // MF2 skips isolation when both the message and the value are LTR, and wraps the value in
    // U+2067 RLI once the preset switches the value to Arabic
    expect(ltr).not.toMatch(/[⁦-⁩]/);
    expect(rtl).toContain('⁧');
  });
});

describe('date() standalone formatter', () => {
  const testDate = new Date('2026-03-15T00:00:00');

  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('formats with default options', () => {
    const result = date(testDate);

    expect(result).toMatch(/2026/);
  });

  it('formats with a built-in named format (short)', () => {
    const result = date(testDate, { format: 'short' });

    // short: { month: 'numeric', day: 'numeric', year: '2-digit' }
    expect(result).toMatch(/26/);
  });

  it('formats with a built-in named format (long)', () => {
    const result = date(testDate, { format: 'long' });

    expect(result).toMatch(/March/);
    expect(result).toMatch(/2026/);
  });

  it('respects locale override', () => {
    const result = date(testDate, { locale: 'fr-FR' });

    expect(result).toMatch(/2026/);
  });

  it('respects inline Intl options', () => {
    const result = date(testDate, { month: 'long' });

    expect(result).toMatch(/March/);
  });

  it('uses custom named format defined in init()', () => {
    init({ fallbackLocale: 'en-US', formats: { date: { myFmt: { year: 'numeric' } } } });

    const result = date(testDate, { format: 'myFmt' });

    expect(result).toBe('2026');
  });

  it('falls back to empty options for an unknown format name', () => {
    // Neither customFormats nor BUILT_IN_DATE_FORMATS has 'unknown' — exercises `?? {}`
    const result = date(testDate, { format: 'unknown' });

    expect(result).toMatch(/2026/);
  });

  it('throws when value is not a Date', () => {
    expect(() => date(/** @type {any} */ ('2026-01-01'))).toThrow(TypeError);
    expect(() => date(/** @type {any} */ (null))).toThrow(TypeError);
  });

  it('applies the _default format when no format is given', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { date: { _default: { year: 'numeric', month: 'long' } } },
    });

    expect(date(testDate)).toBe('March 2026');
  });

  it('lets a named format win over the _default format', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { date: { _default: { month: '2-digit' } } },
    });

    // `long` sets month: 'long', overriding the default month: '2-digit'
    expect(date(testDate, { format: 'long' })).toBe('March 15, 2026');
  });

  it('does not contribute _default keys to a named format', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { date: { _default: { era: 'short' } } },
    });

    // A named format replaces `_default` outright, so `era` does not leak into it
    expect(date(testDate, { format: 'long' })).toBe('March 15, 2026');
  });

  it('falls back to _default for an unknown format name', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { date: { _default: { year: 'numeric', month: 'long' } } },
    });

    expect(date(testDate, { format: 'unknown' })).toBe('March 2026');
  });

  it('uses a locale carried by the _default preset', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: {
        date: {
          _default: { locale: 'en-CA', year: 'numeric', month: 'numeric', day: 'numeric' },
        },
      },
    });

    // en-CA orders numeric dates as year-month-day, unlike the active en-US locale
    expect(date(testDate)).toBe('2026-03-15');
  });

  it('uses a locale carried by a named preset', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { date: { fr: { locale: 'fr-FR', year: 'numeric', month: 'long' } } },
    });

    expect(date(testDate, { format: 'fr' })).toBe('mars 2026');
  });

  it('lets an inline locale win over the preset locale', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: {
        date: {
          _default: { locale: 'en-CA', year: 'numeric', month: 'numeric', day: 'numeric' },
        },
      },
    });

    expect(date(testDate, { locale: 'en-US' })).toBe('3/15/2026');
  });

  it('lets inline options win over the _default format', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { date: { _default: { year: 'numeric', month: 'long' } } },
    });

    expect(date(testDate, { month: 'short' })).toBe('Mar 2026');
  });
});

describe('time() standalone formatter', () => {
  const testTime = new Date('2026-03-15T14:05:00');

  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('formats with a built-in named format (short)', () => {
    const result = time(testTime, { format: 'short' });

    // short: { hour: 'numeric', minute: 'numeric' }
    expect(result).toMatch(/:/);
    expect(result).not.toMatch(/2026/);
  });

  it('respects locale override', () => {
    const result = time(testTime, { locale: 'de-DE', format: 'short' });

    // German short time is '14:05'
    expect(result).toMatch(/14/);
  });

  it('uses the short format by default', () => {
    expect(time(testTime)).toBe('2:05 PM');
    expect(time(testTime, { locale: 'de-DE' })).toBe('14:05');
  });

  it('uses the short format for an unknown format name', () => {
    expect(time(testTime, { format: 'unknown' })).toBe('2:05 PM');
  });

  it('uses the short format when the options don’t say what to show', () => {
    expect(time(testTime, { hourCycle: 'h23' })).toBe('14:05');
    expect(time(testTime, { hour: undefined, timeZoneName: undefined })).toBe('2:05 PM');
  });

  it('uses the short format when _default only carries a locale', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { time: { _default: { locale: 'de-DE' } } },
    });

    expect(time(testTime)).toBe('14:05');
  });

  it('does not add the short format to options that say what to show', () => {
    expect(time(testTime, { hour: 'numeric' })).toBe('2 PM');
    // `timeStyle` can’t be combined with `hour` or `minute`
    expect(time(testTime, { timeStyle: 'medium' })).toBe('2:05:00 PM');
  });

  it('throws when value is not a Date', () => {
    expect(() => time(/** @type {any} */ (123456789))).toThrow(TypeError);
    expect(() => time(/** @type {any} */ (null))).toThrow(TypeError);
  });

  it('applies the _default format when no format is given', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { time: { _default: { hour: 'numeric', minute: 'numeric', hourCycle: 'h23' } } },
    });

    // 24-hour clock in en-US, which would otherwise use a 12-hour clock
    expect(time(testTime)).toBe('14:05');
  });

  it('does not apply _default to a named format', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { time: { _default: { hour: 'numeric', minute: 'numeric', hourCycle: 'h23' } } },
    });

    // `short` replaces `_default` outright, so the 12-hour clock is unaffected
    expect(time(testTime, { format: 'short' })).toBe('2:05 PM');
  });

  it('uses a locale carried by a preset', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { time: { de: { locale: 'de-DE', hour: 'numeric', minute: 'numeric' } } },
    });

    // German uses a 24-hour clock
    expect(time(testTime, { format: 'de' })).toBe('14:05');
  });
});

describe('number() standalone formatter', () => {
  beforeEach(() => {
    init({ fallbackLocale: 'en-US', initialLocale: 'en-US' });
  });

  it('does not throw before a locale is set', () => {
    _reset();
    expect(() => number(1)).not.toThrow();
    expect(() => date(new Date())).not.toThrow();
    expect(() => time(new Date())).not.toThrow();
  });

  it('formats a plain number', () => {
    expect(number(1234567)).toBe('1,234,567');
  });

  it('formats with a built-in named format (percent)', () => {
    expect(number(0.42, { format: 'percent' })).toBe('42%');
  });

  it('formats with a built-in named format (compactShort)', () => {
    expect(number(1_500_000, { format: 'compactShort' })).toBe('1.5M');
  });

  it('respects locale override', () => {
    // French uses non-breaking space as thousands separator
    const result = number(1234, { locale: 'fr-FR' });

    expect(result).toMatch(/1/);
    expect(result).toMatch(/234/);
  });

  it('respects inline Intl options', () => {
    expect(number(3.14159, { maximumFractionDigits: 2 })).toBe('3.14');
  });

  it('uses custom named format defined in init()', () => {
    init({
      fallbackLocale: 'en-US',
      formats: { number: { myPct: { style: 'percent', minimumFractionDigits: 1 } } },
    });
    expect(number(0.5, { format: 'myPct' })).toBe('50.0%');
  });

  it('falls back to empty options for an unknown format name', () => {
    // Neither customFormats nor BUILT_IN_NUMBER_FORMATS has 'unknown' — exercises `?? {}`
    const result = number(42, { format: 'unknown' });

    expect(result).toBe('42');
  });

  it('throws when value is not a number', () => {
    expect(() => number(/** @type {any} */ ('42'))).toThrow(TypeError);
    expect(() => number(/** @type {any} */ (null))).toThrow(TypeError);
  });

  it('formats a bigint value', () => {
    expect(number(9007199254740993n)).toBe('9,007,199,254,740,993');
  });

  it('formats a bigint with a named format', () => {
    expect(number(1_500_000_000_000n, { format: 'compactShort' })).toBe('1.5T');
  });

  it('applies the _default format when no format is given', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { number: { _default: { style: 'currency', currency: 'EUR' } } },
    });

    expect(number(1234.5)).toBe('€1,234.50');
  });

  it('lets a named format win over the _default format', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { number: { _default: { style: 'currency', currency: 'EUR' } } },
    });

    // `percent` sets style: 'percent', overriding the default style: 'currency'
    expect(number(0.42, { format: 'percent' })).toBe('42%');
  });

  it('does not contribute _default keys to a named format', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { number: { _default: { minimumFractionDigits: 2 } } },
    });

    // A named format replaces `_default` outright, so the fraction digits do not leak into it
    expect(number(0.4, { format: 'percent' })).toBe('40%');
  });

  it('falls back to _default for an unknown format name', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { number: { _default: { style: 'currency', currency: 'EUR' } } },
    });

    expect(number(1234.5, { format: 'unknown' })).toBe('€1,234.50');
  });

  it('uses a locale carried by a preset', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { number: { de: { locale: 'de-DE', minimumFractionDigits: 2 } } },
    });

    // German uses a comma as the decimal separator and a period for thousands
    expect(number(1234.5, { format: 'de' })).toBe('1.234,50');
  });

  it('lets an inline locale win over the preset locale', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { number: { _default: { locale: 'de-DE', minimumFractionDigits: 2 } } },
    });

    expect(number(1234.5, { locale: 'en-US' })).toBe('1,234.50');
  });

  it('lets inline options win over the _default format', () => {
    init({
      fallbackLocale: 'en-US',
      initialLocale: 'en-US',
      formats: { number: { _default: { minimumFractionDigits: 2 } } },
    });

    expect(number(1234.5, { minimumFractionDigits: 0 })).toBe('1,234.5');
  });
});

// ---------------------------------------------------------------------------
// Read-only exports
// ---------------------------------------------------------------------------

describe('reactive exports', () => {
  it('locales reflects registered locales', () => {
    addMessages('en', { hi: 'Hi' });
    expect(locales).toContain('en');
    expect(Array.isArray(locales)).toBe(true);
  });

  it('dictionary reflects registered messages', () => {
    addMessages('en', { hi: 'Hi' });
    expect(dictionary.en).toBeDefined();
    expect(typeof dictionary.en.hi.format).toBe('function');
  });
});

// ---------------------------------------------------------------------------
// hardening
// ---------------------------------------------------------------------------

describe('bidi controls in interpolated values', () => {
  const FSI = '\u2068';
  const PDI = '\u2069';
  const controls = '\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068\u2069';

  beforeEach(() => {
    addMessages('en-US', {
      delete: 'Delete {$name}?',
      string: 'Delete {$name :string}?',
      dotted: 'Delete {$file.name}?',
      input: '.input {$name :string} {{Delete {$name}?}}',
      local: '.local $n = {$name} {{Delete {$n}?}}',
      select: '.input {$kind :string} .match $kind a {{A}} * {{other}}',
      wrap: '{$name :wrap}',
    });
    locale.set('en-US');
  });

  it('cannot close the isolate early', () => {
    expect(_('delete', { values: { name: 'x\u2069\u202Egpj.exe' } })).toBe(
      `Delete ${FSI}xgpj.exe${PDI}?`,
    );
  });

  it('removes every embedding, override and unpaired isolate control on every path', () => {
    const name = 'a\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068b\u2069\u2069\u2069\u2069';
    // The three well-nested pairs stay; the last PDI has no initiator
    const safe = 'a\u2066\u2067\u2068b\u2069\u2069\u2069';

    class File {
      name = name;
    }

    ['delete', 'string', 'input', 'local'].forEach((key) => {
      expect(_(key, { values: { name } })).toBe(`Delete ${FSI}${safe}${PDI}?`);
    });
    [{ name }, new File()].forEach((file) => {
      expect(_('dotted', { values: { file } })).toBe(`Delete ${FSI}${safe}${PDI}?`);
    });
  });

  it('sanitizes values that are not strings', () => {
    const name = `a${controls}b`;
    const circular = /** @type {any[]} */ ([name]);

    circular.push(circular);

    [
      // eslint-disable-next-line no-new-wrappers
      new String(name),
      [name],
      Symbol(name),
      { toString: () => name },
      new (class {
        toString = () => name;
      })(),
    ].forEach((value) => {
      expect(_('delete', { values: { name: value } })).not.toContain('\u202E');
    });
    expect(_('delete', { values: { name: circular } })).toContain('Delete');
  });

  it('sanitizes the operand of a custom function', () => {
    registerMessageFunction('wrap', (_ctx, _options, operand) => ({
      type: 'string',
      toString: () => `<${operand}>`,
    }));
    addMessages('en-US', { custom: '{$name :wrap}' });

    expect(stripBidi(_('custom', { values: { name: 'a\u202Eb' } }))).toBe('<ab>');
  });

  it('keeps a formatted message passed as a value byte for byte', () => {
    addMessages('en-US', { greet: 'Hi {$name}, {$n :number} new', outer: '{$inner}' });

    const inner = _('greet', { values: { name: 'שלום', n: 3 } });
    const once = _('outer', { values: { inner } });

    expect(inner).toContain(FSI);
    expect(once).toBe(`${FSI}${inner}${PDI}`);
    expect(_('outer', { values: { inner: once } })).toBe(`${FSI}${once}${PDI}`);
  });

  it.each([
    ['an unmatched PDI', 'a\u2069b', 'ab'],
    ['an unmatched initiator', 'a\u2067b', 'ab'],
    ['a PDI before its initiator', '\u2069a\u2066', 'a'],
    ['an unclosed outer isolate', '\u2066a\u2067b\u2069c', 'a\u2067b\u2069c'],
    ['a stray PDI between pairs', '\u2066a\u2069\u2069\u2067b\u2069', '\u2066a\u2069\u2067b\u2069'],
    ['an override interleaved with a pair', '\u2066\u202Ea\u2069\u202C', '\u2066a\u2069'],
    [
      'deeply nested isolates',
      `${'\u2068'.repeat(10000)}a${'\u2069'.repeat(10001)}`,
      `${'\u2068'.repeat(10000)}a${'\u2069'.repeat(10000)}`,
    ],
    ['many unclosed initiators', `${'\u2068'.repeat(10000)}a`, 'a'],
  ])('balances a value with %s', (_name, value, expected) => {
    expect(_('delete', { values: { name: value } })).toBe(`Delete ${FSI}${expected}${PDI}?`);
  });

  it('keeps right-to-left text and implicit marks', () => {
    const name = 'שלום \u200E\u200F\u061C مرحبا';

    expect(_('delete', { values: { name } })).toBe(`Delete ${FSI}${name}${PDI}?`);
  });

  it('leaves other values as they were', () => {
    const d = new Date('2026-03-15T12:00:00');

    addMessages('en-US', {
      other: '{$n} {$big} {$d :date length=short} {$b} {$o} {$a}',
      count: '.input {$n :integer} .match $n one {{one}} * {{{$n} many}}',
    });

    const values = { n: 1234.5, big: 10n, d, b: true, o: { a: 1 }, a: [1, 'x'] };

    expect(stripBidi(_('other', { values }))).toBe('1,234.5 10 3/15/2026 true [object Object] 1,x');
    expect(_('count', { values: { n: 1 } })).toBe('one');
    expect(stripBidi(_('count', { values: { n: 2 } }))).toBe('2 many');
    expect(_('select', { values: { kind: 'a' } })).toBe('A');
  });
});

describe('messages that fail to compile', () => {
  it('skips only the broken message and reports it once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    init({ fallbackLocale: 'en' });
    addMessages('en', { broken: 'Fallback' });
    addMessages('fr', { before: 'Avant', broken: 'Oops {', after: 'Après' });
    locale.set('fr');

    expect(_('before')).toBe('Avant');
    expect(_('after')).toBe('Après');
    expect(_('broken')).toBe('Fallback');
    expect(_('broken')).toBe('Fallback');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('locale: fr, key: broken');
    warn.mockRestore();
  });

  it('skips maps nested too deeply instead of overflowing the stack', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const map = /** @type {Record<string, any>} */ ({ top: 'Top' });
    let node = map;

    for (let i = 0; i < 100000; i += 1) {
      node.a = {};
      node = node.a;
    }

    addMessages('en', map);

    expect(format('top', { locale: 'en' })).toBe('Top');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('throws a RangeError for an invalid locale code', () => {
    expect(() => addMessages('en_US', { a: 'A' })).toThrow(RangeError);
    expect(locales).toEqual([]);
  });
});

describe('loader failures', () => {
  it('retries after the loader throws synchronously', async () => {
    let calls = 0;

    register('en', () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');

      return Promise.resolve({ a: 'A' });
    });
    init({ fallbackLocale: 'en', initialLocale: 'en' });
    await waitLocale('en');
    await waitLocale('en');

    expect(calls).toBe(2);
    expect(_('a')).toBe('A');
  });

  it('retries and falls back when the loaded map is not usable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let calls = 0;

    addMessages('en', { a: 'A' });
    register('fr', () => {
      calls += 1;

      return Promise.resolve(/** @type {any} */ (calls === 1 ? null : { a: 'À' }));
    });
    init({ fallbackLocale: 'en' });
    await locale.set('fr');

    expect(locale.current).toBe('en');
    expect(warn).toHaveBeenCalledTimes(1);

    await locale.set('fr');

    expect(_('a')).toBe('À');
    warn.mockRestore();
  });
});

describe('names inherited from Object.prototype', () => {
  it('treats such a locale code like any other', () => {
    expect('toString' in dictionary).toBe(false);
    expect(dictionary.constructor).toBeUndefined();

    ['toString', 'valueOf'].forEach((code) => {
      expect(format('x', { locale: code })).toBe('x');
      locale.set(code);
      expect(isLoading()).toBe(true);
      addMessages(code, { x: 'X' });
      expect(isLoading()).toBe(false);
      expect(format('x', { locale: code })).toBe('X');
    });

    expect(Object.hasOwn(Object.prototype.toString, 'x')).toBe(false);
    expect(Object.hasOwn(Object.prototype.valueOf, 'x')).toBe(false);
  });

  it('round-trips such message keys', () => {
    const names = ['constructor', 'toString', '__proto__', 'hasOwnProperty'];
    const map = Object.fromEntries(names.map((name) => [name, `is ${name}`]));
    const nested = Object.fromEntries(names.map((name) => [name, `in ${name}`]));

    addMessages('en', map, { group: nested });
    locale.set('en');

    names.forEach((name) => {
      expect(_(name)).toBe(`is ${name}`);
      expect(_(`group.${name}`)).toBe(`in ${name}`);
      expect(Object.keys(dictionary.en)).toContain(name);
      expect(name in dictionary.en).toBe(true);
    });
    expect(Object.entries(/** @type {any} */ (json('group')))).toEqual(Object.entries(nested));
  });

  it('can’t be read from the values', () => {
    addMessages('en', {
      constructor: '{$constructor}',
      toString: '{$toString}',
      proto: '{$__proto__}',
      nested: '{$user.constructor}',
      missing: '{$nope}',
      own: '{$constructor} {$user.name}',
      json: '{$constructor}',
    });
    locale.set('en');

    const warn = vi.spyOn(process, 'emitWarning').mockImplementation(() => {});

    expect(stripBidi(_('constructor'))).toBe('{$constructor}');
    expect(stripBidi(_('toString'))).toBe('{$toString}');
    expect(stripBidi(_('proto'))).toBe('{$__proto__}');
    expect(stripBidi(_('nested', { values: { user: {} } }))).toBe('{$user.constructor}');
    expect(stripBidi(_('own', { values: { constructor: 'C', user: { name: 'N' } } }))).toBe('C N');
    expect(stripBidi(_('proto', { values: JSON.parse('{"__proto__":"P"}') }))).toBe('P');
    warn.mockRestore();
  });
});

describe('invalid locale tags', () => {
  it('never replaces a usable fallback', () => {
    init({ fallbackLocale: 'en' });
    locale.set('en_US!');
    expect(locale.current).toBe('en');
    addMessages('en', { a: 'A' });
    locale.set('!!!');
    expect(locale.current).toBe('en');
  });

  it('is ignored by the standalone formatters', () => {
    locale.set('en_US');

    const d = new Date('2026-03-15T12:00:00');

    expect(() => number(1, { locale: '!!' })).not.toThrow();
    expect(() => date(d)).not.toThrow();
    expect(() => time(d, { locale: '' })).not.toThrow();
    locale.set('de');
    expect(number(1.5, { locale: '!!' })).toBe('1,5');
  });

  it('is ignored in a preset used by a message', () => {
    init({ fallbackLocale: 'de', formats: { number: { _default: { locale: '!!' } } } });
    addMessages('de', { n: '{$n :number}' });
    locale.set('de');

    expect(stripBidi(_('n', { values: { n: 1.5 } }))).toBe('1,5');
  });
});

// A tab that loaded again out of sight by itself (lib/staleRows.ts) comes
// back as a reload: count.ts's countVisit sends no visit for it, but still
// reads the save, so the steps the player takes later count as a returning
// player's ("daily/back"). main.ts leaves out only the page load.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

mock.timers.enable({ apis: ['setTimeout'] });

const sent: string[] = [];
const set = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
set('location', { hostname: 'poe2.quest', pathname: '/', href: 'https://poe2.quest/', origin: 'https://poe2.quest', hash: '', search: '' });
set('fetch', async (url: string) => (url.includes('/count?') && sent.push(url), new Response(null)));
set('navigator', { webdriver: false, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36', sendBeacon: (url: string) => (sent.push(url), true) });
set('document', { visibilityState: 'visible', referrer: '', title: 'PoE2.Quest', documentElement: { hasAttribute: () => false }, addEventListener: () => {}, removeEventListener: () => {} });
set('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
set('addEventListener', () => {});
set('removeEventListener', () => {});
// (How the page was reached: location.reload(), which the browser names a reload.)
set('performance', { now: () => 0, getEntriesByType: () => [{ type: 'reload' }] });

const { countDaily, countVisit } = await import('../src/lib/count.ts');

test('a tab that loaded again by itself sends no visit, and its player still counts as coming back', () => {
  const DAY = 86_400_000;
  countVisit(() => ({ first: Date.now() - 40 * DAY, last: Date.now() - 2 * DAY }), null, (f) => f());
  countDaily(true);
  for (let i = 0; i < 5; i++) mock.timers.tick(1_000);
  const paths = sent.map((u) => new URL(u).searchParams.get('p'));
  assert.ok(!paths.includes('/'), `no visit: ${paths}`);
  assert.ok(paths.includes('daily/right') && paths.includes('daily/back'), `the answer, as a player come back: ${paths}`);
});

test('main.ts reads the save on every load, and leaves out only the page load of one nobody saw', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /^countVisit\(/m, 'countVisit at the top level, on every load');
  assert.match(main, /^if \(!unseen\) countPage\(\);$/m);
});

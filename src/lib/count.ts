// Visits and a few game events, counted by GoatCounter (counter.ts):
// no cookies, no IP addresses stored, and nothing kept in the browser but
// its opt-out (countOptOut.ts), set only on asking: on the privacy page, or
// by opening poe2.quest/#toggle-goatcounter. Nothing counts from a browser
// that opted out; Global Privacy Control alone doesn't stop it (the owner's
// call, 24 Nov 2026: the privacy page's switch is how to object). Only the
// game's own page at poe2.quest counts; the beta, the dev server and the dev
// pages never do.
// datenschutz.html says what is sent, and vite.config.ts's CSP lets it
// through. Where GoatCounter's address is blocked (an ad or tracking
// blocker), the counts go to it through a server of the game's own instead
// (countRelay.ts; `route` below), and a visit that went that way says so
// ("visit/blocked").
//
// A game's frames are counted on each device that shows it (countGameFrames,
// lib/stutter.ts): measured only while a game is under way and the page is
// seen, sent once a game as one coarse path, the device's class and how
// much it stuttered ("frames2/ios/some/reveal"), never a timing; a page's
// first one once more as its visit's ("frames2/ios/visit/stuttered").
//
// Apart from these, every answer the player gives goes, per item and the
// rules it was asked under, with nothing to say whose, into a tally of every
// player's kept by the matchmaking server (itemTally.ts), on the same terms:
// only where this counts, and never from a browser that opted out.
//
// Not GoatCounter's count.js: it sends the address's query too, and an
// invite link's carries the room's code. This sends only what's named here.
// So count.js's #toggle-goatcounter means nothing to GoatCounter here;
// onCountToggle below reads it instead.

import { CHANNEL, type Channel } from './channel.ts';
import { turnsMissed } from './turnsAuras.ts';
import { auraOffer, findOffers, fossilOffer, missedAuras, missedFossils, nobodyStands, shownDepth, teamDepth } from './delve.ts';
import type { GameState } from './game.ts';
import { COUNTER_ORIGIN } from './counter.ts';
import { isoWeek } from './isoWeek.ts';
import { countOptedOut, notCounted, setCountOptedOut } from './countOptOut.ts';
import { COUNTS_URL, Relay, arrives, countId, hitOf, postCounts, type Hit } from './countRelay.ts';
import { SITE_URL } from './site.ts';
import { fetchWhereTable, ownFrames, whereOf, type ErrorPlace, type WhereTable } from './errorWhere.ts';
import { GameFrames, SOFTWARE, deviceOf, framesEvent, visitEvent, type BrowserSays, type StateMoment } from './stutter.ts';

/** Whether a page counts: the live game's own page at its own address, no robot driving it. */
export function countsOn(at: { hostname: string; pathname: string }, channel: Channel, robot: boolean): boolean {
  const live = new URL(SITE_URL);
  return channel === 'live' && !robot && at.hostname === live.hostname && (at.pathname === live.pathname || at.pathname === `${live.pathname}index.html`);
}

/** The address's hash that switches counting this browser off, or back on (GoatCounter's own, as count.js reads it; without the dash too). */
export const isToggleHash = (hash: string) => /^#toggle-?goatcounter$/i.test(hash);

/** Where the opt-out is kept: whether it's set, and setting it, true when it held. */
export interface SkipStore {
  skipped(): boolean;
  set(skip: boolean): boolean;
}

/** The browser's opt-out (countOptOut.ts): the one the privacy page's switch sets too. */
const browserSkip: SkipStore = { skipped: countOptedOut, set: setCountOptedOut };

/** What a toggle came to: counted no longer, counted again, or nothing changed as the browser can't keep it. */
export type Toggled = 'skipped' | 'counted' | 'unsaved';

/** Flips the opt-out; what it came to. */
export function flipSkip(store: SkipStore): Toggled {
  const skip = !store.skipped();
  return store.set(skip) ? (skip ? 'skipped' : 'counted') : 'unsaved';
}

/** The page counts where it is: the live game's own page, no robot. Settled as it loads (its address changes only in its query and hash after). */
const countsHere = typeof location !== 'undefined' && typeof navigator !== 'undefined' && countsOn(location, CHANNEL, !!navigator.webdriver);

/** Whether this page counts: where it counts, in a browser that hasn't opted out. A toggle changes it. */
export let counting = countsHere && !browserSkip.skipped();

/** Takes a toggle hash from the address, if there is one where it means something, and flips the opt-out. */
function takeToggle(): Toggled | null {
  if (!countsHere || !isToggleHash(location.hash)) return null;
  history.replaceState(history.state, '', location.pathname + location.search);
  const out = flipSkip(browserSkip);
  counting = !browserSkip.skipped();
  return out;
}

/** A toggle in the address the page opened with: taken at once, before anything counts, and that load counts nothing either way. */
const toggledOnLoad = takeToggle();

/**
 * poe2.quest/#toggle-goatcounter: this browser stops being counted, or
 * starts again, for good, opened with it or typed after the address of a
 * page already open. The hash goes from the address after, so a reload
 * doesn't switch it back. `say` is told what each came to.
 */
export function onCountToggle(say: (t: Toggled) => void) {
  if (toggledOnLoad) say(toggledOnLoad);
  if (!countsHere) return;
  addEventListener('hashchange', () => {
    const t = takeToggle();
    if (t) say(t);
  });
}

function beacon(url: string) {
  try {
    if (navigator.sendBeacon?.(url)) return;
  } catch {
    // (Falls back to an image below.)
  }
  new Image().src = url;
}

/** A count's address at GoatCounter, without the id an event went round with (countRelay.ts countId): GoatCounter's own parameters only. */
const countUrl = ({ i: _, ...params }: Record<string, string>) => `${COUNTER_ORIGIN}/count?${new URLSearchParams({ ...params, rnd: Math.random().toString(36).slice(2) })}`;

/**
 * How this page load's counts reach GoatCounter: straight (a beacon), or,
 * where its address is blocked (an ad or tracking blocker keeps it from the
 * page), through a server of the game's own (countRelay.ts), which passes
 * them on. The load's first count finds out: it goes as a request that says
 * whether it got there (arrives), and those counted while it's on its way
 * wait for the answer (`held`, HOLD_MS at most, and not once the page is
 * put away: then they go straight). One that never got there goes round,
 * and the load's counts after it go round too, so one counted as the page
 * closes goes at once. A count goes round only if its request failed (one
 * that got there though, its answer lost, goes both ways: README, "Counts
 * round a blocker"). A load whose way round gives up (countRelay.ts `gone`)
 * goes straight again, with what never left. GoatCounter tells a visitor's
 * counts by the address and browser they came with, and the server may see
 * another address than GoatCounter would (one over IPv6, the other IPv4),
 * so a load keeps to one way where it can.
 */
let route: 'straight' | 'relay' | null = null;
let relay: Relay | null = null;
/** The first count's request has gone (route null: its answer not in). */
let checking = false;
const held: string[] = [];
/** Set while counts wait for that answer (`held`): until it's in, HOLD_MS have passed, or the page is put away. */
let holdTimer: ReturnType<typeof setTimeout> | null = null;
/** How long counts wait for the first one's answer (ms): a blocker answers at once, GoatCounter within a round trip. */
export const HOLD_MS = 3_000;
/** The page was put away (leaving: hidden or left) and not seen since. */
let away = false;

/** A count's way out (the queue's): straight, round a blocker, or held while the first one's answer comes. */
function out(url: string) {
  if (route === 'relay') return goRound(url);
  if (route === null && COUNTS_URL) {
    if (!checking) return check(url);
    if (holdTimer !== null) return void held.push(url);
  }
  beacon(url);
}

/** The load's first count, sent as the check: the way the load's counts go from its answer on. */
function check(url: string) {
  checking = true;
  holdTimer = setTimeout(letGo, HOLD_MS);
  void arrives(url).then((there) => {
    route = there ? 'straight' : 'relay';
    if (!there) {
      relay = new Relay(() => counting && !notCounted(), postCounts, undefined, wentStraight);
      goRound(url);
    }
    // (On a page already hidden or left, they go at once: goRound.)
    letGo();
  });
}

/** Those held for the first count's answer go: its way, or straight while it isn't in. */
function letGo() {
  if (holdTimer !== null) clearTimeout(holdTimer);
  holdTimer = null;
  const now = held.splice(0);
  // (Not if the privacy page was used to opt out meanwhile.)
  if (!notCounted()) for (const u of now) out(u);
}

/** A count round the blocker; the visit's mark with the visit (one that went this way), in the same batch. */
function goRound(url: string) {
  if (!relay) return beacon(url);
  const hit = hitOf(url);
  if (hit.ns) hit.i = countId();
  relay.add(hit);
  if (hit.p === '/' && !hit.e && !reached.has('visit/blocked')) {
    reached.add('visit/blocked');
    relay.add({ p: 'visit/blocked', t: 'visit/blocked', e: 'true' });
  }
  // (One counted with the page put away, after leaving sent what waited, goes now, as a beacon would: the page may not be back. Those counted in the same moment go together.)
  if (away) queueMicrotask(() => relay?.send());
}

/** The way round gave up: the load's counts go straight from now on, those that never left first (not the visit's mark: the visit didn't go round). */
function wentStraight(back: Hit[]) {
  relay = null;
  route = 'straight';
  if (!notCounted()) for (const h of back) if (h.p !== 'visit/blocked') beacon(countUrl(h));
}

/**
 * GoatCounter takes at most four counts a second from one address, and turns
 * the rest away unseen (a beacon never hears). So counts go out one at a
 * time, GAP_MS apart, the first after a random wait (JITTER_MS): a game's
 * start sends several at once, on every device at one router at the same
 * moment. The visit goes at once. What waits goes all at once as the page
 * is hidden or left: better a few turned away than all of them lost. A newcomer's
 * first steps (HEAD_STEPS) wait at the head, behind the visit, so one who
 * leaves within a second of pressing New game is still counted.
 */
const GAP_MS = 600;
const JITTER_MS = 2_000;
const queue: string[] = [];
/** How many at the queue's front went to its head (release `head`), so the next one waits behind them, not ahead. */
let atHead = 0;
let drainTimer: ReturnType<typeof setTimeout> | null = null;
function drain() {
  drainTimer = null;
  const url = queue.shift();
  if (atHead) atHead--;
  // Not if the privacy page was used to opt out meanwhile.
  if (url && !notCounted()) out(url);
  if (queue.length) drainTimer = setTimeout(drain, GAP_MS);
}
function release(url: string, now: boolean, head = false) {
  if (now && !queue.length && !drainTimer) return out(url);
  if (now) {
    queue.unshift(url);
    atHead++;
  } else if (head) queue.splice(atHead++, 0, url);
  else queue.push(url);
  drainTimer ??= setTimeout(drain, Math.random() * JITTER_MS);
}
/** What's counted as the page is hidden (`hidden`) or left, ahead of the queue going (a game's frames, countGameFrames). */
const onLeaving: ((hidden: boolean) => void)[] = [];
/** Sends all that waits at once. */
function flush() {
  if (drainTimer) clearTimeout(drainTimer);
  drainTimer = null;
  atHead = 0;
  const left = queue.splice(0);
  if (!notCounted()) for (const url of left) out(url);
  // (Those held for the first count's answer, straight: the page may not be back for it. After the queue, whose first may only now have gone as the check, holding the rest.)
  if (holdTimer !== null) letGo();
  // (Those going round a blocker too, held for others to go with them.)
  relay?.send();
}
/** Sends what's counted as the page goes and all that waits. */
function leaving(hidden: boolean) {
  for (const f of onLeaving) f(hidden);
  flush();
  away = true;
}
// (Where it counts at all, not only where it counts on loading: #toggle-goatcounter can switch counting on later.)
// Hidden too: a phone often drops a tab switched away from without a pagehide.
if (countsHere && typeof addEventListener !== 'undefined') {
  addEventListener('pagehide', () => leaving(false));
  // (Shown again: from the back-forward cache, which may come without a visibilitychange, as its pagehide may. Not the first load's own pageshow, which comes as it finishes loading, hidden still if it was put away first.)
  addEventListener('pageshow', () => {
    if (document.visibilityState !== 'hidden') away = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') leaving(true);
    else away = false;
  });
}

/** Whether the page has been seen yet: until it is, counts wait, so a tab opened in the background and closed unseen counts nothing. */
let seen = typeof document === 'undefined' || document.visibilityState === 'visible';
const waiting: { url: string; now: boolean; head: boolean }[] = [];
if (countsHere && !seen) {
  const look = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', look);
    seen = true;
    const unseen = waiting.splice(0);
    // Not if the privacy page was used to opt out while this page waited unseen.
    if (!notCounted()) for (const w of unseen) release(w.url, w.now, w.head);
  };
  document.addEventListener('visibilitychange', look);
}

/** Sends a count: in turn (release), or `now`, the visit, ahead of the rest, or at the `head`, behind the visit. */
function send(params: Record<string, string>, now = false, head = false) {
  // Asked each time: the privacy page can set it while this page waits in the back-forward cache.
  // (Nor the load that switched counting: it counts nothing either way.)
  if (!counting || toggledOnLoad || notCounted()) return;
  const url = countUrl(params);
  if (seen) release(url, now, head);
  else waiting.push({ url, now, head });
}

const sameSite = (referrer: string, here: string) => {
  try {
    return new URL(referrer).origin === new URL(here).origin;
  } catch {
    return false;
  }
};

/**
 * This page was reached from this site's own pages: a room in the address
 * then comes from the Open rooms list reloading into a newer host's room
 * (OpenRooms reloadInto, any build's), never from an invite link, which
 * comes from elsewhere. A reload keeps the referrer, a copied address loses it.
 */
export const cameFromThisSite = typeof document !== 'undefined' && sameSite(document.referrer, location.href);

/** This page was come back to rather than arrived at: reloaded, gone back or forward to, or reached from this site's own pages. What came with the arrival was counted then. */
const cameBack = () => {
  const type = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
  return type === 'reload' || type === 'back_forward' || cameFromThisSite;
};

/**
 * Where a visitor came from, as counted: another site's or app's name alone
 * (its path and query may name a private thread, a document, anything), none
 * for this site's own (an address here may carry a room's code) or none.
 */
export function referrerOf(referrer: string, here: string): string {
  if (sameSite(referrer, here)) return '';
  try {
    const from = new URL(referrer);
    // (An app's, android-app://com.reddit.frontpage/, has no origin of its own.)
    return from.origin === 'null' ? (from.host ? `${from.protocol}//${from.host}` : '') : from.origin;
  } catch {
    return '';
  }
}

/** What the game's save says (this device's and its paired devices'), as a visit is counted with it (lib/lastPlayed.ts): when it first and last had a question answered, null for no save. */
export interface Played {
  first: number;
  last: number;
}

/** GoatCounter's visit: a visitor's counts within eight hours of the last are one visit's. */
const VISIT_MS = 8 * 3_600_000;

/**
 * How long ago the player last played (this device or a paired one), as a visit is marked
 * ("visit/back-7d"); "visit/new" for no save. None (null) within VISIT_MS:
 * GoatCounter is still in the visit that played, which was marked then.
 */
export function recencyEvent(played: Played | null, now: number): string | null {
  if (!played) return 'visit/new';
  const ago = Math.max(0, now - played.last);
  if (ago < VISIT_MS) return null;
  const days = ago / 86_400_000;
  return days <= 1 ? 'visit/back-1d' : days <= 7 ? 'visit/back-7d' : days <= 30 ? 'visit/back-30d' : 'visit/back-later';
}

/** The week this device first played in ("cohort/2026-W43"), so the visitors of each week can be followed; none for no save. */
export const cohortEvent = (played: Played | null) => (played ? `cohort/${isoWeek(played.first)}` : null);

/**
 * What a visit is marked with from the save: its recency (recencyEvent) and,
 * only beside a "visit/back-…", its cohort. A page opened again within
 * VISIT_MS of the last play marks neither: until 2026-10-28 it still sent
 * its cohort, so a week's cohort counted more than its visits back.
 */
export function visitMarks(played: Played | null, now: number): string[] {
  // ("visit/new" is a save's absence, which has no cohort.)
  const back = recencyEvent(played, now);
  const cohort = cohortEvent(played);
  return !back ? [] : cohort ? [back, cohort] : [back];
}

/** The keys a link's tag goes under: `ref`, and `rf`, as the Reddit patch notes post of 6 November 2026 spelled it (a link post's address can't be edited). */
const TAG_KEYS = ['ref', 'rf'] as const;

/** The tag of a link made to be counted apart (poe2.quest/?ref=reddit-oct), sent as its campaign; null for none or one that isn't a plain short word. */
export function campaignOf(search: string): string | null {
  const params = new URLSearchParams(search);
  const tag = params.get('ref') ?? params.get('rf');
  return tag && /^[\w-]{1,40}$/.test(tag) ? tag : null;
}

/**
 * A tagged link's tag, taken out of the address whether or not anything
 * counts: a bookmark or a copied address would file every later visit under
 * it. Read once, before the page reads its address for anything else.
 */
export function takeCampaign(): string | null {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(location.search);
  if (!TAG_KEYS.some((k) => params.has(k))) return null;
  const tag = campaignOf(location.search);
  const url = new URL(location.href);
  for (const k of TAG_KEYS) url.searchParams.delete(k);
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  return tag;
}

/**
 * Opened as the app on a home screen, not in a browser's tab: iOS says so,
 * Android's opens fullscreen (the manifest's display). A desktop browser in
 * F11 is fullscreen too, so that counts on a phone or tablet only.
 */
export function openedAsApp(e: { standalone?: boolean; userAgent: string; matches: (q: string) => boolean }): boolean {
  if (e.standalone === true || e.matches('(display-mode: standalone)')) return true;
  return e.matches('(display-mode: fullscreen)') && /Android|iPhone|iPad|iPod|Mobile/.test(e.userAgent);
}
const asApp = () =>
  typeof matchMedia !== 'undefined' &&
  openedAsApp({ standalone: (navigator as { standalone?: boolean }).standalone, userAgent: navigator.userAgent, matches: (q) => matchMedia(q).matches });

/** The save as this page found it, read once (`save`, given with the visit), before anything played here writes to it. */
let readPlayed: (() => Played | null) | null = null;
let played: Played | null | undefined;
const playedHere = () => (played === undefined && readPlayed ? (played = readPlayed()) : played) ?? null;
/** A first visit (firstVisit: no save, or one begun within it): its steps are a newcomer's too ("new/played"). */
let newcomer = false;
/**
 * Whether the save says this is still the player's first visit: none, or one
 * first played within VISIT_MS (GoatCounter's same visit), so a newcomer who
 * played and then reloaded is still one.
 */
const firstVisit = (p: Played | null, now: number) => !p || now - p.first < VISIT_MS;

/**
 * A visit to the start page; not one come back to (cameBack). Then, once a
 * visitor like the steps (countReach) and in an idle moment (`idle`):
 * whether and how long ago the player played (this device or a paired one) and the week
 * it first was (`save`, the game's own save, read only if the visit counts),
 * and whether it was opened as the app. A tagged link's tag (takeCampaign)
 * goes as the visit's campaign. A load come back to still gives the save
 * for its steps (countStep): a newcomer's reload is still their first visit.
 */
export function countVisit(save: () => Played | null, campaign: string | null, idle: (f: () => void) => void = (f) => f()) {
  // Nothing read from the save where nothing may be counted, as the privacy page says.
  if (!counting || toggledOnLoad || notCounted()) return;
  readPlayed = save;
  const back = cameBack();
  if (!back) {
    const r = referrerOf(document.referrer, location.href);
    send({ p: '/', t: document.title, ...(r ? { r } : {}), ...(campaign ? { q: `?utm_campaign=${campaign}` } : {}) }, true);
  }
  // (Read in the idle moment on a load come back to as well: a game picked up mid-way writes to the save before its next step.)
  idle(() => {
    // (Nor if the privacy page was used to opt out meanwhile.)
    if (notCounted()) return;
    const p = playedHere();
    newcomer = firstVisit(p, Date.now());
    if (back) return;
    for (const e of visitMarks(p, Date.now())) countReach(e);
    if (asApp()) countReach('visit/app');
  });
}

/**
 * An event: its name is the path GoatCounter lists it under. Each one counts
 * (`ns`, no session): GoatCounter would otherwise count a path once a visitor
 * in eight hours, five games in an evening as one. A visit keeps its session,
 * so visits still count people. `now`: sent at once (a beacon), for one
 * counted as the page goes, after what waited has already gone (leaving).
 */
export function countEvent(name: string, now = false) {
  send({ p: name, t: name, e: 'true', ns: 'true' }, now);
}

const reached = new Set<string>();
/**
 * A step a visit reached ("reach/played", "reach/finished"): counted the way
 * visits are, once a visitor in eight hours (no `ns`), so set against the
 * page loads ("reach/page", countPage) it says what share got that far. Sent
 * once a page load.
 */
export function countReach(name: string, head = false) {
  if (reached.has(name) || !counting) return;
  reached.add(name);
  send({ p: name, t: name, e: 'true' }, false, head);
}

/** A page load that counts, reloads and coming back too: what the steps are set against, as they're counted on every load as well. */
export const countPage = () => countReach('reach/page');

/**
 * The steps a newcomer's are counted apart too ("new/played"): a game's
 * (Steps), and the start page's way into one: New game tapped
 * ("reach/create"), a room asked for under a name that passed
 * ("reach/host", session host), that room's lobby, online or on this device
 * ("reach/room"), a run alone begun ("reach/solo", session startDelve), the
 * Daily answered ("reach/daily", countDaily), a practice question
 * ("reach/practice") and a run begun from the Daily's IDENTIFY MORE
 * ("reach/identify", counted as it calls session startDelve, so it's a
 * "reach/solo" too). The ones that aren't "reach/…" are a newcomer's only:
 * the first press of a control ("new/acted", countActed) and how long the
 * page took to become usable ("load/ready-2s", countReady).
 */
const NEWCOMER_STEPS = new Set([
  'reach/lobby',
  'reach/played',
  'reach/finished',
  'reach/games-2',
  'reach/games-5',
  'reach/create',
  'reach/host',
  'reach/room',
  'reach/solo',
  'reach/daily',
  'reach/practice',
  'reach/identify',
  'new/acted',
  'load/ready-2s',
  'load/ready-5s',
  'load/ready-10s',
  'load/ready-later',
]);
/** A newcomer's steps that go to the queue's head (release): one who leaves at the portal pressed these within a second or so. */
const HEAD_STEPS = new Set(['new/acted', 'new/create', 'new/host']);

/**
 * Whether this load is a newcomer's (firstVisit), the save read now if the
 * visit's idle moment hasn't read it yet: kept, so it's read once a load,
 * and only while counting (readPlayed is set only then). Asked before what's
 * being counted writes to the save: a game's step, or the Daily's answer
 * (the codex records it after).
 */
function isNewcomer(): boolean {
  if (readPlayed && played === undefined) newcomer = firstVisit(playedHere(), Date.now());
  return newcomer;
}

/** A step reached (NEWCOMER_STEPS' "reach/…" ones), and for a visit whose device had no save, as a newcomer's too; a newcomer's own ones for theirs alone. */
export function countStep(name: string) {
  if (name.startsWith('reach/')) countReach(name);
  if (!NEWCOMER_STEPS.has(name) || !counting || notCounted() || !isNewcomer()) return;
  const step = name.replace('reach/', 'new/');
  countReach(step, HEAD_STEPS.has(step));
}

/**
 * Today's unique answered ("daily/right", "daily/wrong", each time): as a
 * step, a newcomer's too ("new/daily"), and from a load that isn't a
 * newcomer's, "daily/back", so it says whether those who come back use it.
 */
export function countDaily(good: boolean) {
  countEvent(good ? 'daily/right' : 'daily/wrong');
  countStep('reach/daily');
  if (counting && readPlayed && !notCounted() && !isNewcomer()) countReach('daily/back');
}

/** What a press is on that counts as acting: a control, not the page around it. */
const CONTROL =
  'button, a[href], input, select, textarea, summary, label, [role="button"], [role="tab"], [role="option"], [role="menuitem"], [role="checkbox"], [role="switch"], [tabindex]:not([tabindex="-1"])';

/**
 * A newcomer's first press of a control ("new/acted"): a click on one,
 * which a tap, a mouse's press or a key gives, never a touch that scrolls
 * or one on the page around them. Heard first (capture), before the control
 * acts, so it goes out ahead of what it starts.
 */
export function countActed() {
  if (!counting || typeof addEventListener === 'undefined') return;
  const onClick = (e: Event) => {
    // (Not a click a script gave.)
    if (!e.isTrusted) return;
    const t = e.target as { closest?: (s: string) => unknown } | null;
    if (!t?.closest?.(CONTROL)) return;
    removeEventListener('click', onClick, { capture: true });
    countStep('new/acted');
  };
  addEventListener('click', onClick, { capture: true });
}

/** How long a page took to become usable (countReady), in coarse marks: within 2 s, 5 s, 10 s, or later. */
export const readyEvent = (ms: number) => (ms <= 2_000 ? 'load/ready-2s' : ms <= 5_000 ? 'load/ready-5s' : ms <= 10_000 ? 'load/ready-10s' : 'load/ready-later');

/**
 * How long a newcomer's page took to become usable ("load/ready-5s"), from
 * the start of its navigation: the app mounted (the start menu, on a first
 * visit) and a frame drawn with its fonts loaded. Called once the app is
 * mounted (main.ts). Nothing for a page that went unseen meanwhile: its
 * frames wait for it.
 */
export function countReady() {
  if (!counting || typeof document === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
  let hidden = document.visibilityState !== 'visible';
  const onHide = () => void (hidden ||= document.visibilityState !== 'visible');
  document.addEventListener('visibilitychange', onHide);
  const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
  // A frame first, so the fonts the start menu uses have begun loading before they're waited for.
  void frame()
    .then(() => document.fonts?.ready)
    .then(frame)
    .then(() => {
      document.removeEventListener('visibilitychange', onHide);
      if (!hidden) countStep(readyEvent(performance.now()));
    });
}

/**
 * The save written to on a newcomer's visit (codex.ts onSaved): their first item met,
 * in a game or Today's unique, which puts them in that week's cohort
 * ("cohort/…"). Counted as a step is ("new/saved"), so a week's cohort is
 * set against how many joined it.
 */
export function countSaved() {
  if (!counting || notCounted()) return;
  // (Read without keeping it: it's just been written to, and the visit's own read, still to come, would take a newcomer's for a save.)
  if (readPlayed && played === undefined) newcomer = firstVisit(readPlayed(), Date.now());
  if (newcomer) countReach('new/saved');
}

/** The marks for time on the page, in minutes ("reach/time-10m"). */
export const TIME_MARKS = [2, 10, 30] as const;
/** The marks passed going from `before` to `after` milliseconds spent. */
export const timeMarksPassed = (before: number, after: number) => TIME_MARKS.filter((m) => before < m * 60_000 && after >= m * 60_000).map((m) => `reach/time-${m}m`);

/** How long after the last sign of life (input, a game moving: markActive) time still counts as spent. */
export const ACTIVE_MS = 90_000;
let activeAt = 0;
/** A sign that someone is there: a game moving on this device (session.svelte.ts), as input is. */
export const markActive = () => void (activeAt = Date.now());
const INPUT = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

/** Counts the time spent on this page, as steps at TIME_MARKS: while it's seen and someone is there (ACTIVE_MS), not a tab left open. */
export function countTime() {
  if (!counting || typeof document === 'undefined') return;
  for (const type of INPUT) addEventListener(type, markActive, { capture: true, passive: true });
  markActive();
  const TICK = 5_000;
  let ms = 0;
  const timer = setInterval(() => {
    if (document.visibilityState !== 'visible' || Date.now() - activeAt > ACTIVE_MS) return;
    for (const e of timeMarksPassed(ms, ms + TICK)) countReach(e);
    ms += TICK;
    if (ms < TIME_MARKS[TIME_MARKS.length - 1] * 60_000) return;
    clearInterval(timer);
    for (const type of INPUT) removeEventListener(type, markActive, { capture: true });
  }, TICK);
}

/** Whether an error's file or stack is the game's own built scripts (`assets`, its assets/ folder), not an extension's or a userscript's put into the page. */
export const ownScript = (where: string, assets: string) => where.includes(assets);
/**
 * A part of the game that failed to load: a module (as each browser words it)
 * or a stylesheet, as Vite's preload or lib/chunkRetry.ts linked it. Most
 * often the connection, now that a deploy keeps the files earlier ones linked
 * (deploy.yml); a page left open longer than that asks for one that's gone.
 */
export const failedImport = (message: string) => /dynamically imported module|Importing a module script failed|Unable to (pre)?load CSS/i.test(message);

/**
 * What an uncaught error or rejection counts as, from its message and where it
 * came from (its file, its stack): a part that didn't load ("chunk"), whoever
 * asked for it, an error in the game's own scripts ("script"), or nothing (an
 * extension's or a userscript's).
 */
export function errorKind(message: string, where: string[], assets: string): 'script' | 'chunk' | null {
  if (failedImport(message)) return 'chunk';
  return where.some((w) => ownScript(w, assets)) ? 'script' : null;
}

/**
 * What a chunk's import() that a page caught counts as: the chunk didn't
 * load ("chunk"), unless it came and threw as it ran, in the game's own
 * scripts ("script").
 */
export const caughtImportKind = (e: unknown, assets: string): 'script' | 'chunk' => {
  const err = e as { stack?: unknown; message?: unknown } | null;
  const kind = errorKind(typeof err?.message === 'string' ? err.message : '', [typeof err?.stack === 'string' ? err.stack : ''], assets);
  return kind === 'script' ? 'script' : 'chunk';
};

/** The game's own built scripts' folder, as ownScript has it: assets/ beside this page. */
const assetsHere = () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}assets/`;

/**
 * The event for an error in the game's own scripts: "error/script/<where>",
 * where it came from by the build's tables (lib/errorWhere.ts:
 * "error/script/lib/codex.ts:loadCodex"), or plain "error/script" when they
 * can't tell. Nothing of the error itself goes into it.
 */
export async function scriptErrorEvent(from: ErrorPlace, assets: string, table: (file: string) => Promise<WhereTable | null>): Promise<string> {
  const frames = ownFrames(from, assets);
  const where = frames.length ? await whereOf(frames, table).catch(() => null) : null;
  return where ? `error/script/${where}` : 'error/script';
}

/** How long an error's place may take to be found (its scripts' tables fetched) before it's counted without it (ms). */
const WHERE_MS = 5_000;

/**
 * Counts an error in the game's own scripts once its place is found
 * (scriptErrorEvent), or plain if that takes past WHERE_MS or the page is
 * put away first (closed, hidden), so a start that fails and is left at once
 * still counts.
 */
function countScriptError(from: ErrorPlace, assets: string) {
  let sent = false;
  const go = (name: string, now = false) => {
    if (sent) return;
    sent = true;
    clearTimeout(timer);
    removeEventListener('pagehide', leave);
    document.removeEventListener('visibilitychange', hidden);
    countEvent(name, now);
  };
  const plain = () => go('error/script');
  // (As the page goes, at once: leaving, which sends what waits, has run before these listeners, added later, so a queued count would stay behind.)
  const leave = () => go('error/script', true);
  const hidden = () => document.visibilityState === 'hidden' && leave();
  const timer = setTimeout(plain, WHERE_MS);
  addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', hidden);
  scriptErrorEvent(from, assets, fetchWhereTable(assets)).then((name) => go(name), plain);
}

/** The errors counted this page load ("error/script", "error/chunk"), each once, and how countScriptErrors' listeners are taken off once both have gone. */
const errorsCounted = new Set<'script' | 'chunk'>();
let stopScriptErrors = () => {};
function errorDone(kind: 'script' | 'chunk' | null, from: ErrorPlace, assets: string) {
  if (!kind || errorsCounted.has(kind)) return;
  errorsCounted.add(kind);
  if (errorsCounted.size === 2) stopScriptErrors();
  if (kind === 'script') countScriptError(from, assets);
  else countEvent('error/chunk');
}

/** An error's (or a rejection's reason's) stack, as ErrorPlace has it, if it has one. */
const placeOf = (err: unknown): ErrorPlace => {
  const stack = (err as { stack?: unknown } | null)?.stack;
  return typeof stack === 'string' ? { stack } : {};
};

/**
 * An uncaught error in the game's own scripts ("error/script", and where it
 * came from: scriptErrorEvent), thrown or rejected, and apart from it a part
 * of the game that failed to load ("error/chunk"), which is no fault in the
 * code; each once a page load. Installed first thing (lib/countErrors.ts),
 * so a start that fails is mostly caught too.
 */
export function countScriptErrors() {
  if (!counting || typeof addEventListener === 'undefined') return;
  const assets = assetsHere();
  const onError = (e: ErrorEvent) =>
    errorDone(errorKind(e.message ?? '', [e.filename ?? '', (e.error as Error | undefined)?.stack ?? ''], assets), { ...placeOf(e.error), file: e.filename, line: e.lineno, col: e.colno }, assets);
  const onRejection = (e: PromiseRejectionEvent) => {
    const err = e.reason as { message?: unknown } | null;
    const from = placeOf(err);
    errorDone(errorKind(typeof err?.message === 'string' ? err.message : '', [from.stack ?? ''], assets), from, assets);
  };
  stopScriptErrors = () => {
    removeEventListener('error', onError);
    removeEventListener('unhandledrejection', onRejection);
  };
  addEventListener('error', onError);
  addEventListener('unhandledrejection', onRejection);
}

/**
 * A module of the game's that failed where the page catches it (the codex's,
 * the settings', a room's screens), so it never reaches countScriptErrors'
 * listeners: counted as theirs would be (caughtImportKind, the once a page
 * load they share).
 */
export function countFailedImport(e?: unknown) {
  if (!counting) return;
  const assets = assetsHere();
  errorDone(caughtImportKind(e, assets), placeOf(e), assets);
}

const arrivals = new Set<string>();
/** An event that comes with arriving (a link opened): once a page load, not on coming back. */
export function countArrival(name: string) {
  if (arrivals.has(name) || !counting || cameBack()) return;
  arrivals.add(name);
  countEvent(name);
}

// ---- games -------------------------------------------------------------------

/** How many play ("5p"): Delve its entrants, other games their seats. */
function partySize(s: GameState): string {
  return `${Math.max(1, s.delve?.entrants.length ?? s.players.length)}p`;
}

const playing = (s: GameState) => s.phase !== 'lobby' && s.phase !== 'over';

/** A game decided: over, or a Delve run nobody stands in any more (alone, as they perish; before anyone looks at the results). */
const decided = (s: GameState) => s.phase === 'over' || (s.phase !== 'lobby' && nobodyStands(s));

/** The event for a Delve run's end, by the ten depths it ended in, as players see them ("delve/depth-20-29"). */
export function delveEndEvent(depth: number): string {
  const from = Math.floor(Math.max(0, depth) / 10) * 10;
  return `delve/depth-${from}-${from + 9}`;
}

/**
 * What a state change counts, on the device that runs the game (the host's,
 * or a room's that never went online): a game starting, from the lobby or
 * the last one's end ("play/race", with "size/race-3p" for how many play,
 * and "screen/turns" if some sit at the host's screen), and a game decided
 * ("end/race", a Delve run with its depths). The two side by side say how
 * many games are left unfinished. Nothing for a game picked up after a
 * reload (no `prev`): what it had reached was counted before.
 */
export function gameEvents(prev: GameState | null, next: GameState): string[] {
  if (!prev) return [];
  const mode = next.settings.mode ?? 'turns';
  if (!playing(prev) && playing(next)) return [`play/${mode}`, `size/${mode}-${partySize(next)}`, ...(next.players.some((p) => p.local) ? [`screen/${mode}`] : [])];
  if (!decided(next) || (decided(prev) && prev.delve?.startedAt === next.delve?.startedAt)) return [];
  return next.delve ? [`end/${mode}`, delveEndEvent(shownDepth(teamDepth(next)))] : [`end/${mode}`];
}

/**
 * The steps a state change reaches on any device in the game, host or guest
 * (countReach): a lobby seen ("reach/lobby", a room's made or joined, picked
 * up after a reload too), a game starting ("reach/played") and one decided
 * ("reach/finished"). Nothing else for a game picked up after a reload.
 */
export function reachEvents(prev: GameState | null, next: GameState): string[] {
  if (next.phase === 'lobby' && prev?.phase !== 'lobby') return ['reach/lobby'];
  if (!prev) return [];
  if (!playing(prev) && playing(next)) return ['reach/played'];
  return decided(next) && !decided(prev) ? ['reach/finished'] : [];
}

/** The games started in a page load that are marked as steps: a second, a fifth ("reach/games-2"). */
export const GAMES_MARKS = [2, 5] as const;

/** reachEvents for one page's games, with the marks for how many it started. */
export class Steps {
  private played = 0;

  events(prev: GameState | null, next: GameState): string[] {
    const out = reachEvents(prev, next);
    if (!out.includes('reach/played')) return out;
    this.played++;
    return (GAMES_MARKS as readonly number[]).includes(this.played) ? [...out, `reach/games-${this.played}`] : out;
  }
}

/**
 * Delve's fossils (fossils.ts), on the device that runs the game: a fossil
 * card dealt ("fossil/seen", once an offer), one taken ("fossil/common",
 * "fossil/rare": a right answer that gave one, once however many took one),
 * a fossil card's question missed ("fossil/missed": answered wrong or run
 * out of time), and a fossil card passed up for a find on the same offer
 * ("fossil/passed": the card picked, or drawn by the team's vote, was a
 * find's). Whether the trade the fossils are for is ever made, and how
 * often a card taken is kept.
 */
export function fossilEvents(prev: GameState | null, next: GameState): string[] {
  if (!prev?.delve || !next.delve) return [];
  if (next.phase === 'choosing' && fossilOffer(next) && (prev.phase !== 'choosing' || prev.round !== next.round || prev.offered.join() !== next.offered.join()))
    return ['fossil/seen'];
  const revealed = next.phase === 'reveal' && next.reveal && (prev.phase !== 'reveal' || prev.question?.askedAt !== next.question?.askedAt);
  if (revealed && next.reveal!.fossil) return [`fossil/${next.reveal!.fossil.tier}`];
  // Missed: read from the run's own record of it (delve.ts missedFossils), which the end screen shows.
  if (missedFossils(next).length > missedFossils(prev).length) return ['fossil/missed'];
  if (prev.phase === 'choosing' && next.phase === 'question' && next.question?.find && fossilOffer(prev) && findOffers(prev).some((f) => f.category === next.question!.category))
    return ['fossil/passed'];
  return [];
}

/**
 * The auras of Delve and of online Take turns at Merciless or Eternal
 * (auraDeal.ts), on the device that runs the game, as the fossils are
 * counted: an aura card dealt ("aura/seen", once an offer), one won
 * ("aura/won": a right answer that gave it, once however many took it),
 * and an aura card's question missed ("aura/missed": answered wrong or run
 * out of time). How often one turns up, and how often one taken is won.
 * No other game deals any, so none is counted there.
 */
export function auraEvents(prev: GameState | null, next: GameState): string[] {
  const delve = !!prev?.delve && !!next.delve;
  if (!prev || (!delve && !(next.turnAuras && !next.delve))) return [];
  const missed = (s: GameState) => (delve ? missedAuras(s).length : turnsMissed(s).length);
  const turn = (s: GameState) => [s.round, s.turnCount, s.offered.join()].join('|');
  if (next.phase === 'choosing' && auraOffer(next) && (prev.phase !== 'choosing' || turn(prev) !== turn(next))) return ['aura/seen'];
  const revealed = next.phase === 'reveal' && next.reveal && (prev.phase !== 'reveal' || prev.question?.askedAt !== next.question?.askedAt);
  if (revealed && next.reveal!.aura) return ['aura/won'];
  if (missed(next) > missed(prev)) return ['aura/missed'];
  return [];
}

/** gameEvents for one device's games, a Delve run's end counted once whatever becomes of who stands after; its fossils and auras (fossilEvents, auraEvents) beside them. */
export class GameCounts {
  private ended: number | null = null;

  events(prev: GameState | null, next: GameState): string[] {
    return [...fossilEvents(prev, next), ...auraEvents(prev, next), ...this.ends(prev, next)];
  }

  private ends(prev: GameState | null, next: GameState): string[] {
    const out = gameEvents(prev, next);
    const run = next.delve?.startedAt;
    if (run === undefined || !out.some((e) => e.startsWith('end/'))) return out;
    if (this.ended === run) return [];
    this.ended = run;
    return out;
  }
}

// ---- frames ------------------------------------------------------------------

/** A game's moment (stutter.ts), while one is under way and not yet decided; null for none: the lobby, the results, a Delve run nobody stands in. */
export function gameMoment(s: GameState | null): StateMoment | null {
  if (!s || !playing(s) || decided(s)) return null;
  return s.phase === 'choosing' ? 'deal' : s.phase === 'question' ? 'question' : 'reveal';
}

let frames: GameFrames | null = null;
/** This page's first counted game went out as its visit's too (stutter.ts VISIT). */
let visitCounted = false;

/** Whether the browser draws the game without the GPU, as gpuNotice.svelte.ts found (noteSoftware); not until it has. */
let software = () => false;

/**
 * Whether a game's frames want to know if the browser draws without the
 * GPU (gpuNotice.svelte.ts asks, in a quiet moment): where they're counted,
 * on a computer, the only place hardware acceleration can be switched off.
 */
export const asksSoftware = () => counting && !notCounted() && deviceOf(navigator as BrowserSays).startsWith('desktop');

/**
 * What gpuNotice.svelte.ts found, asked as a game is counted: a game's
 * frames then count as drawn in software (stutter.ts SOFTWARE), whatever
 * its backdrop is drawn with (without the GPU the CSS one is slow too).
 * Only that is kept, never the renderer's name.
 */
export const noteSoftware = (drawsInSoftware: () => boolean) => void (software = drawsInSoftware);

/**
 * How smoothly a game's frames came on this device ("frames2/ios/some/reveal",
 * stutter.ts), on every device that shows the game, host, guest or one
 * watching: each has frames of its own. Given each state the page takes on
 * (null: the game left), it measures while a game is under way (gameMoment)
 * and the page is seen, and counts it once, as it's decided or left, or the
 * page is left, or on a phone hidden (onLeaving, so it's in the queue that
 * goes then; a game counted as the page was hidden counts no more). A game picked up
 * after a reload is measured from there. A computer drawing in software
 * counts only that (asksSoftware). Nothing measured where nothing counts.
 * The first game a page counts goes once more as its visit's
 * ("frames2/ios/visit/stuttered", stutter.ts VISIT), the way a step does
 * (countReach: once a visitor in eight hours), so one device's run of games
 * can be told from many devices' games. Not from a page come back to
 * (cameBack: reloaded, or reached from this site's own pages): its arrival
 * counted, each reload would be one more chance for the same visitor to
 * count as stuttered, and its first game is often one picked up mid-way.
 */
export function countGameFrames(s: GameState | null) {
  if (!frames) {
    if (!gameMoment(s) || !counting || notCounted() || typeof requestAnimationFrame === 'undefined') return;
    const device = deviceOf(navigator as BrowserSays);
    const f = new GameFrames(
      {
        frame: (cb) => requestAnimationFrame(cb),
        cancel: (id) => cancelAnimationFrame(id),
        now: () => performance.now(),
        seen: () => document.visibilityState === 'visible',
      },
      (v) => {
        const soft = device.startsWith('desktop') && software();
        countEvent(framesEvent(device, soft ? SOFTWARE : v));
        // The first game this page counts, once more as its visit's (stutter.ts VISIT); not a page come back to.
        if (soft || visitCounted || cameBack()) return;
        visitCounted = true;
        countReach(visitEvent(device, v));
      },
    );
    document.addEventListener('visibilitychange', () => f.shown());
    // Hidden, a phone's game counts there and then: a phone often drops a tab
    // switched away from without a pagehide. A computer's waits for the page
    // to be left, as it fires one then: a game switched away from at 25 s
    // and counted there would be mostly its begin, and the rest never seen.
    const phone = device === 'ios' || device === 'android';
    onLeaving.push((hidden) => {
      if (phone || !hidden) f.leave();
    });
    frames = f;
  }
  // (Asked each time: the privacy page may have been used to opt out meanwhile.)
  frames.at(counting && !notCounted() ? gameMoment(s) : null);
}

// ---- joining -----------------------------------------------------------------

/** Where a join started: a code typed, an invite link, the Open rooms list. Counted as tried ("join/…") and as let in ("joined/…"). */
export type JoinVia = 'code' | 'invite-link' | 'open-rooms';

/**
 * A failure counted ("error/…"): a room that couldn't be opened, or reached,
 * or that turned a join down (full, locked, a name: "join-refused"). A guest
 * removed, a room closed or a game moved to another tab isn't one: nothing
 * failed. Nor is a guest's link to its host going mid-game: from the guest's
 * side a host closing its tab, a host reloading and a network failing look
 * the same, so a count of them would mostly count hosts leaving.
 */
export type Failure =
  | 'host-no-connection'
  | 'host-room-not-opened'
  | 'host-room-not-reopened'
  | 'join-no-connection'
  | 'join-no-answer'
  | 'join-no-such-room'
  | 'join-turned-away'
  | 'join-version-mismatch'
  | 'join-refused';

export const countFailure = (failure: Failure) => countEvent(`error/${failure}`);

// ---- a room off the matchmaking server ----------------------------------------

/**
 * An open room whose host lost the signalling server: until it's back there,
 * a guest asking for its code is told no room has it. Counted as it's lost
 * ("room/off-seen", or "room/off-hidden" when the page was out of sight
 * then: a phone that leaves the browser stops its heartbeat, and the server
 * lets the room go after about 100 s), and as it's back ("room/back-…", how
 * long it was off, from when the page went out of sight if it had). A drop
 * with no "back" is a room that never got there again.
 */
const roomOffEvent = (hidden: boolean) => `room/off-${hidden ? 'hidden' : 'seen'}`;
export const roomBackEvent = (ms: number) => (ms <= 10_000 ? 'room/back-10s' : ms <= 60_000 ? 'room/back-1m' : ms <= 300_000 ? 'room/back-5m' : 'room/back-later');

/** One room's time off the server: each drop counted once, however often reconnecting fails, until it's back. */
export class RoomOff {
  /** Off since then; null while on the server. */
  private since: number | null = null;
  /** Lost the server at `now`, the page out of sight since `hiddenSince` (null: in sight); the event to count, once a drop. */
  off(now: number, hiddenSince: number | null): string | null {
    if (this.since !== null) return null;
    this.since = hiddenSince ?? now;
    return roomOffEvent(hiddenSince !== null);
  }
  /** On the server again at `now`: the event to count, if it had been off. */
  back(now: number): string | null {
    if (this.since === null) return null;
    const ms = now - this.since;
    this.since = null;
    return roomBackEvent(ms);
  }
}

/**
 * A page woken (a phone's, back to the browser) notices its lost link only
 * as it's shown again, and a phone's radio can take a while waking: a drop
 * this soon after is the time it was away.
 */
const WOKEN_MS = 30_000;
let hiddenAt = 0;
let shownAt = 0;
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else shownAt = Date.now();
  });

/** Since when the page has been out of sight, or was until a moment ago; null while it's in sight. */
export function hiddenSince(now: number): number | null {
  if (typeof document === 'undefined') return null;
  if (!document.hidden && now - shownAt > WOKEN_MS) return null;
  // (Never hidden since it loaded: out of sight from the start.)
  return hiddenAt || Math.round(performance.timeOrigin);
}

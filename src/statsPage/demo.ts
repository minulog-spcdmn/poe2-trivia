// Made-up numbers for Analytics (stats.html?demo), on the dev server and
// the beta only: every view filled without the owner's key or a call to
// GoatCounter, so its layout can be looked at and tried. Each day's numbers
// come from the day itself, so a day reads the same in every period, and
// they're shaped like the real ones: more in the evening and at weekends,
// slowly growing, Today's unique only from the day it began, how far a visit
// got and who came back only from the day the game began counting them, and
// games under their older names (online and hot-seat apart) before hot seat
// went, as the real account has them, and each device's frames (a few
// computers' drawn in software), with a few days iPhones stuttered more,
// as a bad deploy would show.
//
// The query can ask for the states a site counted for a while gets into
// (demoStateOf): `since=<day>` (counting began partway through it, "since"
// alone 20 days back), `compare=0` (nothing to compare with), `incomplete`
// (GoatCounter left some out), `first` (a first load, with nothing new
// since a read before it) and `alert` (joining and the game's own scripts
// failing far more than usual).
//
// And a made-up item tally for the Items view (demoTally), as the
// matchmaking server keeps it: most items answered in every mode, the
// deeper Delve's bands missed more for each, a handful hardly anyone knows,
// a few hardly asked, and two items since removed from the quiz.

import { MOMENTS, SOFTWARE, framesEvent, readFramesPath, visitEvent } from '../lib/stutter.ts';
import type { TallyRow } from '../lib/itemTallyRank.ts';
import type { Named } from './api.ts';
import { keptChanges } from './changes.ts';
import { sameSites, spikesOf, stepsOf } from './insights.ts';
import { DAILY_FROM, RETURNS, ROOM_BACKS, countedSpan, countsOf, daysBetween, isoWeek, modesOf, type PathCount } from './model.ts';
import { READ_V, type Read } from './read.ts';
import { GROUPS, type Group, type Slices } from './slices.ts';
import { addDays, dayIn, hoursIn, midnight } from './zone.ts';

/** The zone the made-up account cuts its days in. */
const ZONE = 'Europe/Berlin';

/** A seeded stream of numbers in [0, 1) (mulberry32). */
function stream(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

/** A count around `mean`, as random as real ones are. */
function around(mean: number, rnd: () => number): number {
  if (mean <= 0) return 0;
  if (mean < 30) {
    // Knuth's: how many arrivals in a stretch that expects `mean`.
    const limit = Math.exp(-mean);
    let k = 0;
    for (let p = rnd(); p > limit; p *= rnd()) k++;
    return k;
  }
  const normal = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  return Math.max(0, Math.round(mean + normal * Math.sqrt(mean)));
}

/** Of `n` tries, how many came off, each with chance `p`. */
const ofThem = (n: number, p: number, rnd: () => number) => Array.from({ length: n }, rnd).filter((r) => r < p).length;

/** How a day's visits spread over its hours: quiet at night, busiest in the evening. */
const HOURS = [3, 2, 1.4, 1, 0.8, 0.8, 1.2, 2, 2.8, 3.2, 3.6, 4, 4.6, 4.8, 4.6, 4.8, 5.4, 6.4, 7.6, 8.8, 9.4, 8.6, 6.6, 4.6];
const HOUR_SUM = HOURS.reduce((n, v) => n + v, 0);

/** Each mode's games for a visitor, how many play them, and (`hotseat`) the share once played on one device passed around. */
const GAMES = [
  { mode: 'race', share: 0.18, sizes: [2, 3, 4, 5, 6, 8], hotseat: 0.17 },
  { mode: 'turns', share: 0.1, sizes: [2, 3, 4, 5], hotseat: 0.3 },
  { mode: 'delve', share: 0.1, sizes: [1, 2, 3, 4], hotseat: 0.4 },
];
/** Of Take turns' games since hot seat went, the share with players at the host's own screen. */
const AT_ONE_SCREEN = 0.3;

/** Now and then a post somewhere sends a day's visitors up: by how much (1 on an ordinary day). */
const spikeOf = (day: string) => (stream(seedOf(`${day}/spike`))() < 0.06 ? 2.4 : 1);
/** The day the made-up game began marking how far a visit got, how long it stayed and who came back (count.ts countReach, "visit/…"). */
const REACH_FROM = '2026-09-01';
/** The day the made-up game dropped hot seat: its games were counted online and hot-seat apart before ("play/race-online"), by mode alone since. */
const MODES_FROM = '2026-10-14';
/** The day the made-up game began counting how smoothly a game's frames came (count.ts countGameFrames). */
const FRAMES_FROM = '2026-10-01';
/** Of the games a device shows, the share that are a visit's first (stutter.ts VISIT). */
const FIRST_OF_VISIT = 0.4;
/** The devices games are played on, how often a game stutters some and many on each, the moment it most often does, and how often it's drawn in software (a computer's alone). */
const DEVICE_MIX = [
  { device: 'desktop-chrome', share: 0.46, some: 0.08, many: 0.02, mostly: 'question', software: 0.03 },
  { device: 'desktop-other', share: 0.09, some: 0.12, many: 0.03, mostly: 'deal', software: 0.01 },
  { device: 'ios', share: 0.27, some: 0.2, many: 0.05, mostly: 'begin', software: 0 },
  { device: 'android', share: 0.18, some: 0.28, many: 0.1, mostly: 'deal', software: 0 },
] as const;
/** A made-up deploy that made iPhones stutter at the reveal, and the one that mended it: what a jump looks like. */
const IOS_WORSE = ['2026-10-20', '2026-10-24'] as const;

/** How one device's game went (stutter.ts framesEvent), from the day's own stream, so the rest of its numbers stay as they were. */
function framesPath(day: string, rnd: () => number): string {
  let pick = rnd();
  const d = DEVICE_MIX.find((m) => (pick -= m.share) < 0) ?? DEVICE_MIX[0];
  if (rnd() < d.software) return framesEvent(d.device, SOFTWARE);
  const worse = d.device === 'ios' && day >= IOS_WORSE[0] && day < IOS_WORSE[1];
  const r = rnd() / (worse ? 2.4 : 1);
  const bucket = r < d.many ? 'many' : r < d.many + d.some ? 'some' : 'smooth';
  const worst = bucket === 'smooth' ? null : worse ? 'reveal' : rnd() < 0.5 ? d.mostly : MOMENTS[Math.floor(rnd() * MOMENTS.length)];
  return framesEvent(d.device, { bucket, worst });
}

/** Of those coming back, how long since they last played: within a day, 2 to 7 days, 8 to 30, longer. */
const BACK = [
  ['back-1d', 0.42],
  ['back-7d', 0.33],
  ['back-30d', 0.16],
  ['back-later', 0.09],
] as const;

/** One day's made-up counts, each path with its 24 hours (from the day's midnight in ZONE); `upTo`: the hours counted so far (today). */
function dayCounts(day: string, upTo = 24): Map<string, number[]> {
  const rnd = stream(seedOf(day));
  const frames = stream(seedOf(`${day}/frames`));
  // (Its own stream too: the visits were counted later than the frames.)
  const visits = stream(seedOf(`${day}/visits`));
  // (Its own stream, so the paths read later don't move the rest's numbers.)
  const later = stream(seedOf(`${day}/later`));
  const out = new Map<string, number[]>();
  const add = (path: string, h: number, n: number) => {
    if (!n || h >= upTo) return;
    const hours = out.get(path) ?? Array<number>(24).fill(0);
    hours[h] += n;
    out.set(path, hours);
  };
  const t = (Date.parse(day) - Date.parse('2026-01-01')) / 86_400_000;
  const weekend = [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay()) ? 1.35 : 1;
  const visitors = (28 + t * 0.11) * weekend * (0.85 + rnd() * 0.3) * spikeOf(day);
  const daily = day >= DAILY_FROM;
  // How hard the day's item was: the share who name it.
  const named = 0.3 + rnd() * 0.55;
  for (let h = 0; h < 24; h++) {
    const v = (visitors * HOURS[h]) / HOUR_SUM;
    const came = around(v, rnd);
    add('/', h, came);
    if (day >= REACH_FROM) {
      // Loads of the page, reloads too: what the steps are a share of.
      add('reach/page', h, came + ofThem(came, 0.15, rnd));
      // Who came: with no save on the device, or back to one after so long
      // (those who played less than 8 hours before say neither); and some
      // from their home screen.
      const fresh = ofThem(came, 0.55, rnd);
      const back = ofThem(came - fresh, 0.78, rnd);
      add('visit/new', h, fresh);
      let left = back;
      BACK.forEach(([key, share], i) => {
        const n = i === BACK.length - 1 ? left : Math.min(left, ofThem(back, share, rnd));
        add(`visit/${key}`, h, n);
        left -= n;
      });
      add('visit/app', h, ofThem(came, 0.07, rnd));
      // Those back to a save, by the week they first played: most of them lately.
      for (let i = 0; i < back; i++) add(`cohort/${isoWeek(addDays(day, -7 * Math.floor(-Math.log(1 - rnd()) / 0.45)))}`, h, 1);
      // How far a first visit got.
      const firstIn = ofThem(fresh, 0.52, rnd);
      const firstPlayed = ofThem(firstIn, 0.78, rnd);
      add('new/lobby', h, firstIn);
      add('new/played', h, firstPlayed);
      // Their save's first item: a game's, or Today's unique's alone.
      add('new/saved', h, firstPlayed + ofThem(fresh - firstIn, 0.2, rnd));
      add('new/finished', h, ofThem(firstPlayed, 0.74, rnd));
      const firstSecond = ofThem(firstPlayed, 0.4, rnd);
      add('new/games-2', h, firstSecond);
      add('new/games-5', h, ofThem(firstSecond, 0.2, rnd));
      // The start page's steps before that: most press something, fewer get as far as a room.
      const acted = ofThem(fresh, 0.8, rnd);
      const create = ofThem(acted, 0.55, rnd);
      const named = ofThem(create, 0.8, rnd);
      const daily = ofThem(acted, 0.35, rnd);
      add('new/acted', h, acted);
      add('new/create', h, create);
      add('new/host', h, named);
      add('new/room', h, ofThem(named, 0.9, rnd));
      add('new/solo', h, ofThem(acted, 0.15, rnd));
      add('new/daily', h, daily);
      add('new/practice', h, ofThem(daily, 0.4, rnd));
      add('new/identify', h, ofThem(daily, 0.3, rnd));
      // How far they got.
      const lobby = ofThem(came, 0.56, rnd);
      const played = ofThem(lobby, 0.8, rnd);
      const second = ofThem(played, 0.55, rnd);
      add('reach/lobby', h, lobby);
      add('reach/played', h, played);
      add('reach/finished', h, ofThem(played, 0.8, rnd));
      add('reach/games-2', h, second);
      add('reach/games-5', h, ofThem(second, 0.28, rnd));
      // How long they stayed, and what else they opened.
      const two = ofThem(came, 0.64, rnd);
      const ten = ofThem(two, 0.52, rnd);
      add('reach/time-2m', h, two);
      add('reach/time-10m', h, ten);
      add('reach/time-30m', h, ofThem(ten, 0.42, rnd));
      add('reach/codex', h, ofThem(came, 0.13, rnd));
      add('reach/achievements', h, ofThem(came, 0.08, rnd));
      // Every visit's start-page steps, and how soon a first visit's page was ready (most within 2 seconds).
      const pressed = ofThem(came, 0.7, later);
      const created = ofThem(pressed, 0.45, later);
      const hosted = ofThem(created, 0.8, later);
      const answered = ofThem(pressed, 0.4, later);
      add('reach/create', h, created);
      add('reach/host', h, hosted);
      add('reach/room', h, ofThem(hosted, 0.9, later));
      add('reach/solo', h, ofThem(pressed, 0.2, later));
      add('reach/daily', h, answered);
      add('reach/practice', h, ofThem(answered, 0.3, later));
      add('reach/identify', h, ofThem(answered, 0.25, later));
      add('daily/back', h, ofThem(answered, 0.45, later));
      let timed = ofThem(fresh, 0.9, later);
      for (const [mark, share] of [['2s', 0.8], ['5s', 0.6], ['10s', 0.5]] as const) {
        const n = ofThem(timed, share, later);
        add(`load/ready-${mark}`, h, n);
        timed -= n;
      }
      add('load/ready-later', h, timed);
      add('sync/paired', h, around(v * 0.006, rnd));
      const broke = rnd();
      // (A script's error by where it came from, as count.ts scriptErrorEvent has it; now and then where it couldn't tell.)
      if (broke < 0.02) add(broke < 0.006 ? 'error/chunk' : broke < 0.008 ? 'error/script' : broke < 0.014 ? 'error/script/lib/sound.ts:wake' : 'error/script/components/Codex.svelte:open', h, 1);
    }
    for (const g of GAMES) {
      const started = around(v * g.share, rnd);
      for (let i = 0; i < started; i++) {
        const oneDevice = rnd() < g.hotseat;
        const key = day >= MODES_FROM ? g.mode : `${g.mode}-${oneDevice ? 'hotseat' : 'online'}`;
        add(`play/${key}`, h, 1);
        if (day >= MODES_FROM && g.mode === 'turns' && rnd() < AT_ONE_SCREEN) add('screen/turns', h, 1);
        // Bigger parties are rarer.
        const size = g.sizes[Math.floor(rnd() ** 1.6 * g.sizes.length)];
        add(`size/${key}-${size}p`, h, 1);
        // Each device in it counts its own frames: those at one screen are one device.
        if (day >= FRAMES_FROM)
          for (let s = 0; s < (oneDevice ? 1 : size); s++) {
            const path = framesPath(day, frames);
            add(path, h, 1);
            // A visit's first game goes once more as the visit's; one drawn in software is none.
            const f = readFramesPath(path);
            if (f && f.bucket !== SOFTWARE && visits() < FIRST_OF_VISIT) add(visitEvent(f.device, { bucket: f.bucket, worst: f.worst }), h, 1);
          }
        if (rnd() >= 0.78) continue;
        add(`end/${key}`, h, 1);
        // Most runs end shallow, a few go far down.
        const depth = Math.floor(rnd() ** 2.2 * 6) * 10;
        if (g.mode === 'delve') add(`delve/depth-${depth}-${depth + 9}`, h, 1);
        if (g.mode === 'delve' && later() < 0.12) add('share/delve', h, 1);
      }
      const invites = around(started * 0.75, rnd);
      add('open/invite-link', h, invites);
      add('join/invite-link', h, invites);
      add('joined/invite-link', h, ofThem(invites, 0.9, rnd));
    }
    add('open/delve-link', h, around(v * 0.01, rnd));
    const codes = around(v * 0.03, rnd);
    add('join/code', h, codes);
    add('joined/code', h, ofThem(codes, 0.8, rnd));
    const rooms = around(v * 0.05, rnd);
    add('join/open-rooms', h, rooms);
    add('joined/open-rooms', h, ofThem(rooms, 0.94, rnd));
    if (daily) {
      const answers = around(v * 0.32, rnd);
      const right = ofThem(answers, named, rnd);
      add('daily/right', h, right);
      add('daily/wrong', h, answers - right);
    }
    const unanswered = rnd();
    if (unanswered < 0.04) {
      add('error/join-no-answer', h, 1);
      // (What the relay was doing, for most of them, as lib/relay.ts relayEvent has it; drawn from the same throw, so the rest of the day stays as it was.)
      const why = unanswered / 0.04;
      if (why < 0.7) add(why < 0.35 ? 'relay/route' : why < 0.55 ? 'relay/no-route' : why < 0.62 ? 'relay/no-login-unreached' : 'relay/no-login-limited', h, 1);
    }
    if (rnd() < 0.015) add('error/join-no-such-room', h, 1);
    if (rnd() < 0.01) add('error/host-no-connection', h, 1);
    if (rnd() < 0.006) add('error/join-version-mismatch', h, 1);
    if (rnd() < 0.03) {
      add(rnd() < 0.7 ? 'room/off-hidden' : 'room/off-seen', h, 1);
      if (rnd() < 0.8) add(`room/back-${ROOM_BACKS[Math.floor(rnd() * ROOM_BACKS.length)]}`, h, 1);
    }
  }
  return out;
}

/** Every path counted over `days`, as GoatCounter's /stats/hits would give them; the last day counted up to `lastHours`, the days before `began` not at all. */
function pathsOf(days: string[], lastHours: number, began: string | null = null): PathCount[] {
  const byPath = new Map<string, PathCount>();
  days.forEach((day, i) => {
    if (began && day <= began) return;
    for (const [path, hours] of dayCounts(day, i === days.length - 1 ? lastHours : 24)) {
      const p = byPath.get(path) ?? { path, event: path !== '/', count: 0, days: {}, hours: {} };
      const n = hours.reduce((s, v) => s + v, 0);
      p.count += n;
      p.days[day] = n;
      p.hours![day] = hours;
      byPath.set(path, p);
    }
  });
  // A path has every day of the span, as GoatCounter gives them.
  for (const p of byPath.values())
    for (const day of days) {
      p.days[day] ??= 0;
      p.hours![day] ??= Array<number>(24).fill(0);
    }
  return [...byPath.values()];
}

/** `shares` of `total` (scaled to fill it), each a whole number, largest first; with `rest`, a few unknown (GoatCounter's ''), as it lists those it couldn't place. */
function split(total: number, shares: [string, number][], rest = true): Named[] {
  const scale = (rest ? 0.97 : 1) / shares.reduce((n, [, s]) => n + s, 0);
  const named = shares.map(([name, s]) => ({ name, count: Math.round(total * s * scale) })).filter((n) => n.count > 0);
  const left = total - named.reduce((n, x) => n + x.count, 0);
  return rest && left > 0 ? [...named, { name: '', count: left }] : named;
}

const COUNTRIES: [string, number][] = [
  ['United States', 0.24],
  ['Germany', 0.15],
  ['United Kingdom', 0.08],
  ['Canada', 0.06],
  ['Poland', 0.05],
  ['Brazil', 0.05],
  ['France', 0.04],
  ['Australia', 0.04],
  ['Russia', 0.03],
  ['Netherlands', 0.03],
  ['Sweden', 0.02],
  ['Korea, Republic of', 0.02],
];
const REFS: [string, number][] = [
  ['(unknown)', 0.46],
  ['https://www.reddit.com', 0.22],
  ['https://www.google.com', 0.1],
  ['https://www.youtube.com', 0.06],
  ['https://discord.com', 0.05],
  ['https://www.twitch.tv', 0.03],
  ['https://poe2db.tw', 0.02],
  // A tagged link's visit, its referrer as it came (insights.ts sameSites puts it with the rest).
  ['www.reddit.com', 0.02],
];
/** The tags of links posted somewhere (poe2.quest/?ref=<tag>), and the share of visitors each brought. */
const CAMPAIGNS: [string, number][] = [
  ['discord', 0.045],
  ['reddit-launch', 0.021],
  ['forum-sig', 0.008],
  ['newsletter', 0.003],
];
/** A day's sites: the usual ones, and on a busy day the post behind it bringing the rest. */
function dayRefs(day: string, visitors: number): Named[] {
  const usual = visitors / spikeOf(day);
  const out = split(usual, REFS, false);
  const extra = Math.round(visitors - usual);
  return extra > 0 ? out.map((r) => (r.name === 'https://www.reddit.com' ? { ...r, count: r.count + extra } : r)) : out;
}

/** The states the query asks the made-up read for (demoStateOf); none is a site counted from long before, read in full. */
export interface DemoState {
  /** The day counting began, partway through it: the periods start the day after, and compare only where whole days fill the one before. */
  since?: string;
  /** False: nothing compared with the period before, as though it weren't counted in full. */
  compare?: boolean;
  /** GoatCounter left some of the period out. */
  incomplete?: boolean;
  /** A first load: nothing came in since a read before it (no changes). */
  first?: boolean;
  /** Joining failing far more today than usual, and the game's own scripts erring in its last two days. */
  alert?: boolean;
}

/** The state `?demo&…` asks for: `since=<day>` (or `since` alone, 20 days before `today`), `compare=0`, `incomplete`, `first`, `alert`. */
export function demoStateOf(q: URLSearchParams, today: string): DemoState {
  const since = q.get('since');
  return {
    since: since === null ? undefined : /^\d{4}-\d{2}-\d{2}$/.test(since) && since < today ? since : addDays(today, -20),
    compare: q.get('compare') === '0' ? false : undefined,
    incomplete: q.has('incomplete') || undefined,
    first: q.has('first') || undefined,
    alert: q.has('alert') || undefined,
  };
}

/** `n` more of `path` on `day`, spread over its first `hours`. */
function more(paths: PathCount[], path: string, day: string, n: number, hours: number) {
  let p = paths.find((x) => x.path === path);
  if (!p) {
    const days = Object.keys(paths[0]?.days ?? {});
    p = { path, event: true, count: 0, days: Object.fromEntries(days.map((d) => [d, 0])), hours: Object.fromEntries(days.map((d) => [d, Array<number>(24).fill(0)])) };
    paths.push(p);
  }
  if (!(day in p.days)) return;
  for (let i = 0; i < n; i++) p.hours![day][i % hours]++;
  p.days[day] += n;
  p.count += n;
}

/** A made-up read of the last `days` days, against the same many before, as Analytics' load() makes from GoatCounter's; `state`, one the query asks for. */
export function demoRead(days: number, at = new Date(), state: DemoState = {}): Read {
  const today = dayIn(ZONE, at);
  const began = state.since ?? null;
  // Where counting began inside the period, it starts the day after, as Analytics' does (model.ts countedSpan).
  const counted = began ? countedSpan(began, addDays(today, -(days - 1)), addDays(today, -(2 * days - 1)), today) : { start: addDays(today, -(days - 1)), compare: true };
  const from = counted.start;
  const compare = counted.compare && state.compare !== false;
  const fromBefore = addDays(from, -days);
  const toBefore = addDays(today, -days);
  const hoursSoFar = Math.floor((at.getTime() - midnight(ZONE, today).getTime()) / 3_600_000) + 1;
  const nowPaths = pathsOf(daysBetween(from, today), hoursSoFar, began);
  if (state.alert) {
    more(nowPaths, 'error/join-no-answer', today, 12 + 3 * hoursSoFar, hoursSoFar);
    for (const day of [addDays(today, -1), today]) more(nowPaths, 'error/script/lib/session.svelte.ts:Session.openRoom', day, 20, day === today ? hoursSoFar : 24);
  }
  const visitors = nowPaths.find((p) => p.path === '/')?.count ?? 0;
  // (Its hour so far made up whole, as the rest; a usual day is had to the minute, as on the live page.)
  const until = hoursIn(ZONE, today, at);
  const now = countsOf(nowPaths, daysBetween(from, today), ZONE, until);
  const before = countsOf(pathsOf(daysBetween(fromBefore, toBefore), hoursSoFar, began), daysBetween(fromBefore, toBefore), ZONE, until);
  // Countries are kept by the day: compared over whole days alone, the period's to yesterday and as many before (read.ts countriesWhole).
  const wholeDays = (perDay: number[]) => perDay.slice(0, -1).reduce((n, v) => n + v, 0);
  return {
    v: READ_V,
    span: days,
    from,
    to: today,
    fromBefore,
    toBefore,
    zone: ZONE,
    now,
    before,
    systems: split(visitors, [
      ['Windows', 0.52],
      ['Android', 0.17],
      ['iOS', 0.13],
      ['macOS', 0.08],
      ['Linux', 0.07],
      ['Chrome OS', 0.01],
    ]),
    countries: split(visitors, COUNTRIES),
    refs: sameSites(split(visitors, REFS, false)),
    // A few links tagged with where they were posted.
    campaigns: CAMPAIGNS.map(([name, share]) => ({ name, count: Math.round(visitors * share) })).filter((c) => c.count > 0),
    // (Read only where the period before is compared, as Analytics' are.)
    countriesBefore: compare ? split(wholeDays(before.visitors.perDay), COUNTRIES.map(([name, share]) => [name, name === 'Brazil' ? 0.015 : share])) : [],
    countriesWhole: compare ? split(wholeDays(now.visitors.perDay), COUNTRIES) : [],
    refsBefore: compare ? sameSites(split(before.visitors.total, REFS.map(([name, share]) => [name, name === 'https://www.youtube.com' ? 0.14 : share]), false)) : [],
    spikeRefs: Object.fromEntries(spikesOf(now.days, now.visitors.perDay).map((sp) => [sp.day, sameSites(dayRefs(sp.day, sp.value))])),
    at: at.getTime(),
    complete: !state.incomplete,
    // (Made up as though counted from long before the longest period, unless the query says when.)
    compare,
    began,
  };
}

/** A made-up read as an update would find it: with what the hour before it brought in (none on a first load). */
export function demoUpdate(days: number, at = new Date(), state: DemoState = {}): Read {
  const now = demoRead(days, at, state);
  return { ...now, changes: state.first ? null : keptChanges(demoRead(days, new Date(at.getTime() - 3_600_000), state), now) };
}

/** How each country and system plays, against everyone: more of one mode, fewer answers, more joins that fail. */
const TILTS: Record<string, Partial<Record<Group | 'success', number>>> = {
  'United States': { race: 1.3, turns: 0.8, daily: 0.9 },
  Germany: { delve: 1.7, race: 0.8, daily: 1.25, back: 1.35, new: 0.8 },
  'United Kingdom': { turns: 1.3 },
  Poland: { delve: 1.4, join: 1.3 },
  Brazil: { turns: 1.5, daily: 0.6, success: 0.8, failed: 3, played: 0.75, back: 0.6, new: 1.2 },
  France: { race: 0.6, daily: 1.4 },
  Russia: { race: 1.4, success: 0.85, failed: 1.6 },
  'Korea, Republic of': { race: 1.7, daily: 1.5, played: 1.3 },
  Windows: { app: 0.3 },
  Android: { daily: 1.5, race: 0.7, success: 0.9, failed: 1.3, app: 3.2, back: 1.25, new: 0.85 },
  iOS: { daily: 1.6, race: 0.6, delve: 1.2, app: 2.6 },
  Linux: { delve: 1.4, join: 1.4 },
  macOS: { turns: 1.3 },
};

/** Made-up player groups (slices.ts) for a made-up read: its totals spread over its countries and systems, each leaning its own way. */
export function demoSlices(read: Read): Slices {
  const c = read.now;
  const played = new Map(modesOf(c.games.rows).map((m) => [m.mode, m.started]));
  const sum = (vs: number[]) => vs.reduce((a, b) => a + b, 0);
  const total: Record<Group, number> = {
    visit: c.visitors.total,
    loads: stepsOf(c).visitors,
    asked: stepsOf(c).askedVisitors,
    new: sum(c.visits.new),
    back: RETURNS.reduce((n, r) => n + sum(c.visits[r]), 0),
    app: sum(c.visits.app),
    played: stepsOf(c).played,
    turns: played.get('turns') ?? 0,
    race: played.get('race') ?? 0,
    delve: played.get('delve') ?? 0,
    daily: c.daily.right + c.daily.wrong,
    join: c.joins.reduce((n, j) => n + j.tried, 0),
    joined: c.joins.reduce((n, j) => n + j.joined, 0),
    failed: c.failures.reduce((n, f) => n + (f.script ? 0 : f.count), 0),
  };
  const spread = (list: Named[]): Partial<Record<Group, Named[]>> => {
    const all = list.reduce((n, x) => n + x.count, 0) || 1;
    const out: Partial<Record<Group, Named[]>> = {};
    for (const { group } of GROUPS) {
      if (group === 'visit') {
        out.visit = list;
        continue;
      }
      if (group === 'joined') continue;
      const weight = list.map((x) => (x.count / all) * (TILTS[x.name]?.[group] ?? 1));
      const sum = weight.reduce((a, b) => a + b, 0) || 1;
      out[group] = list.map((x, i) => ({ name: x.name, count: Math.round((total[group] * weight[i]) / sum) })).filter((x) => x.count > 0);
    }
    const success = total.join ? total.joined / total.join : 0;
    out.joined = (out.join ?? []).map((x) => ({ name: x.name, count: Math.round(x.count * Math.min(1, success * (TILTS[x.name]?.success ?? 1))) })).filter((x) => x.count > 0);
    return out;
  };
  /** Each ten depths' runs spread like Delve's games, the made-up Germans (and Linux) going deeper. */
  const depths = (list: Named[]) => {
    const all = list.reduce((n, x) => n + x.count, 0) || 1;
    const deep = new Set(['Germany', 'Linux']);
    return Object.fromEntries(
      c.delve.ranges
        .filter((r) => r.count > 0)
        .map((r) => {
          const weight = list.map((x) => (x.count / all) * (TILTS[x.name]?.delve ?? 1) * (deep.has(x.name) ? 1 + r.from / 25 : 1));
          const sum = weight.reduce((a, b) => a + b, 0) || 1;
          return [r.from, list.map((x, i) => ({ name: x.name, count: Math.round((r.count * weight[i]) / sum) })).filter((x) => x.count > 0)];
        }),
    );
  };
  return {
    v: 4,
    span: read.span,
    from: read.from,
    at: read.at,
    locations: spread(read.countries),
    systems: spread(read.systems),
    depths: { locations: depths(read.countries), systems: depths(read.systems) },
  };
}

/** Delve's bands the made-up runs reach (lib/itemTally.ts BANDS has twenty), each a little less answered than the one before. */
const TALLY_BANDS = 14;
/** The other contexts, and how many answers each item has in them against Delve alone's first band. */
const TALLY_OTHERS: [ctx: string, weight: number][] = [
  ['t-cruel', 0.5],
  ['t-merciless', 0.35],
  ['t-eternal', 0.2],
  ['t-custom', 0.08],
  ['r-cruel', 0.7],
  ['r-merciless', 0.5],
  ['r-eternal', 0.25],
  ['r-custom', 0.1],
  ['practice', 0.9],
];
/** Ids no item has, as those of items removed from the quiz since the tally began. */
const RETIRED_IDS = ['0badc0ffee00', 'deadbeef1234'];

/**
 * A made-up item tally (signal/worker.js Tally's rows) over `ids`, the ids
 * items.json has: each item a knowledge of its own, its misses rising with
 * the depth band and in art questions, and on first meetings; one in twenty
 * never asked, six hardly anyone knows, five hardly asked, and two since
 * removed from the quiz. The same rows every time.
 */
export function demoTally(ids: readonly string[]): TallyRow[] {
  const rnd = stream(seedOf('tally'));
  const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
  const rows: TallyRow[] = [];
  const add = (item: string, form: 'n' | 'a', ctx: string, first: 0 | 1, n: number, miss: number) => {
    if (n <= 0) return;
    const w = ofThem(n, miss, rnd);
    rows.push({ v: 1, item, form, ctx, first, r: n - w, w });
  };
  const asked = ids.filter(() => rnd() > 0.05);
  asked.forEach((item, i) => {
    // How well players know it: most fairly well, a long tail less.
    const normal = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    const obscure = i % 80 === 7;
    const known = obscure ? -1.6 : 1.4 + 0.8 * normal;
    const few = i % 97 === 11;
    // How often it comes up: some items more than others.
    const often = few ? 0.04 : 0.6 + rnd();
    for (const form of ['n', 'a'] as const) {
      // Finding the art for a name is a little harder.
      const k = known - (form === 'a' ? 0.35 : 0);
      for (const first of [0, 1] as const) {
        // Once met, it's known better.
        const kk = k - (first ? 0.7 : 0);
        const share = first ? 0.35 : 1;
        for (let b = 1; b <= TALLY_BANDS; b++) {
          const n = around(14 * often * share * 0.82 ** (b - 1), rnd);
          // Deeper bands deal harder questions: each missed more.
          add(item, form, `d${b}`, first, n, sigmoid(-(kk - 0.22 * (b - 1))));
          if (b <= 8) add(item, form, `g${b}`, first, around(5 * often * share * 0.78 ** (b - 1), rnd), sigmoid(-(kk + 0.3 - 0.2 * (b - 1))));
        }
        for (const [ctx, weight] of TALLY_OTHERS) add(item, form, ctx, first, around(14 * often * share * weight, rnd), sigmoid(-(kk + (ctx.endsWith('cruel') ? 0.4 : ctx.endsWith('eternal') ? -0.5 : 0))));
      }
    }
    // Today's unique asks one item a day.
    if (i % 17 === 3) add(item, 'n', 'daily', rnd() < 0.5 ? 1 : 0, around(60, rnd), sigmoid(-known));
  });
  // The removed items': a few sums each, from before they went.
  for (const item of RETIRED_IDS) for (const ctx of ['d1', 'practice', 't-cruel']) add(item, 'n', ctx, 1, 1 + Math.floor(rnd() * 3), 0.5);
  return rows;
}

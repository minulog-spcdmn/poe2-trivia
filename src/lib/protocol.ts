// Messages between host and guests, and strict checks for everything that
// arrives from the other side. Anything that doesn't match is dropped and the
// sender disconnected: a real client never sends malformed messages.

import { answerMs, type Action, type GameState } from './game.ts';
import { STAMP, parseCursorAt, parseCursorBatch, type CursorAt, type CursorEntry } from './cursors.ts';
import type { Presence, Standing } from './presence.ts';
import { parseKey, parseSealed, type KeyMsg, type SealedMsg } from './seal.ts';
import { isChallenge, isOwnerProof, type OwnerProof } from './ownerKey.ts';
import { isPlayerClass, type PlayerClass } from './classSigils.ts';
import { cleanAuraMask, isWornAura, type AuraKind } from './auraKinds.ts';
import { isChoosableHue } from './palette.ts';
import { cleanSeen } from './delveStart.ts';
import { isFossilMask } from './fossils.ts';
import type { Place } from './prepArt.ts';

/**
 * Bumped whenever a host and a guest on different versions would misread
 * each other. What each version changed, newest first:
 * - 40: patch 1.0.1's uniques (Goldshaper, Gatecrasher, Zalatl's Ire, Anoint
 *   in Blood), which the games lean to as 39's: a page from before can't
 *   name them.
 * - 39: Echo of Kalandra, a 1.0 unique added after the release, which the
 *   games lean to with 1.0's (releases.ts newBoost): a page from before
 *   can't name it.
 * - 38: a dry spell lifts Delve's aura deal (auraDeal.ts dryBoost): the
 *   hello says the run of Delve runs the guest's player ended with no aura
 *   found (dry), for the host's deal. Optional: a build without it reads
 *   none, and its player's spell would go unlifted.
 * - 37: joins 35 (release/1.0's) and 36 (main's): both read.
 * - 36: PoE2 1.0's items (new, four renamed), which the games lean to
 *   (releases.ts newBoost), and 20 older lineage gems the refresh had missed,
 *   one item gone: a page from before can't name the new ones. (35 skipped:
 *   the branch release/1.0 has it for its fossils, so two builds never send
 *   one number meaning two things; that branch takes one above this.)
 * - 35: Delve's fossils (fossils.ts): an offer may hold one of a tier on
 *   a card (Delve fossil), its question carries the tier (Question fossil)
 *   and a right answer gives each taker one drawn then (Reveal fossil,
 *   Delve fossils); a question blasted away says its tier (Blast was
 *   fossil); the hello says which fossils the guest holds (fossils), for
 *   the host's deal. The hello says which player aura the guest wears
 *   (aura, lib/auraStore.ts), and an aura action changes it, as a sigil's.
 *   Delve's auras (auraDeal.ts): an offer may hold one on a card (Delve
 *   aura), its question carries it (Question aura) and a right answer
 *   gives it (Reveal aura, Delve auras); a question blasted away says it
 *   (Blast was aura); the hello says which auras the guest owns (auras, a
 *   mask) and their Slayer best (slayer), for the host's deal. Take turns'
 *   auras (auraDeal.ts, online at Merciless or Eternal): its card (GameState
 *   turnAuras), and the hello says Divinity's streak the guest's device
 *   carries across those games (divine). What the deal goes by (Delve
 *   auraFacts, Take turns' turnAuras lead) is the host's alone. All
 *   optional: a build without them reads none.
 * - 34: the owner (seated under the held name, GameState owner) can close
 *   the room (close), everyone told so (closed's owner); the owner comes in
 *   past a lock, a kick and a full room.
 * - 32: a question's pictures come down an art lane of their own
 *   (artLane.ts), the hello saying the guest opened it (lane); a question
 *   waits for its clock in every mode, as Delve's did (no deadline nor
 *   clockAt until the host's clock action, no labels, prompt or groups for
 *   guests till then); its pictures go out sealed as soon as they are ready
 *   (sealed), their key on the main channel as it starts (key), the hello
 *   saying the guest can open them (seal).
 * - 31: only the owner key's signature plays under the held name (hello and
 *   GameState owner, a listing's owner).
 * - 30: joins two lines from 27 (one numbered 28 and 29, the other 28): an
 *   Azurite Vein's lamp is its strike 1's whole clock, never fed, its strikes
 *   asked from 20, 30 and 40 depths further down; a Vein is dug a strike at a
 *   time on one lamp, its wards in hand until the way out (WAY_OUT) and
 *   buried by a cave-in; players say whether their game is on screen and in
 *   use (presence), the host tells the lobby how each stands (standing); a
 *   veiled picture goes out whole with which patch each pixel falls in, its
 *   patches only named as they uncover.
 * - 27: in Delve only a question cleared goes a depth deeper; a miss or a
 *   time-out is followed by another question at the same depth.
 * - 26: an Azurite Vein always gives a whole ward (no shards, no fast
 *   window); the Vein comes from shown depth 25 and the Flare Cache from 40,
 *   each certain on its first depth.
 * - 25: the Delve rules are ruleset 2, twins kept apart down to their depth
 *   (game.ts TWINS).
 * - 33: a pointer's places go with when each was sent (cursor's ms, the
 *   stamp at the end of a batch's entry), and are drawn by it; and with
 *   the anchors beside it (cursors.ts BESIDE).
 * - 24: a pointer goes with the anchors round its own, and many more parts
 *   of the screen are anchors (cursors.ts).
 * - 23: Delve together counts the team's streak (depths cleared in a row
 *   with nobody missing), which every screen's verdict burns with.
 * - 22: a new zone's cards are dealt as the plunge into it lands (dealAt),
 *   every screen holding them and their votes till then.
 * - 21: players send their pointers (cursor, cursors).
 * - 20: pictures go out at each item's own artScale (4 up to 2 x 2 cells, 2
 *   above), an option's picture with its size in art pixels.
 * - 19: a guest can choose to watch rather than play (the watch action).
 * - 18: pictures go out at ART_SCALE pixels per art pixel (the upscaled art).
 * - 17: a blasted question remembers the wrong answers given to it, so every
 *   screen logs what they cost (Blast.was.struck).
 * - 16: a flare gives six seconds and a Flare Cache two thirds of the clock,
 *   never under four (worked out on every screen).
 * - 15: dynamite goes off right at 0, its fuse burning over the last seconds.
 * - 14: dynamite lit at 0 (Question.fuse); 13: a question blasted away (the
 *   blast action); 12: the frozen Delve rules; 11: the co-op vote and revive.
 */
export const PROTOCOL_VERSION = 40;

/** What hosts before version 10 tell a guest on another version, whichever side is out of date. */
export const LEGACY_VERSION_TEXT = 'Your game version is out of date. Please reload the page.';

const GUEST_BEHIND = 'Your game is out of date. Reload the page to join.';
const HOST_BEHIND = "The host’s game is out of date. Ask them to reload the page.";
/** HOST_BEHIND as hosts before the curly apostrophe (and before the `version` flag) still word it. */
const HOST_BEHIND_STRAIGHT = HOST_BEHIND.replace('’', "'");

/** Why a guest on protocol `v` can't join this host, or null when it can. */
export function versionProblem(v: number): string | null {
  if (v === PROTOCOL_VERSION) return null;
  return v < PROTOCOL_VERSION ? GUEST_BEHIND : HOST_BEHIND;
}

/**
 * Whether a host's refusal is about the versions, not the room (full, locked,
 * a name): flagged so (`version`), or, from a host older than the flag, in
 * the words it used (versionProblem's then, or LEGACY_VERSION_TEXT).
 */
export const isVersionRefusal = (msg: { message: string; version?: true }) =>
  msg.version === true || msg.message === GUEST_BEHIND || msg.message === HOST_BEHIND || msg.message === HOST_BEHIND_STRAIGHT || msg.message === LEGACY_VERSION_TEXT;

/** The refusal a guest shows: an older host can't say which side is behind, so the guest says it for them. */
export function versionRefusal(message: string): string {
  return message === LEGACY_VERSION_TEXT ? 'You and the host are on different versions of the game. Whoever loaded the page earlier should reload.' : message;
}

/** Guest → host. */
export type ClientMsg =
  /**
   * `tab`: random per page load, so the host can tell another tab from this one reconnecting.
   * `watch`: the guest would rather watch than play (see the watch action).
   * `lane`: it opened its end of the art lane (artLane.ts), so the pictures may come down that.
   * `seal`: it can open sealed pictures (seal.ts, WebCrypto); the host lets in nobody who can't.
   * `owner`: the owner key's signature over the host's challenge (hi), to play under the held name (ownerKey.ts joinProof).
   * `lines`: the Delve start lines its device has shown, most recent first (delveStartSeen.ts), for the host's pick of a run's line.
   * `fossils`: the Delve fossils its device holds, as a mask (fossils.ts fossilMask), for the host's deal.
   * `auras`: the player auras its device owns, as a mask (auraKinds.ts auraMask), and `slayer` the deepest of its
   * last Delve runs (delveRecord.ts recentBest, the engine's depth), for the host's aura deal (auraDeal.ts);
   * `divine` Divinity's streak its device carries across counted Take turns games (auraStore.ts loadAuraStreak).
   */
  | { t: 'hello'; secret: string; name: string; v: number; tab?: string; watch?: boolean; lane?: boolean; seal?: boolean; owner?: OwnerProof; sigil?: PlayerClass; aura?: AuraKind; colour?: number; lines?: number[]; fossils?: number; auras?: number; slayer?: number; divine?: number; dry?: number }
  | { t: 'action'; action: Action }
  | { t: 'pong'; n: number }
  /** Where this player's pointer is (cursors.ts), or null when it left the page; when it was sent, on its clock (cursors.ts STAMP). */
  | { t: 'cursor'; at: CursorAt | null; ms?: number }
  /** Whether this player's game is on screen and in use (presence.ts), sent when it changes. */
  | { t: 'presence'; p: Presence }
  /** The owner closes the room for everyone; the host heeds it only from the seat GameState owner names. */
  | { t: 'close' };

/** Host → guest. Media carries question art as image bytes. */
export type HostMsg =
  /** As a link opens: a challenge for a hello under the held name to be signed over (ownerKey.ts joinProof). */
  | { t: 'hi'; c: string }
  | { t: 'welcome'; playerId: string }
  /** `now`: when the host sent it, by its clock; `base`, its clock less its steady one then, which moves only when its clock is set (hostClock.ts). */
  | { t: 'state'; state: GameState; now: number; base?: number }
  /**
   * `askedAt`: an answer to that question was turned down, so it may be
   * given again. A guest that doesn't know the field just shows the message.
   */
  /** `version`: turned away for the versions (isVersionRefusal). */
  | { t: 'error'; message: string; askedAt?: number; version?: true }
  | { t: 'kicked' }
  /** The room is closed; `owner`: by the owner (the close message), not by the host. */
  | { t: 'closed'; owner?: true }
  /** The same player connected again (another tab): this connection is dropped. */
  | { t: 'replaced' }
  /** Not now (too many joins): this connection is dropped, try again in a moment. */
  | { t: 'busy'; message: string }
  | { t: 'ping'; n: number }
  /** Other players' pointers that moved since the last batch (cursors.ts). */
  | { t: 'cursors'; c: CursorEntry[] }
  /** Lobby: how each player who isn't simply ready stands (presence.ts), by id; sent when it changes. */
  | { t: 'standing'; s: Record<string, Standing> }
  /**
   * A question's picture, sealed (seal.ts): sent as soon as it's ready, on the
   * art lane like the plain ones; nothing in it can be read until its key comes.
   */
  | SealedMsg
  /** The key to a question's sealed pictures, on the main channel to everyone as its clock starts, before the state that starts it. */
  | KeyMsg
  | MediaMsg;

/**
 * A picture's `place`: where the item's own art lies in it (prepArt.ts
 * Place), for the original art to take over there at the reveal. Hosts
 * before it send none, and their guests' pictures go on as they did.
 */
export type MediaMsg =
  | { t: 'art'; qid: number; w: number; h: number; place?: Place; data: ArrayBuffer }
  /**
   * A veiled picture, whole (`data`), with which patch each of its art pixels
   * falls in (`labels`: patches.ts packLabels). `tile`: a veiled "find the
   * art" picture (Delve), by option; missing for the art of a name question.
   */
  | { t: 'veil'; qid: number; tile?: number; w: number; h: number; burn: number; count: number; box: [number, number, number, number]; place?: Place; data: ArrayBuffer; labels: ArrayBuffer }
  /** Patch `i` of the veiled picture (its index in the cut) is uncovered. */
  | { t: 'patch'; qid: number; tile?: number; i: number }
  /** `w`, `h`: its size in art pixels (the picture is finer, by the item's artScale). */
  | { t: 'option'; qid: number; index: number; w: number; h: number; place?: Place; data: ArrayBuffer };

const MEDIA = new Set(['art', 'veil', 'patch', 'option']);
/** A question's pictures and their patches: what the art lane carries (artLane.ts). */
export const isMedia = (msg: HostMsg): msg is MediaMsg => MEDIA.has(msg.t);

/** A veiled picture's labels: (patch, length) pairs of 16-bit numbers, a run per patch per row or so. */
const MAX_LABEL_BYTES = 4 * 262144;

/** Roughly how big a decoded message is; guests never need more than this. */
const MAX_CLIENT_MSG_CHARS = 2000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
/** A picture's place for its item (MediaMsg), if it has one: four numbers within it, the size not nothing. */
const placeOk = (v: unknown) =>
  v === undefined ||
  (Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number' && n >= 0 && n <= 4096) && v[2] > 0 && v[3] > 0);
const SECRET = /^[A-Za-z0-9_-]{20,64}$/;
const TAB = /^[A-Za-z0-9_-]{8,64}$/;

/** Validates a message from a guest. Returns a clean copy, or null if it's bogus. */
export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (!isObj(raw)) return null;
  try {
    if (JSON.stringify(raw).length > MAX_CLIENT_MSG_CHARS) return null;
  } catch {
    return null;
  }
  switch (raw.t) {
    case 'hello':
      if (!isStr(raw.secret, 64) || !SECRET.test(raw.secret) || !isStr(raw.name, 200) || !isInt(raw.v, 0, 1e6))
        return null;
      if (raw.tab !== undefined && !(isStr(raw.tab, 64) && TAB.test(raw.tab))) return null;
      if (raw.watch !== undefined && typeof raw.watch !== 'boolean') return null;
      if (raw.lane !== undefined && typeof raw.lane !== 'boolean') return null;
      if (raw.seal !== undefined && typeof raw.seal !== 'boolean') return null;
      if (raw.owner !== undefined && !isOwnerProof(raw.owner)) return null;
      return {
        t: 'hello',
        secret: raw.secret,
        name: raw.name,
        v: raw.v,
        ...(raw.tab !== undefined ? { tab: raw.tab } : {}),
        ...(raw.watch ? { watch: true } : {}),
        ...(raw.lane ? { lane: true } : {}),
        ...(raw.seal ? { seal: true } : {}),
        ...(raw.owner !== undefined ? { owner: raw.owner } : {}),
        // (One this build doesn't know, a newer one's, is left out: they come in without it.)
        ...(isPlayerClass(raw.sigil) ? { sigil: raw.sigil } : {}),
        // (Likewise an aura it doesn't know, or has benched.)
        ...(isWornAura(raw.aura) ? { aura: raw.aura } : {}),
        ...(isChoosableHue(raw.colour) ? { colour: raw.colour } : {}),
        // Lines this build's pool doesn't have (a newer one's) are left out the same way.
        ...(Array.isArray(raw.lines) ? { lines: cleanSeen(raw.lines) } : {}),
        // (One naming fossils this build doesn't know, a newer one's, comes in as holding none.)
        ...(isFossilMask(raw.fossils) ? { fossils: raw.fossils } : {}),
        // The auras its device owns, those this build knows (a newer one's further ones left out), and its Slayer best (the engine's depth).
        ...(cleanAuraMask(raw.auras) !== null ? { auras: cleanAuraMask(raw.auras)! } : {}),
        ...(isInt(raw.slayer, 1, 999) ? { slayer: raw.slayer } : {}),
        // Divinity's streak its device carries across counted Take turns games (auraStore.ts loadAuraStreak).
        ...(isInt(raw.divine, 0, 1_000_000) ? { divine: raw.divine } : {}),
        // The dry spell its player is on in Delve (auraStore.ts loadAuraDry; auraDeal.ts dryBoost).
        ...(isInt(raw.dry, 0, 1_000_000) ? { dry: raw.dry } : {}),
      };
    case 'pong':
      return isInt(raw.n, 0, Number.MAX_SAFE_INTEGER) ? { t: 'pong', n: raw.n } : null;
    case 'cursor': {
      const at = parseCursorAt(raw.at);
      if (at === undefined || (raw.ms !== undefined && !isInt(raw.ms, 0, STAMP - 1))) return null;
      return raw.ms === undefined ? { t: 'cursor', at } : { t: 'cursor', at, ms: raw.ms };
    }
    case 'close':
      return { t: 'close' };
    case 'presence':
      return raw.p === 'here' || raw.p === 'idle' || raw.p === 'away' ? { t: 'presence', p: raw.p } : null;
    case 'action': {
      const a = raw.action;
      if (!isObj(a)) return null;
      // Guests may only play; everything else is the host's job.
      switch (a.type) {
        case 'pick':
          return isStr(a.category, 80) ? { t: 'action', action: { type: 'pick', category: a.category } } : null;
        case 'answer': {
          const index = a.index === null ? null : isInt(a.index, 0, 16) ? a.index : undefined;
          const askedAt = a.askedAt === undefined ? undefined : isInt(a.askedAt, 0, Number.MAX_SAFE_INTEGER) ? a.askedAt : NaN;
          if (index === undefined || Number.isNaN(askedAt)) return null;
          // Its time on the guest's device, for the end screen: dropped if it isn't one (game.ts answerMs).
          const ms = answerMs(a.ms);
          return { t: 'action', action: { type: 'answer', index, askedAt, ...(ms !== undefined ? { ms } : {}) } };
        }
        case 'next':
          return { t: 'action', action: { type: 'next' } };
        // Delve co-op: a vote for a card, and a life given to a teammate (the host checks both against the run).
        case 'vote':
          return isStr(a.category, 80) && a.category.length > 0 ? { t: 'action', action: { type: 'vote', category: a.category } } : null;
        case 'revive':
          return isStr(a.target, 64) && a.target.length > 0 ? { t: 'action', action: { type: 'revive', target: a.target } } : null;
        // Delve: a stick of dynamite blasts the question asked at `askedAt` away (the host checks it against the run).
        case 'blast':
          return isInt(a.askedAt, 0, Number.MAX_SAFE_INTEGER) ? { t: 'action', action: { type: 'blast', askedAt: a.askedAt } } : null;
        // Watch rather than play (or take a seat again): only ever the sender's own choice.
        case 'watch':
          return typeof a.watch === 'boolean' ? { t: 'action', action: { type: 'watch', watch: a.watch } } : null;
        // The class sigil they wear now: only ever the sender's own (one this build doesn't know counts as none).
        case 'sigil':
          return { t: 'action', action: isPlayerClass(a.sigil) ? { type: 'sigil', sigil: a.sigil } : { type: 'sigil' } };
        // The aura they wear now, likewise (one this build doesn't know, or has benched, counts as none).
        case 'aura':
          return { t: 'action', action: isWornAura(a.aura) ? { type: 'aura', aura: a.aura } : { type: 'aura' } };
        // The colour they'd like now: only ever the sender's own (ruby, or one out of range, counts as none).
        case 'colour':
          return { t: 'action', action: isChoosableHue(a.colour) ? { type: 'colour', colour: a.colour } : { type: 'colour' } };
        default:
          return null;
      }
    }
    default:
      return null;
  }
}

/** Light shape check of what the host sends (a broken host shouldn't crash us). */
export function parseHostMsg(raw: unknown): HostMsg | null {
  if (!isObj(raw) || typeof raw.t !== 'string') return null;
  const bin = (v: unknown) => v instanceof ArrayBuffer || ArrayBuffer.isView(v);
  const byteLength = (v: unknown) => (v as ArrayBuffer | ArrayBufferView).byteLength;
  const qid = isInt(raw.qid, 0, Number.MAX_SAFE_INTEGER);
  const tile = raw.tile === undefined || isInt(raw.tile, 0, 16);
  switch (raw.t) {
    case 'hi':
      return isChallenge(raw.c) ? { t: 'hi', c: raw.c } : null;
    case 'welcome':
      return isStr(raw.playerId, 64) ? (raw as HostMsg) : null;
    case 'state': {
      const s = raw.state;
      return isObj(s) && Array.isArray(s.players) && isObj(s.settings) && Number.isFinite(raw.now) && (raw.base === undefined || Number.isFinite(raw.base))
        ? (raw as HostMsg)
        : null;
    }
    case 'error':
      return isStr(raw.message, 300) && (raw.askedAt === undefined || isInt(raw.askedAt, 0, Number.MAX_SAFE_INTEGER)) && (raw.version === undefined || raw.version === true)
        ? (raw as HostMsg)
        : null;
    case 'busy':
      return isStr(raw.message, 300) ? (raw as HostMsg) : null;
    case 'closed':
      return raw.owner === true ? { t: 'closed', owner: true } : { t: 'closed' };
    case 'kicked':
    case 'replaced':
      return raw as HostMsg;
    case 'ping':
      return isInt(raw.n, 0, Number.MAX_SAFE_INTEGER) ? (raw as HostMsg) : null;
    case 'cursors': {
      const c = parseCursorBatch(raw.c);
      return c ? { t: 'cursors', c } : null;
    }
    case 'standing': {
      if (!isObj(raw.s)) return null;
      const s: Record<string, Standing> = Object.create(null);
      const entries = Object.entries(raw.s);
      if (entries.length > 64) return null;
      for (const [id, v] of entries) {
        if (id.length > 64 || (v !== 'away' && v !== 'idle' && v !== 'slow')) return null;
        s[id] = v;
      }
      return { t: 'standing', s };
    }
    case 'art':
      return qid && bin(raw.data) && isInt(raw.w, 1, 4096) && isInt(raw.h, 1, 4096) && placeOk(raw.place) ? (raw as HostMsg) : null;
    case 'veil':
      return qid && tile && isInt(raw.w, 1, 4096) && isInt(raw.h, 1, 4096) && isInt(raw.burn, 0, 120000) &&
        isInt(raw.count, 0, 256) && Array.isArray(raw.box) && raw.box.length === 4 &&
        raw.box.every((v) => isInt(v, 0, 4096)) && placeOk(raw.place) && bin(raw.data) && bin(raw.labels) &&
        byteLength(raw.labels) % 4 === 0 && byteLength(raw.labels) <= MAX_LABEL_BYTES
        ? (raw as HostMsg)
        : null;
    case 'patch':
      return qid && tile && isInt(raw.i, 0, 254) ? (raw as HostMsg) : null;
    case 'option':
      return qid && bin(raw.data) && isInt(raw.index, 0, 16) && isInt(raw.w, 1, 4096) && isInt(raw.h, 1, 4096) && placeOk(raw.place) ? (raw as HostMsg) : null;
    // What's inside is checked as it opens (it goes through here again then).
    case 'sealed':
      return parseSealed(raw);
    case 'key':
      return parseKey(raw);
    default:
      return null;
  }
}

/** Per-connection message budget: short bursts are fine, floods are not. */
export class RateLimit {
  private tokens: number;
  private last: number;
  private perSecond: number;
  private burst: number;
  private now: () => number;
  strikes = 0;

  constructor(perSecond = 10, burst = 20, now: () => number = Date.now) {
    this.perSecond = perSecond;
    this.burst = burst;
    this.tokens = burst;
    this.now = now;
    this.last = now();
  }

  /** Spends `cost` tokens (e.g. bytes), or counts a strike when there aren't enough. */
  take(cost = 1): boolean {
    const now = this.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.tokens >= cost) {
      this.tokens -= cost;
      return true;
    }
    this.strikes++;
    return false;
  }

  /** Gives back tokens taken for something that didn't happen after all. */
  refund(cost = 1) {
    this.tokens = Math.min(this.burst, this.tokens + cost);
  }
}

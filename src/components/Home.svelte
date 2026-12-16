<script lang="ts">
  import { flushSync, onDestroy, tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { fade, fly } from '../lib/transitions';
  import { MAX_NAME, NAMELESS, cleanName, isHeldName, nameRefusal, nameUsable, unlockHeldName } from '../lib/names';
  import { onOwnerKey, ownerUnlocked } from '../lib/ownerKey';
  import { pressed, refuseName } from '../lib/nameField';
  import { calm, motion } from '../lib/motion.svelte';
  import { toasts } from '../lib/toasts.svelte';
  import { engine, session, savedName, saveName, NAME_KEY, CODE_LENGTH } from '../lib/session.svelte';
  import { refuse } from '../lib/fx/moments';
  import { sfx } from '../lib/sound';
  import { openCodex, codexRoute } from '../lib/codexRoute.svelte';
  import { openSettings, settingsRoute } from '../lib/settingsRoute.svelte';
  import { typing } from '../lib/keybinds.svelte';
  import { DELVE_LINK_PARAM } from '../lib/delveShare';
  import { wantDelveBackdrop } from '../lib/backdrop';
  import { BETA, LOCAL } from '../lib/channel';
  import { CODEX_NAMES, DELVE_RECORD_KEY, deepestShown, loadRecords } from '../lib/delveRecord';
  import { onStoredElsewhere, storeKey } from '../lib/storage';
  import { STARTED_KEY, hasStarted } from '../lib/started';
  import { isMadeName } from '../lib/madeName';
  import { shownDepth } from '../lib/delve';
  import { ENTRIES, codexLine, codexLines, cursorKey, lastEntry, rememberEntry, type Entry, type NewItems } from '../lib/startMenu';
  import { releaseNote } from '../lib/releases';
  import { clock } from '../lib/clock';
  import { countdown } from '../lib/launch';
  import GameTitle from './GameTitle.svelte';
  import Connecting from './Connecting.svelte';
  import DailyUnique from './DailyUnique.svelte';
  import InviteRoom from './InviteRoom.svelte';
  import MenuCursor from './MenuCursor.svelte';
  import OpenRooms from './OpenRooms.svelte';
  import DrawnMark from './DrawnMark.svelte';
  import SiteFooter from './SiteFooter.svelte';
  import { probeRoom, type RoomInfo } from '../lib/rooms';
  import { warmPlate } from '../lib/plateStore.svelte';
  import { circleAtPlace } from '../lib/circlePlaces';
  import { cameFromThisSite, countArrival, countStep, type JoinVia } from '../lib/count';
  import { withoutInvite } from '../lib/inviteAddress';
  import { holdReload } from '../lib/staleRows';

  /** Keeps a room code's letters and digits, uppercased, up to its length. */
  const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);

  const params = new URLSearchParams(location.search);
  /** An invite link's room (?room=CODE): the start page shows it until it is joined or left. */
  const linked = cleanCode(params.get('room') ?? '');
  let invite = $state(linked);
  /** How a join of the room in the address started: an invite link, or a room tapped in the Open rooms list whose newer host it reloaded into (count.ts cameFromThisSite). */
  const inviteVia: JoinVia = cameFromThisSite ? 'open-rooms' : 'invite-link';
  // (Not counted on coming from this site, the Open rooms case: countArrival leaves that out.)
  if (linked) countArrival('open/invite-link');
  /** Whether this device holds the owner key (ownerKey.ts): taken again whenever it may have changed (?owner below, another tab, a paired device). */
  let ownerKey = $state(ownerUnlocked());
  onDestroy(onOwnerKey(() => (ownerKey = ownerUnlocked())));
  if (params.has('owner')) {
    void unlockHeldName(params.get('owner') ?? '');
    // Out of the address bar and history either way; other params stay.
    const url = new URL(location.href);
    url.searchParams.delete('owner');
    history.replaceState(history.state, '', url);
  }

  /**
   * Beta and dev server only: ?room=CODE&first shows an invite as a first
   * visit sees it, to test it with a name saved; for this visit the saved
   * name is set aside (nothing saved changes, unless you join).
   */
  const firstLook = (BETA || LOCAL) && !!params.get('room') && params.has('first');
  /** The name this browser plays under: a newcomer's made for it (lib/madeName.ts); empty only if it was let go (one that can't be played under here), when it is asked. */
  let known = $state(firstLook ? '' : savedName().trim());
  /** Joining as the owner (the held name, with the owner key here): the room list offers locked and full rooms too. */
  const asOwner = $derived(ownerKey && isHeldName(cleanName(known)));

  // A delver's shared link (?delve): anyone with a name (a newcomer's made
  // one too) goes straight into a run alone; one without finds Delve chosen
  // in the lobby they open. Not over a game that's being resumed:
  // App resumes it on mount, after this, so look once that's had its turn.
  if (params.has(DELVE_LINK_PARAM)) {
    countArrival('open/delve-link');
    const url = new URL(location.href);
    url.searchParams.delete(DELVE_LINK_PARAM);
    history.replaceState(history.state, '', url);
    session.delveLink = true;
    // Either way Delve is on its way: the backdrop gets its Delve programs ready.
    wantDelveBackdrop();
    const n = savedName().trim();
    if (nameUsable(n))
      setTimeout(() => {
        if (session.status === 'idle' && !session.state) session.startDelve(n);
      });
  }

  const total = engine.items.length;
  /** Null until the codex is read. */
  let discovered = $state<number | null>(null);
  /** Whether any game here has had an answer of this player's (the Daily and its practice give none); null until the codex is read. A game from before lib/started.ts says so by it. */
  let answered = $state<boolean | null>(null);
  /** The newest release's items, while any is still to meet (lib/releases.ts): the Codex line counts them. */
  let fresh = $state<NewItems>(null);
  const readDiscovered = () =>
    import('../lib/codex').then(({ loadCodex }) => {
      const codex = loadCodex();
      const seen = codex.items;
      discovered = engine.items.filter((it) => seen[it.id]).length;
      fresh = releaseNote(engine.items, seen);
      answered = Object.keys(codex.byDifficulty).length > 0;
    })
    // Not to be had (a download that failed): taken as no answer yet, so the Daily still offers a way on.
    .catch(() => (answered ??= false));
  void readDiscovered();
  /** Your deepest as players see depths, as the codex's Delve tab has it. */
  const readDeepest = () => shownDepth(deepestShown(loadRecords()));
  let deepest = $state(readDeepest());
  /** Whether a game has started here (lib/started.ts), or before that was kept, a Delve run was played. */
  const readStarted = () => hasStarted() || loadRecords().runs.length > 0;
  let started = $state(readStarted());
  /**
   * A newcomer's browser: one that has started no game here (lib/started.ts,
   * with what paired devices pass on, so a player new only to this device
   * isn't one; and for games from before it was kept, no Delve run and no
   * answer in a game). Null until that's known.
   */
  const newcomer = $derived(started ? false : answered === null ? null : !answered);
  /** Whether the name is still the one made for this browser (lib/madeName.ts). */
  const made = $derived(isMadeName(known));
  const rename = $derived(made ? 'Choose your own name' : 'Change your name');
  /**
   * A made name, before the first game: the greeting says at rest that a name
   * of one's own can be chosen. After it (or once one is), the greeting is as
   * for anyone, never nagging a player happy with the name made for them.
   */
  const askChoose = $derived(made && newcomer !== false);
  /** Greeted as back again once a game has been started here; until that's known, by a name the player chose (not one made for them). */
  const welcomeBack = $derived(!!known && (newcomer === false || (newcomer === null && !made)));
  // A game in another tab may add to both meanwhile (the codex by the name
  // lib/codex.ts writes, read raw so it stays out of the first download),
  // and the name may change there or come from another device (lib/sync).
  $effect(() =>
    onStoredElsewhere({
      [storeKey(CODEX_NAMES[0])]: () => void readDiscovered(),
      [DELVE_RECORD_KEY]: () => {
        deepest = readDeepest();
        started = readStarted();
      },
      [STARTED_KEY]: () => (started = readStarted()),
      [NAME_KEY]: () => {
        if (!firstLook) known = savedName().trim();
      },
    }),
  );
  // Achievements catch up with the codex here: the first time quietly (those
  // earned in games from before them get one notice, here or owed from a game),
  // and any missed since. Not once a game has taken over the screen.
  void Promise.all([import('../lib/achievements'), import('../lib/achievementToasts')])
    .then(([{ checkAchievements }, { announceAchievements, payOwed }]) => {
      const here = !session.state;
      announceAchievements(checkAchievements(engine.items), here ? 'start' : 'game');
      if (here) payOwed();
    })
    .catch((err) => console.warn('achievements', err));

  const connecting = $derived(session.status === 'connecting');

  /**
   * Phones (either way up), touch tablets in one column, and any window as
   * narrow as a phone get the menu as actions rather than a list: New
   * game as the page's one big button, Join's code field always out, the
   * Codex and Settings as a pair under them. A mouse keeps the list, its cursor
   * and its arrow keys wherever there's room for them.
   */
  const compact = new MediaQuery('(max-width: 640px), (pointer: coarse) and (max-width: 1080px)');
  /**
   * Two columns with room for PoE2's 1.0 between them at the top (see
   * .launch): Today's unique's circle is larger on a taller window, and the
   * title too from 980, so it needs a wider one. (Narrower than that, with two
   * columns, there's none for it.)
   */
  const launchRoom = new MediaQuery('(min-width: 1280px), (min-width: 1190px) and (max-height: 979px), (min-width: 1081px) and (max-height: 844px)');
  /** One column: PoE2's 1.0 at the right of the title's lines (.beside). */
  const oneColumn = new MediaQuery('(max-width: 1080px)');
  /** A phone on its side, its title as small as a phone's: room for PoE2's 1.0 beside the title itself. */
  const launchByTitle = new MediaQuery('(min-width: 641px) and (max-width: 1080px) and (max-height: 520px)');
  /**
   * Whether it says anything (a week after the launch it goes, and tells us,
   * onend): its room beside the title's lines is held only while it does, and
   * while its chunk can be had (none offline, or after a deploy, its file gone).
   */
  let launchShown = $state(countdown(clock.exact()) !== null);
  /** Where it is in one column (.beside): beside the title on a phone on its side, else under the title's end; none in two columns. */
  const besideAt = $derived(!launchShown || !oneColumn.current ? null : compact.current && launchByTitle.current ? 'title' : 'lines');
  /** Its own chunk, with its engraving, loaded only once it's on the page. */
  const loadLaunch = () =>
    import('./LaunchCountdown.svelte').catch((e: unknown) => {
      launchShown = false;
      throw e;
    });
  const launchEnded = () => (launchShown = false);

  // ---- names ----

  /**
   * A name fit to play under, or null after saying what's wrong with it. Not
   * saved yet: a join's is saved once the room takes it (lib/joinName.ts), as
   * the room can still turn it down, and its field stays out until then.
   */
  function checkName(raw: string, field: HTMLInputElement | undefined): string | null {
    const n = raw.trim();
    const refusal = nameRefusal(n);
    if (refusal) {
      // (An empty field is refused without a word.)
      refuseName(field ?? null, n ? refusal : { reason: null }, () => {});
      return null;
    }
    return n;
  }
  /** A name checked and kept at once (saved, and the greeting's from now on): one renamed, or a room's own host's. */
  function keepName(n: string | null): string | null {
    if (!n) return null;
    saveName(n);
    known = n;
    return n;
  }

  /**
   * The saved name, if it can still be played under; otherwise it is let go
   * (null), and the name is asked as on a first visit. A held name needs this
   * device unlocked, and a name saved by an older build may be too short now.
   */
  function knownName(): string | null {
    if (!known) return null;
    if (nameUsable(known)) return known;
    known = '';
    return null;
  }

  let renaming = $state(false);
  let draft = $state('');
  let renameField = $state<HTMLInputElement>();
  function startRename() {
    if (connecting) return;
    draft = known;
    renaming = true;
    // Focused within the tap itself, so a phone's keyboard comes up with it.
    flushSync();
    renameField?.focus();
    renameField?.select();
  }
  function saveRename(e?: Event) {
    e?.preventDefault();
    if (!keepName(checkName(draft, renameField))) return;
    pressed(e);
    renaming = false;
  }
  function renameKeys(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      // A key's press, from Cancel.
      sfx('key', { from: { from: renameField?.form?.querySelector('.link') } });
      renaming = false;
    }
  }

  // ---- the menu ----

  /** An entry's description giving way to its fields, and back. */
  const SWAP_IN = { y: 4, duration: 240, delay: 90 };
  const SWAP_OUT = { duration: 140 };
  /** The greeting and its rename form, crossing in place: a tap on the quill (or Cancel) answers at once, the form ready to type in. */
  const RENAME_SWAP = { duration: 120 };
  /** The greeting's height as laid out, which its box eases to. */
  let greetingH = $state(0);

  /** The keyboard cursor: arrows move it, Enter chooses, it follows the mouse. */
  let cursor = $state(untrack(() => invite) ? 0 : lastEntry());
  /**
   * The Codex's collection circle, built ahead away from the page once its
   * entry is pointed at (the Codex warms the rest as it opens).
   */
  const warmCodex = (e: Entry) => {
    if (e !== 'codex') return;
    warmPlate(circleAtPlace('collection'));
  };
  $effect(() => void warmCodex(ENTRIES[cursor]));
  /**
   * And as the mouse comes over it or a finger lands on it, its figures
   * (lib/codexStats.ts) worked out then, while nothing moves, rather than in
   * the frame the Codex comes in on, which on a phone they made late. (The
   * codex itself has been read here already, and the Codex reads it back
   * unchanged.) Not once it's on its way: it works them out itself.
   */
  const readyCodex = (e: Entry) => {
    warmCodex(e);
    if (e !== 'codex') return;
    void Promise.all([import('../lib/codex'), import('../lib/codexStats')])
      .then(([{ loadCodex }, { storedCodexStats }]) => {
        if (!codexRoute.open) storedCodexStats(loadCodex(), engine.items, engine.categories);
      })
      .catch(() => {});
  };
  /** The entry whose row (fields in place of its description) is open. */
  let open = $state<Entry | null>(null);
  let entryEls: HTMLButtonElement[] = $state([]);
  /** Each entry's whole box: a tap outside the open one closes it. */
  let boxes: HTMLElement[] = $state([]);

  let nameInput = $state(''); // first visit: the name asked with Create or Join
  let code = $state('');
  let codeError = $state(false);
  let nameField = $state<HTMLInputElement>();
  let codeField = $state<HTMLInputElement>();

  /** The entry that set off the connection, whose row shows it ('rooms': a room tapped in the Open rooms list, which shows it in that room's place). */
  let busy = $state<Entry | 'rooms' | null>(null);
  // (A code or a name typed in an open entry, or a name being changed, isn't lost to the tab loading again by itself: lib/staleRows.ts.)
  $effect(() => {
    if ((open && (code || nameInput.trim())) || renaming) return holdReload();
  });
  /** The entry whose row shows the connection under way (the one that set it off, or the one a resumed connection belongs to). */
  const busyEntry = $derived<Entry | 'rooms' | null>(connecting ? (busy ?? (session.mode === 'host' ? 'create' : 'join')) : null);
  // The cursor, lit while connecting, sits on the row that shows it, wherever
  // the join set off from (the field's Enter with the mouse over another entry,
  // the Open rooms list, a connection resumed); an invite's join is its first entry.
  $effect(() => {
    if (busyEntry && busyEntry !== 'rooms') cursor = invite ? 0 : ENTRIES.indexOf(busyEntry);
  });

  function choose(e: Entry) {
    if (connecting) return;
    if (e === 'create') countStep('reach/create');
    cursor = ENTRIES.indexOf(e);
    rememberEntry(e);
    renaming = false;
    if (e === 'codex') return openCodex();
    if (e === 'settings') return openSettings();
    if (e === 'create' && knownName()) return host();
    open = e;
    // Within the tap itself, so a phone's keyboard comes up with the focus.
    flushSync();
    (known ? codeField : nameField)?.focus();
  }

  /** The open row's element (its fields and button). */
  const rowEl = () => (open ? boxes[ENTRIES.indexOf(open)]?.querySelector('.slot') : null);
  /** Whether the open row has the focus (its field is being typed in). */
  const rowHasFocus = () => !!rowEl()?.contains(document.activeElement);

  /**
   * Closes the open row. Its entry takes the focus back: always from the
   * keyboard (Escape), only if the row had it when it closes on its own,
   * never when a click elsewhere closes it (the click decides the focus).
   */
  function closeRow(refocus: 'always' | 'if-focused' | 'never' = 'always') {
    if (!open) return;
    const i = ENTRIES.indexOf(open);
    const hadFocus = rowHasFocus();
    open = null;
    codeError = false;
    rowFocus = false;
    clearTimeout(idleTimer);
    if (refocus === 'always' || (refocus === 'if-focused' && hadFocus)) {
      // In one column the entry comes back in the row's place (New game's
      // button), or has none but its code field (Join): render it first.
      flushSync();
      (entryEls[i] ?? (ENTRIES[i] === 'join' ? codeField : null))?.focus({ preventScroll: true });
    }
  }

  /** A click anywhere but the open row's entry closes the row at once (what was typed is kept for next time). */
  function outside(e: Event) {
    if (!open || connecting) return;
    const entry = boxes[ENTRIES.indexOf(open)];
    if (entry && !entry.contains(e.target as Node)) closeRow('never');
  }
  /** What the last press was made with: a click carries no pointer type on every browser. */
  let pressedWith = '';
  /** A mouse closes the open row as it presses elsewhere... */
  function outsidePress(e: PointerEvent) {
    pressedWith = e.pointerType;
    if (e.pointerType === 'mouse') outside(e);
  }
  /**
   * ...a finger only with a tap (a click), never as it starts a scroll. Heard
   * as the click comes down (capture), before what was tapped acts: a row the
   * tap itself opens (New game's button, an open room's Join) stays open.
   * A click from the keyboard (detail 0) leaves the row be, as a mouse's press does.
   */
  const outsideTap = (e: MouseEvent) => e.detail > 0 && pressedWith !== 'mouse' && outside(e);

  /** How long an untouched row stays open once the mouse has left its entry. */
  const ROW_IDLE_MS = 4000;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(idleTimer));
  /**
   * The mouse left an entry: the open row closes after a while, unless the
   * mouse comes back to its entry first, or something is being typed in it.
   */
  function leave(ev: PointerEvent) {
    if (ev.pointerType !== 'mouse') return;
    hovered = false;
    const e = open;
    if (!e) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (open === e && !connecting && (!rowHasFocus() || (!code && !nameInput.trim()))) closeRow('if-focused');
    }, ROW_IDLE_MS);
  }

  function host(e?: Event) {
    e?.preventDefault();
    const n = knownName() ?? keepName(checkName(nameInput, nameField));
    if (!n) return;
    pressed(e);
    busy = 'create';
    session.host(n);
  }

  /** A run alone straight away, no room, portal or lobby (a newcomer's Identify more): under the saved name (a newcomer's made one), or if it was let go, as Exile, which is never saved. */
  function delveAlone() {
    if (connecting) return;
    renaming = false;
    countStep('reach/identify');
    session.startDelve(knownName() ?? NAMELESS);
  }

  function join(e?: Event) {
    e?.preventDefault();
    // A name typed here stays in its field, unsaved, until the room takes it: turned down, it's there to change.
    const n = knownName() ?? checkName(nameInput, nameField);
    if (!n) {
      // A saved name just let go: the row now asks for one.
      if (!nameField) void tick().then(() => nameField?.focus());
      return;
    }
    if (code.length < CODE_LENGTH) return codeShort();
    pressed(e);
    // A join that failed left its code here: trying it again is still the try it was (an invite link's, say).
    startJoin(code, n, 'join', left?.code === code ? left.via : 'code');
  }
  /** The Code too short notice up, if one is: it goes once the code is whole. */
  let shortNotice: number | null = null;
  function codeShort() {
    sfx('refuse', { from: { from: codeField } });
    codeError = true;
    if (codeField) refuse(codeField);
    codeField?.focus();
    shortNotice = toasts.show(`Room codes have ${CODE_LENGTH} letters and digits.`, 'error', { title: 'Code too short' });
  }
  /** The code as typed or pasted: kept clean, and a notice that it was short taken down once it isn't. */
  function codeChanged() {
    code = cleanCode(code);
    codeError = false;
    if (code.length === CODE_LENGTH && shortNotice !== null) {
      toasts.dismiss(shortNotice);
      shortNotice = null;
    }
  }

  /**
   * In one column Join asks as Create does: the code first, and on a first
   * visit its row then gives way, in place, to the name (the code waits).
   * One name field at a time, and nothing moves while typing.
   */
  const asking = $derived(open === 'join' && !known && code.length === CODE_LENGTH);
  function phoneJoin(e: Event) {
    e.preventDefault();
    if (code.length < CODE_LENGTH) return codeShort();
    if (!asking && !knownName()) {
      pressed(e);
      return askName();
    }
    join(e);
  }
  /** Join's row asks the name (on one column, in the code's place). */
  function askName() {
    open = 'join';
    cursor = ENTRIES.indexOf('join');
    // Within the tap (or the Go key) itself, so a phone's keyboard comes up with the focus.
    flushSync();
    nameField?.focus();
  }
  /** Back from the name to the code (closing Join's row brings the code field back, and focuses it). */
  const backToCode = () => closeRow();
  /** Join's button is lit once it can go on: the code whole, and once asked, a name. */
  const joinReady = $derived(code.length === CODE_LENGTH && (!asking || !!nameInput.trim()));

  /** How many rooms the Open rooms list shows; Join points down to them. */
  let roomCount = $state(0);
  /** Whether the count last went up (its number steps up into place) or down. */
  let roomsBefore = 0;
  const roomsRose = $derived.by(() => {
    const rose = roomCount >= roomsBefore;
    roomsBefore = roomCount;
    return rose;
  });
  /** Whether any of them has a seat (none: they are all rooms to watch, games under way or full lobbies). */
  let roomSeats = $state(false);
  function toRooms() {
    document.getElementById('rooms-h')?.scrollIntoView({ behavior: motion.still ? 'auto' : 'smooth', block: 'start' });
  }

  /**
   * A room joined from the Open rooms list: with the list as a menu its row
   * is Join's. In the actions layout the list sits below Today's unique, out
   * of sight of Join's box, so the room tapped shows it in its own place.
   */
  /** `watch`: a room only the owner is let into, to watch (OpenRooms). */
  function joinListed(roomCode: string, watch = false) {
    if (connecting) return;
    const n = knownName();
    const inPlace = !!n && compact.current;
    if (inPlace) {
      // Join's field up the page is left as it was (nobody typed this code); a Code too short notice still up goes.
      if (shortNotice !== null) toasts.dismiss(shortNotice);
      shortNotice = null;
    } else {
      // Join's row takes it on: the code in its field (whole now, so a Code too short notice still up goes).
      code = roomCode;
      codeChanged();
    }
    if (!n) {
      askName();
      toasts.show('Name yourself first, then join.', 'info', { title: 'Your name' });
      return;
    }
    startJoin(roomCode, n, inPlace ? 'rooms' : 'join', 'open-rooms', watch);
  }

  // A join that ends back here without a room (no such room, no answer):
  // its code is the one to check, and the toast (session.fail) says why. One
  // that failed for another reason (the room turned it down: a name, a full
  // room; or the connection, the network or the page let it down) may have
  // had the code right: the code isn't marked (session.codeDoubted); and if
  // it was the name it turned down, a name typed for it, the thing to change,
  // takes the focus back (a saved name is changed at the greeting's quill).
  // Not one tapped in the Open rooms list in its own place: nobody typed that
  // code, and Join's field is out of sight up the page.
  let joining: { code: string; via: JoinVia } | null = null;
  /** The join that failed last, its code left in Join a room's field. */
  let left: { code: string; via: JoinVia } | null = null;
  /** `via`: where the join started, for the counts (lib/count.ts). */
  function startJoin(roomCode: string, n: string, from: 'join' | 'rooms', via: JoinVia, watch = false) {
    joining = { code: roomCode, via };
    busy = from;
    session.join(roomCode, n, watch, via);
    // Turned down on the spot (a code that can't be one).
    if (!connecting) settle();
  }
  function settle() {
    // A join turned away for a made name someone there had is tried again under another, saved (lib/madeName.ts
    // remakeName). Only that one is taken up here: a name let go (knownName) stays let go.
    const saved = firstLook ? known : savedName().trim();
    if (saved !== known && isMadeName(saved)) {
      if (inviteName === known) inviteName = saved;
      known = saved;
    }
    if (joining && !session.state && busy !== 'rooms') {
      code = joining.code;
      left = joining;
      codeError = session.codeDoubted;
      if (!invite) open = 'join';
      if (session.nameRefused) void tick().then(() => (invite ? inviteField : nameField)?.focus());
    }
    joining = null;
    busy = null;
  }
  $effect(() => {
    if (!connecting) untrack(settle);
  });

  /**
   * A paste is cleaned before the field's length limit applies, so spaces or
   * line breaks copied along with a code (e.g. from the lobby's big letters)
   * don't use up its six places. A pasted invite link gives its room code.
   */
  function pasteCode(e: ClipboardEvent) {
    const text = e.clipboardData?.getData('text');
    if (text == null) return;
    e.preventDefault();
    const field = e.currentTarget as HTMLInputElement;
    const linked = /[?&]room=([^&#\s]+)/.exec(text)?.[1];
    if (linked) code = linked;
    else code = code.slice(0, field.selectionStart ?? code.length) + text + code.slice(field.selectionEnd ?? code.length);
    codeChanged();
  }

  /** Arrows, Enter and Escape on the menu; not while typing (but Escape), in a dialog, or once something else has the screen. */
  function keys(e: KeyboardEvent) {
    if (invite || session.state || codexRoute.open || settingsRoute.open || document.querySelector('[aria-modal="true"]')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (e.key === 'Escape') {
      // Claimed while a row is open, joining or not: it doesn't open the settings over a join.
      if (open) {
        e.preventDefault();
        if (connecting) return;
        // A key's press, from the row's entry (in one column, the row: the entry comes back in its place).
        sfx('key', { from: { from: entryEls[ENTRIES.indexOf(open)] ?? rowEl() } });
        closeRow();
      }
      return;
    }
    if (typing(e) || connecting || renaming || compact.current) return;
    const next = cursorKey(e.key, cursor);
    if (next !== null) {
      e.preventDefault();
      cursor = next;
      entryEls[next]?.focus();
    } else if (e.key === 'Enter' && (!t || t === document.body)) {
      e.preventDefault();
      sfx('key', { from: { from: entryEls[cursor] } });
      choose(ENTRIES[cursor]);
    }
  }

  /** The cursor follows the mouse (touch has none). */
  function hover(e: PointerEvent, i: number) {
    // (A finger landing on an entry points at it too.)
    readyCodex(ENTRIES[i]);
    if (e.pointerType !== 'mouse') return;
    hovered = true;
    if (open === ENTRIES[i]) clearTimeout(idleTimer);
    if (!connecting) cursor = i;
  }
  /** The mouse is over an entry. */
  let hovered = $state(false);
  /** An entry has the keyboard's focus (not a click's). */
  let keyFocus = $state(false);
  /** The open row's field has the focus. */
  let rowFocus = $state(false);
  function focusIn(e: FocusEvent) {
    const t = e.target as HTMLElement;
    keyFocus = t.matches('.pick:focus-visible');
    rowFocus = !!t.closest('.slot');
  }
  function focusOut() {
    keyFocus = false;
    rowFocus = false;
  }
  /** The cursor shows while an entry is pointed at, chosen from the keyboard, typed in or connecting; otherwise it fades away. */
  const lit = $derived(!renaming && (hovered || keyFocus || ((!!open || !!invite) && rowFocus) || connecting));

  // ---- the invite link's screen ----

  // An invite is the start page with the choice already made: the menu holds
  // the one room to join (and a way to everything else), the right-hand
  // column the room as the lobby will show it (InviteRoom).
  let inviteName = $state(firstLook ? '' : savedName());
  /** What the room said when asked: its info, 'gone', null (no answer), or undefined while asking. */
  let inviteInfo = $state<RoomInfo | 'gone' | null | undefined>(undefined);
  const inviteHost = $derived(inviteInfo && inviteInfo !== 'gone' ? inviteInfo.host : '');
  let inviteField = $state<HTMLInputElement>();
  function joinInvite(e?: Event) {
    e?.preventDefault();
    // (Saved once the room takes it, as Join a room's.)
    const n = checkName(inviteName, inviteField);
    if (!n) return;
    pressed(e);
    // Out of the address first: the guard Back meets in the room (lib/backGuard.ts)
    // goes up in this tap over this entry, and leaving the room goes back to it,
    // which mustn't be the invite again, to join it once more. (The screen stays
    // for a join that fails.)
    clearInviteAddress();
    startJoin(invite, n, 'join', inviteVia);
  }
  /** The address without the invite (its room, and what older links and the beta's first look add). */
  function clearInviteAddress() {
    history.replaceState(history.state, '', withoutInvite(location.href));
  }
  function leaveInvite() {
    clearInviteAddress();
    invite = '';
  }
  // Joined: the link has done its job (a reload shouldn't ask again).
  $effect(() => {
    if (session.state && invite) leaveInvite();
  });
  // The invite screen is for a first visit, when the name is still the one
  // made here (or there is none): the friends in the room will see it, so it
  // is offered in the field, selected, to keep with a tap or type over. A
  // player with a name of their own goes straight on to the room: the start
  // page shows the join on its way in Join a room's row, and a join that
  // fails leaves the code there with the toast, to try again. Not over a game
  // being resumed (App resumes it on mount, after this).
  /** The invite's name field, holding the made name, selects it: typing replaces it. */
  function selectMade(e: FocusEvent) {
    if (isMadeName(inviteName)) (e.currentTarget as HTMLInputElement).select();
  }
  const opened = untrack(() => ({ code: invite, name: known }));
  if (opened.code && nameUsable(opened.name) && !isMadeName(opened.name)) {
    const { code, name } = opened;
    leaveInvite();
    cursor = ENTRIES.indexOf('join');
    setTimeout(() => {
      if (session.status === 'idle' && !session.state) startJoin(code, name, 'join', inviteVia);
    });
  } else if (opened.code) {
    // A first visit: the room is asked whose it is and how it stands, so the
    // screen shows the room as it is (nothing a link says about it is taken
    // on trust). Undefined while it is asked (lib/rooms.ts probeRoom).
    void probeRoom(opened.code).then((r) => {
      if (invite === opened.code) inviteInfo = r;
    });
  }

  const MENU: Record<Entry, string> = {
    create: 'New game',
    join: 'Join a room',
    codex: 'Codex',
    settings: 'Settings',
  };
  const about = $derived<Record<Entry, string>>({
    create: 'Host your party online or at one screen, or play alone.',
    join: 'With the code a friend sent you.',
    codex: codexLine(discovered, total, deepest, fresh),
    settings: 'Your name, colour and sigil; sound and keys.',
  });
  const PAIR = [
    { e: 'codex', name: 'Codex' },
    { e: 'settings', name: 'Settings' },
  ] as const;
  /** The pair's lines in one column, short enough for half a phone's width. */
  const pairLines = $derived<Record<'codex' | 'settings', string[]>>({
    codex: codexLines(discovered, total, deepest, fresh),
    settings: ['Name, look, sound.'],
  });
</script>

<svelte:window onkeydown={keys} onpointerdown={outsidePress} onclickcapture={outsideTap} />

<!-- Join's code field, in either layout: capitals, no autocorrect, a Go key. -->
{#snippet codeInput(short: boolean)}
  <input
    class="field code"
    class:short
    class:bad={codeError}
    bind:this={codeField}
    bind:value={code}
    oninput={codeChanged}
    onpaste={pasteCode}
    placeholder="Code"
    maxlength={CODE_LENGTH}
    autocomplete="off"
    spellcheck="false"
    aria-label="Room code"
    aria-invalid={codeError}
    autocapitalize="characters"
    autocorrect="off"
    enterkeyhint="go"
  />
{/snippet}

<!-- An invite's name and Join, in either layout (in the actions layout under its heading, as Join's row is set). -->
{#snippet inviteJoin(act: boolean)}
  <div class="under">
    {#if connecting}
      <div class="slot" in:fly={SWAP_IN} out:fade={SWAP_OUT}><Connecting /></div>
    {:else}
      <form class="slot row" class:join={act} onsubmit={joinInvite} aria-labelledby={act ? 'invite-label' : undefined} in:fly={SWAP_IN} out:fade={SWAP_OUT}>
        <!-- svelte-ignore a11y_autofocus -->
        <input class="field name" bind:this={inviteField} bind:value={inviteName} maxlength={MAX_NAME} placeholder="Your name" aria-label="Your name" autocomplete="off" spellcheck="false" autocorrect="off" enterkeyhint={act ? 'go' : undefined} onfocus={selectMade} autofocus />
        <button class="btn primary" type="submit" data-sfx="none">Join</button>
      </form>
    {/if}
  </div>
{/snippet}

{#snippet besideLaunch()}
  <div class="beside" in:fade|global={calm({ duration: 900, delay: 450 })}>
    {#await loadLaunch() then { default: LaunchCountdown }}<LaunchCountdown edge onend={launchEnded} />{:catch}{/await}
  </div>
{/snippet}

<div class="home" class:invited={!!invite} class:compact={compact.current} class:marked={BETA || LOCAL}>
  <div class="intro" class:tuck={askChoose && !renaming}>
    <!-- PoE2's 1.0 in one column (see .beside): beside the title where there's room for it there, else under its end. -->
    {#if besideAt === 'title'}{@render besideLaunch()}{/if}
    <div class="title">
      <GameTitle />
      {#if BETA || LOCAL}<span class="beta" in:fade|global={calm({ duration: 600 })}>{BETA ? 'Beta' : 'Local'}</span>{/if}
    </div>
    {#if besideAt === 'lines'}{@render besideLaunch()}{/if}
    <p class="kicker" in:fade|global={calm({ duration: 700, delay: 200 })}>Unique item trivia</p>
    <p class="blurb" in:fade|global={calm({ duration: 700, delay: 300 })}>
      Path of Exile 2 item trivia, alone or with <span class="wide">up to eleven</span> friends.
    </p>

    <!-- The greeting: the name is asked once, then greeted (and changed here). -->
    <!-- Its height follows what it holds, eased (two lines to one as a chosen name drops the quill's words on touch), so the menu under it glides rather than jumps. -->
    <div class="greeting" style:height={greetingH ? `${greetingH}px` : undefined} in:fade|global={calm({ duration: 600, delay: 350 })}>
      <!-- The greeting and the rename form share one cell, so one fades into the other where it stood. -->
      <div class="greeting-cell" bind:offsetHeight={greetingH}>
      {#if renaming}
        <form class="row" onsubmit={saveRename} in:fade={calm(RENAME_SWAP)} out:fade={calm(RENAME_SWAP)}>
          <!-- No autofill on the name fields: its list is the browser's own and drops the game's cursor; the game remembers the name itself.
               No autocorrect either (tests/nameFields.test.ts): a gamer tag is seldom a word, and Gboard and iOS would make it one (Wolfsberg went in as Wolfsburg).
               The first letter is still capitalised as the keyboard likes: that only sets the shift key, and a name typed lower case stays so. -->
          <input
            class="field name"
            bind:this={renameField}
            bind:value={draft}
            maxlength={MAX_NAME}
            placeholder="Your name"
            aria-label="Your name"
            autocomplete="off"
            spellcheck="false"
            autocorrect="off"
            onkeydown={renameKeys}
          />
          <button class="btn" type="submit" data-sfx="none">Save</button>
          <button class="link" type="button" onclick={() => (renaming = false)}>Cancel</button>
        </form>
      {:else}
        <p class="hello" class:named={!!known} class:choose={askChoose} in:fade={calm(RENAME_SWAP)} out:fade={calm(RENAME_SWAP)}>
          <span class="greet">{welcomeBack ? 'Welcome back,' : 'Welcome,'}</span>
          {#if invite}
            <!-- An invite asks the name in its own row: the greeting only greets. -->
            <span class="who">{known || NAMELESS}.</span>
          {:else}
            <!-- The name and its quill keep together, the name giving way (an ellipsis) before the quill would leave the screen. -->
            <span class="you">
              <button class="who" onclick={startRename} disabled={connecting}>{known || NAMELESS}.<span class="sr"> {rename}</span></button>
              <button class="quill" onclick={startRename} disabled={connecting}>
                <span class="ring" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 19l2.5-.6L18 7.9a1.9 1.9 0 0 0-2.7-2.7L4.8 15.7 4.2 18.2zM14 6.5l3.2 3.2" /></svg></span>
                <i>{rename}</i>
              </button>
            </span>
          {/if}
        </p>
      {/if}
      </div>
    </div>

    <nav class="menu" class:renaming class:lit aria-label="Start" onfocusin={focusIn} onfocusout={focusOut}>
      <!-- One cursor for the menu: it glides to the entry under the mouse (or the
           keyboard's), and cools away once nothing is pointed at. -->
      {#if !compact.current}<MenuCursor at={cursor} {lit} />{/if}
      {#if invite && compact.current}
        <!-- An invite in the actions layout: its join as Join's row is set, with the name, and the way to everything else as the pair's entries are. -->
        <div class="act" in:fly|global={calm({ y: 12, duration: 500, delay: 300 })}>
          <div class="act-top">
            <h2 class="act-head" id="invite-label">{inviteHost ? `Join ${inviteHost}’s room` : 'Join the room'}</h2>
          </div>
          {@render inviteJoin(true)}
        </div>
        <div class="pair" class:dimmed={connecting} inert={connecting} in:fly|global={calm({ y: 12, duration: 500, delay: 370 })}>
          <button class="pair-pick" onclick={leaveInvite}>
            <span class="pair-name">Something else<span class="go"><DrawnMark shape="chevron" /></span></span>
            <span class="pair-line">Start a new game, or open the Codex or the settings.</span>
          </button>
        </div>
      {:else if invite}
        <div class="entry" role="presentation" class:cur={cursor === 0} onpointerenter={(ev) => hover(ev, 0)} onpointerleave={leave} in:fly|global={calm({ y: 12, duration: 500, delay: 300 })}>
          <button class="pick" bind:this={entryEls[0]} onclick={() => inviteField?.focus()} onfocus={() => (cursor = 0)}>
            {inviteHost ? `Join ${inviteHost}’s room` : 'Join the room'}
          </button>
          {@render inviteJoin(false)}
        </div>
        <div class="entry" role="presentation" class:cur={cursor === 1} class:dimmed={connecting} inert={connecting} onpointerenter={(ev) => hover(ev, 1)} onpointerleave={leave} in:fly|global={calm({ y: 12, duration: 500, delay: 370 })}>
          <button class="pick" bind:this={entryEls[1]} onclick={leaveInvite} onfocus={() => (cursor = 1)}>Something else</button>
          <div class="under"><p class="about">Start a new game, or open the Codex or the settings.</p></div>
        </div>
      {:else if compact.current}
        <!-- New game: the page's one big button, and its gold one until Join's code is whole
             (then Join holds the gold and this goes plain), unless Create's own row is the one open.
             On a first visit its row asks the name. -->
        <div class="act" bind:this={boxes[0]} class:dimmed={connecting && busyEntry !== 'create'} inert={connecting && busyEntry !== 'create'} in:fly|global={calm({ y: 12, duration: 500, delay: 300 })}>
          <!-- On a first visit the button gives way to the name and its own Create, in its place. -->
          <div class="under">
            {#if open === 'create' && !connecting}
              <form class="slot row tall" onsubmit={host} in:fly={SWAP_IN} out:fade={SWAP_OUT}>
                <input class="field name" bind:this={nameField} bind:value={nameInput} maxlength={MAX_NAME} placeholder="Your name" aria-label="Your name" autocomplete="off" spellcheck="false" autocorrect="off" enterkeyhint="go" />
                <button class="btn" class:primary={!joinReady || open === 'create'} type="submit" data-sfx="none">Start</button>
              </form>
            {:else}
              <button class="btn big" class:primary={!joinReady || open === 'create'} bind:this={entryEls[0]} onclick={() => choose('create')} in:fade={SWAP_OUT}>New game</button>
            {/if}
          </div>
          <div class="under">
            {#if busyEntry === 'create'}
              <div class="slot" in:fly={SWAP_IN} out:fade={SWAP_OUT}><Connecting /></div>
            {:else}
              <p class="about" in:fly={SWAP_IN} out:fade={SWAP_OUT}>{about.create}</p>
            {/if}
          </div>
        </div>
        <!-- Join a room: the code field is always out; a first visit's name joins it when it's needed. -->
        <div class="act" bind:this={boxes[1]} class:dimmed={connecting && busyEntry !== 'join'} inert={connecting && busyEntry !== 'join'} in:fly|global={calm({ y: 12, duration: 500, delay: 370 })}>
          <div class="act-top">
            <h2 class="act-head" id="join-label">Join a room</h2>
            <!-- Open rooms sit below Today's unique: when there are any, this says so from up here. -->
            <!-- The code or the rooms, in one cell: one fades out as the other fades in, and a count that changes steps up or down in place. -->
            <div class="to-cell">
            {#if asking && !connecting}
              <button class="to-rooms" onclick={backToCode} aria-label="Change the code, {code}" in:fade={calm({ duration: 300 })} out:fade={calm(SWAP_OUT)}>Code <span class="shown-code">{code}</span> • change</button>
            {:else if roomCount && !connecting}
              <button class="to-rooms" onclick={toRooms} in:fade={calm({ duration: 300 })} out:fade={calm(SWAP_OUT)}>
                <span><span class="n">{#key roomCount}<span in:fly={calm({ y: roomsRose ? 6 : -6, duration: 240 })} out:fly={calm({ y: roomsRose ? -6 : 6, duration: 240 })}>{roomCount}</span>{/key}</span> {roomSeats ? `open ${roomCount === 1 ? 'room' : 'rooms'}` : `${roomCount === 1 ? 'room' : 'rooms'} to watch`}</span><span class="down"><DrawnMark shape="chevron" /></span>
              </button>
            {/if}
            </div>
          </div>
          <div class="under">
            {#if busyEntry === 'join'}
              <div class="slot" in:fly={SWAP_IN} out:fade={SWAP_OUT}><Connecting /></div>
            {:else}
              <!-- The code, or on a first visit once it's whole, the name in its place: one field, where the last one was. -->
              <form class="slot row join" onsubmit={phoneJoin} aria-labelledby="join-label" in:fly={SWAP_IN} out:fade={SWAP_OUT}>
                {#if asking}
                  <input class="field name" bind:this={nameField} bind:value={nameInput} maxlength={MAX_NAME} placeholder="Your name" aria-label="Your name" autocomplete="off" spellcheck="false" autocorrect="off" enterkeyhint="go" />
                {:else}
                  {@render codeInput(false)}
                {/if}
                <!-- Lit once a join can go, and New game gives up its gold: one lit button at a time. -->
                <button class="btn" class:primary={joinReady && open !== 'create'} type="submit" data-sfx="none">Join</button>
              </form>
            {/if}
          </div>
        </div>
        <!-- The Codex and Settings: set as the list's entries are, side by side. -->
        <div class="pair two" class:dimmed={connecting} inert={connecting} in:fly|global={calm({ y: 12, duration: 500, delay: 440 })}>
          {#each PAIR as { e, name } (e)}
            <button class="pair-pick" bind:this={entryEls[ENTRIES.indexOf(e)]} onclick={() => choose(e)} onpointerenter={() => readyCodex(e)} onfocus={() => readyCodex(e)}>
              <span class="pair-name">{name}<span class="go"><DrawnMark shape="chevron" /></span></span>
              {#each pairLines[e] as line}<span class="pair-line">{line}</span>{/each}
            </button>
          {/each}
        </div>
      {:else}
        {#each ENTRIES as e, i (e)}
          {@const isOpen = open === e && !connecting}
          {@const isBusy = busyEntry === e}
          <div
            class="entry"
            role="presentation"
            bind:this={boxes[i]}
            class:cur={cursor === i}
            class:dimmed={connecting && !isBusy}
            inert={connecting && !isBusy}
            onpointerenter={(ev) => hover(ev, i)}
            onpointerleave={leave}
            in:fly|global={calm({ y: 12, duration: 500, delay: 300 + i * 70 })}
          >
            <button class="pick" bind:this={entryEls[i]} onclick={() => choose(e)} onfocus={() => (cursor = i)} aria-expanded={e === 'create' || e === 'join' ? isOpen : undefined}>
              {MENU[e]}
            </button>
            <!-- The description and the fields share one cell, so one fades into the other. -->
            <div class="under">
              {#if isBusy}
                <div class="slot" in:fly={SWAP_IN} out:fade={SWAP_OUT}><Connecting /></div>
              {:else if isOpen && e === 'create'}
                <form class="slot row" onsubmit={host} in:fly={SWAP_IN} out:fade={SWAP_OUT}>
                  <input class="field name" bind:this={nameField} bind:value={nameInput} maxlength={MAX_NAME} placeholder="Your name" aria-label="Your name" autocomplete="off" spellcheck="false" autocorrect="off" />
                  <button class="btn primary" type="submit" data-sfx="none">Start</button>
                </form>
              {:else if isOpen && e === 'join'}
                <form class="slot row" onsubmit={join} in:fly={SWAP_IN} out:fade={SWAP_OUT}>
                  {#if !known}
                    <input class="field name short" bind:this={nameField} bind:value={nameInput} maxlength={MAX_NAME} placeholder="Your name" aria-label="Your name" autocomplete="off" spellcheck="false" autocorrect="off" />
                  {/if}
                  {@render codeInput(!known)}
                  <button class="btn primary" type="submit" data-sfx="none">Join</button>
                </form>
              {:else}
                <p class="about" in:fly={SWAP_IN} out:fade={SWAP_OUT}>{about[e]}</p>
              {/if}
            </div>
          </div>
        {/each}
      {/if}
    </nav>
  </div>

  <!-- PoE2's 1.0, drawn, at the top between the columns (and in the header in a room, App.svelte); here, between the two, so the keys reach it where it is. -->
  {#if launchShown && launchRoom.current}
    <div class="launch" in:fade|global={calm({ duration: 900, delay: 450 })}>
      {#await loadLaunch() then { default: LaunchCountdown }}<LaunchCountdown onend={launchEnded} />{:catch}{/await}
    </div>
  {/if}

  <div class="today" in:fade|global={calm({ duration: 900, delay: 150 })}>
    {#if invite}
      <InviteRoom code={invite} info={inviteInfo} name={inviteName} />
    {:else}
      <!-- A newcomer's way on from it holds the gold while no row's Start or Join has it and no join is on its way.
           (On a phone New game's gold is a scroll away up the page: the two are never on screen together.) -->
      <!-- Coming from an invite's "Something else" (a tap, so it answers quickly), it fades in with the menu flying in (and the room's card just goes). -->
      <div in:fade={calm({ duration: 400, delay: 300 })}>
        <DailyUnique disabled={connecting} {newcomer} onIdentify={delveAlone} lead={!open && !connecting} />
      </div>
    {/if}
  </div>

  {#if !invite}
    <div class="rooms" class:dimmed={connecting && busyEntry !== 'rooms'} inert={connecting && busyEntry !== 'rooms'} in:fly|global={calm({ y: 20, duration: 600, delay: 450 })}>
      <OpenRooms onJoin={joinListed} disabled={connecting} joining={busyEntry === 'rooms' ? session.code : null} bind:count={roomCount} bind:seats={roomSeats} owner={asOwner} />
    </div>
  {/if}

  <div class="foot"><SiteFooter /></div>
</div>

<style>
  /* One stage, at most 1440 px wide and centred: two columns (the menu,
     Today's unique) at their own sizes, 1200 px across in all, then the open
     rooms across it, then the footer. Narrower windows give up side padding
     (down to 32 px, or a phone's notch on its side if that is wider) before
     anything else, then stack in one column.
     Columns and rooms sit in the middle of the window's height, the footer at
     its bottom. On large windows the whole app is scaled up (lib/stage.ts,
     App.svelte's shell).
     The rooms' list has a frame of its own, as tall whether the list is
     searching, empty or long, and a longer list scrolls inside it. Fixed,
     not grown into a taller window: the shell sizes the page by its
     content, under which a growing row always takes its most.
     On a wide window everything fits, the footer too: three rhythms by the
     window's height, each adding up to it (980, which big screens zoom to;
     the laptop's from 979 down to 845, 900 say; and below that a smaller
     one, for the 13-inch laptop's 725). */
  .home {
    --slot: 108px;
    width: 100%;
    max-width: 1440px;
    margin-inline: auto;
    /* The height App.svelte gives it: the window's, below the header if one is up. */
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 452px) minmax(0, 510px);
    /* The free height splits above and below the block; the footer stays last. */
    grid-template-rows: 1fr auto auto 1fr auto;
    grid-template-areas:
      '. .'
      'intro today'
      'rooms rooms'
      '. .'
      'foot foot';
    justify-content: space-between;
    column-gap: 40px;
    padding: 26px max(32px, (min(100%, 1440px) - 1200px) / 2, env(safe-area-inset-right)) 22px
      max(32px, (min(100%, 1440px) - 1200px) / 2, env(safe-area-inset-left));
  }
  .intro {
    /* The title's size; the kicker under it is fitted to it. */
    --title-size: 92px;
    grid-area: intro;
    min-width: 0;
  }
  .today {
    grid-area: today;
    min-width: 0;
    padding-top: 6px;
  }
  .rooms {
    grid-area: rooms;
    margin-top: 44px;
    transition: opacity 0.3s;
  }
  .foot {
    grid-area: foot;
    margin-top: 32px;
  }
  /* PoE2's 1.0, drawn: on the page's middle line at the top of the columns,
     between the title and Today's unique's circle, over the gap they keep
     (taking none of the page's height), where that's wide enough to keep it
     clear of both (launchRoom). */
  @media (min-width: 1081px) {
    .launch {
      grid-area: 2 / 1 / 3 / 3;
      justify-self: center;
      align-self: start;
      position: relative;
      z-index: 1;
      margin-top: 6px;
    }
  }
  /* In one column, on the first screen: at the right of the title's lines,
     which are set around it, under the title's end (or beside the title, a
     phone's on its side); smaller on a phone, and on a short screen. Its room
     (the drawing, and a line of words under it) is held from the first, so
     nothing moves as it comes, and the greeting starts under it. */
  .beside {
    --launch-h: 100px;
    float: right;
    display: flex;
    justify-content: center;
    width: calc(var(--launch-h) * 5 / 3);
    height: calc(var(--launch-h) + 1.45rem);
    margin: 4px 0 10px 12px;
  }
  @media (min-width: 641px) and (min-height: 521px) {
    .beside {
      --launch-h: 125px;
    }
  }
  /* On touch a made name's greeting has "Welcome," on a line of its own,
     short, at the left: that line comes up beside the drawing's foot, clear
     of it, the name's line under it. Gliding as the greeting's height does
     when it goes (a name chosen, or the field to choose it). */
  @media (hover: none) {
    .beside {
      transition: margin-bottom 0.2s var(--ease-out);
    }
    .tuck .beside {
      margin-bottom: -24px;
    }
  }
  /* (On a short window under 1160 wide, an iPad mini's on its side, the circle comes in under it: smaller, and a step left, under the title's end.) */
  @media (min-width: 1081px) and (max-width: 1159px) and (max-height: 844px) {
    .launch {
      --launch-h: 80px;
      translate: -40px 0;
    }
  }
  /* (A tall window's title is larger, and the beta's or the dev server's mark beside it reaches into the gap: a step right, where the circle leaves room.) */
  @media (min-width: 1280px) and (min-height: 980px) {
    .marked .launch {
      translate: 30px 0;
    }
  }
  /* Wide windows, 980 tall and up: 26 + 650 (the columns) + 44 + 153 (the
     rooms) + 32 + 49 (the footer) + 22 = 976. */
  @media (min-width: 1081px) {
    .home {
      /* The rooms' block below its margin: the list's header (48) and its frame, a row of rooms (72), the gap and 21 of the next row. */
      --rooms-h: calc(48px + 105px);
    }
    /* A height of its own (none on an invite, which has no rooms): the list's frame takes what its header leaves and scrolls a long list. */
    .rooms {
      height: var(--rooms-h);
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .rooms > :global(section) {
      flex: 1 1 0;
    }
    .rooms :global(.frame) {
      flex: 1 1 0;
      min-height: 0;
      overflow-y: auto;
      /* Room for the rooms' shadows and hover glow, which the frame would clip at its edges. */
      margin: -14px -24px 0;
      padding: 14px 24px 0;
      scrollbar-width: thin;
      scrollbar-color: var(--gold-lo) transparent;
    }
  }

  /* ---- the title ---- */
  .title {
    display: flex;
    align-items: flex-start;
    gap: 14px;
  }
  /* Marks the beta build (poe2.quest/beta/), or the dev server's own rooms (Local), so testers know where they are. */
  .beta {
    margin-top: 10px;
    padding: 0.2rem 0.4rem 0.15rem 0.6rem;
    border: 1px solid rgba(224, 138, 68, 0.5);
    border-radius: 3px;
    font-family: var(--font-cinzel);
    font-weight: 700;
    font-size: 13px;
    letter-spacing: 0.3em;
    text-transform: uppercase;
    color: var(--unique-hi);
  }
  /* The site's old kicker, under the title now: small, spaced capitals in the unique colour. */
  .kicker {
    position: relative;
    margin: 2px 0 4px;
    font-family: var(--font-display);
    font-size: max(10px, var(--title-size) * 0.147);
    line-height: 1.3;
    /* Ends under the left tip of the Q's tail at any title size: that tip sits
       2.3313 title sizes right of the P's stem, and the kicker's ink runs
       8.4836em plus its 17 letter spacings. */
    letter-spacing: calc((var(--title-size) * 2.3313 - 8.4836em) / 17);
    text-transform: uppercase;
    color: var(--unique-hi);
  }
  /* A caption to the title, so the italic, as every page's line under its title is. */
  .blurb {
    position: relative;
    margin: 2px 0 0;
    font-style: italic;
    font-size: 17px;
    color: var(--note);
  }

  /* ---- the greeting ---- */
  .greeting {
    margin: 16px 0;
    /* (Under PoE2's 1.0 where it's beside the title's lines, .beside.) */
    clear: right;
    transition: height 0.2s var(--ease-out);
  }
  .greeting-cell {
    /* A long name wraps the greeting onto a second line. */
    min-height: 44px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    justify-items: start;
  }
  .greeting-cell > * {
    grid-area: 1 / 1;
  }
  .hello {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.3em;
    min-width: 0;
    /* Inside the greeting's 44 px on one line; two lines keep clear of what's under them. */
    padding-block: 6px;
    margin: 0;
    font-family: var(--font-display);
    font-size: 20px;
    color: var(--gold);
  }
  .you {
    position: relative;
    display: inline-flex;
    align-items: center;
    /* The greeting's own gap, between the name and its quill too. */
    gap: 0.3em;
    min-width: 0;
    max-width: 100%;
  }
  /* With a mouse the quill shows only on hover: it takes no room in the line,
     so a name wraps (or gives way to an ellipsis) only when its own words
     don't fit. Where it stands is unchanged: past the name, the gap between. */
  @media (hover: hover) {
    .you .quill {
      position: absolute;
      top: 50%;
      left: 100%;
      /* The gap from the name is the quill's own padding, so the mouse on its
         way across from the name keeps the greeting hovered. */
      margin-left: 0;
      padding-left: calc(0.3em + 6px);
      /* Centred on the name at its own height (translate is its slide in on hover). */
      transform: translateY(-50%);
      /* Its own width, not the name's: Change your name stays on one line. */
      width: max-content;
    }
  }
  .who {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 0;
    background: none;
    border: 0;
    cursor: pointer;
    font: inherit;
    color: #f1d99b;
  }
  .who:disabled,
  span.who {
    cursor: default;
  }
  /* The rename affordance shows on hovering the greeting with a mouse, never at rest. */
  .quill {
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    margin-left: 6px;
    padding: 0;
    background: none;
    border: 0;
    cursor: pointer;
    color: var(--gold);
    opacity: 0;
    visibility: hidden;
    translate: -4px 0;
    transition:
      opacity 0.2s,
      translate 0.2s var(--ease-out),
      visibility 0s 0.2s;
  }
  .hello:hover .quill:not(:disabled) {
    opacity: 1;
    visibility: visible;
    translate: 0 0;
    transition:
      opacity 0.2s,
      translate 0.2s var(--ease-out);
  }
  /* Tabbing to the name brings its quill along, the next stop. */
  .hello:focus-within .quill:not(:disabled) {
    opacity: 1;
    visibility: visible;
    translate: 0 0;
  }
  /* A made name before the first game (choose): the quill and its words stand
     at rest, on every device; with a mouse beside the name (the widest made
     name with them takes 441 px of the wide layout's 452); on touch the name
     goes to the line after the comma, the quill and its words beside it. */
  .choose .you {
    display: contents;
  }
  .choose .you .quill {
    transform: none;
  }
  .choose .quill,
  .choose .you .quill {
    position: static;
    width: auto;
    padding: 0;
    margin-left: 6px;
    opacity: 1;
    visibility: visible;
    translate: 0 0;
    transition: none;
  }
  .choose .quill:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .ring {
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    border: 1px solid var(--gold-lo);
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.35);
  }
  .ring svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .quill i {
    font-family: var(--font-body);
    font-size: 15px;
    color: var(--muted);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .row .field {
    height: 40px;
    padding: 0 12px;
    font-size: 17px;
  }
  .row .btn {
    height: 40px;
    flex: none;
  }
  .greeting .name {
    width: 240px;
  }
  .link {
    min-height: 40px;
    padding: 0 4px;
    background: none;
    border: 0;
    cursor: pointer;
    /* (Upright, a control, as every small link is.) */
    font-style: normal;
    font-size: 15px;
    color: var(--muted);
    text-decoration: underline;
    text-decoration-color: var(--gold-lo);
    text-underline-offset: 3px;
  }
  .link:hover {
    color: var(--gold-hi);
  }

  /* ---- the menu ---- */
  .menu {
    position: relative;
    display: flex;
    flex-direction: column;
  }
  /* Every entry in a slot of its own, so nothing moves when one opens. */
  .entry {
    position: relative;
    height: var(--slot);
    transition: opacity 0.3s;
  }
  .pick {
    display: block;
    padding: 0;
    background: none;
    border: 0;
    cursor: pointer;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 32px;
    line-height: 36px;
    letter-spacing: 0;
    text-align: left;
    color: #d9c08a;
    transition:
      color 1.2s ease,
      text-shadow 1.2s ease;
  }
  .pick:focus-visible {
    outline-offset: 4px;
  }
  /* The whole slot takes the click, as it takes the hover: no need to aim
     at the title. An open row sits above it, so its fields work as usual. */
  .pick::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  .about {
    margin: 6px 0 0;
    font-style: italic;
    font-size: 16px;
    color: var(--note);
  }
  .under {
    display: grid;
  }
  .under > :global(*) {
    grid-area: 1 / 1;
  }
  .slot {
    position: relative;
    z-index: 1;
    margin-top: 10px;
  }
  .name {
    width: 300px;
  }
  .name.short {
    width: 216px;
  }
  .code {
    width: 170px;
    font-family: var(--font-cinzel);
    font-weight: 700;
    letter-spacing: 0.35em;
    text-align: center;
    text-transform: uppercase;
  }
  .code.short {
    width: 140px;
  }
  .code::placeholder {
    letter-spacing: 0.35em;
  }
  .code.bad,
  .code.bad:focus {
    border-color: var(--bad);
    box-shadow:
      inset 0 2px 6px rgba(0, 0, 0, 0.55),
      0 0 0 3px rgba(224, 85, 63, 0.14);
  }
  @media (hover: hover) {
    .lit .cur .pick {
      color: #fff1cf;
      text-shadow: 0 0 18px rgba(241, 217, 155, 0.35);
      transition:
        color 0.2s,
        text-shadow 0.25s;
    }
  }
  .dimmed {
    opacity: 0.45;
    pointer-events: none;
  }

  /* ---- the menu in one column (only rendered there) ---- */
  .act {
    position: relative;
    margin-bottom: 26px;
    transition: opacity 0.3s;
  }
  .btn.big {
    width: 100%;
    height: 54px;
    font-size: 15px;
    letter-spacing: 0.14em;
  }
  .act .about {
    margin: 8px 0 0;
  }
  .act .slot {
    margin-top: 12px;
  }
  .act .slot.tall {
    margin-top: 0;
  }
  .slot.row.tall .field,
  .slot.row.tall .btn {
    height: 54px;
  }
  .slot.row.tall .btn {
    flex: none;
    width: 120px;
  }
  .act-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }
  /* Join's heading is a label, not a thing to tap: small spaced capitals,
     as the kicker under the title is set, so it never reads as an entry. */
  .act-head {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 14px;
    line-height: 20px;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--note);
  }
  /* The Codex and Settings (or an invite's way to everything else) as the
     list's entries are set, a size down, each with a chevron that says it goes somewhere. */
  .pair-name {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 25px;
    line-height: 30px;
    color: #d9c08a;
    transition:
      color 1.2s ease,
      text-shadow 1.2s ease;
  }
  .go {
    --mark-size: 10px;
    --mark-stroke: 1.6px;
    color: var(--gold);
    translate: 0 1px;
    transition: translate 0.2s var(--ease-out);
  }
  .pair-pick:hover .go,
  .pair-pick:active .go {
    translate: 3px 1px;
  }
  .act-top + .under .slot {
    margin-top: 0;
  }
  /* The row's height while it connects too, so what's under it stays put. */
  .act-top + .under {
    min-height: 44px;
  }
  .to-cell {
    display: grid;
    justify-items: end;
  }
  .to-cell > * {
    grid-area: 1 / 1;
  }
  .to-rooms {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    /* A tap target of 44 px around one line of text. */
    margin: -12px 0;
    padding: 12px 0;
    background: none;
    border: 0;
    cursor: pointer;
    /* (Upright, a control, as every small link is.) */
    font-style: normal;
    font-size: 15px;
    color: var(--gold);
    white-space: nowrap;
  }
  .to-rooms:hover {
    color: var(--gold-hi);
  }
  /* A room code is set in Cinzel, as everywhere else. */
  .shown-code {
    font-family: var(--font-cinzel);
    font-style: normal;
    letter-spacing: 0.08em;
  }
  /* The number among the words in Cinzel, as everywhere in the game. */
  .to-rooms .n {
    font-family: var(--font-cinzel);
    font-style: normal;
    font-weight: 700;
    font-size: 0.86em;
    /* A count that changes steps in place: the old and the new share one cell, clipped to its line
       (clip, not hidden, which would move its baseline). */
    display: inline-grid;
    overflow: clip;
  }
  .to-rooms .n > * {
    grid-area: 1 / 1;
  }
  .to-rooms .down {
    --mark-size: 9px;
    --mark-stroke: 1.4px;
    rotate: 90deg;
  }
  /* The code field reads as one to type in: its edge drawn, its placeholder lit a step. */
  .act .code:not(.bad) {
    border-color: var(--gold-lo);
  }
  .act .code::placeholder {
    color: #8a7d68;
  }
  .slot.row.join .code,
  .slot.row.join .name {
    flex: 1 1 0;
    min-width: 0;
  }
  .slot.row.join .btn {
    flex: none;
    width: 104px;
  }
  .pair {
    display: grid;
    transition: opacity 0.3s;
  }
  .pair.two {
    grid-template-columns: 1fr 1fr;
  }
  .pair-pick {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-height: 44px;
    padding: 2px 0;
    text-align: left;
    background: none;
    border: 0;
    cursor: pointer;
  }
  /* A hairline between the two, fading out at both ends as the footer's rule does. */
  .pair-pick + .pair-pick {
    padding-left: 18px;
    border-left: 1px solid transparent;
    border-image: linear-gradient(180deg, transparent, rgba(125, 99, 51, 0.55) 30%, rgba(125, 99, 51, 0.55) 70%, transparent) 1;
  }
  /* Lit as the list's entry under the cursor is: on hover, and while pressed. */
  .pair-pick:hover .pair-name,
  .pair-pick:active .pair-name {
    color: #fff1cf;
    text-shadow: 0 0 18px rgba(241, 217, 155, 0.35);
    transition:
      color 0.2s,
      text-shadow 0.25s;
  }
  .pair-pick:focus-visible {
    outline-offset: 4px;
  }
  .pair-line {
    font-style: italic;
    font-size: 15px;
    line-height: 1.3;
    color: var(--note);
  }

  /* Under 980 tall (900, say): a tighter rhythm. 16 + 574 + 8 + 144 + 32 +
     49 + 22 = 845. */
  @media (max-height: 979px) and (min-width: 1081px) {
    .home {
      --slot: 92px;
      /* Header 40, a row of rooms (72), the gap and 20 of the next row. */
      --rooms-h: calc(40px + 104px);
      /* Today's unique at this height (DailyUnique's defaults are the 980 tall window's). */
      --daily-stage-h: 401px;
      --daily-circle: 456px;
      --daily-circle-y: 230px;
      --daily-art-inset: 14% 26% 21%;
      --daily-fade-from: 50.7%;
      --daily-fade-to: 81.4%;
      --daily-title-size: 20px;
      --daily-title-lh: 29px;
      --daily-title-gap: -7px;
      --daily-line-size: 15px;
      --daily-line-lh: 21px;
      --daily-legend-gap: 11px;
      --daily-after-h: 36px;
      --daily-after-gap: 4px;
      --rooms-head-gap: 8px;
      padding-top: 16px;
    }
    .intro {
      --title-size: 80px;
    }
    .greeting {
      margin: 8px 0 6px;
    }
    .today {
      padding-top: 0;
    }
    .rooms {
      margin-top: 8px;
    }
  }
  /* Under 845 tall (a 13-inch laptop's 725): tighter still, and a smaller
     title and Today's unique. 10 + 527 + 6 + 120 + 10 + 39 + 10 = 722. */
  @media (max-height: 844px) and (min-width: 1081px) {
    .home {
      /* Header 40, a row of rooms (72) and 8 of the gap. */
      --rooms-h: calc(40px + 80px);
      --daily-stage-h: 363px;
      --daily-circle: 413px;
      --daily-circle-y: 208px;
      --daily-legend-gap: 8px;
      --daily-after-h: 32px;
      --daily-after-gap: 2px;
      padding-top: 10px;
      padding-bottom: 10px;
    }
    .intro {
      --title-size: 64px;
    }
    .greeting {
      margin: 3px 0 1px;
    }
    .rooms {
      margin-top: 6px;
    }
    .foot {
      margin-top: 10px;
    }
    .foot :global(.band) {
      margin-top: 12px;
    }
  }

  /* Too narrow for the two columns side by side: one column, at most 560 px
     wide (the menu, the open rooms, then Today's unique). */
  @media (max-width: 1080px) {
    .home {
      grid-template-columns: minmax(0, 560px);
      grid-template-rows: 1fr auto auto auto 1fr auto;
      grid-template-areas:
        '.'
        'intro'
        'rooms'
        'today'
        '.'
        'foot';
      justify-content: center;
    }
    .rooms {
      margin-top: 16px;
    }
    .today {
      padding-top: 32px;
    }
    /* The actions layout: Today's unique straight after them, the open rooms
       last (Join points down to them when there are any). */
    .home.compact {
      grid-template-areas:
        '.'
        'intro'
        'today'
        'rooms'
        '.'
        'foot';
    }
    .compact .rooms {
      margin-top: 40px;
    }
    .compact .today {
      padding-top: 14px;
    }
    /* An invite's room starts with a heading, not the daily's art with its own air above it. */
    .compact.invited .today {
      padding-top: 40px;
    }
  }
  /* Phones: tighter gutters and a smaller title (the column stays at most 560 px); no cursor. */
  @media (max-width: 640px) {
    .home {
      padding: 28px max(16px, env(safe-area-inset-right)) 20px max(16px, env(safe-area-inset-left));
    }
    .intro {
      --title-size: 54px;
    }
    .blurb {
      font-size: 15px;
    }
    .wide {
      display: none;
    }
    .greeting {
      margin: 8px 0 4px;
    }
    .hello {
      font-size: 17px;
    }
    .greeting .name {
      width: auto;
      flex: 1;
      min-width: 0;
    }
    .entry {
      height: auto;
      min-height: 98px;
      padding-bottom: 12px;
    }
    .menu :global(.cursor) {
      display: none;
    }
    .pick {
      font-size: 28px;
      line-height: 34px;
    }
    .about {
      font-size: 15px;
    }
    .row {
      flex-wrap: wrap;
    }
    .slot.row .field {
      flex: 1 1 140px;
      width: auto;
      min-width: 0;
    }
    .slot.row .btn {
      flex: 1 0 auto;
    }
  }
  /* One column on a short screen (a phone on its side): the phone's title,
     so the actions start within the first screen. Not on a phone upright,
     whose window some browsers shorten while the keyboard is up: the page
     would shift under the field being typed in. */
  @media (min-width: 641px) and (max-width: 1080px) and (max-height: 520px) {
    /* The actions layout only: a mouse's list keeps its title. */
    .home.compact {
      padding-top: 16px;
    }
    .compact .intro {
      --title-size: 54px;
    }
    .compact .greeting {
      margin: 6px 0 4px;
    }
  }
  /* Touch never hovers the greeting: the quill shows at rest beside the name
     (its ring alone, in a tap target of 44 px), so renaming can be found. */
  @media (hover: none) {
    .named .quill:not(:disabled) {
      /* The 44 px target's padding stands clear of the name: the ring itself sits 8 px from it. */
      margin: -8px -8px -8px -0.3em;
      padding: 8px;
      opacity: 1;
      visibility: visible;
      translate: 0 0;
    }
    .quill .ring {
      width: 28px;
      height: 28px;
    }
    .quill i {
      display: none;
    }
    /* The name on a line of its own, after the comma, and the quill with its words beside it. Its two lines
       stand as far from what's above and below as the one-line greeting's does (centred in its 44 px). */
    .hello.choose {
      padding-block: calc((44px - 1lh) / 2);
    }
    .choose .greet {
      flex: 0 0 100%;
    }
    /* The ring 12 px from the name, as from its words (and as with a mouse), the 44 px target's padding past it; no taller than the name's line. */
    .choose .you .quill {
      margin: -10px -8px -10px calc(4px - 0.3em);
      padding: 8px;
    }
    .choose .quill i {
      display: inline;
    }
    button.who {
      margin: -10px 0;
      padding: 10px 0;
    }
  }
  @media (pointer: coarse) {
    .row .field,
    .row .btn {
      height: 44px;
    }
  }
</style>

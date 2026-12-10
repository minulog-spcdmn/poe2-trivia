// A frame of the QA desk: the real game, as one seat of one scene sees it at
// one size (qa.html?frame=<slot>&s=<scene>&seat=<n>&size=<size>). It starts
// with nothing of its own: its storage (its own keys, src/lib/storage.ts'
// QA) is cleared, then the scene's codex, records and session are set and
// the app mounted as the game's own page mounts it (src/main.ts), minus the
// visit count. No room is behind it: its buttons only say what they would
// do. It tells the desk when it is showing, and hands on the desk's keys.

import { emulate } from './emulate.ts';
import { freeze, installFreeze } from './freeze.ts';
import { check, listen, outline, publish } from './checks.ts';
import { settle } from './settle.ts';
import { maybe } from './optional.ts';
import { isSizeKey, sizeOf } from '../sizes.ts';
import { deskOrigin, isDeskMessage, type FrameMessage } from '../messages.ts';
import { seatsIn, type Seat } from '../scene.ts';
import type { GameState } from '../../lib/game.ts';

/** How long the page stays still after a change before it's checked again (ms). */
const RECHECK_MS = 600;
/** How long after a click or a key in the frame a change counts as its doing (ms). */
const TOUCHED_MS = 5000;

export async function boot(asked: URLSearchParams) {
  const size = sizeOf(isSizeKey(asked.get('size')) ? (asked.get('size') as Parameters<typeof sizeOf>[0]) : 'desktop');
  // (size=fit: the desk's own window, as it is.)
  if (asked.get('size') !== 'fit') emulate(size);
  installFreeze();
  const heard = listen();
  // The same seat of a scene draws the same every time (the embers, the
  // dust): a shot differs from its before only where something changed.
  // Each seat its own, as each device has, so seats side by side don't
  // mirror each other. Its game is stubbed out, so this touches nothing
  // but how it looks.
  let seed = [...`${asked.get('s') ?? ''}|${asked.get('seat') ?? 0}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // No room here, so no WebRTC: PeerJS, as the session loads it, checks what
  // the browser supports by opening a connection, a wait the frame can do
  // without. Without the constructor it skips the check (both names: the
  // shim PeerJS carries puts the prefixed one back otherwise).
  for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection']) Object.defineProperty(window, name, { value: undefined, configurable: true, writable: true });
  const gls = trackWebgl();

  const storage = await import('../../lib/storage.ts');
  const clear = () => {
    storage.removeStoredStarting('', 'local');
    storage.removeStoredStarting('', 'session');
  };
  clear();

  // The scene first: what it puts in the address has to be there before the
  // app's modules read it (the codex's #codex, an invite's ?room=).
  // (Its screen's scenes only, scenes/one.ts: the code before this change may lack what another screen's use.)
  const [{ session, engine, picturesOf, veilClock }, { useItems }, { sceneOf }, { default: fakeNames }, { useCaptured }, { buildScene }] = await Promise.all([
    import('../../lib/session.svelte.ts'),
    import('../build/engine.ts'),
    import('../scenes/one.ts'),
    import('../../data/fakes.json'),
    import('../scenes/captured.ts'),
    import('../tweaks.ts'),
  ]);
  useItems(engine.items, fakeNames);
  useCaptured(import.meta.glob('../captured/*.json', { eager: true, import: 'default' }));
  const key = asked.get('s');
  const place = await sceneOf(key);
  const scene = place?.scene;
  // (A place's controls, under any the address sets.)
  const given = { ...place?.values, ...Object.fromEntries([...asked].filter(([k]) => k.startsWith('k.')).map(([k, v]) => [k.slice(2), v])) };
  const made = scene && buildScene(scene, given);
  const built = made && made.built;
  // An aura on a card (scenes/game.ts, a try-out), before the cards are drawn.
  if (made && made.values.cardaura) {
    const { cardAura } = await import('../../lib/auraTrial.svelte.ts');
    cardAura.kind = String(made.values.cardaura) as typeof cardAura.kind;
    cardAura.size = Number(made.values.cardsize) || 132;
  }
  // The aura card's circle without its rim (scenes/game.ts, "Its rim"), the deal's cards too.
  if (made && made.values.rim === false) (await import('../../lib/auraTrial.svelte.ts')).cardAura.rim = false;
  // Class sigils on everyone (tweaks.ts), before anything draws an avatar.
  if (given.sigils === true || given.sigils === '1' || given.sigils === 'true') (await import('../../lib/sigilTrial.svelte.ts')).sigilTrial.on = true;
  // And auras (tweaks.ts): each their own, or everyone the one picked.
  if (given.auras) {
    const [{ auraTrial }, { AURAS }] = await Promise.all([import('../../lib/auraTrial.svelte.ts'), import('../../lib/auraKinds.ts')]);
    const want = String(given.auras);
    if (want === 'each' || (AURAS as readonly string[]).includes(want)) auraTrial.kind = want as typeof auraTrial.kind;
    // (With a shuffle, everyone's are dealt by its roll.)
    if (Number(given.looks) > 0) auraTrial.seed = Number(given.looks);
  } else if (Number(given.looks) > 0) {
    // Or a shuffle's: about half, by the roll and their names.
    const { auraTrial } = await import('../../lib/auraTrial.svelte.ts');
    auraTrial.kind = 'mix';
    auraTrial.seed = Number(given.looks);
  }
  // (A seat past those its room has as built is its last: the grid asks every state for the seat picked on one.)
  const seats = scene && built ? seatsIn(scene, built) : [];
  // Or (&as=<player id>&role=host|client) any player in the room, as the pointers bench sees one scene from two of them.
  const as = asked.get('as');
  const seat: Seat | undefined = as ? { mode: asked.get('role') === 'host' ? 'host' : 'client', me: as } : seats[Math.min(Number(asked.get('seat') ?? 0), seats.length - 1)];
  if (!scene || !built || !seat) throw new Error(`No scene called ${key}${scene ? ` with a seat ${asked.get('seat')}` : ''}.`);
  if (built.query || built.hash) history.replaceState(null, '', `${location.pathname}?${asked}${built.query ? `&${built.query}` : ''}${built.hash ?? ''}`);

  // The browser's back in a room (lib/backGuard.ts) on a history of the frame's own: its guard,
  // and the steps the codex's item card puts up, never go into the desk's (whose back steps
  // through the benches), and a scene's { back } goes back on it.
  // (Looked up rather than imported, as are noMenu.ts and chunkRetry.ts below: ./optional.ts.)
  const guard = await maybe('../../lib/backGuard.ts');
  const steps = guard?.memorySteps();
  if (guard && steps) {
    guard.backGuard.use(steps);
    guard.pageLayers.use(steps);
  }

  await import('../../app.css');
  const [{ mount }, { default: Root }, codex, records, daily, rooms, sound, spatial, fxUi, cursor, autoscroll, noMenu, { switchedOff }, { toasts }, game, media] = await Promise.all([
    import('svelte'),
    import('../../Root.svelte'),
    import('../../lib/codex.ts'),
    import('../../lib/delveRecord.ts'),
    import('../../lib/daily.ts'),
    import('../../lib/rooms.ts'),
    import('../../lib/sound.ts'),
    import('../../lib/spatial.svelte.ts'),
    import('../../lib/fx/ui.ts'),
    import('../../lib/ownCursor.ts'),
    import('../../lib/autoscroll.ts'),
    maybe('../../lib/noMenu.ts'),
    import('../../lib/switchedOff.ts'),
    import('../../lib/toasts.svelte.ts'),
    import('../../lib/game.ts'),
    import('../../lib/media.svelte.ts'),
  ]);
  const state = built.state;

  // Its codex: its answers in the game, and the items they name, met for the
  // first time then; and others met before, seen again in it.
  const c = codex.emptyCodex();
  const at = state?.startedAt ?? Date.now();
  c.log = built.log ?? [];
  const meet = (id: string, first: number, last: number) =>
    (c.items[id] ??= { seen: 1, first, last, name: { n: 1, ok: 0 }, art: { n: 0, ok: 0 }, mixed: {} });
  for (const a of c.log) meet(a.id, a.t, a.t);
  const met = built.met ?? 5;
  const before = typeof met === 'number' ? engine.items.slice(0, met) : engine.items.filter((it) => met.includes(it.name));
  for (const it of before) meet(it.id, at - 86_400_000, at + 1);
  // Items new with the newest release, stamped as a refresh stamps them (the frame's own copy of the items), some of them met.
  if (built.released) {
    const { RELEASES } = await import('../../lib/releases.ts');
    const came = engine.items.slice(engine.items.length - built.released.count);
    for (const it of came) it.added = RELEASES.at(-1)!.from;
    for (const it of came.slice(0, built.released.met)) meet(it.id, at - 86_400_000, at + 1);
  }
  storage.writeKey(codex.CODEX_KEY, codex.serializeCodex(c));
  // Its Delve runs, oldest first, this one last.
  records.resetRecords();
  for (const run of built.runs ?? []) records.recordRun(run);
  // Its name ('' a first visit), and Today's unique as it last answered.
  if (built.name !== '') storage.writeStored('name', built.name ?? 'Kalguur');
  if (built.daily) {
    const { days, daysAgo } = built.daily;
    storage.writeKey(daily.DAYS_KEY, JSON.stringify({ from: daily.utcDay(Date.now()) - daysAgo - days.length + 1, days }));
  }
  // The sound as it's set, and what else it keeps (its keys).
  if (built.sound?.muted !== undefined) sound.setMuted(built.sound.muted);
  if (built.sound?.volume !== undefined) sound.setVolume(built.sound.volume);
  if (built.sound?.ambience !== undefined) sound.setAmbience(built.sound.ambience);
  for (const [name, value] of Object.entries(built.stored ?? {})) storage.writeStored(name, value);
  // A game saved before a reload, where the page looks for it as it loads ('session.v4', lib/session.svelte.ts' SAVE).
  if (built.saved) storage.writeStored('session.v4', JSON.stringify(built.saved), 'session');
  if (built.stored?.keys) (await import('../../lib/keybinds.svelte.ts')).reloadKeys();
  // (fx/core read the battery saver as it loaded, before it was written. It takes at a touch size alone, as on a
  // player's device, SAVER_OFFERED: at any other the frame shows what a desktop does with one saved, which is nothing.)
  if (built.stored?.saver) (await import('../../lib/fx/core.ts')).setBatterySaver(built.stored.saver === '1');
  // How its sync stands (only where the scene says: sync's link is loaded for those scenes alone).
  if (built.sync) {
    const { sync } = await import('../../lib/sync/link.svelte.ts');
    Object.assign(sync, { linked: 0, ...built.sync });
  }
  // How its backup stands (only where the scene says, as with sync's link).
  if (built.backup) {
    const { backup } = await import('../../lib/backup/backup.svelte.ts');
    Object.assign(backup, { supported: true, borrowed: false, savedAt: 0, failing: false, busy: null, ...built.backup });
  }
  // The browser drawing without the GPU (only where the scene says, as with sync's link).
  if (built.gpuOff) (await import('../../lib/gpuNotice.svelte.ts')).gpuNotice.off = true;
  // A page that never comes (only where the scene says, as with sync's link).
  if (built.lost) (await maybe('../../lib/chunkRetry.ts'))?.loseOnCue(built.lost);
  // The tip to play fullscreen is about the desk's own window, never the scene's (lib/fullscreenTip.ts): taken as read.
  storage.writeStored('fullscreenTip.shown', '3');
  // No network: the rooms the start page finds are the scene's. (Only where it has some, so the map of
  // which files each scene runs, scripts/sweep.mjs --map, doesn't count rooms.ts for every scene.)
  if (built.rooms !== undefined || built.invite !== undefined) rooms.useMadeUpRooms(built.rooms ?? [], built.invite);

  // Who it is, and what it made of the game.
  session.mode = seat.mode === 'none' ? null : seat.mode;
  session.myPlayerId = seat.me;
  session.status = built.status ?? (state ? 'ready' : 'idle');
  session.code = built.hereOnly ? '' : 'KXR4QT';
  session.hereOnly = !!built.hereOnly;
  session.hideCode = false;
  session.delveResult = built.delveResult ?? null;
  session.bestAtStart = built.bestAtStart ?? null;
  session.standing = built.standing ?? {};
  session.earned = built.earned && state?.startedAt !== undefined ? { game: state.startedAt, ids: built.earned } : null;
  // A guest or a spectator holds the room as the host sends it: what's still to guess left out.
  session.state = state && seat.mode === 'client' ? game.publicView(state) : state;
  // Its clocks stand still at the scene's moment.
  if (built.at !== undefined) {
    const now = built.at;
    session.clockOffset = now - Date.now();
    session.hostNow = () => now;
  }
  const said = (what: string) => toasts.show(what, 'info', { title: 'Preview' });
  session.dispatch = (a) => {
    // A scene whose host's moves count (Built.own) plays them through the room, as the host would.
    if (built.own && built.act && seat.mode === 'host' && session.state) session.state = built.act(session.state, a);
    else said(a.type === 'restart' ? (a.play ? 'The next game would start now.' : 'Everyone would go back to the lobby.') : `Would send: ${a.type}`);
  };
  session.watch = (on) => said(on ? 'You would just watch the next game.' : 'You would play in the next game.');
  session.leave = () => said('You would leave the room.');
  session.closeAsOwner = () => said('The room would close for everyone in it.');

  if (built.circle !== undefined) (await import('../../components/gameCircles.svelte.ts')).putEndCircle(built.circle);
  sound.installUiSounds();
  // The stage's first frame sounds once the desk's been used, its sounds loaded
  // before the scene shows, so what it plays as it opens is heard; the others
  // (more seats, states side by side) stay quiet until clicked, not all at once.
  // (The code before this change has no soundWithFramer.)
  if (asked.get('frame') === 's0') await sound.soundWithFramer?.();
  spatial.installSpatial();
  fxUi.installUiFx();
  if (!switchedOff('cursor')) cursor.installCursor();
  autoscroll.installAutoscroll();
  noMenu?.installNoMenu();
  const [{ default: Crash }, { crash }] = await Promise.all([import('./Crash.svelte'), import('./crashCue.svelte.ts')]);
  mount(Root, { target: document.getElementById('app')!, props: { qaInside: Crash } });
  // The pointers bench's seats: this one's pointer to the bench, or another's from it (./pointerRelay.ts).
  if (asked.has('pointers')) await (await import('./pointerRelay.ts')).relayPointers(asked, { session });

  // A question's pictures, made as the host makes them and taken in as each
  // device takes them in, sealed or not (lib/media.svelte.ts).
  const pictures = async (state: GameState | null) => {
    const q = state?.question;
    if (!state || !q || (state.phase !== 'question' && state.phase !== 'reveal')) return;
    try {
      const made = await media.prepareMedia(q, game.grayscaleFor(state), veilClock(state), engine.byId);
      for (const m of picturesOf(made)) media.shown.receive(m);
    } catch (err) {
      console.error("The scene's art couldn't be made", err);
    }
  };
  await pictures(state);

  const slot = asked.get('frame') ?? '';
  const tell = (m: FrameMessage) => parent.postMessage(m, deskOrigin(asked));
  handOnKeys(tell);
  addEventListener('pagehide', () => {
    // Lets go of its WebGL at once as it goes, so the next frame's shaders don't wait on this one's.
    for (const gl of gls) gl.getExtension('WEBGL_lose_context')?.loseContext();
    clear();
  });
  // Shown: the desk takes its Loading away now, so what the steps do plays in view (and Freeze or S reach it meanwhile).
  tell({ qa: 'ready', slot });

  // Checked once at rest (once the steps are done), and again whenever what it shows changes (a click in it, a toast).
  outline(asked.get('o') !== '0');
  addEventListener('message', (e) => {
    if (e.origin !== deskOrigin(asked) || !isDeskMessage(e.data)) return;
    if (e.data.qa === 'outlines') outline(e.data.on);
    else if (e.data.qa === 'freeze') freeze(e.data.on);
    else if (e.data.qa === 'css') {
      const on = e.data.on;
      void import('../../lib/backdrop.ts').then((b) => b.leaveUiToCss(on));
    }
  });

  // What the scene does once it shows.
  for (const step of built.steps ?? []) {
    if ('wait' in step) await new Promise((r) => setTimeout(r, step.wait));
    else if ('fail' in step) session.labFail(step.fail);
    else if ('joinFail' in step) {
      // While the join is under way, as the refused step below waits for it.
      for (let i = 0; i < 500 && session.status !== 'connecting'; i++) await new Promise((r) => setTimeout(r));
      session.labJoinFail(step.joinFail);
    }
    else if ('fill' in step) {
      const field = (await found(step.fill)) as HTMLInputElement | null;
      if (field) {
        field.value = step.text;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    else if ('refused' in step) {
      // While the join is under way, as the host's answer comes (an invite's starts itself as the page shows).
      // Looked for every turn of the event loop: once PeerJS is in, the frame's want of WebRTC (above) fails
      // the join for no connection, a toast the room's answer would only clear.
      for (let i = 0; i < 500 && session.status !== 'connecting'; i++) await new Promise((r) => setTimeout(r));
      session.labRefuse(step.refused);
    }
    else if ('then' in step) {
      // The room moves on: a new question's pictures first, as the host sends them before it.
      if (step.then.question?.askedAt !== session.state?.question?.askedAt) await pictures(step.then);
      if (step.at !== undefined) {
        const now = step.at;
        session.clockOffset = now - Date.now();
        session.hostNow = () => now;
      }
      // (An aura its reveal gives held back till its moment brings it, as the session does with a state that comes.)
      (await import('../../lib/auraHold.svelte.ts')).holdWon(session.state, step.then);
      session.state = seat.mode === 'client' ? game.publicView(step.then) : step.then;
    } else if ('crash' in step) {
      // One crash, and (twice) another once the boundary has put the app back.
      crash.left = 1;
      if (step.crash === 2) {
        await new Promise((r) => setTimeout(r, 300));
        crash.left = 1;
      }
    }
    else if ('toast' in step) toasts.hold(toasts.show(step.toast, step.kind, step.opts));
    // (Missing where the code before this change doesn't have the sound.)
    else if ('sound' in step) step.sound && sound.sfx(step.sound, { from: { from: step.from ? document.querySelector(step.from) : null } });
    else if ('clock' in step) {
      const now = step.clock;
      session.clockOffset = now - Date.now();
      session.hostNow = () => now;
    } else if ('link' in step) {
      // (With no peer the session never reconnects by itself; Retry counts its tries down to given up, as it would.)
      session.status = step.link === 'back' ? 'ready' : 'lost';
      session.gaveUp = step.link === 'gaveUp';
    } else if ('earn' in step) {
      const game = session.state?.startedAt;
      if (game !== undefined) session.earned = { game, ids: [...new Set([...(session.earned?.game === game ? session.earned.ids : []), ...step.earn])] };
    } else if ('logged' in step) {
      // Met for the first time as answered, whatever the scene had met before.
      for (const a of step.logged) {
        c.log.push(a);
        delete c.items[a.id];
        meet(a.id, a.t, a.t);
      }
      storage.writeKey(codex.CODEX_KEY, codex.serializeCodex(c));
    }
    // (In a tree before the back guard there's no Back of the game's to show: the tab's own history is the desk's.)
    else if ('back' in step) steps?.back();
    else if ('scroll' in step) document.querySelector(step.scroll)?.scrollIntoView({ block: 'center', behavior: 'instant' });
    else if ('hover' in step) {
      // (A touch screen's frame answers that it has no hover: emulate.ts.)
      const on = matchMedia('(hover: hover)').matches ? await found(step.hover) : null;
      if (on) {
        // Once the fonts it shows are in (asked for as it's laid out): a tooltip takes its place from where things are as it opens.
        void on.offsetWidth;
        await document.fonts.ready;
        on.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        // Until the real mouse comes into the frame, which says where the pointer is from then on: off it, it leaves.
        const real = (e: PointerEvent) => {
          if (!e.isTrusted) return;
          removeEventListener('pointerover', real, true);
          if (!on.contains(e.target as Node)) on.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
        };
        addEventListener('pointerover', real, true);
      }
    }
    else if ('press' in step) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code: step.press, bubbles: true, cancelable: true }));
    else if ('rooms' in step) {
      // Found from now on; then a look at once, once the list's last look is over (Refresh waits out its 1.5 s).
      rooms.useMadeUpRooms(step.rooms, built.invite);
      for (let i = 0; i < 100; i++) {
        const refresh = document.querySelector<HTMLButtonElement>('button.refresh');
        if (refresh && !refresh.disabled) {
          refresh.click();
          break;
        }
        await new Promise((r) => setTimeout(r, 50));
      }
    } else if ('sync' in step) {
      const { sync } = await import('../../lib/sync/link.svelte.ts');
      Object.assign(sync, step.sync);
    } else if ('clipboard' in step) {
      // Written if the frame may, and taken as written either way.
      const real = navigator.clipboard as Clipboard | undefined;
      const write = real?.writeText.bind(real);
      const writeText = (text: string) => (write ? write(text) : Promise.resolve()).catch(() => undefined);
      if (real) Object.defineProperty(real, 'writeText', { configurable: true, value: writeText });
      else Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    }
    else (await found(step.click, step.ifThere))?.click();
  }

  const run = async () => {
    const settled = await settle();
    const problems = check(heard);
    tell({ qa: 'checked', slot, settled, problems });
    publish(settled, problems);
  };
  await run();
  // In the desk, checked again once what it shows has changed after a click
  // or a key in it (not on the screen's own ticking: a clock, a pulse). The
  // sweep (scripts/sweep.mjs) opens a frame as a page of its own and checks it
  // once.
  if (parent === window) return;
  let touchedAt = -Infinity;
  addEventListener('pointerdown', () => (touchedAt = performance.now()), true);
  addEventListener('keydown', () => (touchedAt = performance.now()), true);
  let again: ReturnType<typeof setTimeout> | undefined;
  new MutationObserver(() => {
    if (performance.now() - touchedAt > TOUCHED_MS) return;
    clearTimeout(again);
    again = setTimeout(run, RECHECK_MS);
  }).observe(document.getElementById('app')!, { childList: true, subtree: true, characterData: true });
}

/**
 * The desk's keys, pressed in the frame, go to the desk; unless the game took
 * them, or they belong to a field or a list there. Holding keys (H, Alt)
 * hand on their letting go too.
 */
export function handOnKeys(tell: (m: FrameMessage) => void, digits = false) {
  // (The digits only from a piece's frame: in the game they answer a question, and it doesn't stop them going on.)
  const DESK_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'z', 'Z', 'h', 'H', 'o', 'O', 'r', 'R', 'f', 'F', 'a', 'A', 'b', 'B', 'd', 'D', 's', 'S', '/', 'Alt', ...(digits ? '123456789' : '')]);
  const HELD = new Set(['h', 'H', 'Alt']);
  const hand = (e: KeyboardEvent, up: boolean) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || (e.altKey && e.key !== 'Alt') || !DESK_KEYS.has(e.key)) return;
    if (up && !HELD.has(e.key)) return;
    const t = e.target as Element | null;
    if (t?.closest('input, textarea, select, [contenteditable], [role="tablist"], [role="listbox"], [role="radiogroup"], [role="slider"], [role="menu"]')) return;
    e.preventDefault();
    tell({ qa: 'key', key: e.key, shift: e.shiftKey, repeat: e.repeat, ...(up ? { up } : {}) });
  };
  addEventListener('keydown', (e) => hand(e, false));
  addEventListener('keyup', (e) => hand(e, true));
}

/** The first element `selector` finds, once there is one (null after 5 s, an error unless the step asked for it only `ifThere`). */
async function found(selector: string, ifThere = false): Promise<HTMLElement | null> {
  for (let i = 0; i < 50; i++) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) return el;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ifThere) console.error(`The scene's step found nothing at ${selector}`);
  return null;
}

/** Every WebGL context the frame's page makes from now on. */
export function trackWebgl(): Set<WebGLRenderingContext | WebGL2RenderingContext> {
  const gls = new Set<WebGLRenderingContext | WebGL2RenderingContext>();
  const real = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, id: string, opts?: unknown) => RenderingContext | null;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string, opts?: unknown) {
    const ctx = real.call(this, id, opts);
    if (ctx && (id === 'webgl2' || id === 'webgl' || id === 'experimental-webgl')) gls.add(ctx as WebGLRenderingContext);
    return ctx;
  } as typeof HTMLCanvasElement.prototype.getContext;
  return gls;
}

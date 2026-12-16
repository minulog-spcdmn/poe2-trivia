<script lang="ts">
  import { accentAt, dealtDeeper, plunge, setDescent, type Dealt } from './lib/descent';
  import { zoneAt } from './lib/zoneSigils';
  import { LAUNCH_ON_PAGE } from './lib/launch';
  import { pageScroll } from './lib/pageScroll';
  import { dealIn, isGroupRun, rushEnded, rushOf, shownDepth, zoneEntered } from './lib/delve';
  import { RUSH_HALT_S, RUSH_LAND_S, RUSH_LAST_PLUNGE, RUSH_PLUNGE, rushIgnite, rushLand, rushRide, rushStep, rushZonePlunge } from './lib/rushScene';
  import { dealing, followDeal, shownRound } from './lib/dealing.svelte';
  import { arrival, beginArrival, endArrival } from './lib/zoneArrival.svelte';
  import { T as ZONE_T } from './lib/zoneTitleTiming';
  import { ownRect, stageZoom } from './lib/stage';
  import { onMount, untrack, type Component } from 'svelte';
  import { fade as plainFade, type TransitionConfig } from 'svelte/transition';
  import { fade } from './lib/transitions';
  import { cubicIn, cubicOut, quintOut } from 'svelte/easing';
  import { light } from './lib/lights';
  import { calm, motion } from './lib/motion.svelte';
  import { session } from './lib/session.svelte';
  import { backSound, depthAmbience, getVolume, isMuted, setMuted, setVolume, sfx, veinAmbience } from './lib/sound';
  import { actionOf, keybinds, readLayout, typing } from './lib/keybinds.svelte';
  import { keyName } from './lib/keys';
  import { shakeTarget } from './lib/fx/core';
  import { IMPRINT_URL, PRIVACY_URL } from './lib/site';
  import { openPrivacy } from './lib/legalSheet.svelte';
  import { backGuard } from './lib/backGuard';
  import LegalSheet from './components/LegalSheet.svelte';
  import { dialogBackdrop } from './lib/dialogBackdrop';
  import { dialogIn, dialogOut } from './lib/dialogIn';
  import { wantDelveBackdrop } from './lib/backdrop';
  import { wantDelveLights } from './lib/lightsAhead';
  import { inVein, setVein, veinStrike } from './lib/vein';
  import { veinTremor } from './lib/tremor';
  import Background from './components/Background.svelte';
  import Darkness from './components/Darkness.svelte';
  import FxLayer from './components/FxLayer.svelte';
  import Toasts from './components/Toasts.svelte';
  import Home from './components/Home.svelte';
  import { closeCodex, codexRoute } from './lib/codexRoute.svelte';
  import { closeSettings, openSettings, settingsRoute } from './lib/settingsRoute.svelte';
  import { countFailedImport } from './lib/count';
  import { retried } from './lib/chunkRetry';
  import { whenSettled } from './lib/settled';
  import { loadFonts, loadFontsAhead, loadRoomFonts } from './lib/fontsAhead';
  import { loadPeerJsCode, preloadPeerJs } from './lib/peer';
  import { preloadEd25519 } from './lib/ownerKey';
  import { shellHeightsRead } from './lib/shellHeights.svelte';
  import { toasts } from './lib/toasts.svelte';
  import { BETA, LOCAL } from './lib/channel';
  import { watchFullscreenTip } from './lib/fullscreenTip';
  import { gpuNotice, watchGpuNotice } from './lib/gpuNotice.svelte';
  import { setCursorColor } from './lib/ownCursor';
  import DuelMark from './components/DuelMark.svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { wantsRecording } from './lib/recorder';
  import { playerColor } from './lib/ui';
  import { flat, fullRoom } from './lib/layout';
  import { outWithoutInert } from './lib/leaving';
  import { landing } from './lib/sync/boot.svelte';
  import { CopyPress } from './lib/copyPress.svelte';
  import CopyNote from './components/CopyNote.svelte';

  /** Shown again after a crash (Root.svelte). */
  let { recovered = false }: { recovered?: boolean } = $props();

  // A game the page reloaded on is picked up before anything here reads the
  // session, so the first screen is the game's own (`shown` below), coming in
  // by itself, rather than the start page mounting and fading out for it.
  // (Not after a crash (Root.svelte): what was there is still there, or was left on purpose.)
  if (!untrack(() => recovered)) untrack(() => session.resume());

  // Beta and dev only: ?record keeps how this player plays, for the room bots (lib/recorder.ts).
  let recording = $state(wantsRecording());
  /** The room code in the header, copied as every code a player passes on is (one shows at a time). */
  const codePress = new CopyPress(() => session.code ?? '', 'Room code copied');
  let confirmLeave = $state(false);
  // With a seat in an online room, lobby included, this device's own pointer takes its
  // player's colour, as the others see it (lib/ownCursor.ts); otherwise it's old gold.
  const seat = $derived(session.mode === 'host' || session.mode === 'client' ? session.state?.players.find((p) => p.id === session.myPlayerId) : undefined);
  $effect(() => setCursorColor(seat ? playerColor(seat.hue) : undefined));
  let headerHeight = $state(0);
  let shell: HTMLElement;

  /**
   * Dev only: when a shake starts, warns about anything position: fixed in the
   * shell. The shake's translate makes the shell its containing block, so it
   * would shake along and be placed against the scrolled shell, not the viewport.
   */
  function warnFixedInShell(shell: HTMLElement) {
    const warned = new WeakSet<Element>();
    let moving = false;
    const watch = new MutationObserver(() => {
      const was = moving;
      moving = !!shell.style.translate;
      if (!moving || was) return;
      for (const el of shell.querySelectorAll('*')) {
        if (warned.has(el) || getComputedStyle(el).position !== 'fixed') continue;
        warned.add(el);
        console.warn('A fixed element inside .shell moves with camera shake; render it with use:portal (lib/portal.ts).', el);
      }
    });
    watch.observe(shell, { attributes: true, attributeFilter: ['style'] });
    return () => watch.disconnect();
  }

  onMount(() => {
    // Camera shake moves the UI (#app clips it, so it can't add scrolling).
    // Anything fixed to the viewport must live outside .shell: App's own
    // overlays sit after it, and the screens' go to <body> with use:portal.
    const undo = shakeTarget(shell, 1);
    const unwatch = import.meta.env.DEV ? warnFixedInShell(shell) : () => {};
    // The keyboard's own names for its keys, for the answers' seals (lib/keys.ts keyName).
    readLayout();
    return () => {
      undo();
      unwatch();
    };
  });

  const gs = $derived(session.state);
  // The codex opens from the start page only: in a room it would be a cheat sheet.
  // The settings are a page there too; in a room, the header's gear opens
  // them over the game instead, which runs on beneath (settingsOver).
  const codexAllowed = $derived(!session.mode || !gs);
  const screen = $derived(
    codexRoute.open && codexAllowed
      ? 'codex'
      : settingsRoute.open && codexAllowed
        ? 'settings'
        : !session.mode || !gs
        ? 'home'
        : gs.phase === 'lobby'
          ? 'lobby'
          : gs.phase === 'over'
            ? 'over'
            : 'game',
  );
  // A room was joined or resumed meanwhile: back to it.
  $effect(() => {
    if (codexRoute.open && !codexAllowed) closeCodex();
  });
  const settingsOver = $derived(settingsRoute.open && !codexAllowed);
  // The room ended (left, closed, kicked) with the settings open over it: they
  // go with it, to the start page, not on as the settings page. (Dropped, not
  // gone back from: the entry before is the room's address.) So does the
  // question whether to leave: there is nothing left to leave, and its Leave
  // would take down the notice saying why the room is gone.
  let wasInRoom = untrack(() => !codexAllowed);
  $effect(() => {
    const inRoom = !codexAllowed;
    if (wasInRoom && !inRoom)
      untrack(() => {
        settingsRoute.drop();
        confirmLeave = false;
      });
    wasInRoom = inRoom;
  });
  const codex = $derived(screen === 'codex');
  /** A page over the start page (the codex, the settings), which the header closes. */
  const page = $derived(screen === 'codex' || screen === 'settings');
  const closePage = () => (codex ? closeCodex() : closeSettings());

  // Desktop players not yet fullscreen get a tip to go fullscreen, and phone
  // and tablet players one to add the game to the home screen, a few seconds
  // into any screen but a question's (see lib/fullscreenTip.ts).
  const fullscreenTip = watchFullscreenTip();
  $effect(() => fullscreenTip.stop);
  // Whoever's browser draws without the GPU is told how to switch it back
  // on, in a dialog, on the same calm screens (see lib/gpuNotice.svelte.ts).
  const gpuWatch = watchGpuNotice();
  $effect(() => gpuWatch.stop);
  $effect(() => {
    const calm = screen !== 'game';
    // Untracked: taking a notice down writes the toast list, which mustn't rerun this.
    untrack(() => {
      fullscreenTip.calm(calm);
      gpuWatch.calm(calm);
    });
  });

  // Delve: the scene descends with the run, and holds its depth on the end screen
  // (a screenshot shows how deep it went); everywhere else it is the surface.
  // The ambience follows it down.
  $effect(() => {
    const depth = gs?.delve && (screen === 'game' || screen === 'over') ? gs.round : 0;
    setDescent(depth);
    depthAmbience(depth);
  });
  // Delve: an Azurite Vein being dug has a scene of its own (lib/vein.ts), a
  // sound of its own (a tunnel off the zone, the zone behind it), and its
  // ground trembles (lib/tremor.ts).
  $effect(() => {
    const dug = screen === 'game' && inVein(gs);
    setVein(dug);
    veinAmbience(dug ? veinStrike(gs) : 0);
    veinTremor(dug);
  });
  // Delve on its way (chosen in the lobby, a Delve room joined, a run picked
  // up, or one begun from a shared link): the backdrop builds its Delve
  // programs now, in the background, and its light is worked out (in a
  // worker, lib/lightsAhead.ts), so they're ready when the run starts.
  $effect(() => {
    if (!gs || (gs.settings.mode !== 'delve' && !gs.delve)) return;
    wantDelveBackdrop();
    wantDelveLights();
  });
  // Delve: a new zone's cards on their way (lib/dealing.svelte.ts). Set
  // before the DOM updates, so neither the header's depth nor the stage
  // shows the new depth for a frame first.
  $effect.pre(() => followDeal(gs ?? null, session.hostNow()));
  // Delve: each new depth sinks the scene a little further as its cards are
  // dealt (not the run's first, nor the same depth's dealt again after a
  // miss; see dealtDeeper). Into a new zone much further, with
  // the zone's sound and its title card, its cards dealt as it lands
  // (DelveState.dealAt).
  let lastDealt: Dealt | undefined;
  $effect(() => {
    // (A Sulphite rush has no cards between its questions: each of them deeper sinks it as it is asked, its
    // steps two depths, so a zone's first may be stepped over: zoneEntered, from the depth dealt before.)
    if (!gs?.delve || screen !== 'game' || (gs.phase !== 'choosing' && !(gs.phase === 'question' && gs.question?.rush))) return;
    const now = { run: gs.delve.startedAt, depth: gs.round };
    if (dealtDeeper(lastDealt, now)) {
      const from = lastDealt!.depth;
      const zone = zoneEntered(from, now.depth) !== null;
      const s = gs;
      // A Sulphite rush (lib/rushScene.ts): each step down its own plunge, a zone on the way
      // for as long as the rush holds its next question (RushTuning.zone); its last, braking to rest.
      const rushing = s.phase === 'question' && !!s.question?.rush;
      const hold = rushing && zone ? untrack(() => dealIn(s, session.hostNow())) : 0;
      // (Held as long as an offer's arrival, the zone's own plunge with its sound whole; held shorter, the rush's own, the sound cut with it.)
      const short = rushing && zone && hold < ZONE_T.FULL;
      if (rushing) plunge(zone, zone ? (short ? rushZonePlunge(hold) : undefined) : RUSH_PLUNGE);
      else if (!zone && rushEnded(s)) plunge(false, RUSH_LAST_PLUNGE);
      else plunge(zone);
      sfx('plunge');
      if (zone) {
        const stop = sfx('stratum');
        // (Cut short with the rush's own hold, as the zone card's sounds are: nothing of it rings on over the question.)
        if (short && stop) setTimeout(stop, Math.max(0, hold - 60));
        untrack(() => beginArrival(s, session.hostNow(), { best: session.spectating ? null : session.bestAtStart, group: isGroupRun(s), from }));
      }
    }
    lastDealt = now;
  });
  // A Sulphite rush (lib/rushScene.ts) is a ride: on from its
  // first question to its last answer's reveal, read from the state (so a
  // reload or the run's end stops it), gathering speed as it goes.
  const ride = $derived.by(() => {
    if (!gs?.delve || screen !== 'game') return null;
    const r = rushOf(gs);
    if (r?.on) return (r.length - r.on.left) / r.length;
    return gs.phase === 'reveal' && gs.question?.rush && r?.done ? 1 : null;
  });
  $effect(() => {
    const k = ride;
    untrack(() => rushRide(k !== null, k ?? 0));
  });
  // Its beats, as seen happening (not on a reload): the sulphite catching as
  // its card is taken, a surge with each step down and a falter with each
  // miss, and its end, landing where it took the run.
  let rushSeen: { run: number; phase: string; round: number; rush: boolean } | null = null;
  $effect(() => {
    const s = gs;
    if (!s?.delve || screen !== 'game') {
      rushSeen = null;
      return;
    }
    const prev = rushSeen;
    const now = { run: s.delve.startedAt, phase: s.phase, round: s.round, rush: !!s.question?.rush };
    rushSeen = now;
    if (!prev || prev.run !== now.run || prev.phase === now.phase) return;
    untrack(() => {
      if (prev.phase === 'choosing' && now.phase === 'question' && now.rush) rushIgnite();
      else if (prev.phase === 'question' && now.phase === 'reveal' && now.rush && s.reveal && !s.reveal.correct && rushOf(s)?.on) rushStep(false);
      else if (prev.phase === 'reveal' && prev.rush && now.phase === 'question' && now.rush && now.round > prev.round) rushStep(true);
      else if (prev.phase === 'reveal' && prev.rush && now.phase === 'choosing') {
        const end = rushEnded(s);
        // (Into a new zone, its arrival is the end's moment: the ride eases to rest under the plunge.)
        if (end && zoneEntered(end.last, s.round) === null) rushLand(end.to > end.last ? RUSH_LAND_S : RUSH_HALT_S);
      }
    });
  });
  // A zone's card belongs to the game it came in: leaving it, the card goes.
  $effect(() => {
    if (screen !== 'game' || !gs?.delve) untrack(endArrival);
  });
  /** The zone card under way, while the stage waits for its cards (and only for the run and depth it came for). */
  const zoneCard = $derived(
    arrival.card && screen === 'game' && dealing.held && gs?.delve?.startedAt === arrival.card.run && gs.round === arrival.card.depth ? arrival.card : null,
  );

  /**
   * The zone card whose letterbox has closed over the header (its key): the
   * line there takes the zone's depth and name then, at once and unseen,
   * rather than at the deal (shownRound), after the bars have opened again.
   * The card has just announced them.
   */
  let barsShut = $state<string | null>(null);
  $effect(() => {
    const c = zoneCard;
    if (!c) return;
    const shut = c.t0 + (c.tl.mode !== 'full' ? 900 : ZONE_T.BARS + ZONE_T.BARS_MS) + 50;
    const t = setTimeout(() => (barsShut = c.key), Math.max(0, shut - performance.now()));
    return () => clearTimeout(t);
  });
  /** The header's line is behind the zone card's bars: what changes there changes at once. */
  const underBars = () => !!zoneCard && barsShut === zoneCard.key;
  /** The depth the header's line shows: the one dealt (shownRound), or under the closed bars already the zone's. */
  const metaRound = (s: NonNullable<typeof gs>) => (underBars() ? s.round : shownRound(s));

  /** How long the outgoing screen takes to go (the .screen transition below). */
  const SCREEN_OUT_MS = 130;
  /** And the incoming one to come in. */
  const SCREEN_IN_MS = 380;
  /**
   * Screens swap as a step through a doorway: going deeper (into a page, a
   * room, a game, its end) the screen there passes by, swelling a little
   * as it fades, and the next comes up to meet the player from beyond; back
   * out to the start page, the other way round. Between them a lamp's
   * light swells behind the middle of the screen, in the WebGL backdrop
   * (lib/lights.ts, dithered there), peaking as the next screen arrives.
   *
   * One screen at a time: the next mounts only once the last has gone
   * (`shown` is null meanwhile), so its own entrance (the start page's
   * staggered rows, the categories dealt, the end screen's reveal) plays
   * from the moment it shows, not half under the one going. (A screen's
   * entrance is `|global`: a local transition made with the block it is in
   * never plays, and a screen's parts are made with it.)
   */
  let shown = $state<typeof screen | null>(untrack(() => screen));
  let back = false;
  $effect.pre(() => {
    const s = screen;
    untrack(() => {
      if (shown === null || shown === s) return;
      back = s === 'home';
      shown = null;
    });
  });
  /** The last screen has gone: the next one comes in (also from a timer, should its end never come). */
  function arrive() {
    if (shown !== null) return;
    // (The way it comes in: the screen may have changed again while the last went.)
    back = screen === 'home';
    shown = screen;
  }
  $effect(() => {
    if (shown !== null) return;
    const t = setTimeout(arrive, SCREEN_OUT_MS + 400);
    return () => clearTimeout(t);
  });
  /**
   * While screens swap, neither sizes the page: each fills the window
   * (below the header, which comes or goes in the meantime) and what is
   * longer is cut off there, out of sight anyway. Nor does a bar docked to
   * the bottom (lib/layout.ts) pad the page meanwhile: the lobby's arrives
   * as it mounts, and would lift its content as it comes in. So the swap
   * never stretches or scrolls either screen; it moves only as it means
   * to, about the middle of the window. Once in, the screen sizes the page
   * again (screenIn's end).
   */
  let swapping = $state(false);
  function hold(node: HTMLElement, on: boolean) {
    node.style.contain = on ? 'size' : '';
    node.style.overflow = on ? 'clip' : '';
  }
  /** The first screen comes in by itself, its own entrance alone: the swap is for moving between them. */
  let swapped = false;
  function screenOut(node: HTMLElement): TransitionConfig {
    // (Going as the next comes: the empty one standing in.)
    if (shown !== null) return {};
    swapped = true;
    swapping = true;
    hold(node, true);
    // Held still (lib/motion.svelte.ts): a plain fade, no light.
    if (motion.still) return plainFade(node, { duration: 120 });
    const grow = back ? -0.02 : 0.025;
    light({ x: innerWidth / 2, y: innerHeight * 0.45 }, { color: [1, 0.64, 0.3], radius: Math.hypot(innerWidth, innerHeight) * 0.3, intensity: 0.2, attack: 0.24, hold: 0.04, decay: 0.9 });
    return { duration: SCREEN_OUT_MS, easing: cubicIn, css: (t, u) => `opacity: ${t}; transform: scale(${1 + grow * u}); transform-origin: 50% 45%` };
  }
  function screenIn(node: HTMLElement): TransitionConfig {
    // (Coming as the last goes: the empty one standing in.)
    if (!swapped || shown === null) return {};
    hold(node, true);
    if (motion.still) return plainFade(node, { duration: 200 });
    const from = back ? 0.02 : -0.02;
    return {
      duration: SCREEN_IN_MS,
      css: (t, u) => `opacity: ${cubicOut(Math.min(1, t * 2))}; transform: scale(${1 + from * (1 - quintOut(t))}); transform-origin: 50% 45%`,
    };
  }
  /**
   * Every screen is scaled up alike on large windows (lib/stage.ts), header
   * and all, so moving between them never changes the scale. Set on the root,
   * for the shell and for what sits outside it (dialogs, toasts, overlays).
   */
  let winW = $state(innerWidth);
  let winH = $state(innerHeight);
  const zoom = $derived(stageZoom(winW, winH));
  $effect(() => document.documentElement.style.setProperty('--stage-zoom', String(zoom)));
  /**
   * The header and the legal links under the screen (the start page has
   * its own) come and go with the start page, but only once the outgoing
   * screen has faded: in the meantime they would squeeze or stretch it, and
   * the start page's centred content would move. Its fade's end sets them
   * (the .screen's outroend), not a timer, which a busy first frame of the
   * new screen can beat; the timer is only a fallback.
   */
  /**
   * A game on a phone on its side: the scoreboard (Scoreboard.svelte) rides
   * in the header's row, where the name stood, so the question gets that
   * row's height; the room code makes way for it (the lobby has it).
   * `--header-right` is how much of the row's right end the round and the
   * buttons take, which the scoreboard keeps clear of.
   */
  const folded = $derived(screen === 'game' && flat.current);
  let headerEl = $state<HTMLElement>();
  let metaEl = $state<HTMLElement>();
  $effect(() => {
    const root = document.documentElement.style;
    if (!folded || !headerEl || !metaEl) {
      root.removeProperty('--header-right');
      return;
    }
    const [h, m] = [headerEl, metaEl];
    const set = () => root.setProperty('--header-right', `${(ownRect(h).right - ownRect(m).left).toFixed(2)}px`);
    const ro = new ResizeObserver(set);
    ro.observe(h);
    ro.observe(m);
    return () => {
      ro.disconnect();
      root.removeProperty('--header-right');
    };
  });
  let headerOn = $state(untrack(() => screen !== 'home'));
  /**
   * The screen the header is for: the start page has none, and the header
   * stays a moment as it comes in (headerOn), so it keeps the one it had,
   * or a page closing would show a room's gear and leave until it goes.
   */
  let headerFor = $state(untrack(() => screen));
  $effect.pre(() => {
    if (screen !== 'home') headerFor = screen;
  });
  const headerPage = $derived(headerFor === 'codex' || headerFor === 'settings');
  /** A window past a phone's, where the header may have room for PoE2's 1.0 (.launch): only there is it on the page at all (hidden still where the buttons' side is too narrow). */
  const launchRoom = new MediaQuery('(min-width: 641px) and (min-height: 501px)');
  /** Its own chunk, with its engraving (the start page's too, Home.svelte). */
  const loadLaunch = () => import('./components/LaunchCountdown.svelte');
  /**
   * The screen the header's line (the round, the room) is for: the one
   * showing, held while the last one goes and changed as the next arrives
   * (arrive()), so it never runs ahead of the screen it describes. The start
   * page has none: the header keeps the line it had as it goes.
   */
  let metaFor = $state(untrack(() => screen));
  $effect.pre(() => {
    if (shown !== null && shown !== 'home') metaFor = shown;
  });
  /** How long the header's line takes to change. */
  const META_MS = 250;
  /** What the header's line says: Delve's depth, the round, that it's played on this device, the room's code, or nothing (a room's lobby online: its code is big below it). */
  const metaSays = $derived(
    gs?.delve && (metaFor === 'game' || metaFor === 'over')
      ? 'delve'
      : gs && metaFor === 'game'
        ? 'round'
        : session.mode === 'local' || session.hereOnly
          ? 'here'
          : session.code && metaFor !== 'lobby'
            ? 'room'
            : null,
  );
  /** The header's line empty, so PoE2's 1.0 has room beside the buttons on any screen, a phone's too. */
  const launchBare = $derived(metaSays === null);
  /** A line going, fading where it stood (centred, as the next one is). */
  const metaOut = (node: Element) => plainFade(node, calm({ duration: META_MS }));
  /**
   * The next line coming, fading in where it goes. What both lines say (the
   * room code, Delve: marked data-keep) isn't faded out and in again a little
   * way off: the old one is hidden and the new one glides there from where
   * the old one stood, as the line grows or shrinks about it.
   */
  function metaIn(node: HTMLElement): TransitionConfig {
    if (motion.still) return plainFade(node, calm({ duration: META_MS }));
    const old = [...(node.parentElement?.children ?? [])].find((c) => c !== node && c.classList.contains('meta-line'));
    const was = old?.querySelector<HTMLElement>('[data-keep]');
    const keep = node.querySelector<HTMLElement>('[data-keep]');
    if (!was || !keep || was.textContent !== keep.textContent) return plainFade(node, { duration: META_MS });
    const dx = ownRect(was).left - ownRect(keep).left;
    was.style.visibility = 'hidden';
    const timing = { duration: META_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
    if (Math.abs(dx) > 0.5) keep.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], timing);
    for (const c of node.children) if (c !== keep) c.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, easing: 'linear' });
    return { duration: META_MS };
  }
  /**
   * A number changing: the old one rises out as the new one rises in under
   * it. Its figures are all as wide (.fig), so a number with as many keeps
   * the line's width; one with more or fewer (9 to 10) eases the line to its
   * new width as it rolls, rather than stepping there.
   */
  function roll(node: HTMLElement, { out = false } = {}): TransitionConfig {
    const { duration } = calm({ duration: underBars() ? 0 : 200 });
    const by = out ? -4 : 4;
    if (!out) easeWidth(node, duration);
    return { duration, easing: cubicOut, css: (t, u) => `opacity: ${t}; transform: translateY(${u * by}px)` };
  }
  /**
   * What comes in (`node`) where something else is going, the two in one
   * place: the place eases from the width of the one going to the width of
   * the one coming, so the line about it moves there rather than stepping.
   * (Not where the place has a width of its own, as the zone does on a phone,
   * on a line of its own.)
   */
  function easeWidth(node: HTMLElement, duration: number) {
    const box = node.parentElement;
    const old = box && [...box.children].find((c): c is HTMLElement => c !== node && c instanceof HTMLElement);
    if (!box || !old || !duration) return;
    const [from, to] = [ownRect(old).width, ownRect(node).width];
    if (Math.abs(from - to) < 0.5 || Math.abs(ownRect(box).width - Math.max(from, to)) > 0.5) return;
    box.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' });
  }
  /** A new zone's name (after a zone card, already there under its bars): the place for it eases to its width as the last one fades, and it fades in once it's announced. */
  function zoneIn(node: HTMLElement): TransitionConfig {
    // (Under the zone card's bars, unseen: at once.)
    if (underBars()) return {};
    easeWidth(node, calm({ duration: 500 }).duration);
    return plainFade(node, calm({ duration: 900, delay: 500 }));
  }
  const zoneOut = (node: Element) => (underBars() ? {} : plainFade(node, calm({ duration: 300 })));
  const showHeader = () => (headerOn = screen !== 'home');
  $effect(() => {
    if (screen !== 'home' === untrack(() => headerOn)) return;
    const t = setTimeout(showHeader, SCREEN_OUT_MS + 500);
    return () => clearTimeout(t);
  });

  // The codex page is its own chunk: fetch it ahead, so opening it doesn't wait.
  // Its fonts and the tooltips' too (lib/fontsAhead.ts), so they don't lay
  // the codex out again as it opens; opened before they're in, it waits for
  // them a moment (at most a quarter of a second).
  // A fetch that fails says the page couldn't be loaded (pageLost), and
  // opening the codex again fetches it again (a dropped connection may be
  // back): not by the same import, which the browser keeps failed, but under
  // an address of its own (lib/chunkRetry.ts). Each failure is counted all
  // the same (countFailedImport), as it would be uncaught: most often a page
  // left open across a deploy, which no fetch brings back; the Reload does.
  // (Fetched ahead too, last in the queue below: a failure there waits for
  // the codex to be opened.)
  const fetchCodexPage = retried(() => import('./components/Codex.svelte'), countFailedImport, 'Codex');
  let codexPage: Promise<typeof import('./components/Codex.svelte')> | null = null;
  const loadCodexPage = () =>
    (codexPage ??= Promise.all([fetchCodexPage(), Promise.race([loadFonts(), new Promise((r) => setTimeout(r, 250))])]).then(
      ([page]) => page,
      (e) => {
        codexPage = null;
        throw e;
      },
    ));
  // The settings page, a chunk of its own too: fetched again and counted as the codex's is.
  const loadSettingsPage = retried(() => import('./components/Settings.svelte'), countFailedImport, 'Settings');
  // The graphics notice's dialog comes by itself, so nobody is there to ask
  // for it again: one that failed takes the notice down, and the next calm
  // screen (or the settings' line) fetches it afresh.
  const loadGpuDialog = retried(
    () => import('./components/GpuDialog.svelte'),
    (e) => {
      countFailedImport(e);
      gpuNotice.open = false;
    },
  );

  // A room's screens (the lobby and the other players' pointers; a question,
  // a zone's card, the end of a game) are chunks of their own, so the start
  // page loads and runs without them: on a first visit everything in the
  // startup script is downloaded before the page shows at all, which on a
  // phone on a busy Wi-Fi is seconds. Fetched once the start page has
  // settled, or on the way into a room (below). A fetch that fails is tried
  // once more while a room is open (a dropped connection may be back), but
  // no more: some browsers keep a module that failed as failed, and a deploy
  // that replaced the chunk fails every time. After that, only a reload
  // brings it, which the screen offers (a room carries on through one).
  // Each failure is counted as the codex's is (countFailedImport).
  let Lobby = $state<typeof import('./components/Lobby.svelte').default | null>(null);
  let PeerCursors = $state<typeof import('./components/PeerCursors.svelte').default | null>(null);
  let Game = $state<Component | null>(null);
  let GameOver = $state<Component | null>(null);
  let ZoneCard = $state<typeof import('./components/zonecard/ZoneCard.svelte').default | null>(null);
  let gamePagesLost = $state(false);
  const inRoom = () => screen !== 'home' && screen !== 'codex' && screen !== 'settings';
  /** Loads some of the room's screens (`load` sets them) once, tried again as above should it fail. */
  function roomPages(load: () => Promise<unknown>) {
    let loading: Promise<unknown> | null = null;
    let failed = 0;
    const get = (): Promise<unknown> =>
      (loading ??= load().catch((e) => {
        countFailedImport(e);
        if (++failed < 2) {
          loading = null;
          setTimeout(() => inRoom() && get(), 1000);
        } else if (!gamePagesLost) {
          gamePagesLost = true;
          toasts.show("Part of the game couldn’t be loaded. Reload the page to carry on.", 'error', { title: 'Loading failed' });
        }
      }));
    return get;
  }
  const loadLobby = roomPages(() =>
    Promise.all([
      import('./components/Lobby.svelte').then((m) => (Lobby = m.default)),
      import('./components/PeerCursors.svelte').then((m) => (PeerCursors = m.default)),
    ]),
  );
  // (A zone's card comes with the question it opens on, never without.)
  const loadGamePages = roomPages(() =>
    Promise.all([
      Promise.all([import('./components/Game.svelte'), import('./components/zonecard/ZoneCard.svelte')]).then(([g, z]) => {
        ZoneCard = z.default;
        Game = g.default;
      }),
      import('./components/GameOver.svelte').then((m) => (GameOver = m.default)),
    ]),
  );
  // Ahead, one at a time once the page has settled (lib/settled.ts), in the
  // order they're likeliest wanted: what a new game or a join waits for (the
  // lobby, PeerJS), the game's screens, Ed25519 (for the owner's rooms,
  // lib/ownerKey.ts), the faces the lobby, the codex and the item windows
  // use, the codex. (All of it from here: anything queued as the page starts, before
  // App has mounted, would go ahead of the lobby.)
  onMount(() => {
    const undo = [whenSettled(loadLobby), preloadPeerJs(), whenSettled(loadGamePages), preloadEd25519(), loadFontsAhead(), whenSettled(fetchCodexPage), whenSettled(loadSettingsPage)];
    return () => undo.forEach((f) => f());
  });
  // From the moment a room is being made or joined, while it still connects:
  // the lobby first, and the game's screens only once it's in, and online
  // PeerJS too (the room is opened or joined through it). On a phone on a
  // busy Wi-Fi they'd share the link with what the lobby waits for. A game
  // under way already (a reload, a resume) has them all at once. The lobby's
  // face comes at once either way, its room code and avatars being set in it
  // (lib/fontsAhead.ts); the other faces wait for the queue above, which
  // loads it again for nothing.
  $effect(() => {
    if (!inRoom() && !session.mode) return;
    untrack(loadRoomFonts);
    if (screen === 'game' || screen === 'over') {
      untrack(loadLobby);
      untrack(loadGamePages);
      return;
    }
    const online = session.mode === 'host' || session.mode === 'client';
    untrack(() => void Promise.all([loadLobby(), online && loadPeerJsCode().catch(() => {})]).then(loadGamePages));
  });

  // Each screen starts at the top (a guest who scrolled down to the join
  // form shouldn't land halfway down the lobby). Asked only when it's not
  // there already: scrolling has the browser lay the new screen out on the
  // spot, as it mounts (lib/pageScroll.ts).
  $effect(() => {
    void screen;
    if (pageScroll()[1]) window.scrollTo({ top: 0 });
  });

  /** The player's mute and settings keys (lib/keys.ts), anywhere but in a field. */
  function anywhereKeys(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing(e)) return;
    const action = actionOf(e);
    // Open, the settings close on their key or Escape (whatever else Escape
    // is bound to), if nothing in them had it.
    if (settingsRoute.open && (action === 'settings' || e.key === 'Escape')) {
      if (!e.defaultPrevented) {
        e.preventDefault();
        sfx('key', { from: { from: document.querySelector(settingsClose()) } });
        closeSettings();
      }
      return;
    }
    if (action === 'mute') {
      e.preventDefault();
      toggleMute();
      return;
    }
    if (settingsRoute.open) return;
    if (action !== 'settings' || codexRoute.open) return;
    // Escape closes whatever is open first: a dialog or an item's window now,
    // or (heard once every handler has had the key) a row of the start page
    // or an armed kick, whose handlers take it.
    if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
    setTimeout(() => {
      if (e.defaultPrevented || settingsRoute.open) return;
      // A key's press, from the gear its click would come from (none on the start page: centred).
      sfx('key', { from: { from: document.querySelector('[data-cursor="gear"]') } });
      openSettings();
    });
  }

  /** The browser's Back's doing, heard (backSound) from the button the mouse would have pressed. */
  const backAt = (sel: string, root: ParentNode = document) => sfx(backSound(), { from: { from: root.querySelector(sel) } });
  /** The settings' ✕: in the header on their page, on their sheet over a game. */
  const settingsClose = () => (codexAllowed ? '.tools .icon-btn' : '.settings-over .icon-btn');
  // The browser's Back closing the settings or the codex sounds as their ✕ does.
  settingsRoute.onBack = () => backAt(settingsClose());
  codexRoute.onBack = () => backAt('.tools .icon-btn');

  let soundToast: number | null = null;
  /** The mute key: the sound off, or back on (at half, were it all the way down), said in a notice since nothing else on screen shows it. */
  function toggleMute() {
    const off = !(isMuted() || getVolume() === 0);
    if (off) setMuted(true);
    else {
      if (getVolume() === 0) setVolume(0.5);
      setMuted(false);
      // The key's press: the first thing heard, now there's sound again.
      sfx('key');
    }
    const key = keybinds.map.mute[0];
    // One notice for the sound: the last one's taken down for the new.
    if (soundToast !== null) toasts.dismiss(soundToast);
    soundToast = toasts.show(off ? `Press ${key ? keyName(key, keybinds.layout) : 'the mute key'} to turn it back on.` : 'The sound is back on.', 'info', { title: off ? 'Sound off' : 'Sound on' });
  }

  function leave() {
    confirmLeave = false;
    session.leave();
  }

  /** The owner, in someone else's room (session.ownerHere): closes it for everyone; the page leaves once the host says it has. */
  function closeForAll() {
    confirmLeave = false;
    session.closeAsOwner();
  }

  /** A host's: whoever else is in the room (connected players, then spectators). */
  const company = $derived(session.mode === 'host' && gs ? [...gs.players.filter((p) => p.id !== session.myPlayerId && p.connected), ...(gs.spectators ?? [])] : null);
  // A host with nobody else in the room closes it for no one, so there's nothing to confirm in the lobby.
  const alone = $derived(!!company && !company.length);
  /** A host with someone in the room on another device, whom leaving would turn out (those at its own screen leave with it). */
  const othersHere = $derived(!!company?.some((o) => !('local' in o && o.local)));

  function askLeave() {
    if (alone && screen === 'lobby') leave();
    else confirmLeave = true;
  }

  // The browser's back in a room (lib/backGuard.ts): it closes what's open
  // over the game first, and with nothing open asks before leaving, as the
  // header's leave does (or, still joining, gives the join up). The guard
  // goes up as the tap that opens the room sets the session's mode (this runs
  // before that tap's event is done), and only once a page over the start
  // page (the codex, the settings) has gone back to it.
  // Never over the settings' own entry (a room resumed on a reload with them
  // open, as an iPhone reloads a tab left in the background): it goes up
  // under them, opened again over it, so the tap that puts it up loses
  // nothing under it and Back from the guard can't open them under the game.
  backGuard.liftPage = (guard) => settingsRoute.lift(guard);
  $effect(() => backGuard.want(!!session.mode && !page));
  onMount(() => backGuard.asked(() => (codexAllowed ? session.leave() : askLeave())));
  $effect(() => {
    if (confirmLeave) return backGuard.layer(() => (confirmLeave = false));
  });

  /**
   * The legal links keep their place under a game and its result but don't
   * show there. Asking to leave shows them, above the dialog's darkening,
   * so they are two clicks away from anywhere: a copy in the dialog's
   * backdrop, held over the hidden ones as the page scrolls or the game
   * moves on behind the dialog.
   */
  const legalHidden = $derived(screen === 'game');
  let legalNav: HTMLElement | undefined = $state();
  /**
   * Svelte action: the element's height in the shell's px, as a variable on
   * the root (`--<name>`), kept as it changes and kept after it goes: the end
   * of a game lines its panel up with the lobby's from the header's and the
   * lobby's legal links' (GameOver.svelte), the links not showing there.
   * Written only while a component that reads them shows, held meanwhile
   * (lib/shellHeights.svelte.ts says why).
   */
  const heldVars = new Map<string, string>();
  function heightVar(node: HTMLElement, name: string) {
    const set = () => {
      const v = `${ownRect(node).height.toFixed(2)}px`;
      if (!shellHeightsRead()) heldVars.set(name, v);
      else document.documentElement.style.setProperty(`--${name}`, v);
    };
    const ro = new ResizeObserver(set);
    ro.observe(node);
    return { destroy: () => ro.disconnect() };
  }
  $effect(() => {
    if (!shellHeightsRead()) return;
    for (const [name, v] of heldVars) document.documentElement.style.setProperty(`--${name}`, v);
    heldVars.clear();
  });

  function overLegal(node: HTMLElement) {
    let raf = 0;
    const place = () => {
      if (legalNav) {
        // In the shell's px, which the backdrop is zoomed to as well (lib/behindDialog.ts).
        const r = ownRect(legalNav);
        node.style.top = `${r.top}px`;
        node.style.left = `${r.left}px`;
        node.style.width = `${r.width}px`;
      }
      raf = requestAnimationFrame(place);
    };
    place();
    return { destroy: () => cancelAnimationFrame(raf) };
  }
</script>

<Background />
<!-- Delve: the light shrinking at the screen's edges as a question's clock runs down. -->
<Darkness active={!!gs?.delve && screen === 'game'} />

<svelte:window bind:innerWidth={winW} bind:innerHeight={winH} onkeydown={anywhereKeys} />

<div class="shell" class:swapping data-behind-dialog bind:this={shell}>
  <!-- Back to the start page, the header and the links under the screen fade with the screen going (.leaving),
       holding their place till it has gone, when they are taken away (showHeader) and the start page comes. -->
  {#if headerOn}
    <!-- (Out of reach while a zone's card covers it with its bar: no focus lands on what can't be seen.) -->
    <!-- data-cursor: where other players' pointers are placed (PeerCursors) over the header, the same on every screen. -->
    <header data-cursor="header" class:folded class:full={folded && fullRoom(gs?.players.length ?? 0)} class:leaving={screen === 'home'} in:fade|global={calm({ duration: 300 })} bind:this={headerEl} bind:offsetHeight={headerHeight} use:heightVar={'header-h'} inert={!!zoneCard}>
      <button class="brand" data-cursor="brand" onclick={() => (page ? closePage() : askLeave())} title={headerPage ? 'Back to the start' : 'Leave game'}>
        <span class="brand-mark" aria-hidden="true">
          {#each ['', 'hot'] as cls (cls)}
            <svg class={cls} viewBox="20 0 400 391"><path d="M224 390Q255 331 301.0 283.5Q347 236 377 218L407 200L220 -1Q164 31 116.5 82.5Q69 134 50 169L31 204Z" fill="currentColor" /></svg>
          {/each}
        </span>
        <span>PoE2.Quest{#if BETA}{' '}<small class="beta">Beta</small>{:else if LOCAL}{' '}<small class="beta">Local</small>{/if}</span>
      </button>
      <div class="meta" data-cursor="meta" bind:this={metaEl}>
        <!-- Changed with the screen it is for (metaFor), the old line fading as the new one comes. -->
        {#key metaFor}
          <div class="meta-line" in:metaIn out:metaOut>
            {#if metaSays === 'delve' && gs}
              <!-- Delve: no target, just how deep. -->
              {#if folded}
                <!-- (Folded: no room code, the depth and zone alone.) -->
              {:else if session.code && !session.hideCode}
                <span data-keep>Room <b class="code" data-copy {@attach codePress.attach}>{session.code}</b></span>
              {:else}
                <span data-keep>Delve</span>
              {/if}
              {#if session.spectating}
                {#if !folded}<span class="dot">•</span>{/if}
                <span class="spectating" title={session.justWatching ? "You’re watching without playing." : "You’ll play in the next game."}>Spectating</span>
              {/if}
              <!-- The depth as players count it (shownDepth). A run under way at 0
                   names none here: the banner below has its start line (Game.svelte),
                   too long for this line on a phone. -->
              <!-- (Going down into a new zone, the depth before until its cards are dealt: lib/dealing.svelte.ts.) -->
              {@const round = metaRound(gs)}
              {#if metaFor !== 'game' || shownDepth(round) > 0}
                {#if !folded || session.spectating}<span class="dot">•</span>{/if}
                <span class="depth" style:--accent={accentAt(round)} in:fade={{ duration: 600 }}>Depth <b>{@render rolled(shownDepth(round))}</b></span>
              {/if}
              <!-- And the zone it's in, in its colour; a new one fades in as it's announced. -->
              {#if !folded || session.spectating || shownDepth(round) > 0}<span class="dot zone-dot">•</span>{/if}
              <span class="zone-box">
                {#key zoneAt(round)}
                  <span class="zone" style:--accent={accentAt(round)} in:zoneIn out:zoneOut>{zoneAt(round)}</span>
                {/key}
              </span>
            {:else if metaSays === 'round' && gs}
              {#if session.code && !session.hideCode && !folded}
                <span data-keep>Room <b class="code" data-copy {@attach codePress.attach}>{session.code}</b></span>
                <span class="dot">•</span>
              {/if}
              {#if session.spectating}
                <span class="spectating" title={session.justWatching ? "You’re watching without playing." : "You’ll play in the next game."}>Spectating</span>
                <span class="dot">•</span>
              {/if}
              {#if gs.deathmatch}
                <span class="deathmatch"><DuelMark /> Deathmatch</span>
                <span class="dot">•</span>
                <span>Round {@render rolled(gs.deathmatch.round)}</span>
              {:else}
                <span>{gs.settings.mode === 'race' ? 'Question' : 'Round'} {@render rolled(gs.round)}</span>
                <span class="dot target">•</span>
                <span class="target">First to <b>{gs.settings.targetScore}</b></span>
              {/if}
            {:else if metaSays === 'here'}
              <span data-keep>On this device</span>
            {:else if metaSays === 'room'}
              <!-- The lobby shows the code in big letters. (Hidden for streaming, a copy still gives it.) -->
              <span data-keep>Room <b class="code" data-copy {@attach codePress.attach}>{session.hideCode ? '••••••' : session.code}</b></span>
            {/if}
          </div>
        {/key}
        <CopyNote press={codePress} />
      </div>
      <div class="tools">
        <!-- PoE2's 1.0 countdown, drawn, where the header has room for it beside the buttons (as on the start page, Home.svelte); with the line, it comes and goes. -->
        {#if LAUNCH_ON_PAGE && (launchRoom.current || launchBare)}
          <div class="launch" class:bare={launchBare} transition:fade={calm({ duration: META_MS })}>
            {#await loadLaunch() then { default: LaunchCountdown }}<LaunchCountdown quiet />{/await}
          </div>
        {/if}
        {#if headerPage}
          <button class="icon-btn" onclick={closePage} title={headerFor === 'codex' ? 'Close the codex' : 'Close the settings'} aria-label={headerFor === 'codex' ? 'Close the codex' : 'Close the settings'}>
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        {:else}
          <!-- The sound, the effects and the keys, over the game (settingsOver). -->
          <button class="icon-btn" data-cursor="gear" onclick={openSettings} title="Settings" aria-label="Settings">
            <svg viewBox="0 0 24 24"
              ><circle cx="12" cy="12" r="3" /><path
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
              /></svg
            >
          </button>
          <button class="icon-btn" data-cursor="leave" onclick={askLeave} title="Leave" aria-label="Leave game">
            <svg viewBox="0 0 24 24"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" /></svg>
          </button>
        {/if}
      </div>
    </header>
  {/if}

  <main>
    <!-- Other players' pointers, in an online room: the lobby and the game (lib/cursors.ts says when). -->
    {#if (session.mode === 'host' || session.mode === 'client') && session.state && PeerCursors}<PeerCursors />{/if}
    <!-- (A chunk of its own: only the beta's and the dev server's ?record has it.) -->
    {#if recording}
      {#await import('./components/Recorder.svelte') then { default: Recorder }}
        <Recorder onstop={() => (recording = false)} />
      {/await}
    {/if}
    <!-- While the last screen goes (shown null), an empty one stands in, coming and going at once: the next is made
         by the {#key} itself, not by a block made with it, so its own (local) transitions play. -->
    {#key shown}
      <!-- The backdrop follows the swap (data-bs-follow, lib/backdropShadow.ts): the fills it draws stay with it,
           rather than going to CSS and back, a jump in how they look as the screen starts to go or settles.
           Going, it's let go without being made inert, which would restyle and repaint all of it (lib/leaving.ts). -->
      <div
        class="screen"
        data-bs-follow
        use:outWithoutInert
        in:screenIn
        out:screenOut
        onintroend={(e) => {
          if (!shown) return;
          hold(e.currentTarget, false);
          swapping = false;
        }}
        onoutroend={() => {
          showHeader();
          arrive();
        }}
      >
        {#if shown === 'home'}
          <Home />
        {:else if shown === 'lobby'}
          {#if Lobby}<Lobby />{:else}{@render gamePagesWait()}{/if}
        {:else if shown === 'game'}
          {#if Game}<Game />{:else}{@render gamePagesWait()}{/if}
        {:else if shown === 'codex'}
          <!-- Loaded when first opened: most visits never do. -->
          {#await loadCodexPage() then { default: Codex }}
            <Codex />
          {:catch}
            {@render pageLost()}
          {/await}
        {:else if shown === 'settings'}
          <!-- Loaded when first opened, as the codex is. -->
          {#await loadSettingsPage() then { default: Settings }}
            <Settings />
          {:catch}
            {@render pageLost()}
          {/await}
        {:else if shown && GameOver}
          <GameOver />
        {:else if shown}
          {@render gamePagesWait()}
        {/if}
      </div>
    {/key}
  </main>

  <!-- The end of a game closes with the start page's footer, the legal links in it.
       (headerFor: going home from it, these don't come for the moment the header still fades.) -->
  {#if headerOn && headerFor !== 'over'}
    <nav class="legal" class:hidden={legalHidden} class:leaving={screen === 'home'} in:fade|global={calm({ duration: 300 })} aria-label="Legal" bind:this={legalNav} use:heightVar={'legal-h'}>
      {@render legalLinks()}
    </nav>
  {/if}
</div>

<!-- The room's screens still on their way (roomPages), or lost. -->
{#snippet gamePagesWait()}
  {#if gamePagesLost}
    {@render pageLost()}
  {:else}
    <div class="pages-wait">
      <span class="spinner" aria-label="Loading"></span>
    </div>
  {/if}
{/snippet}

<!-- A page's chunk that didn't come (the game's screens, the codex, the settings): a reload brings it. (The codex and
     the settings are fetched again as they're opened again, too: lib/chunkRetry.ts.) -->
{#snippet pageLost()}
  <div class="pages-wait">
    <p>Part of the game couldn’t be loaded.</p>
    <button class="btn primary" onclick={() => location.reload()}>Reload</button>
  </div>
{/snippet}

<!-- A number in the header (the round, the depth) that rolls over as it changes. -->
{#snippet rolled(n: number)}
  <span class="roll">
    {#key n}
      <span in:roll out:roll={{ out: true }}>{#each [...String(n)] as d, i (i)}<span class="fig"><span>{d}</span></span>{/each}</span>
    {/key}
  </span>
{/snippet}

{#snippet legalLinks()}
  <a href={IMPRINT_URL} target="_blank" rel="noopener">Impressum</a>
  <span aria-hidden="true">·</span>
  <a href={PRIVACY_URL} target="_blank" rel="noopener" onclick={openPrivacy}>Datenschutz</a>
{/snippet}

{#if zoneCard && ZoneCard}
  {#key zoneCard.key}
    <ZoneCard a={zoneCard} bar={headerHeight} />
  {/key}
{/if}
<Toasts headerHeight={headerOn ? headerHeight : 0} />
<LegalSheet />

<FxLayer />

<!-- A pairing link another device's QR code brought here: synced only once the player says yes (lib/sync). -->
{#if landing.code}
  {#await import('./components/SyncDialog.svelte') then { default: SyncDialog }}
    <SyncDialog offered={landing.code} onclose={() => (landing.code = null)} />
  {/await}
{/if}

<!-- The browser draws without the GPU: what that does to the game, and how to switch it back on (lib/gpuNotice.svelte.ts). -->
{#if gpuNotice.open}
  {#await loadGpuDialog() then { default: GpuDialog }}
    <GpuDialog />
  {/await}
{/if}

<!-- In a room: the settings over the game, which runs on beneath (the page's keys wait while a dialog is open). -->
{#if settingsOver}
  <!-- Closed by a press that both begins and ends beside the sheet (not a slider's drag let go out there), or Escape. -->
  <div
    class="modal-backdrop settings-over"
    use:dialogBackdrop={{ close: closeSettings, closer: '.icon-btn' }}
    transition:fade={{ duration: 150 }}
    role="presentation"
  >
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="sheet panel" in:dialogIn out:dialogOut onclick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Settings" tabindex="-1">
      <div class="sheet-head">
        <h3>Settings</h3>
        <button class="icon-btn" onclick={closeSettings} title="Close the settings" aria-label="Close the settings">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      {#await loadSettingsPage() then { default: Settings }}
        <Settings over />
      {:catch}
        {@render pageLost()}
      {/await}
    </div>
  </div>
{/if}

{#if confirmLeave}
  <!-- A press beside it or Escape stays, as Stay does. -->
  <div class="modal-backdrop" use:dialogBackdrop={{ close: () => (confirmLeave = false), closer: '.btn.ghost' }} transition:fade={{ duration: 150 }}
    role="presentation"
  >
    {#if legalHidden && legalNav}
      <!-- A link opens in a new tab and the dialog stays. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <nav class="legal lifted" aria-label="Legal" use:overLegal onclick={(e) => e.stopPropagation()}>
        {@render legalLinks()}
      </nav>
    {/if}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      class="modal panel"
      in:dialogIn
      out:dialogOut
      onclick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      tabindex="-1"
    >
      <h3>Leave the game?</h3>
      <p class="muted">
        {#if othersHere}
          You are the host. Leaving closes the room for everyone.
        {:else if session.mode === 'local' || session.mode === 'host'}
          The current game will be lost.
        {:else}
          You can rejoin with the same code while the game is running.
        {/if}
        {#if session.ownerHere}
          As the site’s owner, you can also close the room for everyone in it.
        {/if}
      </p>
      <div class="modal-actions">
        <button class="btn ghost" onclick={() => (confirmLeave = false)}>Stay</button>
        <button class="btn primary" onclick={leave}>Leave</button>
      </div>
      {#if session.ownerHere}
        <div class="modal-actions">
          <button class="btn danger small" onclick={closeForAll}>Close room for everyone</button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  /* The room code: a click or a tap copies it, as every code a player passes
     on (lib/copyPress.svelte.ts). */
  .code {
    cursor: text;
  }
  /* Scaled up on large windows (lib/stage.ts): the window's height in its zoomed pixels. */
  .shell {
    zoom: var(--stage-zoom, 1);
    position: relative;
    z-index: 1;
    min-height: calc(var(--app-h) / var(--stage-zoom, 1));
    display: flex;
    flex-direction: column;
    /* Room at the end for a bar fixed to the bottom of the screen (lib/layout.ts). */
    padding-bottom: var(--dock, 0px);
  }
  .shell.swapping {
    padding-bottom: 0;
  }

  header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    position: relative;
    /* Clear of a camera cutout where the page runs under it: the installed app on Android, fullscreen (public/manifest.webmanifest). */
    padding: calc(0.8rem + env(safe-area-inset-top)) 1.25rem 0.8rem;
    border-bottom: 1px solid rgba(125, 99, 51, 0.22);
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0));
    transition: opacity 0.3s;
  }
  /* Going with the screen, as fast (App's SCREEN_OUT_MS). */
  header.leaving,
  .legal.leaving {
    opacity: 0;
    transition: opacity 0.13s ease-in;
  }
  /* A gold hairline, brightest in the middle, over the header's lower edge. */
  header::after {
    content: '';
    position: absolute;
    left: 10%;
    right: 10%;
    bottom: -1px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(224, 138, 68, 0.55), rgba(241, 217, 155, 0.7), rgba(224, 138, 68, 0.55), transparent);
    pointer-events: none;
  }

  .brand {
    justify-self: start;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    background: none;
    border: 0;
    cursor: pointer;
    font-family: var(--font-title);
    font-weight: 900;
    letter-spacing: 0.14em;
    font-size: 0.9rem;
    color: var(--gold);
    padding: 0.25rem 0;
    text-shadow: 0 0 14px rgba(201, 164, 92, 0.25);
    transition:
      color 0.25s,
      text-shadow 0.25s;
  }
  .brand:hover {
    color: var(--gold-hi);
    text-shadow: 0 0 16px rgba(241, 217, 155, 0.55);
  }
  /* Beta, or Local on the dev server. Phones hide the name and this with it; the start page still says which. */
  .beta {
    margin-left: 0.2em;
    font-family: var(--font-cinzel);
    font-size: 0.62rem;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--unique-hi);
  }
  .brand-mark {
    position: relative;
    flex: none;
    color: var(--unique-hi);
    width: 0.8rem;
    height: 0.72rem;
  }
  .brand-mark svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    filter: drop-shadow(0 0 6px rgba(224, 138, 68, 0.7));
  }
  /* It kindles: a hotter copy on top fades in and out. Fading a layer
     painted once costs nothing per frame, where animating the filter itself
     would repaint it every frame for as long as the header shows. */
  .brand-mark .hot {
    filter: drop-shadow(0 0 10px rgba(255, 150, 70, 0.95)) brightness(1.2);
    opacity: 0;
    animation: kindle 3.2s ease-in-out infinite;
  }
  @keyframes kindle {
    50% {
      opacity: 1;
    }
  }
  /* (Not with the battery saver: the header shows through a whole game.) */
  :global(html[data-saver]) .brand-mark .hot {
    animation: none;
  }

  /* The line in it, and while it changes the one going, in the same place. */
  .meta {
    display: grid;
    align-items: center;
    font-family: var(--font-cinzel);
    font-size: 0.78rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--muted);
  }
  /* Centred in its place, the one going and the one coming alike, so neither moves as the other changes the width. */
  .meta-line {
    grid-area: 1 / 1;
    display: flex;
    justify-content: center;
    gap: 0.55rem;
    align-items: center;
  }
  .meta b {
    color: var(--gold-hi);
  }
  /* A number rolling over: the one going and the one coming in one place. */
  /* The one going and the one coming centred in one place, which eases between their widths (roll()). */
  .roll {
    display: inline-grid;
    justify-items: center;
  }
  .roll > span {
    grid-area: 1 / 1;
    white-space: nowrap;
  }
  /* Each figure as wide as the widest (Cinzel's digits differ in width): every digit,
     unseen and of no height, laid in its place under it. So 1 to 2 or 14 to 15 never changes the line's width. */
  .fig {
    display: inline-grid;
    justify-items: center;
  }
  /* (After the digit: the first item gives the box its baseline, the digit's.) */
  .fig::after {
    content: '0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9';
    grid-area: 1 / 1;
    height: 0;
    overflow: hidden;
    visibility: hidden;
    white-space: pre;
  }
  .fig > span {
    grid-area: 1 / 1;
  }
  .dot {
    color: var(--gold-lo);
  }
  .spectating {
    color: var(--gold-hi);
  }
  /* The depth takes its stratum's colour (descent.ts), as the scene turns into it. */
  .depth b {
    color: var(--accent);
    text-shadow: 0 0 10px color-mix(in srgb, var(--accent) 35%, transparent);
    transition:
      color 1.2s,
      text-shadow 1.2s;
  }
  /* The zone's name, and while it changes the one going, in one place. */
  .zone-box {
    display: inline-grid;
    justify-items: center;
  }
  .zone-box > .zone {
    grid-area: 1 / 1;
  }
  .zone {
    color: color-mix(in srgb, var(--accent) 75%, var(--gold-hi));
    white-space: nowrap;
    transition: color 1.2s;
  }
  .deathmatch {
    color: #ff7a5c;
    font-weight: 700;
    white-space: nowrap;
    text-shadow: 0 0 12px rgba(224, 85, 63, 0.6);
    animation: pulse 1.6s ease-in-out infinite;
  }
  /* (Not with the battery saver: it would pulse for the whole deathmatch.) */
  :global(html[data-saver]) .deathmatch {
    animation: none;
  }

  .tools {
    justify-self: end;
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  /* PoE2's 1.0 countdown, on a window past a phone's (as the start page has it)
     and only where the buttons' side of the header has room for it: that
     side as wide as the brand's (its own width no part of the header's), with
     the drawing and its words beside the buttons, as high as they are, and
     well clear of the line in the middle. */
  .launch {
    display: none;
    margin-right: 1rem;
  }
  @media (min-width: 641px) and (min-height: 501px) {
    .tools {
      justify-self: stretch;
      justify-content: flex-end;
      container: tools / inline-size;
      /* (A container's contents give it no width of its own: the two buttons' at least, however wide the middle.) */
      min-width: calc(2 * 38px + 0.4rem);
    }
  }
  /* (Its widest, the last two hours in minutes: 143 px, its margin, the gaps and the buttons 248, and some to spare for another system's fonts.) */
  @container tools (min-width: 262px) {
    .launch {
      display: block;
    }
  }
  /* Where the line is empty, there on any screen: a phone's header has room for it then too. */
  .launch.bare {
    display: block;
  }
  /* (On a phone, held beside the buttons out of the header's flow: the
     middle takes what the buttons leave, so as it comes or goes with the
     line, the line fading out or in keeps its width and never wraps, nor
     the header grows and shrinks again under it. The gap is its margin.) */
  @media (max-width: 640px) {
    .tools {
      position: relative;
    }
    .launch.bare {
      position: absolute;
      right: 100%;
      top: 50%;
      translate: 0 -50%;
      margin-right: 0.6rem;
    }
  }
  .icon-btn {
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid var(--line);
    border-radius: 50%;
    cursor: pointer;
    color: var(--muted);
    box-shadow: inset 0 1px 0 rgba(255, 220, 150, 0.06);
    transition:
      color 0.2s,
      border-color 0.2s,
      box-shadow 0.25s,
      transform 0.2s var(--ease-out);
  }
  /* On a touch screen a thumb's size to tap (44pt, Apple's least), the button drawn as it is. */
  @media (pointer: coarse) {
    .icon-btn {
      position: relative;
    }
    .icon-btn::before {
      content: '';
      position: absolute;
      inset: -4px;
      border-radius: 50%;
    }
  }
  .icon-btn:hover {
    color: var(--gold-hi);
    border-color: var(--gold-lo);
    box-shadow:
      inset 0 1px 0 rgba(255, 220, 150, 0.1),
      0 0 16px rgba(201, 164, 92, 0.3);
    transform: translateY(-1px);
  }
  .icon-btn:active {
    transform: scale(0.94);
  }
  .icon-btn svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  main {
    flex: 1;
    display: grid;
  }
  .screen {
    grid-area: 1 / 1;
    min-width: 0;
  }
  /* The start page fills the height below the header, not the window's:
     while the header is still up behind it, it must not overflow. */
  .screen:has(> :global(.home)),
  .screen:has(> :global(.over)) {
    display: flex;
    flex-direction: column;
  }

  .pages-wait {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
    padding: 4rem 16px;
    color: var(--muted);
    text-align: center;
  }
  .pages-wait p {
    margin: 0;
  }
  /* Only for a wait long enough to notice. */
  .pages-wait .spinner {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 2px solid rgba(201, 164, 92, 0.15);
    border-top-color: var(--gold);
    animation:
      pages-wait-in 0.3s 0.4s both,
      pages-wait-spin 0.9s linear infinite;
  }
  @keyframes pages-wait-in {
    from {
      opacity: 0;
    }
  }
  @keyframes pages-wait-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .legal {
    display: flex;
    justify-content: center;
    gap: 0.6rem;
    /* At 15px, the foot's 0.2rem less padding keeping the row's height. */
    padding: 0.6rem 1rem 0.8rem;
    font-size: 0.9375rem;
    color: var(--muted);
    transition:
      opacity 0.3s,
      visibility 0s;
  }
  .legal a {
    color: var(--muted);
    text-decoration: none;
  }
  .legal a:hover {
    color: var(--gold-hi);
  }
  /* In a game the links, hidden (two clicks away in the Leave dialog), take
     no height under it, so the game fits the window; nor a click as they
     fade. */
  .legal.hidden {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition:
      opacity 0.3s,
      visibility 0s 0.3s;
  }
  .legal.lifted {
    position: absolute;
    margin: 0;
  }
  .modal-backdrop {
    position: fixed;
    inset: 0;
    /* Below the effects layer (z-index 95), so the dialog's buttons get their
       effects; the page behind dims itself (lib/behindDialog.ts). */
    z-index: 94;
    display: grid;
    place-items: center;
    padding: 1rem;
  }
  /* The settings over a game: as wide as the page's columns, scrolled within when the window is short. */
  .settings-over {
    overflow-y: auto;
    place-items: start center;
  }
  .sheet {
    width: min(960px, 100%);
    /* Centred while it fits; taller than the window, from its top. */
    margin-block: auto;
    padding: 1.1rem 2rem 1.8rem;
    /* Solid, one flat colour (the panel's darker end): the question beneath
       doesn't show through, and a flat fill has no levels to band. */
    background: rgb(20, 16, 12);
  }
  /* A touch screen has no keys to set (Settings.svelte's `keyboard`), only the
     sound and the screen: as wide as those two side by side need, not the keys'
     width across a phone on its side. */
  @media not all and (any-pointer: fine) {
    .sheet {
      width: min(640px, 100%);
    }
  }
  /* The sheet's name, centred over a hairline as a dialog's is; the close at the right. */
  .sheet-head {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding-bottom: 0.8rem;
    border-bottom: 1px solid var(--line);
  }
  .sheet-head h3 {
    grid-column: 2;
    margin: 0;
    font-size: 1.45rem;
    color: var(--gold-hi);
  }
  .sheet-head .icon-btn {
    grid-column: 3;
    justify-self: end;
  }
  /* A phone on its side: closer in, so the settings fit without a scroll. */
  @media (max-height: 500px) {
    .settings-over {
      padding-block: 0.5rem;
    }
    .sheet {
      padding: 0.6rem 1.4rem 0.9rem;
    }
    .sheet-head {
      padding-bottom: 0.45rem;
    }
  }
  .modal {
    width: min(420px, 100%);
    padding: 1.6rem;
    text-align: center;
  }
  .modal h3 {
    color: var(--gold-hi);
    font-size: 1.2rem;
  }
  .modal-actions {
    display: flex;
    gap: 0.75rem;
    justify-content: center;
    margin-top: 1.2rem;
  }

  @media (max-width: 640px) {
    header {
      grid-template-columns: auto 1fr auto;
      gap: 0.5rem;
      padding: calc(0.4rem + env(safe-area-inset-top)) 0.8rem 0.4rem;
    }
    .brand span:last-child {
      display: none;
    }
    .meta-line {
      justify-content: center;
      flex-wrap: wrap;
      font-size: 0.66rem;
      gap: 0.1rem 0.35rem;
    }
    /* Delve: the zone on a line of its own under the depth, a little smaller. */
    .zone-dot {
      display: none;
    }
    .zone-box {
      flex-basis: 100%;
    }
    .zone {
      text-align: center;
      font-size: 0.6rem;
      line-height: 1.2;
    }
  }

  /* A phone on its side (lib/layout.ts `flat`): a slimmer header, clear of
     the notch, so the game below it fits the screen's height (its buttons
     keep their size: a thumb's to tap). */
  @media (orientation: landscape) and (max-height: 500px) and (min-width: 561px) {
    header {
      padding: calc(0.25rem + env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) 0.25rem max(1rem, env(safe-area-inset-left));
    }
    /* In a game (`folded`): the round and the buttons at the row's right end,
       the scoreboard laid over the rest of it (Scoreboard.svelte). */
    header.folded {
      grid-template-columns: 1fr auto auto;
      column-gap: 0.9rem;
    }
    header.folded .brand {
      visibility: hidden;
    }
    header.folded .meta-line {
      gap: 0.45rem;
      letter-spacing: 0.12em;
    }
    /* A full room on a narrower phone: the round alone, the players its room. */
    @media (max-width: 759px) {
      header.full .target {
        display: none;
      }
    }
    .brand {
      white-space: nowrap;
    }
  }
  /* Narrower ones keep the header to one line: the name goes without its Beta, as on phones. */
  @media (orientation: landscape) and (max-height: 500px) and (min-width: 561px) and (max-width: 760px) {
    .beta {
      display: none;
    }
  }
  /* A phone upright (lib/layout.ts `upright`): a game is as tall as the room
     under the header and no taller (Game.svelte fills it). */
  @media (orientation: portrait) and (max-width: 640px) {
    .screen:has(> :global(.game)) {
      display: flex;
      flex-direction: column;
    }
  }

  @keyframes pulse {
    50% {
      opacity: 0.5;
    }
  }
</style>

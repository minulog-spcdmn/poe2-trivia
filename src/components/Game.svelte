<script lang="ts">
  import { fade, fly, scale, slide } from '../lib/transitions';
  import { cubicOut } from 'svelte/easing';
  import { session } from '../lib/session.svelte';
  import { inFrame, onceFontsIn } from '../lib/inFrame';
  import { nameFit } from '../lib/creator';
  import { pageScroll } from '../lib/pageScroll';
  import { playerColor } from '../lib/ui';
  import Scoreboard from './Scoreboard.svelte';
  import ChooseCategory from './ChooseCategory.svelte';
  import QuestionView from './QuestionView.svelte';
  import Avatar from './Avatar.svelte';
  import { shownAura } from '../lib/auraKinds';
  import PlayerName from './PlayerName.svelte';
  import TimerRing from './TimerRing.svelte';
  import { backSound, fireAmbience, sfx } from '../lib/sound';
  import { onMount } from 'svelte';
  import { DEATHMATCH_INTRO, deathmatchIntro, deathmatchMood, gameStart, turnBanner } from '../lib/fx/moments';
  import { stageZoom } from '../lib/stage';
  import { deathmatchRadius, duelArt, warmDuelArt } from '../lib/fx/duelArt';
  import { fxActive, onFxChange, overPage } from '../lib/fx/core';
  import { portal } from '../lib/portal';
  import { flat, phone } from '../lib/layout';
  import { inVein } from '../lib/vein';
  import { REVIVE_FROM, WAY_OUT, delveDepth, digOf, fellAt, findFor, opensZone, isGroupRun, livesOf, questionTimer, reviveProblem, rushEnded, rushOf, shownDepth, standingIds, zoneEntered } from '../lib/delve';
  import { RUSH_HALT_S, RUSH_LAND_S } from '../lib/rushScene';
  import { lineOf } from '../lib/delveStart';
  import { noteLine } from '../lib/delveStartSeen';
  import { revivedText } from '../lib/difficultyText';
  import { accentAt, milestoneAt, rushBrakeAt, stratumName, swing } from '../lib/descent';
  import { deeperThanEver, descended, zoneArrival } from '../lib/fx/moments';
  import { BLAST_IMPACT_MS, BLAST_IN_DELAY_MS, BLAST_IN_MS, blastAway, prepareBlast } from '../lib/blastAway';
  import { untrack } from 'svelte';
  import { clockMs } from '../lib/game';
  import { PICK_IN_MS } from '../lib/delveSession';
  import { calm, motion } from '../lib/motion.svelte';
  import { dealing } from '../lib/dealing.svelte';
  import { arrival, speak } from '../lib/zoneArrival.svelte';
  import { closeItemWindow, itemWindow } from '../lib/itemWindow.svelte';
  import { backGuard } from '../lib/backGuard';
  import ItemWindow from './ItemWindow.svelte';
  import { warmGame } from './gameCircles.svelte';
  import { warmCasts } from '../lib/artShadow';
  import { backdropDropShadow } from '../lib/backdropDropShadow';
  import { outWithoutInert } from '../lib/leaving';
  import { switchedOff } from '../lib/switchedOff';
  import { shatterFossilSeals, stopFossilFlight } from '../lib/fossilFlight';

  const s = $derived(session.state!);
  // The circles behind the coming question and at the game's end, built ahead away from the page.
  $effect(() => warmGame(s));
  const active = $derived(s.players[s.turn]);
  const mine = $derived(session.myTurn);
  const local = $derived(session.mode === 'local');
  // An item opened from a question stays open from one question to the next, until the game ends.
  onMount(() => closeItemWindow);
  // Open, the browser's back closes it before anything under it (lib/backGuard.ts); off
  // as it's closed, not once its flight away is done, so a Back meanwhile isn't lost on it.
  const itemOpen = $derived(!!itemWindow.item);
  $effect(() => {
    if (itemOpen)
      return backGuard.layer(() => {
        // (Back closes it as its ✕ would, and sounds so: backSound.)
        sfx(backSound(), { from: { from: document.querySelector('[aria-labelledby="item-window-name"] .close') } });
        closeItemWindow();
      });
  });
  // The worker that makes the pictures' shadows, loaded and warm before the first question with art waits for it.
  onMount(warmCasts);


  const race = $derived(s.settings.mode === 'race');
  const run = $derived(s.delve ?? null);
  const depth = $derived(delveDepth(s));
  const group = $derived(isGroupRun(s));
  // The question's timer: at the end of the scoreboard's row on phones
  // upright (pinned to the top with it, where a page scrolls), and at the
  // right end of the question's task line otherwise (a phone on its side too, however narrow:
  // its header row keeps its room for the players). Only ever one, so its
  // ticks never double.
  const slim = $derived(phone.current && !flat.current);
  const q = $derived(s.phase === 'question' || s.phase === 'reveal' ? s.question : null);
  /**
   * Delve: a Sulphite rush under way (lib/rushScene.ts): its
   * gauge, a crystal of sulphite for each of its questions, burnt out as each
   * is answered; the one asked burning (at its last reveal, all spent).
   */
  const rush = $derived.by(() => {
    if (!run || !q?.rush) return null;
    const r = rushOf(s);
    if (!r) return null;
    const left = r.on?.left ?? 0;
    return { category: q.category, length: r.length, spent: r.length - left, burning: s.phase === 'question' && left > 0 };
  });

  // Countdown to the automatic skip of a disconnected player's turn.
  let now = $state(Date.now());
  $effect(() => {
    if (!session.skipAt) return;
    now = Date.now();
    const id = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(id);
  });
  // Only while the button still applies: it may be fading out because the
  // player just acted (or came back), and then it must not skip anything.
  const skipTurn = (applies: unknown) => applies && session.dispatch({ type: 'skip' });
  const skipIn = $derived(session.skipAt ? Math.max(0, Math.ceil((session.skipAt - now) / 1000)) : 0);

  // New turn or question: bring the scoreboard and banner back into view
  // (on phones the previous reveal is often scrolled down). Asked only when
  // it's scrolled: a scroll has the browser lay the new turn out there and
  // then, as it mounts (lib/pageScroll.ts).
  let lastTurn = -1;
  $effect(() => {
    const t = s.turnCount;
    if (lastTurn !== -1 && t !== lastTurn && pageScroll()[1] > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
    lastTurn = t;
  });
  const dm = $derived(s.deathmatch);
  const nameOf = (id: string) => s.players.find((p) => p.id === id);

  // Play the deathmatch intro once per deathmatch, on every device.
  let introFor = $state<number | null>(null);
  let introTimer: ReturnType<typeof setTimeout> | null = null;
  /** The game screen has gone (an intro still waiting for its sigil then never shows). */
  let left = false;
  $effect(() => {
    const start = dm?.startedAt;
    if (start === undefined || start === introFor) return;
    introFor = start;
    // (It waits a moment at most for its sigil, painted ahead in a game that
    // could come to this, but not yet in one joined or opened mid-deathmatch.)
    const ready = fxActive() ? Promise.race([duelArt(), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
    void ready.then(() => {
      if (left || introFor !== start) return;
      introR = deathmatchRadius() / stageZoom(innerWidth, innerHeight);
      showIntro = true;
      sfx('deathmatch');
      if (introTimer) clearTimeout(introTimer);
      introTimer = setTimeout(() => (showIntro = false), DEATHMATCH_INTRO * 1000);
    });
  });
  let showIntro = $state(false);
  // Its card is laid out to its sigil's radius, in the card's own px (under the stage's zoom), its title on the sigil's centre.
  let introR = $state(0);
  const faceSize = $derived(Math.round(Math.max(40, Math.min(72, introR * 0.2))));
  // A new game (or joining one): a wave of light.
  onMount(() => {
    gameStart();
    return () => {
      left = true;
      if (introTimer) clearTimeout(introTimer);
      deathmatchMood(false);
      fireAmbience(false);
      // A fossil being shown (lib/fossilFlight.ts) hangs on the page, not the game: it goes with the game.
      stopFossilFlight();
    };
  });

  // A game to a target with more than one player can end in a tie, and a
  // deathmatch: its sigil is painted ahead, away from the page (once the
  // effects are on, and again should they come on later).
  const canTie = $derived(!s.delve && s.players.length > 1);
  $effect(() => {
    if (!canTie) return;
    const warm = () => fxActive() && warmDuelArt();
    warm();
    return onFxChange(warm);
  });

  // The whole scene turns crimson, and a fire roars, for as long as a deathmatch lasts.
  $effect(() => deathmatchMood(!!dm));
  $effect(() => fireAmbience(!!dm));

  // One colour for the banner's rules and glow and for its effects, which can't
  // read CSS variables (so the race colour is --unique-hi written out).
  // Delve together has no player on turn: the banner takes the depth's colour.
  const bannerColor = $derived(dm ? '#e0553f' : race ? '#e08a44' : run && group ? accentAt(depth) : playerColor(active.hue));
  const bannerBig = $derived(race || mine || group);

  /** Svelte action: the turn banner's entrance. Runs once per turn (the stage is keyed). */
  function bannerFx(node: HTMLElement, o: { color: string; big: boolean }) {
    const t = setTimeout(() => turnBanner(node, o.color, o.big));
    return { destroy: () => clearTimeout(t) };
  }

  /**
   * Svelte action: the banner's line kept to the screen's width, its size
   * shrunk as far as it must (as GameOver's headline is): a long name's turn
   * would run off both edges of an upright phone. The rules beside it keep
   * their least width. A line that fits is left at its size.
   */
  function bannerFit(node: HTMLElement, _title: string) {
    const banner = node.parentElement!;
    const size = () => {
      node.style.fontSize = '';
      const gap = parseFloat(getComputedStyle(banner).columnGap) || 0;
      const rule = node.previousElementSibling ? parseFloat(getComputedStyle(node.previousElementSibling).minWidth) || 0 : 0;
      const room = banner.clientWidth - 2 * (gap + rule);
      // Measured at its resting spacing (--banner-track): the entrance opens it wide at first, and it closes again.
      node.style.setProperty('letter-spacing', 'var(--banner-track)', 'important');
      const w = node.getBoundingClientRect().width;
      node.style.removeProperty('letter-spacing');
      // Floored, so the line never ends a fraction of a pixel past its room.
      if (room > 0 && w > room) node.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(node).fontSize) * room) / w)}px`;
    };
    // In the frame's animation frame, not as it mounts (lib/inFrame.ts).
    const { soon, cancel } = inFrame(size);
    soon();
    // Again as its font comes in (it may only start loading once the title asks for it), and as the column changes (a phone turned).
    const fontsIn = onceFontsIn(soon);
    document.fonts?.addEventListener('loadingdone', soon);
    // (Its first report is of the size the animation frame has just fitted it to.)
    let first = true;
    const ro = new ResizeObserver(() => (first ? (first = false) : size()));
    ro.observe(banner);
    return {
      update: soon,
      destroy: () => {
        cancel();
        fontsIn();
        ro.disconnect();
        document.fonts?.removeEventListener('loadingdone', soon);
      },
    };
  }

  /**
   * Svelte action: the deathmatch intro's duelists all as wide as the longest
   * name among them (--name-w; the face's own width at least), so "vs" stays
   * on the middle and no name is cut short while the row has room for it.
   */
  function evenFaces(node: HTMLElement) {
    const measure = () => {
      // (Ceiled a pixel past, as the widths round: a name exactly its width never shows an ellipsis. The creator's,
      // whose box keeps room round it for its glow, read from its letters: nameFit, lib/creator.ts.)
      const w = Math.max(0, ...[...node.querySelectorAll<HTMLElement>('.face b')].map((b) => nameFit(b).letters));
      node.style.setProperty('--name-w', `${w + 1}px`);
    };
    // In the frame's animation frame, as it mounts and again as its font comes in (lib/inFrame.ts).
    const { soon, cancel } = inFrame(measure);
    soon();
    const fontsIn = onceFontsIn(soon);
    document.fonts?.addEventListener('loadingdone', soon);
    return {
      destroy: () => {
        cancel();
        fontsIn();
        document.fonts?.removeEventListener('loadingdone', soon);
      },
    };
  }

  /** Svelte action: the deathmatch intro's title bursts in. */
  function introFx(node: HTMLElement) {
    const t = setTimeout(() => deathmatchIntro(node), 120);
    return { destroy: () => clearTimeout(t) };
  }

  // Delve: where the depth would read 0, the run's start line (the host's pick,
  // the same on every screen, delveStart.ts); it gives way to "Depth 1" as the stage
  // crosses to the next turn, as one depth gives way to the next.
  const startsRun = $derived(!!run && shownDepth(depth) <= 0);
  // Shown here, so the host weighs it for this device's next runs (delveStartSeen.ts):
  // noted as it changes, not on every state that comes in meanwhile.
  const shownLine = $derived(startsRun ? run?.line : undefined);
  $effect(() => {
    if (shownLine) noteLine(shownLine);
  });
  const bannerTitle = $derived(
    race
      ? `Question ${s.turnCount + 1}`
      : run
        ? startsRun
          ? lineOf(run)
          : `Depth ${shownDepth(depth)}`
        : !local && active.id === session.myPlayerId
          ? 'Your turn'
          : `${active.name}’s turn`,
  );

  // The seconds the question's clock runs (Delve: a find's or the depth's),
  // known before it starts, so the ring stands full from the first; never
  // read off the deadline, which a burning flare moves on. 0: untimed turns.
  // Between a vein's strikes: the lamp's light, the next strike's clock.
  /** Delve: the vein being dug while its two cards are up, or null. */
  const between = $derived(s.phase === 'choosing' && inVein(s) ? digOf(s) : null);
  const seconds = $derived(between ? between.light : run ? questionTimer(s) : Math.round((clockMs(s) ?? 0) / 1000));
  // Short timers only sound urgent near the end.
  const warnFrom = $derived(run ? Math.max(3, Math.min(5, Math.round(seconds * 0.35))) : 5);

  // Delve together: when the vote closes, its draw plays out on the cards
  // (ChooseCategory) before the question shows. Only on a screen that saw the
  // vote: one joining or refreshing into the question goes straight to it.
  // Set before the DOM updates, so the cards stay up rather than being
  // swapped for the question and back.
  //
  // A pick, alone or on a turn, is handed over in order, on every screen
  // that saw the choosing (the watchers' too): the card taken is marked
  // (chosen, the others faded) as the cards go, they clear (cardsOut), and
  // only then the question rises into their place (swingIn), PICK_IN_MS
  // after the pick, its clock held as long (drawHoldUntil), so the handover
  // costs no answer time. No moment of nothing: something moves throughout.
  // The cards are held for the frame its tap (or the word of it) shows in:
  // the question comes in the frame after, mounted in a task of its own.
  // Mounted with the pick, it made one task of the two, the longest of a
  // game on an iPhone (#331).
  /** Whether the cards' choosing is the team's vote (Delve together), drawn on the cards, rather than one player's pick. */
  const voted = $derived(!!run && group);
  let raffle = $state<number | null>(null);
  let phaseSeen = '';
  let raffleTimer: ReturnType<typeof setTimeout> | null = null;
  /** The cards are going after a pick (not a vote's draw), and its question coming: see cardsOut and swingIn (each lets its own go). */
  let pickOut = false;
  let pickIn = false;
  $effect.pre(() => {
    const key = `${s.turnCount}:${s.phase}`;
    const was = phaseSeen;
    phaseSeen = key;
    if (s.phase !== 'question' || !s.question) {
      if (s.phase !== 'question') raffle = null;
      pickOut = pickIn = false;
      return;
    }
    if (was !== `${s.turnCount}:choosing`) return;
    const asked = s.question;
    const qid = asked.askedAt;
    // Back after a dropped connection with the question's clock already
    // running: the draw would eat into it, so the question shows at once.
    const running = asked.deadline !== null && asked.clockAt !== undefined && session.hostNow() > asked.clockAt;
    if (running || untrack(() => raffle) !== null || !s.offered.includes(asked.category)) return;
    raffle = qid;
    if (raffleTimer) clearTimeout(raffleTimer);
    pickOut = pickIn = !voted;
    const done = () => raffle === qid && (raffle = null);
    if (voted) {
      // Should the draw never say it is done, the question shows anyway.
      raffleTimer = setTimeout(done, 4000);
      return;
    }
    // A pick: the frame its card is marked in, then the question in a task of its own.
    requestAnimationFrame(() => setTimeout(done));
    // (A hidden page draws no frames.)
    raffleTimer = setTimeout(done, 200);
  });
  $effect(() => () => {
    if (raffleTimer) clearTimeout(raffleTimer);
  });
  /** The cards still up over a question just picked: its draw playing on them, or the pick's own frame. */
  const drawing = $derived(raffle !== null && raffle === s.question?.askedAt && s.phase === 'question');
  /**
   * Delve: between a vein's strikes, its two cards up (and the team's draw
   * playing on them), the lamp stays in view, still at the light it has left
   * for the next strike, where the strike's clock will run it.
   */
  const lampHeld = $derived(!!between || (drawing && inVein(s) && !!digOf(s)));
  /** Together: the vote drew a vein's way out, and its draw plays on the two cards before the team goes back to the light (Delve.leaving). */
  const leaving = $derived(!!run && group && s.phase === 'choosing' && s.delve?.leaving !== undefined);

  // Delve: going down into a new zone, the stage stands empty over the
  // plunging scene, where the zone's title card names it (components/zonecard),
  // until its cards are dealt as the plunge lands (lib/dealing.svelte.ts); then
  // the depth and its cards come in together.
  const held = $derived(dealing.held);
  /** The stage in play: the turn's, or an empty one while its cards are on their way. */
  const stageKey = $derived(held ? `held:${s.turnCount}` : `${s.turnCount}`);

  // Delve: a Sulphite rush just ended. Where its last step
  // stays in the zone, the stage stands over the ride braking and landing
  // (lib/rushScene.ts) with the banner it ended on, its depth counted on to
  // where the rush left the run as the scene comes to rest, and how far the
  // rush took it under that; then the cards are dealt, the banner staying as
  // it is. Into a new zone, the zone's arrival is the end's moment, and its
  // first offer says how far the rush came over the banner.
  const ended = $derived(run ? rushEnded(s) : null);
  const endsInZone = $derived(!!ended && zoneEntered(ended.last, s.round) !== null);
  const landing = $derived(held && !!ended && !endsInZone);
  const landed = $derived(!held && !!ended && !endsInZone);
  const rushGained = $derived(ended ? ended.to - ended.from : 0);
  let landingDepth = $state(0);
  /** The landing under way (its run and when its offer was dealt), so it plays once however often the state comes in meanwhile. */
  const landingKey = $derived(landing && ended && run ? `${run.startedAt}:${ended.at}:${ended.last}:${ended.to}` : '');
  $effect(() => {
    if (!landingKey) return;
    const end = untrack(() => ended);
    if (!end) return;
    const from = shownDepth(end.last);
    const to = shownDepth(end.to);
    const secs = to > from ? RUSH_LAND_S : RUSH_HALT_S;
    untrack(() => (landingDepth = from));
    if (to <= from || motion.still) {
      landingDepth = to;
      return;
    }
    // In step with the scene's last step down (descent.ts rushBrakeAt), the last of it landing with the ride.
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const x = Math.min(1, (performance.now() - t0) / (secs * 1000));
      const v = from + Math.floor((to - from) * rushBrakeAt(x) + 1e-9);
      if (v !== landingDepth) {
        landingDepth = v;
        sfx('zoneTick');
      }
      if (x < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  // Delve: each depth, once, as its cards are dealt. A new zone's name has its
  // title card, in the plunge into it (components/zonecard); here the
  // backdrop's embers flare at every depth the run is seen going down to, and
  // a screen reader is told where a run starts, on a screen that saw it start
  // (session.runStarted), and the name of a new zone this screen never saw
  // named by its card. Alone, one past this device's best says so on the line
  // over the banner, for the turn that reached it.
  type Past = { turn: number; accent: string; live: boolean };
  let pastBest = $state<Past | null>(null);
  let depthSeen = '';
  $effect(() => {
    if (!run || s.phase !== 'choosing' || held) return;
    const key = `${run.startedAt}:${depth}`;
    if (key === depthSeen) return;
    const deeper = depthSeen.startsWith(`${run.startedAt}:`);
    // The depth seen before (a Sulphite rush goes down several between offers), or the one above.
    const before = deeper ? Number(depthSeen.slice(`${run.startedAt}:`.length)) : depth - 1;
    depthSeen = key;
    untrack(() => {
      if (deeper) descended();
      // (This device's best: not a spectator's, watching someone else's run.)
      const best = session.spectating ? null : session.bestAtStart;
      const past = !group && best !== null && before <= best && depth > best;
      // The zone this depth opens, if it opens one, and whether this screen saw its card name it.
      const zone = opensZone(depth) ? milestoneAt(depth) : null;
      const unnamed = !!zone && arrival.shownFor !== key;
      // Seen as it happened, on any depth but a zone's first (where its card says so, over the zone's own sound): the line comes with its sting.
      const live = deeper && past && !zone;
      pastBest = past ? { turn: s.turnCount, accent: accentAt(depth), live } : null;
      if (!deeper && depth === 1 && session.runStarted === run.startedAt) speak(key, `${stratumName(0)}.`);
      else if (unnamed) {
        // Back in the game as its cards were on their way (a reload), or too late in the plunge into it for a card at all.
        speak(key, `Depth ${shownDepth(depth)}: ${zone}.${past ? ' Deeper than ever.' : ''}`);
        // The embers take the zone's colour all the same, as they would at the card's lock.
        if (deeper) zoneArrival();
      } else if (live) speak(key, `Deeper than ever: depth ${shownDepth(depth)}, past your best of ${shownDepth(best!)}.`);
    });
  });
  /** Ms from a turn's stage coming in to its line over the banner coming in: once the stage has faded in (stageIn, below). */
  const PAST_IN = 500;
  /** Svelte action: deeper than ever, seen as it happened: as its line comes in, a sting and a few glints on it. */
  function pastFx(node: HTMLElement, p: Past) {
    if (!p.live) return;
    const t = setTimeout(() => {
      sfx('zoneSting');
      deeperThanEver(node, p.accent);
    }, PAST_IN);
    return { destroy: () => clearTimeout(t) };
  }

  // Delve: dynamite blasted the question away for a new one at the same
  // depth. No depth deeper, so instead of the plunge the stage swings
  // sideways, toward where the new question's card lay on the offer from the
  // blasted one's (a card to its left swings left): the explosion bursts in
  // from that side of the screen, blows the old question apart and flings it
  // the other way (lib/blastAway.ts), the scene behind swings as its
  // shockwave hits (descent.ts swing), and the new question comes in from
  // the side the blast came from, through the smoke. Set before the DOM
  // updates, so the old question is still there to blow apart.
  let swingSide = $state<-1 | 1 | null>(null);
  let askedSeen = 0;
  // The blast's smoke (its code, its WebGL) made ready while the page is
  // idle, a couple of depths before the first Dynamite Cache can turn up (or
  // once someone holds a stick): not before, so a run that never gets there
  // never loads it.
  const dynamite = findFor('dynamite');
  const blastNear = $derived(
    !!run && dynamite.cap > 0 && (depth >= dynamite.from - 2 || Object.values(run.inventory ?? {}).some((i) => (i?.dynamite ?? 0) > 0)),
  );
  $effect(() => {
    if (blastNear) prepareBlast();
  });
  $effect.pre(() => {
    const asked = s.question?.askedAt ?? 0;
    const b = s.phase === 'question' ? s.question?.blast : undefined;
    const was = askedSeen;
    askedSeen = asked;
    if (asked === was) return;
    if (!run || !b || b.was.at !== was) {
      swingSide = null;
      return;
    }
    swingSide = b.side;
    untrack(() => {
      const still = motion.still;
      // Blown apart as it still shows (the DOM is the old question's until this flush ends).
      const old = document.querySelector<HTMLElement>('.questions .q-slot');
      if (!still && old) {
        // A fossil's question: the panes of amber in its plate's seals shatter with it (lib/fossilFlight.ts).
        shatterFossilSeals(old);
        blastAway({ node: old, side: b.side, mine: !!b.by && (b.by === session.myPlayerId || session.mode === 'local') });
      }
      // A fresh question, as on a new turn: back up to its art (on phones the
      // button was often pressed scrolled down, under the answers).
      if (pageScroll()[1] > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => swing(b.side), still ? 0 : BLAST_IMPACT_MS);
    });
  });
  /** Svelte transition: the blasted question goes at once (its shards fly in an overlay of their own, see above), or cross-fades. */
  function swingOut(_node: Element) {
    // Reduced motion: a blast only cross-fades.
    if (!swingSide || !motion.still) return { duration: 0 };
    return { duration: 200, css: (t: number) => `opacity: ${t}` };
  }
  /** Svelte transition: the new question comes in from the side the blast came from, as the smoke clears. */
  function swingIn(_node: Element) {
    const side = swingSide;
    const pick = pickIn;
    pickIn = false;
    // After a pick: once the cards have cleared, the question rises a little into their place.
    if (!side && pick && !motion.still)
      return { duration: 320, delay: PICK_IN_MS, easing: cubicOut, css: (t: number, u: number) => `transform: translateY(${(u * 14).toFixed(2)}px); opacity: ${t}` };
    if (!side) return { duration: 0 };
    if (motion.still) return { duration: 300, delay: 150, css: (t: number) => `opacity: ${t}` };
    return {
      duration: BLAST_IN_MS,
      delay: BLAST_IN_DELAY_MS,
      easing: cubicOut,
      css: (t: number, u: number) => `transform: translateX(${(side * u * 70).toFixed(2)}vw) rotate(${(side * u * 2).toFixed(2)}deg); opacity: ${Math.min(1, t * 1.8).toFixed(3)}`,
    };
  }

  /**
   * A turn's stage at rest: a hair short of opaque, so it is always a group
   * of its own that fades as one. WebKit (every browser on an iPhone)
   * repaints every compositing layer in an element whose opacity goes from 1
   * to under it, or back: the stage going out after Next, or done coming in,
   * repainted the question's rune circle (some forty layers) and all else in
   * it, 15 to 25 ms of a frame. From 0.999, next to none. The stage comes in
   * to it and goes out from it, the same fades as ever (Svelte's fade, which
   * reads it off the page; here it's known). A group is composited apart
   * while the circle in it turns, so on the beta ?off=group rests it at 1
   * (lib/switchedOff.ts), to weigh that against what it saves.
   */
  const STAGE_OPACITY = switchedOff('group') ? 1 : 0.999;
  /** Svelte transition: a turn's stage fades in, once the last one is going. */
  const stageIn = (_node: Element) => ({ duration: 300, delay: 200, css: (t: number) => `opacity: ${t * STAGE_OPACITY}` });
  /** Svelte transition: the last turn's stage fades out under the next. */
  const stageOut = (_node: Element) => ({ duration: 180, css: (t: number) => `opacity: ${t * STAGE_OPACITY}` });

  /**
   * Svelte transition: the cards fade out over the question that takes their
   * place, rather than going at once, so the effects on them (a picked card's
   * fire) fade with them rather than outlining where they were. They take
   * no height meanwhile (.leaving), so the question is laid out where it
   * stays and nothing under it moves; what of them reaches past it, #app clips.
   * After a pick they take longer, as the question is already there: the
   * card taken goes on lifting as it fades (its lift is 0.55 s).
   */
  function cardsOut(node: HTMLElement) {
    node.classList.add('leaving');
    const pick = pickOut;
    pickOut = false;
    // After a pick, cleared just as the question starts to rise (PICK_IN_MS).
    return { duration: pick && !motion.still ? PICK_IN_MS + 40 : 180, css: (t: number) => `opacity: ${t}` };
  }

  /**
   * Svelte transition: a Delve line under the stage (you perished, how to
   * revive) opens its room as it fades in and closes it as it fades out,
   * so what is round it moves with it rather than jumping as it comes.
   */
  function slideFade(node: Element, params: { duration?: number }) {
    const made = slide(node, params);
    return () => {
      const c = made();
      return { ...c, css: (t: number, u: number) => `${c.css?.(t, u) ?? ''};opacity: ${t}` };
    };
  }

  /** Online Delve: where you perished, while the run goes on without you (someone still stands). */
  const myFall = $derived(session.perished && session.myPlayerId && standingIds(s).length ? fellAt(s, session.myPlayerId) : null);
  /** Delve together: a teammate who stands could still give you one of their lives. */
  const canBeRevived = $derived(group && myFall !== null && s.players.some((p) => p.id !== session.myPlayerId && livesOf(s, p.id) >= REVIVE_FROM));
  /** Delve together: teammates you could give one of your lives right now (between questions). */
  const revivable = $derived.by(() => {
    const me = session.myPlayerId;
    if (!group || !me || session.mode === 'local') return [];
    return s.players.filter((p) => reviveProblem(s, me, p.id) === null);
  });
  /**
   * Delve together: the lives given to bring teammates back since the last
   * question closed, said under the stage until the next one is asked (the
   * latest two): their entries' hearts play as it happens, the line keeps
   * who gave it to whom. `revivesBefore`: how many the run had before.
   */
  const revives = $derived(s.delve?.revives ?? []);
  let revivesBefore = $state(untrack(() => ({ run: s.delve?.startedAt ?? 0, n: revives.length })));
  $effect(() => {
    const at = { run: s.delve?.startedAt ?? 0, n: revives.length };
    const was = untrack(() => revivesBefore);
    if (s.phase === 'question' || at.run !== was.run || at.n < was.n) revivesBefore = at;
  });
  const revivedLines = $derived(
    group && (s.phase === 'choosing' || s.phase === 'reveal') && s.delve?.startedAt === revivesBefore.run
      ? revives
          .slice(revivesBefore.n)
          .slice(-2)
          .map((r) => ({ key: `${r.at}:${r.to}`, text: revivedText(r.by, r.to, (id) => nameOf(id)?.name ?? '?', session.myPlayerId) }))
      : [],
  );

  /**
   * Delve together, a life just given: the line saying so takes the place of
   * the one it answers (the hint naming whom to revive, or your own "you
   * perished", just above it). The old line fades out where it stands, out of
   * the flow; the new one fades in in its room, so neither moves. Otherwise
   * a line goes as it came: fading, or (`slide`) closing its room as it does.
   */
  const handedOver = $derived(revivable.length === 0 && revivedLines.length > 0);

  /**
   * A phone on its side (lib/layout.ts `flat`), a question up: it fills the
   * screen's height (QuestionView's --room), with no room under it for a
   * line. So the line stands in the task line's place over the question
   * ("Name this item" is done with by the time it comes, as a phone upright
   * says the outcome there at the reveal), the task line kept unseen under
   * it for its height: nothing moves. One line at a time there, the latest
   * (who brought whom back over the hint or your own fall), and each fades
   * in its place rather than opening room.
   */
  const inTask = $derived(flat.current && !held && s.phase !== 'choosing' && !drawing);
  const oneLine = $derived(inTask && revivedLines.length > 0);
  function lineIn(node: HTMLElement) {
    return inTask ? fade(node, calm({ duration: 400 })) : slideFade(node, calm({ duration: 400 }));
  }

  function answered(node: HTMLElement, { slide }: { slide?: boolean } = {}) {
    if (inTask) return fade(node, { duration: 180 });
    if (!handedOver) return slide ? slideFade(node, calm({ duration: 400 })) : fade(node);
    // Pinned where it stands (in a flex column, an absolute box left to itself goes to the column's top).
    const { offsetTop: top, offsetLeft: left, offsetWidth: width } = node;
    Object.assign(node.style, { position: 'absolute', top: `${top}px`, left: `${left}px`, width: `${width}px`, margin: '0' });
    return calm({ duration: 180, css: (t: number) => `opacity: ${t}` });
  }
  function lineOut(node: HTMLElement) {
    return inTask ? fade(node, { duration: 180 }) : slide(node, { duration: 250 });
  }
  function answer(node: HTMLElement) {
    const crossing = inTask || (handedOver && !!node.parentElement?.previousElementSibling?.matches('p.delve-line'));
    return crossing ? calm({ delay: 120, duration: 250, css: (t: number) => `opacity: ${t}` }) : slide(node, { duration: 250 });
  }
</script>

{#snippet timer()}
  <!-- There from the question's start, full while its clock waits for the art, so nothing jumps as it starts. -->
  <!-- (Not while a Sulphite rush's question waits for a new zone's plunge to land: held.) -->
  {#if !held && (lampHeld || (!drawing && q && (q.deadline || (s.phase === 'question' && seconds > 0))))}
    {#key q?.askedAt}
      <TimerRing deadline={lampHeld ? null : q!.deadline} total={seconds} stopped={s.phase === 'reveal'} {warnFrom} />
    {/key}
  {/if}
{/snippet}

<!-- data-cursor: where other players' pointers are placed (PeerCursors) when over nothing more particular;
     its parts and what's in them have anchors of their own (Scoreboard, ChooseCategory, QuestionView). -->
<div class="game" class:kicking={(!!run && !!pastBest && pastBest.turn === s.turnCount) || !!rush || landing || (!held && endsInZone)} data-cursor="game">
  <p class="sr" aria-live="polite">{run && arrival.spokenFor === `${run.startedAt}:${depth}` ? arrival.spoken : ''}</p>
  <Scoreboard aside={slim ? timer : undefined} />

  <!-- The outgoing and incoming turn share one grid cell while they cross-fade,
       instead of stacking (which briefly doubled the page height). -->
  <div class="turns">
    {#if rush}
      <!-- A Sulphite rush's gauge, over the banner in the room above it, outside the stage, so
           it stays put as each of its questions crosses to the next: a crystal of sulphite for each question,
           burnt out as it is answered. Its category comes last, so on a narrow screen only that is cut short. -->
      <p class="kicker rush-gauge" transition:fade={{ duration: 300 }} aria-label="Sulphite rush: {rush.length - rush.spent} of {rush.length} left, {rush.category}">
        <span class="rg-name">Sulphite rush</span>
        <span class="rg-pips" aria-hidden="true">
          {#each { length: rush.length } as _, i (i)}
            <span class="pip" class:spent={i < rush.spent} class:burning={rush.burning && i === rush.spent}></span>
          {/each}
        </span>
        <span class="rg-cat">{rush.category}</span>
      </p>
    {/if}
    {#key stageKey}
      <!-- Going, the stage is let go without being made inert, which would repaint it all (lib/leaving.ts). -->
      <div class="stage" class:in-task={inTask} style:opacity={STAGE_OPACITY} use:outWithoutInert in:stageIn out:stageOut>
        {#if held && landing && ended}
          <!-- A Sulphite rush's end: the ride lands, the banner it ended on counting on to the depth it reached. -->
          <div class="head" data-cursor="banner">
            <p class="kicker rush-spent landing">Sulphite spent</p>
            <div class="banner" style:--c={bannerColor}>
              <span class="rule still"></span>
              <h2 class="still" use:bannerFit={`Depth ${landingDepth}`} use:backdropDropShadow>Depth {landingDepth}</h2>
              <span class="rule still"></span>
            </div>
          </div>
          {#if rushGained > 0}
            <p class="rush-gained" style:--in="{(ended.to > ended.last ? RUSH_LAND_S : RUSH_HALT_S) * 1000 + 150}ms">
              {rushGained} {rushGained === 1 ? 'depth' : 'depths'} down in one rush
            </p>
          {/if}
        {:else if held}
          <!-- Going down into a new zone: nothing yet but the scene plunging. -->
        {:else}
          <div class="head" data-cursor="banner">
            {#if rush}
              <!-- (A Sulphite rush's gauge stands here, outside the stage: above.) -->
            {:else if ended && endsInZone && rushGained > 0}
              <!-- The first offer after a Sulphite rush that ended in a new zone (whose card said if it was deeper than ever): how far it came. -->
              <p class="kicker rush-spent">Sulphite spent • {rushGained} {rushGained === 1 ? 'depth' : 'depths'} down in one rush</p>
            {:else if run && pastBest && pastBest.turn === s.turnCount}
              <!-- Over the banner, alone, one past your best says so (in the room
                   above it, so nothing moves when it comes). -->
              <p class="kicker">
                <span class="past" class:still={motion.still} style:--accent={pastBest.accent} style:--in="{PAST_IN}ms">
                  <span class="past-text" use:pastFx={pastBest}>Deeper than ever</span>
                </span>
              </p>
            {/if}
            <!-- (Right after a Sulphite rush's landing, its banner stays as it stood: no arrival again.) -->
            <div class="banner" class:dm={!!dm} style:--c={bannerColor}>
              <span class="rule" class:still={landed}></span>
              <h2 class:start={startsRun} class:still={landed} use:bannerFit={bannerTitle} use:bannerFx={{ color: bannerColor, big: bannerBig }} use:backdropDropShadow>{bannerTitle}</h2>
              <span class="rule" class:still={landed}></span>
            </div>
          </div>

          <!-- The cards fade out over the question that takes their place (see cardsOut). -->
          <div class="turn-body">
            {#if s.phase === 'choosing' || drawing}
              <div class="cards-slot" use:outWithoutInert out:cardsOut>
                <ChooseCategory
                  drawn={drawing && voted ? (s.question?.category ?? null) : leaving ? WAY_OUT : null}
                  taken={drawing && !voted ? (s.question?.category ?? null) : null}
                  ondrawn={() => (raffle = null)}
                  timer={lampHeld && !slim ? timer : undefined}
                />
              </div>
            {:else}
              <!-- A new question on the same turn (the host asked another, or dynamite
                   blasted the last away) starts fresh. Old and new share one grid
                   cell while they cross. -->
              <div class="questions">
                {#key s.question?.askedAt}
                  <!-- (|global: it comes in with the turn's question, not only a new one on the same turn.) -->
                  <div class="q-slot" in:swingIn|global out:swingOut>
                    <QuestionView timer={slim ? undefined : timer} />
                  </div>
                {/key}
              </div>
            {/if}
          </div>

          {#if myFall !== null && !oneLine}
            <p class="delve-line muted" in:lineIn out:answered={{ slide: true }}>
              You perished and are now watching.{#if canBeRevived}{' '}A teammate can give you a life between questions.{/if}
            </p>
          {:else if revivable.length && (s.phase === 'choosing' || s.phase === 'reveal') && !oneLine}
            <p class="delve-line revive-hint" in:fade out:answered>
              {revivable.length === 1
                ? `Use the heart on ${revivable[0].name}’s entry to revive them with one of your lives.`
                : 'Use the heart on an entry to revive that teammate with one of your lives.'}
            </p>
          {/if}
          {#if group}
            <!-- Who brought whom back, read out as it happens. -->
            <div class="revived" aria-live="polite">
              {#each oneLine ? revivedLines.slice(-1) : revivedLines as line (line.key)}
                <p class="delve-line revive-hint" in:answer out:lineOut>{line.text}</p>
              {/each}
            </div>
          {/if}
          {#if session.isHost && !local && !race && !run && !active.connected && s.phase !== 'reveal'}
            <div class="skip" data-cursor="skip" transition:fade>
              <span class="muted">{active.name} is disconnected{skipIn ? `; skipping in ${skipIn}s` : ''}.</span>
              <button class="btn small" onclick={() => skipTurn(session.skipAt)}>Skip their turn</button>
            </div>
          {:else if session.idle}
            <div class="skip" data-cursor="skip" transition:fade>
              <span class="muted">{active.name} hasn’t {s.phase === 'choosing' ? 'picked a category' : 'answered'} in a while.</span>
              <button class="btn small" onclick={() => skipTurn(session.idle)}>Skip their turn</button>
            </div>
          {/if}
          {#if session.artMissing}
            <div class="skip" data-cursor="skip" transition:fade>
              <span class="muted">The art for this question couldn’t be loaded.</span>
              <button class="btn small" onclick={() => session.dispatch({ type: 'reask' })}>Ask another question</button>
            </div>
          {/if}
        {/if}
      </div>
    {/key}
  </div>
</div>

{#if showIntro && dm}
  <!-- Behind a dialog the flat fill only darkens (a blur would thin its edges) and the words blur. -->
  <div class="dm-intro" use:portal={'dim'} use:overPage transition:fade={{ duration: 400 }} aria-live="polite" style:--R="{introR}px" style:--face="{faceSize}px">
    <div class="dm-intro-inner" data-behind-dialog="blur" in:scale={{ start: 1.6, duration: 600, opacity: 0 }}>
      <p class="dm-kicker">It’s a tie</p>
      <h1 use:introFx>Deathmatch</h1>
      <div class="dm-below">
        <div class="dm-faces" use:evenFaces style:--n={dm.entrants.filter(nameOf).length}>
          {#each dm.entrants as id, i (id)}
            {@const p = nameOf(id)}
            {#if p}
              {#if i > 0}<span class="vs">vs</span>{/if}
              <span class="face" in:fly={{ y: 20, duration: 500, delay: 300 + i * 150 }}>
                <Avatar name={p.name} hue={p.hue} sigil={p.sigil} aura={shownAura(p.aura, p.sigil)} size={faceSize} />
                <b><PlayerName name={p.name} /></b>
              </span>
            {/if}
          {/each}
        </div>
        <p class="dm-sub">Sudden death: miss while another duelist scores and you’re out.</p>
      </div>
    </div>
  </div>
{/if}

{#if itemWindow.item}<ItemWindow item={itemWindow.item} />{/if}

<style>
  .game {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 1rem 1rem 2.5rem;
  }
  .turns {
    display: grid;
  }
  .stage {
    grid-area: 1 / 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }
  /* The cards, and the question that takes their place, in one cell. */
  .turn-body {
    display: grid;
  }
  .turn-body > * {
    grid-area: 1 / 1;
    min-width: 0;
  }
  /* Leaving, they take no height (still drawn where they were, over the
     question), so the cell is the question's from the start. */
  .cards-slot:global(.leaving) {
    height: 0;
    min-height: 0;
    /* Over the question, its task line too, and over the banner: both are
       at 1, over the soft shadows of the question's tooltip (see .head). */
    z-index: 2;
    pointer-events: none;
  }
  /* The question and, as it cross-fades with reduced motion, the one dynamite
     blasted away, in one cell (#app clips what comes in past the screen's edge). */
  .questions {
    display: grid;
  }
  .q-slot {
    grid-area: 1 / 1;
    min-width: 0;
  }
  /* The banner, holding its margins, and the kicker over it. It stays over
     the soft shadows of the question's tooltip where CSS paints them (on a
     phone), which reach up to it: the tooltip is positioned, for its
     verdict's rims (QuestionView), and comes later, so it would paint them
     over the banner. */
  .head {
    position: relative;
    z-index: 1;
    display: flow-root;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* Over the banner, in the room above it (taking none of its own, so
     nothing moves when it comes): alone, one past this device's best says
     so, lettered as the zone title card's meta line (components/zonecard),
     in the depth's colour, between two short rules. */
  .kicker {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(100% - 0.6rem);
    margin: 0;
    pointer-events: none;
    text-align: center;
    font-family: var(--font-cinzel);
    font-weight: 700;
    font-size: 0.72rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  /* The Sulphite rush: its gauge over the banner, outside the
     stage (as .head's kicker sits over it: .turns is where the stage's
     top is), and the line its end leaves; in the sulphite's pale yellow
     (lib/rushScene.ts SULPHITE). */
  .turns {
    position: relative;
    --sulphite: #f0d464;
    --sulphite-hi: #fbf0a8;
  }
  .rush-gauge {
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.7em;
    color: var(--sulphite);
    letter-spacing: 0.08em;
    white-space: nowrap;
  }
  .rg-name {
    flex: none;
  }
  .rg-cat {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .rg-pips {
    flex: none;
    display: inline-flex;
    gap: 0.42em;
  }
  /* A crystal of sulphite: lit, burning (the question asked), or burnt out. */
  .pip {
    width: 0.46em;
    height: 0.46em;
    rotate: 45deg;
    background: linear-gradient(135deg, var(--sulphite-hi), var(--sulphite) 60%, #a8861c);
    box-shadow: 0 0 0.35em color-mix(in srgb, var(--sulphite), transparent 35%);
    transition:
      box-shadow 0.6s,
      opacity 0.6s;
  }
  .pip.burning {
    position: relative;
    animation: pip-burn 0.9s ease-in-out infinite alternate;
  }
  /* The burning crystal's brighter glow fades in and out on a layer of its own, so the pulse never repaints. */
  .pip.burning::after {
    content: '';
    position: absolute;
    inset: 0;
    box-shadow: 0 0 0.7em color-mix(in srgb, var(--sulphite-hi), transparent 10%);
    opacity: 0;
    animation: pip-glow 0.9s ease-in-out infinite alternate;
  }
  @keyframes pip-burn {
    to {
      scale: 1.15;
    }
  }
  @keyframes pip-glow {
    to {
      opacity: 1;
    }
  }
  .pip.spent {
    background: transparent;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sulphite), transparent 65%);
    opacity: 0.7;
  }
  .kicker.rush-spent {
    color: var(--sulphite);
    letter-spacing: 0.12em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* How far the rush took the run, under the banner as it lands. */
  .rush-gained {
    margin: 0;
    text-align: center;
    font-style: italic;
    font-size: 1.05rem;
    color: var(--note);
    animation: gained-in 0.5s var(--ease-out) var(--in) both;
  }
  @keyframes gained-in {
    from {
      opacity: 0;
    }
  }
  /* A line said in the cards' prompt's place, a phone on its side (below), and the prompt back. */
  @keyframes said {
    to {
      opacity: 0;
    }
  }
  @keyframes prompt-back {
    from {
      opacity: 0;
    }
  }
  /* Held still (the checks): the prompt as it ends up, at once. */
  @media (prefers-reduced-motion: reduce) {
    .head > .kicker,
    .stage :global(.prompt) {
      animation-delay: 0s !important;
    }
  }
  /* A banner standing as it stood (a rush's landing and the offer after it): no arrival. */
  .banner h2.still,
  .rule.still {
    animation: none;
  }
  .past {
    --track: 0.3em;
    --ink: color-mix(in srgb, var(--accent) 75%, var(--gold-hi));
    display: inline-flex;
    align-items: center;
    gap: 0.8em;
    color: var(--ink);
    white-space: nowrap;
    /* As tall as the line, and set on its top (not on its baseline, which an
       empty rule would give it), so the line keeps its height. */
    vertical-align: top;
  }
  /* Its letters spread out of a blur once the stage has faded in, and the rules
     are drawn out from them. */
  .past-text {
    letter-spacing: var(--track);
    padding-left: var(--track);
    text-shadow:
      0 0 10px color-mix(in srgb, var(--accent) 35%, transparent),
      0 1px 2px rgba(0, 0, 0, 0.9);
    animation: past-in 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--in) both;
  }
  .past::before,
  .past::after {
    content: '';
    width: clamp(20px, 6vw, 56px);
    height: 1px;
    background: linear-gradient(90deg, transparent, var(--ink));
    transform-origin: right;
    animation: grow 0.7s cubic-bezier(0.16, 1, 0.3, 1) calc(var(--in) + 0.1s) both;
  }
  .past::after {
    background: linear-gradient(270deg, transparent, var(--ink));
    transform-origin: left;
  }
  /* Held still, it only comes in with the stage's fade. */
  .past.still .past-text,
  .past.still::before,
  .past.still::after {
    animation: none;
  }
  @keyframes past-in {
    from {
      opacity: 0;
      letter-spacing: 0.08em;
      padding-left: 0.08em;
      filter: blur(3px);
    }
  }
  .delve-line {
    margin: 0.8rem 0 0;
    text-align: center;
    font-size: 0.95rem;
    font-style: italic;
  }
  .revive-hint {
    color: #f0b6a8;
  }
  /* Two revives at once read as a pair. */
  .revived .delve-line + .delve-line {
    margin-top: 0.3rem;
  }
  /* A phone on its side, a question up (inTask): the line in the task
     line's row, over the question (the turn's body, the grid's second row),
     clear of the clock at its end; the task line under it unseen, there for
     its height, back as the line goes. A line coming and one going share
     the row. */
  .stage.in-task {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .in-task > .head {
    grid-row: 1;
  }
  .in-task > .turn-body,
  .in-task > .delve-line,
  .in-task > .revived {
    grid-row: 2;
    grid-column: 1;
  }
  .in-task > .delve-line,
  .in-task > .revived {
    align-self: start;
    position: relative;
    z-index: 2;
  }
  .in-task > .revived {
    display: grid;
  }
  .in-task > .revived > .delve-line {
    grid-area: 1 / 1;
  }
  .in-task .delve-line,
  .in-task .revived .delve-line + .delve-line {
    margin: 0;
    padding-inline: 44px;
    /* The task line's height (QuestionView, a phone on its side). */
    line-height: calc(1.05rem * 1.3);
  }
  .in-task :global(.task-text) {
    transition: opacity 0.25s;
  }
  .in-task:has(> .delve-line, > .revived > .delve-line) :global(.task-text) {
    visibility: hidden;
    opacity: 0;
    transition:
      opacity 0.25s,
      visibility 0s 0.25s;
  }
  /* What befell the team on the question (QuestionView's news, in the same
     row) over your own fall, for as long as it's said. */
  .in-task:has(:global(.news > p)) > .delve-line {
    opacity: 0;
    transition: opacity 0.25s;
  }
  .in-task > .delve-line {
    transition: opacity 0.25s;
  }
  .banner {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.2rem;
    margin: 0.6rem 0 1.1rem;
  }
  .banner h2 {
    font-size: clamp(1.7rem, 5vw, 2.7rem);
    font-weight: 900;
    color: var(--gold-hi);
    /* Its glow, so wide and soft it bands in CSS, drawn by the WebGL backdrop
       when it can (lib/backdropDropShadow.ts), dithered; CSS paints it otherwise. */
    --drop-shadow: 0 3px 12px rgba(0, 0, 0, 0.9), 0 0 24px color-mix(in srgb, var(--c), transparent 40%);
    text-shadow: var(--drop-shadow-paint, var(--drop-shadow));
    animation: arrive 0.9s var(--ease-out) both;
    /* Its resting spacing (h1-h3's, app.css), named so bannerFit measures at it. */
    --banner-track: 0.04em;
    letter-spacing: var(--banner-track);
    text-align: center;
    white-space: nowrap;
    /* One line, so no leading over and under it: the space round the banner is its margins. */
    line-height: 1.15;
  }
  .rule {
    flex: 0 1 140px;
    min-width: 16px;
    height: 1px;
    background: linear-gradient(90deg, transparent, var(--c));
    animation: grow 0.9s var(--ease-out) both;
  }
  .rule:last-child {
    background: linear-gradient(270deg, transparent, var(--c));
  }
  @keyframes arrive {
    from {
      opacity: 0;
      letter-spacing: 0.4em;
      filter: blur(6px);
    }
  }
  /* A run's start line arrives as a depth does, its spacing opening less:
     a line of words that wide would run off a phone's edge. */
  .banner h2.start {
    animation-name: arrive-line;
  }
  @keyframes arrive-line {
    from {
      opacity: 0;
      letter-spacing: 0.06em;
      filter: blur(6px);
    }
  }
  @keyframes grow {
    from {
      transform: scaleX(0);
    }
  }
  .banner.dm h2 {
    color: #ffd7c9;
  }

  .dm-intro {
    zoom: var(--stage-zoom, 1);
    position: fixed;
    inset: 0;
    z-index: 70;
    display: grid;
    justify-items: center;
    padding: 1rem;
    /* Flat, so it can't band; the crimson glow in the middle is light from
       the effects layer (lib/fx/moments.ts), or this flat red without it. */
    background: rgba(14, 3, 2, 0.88);
    pointer-events: none;
  }
  /* Laid out to the sigil's radius (--R): the title across its middle, inside
     its band, on the screen's centre where the sigil is drawn; above it the
     kicker, below it the duelists and the rule, all within the band. The
     sigil keeps behind every word and token (moments.ts' introCovers), and a
     dark halo close round each line's letters parts them from its glow. */
  .dm-intro-inner {
    --knockout:
      0 0 2px rgb(14, 3, 2), 0 0 5px rgba(14, 3, 2, 0.95), 0 0 10px rgba(14, 3, 2, 0.9), 0 0 20px rgba(14, 3, 2, 0.75);
    display: grid;
    grid-template-rows: 1fr auto 1fr;
    justify-items: center;
    height: 100%;
    text-align: center;
  }
  .dm-kicker,
  .face b,
  .vs,
  .dm-sub {
    text-shadow: var(--knockout);
  }
  .dm-kicker {
    align-self: end;
    margin: 0 0 calc(var(--R) * 0.02);
    font-family: var(--font-display);
    font-size: max(0.75rem, calc(var(--R) * 0.052));
    letter-spacing: 0.5em;
    padding-left: 0.5em;
    text-transform: uppercase;
    font-weight: 700;
    color: #ffc4b4;
  }
  .dm-intro h1 {
    margin: 0;
    font-size: calc(var(--R) * 0.27);
    line-height: 1.1;
    font-weight: 900;
    letter-spacing: 0.08em;
    background: linear-gradient(180deg, #ffe0d4 10%, #ff6a45 55%, #7a1408 95%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    /* (Its letters' own glow, round a dark edge that parts them from the sigil.) */
    filter: drop-shadow(0 0 3px rgba(14, 3, 2, 0.95)) drop-shadow(0 0 30px rgba(224, 85, 63, 0.55));
  }
  .dm-below {
    align-self: start;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(var(--R) * 0.045);
    margin-top: calc(var(--R) * 0.05);
  }
  /* Each duelist as wide as the others (the longest name, evenFaces), so "vs" stands on the middle, level with their tokens. */
  .dm-faces {
    /* The gap either side of a "vs", and its size (about as wide as that, the face's cap below counts on it). */
    --dm-gap: calc(var(--R) * 0.03);
    --vs-size: max(0.9rem, calc(var(--R) * 0.06));
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: center;
    gap: 0.4rem var(--dm-gap);
  }
  .face {
    width: max(calc(var(--face) * 2.1), var(--name-w, 0px));
    /* As many to a row as before, however long the names: the row shared between them, less the "vs" and its gaps between each two
       (a long name cut short only then); never narrower than the face's own width, past which they wrap as they always did. */
    max-width: max(calc(var(--face) * 2.1), calc((100% - (var(--n) - 1) * (2 * var(--dm-gap) + var(--vs-size))) / var(--n)));
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(var(--face) * 0.12);
  }
  .face b {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-display);
    font-size: max(0.85rem, calc(var(--R) * 0.055));
    color: #ffe0d4;
  }
  /* The creator's name glows: its clip keeps room for the glow all round (app.css, --foil-room), the letters as wide as before. */
  .face b:has(> :global(.creator)) {
    max-width: calc(100% + 2 * var(--foil-room));
    padding: var(--foil-room);
    margin: calc(-1 * var(--foil-room));
  }
  .vs {
    height: var(--face);
    display: grid;
    place-items: center;
    font-family: var(--font-display);
    font-size: var(--vs-size);
    font-style: italic;
    color: #ff7a5c;
  }
  .dm-sub {
    max-width: calc(var(--R) * 1.3);
    margin: 0;
    font-size: max(0.8rem, calc(var(--R) * 0.05));
    font-style: italic;
    color: #e6b8aa;
  }
  .skip {
    display: flex;
    gap: 1rem;
    align-items: center;
    justify-content: center;
    margin-top: 1.5rem;
  }
  .skip .muted {
    font-style: italic;
  }

  /* Phones: every pixel of height spent here is scrolling between the art and
     the answers. The scoreboard already marks whose turn it is. */
  @media (max-width: 640px) {
    .game {
      gap: 0.5rem;
      padding: 0.5rem 1rem 1rem;
    }
    .banner {
      gap: 0.8rem;
      margin: 0 0 0.5rem;
    }
    .banner h2 {
      font-size: 1.45rem;
    }
    .past {
      --track: 0.22em;
    }
    /* The banner has no margin over it here: the kicker sits just above it, a little smaller. */
    .kicker {
      bottom: 100%;
      font-size: 0.64rem;
      line-height: 1.2;
    }
    .skip {
      margin-top: 1rem;
    }
  }

  /* Short desktop windows: less room over the scoreboard and under Next, so the question and Next fit.
     (From 641px, below lib/layout.ts `short`'s 761: every screen above a
     phone's has the game's top padding, while the question's own tightening
     waits for the art and answers to stand side by side.) */
  @media (min-width: 641px) and (max-height: 820px) {
    .game {
      padding-top: clamp(4px, 0.01 * var(--view-h), 16px);
      padding-bottom: max(0.5rem, env(safe-area-inset-bottom));
    }
  }

  /* A phone on its side (lib/layout.ts `flat`): the phone's slim scoreboard
     (in the header's row: App.svelte's `folded`) and banner, clear of the notch, so the question below them fits the
     screen's height (QuestionView sizes it to what's left). */
  @media (orientation: landscape) and (max-height: 500px) and (min-width: 561px) {
    .game {
      gap: 0.2rem;
      /* (At the foot, clear of the home indicator's strip where there is one.) */
      padding: 0 max(1rem, env(safe-area-inset-right)) max(0.25rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
      /* The banner's margins, named for the rush's gauge under it (below). */
      --banner-over: 0.3rem;
      --banner-under: 0.3rem;
      /* How long a line over the cards' prompt stays (below): "Deeper than ever" in (PAST_IN, then its 0.7s), and read. */
      --said-for: 4.5s;
    }
    .banner {
      gap: 0.8rem;
      margin: var(--banner-over) 0 var(--banner-under);
    }
    .banner h2 {
      font-size: 1.3rem;
    }
    .past {
      --track: 0.22em;
    }
    .kicker {
      bottom: 100%;
      font-size: 0.64rem;
      line-height: 1.2;
    }
    /* A Sulphite rush's lines, with no room over the banner here (the
       header's row is right on it, the scoreboard in it): in the line under
       it, at the task line's height (QuestionView, a phone on its side). The
       gauge stays put over each question's task line, unseen under it, there
       for its height (and over the cards' prompt as the first question comes);
       the landing's line over how far the ride came. */
    .kicker.rush-gauge,
    .kicker.landing {
      bottom: auto;
      font-size: 0.72rem;
      line-height: calc(1.05rem * 1.3);
    }
    .kicker.rush-gauge {
      top: calc(var(--banner-over) + 1.3rem * 1.15 + var(--banner-under));
      padding-inline: 44px;
      transition: opacity 0.25s;
    }
    .kicker.landing {
      top: 100%;
    }
    .head:has(> .kicker.landing) + .rush-gained {
      margin-top: calc(1.05rem * 1.3);
    }
    /* The other lines over the banner (one past your best; how far a rush
       that ended in a new zone came), on the cards: in the prompt's line, at
       its height (ChooseCategory's, a phone on its side, the page's 1.45),
       for as long as it's said; then the prompt fades back in, as it says
       what matters on the cards (a team's vote, dig deeper or get out). Gone
       as a question takes that line. */
    .head > .kicker:not(.landing) {
      top: 100%;
      bottom: auto;
      font-size: 0.72rem;
      line-height: calc(1.05rem * 1.45);
      animation: said 0.6s ease-in var(--said-for) forwards;
    }
    .stage:has(> .head > .kicker:not(.landing)) :global(.prompt) {
      animation: prompt-back 0.6s ease-out var(--said-for) both;
    }
    .in-task > .head > .kicker {
      opacity: 0;
      transition: opacity 0.25s;
    }
    .turns:has(> .rush-gauge) :global(.task-text),
    .turns:has(> .rush-gauge) :global(.prompt) {
      visibility: hidden;
      opacity: 0;
      transition:
        opacity 0.25s,
        visibility 0s 0.25s;
    }
    /* What befell you or the team on the question, said in the same line, over it for as long as it's said. */
    .turns:has(.in-task > .delve-line, .in-task > .revived > .delve-line) > .rush-gauge,
    .turns:has(:global(.task .news > p)) > .rush-gauge {
      opacity: 0;
    }
    .skip {
      margin-top: 0.6rem;
    }
    /* The cards ask how much room they have across (ChooseCategory's @container slot). */
    .cards-slot {
      container: slot / inline-size;
    }
  }
  /* A phone's browser on its side, the address bar up: the banner closer
     (from where the lines round ChooseCategory's cards close up, 357px). */
  @media (orientation: landscape) and (max-height: 357px) and (min-width: 561px) {
    .game {
      --banner-over: 0.15rem;
      --banner-under: 0.2rem;
    }
  }
  /* A phone upright (lib/layout.ts `upright`): the game as tall as the room
     under the header (App.svelte), the turn's stage taking what the
     scoreboard, the banner and the lines under it leave, the question
     filling it (QuestionView gives the art what its answers leave). Clear
     of the home indicator's strip at the foot. */
  @media (orientation: portrait) and (max-width: 640px) {
    .game {
      flex: 1;
      padding-bottom: max(0.5rem, env(safe-area-inset-bottom));
    }
    .turns,
    .turn-body {
      flex: 1;
    }
    .q-slot {
      display: flex;
      flex-direction: column;
    }
    .delve-line {
      margin-top: 0.5rem;
      font-size: 0.9375rem;
      line-height: 1.3;
    }
    .skip {
      margin-top: 0.5rem;
    }
  }
  /* A browser's bars up (at most 700px): the banner closer to what's under it. */
  @media (orientation: portrait) and (max-width: 640px) and (max-height: 700px) {
    .game {
      gap: 0.4rem;
    }
    .banner {
      margin-bottom: 0.3rem;
    }
  }
</style>

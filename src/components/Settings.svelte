<script lang="ts">
  // The settings page, opened from the start page and the header's gear
  // (#settings), in two pages under tabs, as the Codex has its three: You,
  // the player and their save (the name and colour beside their token, sync
  // and the backup, and on the right, in the one framed panel, the class
  // sigils and the auras it wears), and Settings (the sound and the screen,
  // and in the framed panel the keys, each on the seal the answers wear in a
  // game). Each is set as the lobby is, on the start page's columns.
  // Everything takes at once and is kept in this browser; only a new name
  // waits for Save.
  // `over`: opened in a room from the header's gear, inside App's sheet over
  // the game: the Settings page alone, without tabs (the room has the name
  // and the token already; neither changes mid-game), and the keys go
  // unframed, the sheet being their frame.
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { fly } from 'svelte/transition';
  import { calm, motion } from '../lib/motion.svelte';
  import { getAmbience, getVolume, isMuted, onSoundChange, setAmbience, setMuted, setVolume, sfx } from '../lib/sound';
  import { SAVER_OFFERED, setBatterySaver } from '../lib/fx/core';
  import { NAME_KEY, session, savedName, saveName } from '../lib/session.svelte';
  import { MAX_NAME, NAMELESS, nameRefusal } from '../lib/names';
  import { pressed, refuseName } from '../lib/nameField';
  import { fingerSlide } from '../lib/fingerSlide';
  import { backdropShadow } from '../lib/backdropShadow';
  import { ACTIONS, OPTIONS, SLOTS, actionDoes, actionName, bindable, keyName, takenFrom, type Action } from '../lib/keys';
  import { clearKey, keybinds, readLayout, resetKeys, setKey } from '../lib/keybinds.svelte';
  import { ACHIEVEMENTS_KEY, loadAchievements } from '../lib/achievements';
  import { achievementsIn } from '../lib/sigils';
  import { CLASSES, type PlayerClass } from '../lib/classSigils';
  import { onStoredElsewhere } from '../lib/storage';
  import { COLOUR_KEY, loadColour, saveColour } from '../lib/colour';
  import { PALETTE, RUBY, STONES } from '../lib/palette';
  import { reservedHueOf } from '../lib/game';
  import { ago, lastSynced, startSync, sync, syncLine, unpair } from '../lib/sync/link.svelte';
  import { backup, bringBack, checkBackup, forgetBackup, keepSafe } from '../lib/backup/backup.svelte';
  import { gpuNotice, openGpuNotice, shownFix } from '../lib/gpuNotice.svelte';
  import SigilPicker from './SigilPicker.svelte';
  import AuraPicker from './AuraPicker.svelte';
  import Avatar from './Avatar.svelte';
  import { WORN, shownAura, type AuraKind } from '../lib/auraKinds';

  let { over = false }: { over?: boolean } = $props();

  // ---- sound ----

  let muted = $state(isMuted());
  let volume = $state(getVolume());
  let ambience = $state(getAmbience());
  onMount(() =>
    onSoundChange(() => {
      muted = isMuted();
      volume = getVolume();
      ambience = getAmbience();
    }),
  );

  function slideVolume(e: Event) {
    setVolume((e.currentTarget as HTMLInputElement).valueAsNumber);
    // Drawn up from muted, the sound comes back.
    if (muted && volume > 0) setMuted(false);
  }
  /** Whether the volume was last moved with the keys: let go of with a pointer, it clicks at its new level; stepped with the arrows, each step sounds a key's press at it. */
  let slidByKey = false;

  // ---- the screen ----

  const saver = $derived(motion.saving);
  /** The levels as heard: none while muted or the battery saver silences the game, the settings kept for when the sound is back. */
  const shownVolume = $derived(muted || saver ? 0 : volume);
  const shownAmbience = $derived(muted || saver ? 0 : ambience);

  // ---- the name ----

  const saved = savedName().trim();
  let name = $state(saved);
  let draft = $state(saved);
  let nameField = $state<HTMLInputElement>();
  let shaking = $state(false);
  function saveDraft(e: Event) {
    e.preventDefault();
    const n = draft.trim();
    if (n === name) return;
    const refusal = nameRefusal(n);
    if (refusal) {
      // (An empty field is refused without a word.)
      refuseName(nameField ?? null, n ? refusal : { reason: null }, (on) => (shaking = on));
      return;
    }
    pressed(e);
    saveName(n);
    name = draft = n;
    nameField?.blur();
  }

  // ---- the colour ----

  /** The avatar colour picked (lib/colour.ts), if any: every seat's but ruby. */
  let colour = $state(loadColour());
  onMount(() => onStoredElsewhere({ [COLOUR_KEY]: () => (colour = loadColour()) }));
  const choosable = PALETTE.slice(0, RUBY).map((c, h) => ({ h, c }));
  /** A colour kept for this name (zoe_arcana's ruby): theirs in every room, so there's none to pick. */
  const kept = $derived(reservedHueOf(name));
  // A name saved in another tab (which may or may not have one), in the field too unless it's being edited.
  onMount(() =>
    onStoredElsewhere({
      [NAME_KEY]: () => {
        const n = savedName().trim();
        if (draft === name) draft = n;
        name = n;
      },
    }),
  );
  function pickColour(h: number | null) {
    if (h === colour || !saveColour(h)) return;
    colour = h;
    session.likeColour();
  }

  // ---- sync ----

  /** The pairing dialog is open. */
  let pairing = $state(false);
  onMount(startSync);
  /** Unpair asked for, waiting for a yes (as the codex's erase does). */
  let unpairing = $state(false);
  /** Paired: a code kept, and another device met under it. */
  const paired = $derived(!!sync.code && sync.met);
  /** A code kept that has met no device yet (let go of in a while if none comes). */
  const waiting = $derived(!!sync.code && !sync.met);
  // (Let go of meanwhile, here or in another tab: neither asks again once paired again.)
  $effect(() => {
    if (!paired) unpairing = false;
  });

  // ---- the backup ----

  onMount(() => void checkBackup());
  /** Forget asked for, waiting for a yes. */
  let forgetting = $state(false);
  $effect(() => {
    if (!backup.on) forgetting = false;
  });
  /** Now, for when it was last saved: moved on every half minute. */
  let now = $state(Date.now());
  onMount(() => {
    const t = setInterval(() => (now = Date.now()), 30_000);
    return () => clearInterval(t);
  });
  const BUSY = { making: 'Making the passkey…', bringing: 'Bringing it back…', forgetting: 'Deleting the copy kept online…' } as const;

  // ---- class sigils ----

  // (Only on the page: in a game the sigil stays as it came in.)
  /** Achievements earned, which unlock sigils (SigilPicker), read again when another tab earns one. */
  let earned = $state(achievementsIn(loadAchievements()));
  onMount(() => onStoredElsewhere({ [ACHIEVEMENTS_KEY]: () => (earned = achievementsIn(loadAchievements())) }));
  let unlocked = $state(0);
  /** The aura worn (AuraPicker), shown on the sigils' token, and how many are found. */
  let aura = $state<AuraKind | null>(null);
  let found = $state(0);
  /** The class shown on the token: the one asked about, else the one worn (SigilPicker). */
  let showing = $state<PlayerClass | undefined>();
  /**
   * Wide enough for the twelve in a row in the framed panel, each still its
   * full size, and only with a pointer that hovers, which is what names each
   * one there; the token then stands large beside the name. Otherwise they
   * take the pickers' own grid under it, the token with them (and the page may scroll).
   */
  const roomy = new MediaQuery('(min-width: 1100px) and (hover: hover)');
  /** The token beside the name, in a roomy window. */
  const TOKEN = 104;

  // ---- the two pages ----

  type Tab = 'you' | 'settings';
  const TABS: { key: Tab; label: string }[] = [
    { key: 'you', label: 'You' },
    { key: 'settings', label: 'Settings' },
  ];
  /**
   * The page shown: You as it opens, the one every line sending players here
   * means (a sigil to unlock, sync, the backup). Over a game there's only Settings.
   */
  let tab = $state<Tab>('you');
  const tabs = new Map<Tab, HTMLButtonElement>();
  const tabRef = (key: Tab) => (el: HTMLButtonElement) => {
    tabs.set(key, el);
    return () => tabs.delete(key);
  };
  /** Arrow keys move between the tabs, as a tab list does. */
  function tabKey(e: KeyboardEvent) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = TABS.findIndex((t) => t.key === tab);
    tab = TABS[(i + step + TABS.length) % TABS.length].key;
    sfx('key', { from: { from: tabs.get(tab) } });
    tabs.get(tab)?.focus();
  }
  /** Whether a page is out of sight: the one not picked (none over a game). */
  const outOfSight = (t: Tab) => !over && tab !== t;

  // ---- keys ----

  /** Only where there's a keyboard to speak of: anything with a mouse or the like (App's sheet is narrower without). */
  const keyboard = new MediaQuery('(any-pointer: fine)');
  onMount(readLayout);

  /** The seal waiting for a key, if one is. */
  let listening = $state<{ action: Action; slot: number } | null>(null);
  /** What the last key set took from another action, to say so. */
  let moved = $state<{ key: string; from: Action } | null>(null);

  const cap = (code: string | undefined) => (code ? keyName(code, keybinds.layout) : '');

  function listen(action: Action, slot: number) {
    moved = null;
    listening = listening?.action === action && listening.slot === slot ? null : { action, slot };
  }

  /** Heard first, while a seal waits: the key pressed goes to it, and nothing else hears it. */
  function capture(e: KeyboardEvent) {
    if (!listening || e.ctrlKey || e.metaKey || e.altKey) return;
    // Tab still moves the focus, and ends the wait as a click elsewhere would.
    if (e.code === 'Tab') {
      listening = null;
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const { action, slot } = listening;
    // Taken or cleared, a key's press, from the seal it went to.
    const seal = { from: { from: e.target as Element | null } };
    if (e.code === 'Backspace') {
      sfx('key', seal);
      clearKey(action, slot);
      listening = null;
      return;
    }
    // (Shift and the like alone: still waiting.)
    if (!bindable(e.code)) return;
    const taken = takenFrom(keybinds.map, action, e.code);
    setKey(action, slot, e.code);
    sfx('key', seal);
    moved = taken;
    listening = null;
  }

  /** A press anywhere but on a seal stops the wait. */
  function away(e: PointerEvent) {
    if (listening && !(e.target as Element | null)?.closest?.('.seal')) listening = null;
  }

  const ANSWERS = ACTIONS.slice(0, OPTIONS);
  const IN_GAME: Action[] = ['next', 'detonate'];
  const ANYWHERE: Action[] = ['mute', 'settings'];
  /** A fly-in on the page; none in the sheet over a game, which comes in as one. */
  const enter = (x: number, delay: number) => (over ? { duration: 0 } : { x, duration: 500, delay });
</script>

<svelte:window onkeydowncapture={capture} onpointerdown={away} />

{#snippet keyRow(a: Action)}
  <div class="key-row">
    <span class="key-name">{actionName(a)}</span>
    {#each Array.from({ length: SLOTS }, (_, i) => i) as slot (slot)}
      {@const code = keybinds.map[a][slot]}
      {@const on = listening?.action === a && listening.slot === slot}
      <button
        class="seal"
        class:on
        class:wide={[...cap(code)].length > 1}
        class:empty={!code}
        data-sfx="none"
        onclick={() => listen(a, slot)}
        aria-label="{actionName(a)}{a.startsWith('option') ? ' option' : ''}, {slot ? 'second' : 'first'} key: {code ? cap(code) : 'none'}"
      >
        <!-- Kept while it waits, out of sight, so the seal keeps its width. -->
        <span class:hush={on}>{cap(code)}</span>
      </button>
    {/each}
  </div>
{/snippet}

<div class="settings" class:over>
  {#if !over}
    <div class="tabs" role="tablist" aria-label="Settings pages" in:fly={calm({ y: -12, duration: 500 })}>
      {#each TABS as t (t.key)}
        <button
          {@attach tabRef(t.key)}
          role="tab"
          id="settings-tab-{t.key}"
          class:on={tab === t.key}
          aria-selected={tab === t.key}
          aria-controls="settings-page-{t.key}"
          tabindex={tab === t.key ? 0 : -1}
          onclick={() => (tab = t.key)}
          onkeydown={tabKey}
        >
          <span class="tab-in"><span class="tab-label">{t.label}</span></span>
        </button>
      {/each}
    </div>
  {/if}

  <!-- Both pages kept, the one not picked out of sight: on a desktop in the one place, as tall as the taller, so the tabs never move. -->
  <div class="pages">
    {#if !over}
      <div class="page" class:away={outOfSight('you')} inert={outOfSight('you')} id="settings-page-you" role="tabpanel" aria-labelledby="settings-tab-you">
        <div class="cols you" class:one={!roomy.current}>
          <div class="col side">
            <!-- The colour under the name, or beside the heading on a narrower screen: picked again, it's let go. -->
            {#if roomy.current}
              <section class="block who" in:fly={enter(-30, 50)}>
                <Avatar name={name || NAMELESS} hue={kept ?? colour ?? 0} size={TOKEN} sigil={showing} aura={shownAura(aura, showing)} />
                <div class="who-in">
                  {@render nameForm()}
                  {@render swatches()}
                </div>
              </section>
            {:else}
              <section class="block" in:fly={enter(-30, 50)}>
                <header>
                  <h2>Name and colour</h2>
                  {@render swatches()}
                </header>
                {@render nameForm()}
              </section>
            {/if}
            <section class="block" in:fly={enter(-30, 110)}>
              {@render save()}
            </section>
          </div>

          {#if roomy.current}
            <section class="col block look panel" use:backdropShadow={{ fill: 'linear' }} in:fly={enter(30, 200)}>{@render look()}</section>
          {:else}
            <section class="block look under" in:fly|global={calm({ y: 20, duration: 500, delay: 110 })}>{@render look()}</section>
          {/if}
        </div>
      </div>
    {/if}

    <div class="page" class:away={outOfSight('settings')} inert={outOfSight('settings')} id="settings-page-settings" role={over ? undefined : 'tabpanel'} aria-labelledby={over ? undefined : 'settings-tab-settings'}>
      <div class="cols" class:one={!keyboard.current} class:over>
        <div class="col side">
          <section class="block" in:fly={enter(-30, 50)}>
            <header><h2>Sound</h2></header>
            <div class="row">
              <label class="label" for="set-volume">Volume</label>
              <div class="slide">
                <input id="set-volume" use:fingerSlide type="range" min="0" max="1" step="0.05" value={shownVolume} oninput={slideVolume} disabled={saver} onkeydown={() => (slidByKey = true)} onpointerdown={() => (slidByKey = false)} onchange={() => sfx(slidByKey ? 'key' : 'click')} style:--level={shownVolume} />
                <span class="num">{Math.round(shownVolume * 100)}</span>
              </div>
            </div>
            <div class="row">
              <label class="label" for="set-ambience">Ambience</label>
              <div class="slide">
                <input id="set-ambience" use:fingerSlide type="range" min="0" max="1" step="0.05" value={shownAmbience} oninput={(e) => setAmbience(e.currentTarget.valueAsNumber)} disabled={muted || saver} style:--level={shownAmbience} />
                <span class="num">{Math.round(shownAmbience * 100)}</span>
              </div>
            </div>
          </section>

          <section class="block" in:fly={enter(-30, 110)}>
            <header><h2>Screen</h2></header>
            <!-- A touch device's alone: nobody else gets the game with its motion held (fx/core's SAVER_OFFERED). -->
            {#if SAVER_OFFERED}
              <div class="row">
                <span class="label">Battery saver</span>
                <div class="seg">
                  <button class:on={saver} onclick={() => setBatterySaver(true)}>On</button>
                  <button class:on={!saver} onclick={() => setBatterySaver(false)}>Off</button>
                </div>
              </div>
            {/if}
            <div class="row">
              <span class="label">Room code</span>
              <div class="seg">
                <button class:on={!session.hideCode} onclick={() => session.setHideCode(false)}>Shown</button>
                <button class:on={session.hideCode} onclick={() => session.setHideCode(true)}>Hidden</button>
              </div>
            </div>
            <!-- Only where the browser draws the game without the GPU: the way back to the notice's steps (lib/gpuNotice.svelte.ts). -->
            {#if gpuNotice.off}
              <div class="row">
                <!-- (Named as the browser's own settings name it, as the notice's title is.) -->
                <span class="label">{shownFix().name}</span>
                <button class="btn small" onclick={openGpuNotice}>How to turn it on</button>
                <p class="blurb">Off in your browser, which makes the game slow and choppy.</p>
              </div>
            {/if}
          </section>
        </div>

        {#if keyboard.current && over}
          <section class="col block keys" in:fly={enter(30, 200)}>{@render keys()}</section>
        {:else if keyboard.current}
          <section class="col block keys panel" use:backdropShadow={{ fill: 'linear' }} in:fly={enter(30, 200)}>{@render keys()}</section>
        {/if}
      </div>
    </div>
  </div>
</div>

{#if pairing}
  <!-- (Loaded only as it opens: the QR code's drawing comes with it.) -->
  {#await import('./SyncDialog.svelte') then { default: SyncDialog }}
    <SyncDialog onclose={() => (pairing = false)} />
  {/await}
{/if}

{#snippet nameForm()}
  <form class="name-row" onsubmit={saveDraft}>
    <input
      class="field name"
      class:shake={shaking}
      bind:this={nameField}
      bind:value={draft}
      maxlength={MAX_NAME}
      placeholder="Your name"
      aria-label="Your name"
      autocomplete="off"
      spellcheck="false"
      autocorrect="off"
      enterkeyhint="done"
    />
    <button class="btn" type="submit" data-sfx="none" disabled={draft.trim() === name}>Save</button>
  </form>
{/snippet}

{#snippet swatches()}
  {#if kept !== undefined}
    <div class="swatches">
      <span class="swatch on" style:--c={PALETTE[kept]} role="img" aria-label="Your colour: {STONES[kept]}, kept for you" title="{STONES[kept]}, kept for you"></span>
    </div>
  {:else}
    <div class="swatches" role="radiogroup" aria-label="Your colour">
      {#each choosable as { h, c } (h)}
        <button
          class="swatch"
          class:on={colour === h}
          style:--c={c}
          role="radio"
          aria-checked={colour === h}
          aria-label={STONES[h]}
          title={colour === h ? `${STONES[h]}, your colour in a room while nobody who picked it first is there` : STONES[h]}
          onclick={() => pickColour(colour === h ? null : h)}
        ></button>
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet save()}
  <div class="row sync-row">
    <span class="label">Sync</span>
    <button class="btn small" onclick={() => (pairing = true)}>{paired ? 'Pair another' : 'Pair a device'}</button>
    <!-- What it does stays beneath whatever it says now, unseen: the longest of them, so the row keeps its height and nothing below it jumps as a pairing starts or ends. -->
    <p class="blurb say" class:linked={paired && sync.status === 'linked'}>
      <span class:unseen={waiting || paired}>Keeps your codex, Delve runs and achievements the same on your phone and computer while both are on the site.</span>
      {#if waiting}
        <span>{syncLine()} <button class="reset" onclick={unpair}>Cancel</button></span>
      {:else if paired && unpairing}
        <span
          >Stop syncing here? What came from your other devices stays.
          <button class="reset" onclick={() => ((unpairing = false), unpair())}>Unpair</button><span class="sep bullet" aria-hidden="true">•</span><button class="reset" onclick={() => (unpairing = false)}>Keep it</button></span
        >
      {:else if paired}
        <!-- When it last synced on a line of its own, by the light: the two sentences never break mid-way into each other. -->
        {@const since = lastSynced()}
        <span class="paired"
          ><span class="light" class:on={sync.status === 'linked'} aria-hidden="true"></span>{#if since}{since}<br />{/if}{syncLine(false)}
          <button class="reset" onclick={() => (unpairing = true)}>Unpair</button></span
        >
      {/if}
    </p>
  </div>
  <!-- (Shown where a passkey can be made here, or where it keeps with another device's: a browser that can't make one still sees that, and can stop.) -->
  {#if backup.supported || backup.on}
    <!-- Set as Sync is: what it does stays beneath whatever it says now, unseen, so the row keeps its height. -->
    <div class="row sync-row backup-row">
      <span class="label">Backup</span>
      <!-- Kept in its place once it keeps with a passkey of its own, out of sight, so the row keeps its height; with another device's, it stays: this one may make its own. -->
      <button class="btn small" class:gone={(backup.on && !backup.borrowed) || !backup.supported} disabled={!!backup.busy || (backup.on && !backup.borrowed) || !backup.supported} onclick={keepSafe}>Keep it safe</button>
      <p class="blurb say" class:linked={backup.on && !backup.busy && !forgetting && !!backup.savedAt && !backup.failing}>
        <span class:unseen={backup.on || !!backup.busy}
          >A passkey keeps your codex, Delve runs and achievements if the browser clears them, and brings them to a new phone. Made one before? <button class="reset" disabled={!!backup.busy} onclick={bringBack}>Bring it back</button></span
        >
        {#if backup.busy}
          <span>{backup.busy === 'forgetting' && backup.borrowed ? 'Stopping…' : BUSY[backup.busy]}</span>
        {:else if backup.on && forgetting}
          <!-- (With another device's passkey, this browser only stops: that device's copy is its own backup.) -->
          <span
            >{backup.borrowed ? 'Stop keeping this browser? Your other device’s copy stays.' : 'Delete the copy kept online? Your progress here stays, and every device using this passkey stops keeping.'}
            <button class="reset" onclick={() => ((forgetting = false), void forgetBackup())}>{backup.borrowed ? 'Stop' : 'Delete'}</button><span class="sep bullet" aria-hidden="true">•</span><button class="reset" onclick={() => (forgetting = false)}>Keep it</button></span
          >
        {:else if backup.on}
          <!-- Saved only once the server has it: until then, and while it can't be reached, the line says so and the light is out. -->
          <!-- And under it, the way to another passkey (one made before the browser was wiped, say), while the server can be reached. -->
          {@const saved = backup.savedAt ? `saved ${ago(backup.savedAt, Math.max(now, backup.savedAt))}` : 'not saved yet'}
          <span class="paired"
            ><span class="light" class:on={!!backup.savedAt && !backup.failing} aria-hidden="true"></span>Kept with {backup.borrowed ? 'your other device’s passkey' : 'your passkey'}, {saved}{backup.failing
              ? backup.savedAt
                ? '. The server can’t be reached just now.'
                : ': the server can’t be reached just now.'
              : '.'}
            <button class="reset" onclick={() => (forgetting = true)}>Forget</button
            >{#if !backup.failing && backup.supported}<br /><span class="again">Made one before? <button class="reset" onclick={bringBack}>Bring it back</button></span>{/if}</span
          >
        {/if}
      </p>
    </div>
  {/if}
{/snippet}

<!-- The class sigils and the auras, worn on the one token: beside the name in a roomy window, the sigils' own otherwise. -->
{#snippet look()}
  <header>
    <h2>Class sigils</h2>
    <span class="count">{unlocked} / {CLASSES.length}</span>
  </header>
  <SigilPicker achievements={earned} bind:unlocked bind:showing strip={roomy.current} avatar={!roomy.current} hue={kept ?? colour ?? 0} {aura} />
  <header class="aura-head">
    <h2>Auras</h2>
    <span class="count">{found} / {WORN.length}</span>
  </header>
  <AuraPicker strip={roomy.current} bind:worn={aura} bind:found />
{/snippet}

{#snippet keys()}
        <header>
          <h2>Keys</h2>
          <!-- Kept in its place with nothing to reset, so the heading never moves. -->
          <button class="reset" class:gone={!keybinds.changed} disabled={!keybinds.changed} onclick={() => ((moved = null), (listening = null), resetKeys())}>Reset</button>
        </header>

        <h3 class="group">Answers and cards</h3>
        <div class="key-grid answers">
          {#each ANSWERS as a (a)}{@render keyRow(a)}{/each}
        </div>

        <!-- Side by side, under the answers' two columns, their seals in line with them. -->
        <div class="groups">
          <div>
            <h3 class="group">In a game</h3>
            <div class="key-grid">
              {#each IN_GAME as a (a)}{@render keyRow(a)}{/each}
            </div>
          </div>
          <div>
            <h3 class="group">Anywhere</h3>
            <div class="key-grid">
              {#each ANYWHERE as a (a)}{@render keyRow(a)}{/each}
            </div>
          </div>
        </div>

        <!-- One line, kept, at the panel's foot: what to do, or what the last key changed. -->
        <p class="note" aria-live="polite">
          {#if listening}
            Press a key. Backspace clears it; Tab or a click elsewhere keeps the old one.
          {:else if moved}
            {cap(moved.key)} no longer {actionDoes(moved.from)}.
          {:else}
            Click a key to change it.
          {/if}
        </p>
{/snippet}

<style>
  /* The lobby's stage: the start page's columns, at their sizes, its sides
     clear of a phone's notch on its side, as the lobby's are. */
  .settings {
    width: min(980px, 100%);
    margin: 0 auto;
    padding: 1.5rem max(1rem, env(safe-area-inset-right)) 3rem max(1rem, env(safe-area-inset-left));
  }
  /* In the sheet over a game: the sheet's width, its padding the only margin. */
  .settings.over {
    width: 100%;
    padding: 1rem 0 0;
  }
  .cols {
    display: grid;
    grid-template-columns: 1fr 1.33fr;
    gap: 1.2rem;
    align-items: start;
  }
  .cols:not(.one, .over) {
    align-items: stretch;
  }
  /* In the sheet: the keys beyond a hairline, room on either side of it. */
  .cols.over:not(.one) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
    gap: 0;
  }
  .cols.over:not(.one) .keys {
    margin-left: 2rem;
    padding-left: 2rem;
    border-left: 1px solid var(--line);
  }
  /* On the You page the two columns end level: the side's blocks share out what's left. */
  .cols.you:not(.one) .col.side {
    justify-content: space-between;
  }
  /* But the keys' card keeps its own height: where the side runs longer, it sits midway beside it rather than
     stretching into a bare band of panel. */
  .cols:not(.one, .over) .keys.panel {
    align-self: center;
  }
  .cols.one {
    grid-template-columns: minmax(0, 480px);
    justify-content: center;
  }
  /* In the sheet with no keys to show (a touch screen), where there's the
     width: the sound and the screen side by side, so a phone on its side
     sees them whole. */
  @media (min-width: 640px) {
    .cols.over.one {
      grid-template-columns: minmax(0, 1fr);
    }
    .cols.over.one .col.side {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 0 2.5rem;
      align-items: start;
    }
    /* (The sheet is narrower there, App.svelte: the sliders as short as a narrow phone's, beside their names.) */
    .cols.over.one .slide input {
      --len: 140px;
    }
  }
  @media (max-height: 500px) {
    .settings.over {
      padding-top: 0.5rem;
    }
  }
  .col.side {
    display: flex;
    flex-direction: column;
    gap: 1.6rem;
    min-width: 0;
  }
  .block {
    min-width: 0;
  }
  .panel {
    padding: 1.4rem;
  }

  /* ---- the two pages, under the Codex's tabs ---- */
  .tabs {
    display: flex;
    justify-content: center;
    gap: 0.4rem;
    margin: 0 auto 1.6rem;
    width: min(360px, 100%);
    border-bottom: 1px solid var(--line);
  }
  .tabs button {
    flex: 1;
    display: flex;
    justify-content: center;
    padding: 0.55rem 0.8rem 0.6rem;
    background: none;
    border: 0;
    cursor: pointer;
    color: var(--muted);
    transition: color 0.25s;
  }
  .tab-label {
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 0.86rem;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    /* No trailing letter spacing: the label ends where its letters do. */
    margin-right: -0.22em;
  }
  .tab-in {
    position: relative;
    display: inline-flex;
  }
  .tab-in::after {
    content: '';
    position: absolute;
    left: -0.7rem;
    right: -0.7rem;
    /* Down through the button's padding onto the tabs' line. */
    bottom: calc(-0.6rem - 1px);
    height: 2px;
    background: linear-gradient(90deg, transparent, var(--unique-hi), #fbe6b0, var(--unique-hi), transparent);
    box-shadow: 0 0 10px rgba(224, 138, 68, 0.6);
    opacity: 0;
    scale: 0.4 1;
    transition:
      opacity 0.3s,
      scale 0.4s var(--ease-out);
  }
  .tabs button:hover {
    color: var(--gold-hi);
  }
  .tabs button.on {
    color: var(--gold-hi);
    text-shadow: 0 0 12px rgba(224, 138, 68, 0.35);
  }
  .tabs button.on .tab-in::after {
    opacity: 1;
    scale: 1 1;
  }
  /* The page not picked: gone, or on a desktop kept in the one place out of sight, fading as the other comes. */
  .pages {
    display: grid;
  }
  .page {
    min-width: 0;
    transition:
      opacity 0.25s,
      visibility 0.25s;
  }
  .page.away {
    display: none;
  }

  /* Your token, large, beside the name and under it the colours, six and five. */
  .who {
    display: flex;
    align-items: center;
    gap: 1.5rem;
  }
  .who-in {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .who .name-row {
    padding-top: 0;
    border-top: 0;
  }
  .who .swatches {
    display: grid;
    grid-template-columns: repeat(6, 22px);
    justify-content: start;
    gap: 14px;
  }
  /* A section's name, as the lobby and the start page name theirs. */
  .block header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    margin-bottom: 0.4rem;
  }
  .block h2 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 1.12rem;
    letter-spacing: 0.02em;
    color: var(--gold);
  }

  /* A setting on one line: its name, then its choices (the lobby's rows). */
  .row {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 0.3rem 1rem;
    padding: 0.7rem 0;
    border-top: 1px solid rgba(59, 48, 36, 0.6);
  }
  /* A setting's name reads as words, not as a caption (app.css .label). */
  .label {
    margin: 0;
    font-family: var(--font-body);
    font-size: 1rem;
    letter-spacing: 0;
    text-transform: none;
    color: var(--text-lo);
  }
  .blurb {
    grid-column: 1 / -1;
    margin: 0;
    font-size: 0.9375rem;
    font-style: italic;
    color: var(--note);
  }

  /* The lobby's setting buttons. */
  .seg {
    display: flex;
    gap: 0.4rem;
  }
  .seg > button {
    min-width: 64px;
    padding: 0.45rem 0.7rem;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 0.85rem;
    color: var(--muted);
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid var(--line);
    border-radius: 3px;
    cursor: pointer;
    transition: all 0.2s;
  }
  .seg > button:hover {
    color: var(--gold-hi);
    border-color: var(--gold-lo);
  }
  .seg > button.on {
    color: #fff1cf;
    background: linear-gradient(180deg, #8a5a22, #452a0e);
    border-color: var(--gold);
    text-shadow: 0 0 10px rgba(255, 220, 160, 0.5);
    box-shadow:
      inset 0 1px 0 rgba(255, 230, 170, 0.3),
      0 0 14px rgba(201, 164, 92, 0.3);
  }
  .seg > button:active {
    transform: scale(0.96);
  }

  /* The header's volume slider laid flat, its level beside it in Cinzel. */
  .slide {
    display: flex;
    align-items: center;
    gap: 0.9rem;
  }
  .num {
    min-width: 2.2em;
    text-align: right;
    font-family: var(--font-cinzel);
    font-weight: 700;
    font-size: 0.86rem;
    color: var(--gold-hi);
  }
  /* The thumb is drawn --thumb wide and taken hold of --grip wide, a
     finger's on a touch screen: the slider reaches past its track by the
     difference on either side, into the gap beside it, so it stands where a
     mouse's does and its track is as long (--len). A finger anywhere on it
     takes the thumb there (lib/fingerSlide.ts). */
  .slide input {
    --thumb: 12px;
    --grip: var(--thumb);
    --len: 180px;
    --pad: calc((var(--grip) - var(--thumb)) / 2);
    width: calc(var(--len) + 2 * var(--pad));
    height: max(24px, var(--grip));
    margin: calc((24px - max(24px, var(--grip))) / 2) calc(-1 * var(--pad));
    appearance: none;
    background: none;
    cursor: pointer;
  }
  @media (pointer: coarse) {
    .slide input {
      --grip: 36px;
    }
  }
  /* Off (the ambience while muted, both under the battery saver): grey, its level too, the gold gone with the sound. */
  .slide {
    transition:
      filter 0.15s,
      opacity 0.15s;
  }
  .slide:has(input:disabled) {
    filter: grayscale(1);
    opacity: 0.4;
  }
  .slide input:disabled {
    cursor: not-allowed;
  }
  .slide input::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    /* Gold up to the thumb's middle, which runs from half a grip in at either
       end; nothing drawn past the track, in the grip's reach beyond it. */
    --fill: calc(var(--grip) / 2 + (100% - var(--grip)) * var(--level, 0));
    background: linear-gradient(
      90deg,
      transparent var(--pad),
      var(--gold) var(--pad) var(--fill),
      var(--line) var(--fill) calc(100% - var(--pad)),
      transparent calc(100% - var(--pad))
    );
  }
  .slide input::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(90deg, transparent var(--pad), var(--line) var(--pad) calc(100% - var(--pad)), transparent calc(100% - var(--pad)));
  }
  .slide input::-moz-range-progress {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(90deg, transparent var(--pad), var(--gold) var(--pad));
  }
  .slide input::-webkit-slider-thumb {
    appearance: none;
    width: var(--grip);
    height: var(--grip);
    /* Centred on the 4px track. */
    margin-top: calc((4px - var(--grip)) / 2);
    border-radius: 50%;
    background: var(--gold-hi);
    box-shadow: 0 0 8px rgba(241, 217, 155, 0.6);
  }
  .slide input::-moz-range-thumb {
    width: var(--grip);
    height: var(--grip);
    border: 0;
    border-radius: 50%;
    background: var(--gold-hi);
    box-shadow: 0 0 8px rgba(241, 217, 155, 0.6);
  }
  /* A grip wider than the thumb: the thumb and its glow drawn in its middle, the rest of it clear. */
  @media (pointer: coarse) {
    .slide input {
      --dot: radial-gradient(
        circle closest-side,
        var(--gold-hi) calc(var(--thumb) / 2 - 0.5px),
        rgba(241, 217, 155, 0.45) calc(var(--thumb) / 2 + 0.5px),
        transparent calc(var(--thumb) / 2 + 7px)
      );
    }
    .slide input::-webkit-slider-thumb {
      background: var(--dot);
      box-shadow: none;
    }
    .slide input::-moz-range-thumb {
      background: var(--dot);
      box-shadow: none;
    }
  }

  /* The name and its Save, as the start page asks for a name. */
  .name-row {
    display: flex;
    gap: 0.5rem;
    padding-top: 0.7rem;
    border-top: 1px solid rgba(59, 48, 36, 0.6);
  }
  .name-row .field {
    flex: 1;
    min-width: 0;
  }
  /* Sync under the name, as the room code is set: the way to pair, and under it what it does or how it stands (Unpair there, as Reset is by the keys). */
  .sync-row {
    margin-top: 0.7rem;
    padding-bottom: 0;
  }
  .sync-row .say {
    display: grid;
  }
  .sync-row .say > span {
    grid-area: 1 / 1;
  }
  /* (Hidden from screen readers too, as visibility: hidden is.) */
  .sync-row .unseen {
    visibility: hidden;
  }
  /* The line turns green as the link comes up, and back as it goes, with the light. */
  .sync-row .say {
    transition: color 0.4s;
  }
  .sync-row .blurb.linked {
    color: var(--verdict-good-icon);
  }
  .sync-row .reset {
    margin-left: 0.3rem;
  }
  /* Lit while another device is linked; an empty ring while it isn't. */
  .sync-row .light {
    display: inline-block;
    width: 0.5em;
    height: 0.5em;
    margin-right: 0.45em;
    border-radius: 50%;
    border: 1px solid var(--gold-lo);
    vertical-align: 0.08em;
    /* (A dot this small: its glow is cheap to fade.) */
    transition:
      background-color 0.4s,
      border-color 0.4s,
      box-shadow 0.4s;
  }
  /* Every line after the light's in line with the words beside it, the light hung out in front. */
  .sync-row .paired {
    padding-left: calc(0.95em + 2px);
    text-indent: calc(-0.95em - 2px);
  }
  /* (Inherited: Unpair, a box of its own, keeps its words where it is.) */
  .sync-row .paired > * {
    text-indent: 0;
  }
  .sync-row .light.on {
    border-color: transparent;
    background: currentColor;
    box-shadow: 0 0 0.35em currentColor;
  }
  .backup-row .btn.gone {
    visibility: hidden;
  }
  /* The way to another passkey, under how it stands: an aside, so it keeps the note's grey as the line turns green. */
  .backup-row .again {
    color: var(--note);
  }
  .sync-row .sep {
    margin-left: 0.4rem;
    color: var(--gold-lo);
    font-style: normal;
  }
  /* The colours as the avatars wear them, a ring of gold round the one picked. */
  .swatches {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.7rem;
  }
  .swatch {
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--c), white 35%), var(--c) 60%, color-mix(in srgb, var(--c), black 45%));
    box-shadow:
      0 0 0 2px #0c0a08,
      0 0 0 3px color-mix(in srgb, var(--c), black 30%);
    cursor: pointer;
    transition:
      transform 0.15s,
      box-shadow 0.15s;
  }
  .swatch:hover {
    transform: scale(1.12);
  }
  .swatch.on {
    box-shadow:
      0 0 0 2px #0c0a08,
      0 0 0 3.5px var(--gold);
  }
  /* The one kept for the name: shown, not picked. */
  span.swatch {
    cursor: default;
  }
  span.swatch:hover {
    transform: none;
  }
  .swatch:focus-visible {
    outline: 2px solid var(--gold);
    outline-offset: 4px;
  }
  /* For a finger: larger, on a line of their own under the heading, six and five, as far apart across as down. */
  @media (pointer: coarse) {
    .swatches {
      flex-basis: 100%;
      display: grid;
      grid-template-columns: repeat(6, 34px);
      justify-content: start;
      gap: 14px;
      margin: 0.35rem 0 0.4rem;
    }
    .swatch {
      width: 34px;
      height: 34px;
    }
  }
  .shake {
    animation: shake 0.4s;
  }
  @keyframes shake {
    20%,
    60% {
      transform: translateX(-5px);
    }
    40%,
    80% {
      transform: translateX(5px);
    }
  }

  /* ---- keys ---- */
  .keys header {
    margin-bottom: 1rem;
  }
  .reset {
    padding: 0;
    background: none;
    border: 0;
    cursor: pointer;
    font-family: var(--font-body);
    /* (Upright, a control, in the italic status line it sits in.) */
    font-style: normal;
    font-size: 0.95rem;
    color: var(--muted);
    text-decoration: underline;
    text-decoration-color: var(--gold-lo);
    text-underline-offset: 3px;
  }
  .reset:hover {
    color: var(--gold-hi);
  }
  .reset.gone {
    visibility: hidden;
  }
  /* The lobby's rules' small capitals, naming each group. */
  .group {
    margin: 0 0 0.35rem;
    font-family: var(--font-display);
    font-weight: 400;
    font-size: 0.7rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--gold);
  }
  .key-grid {
    display: grid;
    gap: 0 1.6rem;
    margin-bottom: 0.7rem;
  }
  /* The class sigils and the auras: in the framed panel, or under the rest past a hairline. */
  .look.under {
    margin-top: 1.35rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--line);
  }
  .look header {
    margin-bottom: 0.25rem;
  }
  .look .aura-head {
    margin-top: 1.6rem;
  }
  .look.panel header {
    margin-bottom: 0.4rem;
  }
  .look.panel :global(.auras) {
    gap: 0.5rem;
  }
  .count {
    font-family: var(--font-cinzel);
    font-size: 0.85rem;
    font-style: normal;
    color: var(--muted);
  }
  .groups {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 1.6rem;
  }
  /* The ten answers in two columns of five, read down: first to fifth, then sixth to tenth. */
  .key-grid.answers {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: repeat(5, auto);
    grid-auto-flow: column;
  }
  /* Each seal in a column of its own, the same in every row and both groups,
     so the keys line up down the panel (a long name, Page Down, widens its own row). */
  .key-row {
    display: grid;
    grid-template-columns: 1fr minmax(46px, max-content) minmax(46px, max-content);
    justify-items: center;
    align-items: center;
    gap: 0.3rem;
    padding: 0.24rem 0;
    border-top: 1px solid rgba(59, 48, 36, 0.45);
  }
  .key-name {
    justify-self: start;
    font-size: 1rem;
    color: var(--text-lo);
  }
  /* A key on the seal the answers wear in a game (QuestionView's .key), drawn
     out for a key whose name is a word; a waiting one is lit and breathes. */
  .seal {
    position: relative;
    isolation: isolate;
    width: 30px;
    height: 30px;
    padding: 2px 0 0;
    display: grid;
    place-items: center;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 0.8rem;
    color: var(--gold);
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid var(--gold-lo);
    border-radius: 15px;
    cursor: pointer;
    white-space: nowrap;
    transition:
      color 0.25s,
      border-color 0.25s,
      box-shadow 0.25s;
  }
  .seal.wide {
    width: auto;
    min-width: 30px;
    padding-inline: 0.6em;
    font-size: 0.68rem;
  }
  .seal::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(circle at 50% 30%, rgba(196, 128, 50, 0.6), rgba(60, 36, 12, 0.5) 75%);
    opacity: 0;
    transition: opacity 0.3s;
  }
  .seal:hover,
  .seal.on {
    color: #fff4d8;
    border-color: var(--gold-hi);
    box-shadow: 0 0 12px rgba(241, 217, 155, 0.4);
  }
  .seal:hover::before,
  .seal.on::before {
    opacity: 1;
  }
  /* The breath, on a layer of its own (will-change): its glow drawn again
     every frame, as a box-shadow animated is, but only the seal's (77 × 77, 16k px),
     not the page round it (135k px a frame without). */
  .seal.on {
    will-change: opacity;
    animation: breathe 1.1s ease-in-out infinite alternate;
  }
  @keyframes breathe {
    to {
      box-shadow: 0 0 20px rgba(241, 217, 155, 0.65);
    }
  }
  /* Held still with the battery saver on, or in the still mode: lit, not breathing. */
  :global(html[data-saver]) .seal.on {
    animation: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .seal.on {
      animation: none;
    }
  }
  .hush {
    visibility: hidden;
  }
  /* No key: the seal's ring alone, faint. */
  .seal.empty:not(.on) {
    border-style: dashed;
    border-color: rgba(125, 99, 51, 0.6);
  }
  .note {
    min-height: 1.4em;
    margin: 0.2rem 0 0;
    font-size: 0.95rem;
    font-style: italic;
    color: var(--note);
  }

  @media (max-width: 760px) {
    .cols {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 420px) {
    .slide input {
      --len: 140px;
    }
  }
  /* Desktop: the lobby's stage, straight on the backdrop, the columns in the middle of the window's height. */
  @media (min-width: 1100px) {
    .settings:not(.over) {
      width: 100%;
      min-height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: clamp(10px, 0.024 * var(--view-h), 40px) max(32px, 50% - 600px);
    }
    .cols:not(.one, .over) {
      grid-template-columns: 440px 600px;
      justify-content: space-between;
      gap: 0;
    }
  }
  /* (Only where the You page is roomy, as tall as the other: a narrower one runs on, and would leave Settings a long empty scroll.) */
  @media (min-width: 1100px) and (hover: hover) {
    .settings:not(.over) .page {
      grid-area: 1 / 1;
    }
    .settings:not(.over) .page.away {
      display: block;
      visibility: hidden;
      opacity: 0;
    }
  }
</style>

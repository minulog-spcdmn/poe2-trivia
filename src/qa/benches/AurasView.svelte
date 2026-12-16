<script lang="ts">
  // The player auras try-out's view (./auras.ts): the aura picked in one of
  // the game's places, the real screen in a frame filling this one (a scene
  // at the desk's size, one player wearing it: qa.html?frame=...&aurawho=);
  // or on an avatar at 32 px and 96 px; or every aura so. Its player has a
  // moment as the panel's buttons are pressed (what lib/fx/moments.ts tells
  // the aura in a game), told to the screen's frame (frame/auraMoments.ts).
  import { onMount } from 'svelte';
  import Avatar from '../../components/Avatar.svelte';
  import type { PieceProps } from '../bench.ts';
  import type { PlayerClass } from '../../lib/classSigils.ts';
  import { WORN, AURA_NAMES, type AuraKind } from '../../lib/auraKinds.ts';
  import { RUBY } from '../../lib/palette.ts';
  import { auraFeels } from '../../lib/fx/playerAura.ts';
  import type { AuraEvent } from '../../lib/fx/auras/common.ts';
  import { onAction } from '../frame/pieceState.svelte.ts';
  import { deskOrigin, isDeskMessage, isFrameMessage } from '../messages.ts';
  import type { AuraMoment } from '../frame/auraMoments.ts';
  import { AURA_PLACES } from './auras.ts';

  let { v, small }: PieceProps = $props();
  const sigil = $derived((v.sigil || undefined) as PlayerClass | undefined);
  let shown: HTMLElement | undefined = $state();
  let screen: HTMLIFrameElement | undefined = $state();

  const asked = new URLSearchParams(location.search);
  const desk = deskOrigin(asked);
  // Side by side (All states), each a token alone: a game's screen each would be a game each.
  const place = $derived(small ? undefined : AURA_PLACES[String(v.place)]);
  const close = $derived(!small && v.place === 'every' ? 'every' : 'one');

  /** The place's screen: its scene, at this frame's size, the aura on its one player. */
  const src = $derived.by(() => {
    if (!place) return '';
    const p = new URLSearchParams({ frame: 'aw', s: place.scene, size: asked.get('size') ?? 'desktop', o: '0', auramoments: '1', 'k.auras': String(v.aura) });
    if (place.wears) p.set('aurawho', place.wears);
    for (const [k, x] of Object.entries(place.k ?? {})) p.set(`k.${k}`, x);
    return `${location.pathname}?${p}`;
  });

  // A score grows the streak until a point is lost; lives run 2, 1, 0, then start again.
  let streak = 0;
  let lives = 3;
  const feel = (e: AuraEvent) => {
    if (place) screen?.contentWindow?.postMessage({ qa: 'aura-moment', e } satisfies AuraMoment, location.origin);
    else for (const a of shown?.querySelectorAll('.avatar') ?? []) auraFeels(a, e);
  };
  onAction('score', () => feel({ kind: 'score', streak: ++streak }));
  onAction('miss', () => ((streak = 0), feel({ kind: 'miss' })));
  onAction('hurt', () => {
    streak = 0;
    lives = lives > 0 ? lives - 1 : 2;
    feel({ kind: 'hurt', left: lives });
  });
  for (const kind of ['vote', 'arrive', 'win', 'touch'] as const) onAction(kind, () => feel({ kind }));

  // The desk's Freeze and S reach the screen's frame too; its keys pressed in there reach the desk.
  onMount(() => {
    const heard = (e: MessageEvent) => {
      const m = e.data;
      if (e.source === parent && e.origin === desk && isDeskMessage(m) && (m.qa === 'freeze' || m.qa === 'css' || m.qa === 'outlines')) screen?.contentWindow?.postMessage(m, location.origin);
      else if (screen && e.source === screen.contentWindow && isFrameMessage(m) && m.qa === 'key') parent.postMessage(m, desk);
    };
    addEventListener('message', heard);
    return () => removeEventListener('message', heard);
  });
</script>

{#if place}
  {#key src}
    <iframe class="screen" bind:this={screen} {src} title={place.label}></iframe>
  {/key}
{:else}
  <div class="shown" bind:this={shown}>
    {#if close === 'every'}
      <div class="grid">
        {#each WORN as a, i (a)}
          <span class="says"><b>{AURA_NAMES[a].name}</b>{AURA_NAMES[a].about}</span>
          <span class="cell"><Avatar name="Kalguur" hue={(Number(v.hue) + i) % RUBY} size={32} {sigil} aura={a} /></span>
          <span class="cell"><Avatar name="Kalguur" hue={(Number(v.hue) + i) % RUBY} size={64} {sigil} aura={a} /></span>
        {/each}
      </div>
    {:else}
      {@const a = v.aura as AuraKind}
      <div class="one">
        {#if !small}<span class="says"><b>{AURA_NAMES[a].name}</b>{AURA_NAMES[a].about}</span>{/if}
        <div class="pair">
          <Avatar name="Kalguur" hue={Number(v.hue)} size={32} {sigil} aura={a} />
          <Avatar name="Kalguur" hue={Number(v.hue)} size={96} {sigil} aura={a} />
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .screen {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    border: 0;
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 90px auto;
    align-items: center;
    gap: 2.6rem 2rem;
    max-width: 680px;
  }
  .cell {
    display: flex;
    justify-content: center;
  }
  .says {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    color: var(--muted);
    font-size: 0.85rem;
  }
  .says b {
    color: var(--text);
    font-weight: normal;
    font-family: var(--font-display);
    font-size: 1rem;
  }
  .one {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3rem;
    padding: 2rem 3rem 5rem;
  }
  .pair {
    display: flex;
    align-items: center;
    gap: 6rem;
  }
</style>

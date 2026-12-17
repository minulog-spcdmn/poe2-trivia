// A scene's frame in the auras bench (benches/auras.ts, qa.html?frame=...
// &auramoments): the game's screen with an aura worn in one of its places.
// The bench's buttons (a score, a win, a life lost) come in from it as
// messages, and every avatar here is told, as lib/fx/moments.ts tells one in
// a game: only the one wearing the aura feels it. (The frame's own
// auraFeels: the bench's module can't reach the auras this page draws.)

import type { AuraEvent } from '../../lib/fx/auras/common.ts';

export type AuraMoment = { qa: 'aura-moment'; e: AuraEvent };

export const isAuraMoment = (m: unknown): m is AuraMoment => typeof m === 'object' && m !== null && (m as { qa?: unknown }).qa === 'aura-moment';

export async function hearAuraMoments() {
  const { auraFeels } = await import('../../lib/fx/playerAura.ts');
  addEventListener('message', (e) => {
    if (e.source !== parent || e.origin !== location.origin || !isAuraMoment(e.data)) return;
    for (const a of document.querySelectorAll('.avatar')) auraFeels(a, e.data.e);
  });
}

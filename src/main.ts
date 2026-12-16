// First: the game's script errors are counted from here on (lib/countErrors.ts).
// (The built-ins an older browser lacks are filled in before this runs, by an
// inline script, vite.config.ts polyfillsFirst.)
import './lib/countErrors';
import { mount } from 'svelte';
import './app.css';
import Root from './Root.svelte';
import { installUiSounds } from './lib/sound';
import { installSpatial } from './lib/spatial.svelte';
import { installUiFx } from './lib/fx/ui';
import * as fxCore from './lib/fx/core';
import * as fxEffects from './lib/fx/effects';
import * as fxMoments from './lib/fx/moments';
import { session } from './lib/session.svelte';
import { watchFullscreen } from './lib/fullscreen';
import { holdViewport } from './lib/viewport';
import { installCursor } from './lib/ownCursor';
import { installAutoscroll } from './lib/autoscroll';
import { installNoMenu } from './lib/noMenu';
import { fpsMeterOn, switchedOff } from './lib/switchedOff';
import { installFpsMeter } from './lib/fpsMeter';
import { countActed, countPage, countReady, countSaved, countTime, countVisit, onCountToggle, takeCampaign, type Toggled } from './lib/count';
import { onSaved } from './lib/codex';
import { whenIdle } from './lib/idle';
import { lastPlayed } from './lib/lastPlayed';
import { toasts } from './lib/toasts.svelte';
import { bootSync } from './lib/sync/boot.svelte';
import { ensureName } from './lib/madeName';
import { reloadedUnseen, watchRows } from './lib/staleRows';
import { clock } from './lib/clock';
import { codexRoute } from './lib/codexRoute.svelte';
import { settingsRoute } from './lib/settingsRoute.svelte';

// First: a pairing link's code leaves the address before anything reads it (lib/sync/boot.svelte.ts).
bootSync();
// Progress kept with a passkey (lib/backup/): what wasn't sent yet goes once the page is idle, and the rest as it changes.
whenIdle(() => void import('./lib/backup/backup.svelte').then((m) => m.bootBackup()), { timeout: 6000, fallback: 2500 });
// A newcomer is never asked a name: one is made for a browser without one (lib/madeName.ts).
ensureName();
installUiSounds();
installSpatial();
installUiFx();
watchFullscreen();
holdViewport();
if (!switchedOff('cursor')) installCursor();
installAutoscroll();
// No browser menu on a right click or a long press, no image's ghost on a drag (lib/noMenu.ts).
installNoMenu();
if (fpsMeterOn()) installFpsMeter();
// A tab that loaded again out of sight by itself (lib/staleRows.ts) is no page load, nobody being there. Its
// visit isn't one either: countVisit sends none on a reload, but still reads the save, which the steps it counts later need.
const unseen = reloadedUnseen();
countVisit(lastPlayed, takeCampaign(), (f) => whenIdle(f, { timeout: 3_000 }));
if (!unseen) countPage();
countTime();
countActed();
onSaved(countSaved);
const TOGGLED: Record<Toggled, string> = {
  skipped: 'Visits from this browser are no longer counted. Open poe2.quest/#toggle-goatcounter again to count them.',
  counted: 'Visits from this browser are counted again.',
  unsaved: "This browser can’t change the setting: its site storage is blocked or full.",
};
onCountToggle((t) => toasts.show(TOGGLED[t], t === 'unsaved' ? 'error' : 'info', { title: 'Visit counts' }));
// A tab open since an earlier day loads again if Today's unique has changed since, while nothing is going on:
// no room or game, on the start page (the codex and the settings keep what was searched and scrolled),
// and nothing open there that a load would lose (holdReload, lib/staleRows.ts). Not on the dev server, which has no rows' file.
if (!import.meta.env.DEV)
  watchRows(() => !session.mode && !session.state && session.status === 'idle' && !codexRoute.open && !settingsRoute.open, () => clock.now());

// Development only: handles for scripts that drive the game and step the
// effects frame by frame to photograph them (the same module instances the
// app uses, which a fresh import during hot reloading wouldn't be).
if (import.meta.env.DEV) Object.assign(window, { __fx: fxCore, __e: fxEffects, __m: fxMoments, __s: session });

// PeerJS and Ed25519 aren't part of the startup scripts: App fetches them
// ahead once the page has settled, in turn with the rest it fetches ahead
// (App.svelte, lib/settled.ts).
const app = mount(Root, {
  target: document.getElementById('app')!,
});
// How long the page took to become usable, from here (count.ts).
countReady();

export default app;

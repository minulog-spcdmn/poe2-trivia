// The settings page, opened from the start page (#settings): its two pages,
// You as it comes and Settings, with the sound turned down and keys changed,
// and a key waiting to be set;
// its sync as it stands, paired by hand, its light coming and going; its
// backup, kept or not, and its buttons pressed. And the
// same settings over a game, from the header's gear. And both as they are
// when the settings never came (the Wi-Fi gone as they were fetched).

import { rebind, DEFAULT_BINDINGS } from '../../lib/keys.ts';
import { AURA_NAMES, WORN } from '../../lib/auraKinds.ts';
import { serializeAuras } from '../../lib/auraStore.ts';
import { serializeSigils } from '../../lib/sigils.ts';
import type { Control } from '../bench.ts';
import { Table } from '../build/play.ts';
import type { Built, Scene, Step } from '../scene.ts';

const SOUND: Control = {
  kind: 'choice',
  key: 'sound',
  label: 'Sound',
  options: [
    { value: 'on', label: 'As it comes' },
    { value: 'quiet', label: 'Turned down, ambience off' },
    { value: 'off', label: 'Off' },
  ],
  default: 'on',
};
const KEYS: Control = { kind: 'toggle', key: 'keys', label: 'Keys changed', default: false };
const COLOUR: Control = { kind: 'toggle', key: 'colour', label: 'A colour picked', default: false };
const KEPT: Control = { kind: 'toggle', key: 'kept', label: 'Named zoe_arcana (ruby kept)', default: false };
/** (A touch device's alone: at a desktop's size it has no row in the settings, and one saved as on changes nothing.) */
const SAVER: Control = { kind: 'toggle', key: 'saver', label: 'Battery saver on (touch sizes)', default: false };
/** The aura worn on the You page's token, found with five others. */
const AURA: Control = {
  kind: 'choice',
  key: 'aura',
  label: 'Aura worn',
  options: [{ value: 'none', label: 'None found yet' }, ...WORN.map((a) => ({ value: a, label: AURA_NAMES[a].name }))],
  default: 'none',
};
function aurasWith(worn: string): string {
  const at = Date.UTC(2026, 11, 1);
  const owned = Object.fromEntries([...new Set([...WORN.slice(0, 5), worn])].map((k) => [k, { at, mode: 'delve', depth: 40 }]));
  return serializeAuras({ owned, worn });
}
const SIGIL: Control = { kind: 'toggle', key: 'sigil', label: 'The Witch’s sigil worn', default: false };
/** The browser draws without the GPU: the line that opens the notice's steps again (the dialog itself is the Graphics notice bench's). */
const GPU: Control = { kind: 'toggle', key: 'gpu', label: 'Graphics acceleration off', default: false };
const SYNC = {
  kind: 'choice',
  key: 'sync',
  label: 'Sync',
  options: [
    { value: 'off', label: 'Not paired' },
    { value: 'waiting', label: 'A code waiting for the other device' },
    { value: 'paired', label: 'Paired, the other not on the site' },
    { value: 'never', label: 'Paired, not synced since' },
    { value: 'linked', label: 'Synced with one' },
    { value: 'three', label: 'Synced with three' },
    { value: 'offline', label: 'Server out of reach' },
  ],
  default: 'paired',
} satisfies Control;
const ASKED: Control = {
  kind: 'choice',
  key: 'asked',
  label: 'Asked for',
  options: [
    { value: 'none', label: 'Nothing' },
    { value: 'unpair', label: 'Unpair' },
  ],
  default: 'none',
};
/** What happens to sync once the page shows (played). */
const PLAY: Control = {
  kind: 'choice',
  key: 'play',
  label: 'Then',
  options: [
    { value: 'none', label: 'Nothing' },
    { value: 'pair', label: 'Paired by hand' },
    { value: 'light', label: 'The other device comes and goes' },
  ],
  default: 'none',
};
/** Which of the page's two tabs is shown: You as it opens, or Settings, its tab pressed. */
const TAB: Control = {
  kind: 'choice',
  key: 'tab',
  label: 'Page',
  options: [
    { value: 'you', label: 'You' },
    { value: 'settings', label: 'Settings' },
  ],
  default: 'you',
};
/** The Settings tab pressed, once the page shows. */
const TO_SETTINGS: Step = { click: '#settings-tab-settings' };

const LOST: Control = { kind: 'toggle', key: 'lost', label: 'Didn’t come', default: false };

/** Where the settings are first opened from. */
const FROM: Control = {
  kind: 'choice',
  key: 'from',
  label: 'Opened from',
  options: [
    { value: 'start', label: 'The start page' },
    { value: 'game', label: 'The header’s gear, over a game' },
  ],
  default: 'start',
};
/** When: after the page has settled and fetched the settings ahead (App.svelte), the start page's circle drawn in. */
const FIRST_OPEN_MS = 4000;

/** A code to be paired with, the same every time (as the sync bench's). */
const SYNC_CODE = 'K7QXM2PA9FHE3TDW';

/**
 * What's played on sync, as steps. Pairing, by hand: Pair a device, its code;
 * Enter a code, and Back; the code typed and paired; the other device there a
 * moment later. Each view's title, heart, what's under it and the line fade
 * into the next's. Paired, the other device coming and going: the light and
 * the line fade on and off.
 */
function played(play: unknown, now = Date.now()): Step[] {
  if (play === 'pair')
    return [
      { wait: 1000 },
      { click: '.sync-row .btn.small' },
      { wait: 1600 },
      { click: '.sync .routes .route:last-of-type' },
      { wait: 1400 },
      { click: '.sync .actions .btn.ghost' },
      { wait: 1400 },
      { click: '.sync .routes .route:last-of-type' },
      { wait: 900 },
      { fill: '.sync .code-field', text: SYNC_CODE },
      { wait: 500 },
      { click: '.sync .actions .btn.primary' },
      { wait: 1600 },
      { sync: { code: SYNC_CODE, met: true, status: 'linked', linked: 1, lastAt: now } },
    ];
  if (play === 'light')
    return [
      { wait: 1000 },
      { sync: { status: 'linked', linked: 1 } },
      { wait: 2200 },
      { sync: { status: 'waiting', linked: 0, lastAt: now } },
      { wait: 2200 },
      { sync: { status: 'offline' } },
      { wait: 2200 },
      { sync: { status: 'linked', linked: 2 } },
    ];
  return [];
}

/** How the backup stands (lib/backup/): the frame never keeps, so this is all there is, and its buttons act it out. */
const BACKUP: Control = {
  kind: 'choice',
  key: 'backup',
  label: 'Backup',
  options: [
    { value: 'off', label: 'Not kept' },
    { value: 'on', label: 'Kept, saved a few minutes ago' },
    { value: 'out', label: 'Kept, saved days ago, the server out of reach' },
    { value: 'unsaved', label: 'Kept, not saved yet, the server out of reach' },
    { value: 'forget', label: 'Kept, Forget asked for' },
    { value: 'borrowed', label: 'Kept with another device’s passkey' },
    { value: 'forget-borrowed', label: 'Kept with another device’s passkey, Forget asked for' },
    { value: 'making', label: 'Making the passkey' },
    { value: 'bringing', label: 'Bringing it back' },
  ],
  default: 'off',
};
/** Sync as it stands, as the frame takes it (`s`: a SYNC option). */
function syncAs(s: string): Pick<Built, 'sync'> {
  if (s === 'off') return {};
  const met = s !== 'waiting';
  return {
    sync: {
      code: SYNC_CODE,
      met,
      status: s === 'linked' || s === 'three' ? 'linked' : s === 'offline' ? 'offline' : 'waiting',
      linked: s === 'three' ? 3 : s === 'linked' ? 1 : 0,
      // (Paired and away: last synced 25 minutes before.)
      lastAt: s === 'paired' ? Date.now() - 25 * 60_000 : 0,
    },
  };
}

/** What's pressed once the page shows: the buttons act it out. */
const PRESS: Control = {
  kind: 'choice',
  key: 'press',
  label: 'Then',
  options: [
    { value: 'none', label: 'Nothing' },
    { value: 'keep', label: 'Keep it safe' },
    { value: 'bring', label: 'Bring it back' },
  ],
  default: 'none',
};

/** Option 1 on Q, and Q's old place freed: what a player who moved the answers to the left hand has. */
const CHANGED = rebind(rebind(DEFAULT_BINDINGS, 'option1', 0, 'KeyQ'), 'detonate', 1, 'KeyX');

/** The settings opened over a question of a game on this device. */
function overAQuestion(): Built {
  const t = new Table(['Kalguur', 'Doryani', 'Una of the Vaal'], {}, { host: null }).start().pick();
  return { state: t.s, act: t.room, at: t.clock.now + 3000, hash: '#settings' };
}

export function settingsScenes(): Scene[] {
  return [
    {
      key: 'settings/page',
      screen: 'settings',
      group: 'Settings',
      label: 'The settings page',
      seats: [{ mode: 'none', me: null }],
      controls: [TAB, SOUND, KEYS, COLOUR, KEPT, SIGIL, AURA, SAVER, GPU],
      states: [
        { label: 'You, as it comes', values: {} },
        { label: 'Settings', values: { tab: 'settings' } },
        { label: 'Settings: sound down, keys changed', values: { tab: 'settings', sound: 'quiet', keys: true } },
        { label: 'Settings: sound off', values: { tab: 'settings', sound: 'off' }, listed: false },
        { label: 'You: sapphire picked', values: { colour: true }, listed: false },
        { label: "You: zoe_arcana's ruby, kept", values: { kept: true }, listed: false },
        { label: 'You: the Witch’s sigil and Mirror of Kalandra worn, the longest line', values: { sigil: true, aura: 'mirror' } },
        { label: 'Settings: battery saver on (touch sizes)', values: { tab: 'settings', saver: true }, listed: false },
        { label: 'Settings: graphics acceleration off', values: { tab: 'settings', gpu: true }, listed: false },
      ],
      build: (v = {}): Built => ({
        state: null,
        hash: '#settings',
        sound: v.sound === 'off' ? { muted: true } : v.sound === 'quiet' ? { volume: 0.35, ambience: 0 } : undefined,
        stored: { ...(v.keys ? { keys: JSON.stringify(CHANGED) } : {}), ...(v.colour ? { colour: '1' } : {}), ...(v.kept ? { name: 'zoe_arcana' } : {}), ...(v.saver ? { saver: '1' } : {}),
          ...(v.sigil ? { sigils: serializeSigils({ unlocked: ['witch', 'monk'], worn: 'witch' }) } : {}),
          ...(v.aura && v.aura !== 'none' ? { auras: aurasWith(String(v.aura)) } : {}),
        },
        ...(v.gpu ? { gpuOff: true } : {}),
        ...(v.tab === 'settings' ? { steps: [TO_SETTINGS] } : {}),
        // (As a browser that can make a passkey has it, as most can: the backup's row under sync's.)
        backup: { on: false },
      }),
    },
    {
      // The backup, under sync: what it does with Keep it safe and Bring it back, or how it stands (kept, when it was last
      // saved) and Forget; beside each of sync's states, and a press on either, acted out (the frame makes no passkey).
      key: 'settings/backup',
      screen: 'settings',
      group: 'Settings',
      label: 'Backup, kept or not',
      seats: [{ mode: 'none', me: null }],
      controls: [BACKUP, { ...SYNC, default: 'off' }, PRESS],
      states: [
        { label: 'Not kept', values: { backup: 'off' } },
        { label: 'Kept', values: { backup: 'on' } },
        { label: 'Kept and synced', values: { backup: 'on', sync: 'paired' } },
        { label: 'Kept, the server out of reach', values: { backup: 'out' } },
        { label: 'Kept, never saved: the server out of reach', values: { backup: 'unsaved' } },
        { label: 'Kept with another device’s passkey: Keep it safe stays', values: { backup: 'borrowed', sync: 'paired' } },
        { label: 'Forget asked for', values: { backup: 'forget' }, listed: false },
        { label: 'Forget asked for, another device’s passkey: it only stops', values: { backup: 'forget-borrowed', sync: 'paired' }, listed: false },
        { label: 'Making the passkey', values: { backup: 'making' }, listed: false },
        { label: 'Bringing it back', values: { backup: 'bringing' }, listed: false },
        { label: 'Keep it safe pressed', values: { backup: 'off', press: 'keep' }, listed: false },
      ],
      build: (v = {}): Built => {
        const b = String(v.backup ?? 'off');
        const steps: Step[] = [
          ...(b === 'forget' || b === 'forget-borrowed' ? [{ click: '.backup-row .paired .reset' }] : []),
          ...(v.press === 'keep' ? [{ wait: 1000 }, { click: '.backup-row .btn.small:not(.gone)' }] : v.press === 'bring' ? [{ wait: 1000 }, { click: '.backup-row .say > span:first-child .reset' }] : []),
        ];
        return {
          state: null,
          hash: '#settings',
          ...syncAs(String(v.sync ?? 'off')),
          backup: {
            on: b === 'on' || b === 'forget' || b === 'out' || b === 'unsaved' || b === 'borrowed' || b === 'forget-borrowed',
            borrowed: b === 'borrowed' || b === 'forget-borrowed',
            savedAt: b === 'on' || b === 'forget' || b === 'borrowed' || b === 'forget-borrowed' ? Date.now() - 4 * 60_000 : b === 'out' ? Date.now() - 3 * 86_400_000 : 0,
            failing: b === 'out' || b === 'unsaved',
            ...(b === 'making' || b === 'bringing' ? { busy: b } : {}),
          },
          ...(steps.length ? { steps } : {}),
        };
      },
    },
    {
      // Sync, under the name: what it does, or how it stands (its light, when it last synced) and Unpair (the pairing dialog is the sync bench's);
      // then paired by hand, from view to view, or its light as the other device comes and goes.
      key: 'settings/sync',
      screen: 'settings',
      group: 'Settings',
      label: 'Sync, paired or not',
      seats: [{ mode: 'none', me: null }],
      controls: [SYNC, ASKED, PLAY],
      states: [
        { label: 'Not paired', values: { sync: 'off' } },
        { label: 'A code waiting', values: { sync: 'waiting' }, listed: false },
        { label: 'Paired, the other away', values: { sync: 'paired' }, listed: false },
        { label: 'Paired, not synced since', values: { sync: 'never' }, listed: false },
        { label: 'Synced', values: { sync: 'linked' }, listed: false },
        { label: 'Synced with three', values: { sync: 'three' }, listed: false },
        { label: 'Server out of reach', values: { sync: 'offline' }, listed: false },
        { label: 'Unpair asked for', values: { sync: 'linked', asked: 'unpair' }, listed: false },
        { label: 'The pairing dialog, from view to view', values: { sync: 'off', play: 'pair' }, key: 'settings/sync-dialog' },
        { label: 'Sync’s light coming on and going off', values: { play: 'light' }, key: 'settings/sync-light', listed: false },
      ],
      build: (v = {}): Built => {
        const s = String(v.sync ?? 'paired');
        const met = s !== 'off' && s !== 'waiting';
        const steps: Step[] = [...(met && v.asked === 'unpair' ? [{ click: '.sync-row .reset' }] : []), ...played(v.play)];
        return {
          state: null,
          hash: '#settings',
          ...syncAs(s),
          ...(steps.length ? { steps } : {}),
        };
      },
    },
    {
      // Settings opened for the first time since the page loaded, a few seconds in (once the page has settled, when its
      // chunk is fetched ahead): from the start page's menu, or over a game from the header's gear, the sheet.
      key: 'settings/first-open',
      screen: 'settings',
      group: 'Settings',
      label: 'Opened for the first time since the page loaded',
      seats: [{ mode: 'none', me: null }],
      controls: [FROM],
      states: [
        { label: 'From the start page’s Settings', values: {} },
        { label: 'Over a question, from the header’s gear: the sheet', values: { from: 'game' }, listed: false },
      ],
      build: (v = {}): Built =>
        v.from === 'game'
          ? { ...overAQuestion(), hash: undefined, seat: { mode: 'local', me: null }, steps: [{ wait: FIRST_OPEN_MS }, { click: 'header [data-cursor="gear"]' }] }
          : { state: null, rooms: [], steps: [{ wait: FIRST_OPEN_MS }, { click: ':is(.entry:nth-child(4 of .entry) .pick, .pair .pair-pick:nth-child(2))' }] },
    },
    {
      key: 'settings/key',
      screen: 'settings',
      group: 'Settings',
      label: 'A key waiting to be set',
      seats: [{ mode: 'none', me: null }],
      // (Keys only where there's a keyboard: a phone has none to set, Settings.svelte.)
      build: (): Built => ({ state: null, hash: '#settings', steps: [TO_SETTINGS, { click: '.seal', ifThere: true }] }),
    },
    {
      key: 'settings/key-moved',
      screen: 'settings',
      group: 'Settings',
      label: "The keypad's Enter set for the first option: Next question loses Enter, and says so",
      seats: [{ mode: 'none', me: null }],
      build: (): Built => ({ state: null, hash: '#settings', steps: [TO_SETTINGS, { click: '.seal', ifThere: true }, { press: 'NumpadEnter' }] }),
    },
    {
      key: 'settings/over',
      screen: 'settings',
      group: 'Settings',
      label: "Over a question, from the header's gear",
      seats: [{ mode: 'local', me: null }],
      controls: [LOST],
      states: [
        { label: "Over a question, from the header's gear", values: {} },
        { label: "Over a question, didn't come", values: { lost: true }, key: 'settings/over-lost', listed: false },
      ],
      build: (v = {}): Built => (v.lost ? { ...overAQuestion(), lost: 'Settings' } : overAQuestion()),
    },
    // Their chunk lost: the Reload, as each try shows it while the connection is down (lib/chunkRetry.ts).
    {
      key: 'settings/lost',
      screen: 'settings',
      group: 'Settings',
      label: "Didn't come: the connection dropped",
      seats: [{ mode: 'none', me: null }],
      build: (): Built => ({ state: null, hash: '#settings', lost: 'Settings' }),
    },
  ];
}

// A try-out of auras players could earn (lib/fx/playerAura.ts, each from
// its own files in lib/fx/auras/), in the places the game draws a player's
// token: each place the real game's screen in a frame of its own (a scene,
// src/qa/scenes, at the desk's size), one player there wearing the aura
// picked and the rest bare, as a room in 1.0 mostly looks. Or the token on
// its own up close, or every aura side by side. The buttons play what
// lib/fx/moments.ts tells the aura in a game (frame/auraMoments.ts).

import type { PieceBench } from '../bench.ts';
import { RUBY } from '../../lib/palette.ts';
import { CLASSES, className } from '../../lib/classSigils.ts';
import { AURAS, AURA_NAMES, BENCHED } from '../../lib/auraKinds.ts';
import { CREATOR } from '../../lib/site.ts';

/**
 * The places, each a scene as one of its seats sees it (`seat`, 0 unless
 * named), with its controls (`k`), and who wears the aura there (`wears`:
 * a player's name; none, everyone, where only one token shows). Each is
 * where a component draws an avatar with its aura:
 */
export const AURA_PLACES: Record<string, { label: string; scene: string; k?: Record<string, string>; wears?: string }> = {
  // Lobby.svelte's seats, 32 px.
  lobby: { label: 'The lobby’s seats (32 px), three players', scene: 'lobby/room', wears: 'Kalguur' },
  'lobby-full': { label: 'The lobby, twelve players', scene: 'lobby/room', k: { players: '12' }, wears: 'Kalguur' },
  // Her own aura (lib/fx/aura.ts) with the one picked on top.
  'lobby-creator': { label: 'The lobby, on the creator', scene: 'lobby/room', k: { names: 'creator' }, wears: CREATOR },
  // Scoreboard.svelte's pills, 32 px.
  pills: { label: 'The score pills in a game (32 px)', scene: 'game/turns-question', wears: 'Doryani' },
  // ChooseCategory.svelte's vote pips on a card, 22 px.
  votes: { label: 'The votes on the cards (22 px), Delve together', scene: 'game/delve-together-votes', wears: 'Kalguur' },
  // QuestionView.svelte's faces by an answer once it shows, 22 px.
  answers: { label: 'Who picked an answer (22 px), a Race', scene: 'game/race-reveal', wears: 'Una of the Vaal' },
  // Game.svelte's deathmatch opening, 40 to 72 px by the window.
  deathmatch: { label: 'The deathmatch’s opening (40 to 72 px)', scene: 'game/deathmatch', wears: 'Kalguur' },
  // Toasts.svelte, 28 px.
  toast: { label: 'A notice: a player joins, then drops (28 px)', scene: 'overlay/player', wears: 'Una of the Vaal' },
  // GameOver.svelte: the winner's medallion, the ranking's rows (28 px), Your game (30 px), its lines' icons (22 px), the finds' badges (20 px).
  won: { label: 'The end screen, you won', scene: 'over/n-won', wears: 'Kalguur' },
  'end-full': { label: 'The end screen, twelve players (you Dannig)', scene: 'over/n-twelve', wears: 'Dannig' },
  // GameOver.svelte, Delve: alone, the medallion; together, the faces round the heart and the plates.
  'delve-alone': { label: 'The end of a Delve alone', scene: 'over/d-solo' },
  'delve-team': { label: 'The end of a Delve together, six players', scene: 'over/d-team6', wears: 'Kalguur' },
  // SigilPicker.svelte's token beside the sigils and the auras, 64 px (the settings have it too).
  picker: { label: 'The achievements page’s token (64 px)', scene: 'codex/feats' },
};

export const auras: PieceBench = {
  kind: 'piece',
  key: 'auras',
  label: 'Player auras (try-out)',
  about: 'Auras players could earn, where the game shows them: the lobby, the pills, the votes, the end screen and more, one player wearing it. Or up close, or all side by side.',
  // (Every aura's own two files with them, the shade's and the sharp light's: This change finds a bench by the files it names.)
  files: [
    'src/lib/fx/playerAura.ts',
    'src/qa/frame/auraMoments.ts',
    'src/lib/auraKinds.ts',
    'src/lib/auraTrial.svelte.ts',
    'src/lib/fx/shade.ts',
    'src/lib/fx/sharp.ts',
    'src/lib/fx/box.ts',
    ...['common', 'index', 'shaders'].map((f) => `src/lib/fx/auras/${f}.ts`),
    ...AURAS.flatMap((a) => [`src/lib/fx/auras/${a}.ts`, `src/lib/fx/auras/${a}.glsl.ts`]),
  ],
  cell: 460,
  moves: true,
  controls: [
    { kind: 'choice', key: 'aura', label: 'Aura', default: 'breach', options: AURAS.map((a) => ({ value: a, label: AURA_NAMES[a].name + (BENCHED.includes(a) ? ' (set aside)' : '') })) },
    {
      kind: 'choice',
      key: 'place',
      label: 'Where',
      default: 'lobby',
      // (How it's looked at: going from aura to aura stays in the place.)
      view: true,
      options: [
        ...Object.entries(AURA_PLACES).map(([value, p]) => ({ value, label: p.label })),
        { value: 'alone', label: 'On its own, up close (32 and 96 px)' },
        { value: 'every', label: 'Every aura, side by side' },
      ],
    },
    {
      kind: 'choice',
      key: 'sigil',
      label: 'Class sigil',
      default: '',
      when: { place: ['alone', 'every'] },
      options: [{ value: '', label: 'None' }, ...CLASSES.map((c) => ({ value: c, label: className(c) }))],
    },
    { kind: 'range', key: 'hue', label: 'Colour', min: 0, max: RUBY - 1, default: 1, when: { place: ['alone', 'every'] } },
  ],
  // What the player does, as lib/fx/moments.ts tells the aura in a game.
  actions: [
    { key: 'score', label: 'Scores', hint: 'each press one more in the streak' },
    { key: 'miss', label: 'Loses a point', hint: 'the streak ends' },
    { key: 'hurt', label: 'Loses a life', hint: '2 left, then 1, then none' },
    { key: 'vote', label: 'Votes' },
    { key: 'arrive', label: 'Comes into the lobby' },
    { key: 'win', label: 'Wins' },
    { key: 'touch', label: 'Is tapped' },
  ],
  states: [
    ...AURAS.map((a) => ({ label: AURA_NAMES[a].name + (BENCHED.includes(a) ? ' (set aside)' : ''), values: { aura: a } })),
  ],
  view: () => import('./AurasView.svelte'),
};

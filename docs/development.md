# Development

How the game is built, beyond the README's quick start. The tool pages are in `docs/dev-tools.md`.

## Local channel

The dev server plays in a channel of its own (`src/lib/channel.ts`), as the
beta does: its rooms and open-room list are this machine's alone, so a tab on
localhost never meets the live game or anyone else's dev server, and it keeps
its own storage. It says Local next to the title. Run `npm run dev:live` to
play in the live rooms instead.

## Sound

Stack: Svelte 5, TypeScript, Vite, PeerJS. Sound effects are layered CC0
recordings from [Freesound](https://freesound.org) plus a quiet ambience loop
(about 1.1 MB in `public/sfx`, see `CREDITS.txt` there), filtered and mixed in
WebAudio with a generated reverb. Delve's beds (about 360 KB each) are only
fetched as a run nears them: the next place's while the page is idle, from
the first depth of the zone before it, and an Azurite Vein's tunnel loops from
depth 20 on. `src/lib/soundDesign.ts` sets the layers and the beds, as tuned on
the ambience mix board and the vein sound board.

Every sound comes from where it happens on screen (`src/lib/spatial.svelte.ts`):
each call of `sfx()` says where (a card, an answer, the clock, a player's
entry, the edge a blast bursts in from, or the path its sparks fly), and a
head model places it (the far ear hears it a fraction of a millisecond late
and a little duller), the screen's edges at ±36°. Sparks are heard flying,
teammates' sounds a little farther off (a life given between you and one
comes in from far off, or goes off far), the reverb answers from the sound's
side, and a blast or a cave-in fills the space round it, as an Azurite
Vein's walls do when they crack. The ambience is
spread wide (each ear its own take of the loop, half a loop apart), and in
Delve each place rings in a room of its own (`src/lib/acoustics.ts`, and a vein being dug one for its own sounds: early
reflections, far slaps and a tail whose lows, mids and highs die at their
own pace, worked out while the page is idle) in place of the one hall,
cross-fading as the beds do. The hover, the most frequent sound and now
the most noticeable, comes from where its control is like any other, but
2 dB down; a busy sweep across controls eases it down a little and dulls
it, and within a sweep a quick flick over a control barely brushes it
(quieter, duller, shorter), while the first hover after a pause always
sounds in full. The mix was chosen by ear in the lab (**Spatial sound** in
`docs/dev-tools.md`), the hover on its own page (**The hover tuning page**).

## Visual effects

Everything is drawn in WebGL2 with float precision and dithered once at the
8-bit output, so no glow or gradient bands.

- **Backdrop** (`src/lib/backdrop.ts`, behind the UI): breathing gradients,
  drifting smoke, rising embers, light from game events (`src/lib/lights.ts`),
  a mood tint (crimson during a deathmatch, gold on victory), and on the
  start page slowly swaying god rays and a royal glow behind the title. It also draws the soft shadows of UI elements
  and the large gradient fills of panels, answers and the art stage, which
  CSS would band (`src/lib/backdropShadow.ts`). Fills go back to CSS while the
  page scrolls or an element moves, so they never lag behind their borders.
- **Effects layer** (`src/lib/fx/`, over the UI, added as light with
  `plus-lighter`): an HDR particle system (sparks, embers, shards, glints),
  procedural shapes (shockwaves, flares, god rays, fire outlines, a portal,
  rune sigils) and bloom. `effects.ts` has the building blocks, `moments.ts`
  the game's big beats (a pick, a reveal with its point flowing into the
  scorer's progress bar, a deathmatch, a victory), and `ui.ts` the feedback
  every control gets. Soft shapes render at about one texel per CSS pixel and
  the whole layer at most 1.5 per CSS pixel; the canvas hides itself while
  nothing is alive.
- **Loading**: the first paint waits on as few shaders as possible, since on
  a first visit (a cold shader cache) compiling them held it up by seconds.
  The backdrop's lean programs start building before anything else it sets
  up, all at once, so with `KHR_parallel_shader_compile` the driver builds
  them side by side and the first paint waits for the slowest, not their
  sum. Not yet built once the rest of the page is set up (a cold shader
  cache), they're read in the frame the page is first painted in, its first
  call, so the page is set up meanwhile rather than waiting on the driver
  (asked how a link went, the page's main thread and the GPU process's wait
  for it: 150 ms of a 278 ms task in a trace). The UI's box shadows and fills are the slowest part to build, so
  they're a pass of their own (`uiFrag`), drawn first into a layer of their
  own (a half-float target, as the soft light is), which the main pass lays
  over the scene before its drop shadows, the dialog's dimming and the
  dither: the UI pass reads nothing of the scene, and holds nothing but the
  boxes. The first frame's shaders take about half the time they did as one
  program, and the picture is the same (the half float rounds a pixel by
  one 8-bit level now and then). That's for the first paint only: once the
  page is idle, the main pass with all the UI's parts is built in the
  background, warmed (below) and takes over (`replaceLean`), and the UI pass
  and its layer are let go once nothing needs them (an extra full-screen
  pass and a half-float layer cost every frame drawn). Delve's programs go
  the same way (`buildDelve`, `mergeDelve`): built to leave the boxes to the
  UI pass while it's there (Delve wanted as the page starts), since with
  the boxes in it a main pass takes several times as long to build (in a
  trace, 1.6 s against 0.14 s for the slowest of the two apart), then
  replaced by one that draws them too once the page is idle. Each set
  replacing another is a `Successor` in `src/lib/backdrop.ts`.
  A program built in the background isn't quite finished: its first draw is
  when the browser has the driver finish it (on Windows, Direct3D builds the
  shader it really runs then, should the one it built with the program not
  fit), which holds up the GPU process, and every frame on the page with it.
  So every program built after the first paint (the merged pass, Delve's,
  one a changed pointer needs) is drawn once, a texel's worth, into a
  target of its own kind off the page, each in an idle moment of its own,
  before any frame uses it (`warmUp`). It waits for true idle moments,
  however long they take, since what it replaces draws the same picture
  meanwhile; only Delve's, while a Delve scene shows without them, go on a
  step a frame instead. The shader compiler (Direct3D's, on Windows)
  takes longer over code the deeper it sits in loops and branches, and a
  second copy of a loop costs as much as the first: the drop shadows are one
  loop, in two layers (under the boxes and over them), not one under and
  one over. Without a float target it's all one main pass. On phones and
  tablets, where CSS keeps every shadow, the main pass has none of the UI's
  parts and there's no UI pass (Delve's leaves them out too; a pointer that
  changes later has them built in the background, CSS painting them
  meanwhile); without the extension everything is read at once, as before.
  The lean programs draw
  without Delve's parts (its strata's smoke and dark, the environments, the
  dark closing in, the far city lights, the frost's glints), which draw the
  start page and the other modes exactly as the whole would. Delve's
  programs are built in the background once Delve is on its way
  (`wantDelveBackdrop`: Delve picked in a lobby, a Delve room joined, a run
  picked up or begun from a `?delve` link, the lab, the zone tuning page and
  the backdrop tool), with
  `buildPrograms` in `src/lib/fx/gl.ts` (`KHR_parallel_shader_compile`
  polled once a frame, or one program per idle moment without it), and are
  warmed (`warmUp`) before they're ready. Should a Delve scene
  show before then, the lean programs stand in and Delve's parts come in over
  a moment once they're ready. The effects layer's renderer is made at the
  first idle moment after the first paint, or as soon as an effect is asked
  for; effects asked for before it's ready wait for it. Its programs are
  warmed too, one an idle moment while its canvas is hidden (`warmNext` in
  `src/lib/fx/renderer.ts`), or the first effect of a visit (the first
  press's ring) waited for the driver. Dynamite's smoke is made ready the
  same way as a run nears it, a step of a ms or two an idle moment
  (`prepareBlastSmoke`, through `stepwise` in `src/lib/idle.ts`), its
  program drawn once before the first blast. A drop shadow's mask
  (`src/lib/backdropDropShadow.ts`) is blurred in a worker
  (`dropBlurWorker.ts`) once its shape holds still, CSS painting the
  shadow meanwhile: the turn's banner, made afresh each turn, took 20 to
  30 ms of blur on the main thread as the turn came in. A room's own
  screens (`Lobby.svelte` and the other players' pointers; `Game.svelte`, a
  zone's card, `GameOver.svelte`) are chunks of their own, fetched once the
  start page has settled (`whenSettled` in `src/lib/settled.ts`) or on the
  way into a room (the lobby first, the game's after it), so the start page
  loads and runs without them (tried once more if the fetch fails; after
  that the screen offers a reload, as some browsers won't fetch a module
  that failed again). The sheets of the
  screens fetched later (the game's, the Codex's, the dialogs') come without
  their @keyframes, which the build moves into the sheet the page starts
  with (`keyframesFirst.ts`): Chrome restyles every animated element on the
  page, or all of it, whenever a sheet with @keyframes is added, and the
  Codex's, fetched while the start page shows, held a frame up by 40 ms in
  a trace (the game's screens' by 13 to 20). The host decodes
  a question's pictures off the main thread (all of a "find the art"
  question's at once), and every device cuts a veiled picture's patches in
  a worker (`src/lib/veilWorker.ts`): their shapes as the question starts,
  each one's picture as it uncovers.
- **Frame hitches** (October 2026): a turn's reveal stuttered in Chrome on
  Windows (9 frames over 50 ms in three turns at 4K), though the GPU timer
  (`?fps`) measured the backdrop's and the effects' draws at about a ms. The
  cause was the backdrop's opaque canvas (`alpha: false`). Chrome on
  Direct3D 11 makes an opaque canvas's buffers in a format Direct3D has to
  emulate, and making one held up the GPU process's main thread, and every
  frame on the page with it, for 25 to 85 ms at 4K; the canvas makes new
  ones whenever it draws faster for a while, as in a reveal (53 of them in
  three turns). There the backdrop now has an alpha channel
  (`opaqueCanvasStalls` in `src/lib/backdrop.ts`; it's drawn opaque all the
  same), and each buffer takes a few hundredths of a ms: the same three
  turns had 2 frames over 50 ms, both in the first, from a cold shader cache.
  Elsewhere it stays opaque. The effects layer always had an alpha channel.
  To find the next one: the GPU timer only sees the draws, not what holds
  the GPU process up around them. A Chrome trace does. Run the game in real
  (headed) Chrome on the screen it stutters on, at its full size, with the
  `toplevel` and `gpu` trace categories, play the turns that hitch, and read
  the GPU process's main thread (`CrGpuMain`) for the long tasks in the slow
  frames (here `SharedImageStub::OnCreateSharedImage`). The `?off=` switches
  (`src/lib/switchedOff.ts`) take parts away one at a time to narrow it down.
  Never answer a hitch by drawing less well: capping the WebGL layers at
  1440p made the backdrop blurry and stretched its dither, and only made the
  hitches smaller. Where the GPU can draw them (`src/lib/fx/gpuBudget.ts`),
  the layers draw every device pixel, and their slow motion (the backdrop's
  embers, a calm streak's fire) every frame at the display's refresh, down
  to 30fps only where the GPU can't keep up; find what really holds the
  frame up.
- **Frame hitches from redrawing** (October 2026): every turn stuttered in
  Chrome at 4K, and Delve's veins all the time. The trace showed `CrGpuMain`
  busy drawing the page's tiles (the renderer's raster command buffer,
  `DoRasterCHROMIUM`) for a page that hardly changed: something animated on
  the page's thread, with no layer of its own, had Chrome redraw the layer
  round it every frame. The emblems' kindle redrew each card's sharp face
  (`docs/category-cards.md`, rule 7); the camera shake, a `translate` on
  `.shell`, redrew the whole page, and a vein's tremor shakes it now and
  then for as long as you stand in one (a quarter of the GPU's time at
  rest). The shake now puts `.shell` on a layer while it may move
  (`applyShake` in `src/lib/fx/core.ts`). To find the next one, sum the
  raster tasks per frame; the categories `cc` and
  `disabled-by-default-devtools.timeline.invalidationTracking` add which
  layer was redrawn and what invalidated it. The redraw check
  (`docs/qa.md`, “Redraws”) does that in CI on every pull request.
- **Frame hitches on iOS** are measured on the owner's iPhone, driven from
  the PC (`docs/iphone.md`, with what it found: layers composited after an
  animation WebKit can't bound, filters redrawn under a dialog, work that
  belongs in a worker).
- **Frame hitches from drawing in** (October 2026): about one question in
  four began with a burst of dropped frames in Chrome at 4K, 240 Hz. An SVG
  with a CSS animation anywhere in it is redrawn whole at the screen's rate,
  however little moves: the question's name plate drew its lines in that
  way, two SVGs as wide as the question, 240 times a second for two seconds
  with every question. The pen draws it in now, as it does the rune circles,
  each of a circle's SVGs on its own turn among the frames
  (`docs/arcane-style.md`, "Keeping it light"). Likewise a gradient drawn
  at the pointer redraws what it lies on at every move (the cards' glare,
  `docs/category-cards.md`, rule 8). A hand's first draw still takes a
  frame of 25 to 35 ms: each face's engraving (`CardEngraving`, strokes as
  wide as the card) is drawn by Skia's software path renderer, a mask made
  on the CPU for every path in every tile on `CrGpuMain`
  (`skgpu::ganesh::Device::drawPath`, the masks' textures in
  `GrGpu::createTexture`; the category `disabled-by-default-skia.gpu`
  shows them), some 30 ms for the first card and 10 for each of the
  others.
- **The creator** (zoe_arcana, a name only an unlocked device can take; a
  deterrent, not proof) is marked out. Gold motes circle her avatar on a
  tilted orbit, passing behind it on the far side, in a ruby glow with
  embers rising off it (`src/lib/fx/aura.ts`; one `Orbit` shape draws an
  avatar's orbit), and in the lobby she arrives out of gathering motes
  rather than a portal. The aura shows on all her avatars at once with a
  short breath between showings, when the effects loop can sleep; a gilded
  ring (CSS) marks her then and wherever no effects are drawn (the battery
  saver, no WebGL2). Her name is struck in gold
  foil, and a glint of light crosses it every nine seconds
  (`src/lib/glint.ts`: one timer, transforms only, nothing in the still
  mode). Online, everyone else gets a notice when she
  walks into the room (`src/lib/herald.ts`).
- **Delve's descent** (`src/lib/descent.ts`): each zone is a look (the
  hall's dark, the light from below, smoke in four hues, mist, embers,
  glints) and the environments the backdrop draws for it (`ENVIRONMENTS`:
  lamps, magma, frost, spores, shafts, void, mist, plumes, city, heat).
  The ten zones' looks, each with its embers' motion (a profile of
  `src/lib/emberProfiles.ts`, tweaked), live in `src/data/backdrops.json`
  (read by `src/lib/backdrops.ts`; the shapes and the check are in
  `src/lib/backdropData.ts`), which the backdrop tool edits. Past the ten
  zones (from depth 100 as players count it) every stratum is generated
  (`src/lib/backdropGen.ts`, `generateStratum`, pure and seeded): stratum k
  is an archetype of `src/lib/archetypes.ts`
  (its effects, palette schemes, embers, character and names), dealt out a
  round at a time by the endgame seed (`archetypeAt` in
  `src/lib/backdrops.ts`: every archetype once a round, none twice in a
  row, no two in a row sharing an effect, nor the first with the last
  zone, each round worked out from its own seed and the one before's),
  made from its own seed (the file's
  endgame seed mixed with k, or one pinned by hand) with the file's endgame
  settings, re-rolled where it comes out too like a zone or its neighbour
  (`src/lib/likeness.ts`), made once and cached. Its name is its
  archetype's next (`endgameName`): the curated ones first, then epithets
  and places composed; its sigil and ornament its archetype's zone's
  (`emblemOf`): the sigil that zone's second best drawing the first time
  the archetype comes round, its third the next, in turn (`sigilOf`,
  `RANKED` in `src/lib/zoneSigils.ts`; the zone itself shows its best).
  From a zone's 6th depth to the next one's 1st, five depths, the scene
  turns into the next (`strataAt`, `turnInto`; `TURN_FROM`,
  `TURN_DEPTHS`), the turn coming a fifth a depth to the zone's 8th, a
  tenth a depth to its 10th and the last two fifths into the next zone
  (`TURN_AT`, `turnAt`): the embers follow the turn eased (`emberTurn`), the
  light, smoke, features and their colours follow it eased from the
  zone's 7th depth (`hallTurn`, `HALL_FROM`), both on a smoothstep
  (`easeTurn`), and a magma that goes out cools with the hall
  (`magmaCooling`), half cooled at the zone's 10th depth and gone by the next zone's 1st (through a cross-fade it
  keeps each scene's own cooling, `Descent.cool`, so it never flares up
  again as it fades). A zone shows alone from
  its 1st depth (`settledAt`) to its 6th, where its own turn begins.
  The scene's `light` is set so its average brightness never rises with
  depth through the zones and, past them, by 8% a depth at most
  (`luminanceAt`, `lightAt`, `brighterAt`): `estimateLuminance` works out
  what the backdrop draws from what each environment adds and dims as it
  comes in (`ENV_ADD`, `ENV_HALL`), corrected per depth (`MEASURED`, to
  depth 91), and the light is solved a stretch of depths at a time, moving
  at most 0.135 a depth (`light`, or the light drawn, `light` times the
  stratum's own `lightK`, so a stratum lit brighter is made way for), to
  depth 2001 (past it the curve is kept to exactly). It is worked out in
  idle moments ahead of the scene (`warmLights`); a rejoin deep down shows
  the scene as it was for the few frames it takes the rest, a few
  milliseconds a frame, then fades in (`waiting`). A
  generated look's own light (`lightK`) is worked out from the estimate
  (`calibrateLight`), so it settles at a light of about 1 like the zones.
  The tables are measured from the backdrop's own frames with
  `scripts/measure-luminance.mjs`; measure again after changing what it
  draws. The measured corrections only hold for the zone looks they were
  measured with (`measured` in the file): a zone given a new look has its
  depths' corrections dropped (faded out over its turns) rather than
  applied wrongly. (They were measured with the straight handover and
  carried over to the eased one by the share of the next zone's hall each
  depth shows; not yet to `TURN_AT`'s, as no zone is marked measured now:
  measure afresh with calibrate, or carry them over the same way, before
  marking zones measured again.)
  The shown depth eases along at about a second a depth (the step into a
  new zone, while its plunge runs, slower: `ARRIVAL_PACE`, about 2.3 s), and a jump of
  more than three depths cross-fades straight there. `plunge()` (called by
  `App.svelte` when a deeper depth's cards are dealt, `dealtDeeper`) sinks
  the scene (a new zone's further and longer with the zone's sound,
  `ZONE_PLUNGE_SINK`, `ZONE_PLUNGE_MS`, `ZONE_SPEED`), and the backdrop
  steps it (`stepPlunge`). A new zone's cards are dealt as its plunge lands
  (`DelveState.dealAt`, `ZONE_DESCENT_MS`; the screens wait through
  `src/lib/dealing.svelte.ts`). The backdrop's shaders and embers (`src/lib/backdropEmbers.ts`, a
  small palette of zone colours, so a new colour spreads ember by ember,
  each taking its zone's way of moving from `src/lib/emberMotion.ts` with it),
  the CSS fallback and the ambience (`depthAmbience` in `src/lib/sound.ts`)
  follow it. The clock's dark (`src/lib/darkness.ts`) is set by the timer
  ring and drawn by the backdrop, with a thin late shade at the screen's
  edges (`Darkness.svelte`). A new zone's title card: `src/lib/zoneTitle.ts`
  says what it shows for a depth (name, subtitle, meta line, what is new
  from `delveRules` and the finds, and its treatment: the family of motion
  and its colours), `src/lib/zoneTitleTiming.ts` when (its beats from the
  plunge's start, the name locking on the zone sound's second swell; the
  compact and still timelines; the light it casts, `glowAt`; one pen for
  a broken line, `drawPlan`), `src/lib/zoneArrival.svelte.ts` sets it up
  as App starts the plunge (its sounds booked on the audio clock with
  `sfx`'s `inMs`, the name timed to the speakers' lag, `audioLead`), and
  `src/components/zonecard/ZoneCard.svelte` plays it, every animation on
  its own clock (WAAPI from the plunge's start), with the seal
  (`ZoneSeal.svelte`, the sigil's strokes from `sigilStrokes`), the marks
  of what is new (`NewsMark.svelte`) and a family of motion each
  (`ember.ts`, `rime.ts`, `spore.ts`, `void.ts`, `light.ts`, `fume.ts`, to
  the contract in `family.ts`). Like the shell, it is drawn at the stage's
  CSS zoom (`.zc` in `ZOOMED`, `src/lib/stage.ts`): the letters' and seal's
  places are measured in its own px (`unzoomRect`), its light and effects
  in screen px. The zones' sigils (`src/lib/zoneSigils.ts`), on the zone
  card's seal, and the find cards (`findEngraving.ts`) are engraved in the arcane style,
  and a run's end has its own effect (`src/lib/fx/delveEnd.ts`).
- **Dialogs** dim the page behind them (`src/lib/behindDialog.ts`). A dark,
  blurred layer over the page would band the backdrop and hide the dialog's
  own effects, so the backdrop darkens itself in its shader and the UI takes a
  CSS filter. The effects layer stays above dialogs: the page's light hides
  behind the dialog and dims outside it, while the dialog's own light shows.
- **The battery saver** (the settings' Screen, `setBatterySaver` in
  `src/lib/fx/core.ts`, `html[data-saver]`) turns off only what costs
  battery for as long as a screen is up: the effects (as on a device
  without WebGL2, the CSS stand-ins playing instead), the backdrop's own
  drift (it stops where it stands, no breathing, smoke or rising embers,
  and is only drawn when something changes), and every loop that only
  decorates (a seal's breath, a light passing now and then), so a screen
  where nothing happens draws nothing; and it silences the game as muting
  does (`saverSilences` in `src/lib/sound.ts`), the sound's own settings
  kept for when it's off. It is a touch device's alone, a phone's or a
  tablet's (`SAVER_OFFERED`: a touch screen at all, `(any-pointer:
  coarse)`, settled as the page loads): it is there for a battery, and
  nobody else gets the game with its motion held, the owner's call, as
  with the still mode below. A touch screen at all, not a finger for the
  main pointer: a tablet in a keyboard case says its main pointer is a
  fine one and would lose the saver it chose, so a laptop with a touch
  screen has the switch too. Anywhere else the settings have no switch
  for it, nothing switches it (`setBatterySaver` does nothing there), and
  one saved as on (every device had the switch until November 2026) isn't
  followed, only left as saved (`tests/saver.test.ts`). The lab and its
  kin keep their switch on any device, and a QA frame has it at its touch
  sizes. It stays on the device it was switched on: sync
  never carries it (`tests/sync.test.ts`). What each piece costs an iPhone
  is in `docs/iphone.md`, the November findings. What runs its course
  still plays, transitions, entrances and a moment's animation: a few
  frames cost next to nothing.
- **The still mode** (`src/lib/still.ts`, `html[data-still]`) rests
  everything, effects off too: what runs its course is skipped, and each
  thing simply stands in its place. No player gets it. It was the game's
  answer to a system asking for reduced motion, but Windows says so
  whenever its own animations are off, a common tweak, and such a player
  got a game that looked dead, with nothing in the settings to say why
  (a streamer showed it so, November 2026). So the game no longer asks the
  system, and has no setting for it: the owner's call. It stays for the
  checks, which shoot and compare screens that hold still: a browser
  driven by a script (`navigator.webdriver`, Playwright's) that asks for
  reduced motion gets it, as the sweep, the QA desk's before and after and
  the headless checks do; the lab's **Held still** shows it by hand. CSS
  writes it as ever, `@media (prefers-reduced-motion: reduce)` at the
  sheet's top level, which the build turns into the mark (`stillMark.ts`,
  a PostCSS step; what it can't say as a mark stops the build: the @media
  inside a rule, a @keyframes inside it, a query with `not` or `or`). A
  page gets the mark by loading `still.ts`, which every page of the game's
  does; one that only loads `app.css` imports it by name. Script reads
  `motion.still` (`src/lib/motion.svelte.ts`) or `STILL`, never the
  system (`tests/still.test.ts`).
- In code, `motion.still` is the still mode, for what runs its course;
  `motion.resting` is that or the battery saver, for what never ends. A
  new endless loop that decorates checks `motion.resting`, or in CSS stops
  under `html[data-saver]` and `prefers-reduced-motion`. Quality drops by
  itself (resolution) on devices that can't keep up. Without WebGL2 the
  site falls back to its CSS look.

## Finding a stutter

Where to start when the game stutters or lags, in this order. Never answer
it by drawing less well (a lower resolution, fewer frames, a plainer
effect): find what holds the frame up.

1. **Whether players feel it, and where.** The stats' Stutter view
   (`stats.html#stutter`, `docs/fair-play.md`) has the share of games that
   stuttered by kind of device and day, and the phase most of it fell in
   (deal, question, reveal). A jump the day after a deploy points at that
   deploy. Android shows up only here: its emulators' frame rates say
   nothing (`docs/android.md`).
2. **On the PC, a trace.** `scripts/pc/` runs Chrome on this PC's screen,
   headed (headless Chrome has no real GPU), and traces it:

   ```bash
   node scripts/pc/game.mjs http://localhost:5173/ before 4
   python scripts/pc/read.py .pc/runs/before.json
   ```

   `game.mjs` plays a solo Take-turns game of that many turns (`DELVE=1`:
   a solo Delve run instead, guessing, as most games are Delve; worn aura
   through `INIT=`, as `localStorage` key `poe2trivia.local.auras` holds
   it). `cards.mjs
   <url> <label> [deals] [finds|way-out|plain]` deals a hand on the card
   bench's stage (`cards.html?stage`) again and again, for a deal and the
   hand at rest. `scenes.mjs <url> <label> <scene key> [...]` opens QA
   scenes (`qa.html?frame&s=<key>&size=fit`) and lets each lie still, for
   what a game only reaches now and then: a vein's finds, a duel's card.
   `read.py` lists each step with:
   - its frames over 25 and 50 ms;
   - the GPU's raster time (`CrGpuMain` running the renderer's raster
     command buffer) and its longest task;
   - the raster in its last second, what the screen costs at rest;
   - the page's thread, busy in that last second (ms a second), and the
     frames drawn in it;
   - its long animation frames, naming the script that took most of the
     longest.

   A step is marked as the pointer sets off for its button, so its last
   second is the screen lying still; the pointer's travel, and the hover
   it passes through, count to the next step.

   Run them against the dev server: the local channel counts nothing, and
   the live site would count the run as a player's game. Run one at a time:
   it slows every other session. Its window opens behind the others and
   gives the keyboard back (`scripts/pc/behind.ps1`; Chrome draws every
   frame there all the same), so it doesn't take the screen from whoever
   works at the PC; `FRONT=1` keeps it in front. It's muted too
   (`--mute-audio`: the sound still plays in the page, only not out of the
   speakers). The first run on the
   fresh profile (`.pc/profile`) has a cold shader cache, so run each
   variant twice (or clear the GPU caches with `COLD=1`, for a first
   visit; `GAMES=2` plays games one after another in the same page, to
   set a page's first game against its second). Parts come away without
   editing code through `CSS=` (a style sheet added), `INIT=` (a script run first) and the `?off=`
   switches (`src/lib/switchedOff.ts`). `CATS=` sets the trace's
   categories; the defaults are `toplevel,gpu,blink.user_timing,devtools.timeline`.
   `cc` and `disabled-by-default-devtools.timeline.invalidationTracking`
   say which layer was redrawn and why, and
   `disabled-by-default-skia.gpu` shows Skia's path masks.

   What a trace showed before:
   - **Raster at rest.** The screen hardly changes, but the GPU keeps
     drawing its tiles. Something animated on the page's thread, with no
     layer of its own, has Chrome redraw the layer round it every frame.
     Give it a layer (`will-change`), or animate a transform or opacity
     instead ("Frame hitches from redrawing" above;
     `docs/category-cards.md`, rules 7 and 8).
   - **Paint every frame with a layer already there.** An element whose
     fill or mask layers gradients with the dither tile (a dark round an
     aura's token) is painted again whenever its own style changes, a
     transform or opacity too, `will-change` or not, and with it the whole
     page: Chayula's three darks, turned and scaled every frame, cost a
     paint of the page each frame (`disabled-by-default-blink.invalidation`
     says `image` or `background` for it). Set it once and move a plain
     holder round it (`holder` in `src/lib/fx/auras/common.ts`).
   - **The page's thread busy at rest.** A custom property animated on an
     element is a restyle of it and all inside it on every frame, and the
     backdrop reads every lit element's style each frame: a find's or a
     duel's card swelling its light (`--bs1`) on its face cost 4 to 5 ms a
     frame. What swells now plays on an empty element beside it
     (`docs/category-cards.md`, rule 9; `pulse` in
     `src/lib/backdropShadow.ts`).
   - **Raster at rest from something small.** A bar scaled every frame
     from a script (the reveal's countdown to the next question) redraws
     the button it sits in; a band of light moved by `background-position`
     (the room code's gleam) redraws what it lies on. A layer for the bar;
     a mask moved by a transform for the band.
   - **Not to chase:** while the backdrop animates, the compositor draws
     every render pass on the screen again each frame (the sharp faces'
     filters among them), however still the page lies. That's the
     backdrop's cost, not the page's; tiles redrawn are what to find.
   - **A burst of long frames as something draws in.** An SVG with a CSS
     animation is redrawn whole at the screen's rate ("Frame hitches from
     drawing in").
   - **Long tasks on `CrGpuMain` that aren't raster.** The GPU process was
     held up around the draws (`SharedImageStub::OnCreateSharedImage`,
     "Frame hitches").
   - **Long animation frames.** Script, style or layout on the page's
     thread.
   - **A screen laid out twice as it changes.** Something read the page
     as the new screen mounted, among the writes that make it, so it was
     laid out half made and again once made (`Layout` and
     `UpdateLayoutTree` inside the click's task; the category
     `disabled-by-default-devtools.timeline.stack` says who forced them).
     Besides sizes, Chrome lays the page out for `document.fonts.ready`,
     a `blur()`, `scrollTo`, `scrollY` (even `typeof scrollY`: ask
     `src/lib/pageScroll.ts`) and every keyed `{#each}` with an `animate:`
     (Svelte measures each entry before and after). The backdrop reads
     boxes in each animation frame anyway, so what measures something
     that has just mounted does it there (`src/lib/inFrame.ts`): laid out
     once by then, and still before the frame is painted.
   - **Style at some 30 µs an element.** Not the selectors: matching is a
     few percent of a new screen's style (SelectorStats, in
     `disabled-by-default-blink.debug`, which slows style tenfold, so time
     nothing with it on). It's `var()`: Chrome substitutes a declaration's
     variables and parses the value again on every element at every
     restyle, and the style cache doesn't spare it. The same value written
     out, or `inherit`, costs next to nothing. A cursor picture named
     through a variable on every element (an `image-set()` of three urls)
     was a third of a question's style; every element inherits it now
     (`app.css`, `lib/ownCursor.ts`). The rest is each component's own:
     a card frame's transitions and gradients, an emblem's fit in
     `calc(var())`, the backdrop's shadow variables. To weigh a kind of
     declaration, strip it from every rule through the CSSOM and time the
     style of a clone of the screen (`getComputedStyle` forces style
     alone) against the rules as they are, alternated. A hidden browser
     pane does for that: style needs no screen.
   - **A page's first game, on a Chrome that never drew the site.** The
     GPU process compiles Skia's programs as the lobby and the game screen
     first show, and the frames wait: "A page's first game", below.
3. **On the iPhone**, the same questions through its Web Inspector:
   `docs/iphone.md`. A scene on its own is `qa.html?frame&s=<scene
   key>&size=fit` in a `--qa` build. Without `&size=fit` the desk plays a
   desktop, with a fine pointer, and shows what only Safari with a mouse
   would.
4. **Whether it still looks the same**: the QA desk's before and after
   (B, on the dev server; `docs/qa.md`).

### A page's first game

Parked on 16 November 2026, nothing built yet (#331 has the runs, its
comments of that day). What's known, so the next look starts here:

- **What happens.** Chrome draws the page's CSS with Skia (on this PC
  Ganesh, GL through ANGLE on Direct3D 11) and compiles a program for each
  new kind of draw the first time it's needed (a rect or a rounded rect
  with a given fill, a gradient's shape, text, a layer's own surface with
  a filter, a mask or a fade), on the GPU process's main thread, the one
  that presents the frames. The page's own thread sits idle meanwhile: its
  long animation frames hold no script and no style. Chrome keeps the
  programs on disk per profile, so a returning player has them.
- **What it costs,** on a cold cache (`COLD=1`), a solo Take-turns game
  (`GAMES=2 node scripts/pc/game.mjs <url> <label> 2`, a local-channel
  production build): programs compiled (`CATS` with
  `disabled-by-default-skia.shaders`, counting `cache_miss`) 65 on the
  start page, 39 as the lobby opens (its frame up to 213 ms, not counted
  by `stutter.ts`), 41 at Begin (3 or 4 frames over 50 ms, the worst 108
  to 121 ms), 23 at the first pick (the worst 33 to 54 ms), 21 at the
  first answer, and 1 in the whole second game. With the cache warm the
  first game costs what the second does. About half of Begin's programs
  are the display compositor's (`SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass`:
  render passes with filters, masks or fades), the rest the tiles'
  raster. `ChooseCategory.svelte` alone has 27 `filter`s, 24 masks and 11
  perspectives. A warm cache can still miss one: a second game's first
  pick once stalled 361 ms on a single program.
- **What a page can't do:** ask Chrome to compile its CSS's programs
  ahead or off that thread. Only drawing compiles them. `opacity: 0`,
  `visibility: hidden` and a cover leave the drawing out, so nothing
  compiles; at `opacity: 0.004` (1/255, unseen) everything is drawn and
  compiled.
- **Tried, a warm-up from copies:** the screens' DOM, captured from a
  game, put on the settled start page at 1/255, `inert`. All at once it
  compiled 69 programs and froze the start page (a 517 ms frame); one at a
  time, each faded and scaled in like a screen, 84. Begin went from 43
  programs to 19, the first pick from 24 to 7, but Begin kept a 75 to 100
  ms frame: copies level off at about half, missing what the components do
  in script (the deal, canvases, images arriving), and the 1/255 box is a
  surface of its own, so some of its compositor programs aren't the
  game's (more were compiled in all). Copies can't ship anyway: Svelte's
  class names change with each build, and the game screen can't be
  mounted twice (`Game.svelte` and 22 components read the one session).
- **The levers,** and only these: fewer kinds of draw for the same look
  (simpler CSS, a look drawn ahead as a picture as the cards' engravings
  are, or drawn in the site's own WebGL, whose programs compile in the
  background and are warmed: `warmUp` in `lib/backdrop.ts`); or a paced
  warm-up of the real pieces. A red team's spec for that: the lobby, the
  game's frame and header, a dealt hand at rest, a card mid-turn, the
  question and the reveal, each mounted with sample data for two
  presented frames in its own idle moment (the start page, then the
  lobby), full window at the real stage zoom (blur radii and text sizes
  change the programs), at 1/255, inert; stopping at once where the first
  piece's frames come back promptly (a warm cache) or a game was already
  played. It needs those pieces to take what they show as props. Smaller
  ideas not yet tried: start the game screen's fade only once its first
  frame is up (moves one of Begin's stalls between screens), mount the
  next screen under the outgoing one during its outro, and drawing just
  outside the viewport, which Chrome rasters ahead.
- **What the runs don't settle yet** (an adversarial review's points):
  - Every run was Take turns; players mostly play Delve (95 Delve games
    to 6 that week).
  - A cleared cache is the worst case: a new visitor's Chrome holds the
    common programs from other sites. Warm a profile on other pages
    first to see how many of the 216 are this site's alone.
  - Playwright keeps Chrome's field trials out (`SEED=1` lets them in),
    so the GPU features traced may not be players'. Check the Skia
    backend in `chrome://gpu` against an everyday Chrome.
  - Program counts don't track frame cost: what matters is how many land
    in one frame.
  - The live counts: from 16 November a stuttered first game names its
    moment (`frames2/<device>/visit/stuttered/<moment>`), which says
    whether players' first games stutter at Begin and the first pick. A
    fix should bring visits' share down toward the games'.
- **Tracing it:** keep the categories light. `disabled-by-default-skia.gpu`
  names the draws but floods the buffer (620 MB for a game, the oldest
  events lost: `chrome.mjs` warns now), so trace only the steps it's
  for. `toplevel,gpu,blink.user_timing,devtools.timeline,disabled-by-default-skia.shaders`
  is enough to count programs a step.

## Looking in Firefox

Firefox reads and draws some things differently from Chrome, and neither
the tests nor the QA sweep (Chromium both) show it.
`scripts/pc/firefox.mjs` opens a page in the Firefox installed on this PC,
on its screen, and shoots it:

```bash
node scripts/pc/firefox.mjs "http://localhost:5173/qa.html?frame=0&s=game/turns-choosing&size=fit" .pc/firefox/cards.png --scale 1 --hover 450,360
```

`--reduced` is a system asking for reduced motion (which the game no
longer follows: it should look no different; refused on the live game,
where the page is told a script drives it so the visit isn't counted, and
would be held still), `--scale 1` a 1080p screen
at 100%, `--eval` prints what the page says (a computed style) and
`--css` tries a rule. The shot is the window's own pixels as the screen
has them, not Firefox's screenshot, which draws the page again for the
shot and smooths what the screen shows in steps. One run at a time, and
only for what the code can't settle: it slows every other session here.
What it has found:

- **A `calc()` that comes to a bare number is no stroke width** to
  Firefox, nor a stroke's dashes or their offset: the line falls back to a
  width of 1. Write the unit, `calc((var(--w) + 1.8) * 1px)`
  (`tests/strokeCalc.test.ts`). The descent's ouroboros lost its bodies'
  lines so, and only its heads showed.
- **A box turned in 3D inside a `preserve-3d` gets stepped edges** unless
  something of it reaches past its box, a shadow or an outline nobody
  sees: the category cards' faces (`docs/category-cards.md`).

## Refreshing item data

Item names and art are scraped from poe2db.tw
([uniques](https://poe2db.tw/us/Unique_item),
[lineage supports](https://poe2db.tw/us/Lineage_Supports)) and committed to
the repo (`src/data/items.json` and `art-source/items/`), so the game doesn't
depend on poe2db being up. A lineage support's group is its attribute
(Strength, Dexterity, Intelligence: the link's class, `gem_red` and so on);
one with none (`gemitem`) is in the group Lineage, base "Lineage Support".

```sh
npm run fetch-data
```

Each item's group and category come from its art folder; see
`CATEGORY_RULES` in `scripts/fetch-data.mjs`. Image files are named with a hash, so the URL
doesn't reveal the answer. The script also reads each unique's own page: for
its art where the list leaves it out, and for the other ways the game draws
it, which the list never shows. Those become the item's `variants` (its art,
base and tooltip, under the same name): Grand Spectrum is a Ruby, an Emerald
or a Sapphire, each its own colour, and Grip of Kulemak glows brighter with
each desecrated mod it can take (five stages). A question shows any of an
item's art, each as often (`Question.variant`, rolled with the mirroring);
the answer is still just its name, and the codex shows them all. Other
uniques have more than one version on their page too (each glove's Fists of
Stone base, a league's changed mods), but they share one art, so they add
nothing.

Nothing is written until everything is fetched and checked, so a run that
stops leaves `items.json`, `itemStats.json` and the art as they were. It
stops when:

- it would leave noticeably fewer items than `items.json` has (a changed page
  layout, most likely); `npm run fetch-data -- --shrink` accepts it when
  poe2db really dropped them;
- an item in `items.json` is no longer on poe2db. It says which are gone and
  which are new, and how to rerun: `--rename "Old=>New"` when it was renamed
  (it keeps its old id, so players' codexes and achievements still know it,
  and takes the new name; its art is fetched again, and the upscaled copies
  go when it changed), or `--drop "Old"` when it's gone for good. Repeat
  either for each item. Settle which from GGG's own words: the patch notes
  first, then the trade site's item list
  (`pathofexile.com/api/trade2/data/items`), which spells each unique as the
  game does but can lag behind the notes in a league's first days.

An item the run sees first counts as the newest release's (its `added` day),
which gives it the release's week on Today's unique and the games' lean. One
that came before the release, which no refresh had read (by 1.0's refresh, 20
lineage gems from 0.5, missed by the list reader until then), takes
`--older "Name"` (repeated for each): it has no day, whether new in the run
or stamped by an earlier one. poe2db's version history on the item's page
says which release brought it.

poe2db's list isn't always right, and two lists in `scripts/poe2db-lists.mjs`
mend it for the refresh and the new-items watch alike. `MISSPELT` holds names
it lists that the game spells otherwise, left out: with 1.0 it kept The
Dancing Mirage's page under the patch notes' "Vow of Noama", beside the
game's Vow of Naoma, and its old "Horns of Bynden" beside the game's Horns
of Brynden, each pair with the same art (which would have left both out).
`OFF_THE_LIST` holds uniques the game has that the list leaves out, each
named by hand with its evidence (From Nothing and Megalomaniac from 1.0 on,
and Windripper, new in 1.0: GGG's notes and trade site have it, the list
never did), read from their own pages, tooltip too. A page box with no mod
gives way to the committed tooltip with some (From Nothing's and
Megalomaniac's boxes leave out the mods the list's hover had, so they keep
theirs); once the list has one again, its tooltip comes from the list's
hover, since a page box with no mod gives way to a hover with some.
`NOT_IN_GAME` holds items it lists that the game no longer drops, left
out, each with how that was settled: from 1.0, Brutus' Brain and Catha's
Brilliance (GGG's notes: "Can no longer be obtained"). What the game has
is GGG's notes' call: an item they call new is in the game, even while the
trade site's item list, which lags in a league's first days, leaves it out
(Echo of Kalandra on 1.0's second day). A name poe2db starts
with "[" ("[DNT]", the game files' unreleased) is left out too, and the gem
page's second tab (`LineageSupportsRef`) isn't read: it adds the gems the
game files hold that the game hasn't released (by 1.0 Dreamer's Knell,
Styrn's Anthem, Atziri's Call). An item already in `items.json` goes with
`--drop "Name"` in the refresh that first leaves it out.

A new item poe2db has no tooltip for is left out of this refresh rather than
shipped without one. The run ends with a summary of what was added, renamed,
dropped, changed and left out.

Each item new in a run is stamped with the run's UTC day, `added` in
`items.json` (`firstSeen` in `scripts/refresh-plan.mjs`), and keeps it
through every later refresh, a rename too (it keeps its id). The items
listed before the stamps began (every item before 1.0) have none. The
newest release's items in `src/lib/releases.ts` are those first listed on
the release's day or after. So:

- run 1.0's refresh on or after its day, 2026-12-11 (a run before stamps
  its items with a day before 1.0's, and they never count as its);
- a new league's refresh adds the league's row to `RELEASES` first (its
  name as players call it, its first day); without it the league's items
  would count as 1.0's.

An item left out for want of a tooltip is stamped on the run that lists
it, and counts as new from its release's first stamp all the same
(`newestCame`): one that comes a week late misses the Daily's week and gets
what is left of the games' lean. Today's unique and the games lean to the
newest release's items by `added` ("A new release's refresh" below),
Delve from each player's own first run since they came (`delveLean`);
Delve's rules don't move with it. `src/data/fakes.json` is by name: a new or
renamed item needs its two fakes there (`tests/fakes.test.ts`).

Each item's tooltip (properties, requirements, mods, flavour text) comes from
poe2db too, into `src/data/itemStats.json`: `npm run fetch-data` fetches
them before it writes anything, and `npm run fetch-stats` fetches them alone.
A tooltip comes from the item's box on its own page, and where that has
none, from its hover on the list page. The hovers came first until 1.0
(December 2026), when they turned out to lag behind the pages: most lineage
gems' list links moved to a hover the scripts can't read (`?s=…`), and the
hovers still read held what the patch had changed, which the pages had and
GGG's notes agree with (Ratha's Assault's Attack Speed, gone in 1.0; Liminal
Coil's rebalanced mod; the old base's armour and level on uniques that
changed base). Back in October 2026 the page boxes left out some items'
requirements line; in 1.0's refresh it was three hovers that did. So the run
names every item whose hover and page box differ, with the lines each has
alone, for a reader to check the page's side against the patch notes; it
counts the tooltips from pages and names those that differ from the committed
tooltip. Failing both, the committed tooltip is kept. The game loads
that file only when a player opens an item's details (its art, clicked once a
question is answered, or its card in the codex).

Since 1.0 poe2db draws every unique, page and hover alike, at 20% quality: a
"Quality: +20%" line, and its blue values (Armour, Evasion Rating, Energy
Shield, Physical Damage) raised by it. A unique drops with none, so the run
takes each tooltip back (`withoutQuality` in `scripts/fetch-stats.mjs`): the
line goes, and each raised value is worked out again from the base type's
own (its poe2db page, read once a base) and the item's local mods, the way
poe2db works it out, measured on 1.0's 349 values, every one alike (the base
and flat mods, times 1.2, times the increased mods; a defence's range rounded
down, damage rounded). Taken back, 136 of the 148 values saved before 1.0
with the same base and mods came out as they were; the other 12 were weapons
whose base damage 1.0 changed. (Where rounding to the nearest would give
another value, that held for 58 defences but only two damages, so damage's
rounding with no quality rests mostly on the 59 drawn at 20%.) A value that doesn't come back to the shown
one is named in the run's report.

A unique's flavour text is the game's own, not poe2db's, which isn't always
the game's (1.0: "Coming soon" for Spinehail, Shiversting and Screamcatcher,
which have a text, and for Tabula Rasa, which has none; the plain Guiding
Palm's text for Guiding Palm of the Heart). `node scripts/game-files.mjs
--flavour`, with the game installed, writes each unique's to
`game-source/flavour.json` (the game links it to the unique's picture; on
1.0 every one of its 517 found its text), and fetch-data puts it in place of
poe2db's (`gameFlavour` in `scripts/fetch-stats.mjs`), naming each that
differed. Run it before fetch-data when the game updates; a refresh without
the game installed uses the file as it is. The same run notes the day in
`game-source/read.json`. A unique with no row in the unique stash keeps the
base's picture poe2db shows, and so does one whose row names a base's picture
(Caged Mammoth, since 1.0.1: `stashedOwn`), but a unique new in a run on a
later day than that may have come with a patch that gave it a row: it is
left out as having no picture, and the run names it, until the files are
read again (`keepsBaseArt` in `scripts/refresh-plan.mjs`).

Where poe2db draws a tooltip its own way, fetch-data puts it in the game's
words (`gameTooltip` in `scripts/fetch-stats.mjs`), from what `node
scripts/game-files.mjs --tooltips` reads out of the game into
`game-source/tooltips.json`: the wording the game's stat descriptions have
for a value of 1 ("fire an additional Projectile", not "fire 1 additional
Projectiles"), each unique tablet's own implicit (5 uses, or 1, where poe2db
has the plain tablet's 10), and "Limited to". It also drops poe2db's lines
the game has none of (a trap tool's "Throw Time" and "Detonation Type", a
lone "Requires: Level 1") and works out the properties poe2db leaves an
item's own mods out of (flat critical hit chance, reload speed, a sceptre's
Spirit, "Armour, Evasion and Energy Shield"), from the base's value poe2db
shows; where the defence mod is one of several a copy has one of (Atziri's
Splendour's seven), each defence spans them all. A range poe2db writes high
to low is low to high, as all the game's mods have it, and one across 0 whose
two ends the game words apart reads as both ends ("20% reduced to 10%
increased Pack Size"), taken from the unique's game mod. The game's files don't say which mods a unique has, so where poe2db's
list is wrong (a mod left out, another kind's mod put in), a hand-made entry
in `scripts/tooltip-corrections.mjs` puts it right, with its evidence; the
run names each it made, and one poe2db has since put right, to be taken out.
A line that rolls one of several choices (Split Personality's class,
Cursecarver's curse, Byrnabas' element, Sunsplinter's shares) says so in plain
words, true for every copy, where poe2db shows a placeholder of its own or one
roll as if it were the only one: `RANDOM_ROLLS` in the same file. It takes the
game's words where they have a random form (an unrevealed "Desecrated Prefix",
Rite of Passage's "a random Spirit", Byrnabas' two versions joined by "or", all
read into `tooltips.json`), and otherwise the shortest plain phrase, its numbers
from the game's mods where it has them (Sunsplinter's, Atziri's Splendour's).

poe2db's art is small (about 104 px per inventory cell, so 108 × 108 for a
ring) and lossy, and the game draws it bigger than that. The site serves
copies upscaled with Real-ESRGAN (x4plus) from `public/items/`, as AVIF (a
third smaller than WebP, and closer to the unencoded picture):

- **Resolution.** 4 pixels per art pixel for items up to 2 × 2 cells, which
  are drawn the most enlarged (on a phone, or on a big screen under the
  stage's zoom), and 2 for larger ones (`artScale` in `src/lib/ui-paths.ts`).
  `items.json` keeps each item's art size (`w`, `h`), so the code works in
  art pixels and only the bitmaps are finer.
- **Mix.** Each picture is mixed with the smoothly enlarged original, which
  beat other models and mixes in blind tests: 75% of the model for one-cell
  items, except precursor tablets at 50%, whose stone it smooths too much;
  50% up to 2 × 2 and 30% for larger ones.
- **Smaller copies.** Small spots load `public/items/128/` for thumbnails,
  and `128/` or `256/` by screen sharpness for the codex's tiles and the
  start page (`itemThumb`, `itemSrcset`); only the question and the codex's
  item page load the full size.

For new items, run `scripts/upscale-art.py` (its header has the one-time
setup: a Python venv with torch for the CPU and the model file). It only does
the items that have no upscaled copies yet, and `tests/itemArt.test.ts`
checks every item has its copies.

Since 1.0 (December 2026) the originals in `art-source/items/` are the
game's own, not poe2db's: the same pictures, the same size, but lossless.
The game keeps each at the path poe2db's copy has (`art-source/sources.json`,
which fetch-data writes), stored as it is drawn, and poe2db's are lossy WebP
(a median 3.8 of 255 off the game's, over 1.0's 597). A unique's picture is
the one the game links to its name, which poe2db gets wrong now and then
(1.0: Rise of the Phoenix as a plain shield, Prism of Belief, Blackflame).
Run `scripts/game-art.py` with the art venv after fetch-data, with the game
installed (`POE2_DIR`, or Steam's default folder): it reads the game's files
(`scripts/game-files.mjs`, with `pathofexile-dat`), saves each picture as a
lossless WebP under the same name, deletes the upscaled copies of those it
changed, and names any it kept as poe2db's (missing in the game, stored
otherwise, another size: the unique flasks, which the game draws from a
sheet of layers) and any that look unlike poe2db's (art the game changed
and poe2db hasn't caught up with). Then `scripts/upscale-art.py` makes their
copies again, and fetch-data, run again, reads the size of any picture that
changed size.

After the art changes, rebuild the look-alike table (needs ffmpeg):

```sh
npm run looks
```

It writes `src/data/looks.json`: for every item, the fourteen items of its
group whose art looks most like it, each with a score from 0 to 1 (silhouette,
edges and colour, mirror-blind; see `scripts/looks.mjs`). From depth 49 in Delve,
decoys are picked from it (`src/lib/looks.ts`). An item drawn more than one way
has each of its art ranked on its own (Grand Spectrum's Sapphire looks most
like Prism of Belief, its Ruby like Flesh Crucible), and such a question draws
each picture's art before it picks the look-alikes, so they look like the art
it shows. The output only changes when
the art does; items added without rerunning it just have no look-alikes.

Then measure which items are too thin for Today's unique on the start page:
the day's item is the page's eye-catcher, drawn big in the arcane circle,
and a bare stick leaves the circle all but empty. `scripts/daily-art.py`
measures how much of the art box each item's opaque pixels cover at the
size the page draws it, and writes those under 9.5% (28 staves, spears and
quarterstaves, and the slimmest bows and wands) to
`src/data/dailyArt.json`; the daily and its practice questions never ask
them, though their names can still be decoys. Wide items (belts, some
relics) are drawn bigger there than a box would let them: the picture may
reach past the box's sides into the circle round its centre (ArtImage's
`round` fit).

```sh
python3 scripts/daily-art.py
```

The category cards' emblems, and the items behind them, are laid out from
fits measured ahead into `src/data/iconFits.json`, and drawn with clean masks
baked into `public/icons/masks/` (`src/lib/iconFit.svelte.ts`).
Bake them again after their art changes, or after a data refresh picks a
different item for a card (needs Chromium, and ffmpeg for the masks' WebP;
see `scripts/bake-icons.mjs`):

```sh
npm run bake-icons
```

### A new release's refresh

1.0's was rehearsed in November 2026 with the 16 uniques shown by then:
the real `npm run fetch-data` against poe2db as it should look on the day
(its list with them added, their art at the game's folders, the clock at
the release's day), then every step after it. What it taught, in order:

- **When.** On the release's day or after (its row in `RELEASES`, above).
  Before, poe2db shows a league's uniques on a page of their own
  (`Conquerors_of_Wraeclast_uniques`, with GGG's announcement art at 47 px a
  cell, too small to use), and the run, which reads only its unique list,
  adds none of them. Runes of Aldur's had all reached the list.
- **On the PC.** ffmpeg is `C:\tmp\ffbin\ffmpeg.exe`, not on the PATH:
  `PATH="/c/tmp/ffbin:$PATH" npm run looks`. The upscaler's venv is the main
  checkout's `.venv-art-cuda` (torch for CUDA, on the graphics card: 15
  items in 20 seconds), its model in `model/`, named by `ART_MODEL`.
- **The summary** names what the run left out. **No picture yet**: poe2db
  has some uniques from the game's data before their art, and shows their
  base's plain picture for them, which the run never takes (Molten Tenet, a
  Plate Belt, in November); a later refresh adds them. **No rule for its art
  folder**: a new weapon class; add its row to `CATEGORY_RULES` and run it
  again. Swords, daggers and traps have theirs, their folders read off
  poe2db's base items.
- **A new group** needs its singular in `SINGULAR` (`src/lib/game.ts`;
  `tests/gameQuestions.test.ts` says so) and, if its art is about twice as
  tall as wide or more, a place in `TALL_ART_GROUPS` (`tests/tallArt.test.ts`
  measures it): two-handed swords and daggers have theirs.
- **Then**, as above: `upscale-art.py`, `npm run looks`, `daily-art.py` (the
  daily's tests fail until it has measured every picture), two
  fakes for each item added (`src/data/fakes.json`), and the pairs
  `tests/twins.test.ts` names, looked at side by side: told apart at a
  glance, they go in its `CHECKED`; told apart only by a detail, they are a
  set in `TWINS` (`src/lib/game.ts`), which changes how Delve and the Daily
  deal, so `PROTOCOL_VERSION` goes up. `npm run bake-icons` only when
  `tests/iconFits.test.ts` fails. `npm run deal` last: before 22:00 UTC it
  deals from tomorrow, after it from the day after (`dealFrom`,
  `src/lib/daily.ts`; it keeps an hour more than the deploy's check,
  `MARGIN_MS` in `scripts/deal.mjs`, so the merge has that to go live; a
  merge later fails the deploy, and the site keeps the old items until
  `npm run deal` runs again on `main`: README, "Today's unique").
  The new items then have Today's unique to themselves for seven days
  (`newWeek`), however late the deal came within two days of them. Tabs
  open since before it load again on their next day
  (`src/lib/staleRows.ts`). The games lean to the new items by their stamp
  alone (`newBoost`, `src/lib/releases.ts`), Delve by it and each player's
  first run since (`delveLean`): nothing to do. A refresh
  later than about 22:00 UTC on 11 December puts 1.0's week from the 13th.
- **`PROTOCOL_VERSION` goes up** (`src/lib/protocol.ts`; the summary says
  so while the games lean to the release's items): a page from before has
  none of them, and in the first week about one in three of a host's
  questions is theirs (half on a card with many of them, a fifth on one
  with one or two), which such a guest can't name. Behind, it is asked
  to load again. Long after a release, the summary asks instead whether
  the items came with a league `RELEASES` doesn't list yet.
- **Not before the day.** A run that would add items in the month before
  a listed release stops before it writes anything: they would count as the
  release before's for good (`firstSeen` keeps a stamp). Run again on the
  day; `npm run fetch-data -- --early` adds them now, for items that truly
  came before it.
- **The categories' sizes** close the summary, and how many times the
  smallest the largest is: 1.92 before 1.0 (Body Armours 71, One-Handed
  Weapons 37), 1.90 with the 15 rehearsed, 1.95 with 1.0's refresh on 14
  December (Body Armours 76, Rings 39), 2.26 with the lineage gems of no
  attribute (Lineage Gems 88), kept one category by the owner's call. Past `BALANCE_LIMIT` (1.5,
  `scripts/refresh-plan.mjs`) it says so, as it does already: how the ten
  split is the owner's call, not the refresh's.
- **The QA desk's long base type scene** (`game/delve-long-base`) plays a
  seed that new items move: `tests/qaScenes.test.ts` names the next seed
  that fits; it goes in the scene's dice (value, label and note).
- The page's description counts the items by itself (`{{items}}` in
  `index.html`, filled in by `itemCount.ts`).

## Deploying

`.github/workflows/deploy.yml` builds and deploys on every push to `main`.
The site is served on the custom domain **poe2.quest** (`public/CNAME`), and
invite links point there (`src/lib/site.ts`).
Turn it on once under **Settings → Pages → Build and deployment → Source:
GitHub Actions**.

## The beta

A second build is served at **poe2.quest/beta/**, for trying a change before
it goes live. Pages serves one upload per site, so every deploy has both:
`main` in `dist/` and the beta in `dist/beta/`.

- **Put a branch on the beta:** Actions → *Deploy to GitHub Pages* → Run
  workflow (on `main`), with the branch, tag or commit SHA as *beta*. Its
  tests run, the commit is recorded as a deployment to the `beta`
  environment (on the repo's front page, under Deployments), and both sites
  deploy. Later deploys of `main` keep showing it, from a build cached by
  commit.
- **Ship it:** merge the branch into `main` as usual. The beta stays as it
  is until the next one goes up.
- **Stack changes:** the beta shows one commit at a time. To test a change
  together with the one already on the beta, start its branch from that
  commit instead of `main`: the newest `beta` deployment, also shown as
  *Beta commit* in the summary of the newest successful run named
  *Beta: (branch)*. (The branch itself may have moved on since.)
- **A run that only waited** is cancelled when another run queues behind it
  (GitHub keeps one waiting run per group); run it again.

The beta's own code (install scripts, tests, build) runs in a job of its own
with a read-only token, apart from the live site's build. If the beta can't be
found or built (say a dependency it pins disappears), deploys of `main` go
ahead without `/beta/` and say so in a warning; putting a branch on the beta
brings it back. A commit from before the beta existed can't go on
it, since it would share the live game's rooms and saves; merge `main` into
it first.

The beta is built with `VITE_CHANNEL=beta` (`src/lib/channel.ts`), which keeps
it apart from the live game:

- its rooms and open-room listings use their own PeerJS prefix, so live and
  beta players never meet
- its invite links and link previews point to `/beta/`
- it keeps its own codex, settings and saves: all storage goes through
  `src/lib/storage.ts`, which starts the beta's keys differently (a test keeps
  other modules off storage); only the creator unlock is shared
- it says Beta on the start page, in the header and in the tab title, and
  asks search engines not to index it
- adding `&first` to an invite link (`?room=CODE&first`) shows the invite
  screen as a first visit sees it, with a name saved (the dev server too):
  the saved name is set aside for that visit, not erased

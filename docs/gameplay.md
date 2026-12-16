# Gameplay

The full rules of PoE2.Quest, as the game plays them. The README has the short version.

## Turns

1. On your turn, pick one of three random categories. There are 10 broad,
   similarly sized categories: One-Handed Weapons, Two-Handed Weapons
   (talismans included), Off-Hands, Body Armours, Helmets, Gloves & Boots,
   Rings, Amulets & Belts, Flasks/Charms/Jewels/Relics/Tablets, and Lineage
   Gems. A category you pick can't be
   offered to you again for your next 2 turns on Cruel, 3 on Merciless and
   4 on Eternal (Custom sets its own).
2. Name the unique item or lineage gem from its art (or, on harder
   difficulties, pick the right art for a name). A correct answer scores a point.
3. The first player to reach the host's target score wins. The game only ends
   once a full round is finished, so everyone gets the same number of turns.
   If players are tied at the top, it goes to a **deathmatch**:
   only the tied players play sudden-death rounds with a random category and
   questions one difficulty harder. When some duelists answer right and
   others wrong, the wrong ones are out; if all of them get it right, or all
   get it wrong, another round is played. The last duelist standing wins.

Items aren't repeated within a game until a category runs out, and earlier answers never come back as wrong answers (so they can't be ruled out from memory). Precursor tablets come up about a quarter as often as other items; a tablet question only offers tablets (once too few unseen tablets are left for that, they sit out until the category starts over), and tablets don't appear in other questions.

## Race

**Race mode** (online only): no turns. Everyone sees the same question at the
same time, in a random category (never one of the last 2, 3 or 4, by difficulty, or as many as Custom sets).
- The first correct answer scores +1 and ends the question.
- A wrong answer costs −1 and locks that player out until the next question.
  Everyone sees live who guessed what.
- The first player to reach the target score wins.
- Race questions always have a timer (16 s if the host picked "off").
- The host's own answers reach the game instantly, while guests' answers
  travel over the network, so the host has a small speed edge.

## Delve

**Delve** (alone, online or on one device; or together, online): no
settings. Everyone plays the exact same rules, so "I reached depth 30" means
the same thing for everyone.
- Pick one of three categories and name the item, as in turns mode. Each
  question cleared goes one depth deeper; after a miss (or a time-out) the
  next question is asked at the same depth, from a fresh offer of cards.
- The depth counts the questions cleared: a run sets out at depth 0, where
  the banner shows a short line instead ("Your light is borrowed", "Solve
  et coagula"; over fifty, dealt like a shuffled deck on each device so one
  only comes back once all the others were seen, and kept for the run
  through a reload, `src/lib/delveStart.ts`; the open rooms list says
  "entrance"), and each zone starts on a round number
  (10, 20, ... 100). Every depth in this section is one as players see it;
  the code, and the dev tools (`docs/dev-tools.md`: the lab, the backdrop tool),
  count one higher (`shownDepth` in `src/lib/delve.ts`).
- Everyone has **three lives**. A wrong answer or running out of time costs
  one (a miss on an Azurite Vein two, and one on a Dynamite Cache blows up
  something you carry too, see Finds).
- **Alone** is a run of your own, in a room with one player (players at
  the host's screen are set aside in Delve). Old hot-seat Delve is only
  ever alone.
- **Together** (a room of two or more) is co-op: one team, one question at
  a time.
  - The team votes for a card. Each vote is a ticket in a raffle (two
    votes for a card, twice its chance), and a vote can be changed until
    the vote closes: once everyone it waits for has voted, or 6 s after the
    first vote (going down into a new zone, never before its cards are
    dealt: votes all in by then close it as they are dealt, and its 6 s
    run from the deal). Until that first vote the cards wait for as long as it
    takes; nobody is ever picked for. A player who lets 3 votes in a row
    pass is idle and isn't waited for until they vote again. A short draw
    then plays on the cards (a light hopping over the voted ones and
    landing on the card drawn), and only after it does the clock start.
    The category lockout counts the team's picks.
  - Everyone standing answers the same question at once, one pick each. A
    wrong pick costs that player a life (two on an Azurite Vein; on a
    Dynamite Cache, also something from their own pack) and
    strikes the option for everyone, so two players can't pick the same
    option. The first right answer clears the depth and takes the find, if
    the card was one. A time-out costs everyone standing who hasn't
    answered.
  - The team keeps a streak of its own: depths cleared in a row with
    nobody missing (a wrong pick ends it even when a ward took the loss,
    and so does one on a question blasted away, or a time-out). The
    verdict at the reveal burns with it for everyone, from three in a row,
    in a Delve streak's colours, and when it ends its fire goes out on the
    verdict in a puff of smoke. Each player's own streak burns on their
    entry on the scoreboard. The end screen gives the team's longest.
  - Flares go off from the pack of a random holder still standing, and
    help everyone. Only a player standing who hasn't answered and holds a
    stick of dynamite may press Detonate, and it spends theirs (a
    teammate's wrong answer locks nobody else out: it stays paid, and
    everyone standing, its player too, answers the new question). Its card
    is the one with the most votes that wasn't chosen, ties drawn by the
    host, then the others, drawn. The first right answer still ends the
    question for everyone: a blast after it, or an answer to a question
    blasted away, is dropped, whichever reached the host second. Dynamite
    going off at 0 comes from the pack of a random holder still standing,
    and hits nobody: the whole team gets the new question.
  - Between questions, a player with 2 or more lives can give one to a
    teammate who perished, who comes back with that life and nothing else.
  - Perishing drops everything you carry, for good.
  - The run ends when nobody is left standing, and its depth (where the
    last of the team perished) is the team's.
- Every depth is a little harder than the one before, and nothing ever
  gets easier. The player isn't told what changes where; they feel it. A
  few things come in steps: four options for the first ten depths, six from
  10, eight from 30, ten from 69 (where a small kind like wands or relics
  can still be the answer as five of its own beside five of another, and a
  tablet, of which there are only nine, is asked with eight); one
  made-up name from 4, two from 16, three from 44;
  the timer and the lockout (below). No two steps share a depth. The rest
  rises a little at every depth, never in a jump (no depth moves one by more
  than 3% of its whole rise), and is at its hardest by depth 89
  (`DELVE_CURVES` in `src/lib/delve.ts`):
  - look-alike names, from depth 1 to all of them at 79, eased out (most of
    the rise comes early, where little else changes);
  - "find the art" questions, none at depth 0, a percent more with every
    depth to 60% at 59 (easy while the art is plain, hard once it burns in,
    mirrored, gray and among look-alikes);
  - mirrored pictures, from depth 14 to every picture at 84;
  - the unveil, from depth 24: its share of the clock from 30% to 80% and its
    patches from about a 4 × 4 grid's to a 9 × 9 grid's by 89;
  - grayscale, a chance rolled for each question (all its art without
    colour, or none) from depth 40 to every question at 89, so the first art
    to burn in is in colour.

  Look-alike names are a share of the wrong options: a share between two
  counts rolls for the one more, so they too rise question by question.

  | Depth | Options | Look-alike names | Made up | Find the art | Mirrored | Unveil (share, about a grid of) | Grayscale | Look-alike pictures |
  |---|---|---|---|---|---|---|---|---|
  | 0 | 4 | none | 0 | none | never | off | never | none |
  | 10 | 6 | 24% | 1 | 10% | never | off | never | none |
  | 20 | 6 | 44% | 2 | 20% | 10% | off | never | none |
  | 24 | 6 | 52% | 2 | 24% | 15% | 31%, 4 × 4 | never | none |
  | 40 | 8 | 76% | 2 | 41% | 38% | 43%, 5 × 5 | 2% | none |
  | 50 | 8 | 87% | 3 | 51% | 52% | 50%, 6 × 6 | 22% | 3% |
  | 60 | 8 | 94% | 3 | 60% | 66% | 58%, 7 × 7 | 42% | 17% |
  | 70 | 10 | 99% | 3 | 60% | 80% | 66%, 8 × 8 | 62% | 31% |
  | 80 | 10 | all | 3 | 60% | 94% | 73%, 8 × 8 | 82% | 45% |
  | 90 | 10 | all | 3 | 60% | always | 80%, 9 × 9 | always | 59% |
  | 100 | 10 | all | 3 | 60% | always | 80%, 9 × 9 | always | 73% |

  The timer starts at 16 s and loses a second at depths 12, 18, 26, 33, 38,
  43, 47, 52 and 57 (7 s), then at 77 (6 s) and 95, where it stops at 5 s.
  The unveil takes its share of the clock, but never so much that half the
  art comes in with less than 3 s left: on the 6 s and 5 s clocks the art
  burns in faster instead (`veilSeconds` in `src/lib/delve.ts`). The
  lockout is 2 turns from depth 0, then 3 from 8, 4 from 22, 5 from 36, 6
  from 65 and 7 from 90.

  The unveil starts with the question's clock. From depth 24 it also takes
  "find the art" pictures: 1% of those questions at depth 24, one percent
  more every depth, all of them from depth 123. Each picture is cut much
  coarser than a whole item (at most 4 × 4), so ten of them stay a few
  dozen patches each to burn in.
- **Look-alike pictures.** From depth 49 a growing share of questions picks
  its look-alikes by their art instead of their names (1.4% at 49, as much
  more every depth, every question from 119): the wrong pictures of "find
  the art" look like the answer's, and the wrong names of "name the item"
  belong to items drawn like it. The answer still sits anywhere in the
  cluster, so the picture that fits the others best doesn't give it away.
  Only the host (or the device, in an old hot-seat game) fetches the look-alike table
  (`src/data/looks.json`, its own chunk of about 27 KiB gzipped), once a run
  reaches depth 19 (finds ask from up to 20 depths deeper); until it
  arrives, look-alikes go by name.
- **Twins.** Items whose art only a detail tells apart only meet in a
  question from the start of a zone on, whose card says so: Berek's rings
  and Uhtred's and Zarokh's gems from 50, the Guiding Palms from 60 (never
  in grayscale), the Brotherhood rings from 70 (a find from its deeper
  depth). Above it a question shows at most one of them.
- **Endless.** From depth 100 the rules hold, but a growing share of name
  questions gets a fourth made-up name (2% at 100, 2% more every depth, all
  of them from 149), "find the art" pictures keep burning in more often
  until depth 123, and look-alike pictures take over until 119.
- **Finds.** From depth 10 one of the cards on offer is now and then a find:
  pick it and answer right for an item. Its question is a bit harder (that
  of 15 to 20 depths deeper, with its shorter clock), and each find has a
  risk of its own, so taking one is a choice to weigh: the Dynamite Cache
  blows up something you carry, the Flare Cache gives less time, the Vein
  caves in. The card shows only the find's name, and the note under the
  cards says what the item does and what the find risks. The finds turn
  up one at a time: the Dynamite Cache from depth 10, the Azurite Vein from
  25 and the Flare Cache from 40. On its own first depth a find is certain:
  the depth's first offer always holds it (for a player with room for its
  item); one after a miss there rolls as any other. After
  that each find's chance rises evenly over the 20 depths after its first
  and then holds (the Dynamite Cache from 8% to 9% by depth 30, the Vein
  from 4% to 11% by 45, the Flare Cache from 4% to 13% by 60). From 10 to
  24 the Dynamite Cache is the only find, so it starts higher than the
  others to keep finds turning up early. From 60 about one offer in three
  holds a find. From
  100 they grow scarcer a little with every depth, down to half their chance at 199 (the Vein to a third, as a ward
  takes a whole loss), and hold there: about one offer in seven.
  - An offer that holds a find rolls once more for a second, of another
    kind and on another card, at half its chance; never a third. Two side
    by side are rare early on: never above depth 25, where the Vein joins
    the dynamite; about 1 offer in 23 at 25 (beside the certain Vein), then
    1 in 260 at 26 and 1 in 125 at 39; 1 in 11 at 40 (beside the certain
    Flare Cache); and about 1 offer in 28 from depth 60.
  - A find is never offered for an item nobody could carry more of: alone,
    you; together, anyone standing.
  - A right answer sends sparks in the find's colour from the answer to
    the item's slot (its ward's chamber, or the flare's or dynamite's place
    beside the phial).
  - A **Dynamite Cache** (from depth 10) gives **dynamite**. While a
    question is open, a **Detonate** button (dynamite's glyph, in its tan)
    stands where Next will after the answer (its place kept, so nothing moves as it comes and
    goes): pressed, a stick blasts the question away for a new one at the
    same depth, from a card on the depth's offer not asked yet. The depth
    doesn't change (no depth reached, no new zone); the new question gets
    the depth's full clock and rules (veil, pictures, grayscale, options,
    made-up names) as a fresh question, a flare works on it as usual, and
    it is never a find, even from a find's card (dynamite is no way to fish
    for finds). Its card is locked out like a pick. At most two blasts an
    offer (`DELVE_MAX_BLASTS`, the offer's other cards; the fresh offer after
    a miss at the same depth has its own). As the clock hits
    0, a flare burns first; only with none to burn does a stick go off by
    itself (while the offer has a blast left), right at 0, in place of the
    time-out, which then costs nothing. Its fuse warns of it: over the
    clock's last `DELVE_FUSE_MS` (1.8 s) before that 0 it hisses, and a bar
    burns down on Detonate as Next's does, reaching its end at 0 (every
    screen times it from the deadline on the host's clock, so nothing is
    lit in the state). The question is still open meanwhile: a right
    answer clears it and the stick is kept, a wrong one costs its life as
    usual, and Detonate sets it off at once. With a flare to burn at that 0
    there is no fuse before it; should the dynamite go off at the 0 the
    flare moves the clock to, the fuse burns before that one. Instead of the plunge, the stage
    swings sideways, toward where the new card lay on the offer from the
    blasted one (a card to its left swings left): the explosion bursts in
    from that side of the screen (a flash, a fireball and smoke billowing
    in, sparks and rock flying across, a shockwave), the shockwave breaks
    the old question into shards and flings them to the far side as the
    screen shakes and the scene behind swings, and the new question comes
    in from the side the blast came from, through the clearing smoke (a
    cross-fade in the still mode). The question blasted away
    counts as seen in the Codex; blasting it misses nothing, but together a
    wrong answer someone gave it before a teammate blasted it stays logged
    as their miss, at the life or ward it cost. The run's record keeps
    how many questions it blasted away (shown on the Codex's last run and
    in its finds panel).
    The cache itself is unstable: a miss on it (a wrong answer or a
    time-out) costs a life as usual, and then its blast destroys one thing
    you carry, drawn at random by the host, whose state tells every screen
    what went (each ward, flare and stick one chance). A ward that takes the
    life goes first, and the blast draws from what is left. Carrying
    nothing, or perishing on the miss (which drops the whole pack anyway),
    it takes nothing more. Together,
    each player who misses loses one thing from their own pack, as their
    pick strikes (or at the time-out). The lost item bursts on the phial or
    beside it with a small blast of its own, a moment after the life, and
    the reveal says what went ("The blast destroyed your flare.").
  - An **Azurite Vein** (from depth 25) is dug a strike at a time. Each
    right answer digs out a whole **Azurite Ward** (one takes your next
    lost life instead), but only into your hand: the next cards are two,
    the vein running on into another category you may pick (the next
    strike, from further down: 20, 30, then 40 depths, its plaque reading
    "Dig Deeper") and the way out, **Back to the Light** (its plaque saying
    what it keeps), which puts what you dug out into your pack and takes the
    run a depth deeper. At most three strikes, and only as far as your pack has room.
    The whole dig runs on one **lamp**, the clock ring turned azurite:
    lit with strike 1's whole clock, it burns only while a strike is open
    and is never fed, so every strike after the first is paid for by how
    quickly the ones before it were answered; with a second or more left
    you may still dig on, a gamble on whatever light is left (under a
    second, the dig ends there and the haul goes into the pack by itself). A wrong answer or a
    time-out on any strike caves in, with a sound of its own: it costs two
    lives, a ward in the pack taking each loss first (on your last life
    you simply fall), and buries everything in hand. The dig stays at the
    vein's depth and its later strikes lock no category. Together the team
    votes between the two cards and answers each strike as any question;
    each ward goes to whoever got it right. While a vein is dug the scene
    is its own (`src/lib/vein.ts`, `azuriteVein` in `src/lib/backdrop.ts`):
    the hall goes cold and dark, cracks of azurite glow in the rock of the
    walls and the floor with crystals where they meet, and the embers burn
    azure; it fades back to the depth's own as the dig ends. Its sound is a
    tunnel off the zone (`VEIN_AMBIENCE` in `src/lib/soundDesign.ts`): a
    frozen river crackling, ice rumbling low and a mine shaft's groan, the
    zone's ambience ducked and muffled behind them (the zone's echo with
    it), as far behind in every place (`VEIN_DUCK`, by loudness) and
    further each strike. With spatial sound on the vein's own sounds ring in a
    room of its own (`vein` in `src/lib/acoustics.ts`), a tight tunnel,
    while the zone behind keeps its room. A pickaxe rings as its card is
    chosen, the azurite breaks free on a right strike, and while the dig
    runs on the walls crack all round you, worse after strike 2. The rules are in
    `src/lib/delve.ts` (the dig); `docs/vein-digging.md` has the design.
  - A **Flare Cache** (from depth 40) gives a **flare**: time later for time
    now, as its own question gets two thirds of its deeper depth's clock,
    rounded (never under 4 s, where its art still burns in, fast, with over
    3 s left once half of it is in). When your clock hits 0 a flare burns by
    itself, with a signal flare's hiss, and gives you 6 s more
    (once a question). An answer at any time before that keeps it; a guest's
    answer still on its way when it burns gives it back.
  - Flares and dynamite never work on a find's own question: finds lie
    down dangerous routes, with thicker walls and a darkness nothing can
    hold back, so there is no Detonate button and nothing happens at 0. You carry up to three of each item.
- **Fossils.** Delve's collection: 25 of PoE2's fossils, 17 common and 8
  rare (`src/lib/fossils.ts`). They do nothing in a run; they are kept in
  the codex. Now and then one of the ordinary cards on offer holds one
  (never a find's card, at most one an offer). **The card says only its
  tier, never which fossil.** The card's question is the depth's own (no
  harder question, no shorter clock) and its category is locked out like
  any pick. Answer it right and a fossil of that tier is drawn from the
  ones you lack and revealed, yours at once; a miss costs a life as usual
  and the fossil is gone. Only a tier you still lack one of is offered.
  - **Its card** is a fossil's, not a find's or a plain card's (its own
    colour and design, `ChooseCategory.svelte`); a note under the cards
    says it is a collectible that doesn't change the run.
  - **Taken,** the fossil drawn is revealed on the right answer and flies
    to a tally of the set (`src/lib/fossilFlight.ts`). With reduced motion
    only the tally shows, already counting it.
  - **One a run.** A player finds at most one fossil a run; there is no
    cap a day. An offer only rolls for one while someone on it can still
    take one.
  - Dealt as the finds are: one roll an offer against two slices in turn,
    the rares' and then the commons'. A slice whose fossils its takers all
    hold finds nothing; it never feeds the other slice.
  - **The hooks**, by what you hold, so one waits while the run's one is
    spent: until you hold a common, the first offer of every depth from 5
    holds a common, certain (one after a miss there rolls as any other);
    until you hold a rare, the first offer at 25 holds a rare, certain,
    beside the Azurite Vein. Together, while anyone standing could take
    one.
  - **Commons**, from depth 5: 0.35% of an offer, 0.07% more every depth,
    2% from depth 29 and holding. On an offer that holds a find (from 10)
    20%, so about 4 in 5 fossil cards past 10 sit beside a find and taking
    one means passing the find.
  - **Rares**, none above depth 25: 1% there, 0.1% more every depth, 4%
    from 55 and holding; three times that on an offer with a find.

    | Depth (shown) | Common, plain offer | Common, beside a find | Rare, plain offer | Rare, beside a find |
    |---|---|---|---|---|
    | 0 to 4 | 0 | 0 | 0 | 0 |
    | 5 | 0.35% (until you hold a common: certain) | (no finds yet) | 0 | 0 |
    | 10 | 0.7% | 20% | 0 | 0 |
    | 20 | 1.4% | 20% | 0 | 0 |
    | 25 | 1.75% | 20% | 1% (until you hold a rare: certain) | 3% |
    | 30 | 2% | 20% | 1.5% | 4.5% |
    | 45 | 2% | 20% | 3% | 9% |
    | 55 and down | 2% | 20% | 4% | 12% |

    What that comes to (a simulation of runs ending at a set depth, about
    80% of answers right, a fossil card picked four times in five and three
    in five beside a find). Past the first one:

    | Runs end around | Keeps one | Runs to the 17 commons | Runs to all 25 |
    |---|---|---|---|
    | 7 | 1 run in 90 | (hundreds) | (never: no rares above 25) |
    | 12 | 1 in 7 | 113 | (never) |
    | 15 | 1 in 5.5 | 90 | (never) |
    | 20 | 1 in 4 | 66 | (never) |
    | 25 | 1 in 2.7 | 45 | about 470 |
    | 30 | 1 in 2 | 39 | 117 |
    | 40 | 1 in 1.4 | 29 | 46 |

  - **Together:** a fossil is offered if any standing player can take one
    of its tier. On the team's right answer everyone standing who can (one
    of the tier lacked, none taken this run) keeps one, each drawn from
    their own missing ones. The host knows what each guest holds from
    their hello (`fossils`, a mask), and keeps it for a guest whose link
    drops.
  - **Dynamite never fishes for them:** blasting a fossil's question loses
    the fossil with its card (the blast says the card's tier, so the screen
    can show it go), and the new question is never one. A flare works on it
    as on any ordinary question.
  - Kept in this browser (its own key, `fossils`, `src/lib/fossilStore.ts`)
    with when and how deep each was found, and synced between paired
    devices as their union, the earlier find of one both have kept. Older
    builds skip the key. The Codex's Delve page shows the set, and every
    Delve end screen shows how far it is (`recap.ts` setProgress).
- **Auras.** Now and then an ordinary card on offer holds a player aura
  (`src/lib/auraDeal.ts`): never a find's card, a fossil's, the sulphite
  card or a way out, at most one an offer, never in a dig, and only on an
  offer with a card free for it. Only auras the taker lacks are offered.
  Its question is the depth's own (no harder, no shorter clock) and its
  category is locked out like any pick, except as noted below. Answer it
  right and the aura is yours for good (`src/lib/auraStore.ts`, with the
  mode and depth) and worn at once: the engine puts it on your token in
  the game's state as it gives it, so every screen in the room draws it
  from that answer on, and your device keeps it on for the next lobby; a
  miss costs a life as usual and the aura is gone. Dynamite blasting its question loses the
  aura with the card, and the new question is never one. A flare works on
  it as on any ordinary question.
  - **The deal:** every offer rolls, rarest tier first and within a tier
    in the order below. Each aura whose condition holds (for a taker who
    lacks it) is rolled at its chance; the first hit is the card. There is
    no gap between finds, no cap a run, and an offer after a miss rolls
    as any other; a long wait with no find lifts the chances (the dry
    spell, below). The rolls have their own random source, so nothing else
    in a run draws differently for them. Depths are the ones players see.

    | Tier | Aura | When | Chance |
    |---|---|---|---|
    | Mirror | Mirror of Kalandra | any offer | 0.008443% |
    | Deep | Abyss | depths 50 to 59 or 80 to 89 | 1.113% |
    | Deep | Acolyte of Chayula (Monk) | past depth 50 | 0.2427% |
    | Rare | Ritual | a zone's first offer, the zone before it (from 10 to 19 on; never the Mines) cleared without a miss | 0.5908% |
    | Rare | Divinity | 10 right in a row, from depth 20 | 0.7036% |
    | Rare | Corruption | depths 40 to 49 | 0.634% |
    | Rare | Twilight Order | on the last life, past depth 30, at least 5 depths after coming onto it | 0.1451% |
    | Rare | Shadow (Assassin) | from depth 40; its question's art grey | 0.1204% |
    | Rare | Sanguar | right after a question that cost you a life (not one a ward took), from depth 30 | 3.6% |
    | Uncommon | Breach | after 2 right answers in a row, each within 2 s | 100% |
    | Uncommon | Expedition | after you pressed Detonate this run | 1.258% |
    | Uncommon | Herald of Ice | depths 20 to 29 | 0.6879% |
    | Uncommon | Delirium | from depth 14; its question's picture mirrored | 1.068% |
    | Uncommon | Chronomancer (Sorceress) | right after a right answer with under 1 s left | 14.53% |
    | Uncommon | Slayer (Gladiator) | at the depth of the best of your last 10 runs, so the next right answer beats it | 25.88% |
    | Uncommon | Karui | the first offer after an Azurite Vein dug to its third strike, all three right | 87% |
    | Uncommon | Ezomyte | as the streak reaches exactly 5, from depth 25, once a streak | 13.5% |
    | Uncommon | Maraketh | the first offer after a Sulphite rush answered all seven right | 20% |
    | Uncommon | Lich (Witch) | the first offer after an Azurite Ward took a loss in place of a life | 8.2% |
    | Common | Runic Seals (Bound Djinn) | as the streak reaches exactly 3, once a streak | 30% |
    | Common | Precursor Engine | a card on offer is the tablets' (Flasks, Charms, Jewels, Relics & Tablets); the aura sits on it and its question is a tablet | 37.05% |
    | Common | Azmeri Spirits | a run together of 3 or more players | 0.7321% |

    Delve (the black sun) has no line, and stays on the bench (`BENCHED`
    in `src/lib/auraKinds.ts`): never dealt (`dealAura` passes a benched
    aura over, unrolled) nor worn. The chances of the
    others but Breach, Runic Seals and Azmeri Spirits were retuned for the
    Sulphite rush, so each takes as many runs to find as it did before the
    rush (the drop simulation's results4).
  - **Class auras** (the sigil in brackets) are only offered to, and only
    found by, a player wearing that sigil.
  - **The dry spell:** go 20 Delve runs in a row without finding an aura
    and every aura you could be offered gets likelier: from then on each
    one whose condition holds rolls at twice its chance, three times after
    21 runs, and one time more for each further run with no find, up to a
    sure thing (100%). The Mirror of Kalandra never gets likelier. Finding
    any aura in Delve ends the spell at once, for the rest of that run
    too. A run counts once it has ended (alone your fall, together the
    team's end), however often it is read again; a run left before its end
    doesn't count, nor does Take turns, whose deal is never lifted. Nothing
    else changes: the order of the rolls, one aura card an offer, only
    auras you lack, class auras only with their sigil (`dryBoost` and
    `DRY_FROM` in `src/lib/auraDeal.ts`). It is the drop simulation's
    setting B20g1nm, the owner's pick, measured for Delve alone.
    Together, an aura is lifted by the longest spell among those it could
    go to (who lack it and meet its condition), as they are the ones who
    call for its roll. Each device counts its player's spell in a key of
    its own (`aura-dry`, `src/lib/auraStore.ts` countDryRun; never synced,
    since one device's runs in a row can't be joined to another's: the
    longer of two would undo a find, the shorter wipe a spell), with the
    last run it counted, so a reload of a run's end counts it once. The
    host learns each guest's from the hello (`dry`) and keeps it up as
    their runs end, a guest whose link drops too.
  - **What counts:** a miss for Ritual is any wrong answer or time-out,
    one a ward took too; the zone before must have had an offer dealt in
    it (a rush that rode past a whole zone doesn't count it). Breach's
    times are the answers' as the recap holds them (from the art reaching
    the player). Slayer's runs are the last 10 ended under this ruleset,
    alone and together, and need at least one. Twilight Order's last life
    begins with the loss that left one, a teammate bringing you back, or a
    life you gave one. Together a wrong answer on a question then blasted
    away is a miss of the zone's too. Karui's third strike is the vein's
    last (alone a miss on any strike caves it in; together every strike
    must be cleared with nobody missing). Maraketh counts every question
    of the rush (its length, seven), each answered right. Sanguar's
    question is the one just before the offer: after a rush, only the
    rush's last; together a life lost on a question then blasted away
    counts, as it does for Ritual. The Lich's ward may be any loss's, a vein's cave-in too;
    if the loss came in a rush, the first offer after the rush. "The first
    offer after" is that offer alone, a card free for the aura or not.
  - **Together:** a card is offered if anyone standing meets its condition
    and lacks it (a class aura: wearing its sigil); the streak, the
    answer times, Ritual's misses, Karui's vein and Maraketh's rush are the
    team's (a question cleared with nobody missing on its offer), Detonate,
    Slayer's runs, the last life, Sanguar's lost life and the Lich's ward
    each player's own. Azmeri Spirits counts the players seated. On the
    team's right answer everyone standing who lacks it and could find it
    keeps it. The host learns what each guest owns and their Slayer best
    from the hello (`auras`, a mask; `slayer`, a depth), and keeps them for
    a guest whose link drops.
  - Noted in the run for its end screen: the auras it gave (`auras`) and
    the aura cards missed (`aurasMissed`), as the fossils are. The QA
    desk's `game/delve-aura` shows a card the deal put there, and its
    question; `game/delve-aura-card` tries out how any aura's card looks.
  - **In Take turns:** only online Take turns at Merciless or Eternal deals
    aura cards, and only those games count for them (`countedTurns` in
    `src/lib/auraDeal.ts`). Race, Custom, Cruel and a game on one device
    (hot-seat, or a room that couldn't go online) deal none, nor does a
    deathmatch (its one card is drawn, not chosen). The card is one of the
    categories offered to the player on turn, an ordinary card, one an
    offer at most, only an aura that player lacks (a class aura only with
    its sigil), its question the room's own difficulty but forced as in
    Delve. A player at the host's screen is never dealt one: no device of
    theirs would keep it. Right, it is theirs for good (mode `turns`) and
    worn at once; missed, wrong or out of time, it is gone. The rolls are
    Delve's way (rarest tier first, each aura whose condition holds at its
    chance, the first hit the card), from the same random source of their
    own; the conditions read the player on turn's own answers in this game
    unless said:

    | Tier | Aura | When | Chance |
    |---|---|---|---|
    | Mirror | Mirror of Kalandra | any offer | 0.004242% |
    | Rare | Shadow (Assassin) | Eternal only; its question's art grey | 0.06139% |
    | Rare | Sanguar | your next offer after your right answer broke a tie at the top (1 or more) to put you first alone | 0.45% |
    | Rare | Divinity | 10 right in a row, the streak carried across counted games | 0.57% |
    | Uncommon | Breach | after 2 right answers in a row, each within 2 s | 100% |
    | Uncommon | Delirium | Eternal only; its question's picture mirrored | 0.5391% |
    | Uncommon | Chronomancer (Sorceress) | right after a right answer with under 1 s left; only with a timer | 36.42% |
    | Uncommon | Slayer (Gladiator) | your score one right answer from the target, a target of 10 or more | 4.778% |
    | Common | Runic Seals (Bound Djinn) | as your streak this game reaches exactly 3, once a streak | 30% |
    | Common | Precursor Engine | the tablets' card is on your offer; the aura sits on it and its question is a tablet | 19.94% |
    | Common | Azmeri Spirits | a game of 3 or more players | 0.7321% |

    Expedition, Herald of Ice, Ritual, Corruption, Twilight Order, Abyss,
    Acolyte of Chayula, Karui, Ezomyte, Maraketh and the Lich are Delve's
    only; Sanguar is dealt in both. Divinity's streak is carried
    by each device in a key of its own (`aura-streak`, `src/lib/auraStore.ts`
    loadAuraStreak; never synced, since a run of one device's answers
    can't be joined to another's): a right answer in a counted game adds
    one, a miss there ends it, and any other game, and Delve, leave it as
    it is. A deathmatch's answers count too, as the game's own. The host
    learns each guest's from the hello (`divine`) with what they own
    (`auras`), keeps both for a guest whose link drops, and the game's
    state carries each player's as it goes (`turnAuras`, with the card,
    what it gave and what was missed); each device keeps its own from
    there. The QA desk's `game/turns-aura` shows a card on offer, its
    forced questions, and one won worn at once.
- **The Sulphite rush.** Voltaxic Sulphite is the fuel Niko's crawler burns
  to travel down the mine. Now and then one of the ordinary cards on offer
  carries sulphite (never a find's card, a fossil's or a vein's). Taken, it
  starts a rush: the next seven questions all come from its category, one
  after another, with no offer between them and a short pause after each
  (1.4 s). Each right answer takes the run three depths down; a miss costs
  a life as usual and the rush goes on at the same depth. Its questions
  are asked under the rules and clock of ten depths deeper, as a find's
  are. It ends after its seventh question, or with nobody standing. Passed
  by, the card is gone.
  - **When:** every run finds its first sulphite card on one offer between
    depths 3 and 9, each as likely. After it the next come by entropy, as
    evasion does in Path of Exile: a hidden gauge starts at a random level
    as the first card turns up and fills by a twentieth with every depth
    played (not a depth a rush rode down); full, the next offer that can
    hold a card holds one, and the gauge keeps what it had over. So the
    second comes 11 to 20 depths played after the first, then one every
    20. None comes on the first offer after a rush.
  - **On the way:** a zone stepped into arrives as on an offer (the next
    question waits for the plunge), and a find certain on a depth the rush
    passed comes on the first offer after it. Flares and dynamite don't
    work on its questions; its category is locked out once, at the pick.
  - **Together:** the team votes for its card as for any other, and each
    of its questions is the team's: the first right answer takes everyone
    three depths down, a wrong pick strikes its option and costs that
    player a life, and nobody right leaves the team at the same depth.
  - **Tuning:** `RUSH_DEFAULTS` in `src/lib/delve.ts`. On the beta and the
    dev server the URL can tune it (`rushLength`, `rushPace`, `rushDeeper`,
    `rushStep`, `rushZone`, `rushChance`); never on the live game, where
    depth N means the same in every run.
  - What it comes to (a rough simulation, every sulphite card taken):
    runs alone end about a fifth deeper; together 0 to 12% deeper, less the
    bigger the team.
- **Alone**, you delve until your third life is gone; the depth where it went
  is your result. **Together**, the run goes on while anyone stands, and
  the depth where the last of the team perished is the team's result.
- Each run starts with the whole item pool, and alone or together it asks
  one question a depth (in a Sulphite rush, one right answer for three).
- The clock starts once the art has reached everyone answering (alone the
  player, together everyone standing; the host waits at most 3 s for it)
  and, together, once the draw has played out. Nobody sees the options
  before that.
- There's no time limit on picking a card: alone the cards wait for you,
  together the vote decides. Nobody can skip a turn by hand. After the host
  reloads, players who were cut off get a minute to come back (a vote waits
  for them meanwhile). A question one of them could still answer holds its
  clock still: once they're back (or after 20 s at most), it carries on with
  the time it had left (at least 5 s), and what was answered on it before
  the reload stands.
- A run starts from the lobby: alone in a room with one player,
  together in a room of two or more. Choosing Delve there shows its
  milestones, its rules in a few short lines (a run together's too, in a
  room online) and your deepest.
- Your lives are an engraved phial of three chambers beside your name, each
  a soft light beating like a heart (faster and weaker on the last life,
  whose light sinks to a deeper red), each moving its own way: a tide
  swaying to and fro, a swirl of two wisps, and two glows kindling in turn.
  A lost life flares and pours out of the phial's end; a survived question
  sends a wave of light through it; a life given to a teammate streams
  across into their phial.
  - Azurite Wards are crystal casings on the chambers, one each from the
    base, shimmering at rest: a ward
    crystallises on as it is mined, and bursts in blue sparks where it is
    when it takes a loss.
  - Flares and dynamite stand as small counts beside the phial.
  - The reveal says what happened in a few words: "You dug out an Azurite
    Ward. A ward in hand.", "Your ward took the hit.", "The vein caves in. You lose two lives." or, on a time-out,
    "The darkness took you." Together it says who cleared it ("Ash cleared
    it.") and what it cost whom ("The darkness took Brea and Cara."),
    leaving a single lost life to the phial.
- Every ten depths the descent enters a new zone, named after a Delve biome
  and a place of its own: lamps guttering in the Mines (0 to 9), glowing
  cracks and heat shimmer in Magma Fissure (10; over its last depths the
  magma cools, its glow dimming to a dull dark red and its flow slowing to
  a stop as Frozen Hollow arrives), rime feathering in from the walls, a
  cold mist low over the floor and pale light from above in Frozen Hollow
  (20), faint bioluminescence breathing in the damp, mycelial threads and a
  spore haze in Fungal Caverns (30), dusty gold shafts in
  Vaal Outpost (40), coiling violet eddies in Abyssal Depths (50), stone
  trunks in drifting mist in Petrified Forest (60), billowing vapour in
  Sulphur Vents (70), far cold lights in Abyssal City (80) and white-hot
  fire in Primeval Ruins (90). Each has its own light, smoke (four
  neighbouring hues that mix as they drift, as on the start page), embers
  (their colour and how many, all moving one way of the zone's own: dust
  drifting down and a rare lamp spark in the Mines, embers rising fast on
  the heat, snow drifting down, spores hanging in slow curls, motes settling,
  motes spiralling into the eddies, stone dust falling, puffs rising in
  gusts, cold motes drifting, strong sparks flying up) and glints. Depth 0 is
  already the Mines; the surface is the start page. From 100 the descent
  goes on for ever, each new zone one of twelve archetypes, moods with a
  vibe of their own (a drowned temple: pale shafts and fog in cold teal
  light; an ember forge: fire and lamps in slate smoke; a void bloom, a
  frozen abyss, a sulphur marsh, a lantern necropolis, a sunken garden, a
  blood eclipse, a glacial pyre, an ashen reliquary, a starfall abyss, a
  witchfire grove), each with one or two effects clearly there but quiet,
  a palette in a colour scheme (a base hue with its neighbours and a
  contrasting accent), and embers of its own; dealt out so none comes
  twice in a row and no two in a row share an effect (nor the first with
  the Primeval Ruins), generated from a
  seed of its own, the same for everyone, and named from its archetype's
  names ("The Drowned Nave", "Ashen Reliquary"), none twice in the first
  fifty from 100, never the same twice in a row.
- Each zone hands over to the next over five depths, from its 6th depth
  to the next zone's 1st: the next zone creeps in over the zone's last
  depths, eased, never a straight ramp, and the largest step of the
  handover by far (at least twice any before it) is the one into the next
  zone, as its title card names it at its first depth, so each zone reads
  as a place of its own. From its 1st depth to its 6th the new zone shows
  alone.
  - Its embers take the next zone's colour one by one: one in ten of
    them at its 7th depth, half at its 9th, two in three at its 10th, the
    last third at the next zone's 1st.
  - From its 7th depth the next zone's light, smoke and features creep in
    while its own recede (a sixth at its 8th, a third at its 9th, half way
    at its 10th, the other half at the next zone's 1st), each feature
    coming and going its own way (the lamps kindle one by one, magma cracks
    open from hairlines and cool, frost grows in from the walls, fire rises
    from below).
- The deeper, the darker, never the other way. The dark is one smooth fade
  from the edges, corners darkest, and closes in a little with every depth.
  The scene's light is set so its average brightness only ever falls with
  depth through the zones, however bright a zone's fire or gold; past them
  it may lift a little as the endgame's places come in, never by more than
  8% a depth. It is estimated for each depth from what the backdrop draws,
  with a measured correction table.
- Each new depth sinks the scene a little further as its cards are dealt
  (not a run's first depth, after a reload, or the same depth dealt again,
  as after a miss):
  for 1.9 s the walls, smoke and dust drift up past you, quick to start and
  slow to settle, the embers streak up, and the dark draws in and lets go.
  Into a new zone (its first depth) it plunges much further, 5 screens,
  for as long as the zone's sound rings (7 s), its speed following the
  sound: it drops hard with the first blow, eases off as the sound dies
  down, is carried down again by its second swell and glides to rest as it
  fades. The scene takes the step into the new zone over the first blow
  and as the sound dies down (about 2.3 s, rather than the usual second).
  Meanwhile the stage stands empty and the header keeps the depth before,
  while the zone's title card names it (below); the new depth and its
  cards come in as the plunge lands, at one moment for the whole team.
  Nothing is picked before then, and a vote cast sooner neither opens its
  window nor closes the vote; the room bots look the cards over, vote and
  pick only once they are dealt. It is skipped in the still mode (the
  wait for the cards is not).
- As a question's clock runs out the dark draws the light in and dims the
  scene (never the panels or text), lifting at the reveal or when a flare
  burns. The ambience, a hearth fire, sinks with the depth, over a slow
  rumble. Each zone, and from depth 100 each kind of place, lays a bed of
  its own under it and keeps as much of the fire as suits it; the beds
  cross-fade as the scene turns, in step with its light (half way at a
  zone's last depth, the rest into the next zone). Leaving a
  run, or rejoining deep down, fades straight to the scene it's going to
  (the surface, say) instead of passing through every zone.
- A new zone is named by a title card in the plunge into it, timed to the
  zone's sound: letterbox bars close in with the first blow (over the
  header's old depth) and the scene behind darkens a little; as the sound
  dies down, the place shows (the scene takes on the new zone, the largest
  change of its handover, as the sound falls, done before the name locks),
  the zone's sigil draws itself in a worn seal and a meta line
  ("Depth 10 • Zone II", or "• Deeper than ever" alone past your best)
  tracks out between rules ending in Sol and Luna; the name's letters
  gather, a soft tick as each lands, and lock on the sound's second swell
  with a whoosh, a thump and a chime, lighting the scene behind them, a
  divider struck out under them. A subtitle follows ("Magma Fissure • The
  rock is split, and it burns"), then up to three things new in the zone,
  each in a small engraved seal (a find's item, a number, or an
  alchemist's sign: "Dynamite Cache", "6 Options", "Mirrored art"). It
  holds, then leaves as its place has it, before the cards are dealt, the
  bars opening as control comes back. On large windows it is scaled up
  with the rest of the page, its bars as tall as the header they cover.
  Other players' pointers fade out while it is up and come back as the
  cards are dealt; your own isn't sent meanwhile. Each zone, and each kind of place
  past 100, moves after its look:
  - fire (Magma Fissure, Primeval Ruins in blue, forges, reliquaries)
    rises out of the divider's opened fissure white-hot, embers rising and
    heat shimmering in its glow, and burns away left to right;
  - ice (Frozen Hollow, frozen abysses, glacial pyres) condenses from
    above, glinting, under falling snow, and shatters on jagged seams;
  - spores (Fungal Caverns, sunken gardens, witchfire groves) drift in from
    a scatter in no order, breathing, and are exhaled into motes;
  - the void (Abyssal Depths, void blooms, blood eclipses) pulls the glyphs
    together out of a spiral, ghosts in split colours closing in, and
    draws them into its turning seal;
  - light (Vaal Outpost, Abyssal City's lanterns, necropolises, starfalls,
    drowned temples' rippling tide) lights each letter like a lamp, a shaft
    of light crossing the name as it locks, and puts them out in turn;
  - fumes (Sulphur Vents, sulphur marshes; the Petrified Forest's stone,
    which crumbles) lift the letters out of a fog of the zone's colour and
    carry them off.

  In the still mode it fades in whole, holds and fades
  out; a screen that saw the run move on late gets the same, sooner, and a
  reload mid-plunge none (a screen reader is told where the run has come
  either way, and the scene's embers still take the zone's colour). The
  run's opening (the Mines) has no card: its start line, the header, the
  start sound and the light wave mark it, and on a screen that saw the run
  start a screen reader is told "The Mines." Alone, the first depth past
  your best says "Deeper than ever" on the line over the depth banner,
  lettered like the card's meta line in the depth's colour: its letters
  spread out of a blur as the stage comes in, between two short rules,
  with a short sting and a few glints, and a screen reader is told "Deeper
  than ever: depth N, past your best of M." On a zone's first depth the
  card says it instead, and the line still shows once the cards are dealt,
  quietly (in the still mode it comes in with the
  stage). The header
  names the zone beside the depth, both in its colour (on a second line on
  phones).
- A run ends as a fall, not a victory. Alone, the end screen says "Perished"
  (or "Deeper than ever"), with your depth, where your lives went and your
  best. Together it says "The descent ends", with the team's depth and the
  zone it reached, the whole team in the rune circle, and each player's
  lives lost, given and brought back ("Lost 2 lives, gave 1 life,
  was brought back once"). The warmth dies out of the rune circle and ash
  settles, to a slowed toll and an ember crackling out.
- Every Delve end screen shows the set's progress ("6 of 25"), leading
  to the codex's Delve page, with the fossil the run gave or the fossil
  card it missed (`recap.ts` setProgress, `delve.ts` missedFossils). And
  when the run
  lifts the runs chart's usual depth (its median, once the chart drew one
  before this run), one line says so ("Your usual is now 12."); a usual
  that holds or drops is never mentioned.
- The share button copies (on a phone, shares) "I reached depth N in Delve.
  Can you beat me? poe2.quest/?delve"; together, any player of the run
  shares the team's depth: "We reached depth N in Delve together. Can you
  beat us? poe2.quest/?delve". Someone watching has no share button.
  Opening that link goes straight into a run alone (a newcomer's under the
  name made for them, see Multiplayer); a browser with no name saved finds
  Delve chosen in the lobby it opens. A game being resumed is never replaced.
- Your deepest run alone and together are kept in this browser (lobby, end
  screen and Codex, with your last runs). A run resumed by a build with
  other rules still shows, but never counts as a best.
- On a phone, eight or ten answers fit on the screen: names in two
  columns, pictures four to a row (ten: five to a row).

## Difficulty

The host chooses.

| | Options | Wrong answers | Extras |
|---|---|---|---|
| Cruel | 4 | Same kind where the category has enough (all rings, all bows, all Strength gems…) | 40% of questions are "find the art": you get a name and pick one of the pictures |
| Merciless (default) | 6 | Same kind where the category has enough, half of them look-alike names, one made up | In race, the art burns into view bit by bit |
| Eternal | 8 | Same kind where the category has enough, all look-alike names, two of them made up | In race, the art burns into view more slowly; "find the art" pictures are shown in grayscale; each picture has a 30% chance of being mirrored left to right (the answer and any picked picture are marked *Mirrored* at the reveal) |

The presets only unveil the art in race mode, where answering from part of the
art can beat the others to it. On your own turn nobody is racing you, so the
unveil would just be a wait.

**Custom** opens an editor where the host sets each knob. The first time,
it starts as the preset that was picked (as it plays in the chosen mode);
after that it keeps its own settings. Everyone else sees the custom rules described under the difficulty, in
the same words the presets use.

| Knob | Steps | Past Eternal |
|---|---|---|
| Options | 4, 6, 8, 10 (the tenth is answered with 0, and its badge says 0) | 10 |
| Look-alike names | None, Half, All | |
| Made-up names | None, 1, 2, 3 (at most half the options: each copies a real name on screen) | 3 |
| Find the art (share of questions) | Never, Some (40%), Half, Always | |
| Unveil (the art burns into view, in both modes) | Off, Fast (patches the size of a 5×5 grid's cells), Slow (7×7), Slowest (9×9, 80% of the timer) | Slowest |
| Grayscale | Off, Find the art (its pictures), All art (the art to name too) | All art |
| Mirrored art | Never, Some (30%), Half, Always | Half, Always |
| Category lockout (turns) | None, 2, 3, 4, 5 | 5 |

In a deathmatch on Custom or Eternal, each knob that makes questions harder
goes one step up, into the steps past Eternal (an unveil that is off stays off). The host's browser remembers the last
custom setup.

Look-alike names form a cluster, and the answer's place in it is random: the
name that looks most (or least) like the others is no more likely to be right
than any other.

Twins, items whose art only a detail tells apart (Call and Whisper of the
Brotherhood; Berek's Grip, Pass and Respite; the three Guiding Palms;
Uhtred's three gems; Zarokh's two), only meet in a question once every wrong
answer is a look-alike name (Eternal, or Custom with All); before that a
question shows at most one of a set, picked at random when the answer is none
of them (`TWINS` in `src/lib/game.ts`). The Guiding Palms differ only in
colour, so they never meet where the art is in grayscale. Today's unique
leaves twins be: they may meet in it, as they could from its first day.
New items are checked for twins by `tests/twins.test.ts`: it lists every
pair in a group whose art looks very alike (the look-alike table, so rebuild
it when items come in) or whose names share a word, until each is a set in
`TWINS` or marked as looked at and told apart.

## Codex

**Codex:** a page (from the start page's corner, or at
`poe2.quest/#codex`) listing every item you have seen, with your accuracy per
item, category, item group, question type and difficulty, your nemeses (lowest
accuracy, at least 2 answers), mix-ups (what you picked for what), made-up
names you fell for, streaks and answer times. Every question revealed on your
screen counts as seen; only your own answers count toward accuracy (your turn,
or your guess in a race; a turn that runs out of time is wrong). The turns
of players at the host's screen are theirs, not the host's: they count for
nobody. In an old hot-seat game, answers only count when one person plays
alone. Today's unique on the start
page counts as seen, but its answer doesn't count toward accuracy; its practice
questions find nothing and count only toward a Practice accuracy of their own
(endless as they are, they'd otherwise fill the codex without a game).
Undiscovered items show as
dark silhouettes, and the codex can't be opened while in a room. It is kept in this
browser's localStorage only (`src/lib/codex.ts`).

The start menu's Codex entry says how far it has come: "Uniques
discovered: 462 of 540. Deepest delve: 12." (on a phone, in its half of the
pair, a line each: "Uniques: 462 of 540.", "Deepest delve: 12."; before
anything is met, what the Codex is for; `src/lib/startMenu.ts`,
`codexLine`). It doesn't count a release's new items: a third number made
the line too busy.

The Codex has two tabs: **Collection** (the above) and **Delve**, built
from the same parts. Alone and together are kept apart and never summed:
the kind you played most leads (on a tie, the one that got deeper). Delve
shows that kind's deepest in the rune circle with the zone it reached,
beside the other's deepest, your runs (alone and together), your usual depth (the
median, after 3 runs) and the lives you lost, with the wards that saved one
counted over the same runs; your last run in one row (where each life went
and what took it, and together what you gave and were given); after 3
runs, what kills you (kinds of item, by lives lost) and your deadliest
items, from all your answers; where you fall (lives lost in each zone that
5 runs reached); a Together panel (usual depth and lives lost together,
times you perished and were brought back, lives you gave); finds and wards
(veins and caches taken and what they gave, questions blasted away, lives
warded, flares burnt), one panel alone and one together; the zones reached,
each with the depth it starts at and the day you first got there, the
zones ahead as empty seals at their depths (past five, the middle ones on
request, then all of them as seals at a glance, the one pointed at or
tapped read out under them); and a run log (the latest ten rows, all on
request; runs under other rules listed apart). Zones you haven't reached
are never named, and "Begin the descent" starts a run alone. Only runs
under the current rules count, judged by the rules each run was played
under. A run alone is recorded as you fall. A run together is the team's:
recorded once it is over, at the team's depth, with your own part in it,
so perishing and being brought back records nothing. A run you leave before
its end is recorded at the depth it was on: listed, but never a best or a
depth a run ended at; if it goes on after a rejoin, its end replaces it,
and an end, once recorded, never changes. Records or a codex this build
can't read are never written over: a newer build's are left alone, damaged
ones kept aside. An item's page also shows its Delve answers. The runs are
kept in this browser too (`src/lib/delveRecord.ts`).

Under the last run, **Fossils** (`src/components/codex/DelveFossils.svelte`):
a line on what they are (collectibles a Delve card turns up now and then,
nothing in a run, one a run at most), then the set of 25, commons first, with "N of 25":
five across on a phone, as many as fit beside the tooltip on a wider
screen. One found shows its art, the rest stand as silhouettes (the rare
ones' cells edged in gold). The cells touch, their spacing inside them, so
the mouse passing over the grid never falls between two: the cell it rests
on shows until it enters another, as does one clicked or tapped (a tap
only, never a drag or a scroll). The tooltip shows it as the game's would,
in Fontin: its name, a rare one's mark, and when and at what depth it was
found (and whether together), in a space that never changes height. The
latest found shows until one is chosen. Erasing the codex erases the
fossils too (they are part of what it collected); a device paired for sync
brings back what it holds.

## Achievements

**Achievements:** the Codex's third tab. 36 of them, few and chosen: each
marks a moment worth telling or a goal worth chasing. Four groups of nine, laid
out in even rows. Each group opens with a very easy one, so a new player soon
finds out there are achievements at all, and has one to laugh at and one that
takes real mastery:
- **Knowledge:** 25 different items answered right, 25 and 100 right in a
  row on your own turns (races and runs together neither add nor break a
  streak), 5 and 20 in a row each within 2 seconds, every item of a category
  both named and found, every item in the game answered right, an item
  answered right after getting it wrong 3 times in a row (Sweet Revenge),
  and a secret one.
- **Versus** (online, against others, to 5 points or more, someone else
  still there at the end): a first win, a deathmatch won on the answers, a
  win after a rival led by 4, a win to 10 without a wrong answer, a race to
  10 taking every question against rivals who guessed, race questions taken
  before a quarter of their veiled art burned in, 5 wins in a row, a loss
  after leading the winner by 4 (Hubris), and a secret one.
- **Delve:** depths 10, 50 and 100 alone, depth 40 without losing a life, 10
  depths on the last life past depth 30, a ward shattering in place of the
  last life, three wards, three flares and three sticks of dynamite carried
  at once in a run alone, a Dynamite Cache's blast destroying your own
  dynamite (Chain Reaction), and a secret one.
- **Together** (Delve with others): the team's depth 10, two lives given in
  one run, a depth cleared after every teammate struck, the team's depth 30
  and 60 with nobody ever perishing, the last one standing going 10 depths
  clean, depth 75 standing, being brought back three times in one run (Dead
  Weight), and a secret one.

Each is an engraved seal struck in a metal by how hard it is, the alchemist's
way from lead (the very easy ones) through copper and silver to gold, and
bearing an alchemical sign: the tiers of one idea share a sign, and no other
two do. Now and then light passes over an earned seal in its metal's way: a
slow faint gleam on lead, a quick white flash on silver, a warm sweep on gold
that leaves a spark on its rim. The top of the page counts them by metal.
Where the codex or the Delve records keep what it needs, the page shows how
far along you are, and games played before achievements existed count (that
first time quietly: the start page gives one notice). Moments are earned as
they happen, from the state every player's screen has: a depth reached, a ward
on the last life, a team falling together. A game against others is followed
as it goes (the biggest lead a rival had over you and you over them, rivals
who guessed, veiled questions taken) and judged once at its end, also when
that end first comes in after a reload; the host stamps each game with its
start (`startedAt`), so its own answers can be told apart in the codex; wins
in a row are kept beside the list, and a game walked away from while losing
(leaving it, or closing the page, behind a rival still there) counts as lost
once another one starts; a reload back into it, being removed or the room
closing never does. A new achievement is announced with a notice bearing its
seal, a moment after it is earned. Once earned it stays earned. Kept in this
browser (`src/lib/achievements.ts`); erasing the codex erases them.

**Class sigils:** the first achievement unlocks the sigil of one PoE2 class,
and every third after it another (`SIGIL_EVERY`; the twelfth with the 34th),
the one the player picks (all twelve, those not in the game yet too), on the
achievements page or in the settings; a notice after the achievement says
there's one to unlock.
One unlocked is worn on their avatar behind their initial, for everyone in the
room to see (it comes with their join). Unlocked stays unlocked, also when the
codex is erased; then achievements earned afresh unlock more only once
they're worth more sigils than are unlocked already. Kept in this browser (`src/lib/sigils.ts`).

**Player auras:** an aura found is owned for good, with when it was found
(and where, a mode and a depth, when that's known); one owned can be worn,
and everyone in the room sees it burn round the player's avatar (it comes
with their join and changes in the lobby, as a sigil does; mid-game the one
worn as it began stays, but for one the game itself gives, worn at once). The class auras are found only while their
class's sigil is worn (Chronomancer with the Sorceress, Slayer with the
Gladiator, Shadow with the Assassin, Acolyte of Chayula with the Monk, the
Lich with the Witch;
`findableWith` in `src/lib/auraKinds.ts`), but once owned show with any
sigil, as the others do; `shownAura` there decides what is shown, for
everything sent and drawn. Erasing the codex keeps them, as it keeps the sigils. Paired
devices take in each other's, every aura either owns at the earlier find and
the one put on latest worn, and the passkey backup keeps them with the rest.
Auras a build doesn't know (a newer one's) are kept through all of it, and
worn count as none. Kept in this browser (`src/lib/auraStore.ts`).

## Multiplayer

- **Online (peer-to-peer):** the host creates a room and shares the 6-character
  code or invite link. Browsers connect directly over WebRTC
  ([PeerJS](https://peerjs.com/)). The host's browser runs the game and
  everyone else sees the same state live. Only the free PeerJS cloud is used,
  to introduce the players to each other.
  - **Names:** a browser with no name gets one made for it on its first
    load in the game's manner, a quality and a calling ("Runed Emissary")
    or, one time in twelve, a single word ("Cairnkeeper",
    `src/lib/madeName.ts`), saved as its name, so a newcomer is never asked
    for one: New game, a join by code and an open room go straight on. The
    start page greets it with "Welcome," and, until the first game, the
    quill and "Choose your own name" at rest (beside the name; on touch the
    name starts a line of its own after the comma). Once a game has been started here
    (`src/lib/started.ts`) the greeting is anyone's: "Welcome back,", the
    quill on hover.
    Sync never sends a made name, and a name chosen on a paired device
    replaces it. A room that turns a made name away as taken (two
    newcomers drew the same one) is joined again at once under another
    made name, once, without a word (`remakeName`).
  - An invite link (`?room=CODE`) carries only the room's code. Opened
    with no name saved (one let go, or `?first` on the beta) or a made one,
    the start page shows it with the choice made: "Join <host>'s room" with a name field, and the room as the
    lobby will show it (its code, the host's chip, theirs filling in as they
    type; a made name stands in the field, selected, to keep with one tap
    on Join or type over). Whose room it is, how many are in and whether it can be joined
    (locked, full, playing, gone, another version) the room says itself:
    the screen asks it on opening, as the room list asks public rooms
    (`probeRoom`, answered by `ProbeDesk` in `src/lib/probeDesk.ts`), so
    no link can name a host it doesn't have. Asking connects to the host,
    as the room list does (see `docs/fair-play.md`, Privacy).
    Anyone with a name of their own joins straight away; if the room is gone or
    full they stay on the start page with the code in Join a room.
  - **Players at the host's screen:** in a Turns lobby the host can add
    players by name under the party (Add a player at your screen). They
    play at the host's screen, on their own turns (the host's screen acts
    for them then, under their name), so two or more at one device can play
    with others online, or alone together without anyone joining. They're
    guests: no codex, records or achievements of their own, and their turns
    count for nobody. Race and Delve set them aside (they need a device
    each, or are played alone or as a team online), and Turns brings them
    back, so looking at another mode loses nobody. Removing one takes one
    click (there's no device to bar). See `Player.local` and `aside` in
    `src/lib/game.ts`.
  - **No connection:** a room that can't go online (no connection to the
    matchmaking server after 20 seconds of trying, or a page that can't seal
    pictures) opens anyway, on this device only: nobody can join, players at
    the screen are added in its lobby, and a reload picks it up there
    (`hostHere` in `src/lib/session.svelte.ts`). Until then a network that
    drops for a moment is tried again (`openAgain`), and a slow one is
    waited for. A page back from the background (switching apps to share
    the code) gets its 20 seconds afresh, and a join its 30 (`nudge`,
    `backFromAway`); a page that stays hidden still gives up. A reopened
    room whose server never answers a try in 20 seconds isn't reopened,
    and stays saved for a refresh.
  - Players who refresh or drop out rejoin automatically. Outside Delve, the
    host can skip the turn of a player who is disconnected. Opening the same room in a
    second tab moves your seat there, and the first tab lets it go.
  - If the host refreshes, the room reopens with the same code and players
    reconnect.
  - Anyone who joins a game that has already started watches as a
    **spectator** (up to 8) and gets a seat when the host starts the next
    game. This works with the code for any room that isn't locked; public
    rooms that are in a game also show a **Watch** button under Open rooms.
  - A spectator can choose **Just watch** to keep watching instead of
    taking a seat when the next game starts (and **Play next game** to
    change their mind). A guest in the lobby can give up their seat the same
    way, and **Take a seat** again. The choice holds through reconnects.
  - **Who's ready:** in the lobby, a player's chip carries a mark, where the
    host has their banner, when they aren't simply there
    (`src/components/StandingMark.svelte`): a closed eye when their game
    isn't on their screen (another tab, a minimised window, or the screen
    off, for more than a couple of seconds; another app's window over the
    browser doesn't count, as the page can't tell), a crescent moon when there's been no sign of
    them for two minutes (untouched, on screen or behind another tab), signal bars with two lit when their game answers the host's
    pings slowly (a smoothed round trip over 800 ms, or none for 7 s), and
    unlit bars when they're offline, all in the same muted grey. Away, idle
    and offline names dim, and idle and offline avatars grey as an offline
    player's does in the game (away can be a look at another tab). Beside Begin the host sees "All 4 exiles here and ready" with
    a tick, or who the game would begin without and why ("3 of 4 ready; Kai
    is away"; never themselves); a guest waiting on an away or idle host is
    told so. Coming back to the game counts as a sign of life, and the room
    hears of each change at once (away once its grace is over). Each device tells
    the host its own presence as it changes, once the host has welcomed it
    (a host on another version wouldn't know the message), and the host tells the room
    (`src/lib/presence.ts`).
  - **Live pointers:** in the lobby, in turns mode and Delve together, and
    on the screen that ends a game (any mode), everyone sees the other players' mouse pointers move over the room, in their colour and
    with their name; a tap on a phone shows where it landed, as the
    pointer pressed, for a moment. Every pointer, your own included, is the same engraved dart
    (one point of the rune circle's compass star, `src/lib/pointerArt.ts`):
    yours in old gold, or in your colour once you have a seat in an online
    room (the lobby included), shown as the system cursor so it never lags (`src/lib/ownCursor.ts`).
    It has its states, the others' included: over anything that can be
    clicked, a demon's clawed hand pointing, seen a little from the side;
    while the button is held, the dart sinks a little, lit a little, its
    hatched side struck solid, and the hand pushes its finger into the page; on
    something disabled (another player's answers and cards), dull lead with
    a saltire. Another's pointer is the hand whenever their own cursor is:
    each player's screen sends that with the pointer. A still pointer dims;
    it's hidden only once its player leaves the page. Text fields get an
    engraved I-beam. With Windows' high contrast on, the system's own
    cursors come back. Text fields don't offer autofill, and a right click
    brings no browser menu (but in a text field or on a link), since both
    show the system's cursor; a long press on the room code or the sync code
    still brings a phone's Copy (`src/lib/noMenu.ts`). Scrolling with the middle
    button (Windows and Linux, where browsers do it) is the game's own
    (`src/lib/autoscroll.ts`), so it can wear the look: a seal where it
    began, with the ways left to go, and a dart pointing the way it scrolls.
    Spectators see them but don't show their own. A pointer is sent as a
    spot on the element under it (`data-cursor`: an answer, a category
    card, a scoreboard row, the art, the button that moves on, a setting,
    the room code, the header's buttons, the line under a question, the
    winner's circle; about sixty in all), so it lands on the same thing on
    every screen, a phone's included, and with the elements round that
    one (a setting's button, its row, the panel), so a screen without the
    first (a guest has no host's buttons, a phone lays things out its own
    way) puts it on the next it has. Counterparts share a name: the host's
    Begin row and a guest's wait for it are both `start`, the timer is
    `timer` wherever a layout puts it. Between elements a pointer goes
    beside the nearest one; near none, on the game as a whole, measured
    down it by screen heights so it holds still as cards are dealt. A click is always seen:
    the press goes out even when it's over before the next update, and a
    pointer whose element goes with the click (a card picked) stays where
    it was a moment. While a new zone's title card is up, nobody's pointer
    shows or is sent (the room bots' included); they come back as its
    cards are dealt. Never in a race, nor while
    deathmatch duelists answer, where it would give answers away. See
    `src/lib/cursors.ts`.
  - The room code stays in the header during the game, unless the host
    hid it for streaming.
  - After a game, the host can **Play again** (same settings, starts right
    away, spectators included) or **Change settings** (back to the lobby).
    The end screen's ranking carries the lobby's away and idle marks too,
    and a guest or spectator waiting on an away or idle host is told so
    ("You play in the next game once Kai starts it; they seem to be away.").
  - Very strict networks (some corporate or mobile networks) can block
    WebRTC. Then everyone can still play at the host's screen.
- **Open rooms:** a host can set their room to **Public**, which lists it
  under "Open rooms" on the start page. A first-time host's room starts
  public; after that the room starts the way the host left the last one,
  but always on Delve, the recommended way to play. A room whose host has
  gone from the end screen (idle there, or away from it for a minute) or
  from the lobby (no sign of them for ten minutes) is left off the list
  until they're back, since only they can start the next game; it keeps
  its listing number meanwhile, and its
  invite link still says whose room it is (`src/lib/presence.ts`
  goneFromEnd, goneFromLobby).
  Without a server there's no central list, so a public room claims the
  lowest free numbered listing ID on the matchmaking service
  (`…-pub-1`, `…-pub-2`, …), and the start page checks those numbers in
  batches of 10, stopping after a batch with no rooms. Batches past number
  30 are spaced out to avoid throttling, and rooms above number 10
  periodically move down into freed-up numbers so gaps can't hide them.
  See `src/lib/rooms.ts`.
- **Hot-seat** has no entry of its own any more: a room's host adds the
  players at their screen. A hot-seat game saved before that, or a Delve run
  started from a shared link, still plays on one device as before.

The host picks the mode in two cards, each with an engraved emblem: Delve,
the recommended way to play, on the wider card first, and Versus. A box
under the cards says what the chosen one is, its notch sliding to point up
at it. Versus brings its settings: first its mode, take turns or race, on a
switch like the room's Private / Public (the box then describes the one
picked), then the difficulty, the target score and an optional time limit
per question (off / 8 / 16 / 32 / 64 s). Versus's card goes back to the
mode the host last played, a Delve game between or not, in the next room
too (saved with the room's settings, `src/lib/prefs.ts`, in the field older
builds read as the mode; a hot-seat room takes turns).

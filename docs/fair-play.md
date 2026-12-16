# Fair play, safety and privacy

There's no server, so **the host's browser runs the game and has the
answers**. The host could always cheat in their own room: play public games
with that in mind. Guests, on the other hand, are treated as untrusted:

- **No answers on the guest's device.** Guests receive a redacted copy of
  the game state. Before the reveal it has no answer, no item ids behind the
  options, and no list of used items. Options are referred to by position
  only.
- **No image files to look up.** Guests never load an item's image file
  during a question. The host sends a lightly altered copy of the art
  (re-scaled, shifted, noised, re-encoded) straight over the connection. On
  veiled difficulties the altered picture goes out whole as the question
  starts, with which patch each of its pixels falls in, and burns into view
  as the host uncovers its patches. Cutting and sending every patch as a
  picture of its own held the host's page up as each question began, so a
  guest who digs into the page can now see a veiled picture before it has
  burned in.
- **Seats can't be taken over.** Each browser has a secret token that only
  its host ever sees; the IDs other players see are random public IDs.
  Rejoining needs the token and keeps your original name. The token is
  different for every room (derived from the browser's secret and the room
  code), so a host never learns a token that works in someone else's room.
- **Everything guests send is checked.** Every message is validated against
  the few actions a guest may take: pick a category, answer, continue, and
  in Delve together vote for a card or give a teammate a life (and where
  their pointer is). Guests
  are rate-limited to about 10 messages per second (their pointer has a
  budget of its own, about 40 a second, so moving it never uses up the one
  for playing; what goes past it waits rather than being lost; and the
  host keeps it out of the game state and passes it on in batches, twenty
  a second, and for a click a frame after the last at the soonest, whose
  sending holds back while a link is busy with pictures), and the raw data they
  send is capped in size and volume, and checked for lengths that can't be
  real, before it is decoded (so it can't be used to fill the host's memory
  or freeze its tab). A connection that doesn't introduce itself
  within a few seconds, or goes over those limits, is disconnected. One that
  sends anything a real client never sends (a malformed message, or one big
  enough to need splitting) is disconnected and refused for the rest of the
  session.
- **Connection and join limits.** The number of connections a room accepts is
  capped. Connections that haven't introduced themselves yet have a few
  slots of their own, so they never crowd out players and spectators. Each
  is dropped after a few seconds, one peer can't hold more than two, and
  when the slots are full the oldest one makes way (but only after it has
  had a few seconds to say hello). New people can join a full lobby's worth
  at once, then one every few seconds (an occasional attempt that's turned
  down, e.g. for a taken name, doesn't count; a stream of them does);
  anyone held back tries again by themselves a few seconds later. No one can leave and rejoin in a
  loop, since every join is announced to the whole room.
- **Bots.** Answers that arrive faster than a human could react (less than
  about 200 ms after the art reached that player, and in Delve its clock)
  don't count; the player is told so and can answer again.
- **Race fairness.** The host's own answers are delayed by a typical guest's
  one-way network latency, measured with pings. Pings carry random numbers,
  so a guest can't answer them early to look closer than it is.
- **Delve fairness.** The art goes first to every player standing who
  answers (alone the player, together the whole team), before anyone
  watching, and the clock starts once the host's queue to each of them is
  empty (plus half the slowest round trip), waiting at most 3 s. Together,
  the clock also waits for the draw on the cards to play out (about 2 s),
  so it costs no answer time. A guest on a link slow enough to need more
  than 3 s for the pictures loses the rest, and the host's own art is
  instant. Together, where the first right answer clears the depth and
  takes the find, the host's own answers are delayed as in a race. Nobody
  can skip a turn in Delve, the host included.
- **Host tools.** The host can:
  - lock the room so no one new can join or watch (people already in the
    room can still get back in, e.g. after a refresh)
  - ask another question in the same category if a question's art couldn't
    be loaded (in Delve, only before its clock starts; art that won't load
    is asked again by itself up to 4 times, then the question waits, with
    nothing lost, until the host asks another or the browser is back
    online)
  - kick anyone, in the lobby or mid-game; the kicked player's token and
    connection are then blocked for the rest of the session. Kicking someone
    who is still in the room also bars their name (and look-alikes of it)
    for anyone new; removing an offline player doesn't
  - skip the turn of a player who is still connected but hasn't picked a
    category (or, without a timer, answered) for 30 seconds (not in Delve,
    which has no turns to skip: alone the cards wait for the player,
    together the vote decides, and a question runs out by its clock)
  - hide the room code on screen for streaming
- **Names.** Invisible and direction-flipping characters and "zalgo" text
  are removed. Names that pose as the host or look like another player's
  (e.g. using Cyrillic letters or `0` for `o`) are rejected.
- **Public room list.** Entries come from strangers, so each one is
  validated. The list and the scan are capped, and a room answers only a
  limited number of listing probes at a time.
- **Content Security Policy.** The page may only run its own scripts and
  connect to itself and the matchmaking server.
- **Room codes** are 6 characters (about a billion combinations).

**Privacy:** guests connect directly to the host (WebRTC), also briefly
on opening an invite link to a room that doesn't answer over the
matchmaking server, so the host and guests can see each other's IP address
(unless the connection runs through a TURN relay). The open rooms list
asks rooms through the matchmaking server alone and connects to none.
Guests never connect to each other. The
privacy policy says so; the game itself doesn't show a notice.

**Visit counts** (GoatCounter, `src/lib/count.ts`) are sent from the live
game's own page only. To keep a browser out of them (the owner's, without a
fixed IP to exclude in GoatCounter), open `poe2.quest/#toggle-goatcounter`;
open it again to count it again. It works typed after the address of a page
already open too, says which way it went, and keeps the choice in
localStorage (`poe2trivia-shared.noCount`, `src/lib/countOptOut.ts`, the
flag the privacy page's switch sets too). GoatCounter's own count.js isn't
used, so this is the game's version of its toggle. A browser sending Global
Privacy Control is counted like any other from 2026-11-25, about 10:30 UTC
(#462, the owner's call); before, it never was. From that day the counts
and the item tally take in the browsers that send it (Brave by default), so
a trend across the day compares two groups of browsers.
A browser whose blocker keeps GoatCounter's address from the page (EasyPrivacy
blocks all of `goatcounter.com` from another site) sends its counts through a
Worker of their own instead (`src/lib/countRelay.ts`; README, "Counts round a
blocker"), and a visit that went that way sends `visit/blocked`: visits less
`visit/blocked` are what GoatCounter got straight. That needs the Worker
deployed with its secret `GOATCOUNTER_KEY`; until then, those browsers go
uncounted, as before.
Game events count each time (`ns`, no session): `play/<mode>`,
`size/<mode>-<n>p`, `screen/<mode>` (some at the host's screen) and
`end/<mode>` from the device running the game (`-online`/`-hotseat` until
October 2026), Delve's depth range, Delve's fossils from the device running
the game (`fossil/seen`, a fossil card dealt, once an offer; `fossil/common`
and `fossil/rare`, one taken, once a right answer however many took one;
`fossil/missed`, a fossil card's question missed; `fossil/passed`, a fossil
card passed up for a find on the same offer) and `fossil/complete` from the
device whose player just found the last of the 25, the auras of Delve and of
online Take turns at Merciless or Eternal from the device running the game (`aura/seen`, an aura card dealt, once an offer;
`aura/won`, one won, once a right answer however many took it, never which;
`aura/missed`, an aura card's question missed), `share/delve` (Share run tapped), the
Daily's answers, links opened, joins, failures (`error/script`, with where
it came from when the build's tables can tell, `error/script/<module>:<function>`
(`src/lib/errorWhere.ts`, `whereMaps.ts`), and
`error/chunk`, a part that didn't load, among them)
and `sync/paired`. Each device that shows a game, a guest's and a watcher's
too, sends `frames2/<device>/<bucket>[/<moment>]` once a game
(`countGameFrames`, `src/lib/stutter.ts`): its gaps between animation frames
measured only while the game is under way (not the lobby or the results) and
the page is seen; the device as `desktop-chrome` (any Chromium browser on a
computer), `desktop-other`, `ios` (iPhone and iPad) or `android`; `smooth`,
`some` or `many` by the share of the game's time in frames over 40 ms
(1% and 5%; time, not frames, so a 240 Hz screen reads as a 60 Hz one does);
and for one that stuttered, `begin` (the game's first 3 seconds, from the
state change that started it), `deal`, `question` or `reveal`, where most of
it fell. A computer whose browser draws the game without the GPU sends
`frames2/<device>/software` instead, nothing more: whether it does is all
that is kept of the check (`src/lib/gpuCheck.ts`), never the renderer's
name, nor what Firefox answered of video and WebGPU. It goes as the game
is decided or left, or as the page is left, or
on a phone as it's hidden (not again for the same game if it's seen once
more; a computer's game switched away from is counted when it ends, as a
whole); a game seen for
less than 20 seconds sends nothing. The first game a page counts goes once
more as `frames2/<device>/visit/smooth` or `…/visit/stuttered/<moment>`
(`stutter.ts` VISIT; the moment from 16 November 2026, a page from before
sends `…/visit/stuttered` alone, read as a stuttered visit at no moment),
sent as a step is, so once a visitor in eight hours,
and only from a page arrived at (not one reloaded or come back to):
nothing tells whose a game is, and one slow device's run of games would
otherwise read as many players stuttering. Until 1 November 2026 it was
`frames/…`, by frames over 50 ms and with no `begin`; the stats page reads
only `frames2/`, so the two never mix. Visits count
once a person in eight hours, and so do the steps (`countReach`, each once a
page load): `reach/page` on every counted load, what the others are set
against; `reach/lobby`, `reach/played`, `reach/finished` from each seated
device (not one watching), a game started without a lobby entering it too;
`reach/games-2|5` and `reach/time-2m|10m|30m` (active time) within one page
load; `reach/codex`, `reach/achievements`; the start page's
`reach/create` (New game tapped), `reach/host` (a room asked for under a
name that passed), `reach/room` (its lobby, online or on this device),
`reach/solo` (a run alone begun, `session.startDelve`), `reach/daily` and
`reach/practice` (one answered), `reach/identify` (a run begun from the
Daily's IDENTIFY MORE, a `reach/solo` too); and `new/…` for each of these and
`new/lobby|played|finished|games-2|games-5` on a load whose visit had no save (or one begun
within eight hours), with `new/acted` (its first press of a control, no
`reach/` twin) and `load/ready-2s|5s|10s|later` (how long the page took to
become usable: mounted, a frame drawn with its fonts loaded), and
`new/saved` as that save gets its first item (a game's or Today's unique's),
what a cohort is set against. A Daily answer from any other load sends
`daily/back`. With a
visit, read from the codex with its paired devices' copies when the page is idle
(so it speaks for the player, not the device):
`visit/new` or `visit/back-1d|7d|30d|later` (nothing within eight hours of
the last play, GoatCounter's visit being still open), `cohort/<ISO week of
first play>` beside a `visit/back-…` only (from 2026-10-28; before, a page
reopened within those eight hours sent it too) and `visit/app`. A link's
`?ref=` tag goes as the visit's campaign. Counts go out one at a time, 0.6 s
apart after a random wait: GoatCounter turns away more than four a second
from one address. `new/acted`, `new/create` and `new/host` wait at the
queue's head, behind the visit, so a newcomer who leaves at the portal is
still counted as the page is left.

**Item tally** (`src/lib/itemTally.ts`, the signal Worker's `POST /tally`):
not GoatCounter, but behind the same gates (the live page, not opted out;
Global Privacy Control alone doesn't stop it, as it doesn't stop the visitor counts). Every answer a player gives goes, in every
mode, practice and the Daily: the item, name or art, right or wrong (a
time-out, a ward's save and a blast they set off count as wrong; a
teammate's blast isn't theirs), the rules it was asked under (the mode, and
the preset or Delve's depth band, a find's by the depth its rules come
from) and whether the codex had met the item before (practice never
touches the codex, so its answers count as not known to be first); sent at a game's end,
as the page is hidden or left, and every 40 answers, a failed batch tried
twice more. A player who gave no answer (watching, a race lost before
guessing, a teammate clearing it first) counts nothing. The Worker keeps
sums per item only, under a version number that changes when what the game
deals changes, taking only the versions and items the game has
(`signal/itemIds.json`); each batch carries a random id it keeps a day, so
a batch sent again after a lost answer counts once. It is there to find the items hardly anyone recognises, so
they can be kept out of Delve's first depths; `npm run item-tally` lists
them, each against what its rules would expect.

**Reading them:** `stats.html` (Analytics, `src/statsPage`), with the
owner's read-only GoatCounter API key, which stays in that browser until
"Forget the key on this browser" at the foot of the page (the day
counting began and every tab's kept reads go with it). GoatCounter
labels every hour it kept with the account zone's offset as it is when
asked, so `api.ts` puts each back on the zone's clock (`zone.ts` onClock,
the night the clocks go back adding its doubled 02:00 up): a summer day
read in winter keeps its own hours, and Today's unique, asked by UTC
days, is moved there hour by hour (`model.ts` utcPerDay). A read is kept
in localStorage and shared between tabs: a second tab (the board beside
a laptop's) finds the first one's fresh read and asks GoatCounter
nothing, waits for a read of its period another tab has under way rather
than read it too (`analytics.reading`), and shows another tab's newer read
of its period as it lands. A
period read for the first time shows its counts as soon as the hits are
in, about 1.5 s, with "Reading…" where the lists of who came, on what and
from where are still on the way (`read.ts` orReading); a read kept by an
older build (another `READ_V`) is read again. Its Items view (`#items`)
reads the item tally from the matchmaking server instead, as the view opens
and on Read again, with no period (the tally keeps no dates), and lists the
items most missed against their rules first (or, with its Order, the least
missed first), ranked as `npm run item-tally`
ranks them (`src/lib/itemTallyRank.ts`): each item against all answers
under the same rules in one pool, first meetings and repeats together, as
a first meeting here may still be an item a player knows well from Path of
Exile 2; "First meetings only" narrows it to those. Whether the tally holds
enough answers to act on is checked once a day (`tally-ready.yml`, README,
"Item tally readiness").

Its overview answers "how is it going?" and keeps to what's worth a
glance, with room around it: four figures for the period (visits, games
and Today's unique's players a day on average, over the whole days, and
Came back, the share of visits told new or back that came back to a
save, `insights.ts` backShare), today's visits, games and answers
against a usual day by the same hour (the last 28 whole days' average up
to then, `model.ts` usualByNow, so a game that grows isn't busier than
usual every day; each with what the last update added), how busy each
day was against its average line, what happened, when they come, where
they are and what they play; the rest is in the views behind it. A line
above it all speaks only when something's wrong: joining failing well
above the usual rate, today's or the period's (`insights.ts` troubleOf),
and, where the period before was counted in full, the game breaking more
than before (its scripts' errors, or pages missing a part that didn't
load, for as many visits) or a kind of device stuttering more, weighed by
its visits' first games once those are counted on 3 of the period before's
days and a third of them, from more than one device's visits (3 a day),
and until then by its games, taken as resting on as many fewer as each
player plays (`insights.ts` healthOf, stutterBy); each opens Joining or Stutter. "What happened"
reads out the days far busier than usual (the median of the days within
two weeks of it) and the site behind each, and the sites and countries
that brought far more or fewer than the period before, beyond how they
all moved; countries over whole days alone, the period's up to yesterday
against as many days before, as GoatCounter keeps them by the day.

Nothing is said that chance could have made. A change against the period
before is coloured only beyond chance (`Delta.svelte`): two counts each
taken as chance's (`insights.ts` countsApart, the joining line's too),
games weighed as several to a player (gamesSpread), a share by how many
it's of and never while fewer than three people apart
(rateBeyondChance). A list read for its most extreme allows for how many
it tests at once (`model.ts` zFor): What happened's movers and spikes,
Today's unique's hardest and easiest items, the busiest hour, Groups'
standouts and the health line's six. The days before counting began (the
first day anything was counted, `model.ts` firstCounted) weren't quiet,
they weren't counted: a period starts at the first whole day counted
instead (`model.ts` countedSpan; that first day began partway through),
the longest period offered named "Since <day>" while counting hasn't
gone on that long, and nothing is compared with a period before that
wasn't counted whole (`read.ts` COMPARE: no changes, no grey line). Each
share counted only from a later day (visits told new or back, page
loads, the counts below from 29 Oct) is read from that day and compared
only where the period before was counted from its first. When they come
is by weekday and hour once there are four weeks to average each over,
before that every day's hours together. Each view keeps how it's counted
folded away below it (`How.svelte`). Each update keeps what it brought in
(`changes.ts`): the visitors, games and answers added, and the countries
and systems the new visitors came from and on, lit on the overview.

The monitor button in the top bar (`#board`) shows the overview full
screen for a monitor of its own, kept awake, the pointer hidden while
still, updating by itself; its type is sized from the screen's height
and the overview takes its big-monitor layout at any width, so the whole
board fits a 1080p screen and a 1280 x 800 laptop. Leaving full screen
leaves it, so does Back, and so does Escape where full screen doesn't
take the key (an iPhone, or full screen refused), unless it puts a
chart's note away. On a big monitor (1440p, 4K) and on a monitor on its side
(portrait, 900px wide and 1500px tall or more) each view fits one
screen, its type sized from it, a chart giving up what runs past it or
taking what's left (`fitChart.svelte.ts`). Visitors runs past on
purpose, about 1.4 screens in its three columns (two on its side): a
first visit's steps and the lists don't fit at the page's type without
leaving something out, so its chart isn't fitted.

Visitors (`#visitors`) opens with the visits, then who comes back and how
long after, by the week they first played too (for every 100 whose save
began that week, `new/saved`, once a week has been counted from its
Monday; the week still going in grey, so far). Then how far a visit gets (a game entered, started, finished, two
and five in one page load) with every visit's start-page steps (New
game, a room asked for, the room open, a run alone, Today's unique, a
practice question, Identify more), a first visit's own steps with how
soon its page was ready (`load/ready-…`), how long it stays and what
else it opens, each a share of page loads (`reach/page`) from the day
those were first counted; and the countries, the referrers with the
tagged links (`?ref=`) beside them (a site's subdomains as one), and
what they play on, with the installed app's share. Today's unique (`#daily`) has the share of its players who came
back to a save (`daily/back`), Games (`#games`) each mode's change and
the share of Delve's runs shared (`share/delve`); these and the
start-page steps and load times are read from 29 Oct (`model.ts`
STARTS_FROM), when they were first counted. Games once counted online
and hot-seat apart (`play/race-online`) read as their mode (`model.ts`
currentName). Stutter (`#stutter`) has the share of games that stuttered
a day on each kind of device, small charts on one axis with the period's
share dashed across, so a deploy that made things worse on one shows as a
jump there (a day resting on fewer than 5 games hollow, and out of the
axis), and each device's period against the period before, with the moment
most stuttered, the share of visits whose first game stuttered, and the games drawn in software, counted apart. `#groups` (Groups) opens on what stands out between groups,
each a sentence and only beyond what chance makes of groups so small
(`slices.ts` apartFrom), and sets the visits from a country, or on a system or
a kind of device, against everyone in a table, each row saying what it
counts: who played a game at all (guests too), the games they start,
Today's unique, joins and failures, and their games by mode. A mode
alone shows its own figures (games, played to the end, players a game)
and where it's played most for its visits, a bar a country; picked with
a group (`#groups/place/Germany/mode/delve`), the group's games of it
against everyone's. Delve, either way, shows how deep its runs go: where
half end, the deepest, and the share that got each ten depths deep, a
group's against everyone's (`slices.ts` depthsIn, `DelveDepths.svelte`);
a country and a device never together, as GoatCounter
counts the two apart. Every country, system and mode name across the
views opens its group. GoatCounter keeps no visit with its
events, but breaks any set of paths down by country and by system, so
each thing people do is read once for each, only while that view is
open, and kept half an hour; Delve's depths, two calls for each ten
depths, only once a group is picked with Delve. On the dev server and the beta,
`stats.html?demo` fills every view with made-up numbers
(`src/statsPage/demo.ts`), no key needed, to look at the layout with;
the query adds the states a real site gets into (`demo.ts`
demoStateOf): `since=<day>` (counting began partway through it, `since`
alone 20 days back), `compare=0`, `incomplete`, `first` (a first load,
nothing marked new) and `alert` (the line above the overview).


Not defended against: a determined player recognising item art with
their own tools, and a cheating host.

## Legal pages

`impressum.html` (legal notice, § 5 DDG) and `datenschutz.html` (privacy
policy, GDPR) are plain static pages, built as extra Vite entry points and
linked from every screen. Update them whenever the site starts using a new
third-party service.

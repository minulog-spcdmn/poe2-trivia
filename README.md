# PoE2.Quest • Unique Item Trivia

**Play at [poe2.quest](https://poe2.quest/)** · made by zoe_arcana · [support the project](https://paypal.me/minuW)

A multiplayer Path of Exile 2 trivia game: name the unique item or lineage gem
from its art. It runs entirely in the browser and is hosted as a static site on
GitHub Pages. No game server needed; two small Cloudflare Workers help players
meet and hand out relay logins (see "Matchmaking server" and "Relay").

[![The project map: your PC, GitHub, the player’s browser, the services it reaches and the jobs that watch the live site, with every connection between them](docs/project-map.svg)](docs/project-map.svg)

## How to play

- **Turns:** on your turn, pick one of three categories and name the item from
  its art (or, on some questions, pick the right art for a name). The first player to
  the host's target score wins once the round is finished; a tie at the top
  goes to a sudden-death **deathmatch**.
- **Race** (online only): everyone gets the same question at once. The first
  right answer scores +1; a wrong one costs −1.
- **Delve** (alone or together): no settings, the same rules for everyone. Each
  question cleared goes one depth deeper, every depth a little harder, with
  three lives, finds that give items (wards, flares, dynamite), fossils to
  collect (25 of PoE2's, one a run at most, drawn from those you lack when a
  fossil card's question is answered right) and a new zone
  every ten depths. How deep can you go?
- **Difficulty:** Cruel (4 options), Merciless (6, the default), Eternal (8),
  or Custom, where the host sets each knob.
- **Codex and achievements:** every item you have seen, your accuracy, your
  Delve runs and fossils, and 36 achievements, kept in this browser.
- **Sync:** pair your devices in the settings (Sync, under You): a computer
  shows a QR code, and a phone opens straight to its camera to scan it
  (from the game itself, which an iPhone's home-screen game needs), or the
  code is typed in. Whenever two of
  them are on the site at once they keep the codex, Delve runs, fossils, achievements,
  sigils, auras and the daily answers the same. Progress only goes up: what each
  device counted is kept apart on the others and added up, never counted
  twice. A device already synced that scans a new one's code brings it into
  the group (`src/lib/sync/`).
- **Backup:** Keep it safe (in the settings under Sync, at the codex’s foot,
  or once, after a game, when 30 uniques are in the codex) makes a passkey,
  and from then on the progress is kept with it: Safari’s week without a
  visit or clearing the browser’s data can’t lose it, and Bring it back
  (in the settings, or on an empty codex) brings it to any browser that has
  the passkey (“Keeping progress”, below).
- **Settings:** volume and ambience, effects, the room code hidden for
  streaming, your name, your avatar's colour and class sigil, and the keys: 1 to 0 answer, Enter or Space goes on,
  D detonates, M mutes, Esc opens the settings, each one rebindable. Keys are
  read by their place on the keyboard, so the number row answers on any
  layout. In a room the header's gear (or Esc) opens them over the game,
  all but the name, colour and sigil, which stay as the game began (a colour
  picked meanwhile comes with the next one).

The full rules are in [docs/gameplay.md](docs/gameplay.md).

## Multiplayer

- **Online:** the host creates a room and shares its 6-character code or
  invite link. Browsers connect directly over WebRTC
  ([PeerJS](https://peerjs.com/)); the host's browser runs the game, and the
  free PeerJS cloud only introduces the players to each other (players it
  turns away meet on the game's own server instead). Rooms can be
  listed publicly under "Open rooms". Very strict networks can block WebRTC;
  a room that can't go online opens on the host's device only.
- **At one screen:** in a Turns lobby the host adds players by name, who
  play their turns at the host's screen, with others online or alone
  together. Race and Delve set them aside until Turns is picked again.

## Fair play and privacy

The host's browser runs the game and has the answers, so a host could always
cheat in their own room. Guests are treated as untrusted: they never receive
the answer or an item's image file before the reveal, everything they send is
validated and rate-limited, and answers faster than a human could react don't
count. Players connect directly to the host, so the host and guests can see
each other's IP address. Details in [docs/fair-play.md](docs/fair-play.md).

Paired devices meet the same way, under a name made from their sync code
(a hash: the matchmaking server never sees the code or the progress), and
each proves it has the code before anything is sent. A pairing link is only
taken once the player says yes to it, as a link can come from anyone.

`impressum.html` (legal notice) and `datenschutz.html` (privacy policy) are
plain static pages; update them whenever the site starts using a new
third-party service.

The visitor counts' opt-out is one flag in the browser
(`src/lib/countOptOut.ts`, shared by every channel) that `src/lib/count.ts`
checks before every count, and the item
tally (`src/lib/itemTally.ts`) before every batch. The privacy
page's switch sets it (`src/legal/countToggle.ts`), and so does opening
poe2.quest/#toggle-goatcounter. An iPhone's home-screen app keeps storage
apart from Safari's, so there, and only there, the privacy link in a room
opens over the game (`src/lib/legalSheet.svelte.ts`).

To see what a post or a stream brings in, tag the link you share:
poe2.quest/?ref=reddit-oct (letters, digits, `-` and `_`, up to 40; `?rf=`
works too, as one posted link spelled it). The tag is counted as the visit's
campaign and taken out of the address, and Analytics lists the tagged links
with the sites people came from.

## Development

The map at the top shows the whole project on one page, for a first look at
how its parts fit together: [docs/project-map.svg](docs/project-map.svg) (a PNG
copy beside it).

```sh
npm install
npm run dev        # local dev server (its own rooms)
npm run dev:live   # local dev server in the live rooms
npm run qa         # local dev server, the QA desk opened in Chrome
npm test           # tests
npm run check      # svelte/type checks
npm run build      # production build in dist/
npm run screens    # screenshots at the design sizes in screens/ (sizes: src/qa/sizes.ts)
npm run sweep      # the QA sweep: every scene, seat and size, shot and checked (docs/qa.md)
```

Stack: Svelte 5, TypeScript, Vite, PeerJS, WebGL2 and WebAudio. The dev server
plays in a channel of its own (`src/lib/channel.ts`), so a tab on localhost
never meets the live game, and keeps its own storage.

More in [docs/development.md](docs/development.md) (sound, visual effects,
item data, the beta's build), [docs/dev-tools.md](docs/dev-tools.md) (the
test and tuning pages) and [docs/iphone.md](docs/iphone.md) (testing on the
owner's iPhone, driven from the PC).

### Refreshing item data

Item names and tooltips are scraped from [poe2db.tw](https://poe2db.tw/), the
art and flavour text are taken from the game's own files (`docs/development.md`),
and all of it is committed, so the game doesn't depend
on poe2db being up. After a refresh, rebuild what depends on the art:

```sh
node scripts/game-files.mjs --flavour        # the game's flavour text, game-source/flavour.json (needs the game installed)
node scripts/game-files.mjs --tooltips       # the game's tooltip wording, game-source/tooltips.json (needs the game installed)
npm run fetch-data                           # src/data/items.json, itemStats.json, art-source/items/
.venv-art/bin/python scripts/game-art.py     # the game's own pictures in art-source/items/ (needs the game installed)
.venv-art/bin/python scripts/upscale-art.py  # upscaled copies in public/items/ (venv setup in its header)
npm run looks                                # look-alike table, src/data/looks.json (needs ffmpeg)
.venv-art/bin/python scripts/daily-art.py    # items too thin for Today's unique, src/data/dailyArt.json
npm run bake-icons                           # category card emblems (needs Chromium and ffmpeg)
npm run deal                                 # Today's unique for the year ahead, src/data/dailies.json (last)
```

Today's unique asks each day from its row in `src/data/dailies.json`, one
day a line from the first day to a year past the last deal, so a refresh
never changes a day already played. `npm run deal` keeps every row before
the cutoff as the live site has them (a week ahead, or a week from tomorrow
in the last three hours of a UTC day: `cutoffDay` in `src/lib/daily.ts`,
and an hour more than the deploy's check, `MARGIN_MS`) and
deals the rest again from the item data as it is, so new items reach the
days to come. Each day is dealt from the answers of the days before it: an
answer isn't asked again until as many days have gone by as three quarters
of the items the daily may ask (`repeatGap`, about ten months), nor its
twins (`TWINS`, the same picture turned or recoloured). A new release's
items (`RELEASES`, `src/lib/releases.ts`) have a week of their own: seven
days that each ask one of them, from the first day the refresh that brings
them can deal (`dealFrom`: tomorrow, or the day after once it is past 22:00
UTC, as the deal keeps an hour more than the deploy's check). After it, a
day is one of theirs twice as often as their share of the items would make
it, fading to as often as any other item's by the end of their first month,
the other days none (`newShare`). The games lean to them harder: at first,
in each category, as much likelier as makes half its answers theirs (as
near as a few of them can come, at most 12 times as likely), back to as
likely over the three weeks after their first (`newBoost`, `newStrength`).
Delve leans its own way (`delveLean`): as hard for each player's first three
days from their own first run since the items came, whenever that is, then
to twice their share as the games' lean eases, and not at all once it is
over. Most players come once, for a few runs, some only after playing the
release's first week in the game; the few who come back learn the items in
about three days of play, and a lean to items they know would set bests
deeper than they'll go again. When that first run was is kept in the
player's Delve records (`since`, `src/lib/delveRecord.ts`), synced with
their other devices; in a run together, the host's says.
Wrong options lean to them too, but less (the look-alikes, a few names
closest to the answer's, only a little), so in the first weeks a name
nobody knows is likelier than another to be the answer.
A tab open since
before such a deal went live loads again once its day has turned: out of
sight, as it comes back into sight, or in place of an answer to the old
question, never in a room or a
game (`src/lib/staleRows.ts`, against the rows the build puts beside the
page as `dailies.json`). The live
site's rows are those of the newest github-pages deployment that went up
(`scripts/live-dailies.mjs`, through the GitHub CLI; `origin/main`'s when
that can't be reached). Run it last, after
`fakes.json` and `dailyArt.json` are up to date. `tests/dailies.test.ts`
holds it to that:

- The rows from the cutoff on must be what a deal from the current data and
  code gives, so a forgotten deal, or a change to how the daily deals, fails
  until `npm run deal` is run.
- No answer from the cutoff on may come back within `repeatGap` days.
- No row before the cutoff may differ from the live site's. A merge that
  slipped past its cutoff fails the deploy, and the site stays as it was:
  run `npm run deal` on `main`, which puts those days back as the live site
  has them, and push. On a merge conflict in `dailies.json`, take either
  side and run `npm run deal`; never edit a row. The beta's tests leave
  this out, as a beta never goes live.
- Every item a row names from yesterday on must still be an item: a
  refresh that removes one a question before the cutoff names waits until
  that day has gone by.

### The dev hub

The QA desk, `qa.html`, is where to check a change: a bench for each thing
of the game's, live, in every state that matters, at any size from a phone
to 4K (`docs/qa.md`). A new test tool is a bench there, not a page.

`dev.html` links every test and tuning page with a line on what each is for:
`http://localhost:5173/dev.html` on the dev server, **poe2.quest/beta/dev.html**
on the beta. A new tool page gets a card there; `tests/devHub.test.ts` fails
until it does.

### Matchmaking server

Players meet on the free PeerJS cloud (`0.peerjs.com`), which turns away every
player in Russia (it answers them 403), so none of them could host or join.
They meet on the game's own server instead: a Worker (`signal/worker.js`)
that speaks the [PeerJS server](https://github.com/peers/peerjs-server)'s
protocol, one Durable Object holding every peer's socket in memory.

- A page looks once it goes online (hosts, joins, syncs, the open rooms list;
  a page that never does asks neither): the cloud if it answers, else ours if
  that does (`lib/peer.ts`). A no from the cloud is asked again a second
  later; a cloud slow to answer is waited for, and taken as a no only after
  15 s without a word. A peer waits 4 s at most for the look, made on the
  cloud meanwhile. Everyone the cloud answers meets there as before: nothing
  that worked before leans on ours.
- Either stands in for the other. A page whose server fails it (a peer loses
  it) looks again, so pages meet on ours while the cloud is down; a page on
  ours looks again as it makes a peer once five minutes have passed, and is
  back on the cloud once that answers it.
- A room on the cloud and its listing are on ours too, so a guest finds it on
  either. A guest on the cloud that hears the room isn't there looks for it
  on ours too, by ping alone, and goes on there where the cloud would say
  there's no such room (a cloud host only reconnecting is waited for on the
  cloud, as before), or at once if the invite link's screen, which pings
  both, heard it's on ours alone. A code no room has is told as soon as
  before.
- Russian networks are reported to stall a connection to Cloudflare once
  about 16 KB have gone over it (TLS's handshake takes about 5 of them), so
  a page on ours swaps its socket for a fresh one under the same id after
  6 KB (`keepFresh`), counting what each message adds on the way and the
  heartbeats. Cloudflare echoes every heartbeat without waking the Object,
  and a socket whose echo doesn't come within 10 s (stalled sooner) is
  swapped at once. What the page sends meanwhile waits for the fresh socket.
- The relay (below) is on Cloudflare too, so a link between two players
  there that needs it (one on a carrier's network, say) may stall the same
  way; unmeasured, and only a relay elsewhere would get round it.
- The open rooms list scans its page's server only: a page on the cloud
  doesn't list a room whose host the cloud turned away (an invite or the code
  still finds it).
- The list asks each listed room by a ping through the server and never
  connects to one. A room answers 60 pings in 10 s, which is about 140 start
  pages scanning at the list's quickest (every 20 s). So the list eases off
  (`lib/roomRefresh.ts`): a page out of sight doesn't scan; one with no sign
  of its player scans later each time (13 times in its first hour, then
  every ten minutes); and a page whose pings a room let go, or that couldn't
  reach the server, waits twice as long each time, to every 160 s, and half
  as long again after each scan that's answered. Every wait is up to a
  quarter shorter or longer by chance, so pages that opened together don't
  come back together. Past its share a room is heard on part of a page's
  scans and stays listed as last heard between them, ten minutes at most,
  where before it was connected to: several connections a second for a
  host's device to set up on a busy evening. With every page in sight and
  its player about, 97% of lists show a given room at 1,000 pages, 88% at
  2,000 and 77% at 3,000, and a new room reaches a list after as many
  seconds, on average, as a sixth of the pages scanning (simulated,
  `tests/roomRefresh.test.ts`): what the share of 60 pings in 10 s
  (`lib/probeDesk.ts`) carries, which is the number to raise for more. The
  refresh button always scans at once.
- Only the game's own pages are answered; an address (an IPv4 one, or an
  IPv6 /56) may connect 120 times a minute and hold 64 sockets; a socket's
  messages past 300 in 10 s are let go, and past 600 it's hung up on (never
  with a server error, for which PeerJS would end every game the peer
  carries); 5,000 peers at once at most. An id whose socket was lost (not
  closed by its page) is kept for it 15 s, so a host's blip doesn't hand its
  room to whoever asks next. What waits for an id nobody holds is capped at
  4 MB, and 256 KB from one address. Nothing of matchmaking is stored or
  logged; the progress players keep with a passkey is (“Keeping progress”).
- It also adds up how every item fares, to find the items hardly anyone
  recognises (`POST /tally`, the `Tally` Object): every answer a player
  gives, in every mode, practice and the Daily, goes with its item, name or
  art, right or wrong (a time-out, a ward's save and their own blast too),
  the rules it was asked under (`d1`..`d20` a Delve run alone by the depth
  band its rules came from, `g1`..`g20` together, `t-`/`r-` and the preset
  for Take turns and Race, `practice`, `daily`) and whether this device met
  the item for the first time. A page sends at a game's end, as it is
  hidden or left and every 40 answers, trying a failed batch twice more,
  counted where the visit counts are and not otherwise (`lib/itemTally.ts`,
  datenschutz.html section 7). The Object keeps sums only, no time and no
  address, at most 200,000 of them. It stays within its own share of the
  free plan's daily allowances, which the matchmaking and the passkey
  backups need too: at most 850 rows written a UTC hour (about 20,000 a
  day; past it a batch is let go, and the Worker turns the rest of the
  hour's away without waking the Object) and 1,000,000 rows read a UTC day
  in full reads of the table, which it keeps in memory once read, so a
  read while it's awake costs nothing. An address may send 30 batches a
  minute, held to that before matchmaking's limit is touched. A version
  number in each sum keeps answers apart once what the game deals changes;
  the Worker takes only versions the game has used, and only the items in
  `signal/itemIds.json` (written by `npm run fetch-data` beside items.json,
  in `signal/` so a data refresh redeploys the Worker), an unknown one let
  go of alone. Each batch carries a random id, kept a day, so one sent
  again after a lost answer counts once.
  `GET /tally` reads them (any page could, which is fine for sums);
  `npm run item-tally` and the stats page's Items view list the items most
  missed against what their rules would expect, or least missed with
  `--easiest` and the view's Order (all answers in one pool, or first
  meetings only).
- Cloudflare's free plan gives a Durable Object 100,000 requests a day, a
  socket's messages counting 20 to one (a peer on ours sends a heartbeat
  every 25 s, not PeerJS's 5), and the account 100,000 Worker requests a
  day, each socket one (peers on ours make their ids in the page, so they
  ask for none). A page on the cloud costs ours nothing unless it hosts (its
  room's id, and a public room's listing), opens an invite or joins a room
  the cloud hasn't got; a page on ours, a socket per peer, the open rooms
  list a socket per scan (as often as above: 157 an hour at its quickest, 13
  in the first hour of a page nobody touches, none out of sight). A room
  costs ours about six requests, so at the busiest day yet (569 visits,
  5 November 2026) it stays far under both. Its listing costs more where its
  host's page is on ours and many pages scan: answering its share of pings
  carries the 6 KB of `keepFresh` every two or three seconds, a fresh socket
  each time, over twenty requests a minute. With every page on ours (the
  cloud down) a day's 100,000 requests are about 640 hours of start pages
  scanning at their quickest by the Worker's count, and a half to two thirds
  of that by the Object's, which counts a scan's pings and the rooms'
  answers too. Past either, ours stops until midnight UTC: pages the cloud
  answers never needed it (their rooms' copies on ours try again, later each
  time), and only the pages the cloud turns away can't play, as before ours.
  The Worker requests are the account's, the relay's too, so the relay would
  stop with it (connections then meet without it, as below): on a free
  account of its own, ours can't touch the relay.

Cloudflare Workers Builds deploys `poe2-signal` on every push to `main` that
changes `signal/`. To set it up (once), in Cloudflare’s dashboard: Workers &
Pages, `poe2-signal`, Settings, Builds, Connect. Install the “Cloudflare
Workers and Pages” GitHub app on this repo only. Branch `main`; root
directory `signal`; build command empty; deploy command `npx --yes
wrangler@4.158.0 deploy`; preview command as it comes; build variable
`SKIP_DEPENDENCY_INSTALL=1`, not encrypted; API token: create new; build
caching off. Then in Settings, Build: Branch control, “Enable Preview
Builds” unticked; build watch paths `signal/*`. Connecting runs no build;
the next change under `signal/` is the first. It’s the Worker `poe2-signal`, at
`poe2-signal.poe2quest.workers.dev`, named in `src/lib/signalHost.ts`.

A server deploy is forced within 300 s and disconnects everyone on our server;
pages reconnect in about 2 s with the same id, and games under way don’t use
the server. A push of 20 or more commits ignores the watch paths and redeploys
it unchanged. Every build shows as Cloudflare’s check on its commit: seeing a
change to `signal/` through to live includes that check on the merge commit
going green (`gh api repos/{owner}/{repo}/commits/<sha>/check-runs`, the run
whose `app.slug` is Cloudflare’s). A cancelled one means a newer push’s build
took over (look at the newest commit on `main` that has one); only red on the
commit that built means the server didn’t update. For an emergency hand
deploy, run from `main` itself, fetched first: `git fetch origin main`, `git
worktree add --detach <dir> origin/main` (`git -C <dir> log -1` shows the
merge), then `npx --yes wrangler@4.158.0 deploy` in `<dir>/signal`.

To turn it off, empty `OWN_SIGNAL_HOST` in `src/lib/signalHost.ts` (pages
loaded since meet on the cloud alone) and delete the Worker.

To use a [PeerJS server](https://github.com/peers/peerjs-server) of your own
instead of both, build with `VITE_PEER_HOST`, `VITE_PEER_PORT`,
`VITE_PEER_PATH` and `VITE_PEER_SECURE`.

### Keeping progress

Players’ progress lives in their browser, which can lose it: Safari deletes a
site’s storage after seven days of use without a visit
([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/);
a home-screen app has its own count), and clearing the browser’s data deletes
it anywhere. Persistent storage doesn’t help there: Safari grants it only to
home-screen apps, already spared, and nowhere does it outlast clearing; it only
keeps a device short of room from letting the site’s storage go, so the game
asks for it where that asks the player nothing (not Firefox, which shows a
popup). Without an account, what outlasts both is a passkey: it lives in the
player’s password manager (iCloud Keychain, Google’s, Windows Hello), and
follows them to a new phone on the same account. `src/lib/backup/`:

- Keep it safe makes a passkey whose user id is a byte naming the channel and
  a secret of 32 random bytes, made in the page (nothing checks the passkey:
  it’s only where the secret lives). The secret makes a bucket’s name and a
  key, apart for each channel, so the beta and the dev server never write into
  the live game’s (`seal.ts`); the beta’s passkeys are offered on the live
  game too (one site), and turned away there.
- Each device puts its own progress (its codex, Delve records and practice, as
  sync passes them, and what sync takes in) gzipped and sealed with AES-GCM in
  the bucket, on the matchmaking server’s `Keep` Object (one per bucket,
  `signal/worker.js`), with the copies it holds of the player’s other devices:
  one whose browser was cleared before it was kept lives on only there. Past
  what the server keeps, the oldest of those copies are left out. 20 s after a
  change at the soonest, no sooner than 10 minutes after the last send, and as
  the page is hidden; unchanged, nothing is sent, and one that didn’t go is
  tried again 3 minutes later. (A browser only loses its storage after days
  away, so saving more often would save nothing more, and would spend the
  free plan’s requests matchmaking shares.)
- Bring it back asks for the passkey and takes every device’s in as sync takes
  another device’s (`takeCopies`, `takeIn`): only up, nothing counted twice. A
  browser brought back is a new device, its old self one of the others, which
  is why sync keeps up to 64 devices’ copies (`KEEP_DEVICES`) and sends them in
  parts any build reads.
- Each device keeps with a passkey of its own, one it made or brought back.
  A paired device without one borrows another’s through sync, and never
  swaps a passkey it has for one offered: so nothing has to agree on one,
  and every box holds everything its devices knew at their last save, the
  others’ as the copies sync brought. A device with one borrowed may still
  make its own, and keeps with that from then on. Bring it back with a
  device that has none (or one borrowed) keeps with the passkey brought
  back; with one of its own, it only takes the progress in.
- Forget with a device’s own passkey deletes its bucket and leaves a mark on
  the server in its place, so every device keeping there (one that borrowed
  it, one that brought it back) is refused: told the bucket is gone, it stops
  keeping too, and may borrow another, never that one. Forget with a borrowed
  one only stops this device: the bucket is the other device’s backup.
  Erasing the codex leaves the backup alone: sync’s erase gives the browser a
  new name, so it keeps on as a new device, and Bring it back can restore what
  was erased.
- The server has the bucket’s name, each device’s random name, what it can’t
  read, and when it came. A bucket keeps 64 entries of 512 KB at most (the one
  written longest ago goes first), and is deleted after 3 years without a
  write; a Forget’s mark, 3 years after the Forget. A bucket grows a little
  with each wipe it’s brought back after (each browser a new entry, carrying
  copies of the ones before): a few hundred KB after ten, a few MB for a
  heavy player wiped often. Requests count against the same `PER_ADDRESS` limit and the free
  plan’s allowances as matchmaking, and writes against a tighter one of their
  own (`KEEP_WRITES`, 30 a minute an address: anyone may make up a bucket, and
  this keeps a script from filling the free plan’s storage quickly): a page
  sends a few an hour while it’s played. Past them, saving waits; nothing in
  the browser is touched.
- Only the game keeps (`SYNC_HERE`); the QA desk’s scenes set how it stands and
  act the buttons out (`settings/backup`, `codex/backup`, and the in-game
  notices’ “The offer to keep it safe”).

To turn it off: revert (pages loaded since send nothing); the buckets are
deleted 3 years after their last write, or at once with the `Keep` class (a
deleting migration in `signal/wrangler.toml`).

### Relay

Two devices that can't reach each other directly (some routers, phone
carriers, venue Wi-Fi) meet through a relay: Cloudflare's TURN, free up to
1,000 GB a month. A Worker (`relay/worker.js`) hands a page a login once it
goes online (hosts, joins or syncs; the start page's room list needs none),
lasting twelve hours: a relayed connection ends with its login, so the page
renews it halfway and every connection starts with six hours at least. The
relay's key stays in the Worker. So that nobody can run up a bill with it:

- Every ten minutes the Worker reads the month's relay traffic from
  Cloudflare's analytics, and makes sure its token can still change the TURN
  key. At 500 GB it **deletes every TURN key on the account**, tried again
  every ten minutes until they're gone, which ends every login already out.
  Rooms then meet without the relay (as they would with none at all). It
  comes back once a new key is set up (step 1 and its two secrets again) in
  a new month; a new key in the same month stays off. Half the free
  allowance, because the check sees traffic up to ten minutes late and a
  burst can be large.
- Cloudflare doesn't say that deleting a key ends the relaying already under
  way; a login's end does, so whatever might go on stops within twelve hours.
- Logins go out only while that check has run in the last hour, so a token
  gone wrong stops them instead of leaving the cap unwatched.
- An address (an IPv6 one's /64) gets 60 logins a minute.

To set it up:

1. In Cloudflare's dashboard: Realtime → TURN Server → Create, which gives a
   key ID and an API token.
2. An API token for the Worker's check (My Profile → API Tokens → Create,
   custom) with Account → Account Analytics → Read and Account → Calls →
   Edit.
3. In `relay/` (not the project's root: there Wrangler sets the whole game up
   as a Worker, rewriting `package.json` and `vite.config.ts`, and puts the
   secrets on a Worker of that name): `npx wrangler login`,
   `npx wrangler deploy` (the first time it asks for the account's
   workers.dev subdomain), then `npx wrangler secret put` for
   `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` (step 1) and `ANALYTICS_TOKEN`
   (step 2), pasting each. The Worker is `poe2-trivia` (`wrangler.toml`, with
   its account ID, rate limit, KV namespace and check), at
   `poe2-trivia.poe2quest.workers.dev`.
4. Put the Worker's URL in `src/lib/relayUrl.ts` (`RELAY_URL`); the build lets
   the page reach it.

Without a login (no URL, the Worker refuses, or it doesn't answer within 3 s)
a connection gets Google's STUN only (with one, Google's beside Cloudflare's) and meets wherever a direct link gets
through; the page asks again later, and connections after that get the relay.
The QA desk and the tests never ask.

To turn it off: delete the TURN key in Cloudflare's dashboard (Realtime → TURN
Server). The Worker then hands out no logins (its check fails on the missing
key, every ten minutes, until a new one is set up), and pages play as
without a relay. Cloudflare doesn't say what becomes of the logins pages
already hold: whatever they still relay ends with them, in twelve hours at
most. Emptying `RELAY_URL` (or reverting)
only changes pages loaded after the deploy, and leaves the Worker handing
out logins to tabs already open (and to anyone sending the game's Origin):
a full rollback is reverting and deleting the key. A new key brings it back
for tabs opened since; one open all along picks it up when its login is next
renewed, within six hours.

Unlike the matchmaking server, the relay stays deployed by hand. The session
that changes it opens an issue with its PR (“Deploy the relay after #N”),
deploys it once the PR merges, from `main` itself, fetched first (`git fetch
origin main`, `git worktree add --detach <dir> origin/main`, and `git -C <dir>
log -1` shows the merge; then `npx --yes wrangler@4.158.0 deploy --config
<dir>/relay/wrangler.toml`), checks that `npx --yes wrangler@4.158.0 versions
secret list --config <dir>/relay/wrangler.toml` still lists `ANALYTICS_TOKEN`,
`TURN_KEY_API_TOKEN` and `TURN_KEY_ID` (if not, `wrangler rollback` to the
version before, which has them), checks it live as before, and closes the
issue. A session that ends first leaves the issue for the next.

Never run `wrangler deploy` in the project's root. With no config there,
wrangler sets up the whole site as a Worker named after `package.json`,
`poe2-trivia`, the relay's own name, and replaces the relay with it, its
secrets gone. It happened once (25 Nov 2026); a rollback to the relay's
version brought it back, then `wrangler triggers deploy` its schedule.

### Counts round a blocker

The visitor counts (`lib/count.ts`) go from the page to GoatCounter, and
EasyPrivacy, which uBlock Origin and Brave use, blocks all of
`goatcounter.com` from another site and every beacon to another site: a page
with a blocker would count nothing. Its counts go round it, through a Worker
of their own (`counts/worker.js`, at `poe2-counts.poe2quest.workers.dev`),
apart from the matchmaking server, so a list that names its address costs
players their counts, never their games:

- A page load's first count goes as a request that says whether it got there
  (`lib/countRelay.ts`, `arrives`; the rest go as beacons, which never say),
  and those counted meanwhile wait for its answer, 3 s at most.
- If it didn't get there, it and the load's later counts go to the Worker in
  batches, a few seconds' worth each and at once as the page is hidden or
  left, and a visit that went this way sends `visit/blocked` with it. A count
  goes round only if its own request failed.
- The Worker checks each count's shape and sends it on to GoatCounter's
  counting API with the player's address and browser string (as GoatCounter
  has them from a page that reaches it), an event counted each time under a
  session of its own, the id the page gave it (`countId`), and keeps
  nothing. An address may send 60 batches a minute.
- Nothing counts twice where it's sent twice in one session: GoatCounter
  counts a path once a session (its `memstore.go` session and the `cron/`
  stats, which count first visits only; read in its source, not tried live).
  A visit's or a step's session is the address and browser string, an
  event's its id, kept however often its batch goes again. What's left: a
  first count that got to GoatCounter though its request failed goes round
  as well, and counts twice if it's an event (a load from the site's own
  pages, a reload say, counts no visit, so its first can be one) or its two
  copies came from two addresses.
- GoatCounter's API checks a count's browser string only, where its own
  `/count` also calls one from a cloud or hosting provider's address a bot.
  So the Worker marks those itself, from the same ranges
  (`counts/botRanges.js`, made by `node scripts/bot-ranges.mjs` from the
  isbot version GoatCounter's `go.mod` names; run it again when that moves).
- If the Worker answers 404 (no key) or can't be reached (a batch turned down
  three times), the load sends its counts straight again, those that never
  left first.

To set it up:

1. At poe2quest.goatcounter.com, under its API settings, make an API key
   allowed only to record pageviews.
2. From the project's root, naming the Worker's config (so the folder it's
   run in can't matter): `npx --yes wrangler@4.158.0 deploy --config
   counts/wrangler.toml`, then `npx --yes wrangler@4.158.0 secret put
   GOATCOUNTER_KEY --config counts/wrangler.toml`, pasting the key when it
   asks (the key is the secret's value; its name stays `GOATCOUNTER_KEY`).

Without the key the Worker answers 404, and a page sends its counts straight
again (a blocked page's are lost, as before). Put the Worker live before the
pages that use it, key or none: with no Worker there, a page hears only that
the network failed, and drops what it sent round, the visit among them. It
isn't deployed by Workers Builds: the deploy in step 2 puts a change to it
live. To turn it off: delete the secret (pages go straight
again at once), or empty `COUNTS_ORIGIN` in `src/lib/counter.ts` (pages
loaded after the deploy).

## Deploying

`.github/workflows/deploy.yml` builds and deploys to GitHub Pages on every push
to `main`, served on **poe2.quest** (`public/CNAME`). Every pull request into
`main` runs two required checks first. Tests (`.github/workflows/tests.yml`)
runs the types and the tests, as the deploy does once it's merged. Redraws
(`.github/workflows/redraws.yml`) fails on something big Chrome draws again at
rest, or a moment (a deal, a pick, the pointer over a card, a name plate drawn
in) drawing more than it did ([docs/qa.md](docs/qa.md), “Redraws”).

### A deploy that stalls

Now and then GitHub never finishes taking a deployment in: the `deploy` job
waits `actions/deploy-pages`’ 10 minutes and gives up. The job then tries
once more by itself, with a deployment under a name of its own. Pages knows a
deployment by its build version, which has to be a commit, and
`actions/deploy-pages` always sends the run’s own; putting the same upload up
again under that name got nowhere on 10 Nov 2026 (five tries in an hour, none
ever started, until a new commit on `main` went up in 16 seconds). So the
`spares` job makes each run three spare commits (the deployed commit’s files
with that commit as the parent, on no branch or tag), and the second try
deploys under one through the Pages API. A run that needed it is green, 10 to
15 minutes late after a stall, with a notice saying so.

- **Both tries failed:** run the failed job again, or the whole workflow with
  *beta* empty. A run’s first three attempts each take a spare of their own
  (the fourth is back at the first), and a new run, or all of a run’s jobs
  run again, makes new ones, so no empty commit on `main` is needed.
- **Check the second try:** Run workflow with *second-try* ticked deploys
  through it alone, skipping the first. A stall can’t be brought about, so
  that run is how to know the second try still works, after a change to the
  job, say.

### Beta

A second build at **poe2.quest/beta/** is for trying a change before it goes
live. It has its own rooms, saves and invite links (`VITE_CHANNEL=beta`).

- **Put a branch on the beta:** Actions → *Deploy to GitHub Pages* → Run
  workflow (on `main`), with the branch, tag or commit SHA as *beta*. Later
  deploys of `main` keep showing it.
- **Ship it:** merge the branch into `main`. The beta stays as it is until the
  next one goes up.
- **Check it on the QA desk:** **poe2.quest/beta/qa.html**. The deploy also
  builds the code before the change (main where the branch left it) at
  `/beta/before/` (`scripts/qa-before.mjs`), so **B** (`&cmp=1`) shows it live
  beside the branch's; marking what differs takes the dev server
  (`docs/qa.md`).
- **Stack changes:** the beta shows one commit at a time. To test a change with
  the one already there, start its branch from the newest `beta` deployment.

### Undo a bad deploy

- The site: revert the change on `main`. The owner’s admin merge skips Tests
  and Redraws; it’s live in about 4 to 25 minutes (recent deploys took 2 to
  24). A revert that touches `dailies.json` may fail the deploy’s dailies
  check.
- The matchmaking server: revert on `main`, with the page change it came with,
  if any; Builds deploys the old server. In an emergency, roll back first in
  the dashboard (Workers & Pages, `poe2-signal`, Deployments), which a Durable
  Object migration between the two versions refuses, then revert at once, or
  the next build of `main` brings the bad code back. Never revert a migration:
  write a forward one.
- The relay: redeploy the old version by hand (“Relay”); in an emergency
  delete the TURN key.
- What no revert undoes: saved progress. Sync only ever moves progress up and
  passes it to every paired device (`src/lib/sync/store.ts`), and a backup
  brings back what an older build kept, so a change to what’s saved has to
  keep reading what older builds saved.

### Daily health check

`.github/workflows/daily-health.yml` runs `scripts/daily-health.mjs` twice a
day: stats.html’s own checks (`healthOf`, `troubleOf`) after midnight on
yesterday against the 7 days before, and at midday (`--last-24h`) on the 24
hours to then against the same hours of the 7 days before, cut from
GoatCounter’s hours, so a fault in the morning shows half a day sooner. A
check that fires fails the run, and GitHub emails the owner.

Each run also reports how many visits went round a blocker (`visit/blocked`,
“Counts round a blocker”) of all visits over its day and the 7 before, from
27 Nov 2026, the first whole day they could. It’s a line, never a check that
fails: at a few visits a day a test would never fire or fire falsely. It says
so at both ends, with 10 visits or more: none gone round can mean the way
round is dead, 80% or more that the page’s first count fails for everyone. A
backtest ends with the same line over all its days.

It needs the read-only GoatCounter key as the Actions secret
`GOATCOUNTER_KEY`. Switch it on with `gh secret set GOATCOUNTER_KEY` (it asks
for the value) and off by deleting it (`gh secret delete GOATCOUNTER_KEY`);
without it the run passes and says it’s off. A failed run means a check fired
(each reason is on the run’s page), the key was refused or the check itself
broke; a day GoatCounter can’t be read passes with a warning. Its checks are the page’s own, so it
mails when stats.html would warn: in a dry run over the 13 days that could be
checked (6 Nov 2026), once, on 5 Nov, when joining failures rose with the
matchmaking server’s first day. A dry run over past days: `GOATCOUNTER_KEY=...
node --experimental-strip-types scripts/daily-health.mjs --backtest 60` (add
`--last-24h` for the midday check’s).

### Live site check

Daily health can’t see a site that’s down: a day with nothing counted fires
nothing. `scripts/live-check.mjs` can, with no Claude in it; a failed run is
the alarm, and GitHub emails the owner.

- After each deploy, the deploy workflow’s `live-check` job checks that
  poe2.quest serves the `index.html` just deployed (its hashed entry scripts and styles are the
  build’s) and that every file it names answers 200. It tries for about six
  minutes while the CDN catches up, whichever try put the site up.
- Once a day, `.github/workflows/live-check.yml` checks that poe2.quest and its
  files answer 200, that its TLS certificate has at least 14 days left, and
  that the matchmaking server hands out a peer id (`/peerjs/id`), and that
  the counts Worker answers 400 to a batch that isn’t JSON sent from the
  page’s origin: up, with its key, and nothing counted. A 404 is the Worker
  without its `GOATCOUNTER_KEY`; the error says how to redeploy it. Scheduled
  runs here start hours late, so an outage is mailed within about a day. It
  stays apart from Daily health, whose failures wake the Claude responder,
  and reads neither the tally nor GoatCounter.

By hand: `node scripts/live-check.mjs daily`, or run the workflow from the
Actions tab.

### Item tally readiness

`.github/workflows/tally-ready.yml` asks once a day whether the item tally
holds enough answers to tell which items players miss far more than the
rest, for a balance change that keeps them out of Delve’s shallow depths.
`scripts/tally-ready.mjs` reads the tally and sorts every item as clearly
above a score of 1.5, clearly below or undecided (ranked as the Items view
ranks them, without the sums for ids items.json doesn’t have), which says
how settled the tally is, and lists the first 20 of Hardest first so
ranked, which says which items stand out: where most
answers miss, even an item nobody recognises can stay under 1.5, as players
guess right one time in as many as there are options. Its summary is on
each run’s page. Once at most a quarter of the items are undecided, Claude
weighs the summary on the API credit (`scripts/claude-in-ci.sh`, no tools)
and answers ready or not yet, by whether those 20 are settled; ready opens
an issue for the owner, and the check then stops until `TALLY_VERSION`
changes. Days below that floor cost nothing. The same summary by hand:
`node --experimental-strip-types scripts/tally-ready.mjs`.

### New-items watch

`.github/workflows/items-watch.yml` reads poe2db’s two list pages, the
uniques and the lineage gems, and holds them against `src/data/items.json`
(`scripts/items-watch.mjs`, no Claude): items new with the game’s art, which
a refresh can take; items GGG has announced, which a refresh can’t take
until the patch is out (poe2db lists them with the announcement’s picture),
whether new or already in the game; and items gone from poe2db. When what it
finds differs from the last issue it opened, it opens an issue for the
owner, or updates the open one; when the lists and the game agree again, it
closes it. The refresh stays the owner’s to start. It runs once a day,
every 6 hours from December 4 to 14 and every hour from December 10 to 14,
around PoE2 1.0’s launch, and stops after December 31. Both read the list
pages through `scripts/poe2db-lists.mjs`, and the watch reads a few item
pages too, as the refresh does. When poe2db’s layout changes, which breaks
`npm run fetch-data` too (or a page moves, or poe2db turns the runner
away), nobody is mailed: Claude, on the API credit (`scripts/claude-in-ci.sh`),
mends the reading, at most once a day, and it lands as a pull request with
auto-merge; what Claude can’t mend becomes an issue for the owner. Claude
reads pages anyone at poe2db can write, so it holds no GitHub credentials:
another job, on its own machine, takes only its changes to the reading and
its tests and opens the pull request (the workflow’s header says how). By
hand: `node scripts/items-watch.mjs report.md`.

### Search engines

What crawlers read, none of it shown to a player whose browser runs the game:
`public/robots.txt` (everything allowed, and where the sitemap is),
`public/sitemap.xml` (the game’s page; the beta, the stats and the legal pages
are noindex), and in `index.html` a JSON-LD block (the site’s name, the one
Google shows above a result, and the game) and a `<noscript>` describing the
game, the only text in the page for a crawler that doesn’t run it. The item
count in them is `{{items}}` in `index.html`, filled in from
`src/data/items.json` by the build (`itemCount.ts`), so a data refresh needs
no edit; the other numbers (achievements, room size, lives) are typed in, and
`tests/indexCounts.test.ts` fails when the game’s change.

`.github/workflows/indexnow.yml` tells the engines that take IndexNow (Bing,
and so DuckDuckGo, Yahoo and Ecosia; Yandex, Seznam, Naver, Yep, Amazon) when
a deploy of `main` changed `index.html` or the sitemap since the last one that
went through, so they read the page again within days. No account: the key is
public by design, proved by the file of its name in `public/`. Google takes no
part; it reads the sitemap from `robots.txt`. A ping IndexNow refuses fails
the run, and GitHub emails the owner; its own trouble only warns. By hand: run
the workflow from the Actions tab.

---

Fan project. Not affiliated with Grinding Gear Games. Item data from poe2db.tw,
item art from the game's files; Path of Exile is a trademark of Grinding Gear
Games.

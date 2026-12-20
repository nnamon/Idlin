# Changelog

## 0.4.0 (2026-12-20)

Orchard Lock was developed under the name **Idlin 3.0**. This final
archival release preserves the game at [3561e623](https://github.com/nnamon/Idlin/commit/3561e623).
The release commit updates only the README and changelog.

[Download the 1× broadcast (WebM, 17:53, 720p)](https://github.com/nnamon/Idlin/releases/download/v0.4.0/main-3561e623.webm) ·
[View the stills](https://github.com/nnamon/Idlin/tree/media/showcase/orchard)

### Simulation

- Heroes hunt independently across six regions, dodge attacks, collect loot
  and return to the city to recover and forge gear (#1531, #1535).
- Hits push heroes back against terrain boundaries. Late in each stay,
  packs pursue stragglers and strike the shield (#1555, #1557, #1561).

### Chat and server

- Run `docker compose up orchard` after installing dependencies. The local
  broadcast prints a private account switcher link. Chatters can choose
  skills and hunting risk for their own heroes.

### Live viewer

- Ground warnings follow the terrain perspective. The Warden, drakes and
  Widow have new brushwork, and debris stays visible over large enemies
  (#1554, #1559, #1566, #1568).
- The recording follows 15 heroes through a full circuit. The Reaper
  close-up comes from a separate 100-hero run (#1570).

## 0.3.0 (2026-12-10)

The landing has a new look: a day palette, the walking city, the citizens
redrawn in the gear they wear, and the monsters redrawn as four animals. The
city's hull is twice as long in the sim, and worn gear now counts in fights.

### Simulation

- The first city's hull grows from 13 by 6 to 26 by 8, the second's from 15
  by 6 to 30 by 8 (#840, decision 0072). Nothing walks on or is laid on the
  ground the drawn city covers, the ramp comes down east, south or west, and
  landings keep 25 tiles beyond the yard on every side.
- A citizen's weapon, coat and charm count in every hit: damage, crit,
  armour and resists (#818).
- Fights are quicker: monster blows are cut to two fifths and melee blows
  are faster (#794, decision 0065).
- Deckhand strikes the monster that stands on its way home instead of
  stopping at it (#860). Packs are no longer laid where the way home crosses
  the black's band at the sighting.
- A full deck goes down the ramp three lanes at a time instead of single file
  (#867).
- Raid crates are taken only from the hold door, and never past a citizen
  standing in it (#803).
- Snapshot version 28. Saves from versions 22 to 27 are refused because the
  city changed size. Snapshot text is now byte-stable through a restore
  (#857).

### Live viewer

- The landing is painted in the day palette picked on #834: meadow colours,
  a warm key light with cast shadows, the black as a violet haze, and the
  horde as a band that walks in from the edge and never backs out (#839,
  decision 0071).
- The walking city replaces the parked hull: a plated hull with the near side
  cut away into rooms, houses, the lantern tower, the engine house with three
  stacks, the crane, and six or eight legs that plant with cracks and dust
  (#841). Citizens always draw in front of the city.
- Citizens are the stocky fighter picked on #848, dressed from what the sim
  says they wear: head from Arms, body from the coat, weapon from family and
  base, rarity on the weapon, a haul sack on the back, and each family's carry
  and blow in eight facings (#853).
- Monsters are four animals: the spider swarm, the hound, the horned brute
  and the elite hound (#854).
- Name plates stay near their figures and glide instead of jumping (#844).
- At most five paths leave the yard, ridges carry rocks at their high points,
  and the cairn is a stack of slabs (#828).

### Tooling

- `--kit mixed` starts crowd-15 dressed at hour 1, 10 and 100 (#852).
- The art bible (`docs/art.md`) is rewritten for the new look.

### Still missing

- Name tags overlap aboard and in fights (#874), and a citizen behind a big
  monster can't be seen (#876).
- The sim still puts citizens on all eight deck rows; the viewer squeezes them
  onto the open front of the deck until #842.
- Transit and lift-off are still drawn by the older renderer.
- The shield; the siege still ends at a stand-in break (#608).

## 0.2.0 (2026-12-09)

The live landing is now drawn in direction C. Citizens keep a stash, and get
home ahead of the black when fights run long. Everything merged since 0.1.0 is
here; the commit log has the detail.

### Simulation

- The bank is replaced by the stash, the kits and the rack (#821, slice.md
  3.6). Banked items wait unopened (64 at most) and are opened when the citizen
  can act aboard. What isn't worn goes to a 12-slot stash, one of three resist
  kits or the rack of uniques; a full stash scraps the lowest of the 12 and the
  new item for salvage.
- Chat's gear commands now do something: `!stash`, `!wear`, `!lock`, `!unlock`
  and `!scrap`. A refused command changes nothing and costs no token.
- Citizens get home ahead of the black when fights run long (#831, decision
  0069). From the sighting a walk keeps off ground the citizen couldn't leave
  in time, Deckhand steps off the black before it dodges or strikes, and a new
  `way_drop` sensor lets it walk to a drop only while its margin covers the
  trip there and back. The long home-ahead sweep misses no landing; one pocket
  whose only way out the sighting takes is open as #830.
- Snapshot version 27. Banks from versions 22 to 26 are read as before and
  opened once restored. Snapshots and viewer messages leave out empty bank
  places, which takes a snapshot on city 2's medium landing at 150 awake from
  1,087 KB to 858 KB.

### Live viewer

- The landing, from the reveal through the march, is drawn in direction C
  (#824, closing #753): the round-3 ground with banks, paths and the country
  past the map's edge, the city on its legs, citizens and monsters as painted
  figures in their poses, the black and the horde, drop markers, winch lines,
  numbers, name plates, den letters and the corners. It draws through a WebGL 2
  batcher with a Canvas 2D fallback.
- Transit and lift-off are still drawn by the older renderer. Open follow-ups
  from the landing's look pass are in #828.
- Name plates sit beside their own figures, and the corners and plates are set
  in IBM Plex Sans Medium (SIL OFL, licence beside the font).

### Tooling

- The capture tool takes `--no-names` and `--bench`.

### Docs

- The roadmap's table of what exists, and the den clock docs, were brought
  up to date (#816, #823).

### Still missing

- Worn gear does nothing in a fight yet (#818).
- The shield; the siege still ends at a stand-in break (#608).
- The live landing's open items in #828: lettering, ground and scenery, and
  the figures and horde.
- A real chat adapter, the bench, the uniques' own rules (they drop but
  do nothing special yet), and the city's growth into its second size.

## 0.1.0 (2026-12-09)

The first release of the current codebase, started on 26 November 2026. It
has nothing in common with 0.0.1 except the name. This section sums up what
`main` holds; the commit log has the detail.

### Simulation

- A deterministic world: integers only, one seeded generator, no clock.
  The same seed and inputs give the same hash, and a snapshot with its input
  log replays to the live world's hash. Both are tested in every gate.
- The bot VM and the Tactics language and compiler (docs/tactics.md), with
  Deckhand as the shipped citizen script. Chat params (`stance`, `margin`) and
  the flag steer it.
- The walking city's 13-minute cycle: transit, legs-plant at 3:00, the peace,
  the sighting, the front gathering at the map's edge, the march, the siege,
  and lift-off. The siege ends at a stand-in break 520 ticks in until the
  shield is built (#608).
- A landing generator: six landings across two city sizes, with pockets, a
  river, dens at the packs' levels, piles, seams, chests, shrines and wrecks.
- Monsters laid out at legs-plant as swarms, packs, brutes, guards and elites,
  with dens that send out packs on their own clocks.
- Fighting: one hit function with levels, ranks, armour and crits; four weapon
  families and the flask; four elements and their statuses; melee fighters
  stand beside their enemy. Experience is split by damage.
- Loot: drops by the slice's rules (docs/slice.md, 3.2), ownership, a bag of
  four, banking on the ramp, and gear brought home worn.
- Downs and the winch, citizens getting home ahead of the front, the break at
  the ramp, and raiders boarding the deck in transit.
- Posts aboard: every citizen on the deck stands a post or walks to one.

### Chat and server

- Chat inputs through a gate with flood control, and two scripted crowds of
  usernames (`content/chat/crowd-15.txt`, `crowd-150.txt`). There is no live
  chat adapter yet.
- The server runs the world in real time, saves snapshots and an input log to
  `data/`, streams the world over a WebSocket, and keeps the world through
  content changes.

### Live viewer

- The painted-map renderer from the look target (#362): the deck cut away in
  transit, the pull back to the landing, the landing's ground and water,
  citizens drawn from their sheet with their names, monsters with a red ring
  when awake, one number per blow, loot markers and the haul bundle, the
  horde's black closing in, the siege, lift-off and the raid in transit.
- The corners show the clock to the next beat, the landing's size and level
  range, and counts of citizens and monsters.
- The viewer can run a city of its own from the URL (`?chat=`, `?seed=`,
  `?tick=`).

### Art sheets (not live yet)

- Direction C, picked on #747 (decision 0063): one cabinet projection on a
  fixed bearing, from the deck to the widest landing, on a WebGL 2 renderer.
- The citizen sheet: painted figures in eight facings with stand, walk, blows,
  carry, the deck's work poses, hit, fall and pickup (`?citizen=<page>`).
- The monster sheet: fodder, hunter, brute and elite, awake in eight facings
  and lying in four (`c-monsters` lookdev scene).
- The live landing in direction C is being built on #753. Until it merges, the
  live viewer draws with the older renderer above.

### Tooling

- Every command runs through Docker Compose. `pnpm gate` runs Biome, the
  TypeScript checker and Vitest. The one required CI check, `gate`, runs it
  and also fails a pull request with a commit not dated in UTC.
- `tools/capture` takes frames from the built viewer in headless Chromium: a
  storyboard of the cycle's beats, metrics, a flicker check, lookdev scenes,
  and the README showcase. A workflow on every push to `main` runs it and the
  long tests.

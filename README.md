# Idlin

## Idlin 3.0 development build · Orchard Lock

Follow a crew of 15 as their walking city travels between landings. The
browser demo uses a recorded roster and saves progress locally. The portable
owner accepts local chat events or reads [Twitch chat](orchard/LOCAL.md#twitch-chat). Hunts use the shared Tactics VM and can
award rolled equipment.

For a live voyage, run `docker compose up orchard` after installing
dependencies. Once the art finishes building, open http://localhost:4320/.
The service creates a local crew and resumes the voyage in `data/orchard/`.
For the account switcher, open the **Private chat** link printed by Compose.
Keep that link private. Anyone with it can play as the streamer.
Use the plain broadcast URL for OBS.
Stop it with `docker compose stop orchard`.

For the standalone demo, install dependencies and check for an active
capture. If one is running, wait for it to finish before building the art.

```sh
docker compose run --rm dev pnpm install
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint sh capture -ec 'node orchard/build.cjs && node orchard/smoke.cjs'
```

Open `orchard/index.html` in desktop Chromium. Append `?voyage` to the
address for the longer route through Alder Basin. Each route has its own save.

See the [controls and tests](orchard/README.md) or the [portable edition](orchard/LOCAL.md).
For development, start with the [handoff](orchard/HANDOFF.md),
[art and source catalogue](orchard/CATALOGUE.md) and
[design record](docs/decisions/0080-orchard-lock.md).

## Earlier game · 0.3.0

Idlin is an idle RPG made to run unattended on a livestream. Nobody plays it
directly. The streamer's city is a machine on spider legs that walks from
landing to landing. Every chatter is a citizen of it, named by their chat
username, and each citizen runs a small script in a sandboxed VM. Chat steers
a citizen by changing the numbers its script reads.

The [release notes](CHANGELOG.md) and [slice specification](docs/slice.md)
describe the earlier server and viewer. Their saves are separate from Orchard Lock.

### 0.3.0 captures

These are taken from the running game on seed 1 with 15 scripted chatters, by
`tools/capture`, and were last refreshed from `main` on 10 December 2026. The
storyboard has one frame from each beat of the first cycle and the next
landing:

![Twelve frames across a cycle](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/storyboard.png)

|                                                                                       |                                                                                       |                                                                                   |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| ![Transit](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/transit.png) | ![Landing](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/landing.png) | ![Siege](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/siege.png) |

The city walks a 13-minute cycle. In transit the citizens stand posts on the
deck and raiders may board from wagons alongside. At 3:00 the legs plant on a
generated landing and the citizens go down the ramp to fight the packs round
the dens, work piles, seams and chests, and carry what drops back to bank it.
A horde gathers at the map's edge and marches in, the citizens fall back to the
ramp, and the city lifts off with whoever is aboard. Chatters join from a
scripted crowd and run the shipped script, Deckhand (`content/bots/`).

What isn't there yet:

- Building the shield up. The shield and the siege are in the sim (#608):
  swarms step out of the horde onto stations round the bubble and slam it,
  citizens hold the wall on `!wall`, and the shield breaks when its pool runs
  out. Nothing builds the shield past level 0 yet, and the viewer does not
  draw the posts' lamps or the pool's loss in the corner yet.
- Gear lines beyond the hit. A weapon's damage, crit and penetration lines
  and a coat's armour and resists count in a fight; life, haste, knockback,
  pierce, leech, flask and bag lines do nothing yet.
- The bench, the uniques' own rules (they drop but do nothing special yet)
  and the city's growth into its second size.
- A real chat. Chatters come from the crowd files in `content/chat/`.

Citizens put what they bring home in a stash of 12, three resist kits and a
rack of uniques, and chat can look after it with `!stash`, `!wear`, `!lock`,
`!unlock` and `!scrap`.

The landing, from the reveal through the march, is drawn in one cabinet
projection on a WebGL 2 renderer
([decision 0063](docs/decisions/0063-painted-oblique-cutaway.md)), in the day
palette picked on [#834](https://github.com/nnamon/Idlin/issues/834)
([decision 0070](docs/decisions/0070-lit-day-palette-and-larger-city.md)).
The city is the walking city with its near side cut away into rooms, citizens
are stocky fighters dressed in the gear the sim says they wear, and monsters
are four animals. [docs/art.md](docs/art.md) is the art bible. Transit and
lift-off still use the older painted-map renderer (the transit frame above).
Name tags still overlap in crowds (#874). The sheets behind the figures are
in the viewer too (`?citizen=<page>` for citizens, `?landing=monsters` and the
pages after it for monsters).

### Running 0.3.0

You need Docker. Everything else runs in containers.

```sh
docker compose run --rm dev pnpm install
docker compose up server client   # http://localhost:4310
```

The viewer shows the city the server is running, and the server keeps it in
`data/` across restarts. With no chat the city walks its cycle with nobody
aboard; start the server with `IDLIN_CHAT=crowd:crowd-15` for a scripted crowd.
In the viewer's URL, `?chat=crowd-15` runs a city of the page's own with that
crowd aboard, `?seed=7` picks another seed, and `?tick=1800` starts at that
tick.

The checks CI runs (lint, typecheck, tests):

```sh
docker compose run --rm dev pnpm gate
```

[docs/stack.md](docs/stack.md) lists every service and the capture commands.

### Earlier development references

The issue tracker is the list of work, grouped by milestone, and the
[project board](https://github.com/users/nnamon/projects/5) shows what is
waiting, being built, in review or done. Most of this repo is written by AI
agents working from the tracker; [AGENTS.md](AGENTS.md) is the process they
follow, and [process/release.md](process/release.md) is how releases are cut.

- [docs/design.md](docs/design.md): what the game is meant to be
- [docs/slice.md](docs/slice.md) describes the original slice
- [docs/roadmap.md](docs/roadmap.md): what exists, and when the slice counts as
  done
- [docs/art.md](docs/art.md): the art bible
- [docs/tactics.md](docs/tactics.md): the scripting language
- [docs/decisions/](docs/decisions/): decisions and what they replaced

The game is drawn in code; there are no image assets. The typefaces are IM Fell
English and, on the live landing, IBM Plex Sans (both SIL Open Font License);
see [assets/CREDITS.md](assets/CREDITS.md).

Release 0.0.1 was an earlier codebase, cleared from `main` on 26 November 2026
and still in its history. An older one is on the branch
`archive/idlin-pre-2.0-2026-09-02`.

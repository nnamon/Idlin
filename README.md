# Idlin

**Redesign handoff:** read [Orchard Lock](orchard/HANDOFF.md) before planning work.
It links the [runbook](orchard/README.md), [source and art catalogue](orchard/CATALOGUE.md)
and [design decisions](docs/decisions/0080-orchard-lock.md). The server and viewer
described below are the earlier game. Orchard runs locally from `orchard/index.html`
after one asset build.

Idlin is an idle RPG made to run unattended on a livestream. Nobody plays it
directly. The streamer's city is a machine on spider legs that walks from
landing to landing. Every chatter is a citizen of it, named by their chat
username, and each citizen runs a small script in a sandboxed VM. Chat steers
a citizen by changing the numbers its script reads.

The current version is 0.3.0 ([CHANGELOG.md](CHANGELOG.md)). The work now is
the slice ([#361](https://github.com/nnamon/Idlin/issues/361),
[docs/slice.md](docs/slice.md)): one 13-minute cycle of the city, finished to
the standard of a released game, before anything wider is built.

## What runs today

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

- The shield. The siege ends at a stand-in break 520 ticks after it starts,
  not at a shield the citizens hold (#608).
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

## Running it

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

## Where the work is

The issue tracker is the list of work, grouped by milestone, and the
[project board](https://github.com/users/nnamon/projects/5) shows what is
waiting, being built, in review or done. Most of this repo is written by AI
agents working from the tracker; [AGENTS.md](AGENTS.md) is the process they
follow, and [process/release.md](process/release.md) is how releases are cut.

- [docs/design.md](docs/design.md): what the game is meant to be
- [docs/slice.md](docs/slice.md): the spec being built now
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

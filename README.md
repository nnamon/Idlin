# Idlin

**Status** — Development has ended. Idlin was an experiment in letting AI
agents build a livestream game autonomously. We’re archiving the game as it
stood at [`3561e623`](https://github.com/nnamon/Idlin/commit/3561e623).

## Idlin 3.0 · Orchard Lock

Each chatter has a hero aboard a travelling city. You choose a skill and how
far to venture from the gangway. Your hero hunts, dodges and brings loot back
on their own. When the Horde closes in, there’s a reason to leave a rare drop
on the ground. Miss lift-off and you lose your haul and worn gear.

[Download the full 1× voyage (WebM, 17:53, 720p)](https://github.com/nnamon/Idlin/releases/download/v0.4.0/main-3561e623.webm) ·
[Archival release v0.4.0](https://github.com/nnamon/Idlin/releases/tag/v0.4.0) ·
[Full-resolution stills](https://github.com/nnamon/Idlin/tree/media/showcase/orchard)

![The Lock Warden holds the far bank while heroes fight on both sides of the bridge](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/orchard-lock.jpg)

The recording follows 15 heroes on 19 December 2026. They wipe in Rimewater,
leave the Furnace Reaper alive with 48 HP and bring down the Mere Dredger at
5:48. At 6:25, two gold beams still stand out on the ice as the survivors
race for the stairs.

| Rimewater                                                                                                                             | Calder Works                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| ![Ice shatters around the Rime Widow](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/rimewater.jpg)            | ![The Furnace Reaper beside the gangway](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/calder-works.jpg)         |
| **Pale Mere**                                                                                                                         | **The Sun Steps**                                                                                                                        |
| ![The Dredger marks the ice for a strike](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/pale-mere.jpg)        | ![The Sun Drake strikes below the terraces](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/sun-steps.jpg)         |
| **The High Road**                                                                                                                     | **The Horde at the shield**                                                                                                              |
| ![Heroes recover and forge gear on the crossing](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/high-road.jpg) | ![Three survivors aboard with four seconds to lift-off](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/horde.jpg) |

**Alder Basin** spans both banks. The two bridges are the way back to the city.

![Ashwing attacks near the lower bridge as hunters return from the west](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/alder-basin.jpg)

[Close-up of a Furnace Reaper strike](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/orchard/reaper-impact.jpg) from a separate 100-hero run of the same build.

### Run the local broadcast

From the repository root with Docker Compose installed, run

```sh
docker compose run --rm dev pnpm install
docker compose up orchard
```

Wait for the artwork to build, then open [the broadcast](http://localhost:4320/).
For chat, open the **Private chat** link printed by Compose. Keep that link
off stream. Anyone with it can switch accounts and act as the streamer.

Choose a hero in the chat window. Try `!hero storm` for chain lightning and
`!risk edge` to avoid bosses. Press `/` on the broadcast to find your hero.
The voyage resumes from `data/orchard/`. Run `docker compose stop orchard` to stop it.

[Controls](orchard/README.md) · [Local chat and Twitch](orchard/LOCAL.md) ·
[Art and sources](orchard/CATALOGUE.md)

## What the experiment showed

For [0.1.0](https://github.com/nnamon/Idlin/releases/tag/v0.1.0) through
[0.3.0](https://github.com/nnamon/Idlin/releases/tag/v0.3.0), a swarm of AI agents
worked from an issue tracker. A conductor assigned work, builders opened
pull requests, and other agents reviewed code and judged captures.
The [working agreement](AGENTS.md) records that process. A human operator
set the direction and played the builds.

The [Orchard Lock rebuild](docs/decisions/0080-orchard-lock.md) kept the
deterministic simulation, Tactics scripts and rolled equipment at the centre
of the game. The operator’s playtests pushed the agents to cut long stretches
of hauling and waiting. Heroes now leave and return independently at 1× speed.
The approaching Horde turns the last seconds of a stay into a fight at the shield.

The agents did well when the work had a concrete test. They built a browser
renderer that paints landscapes and figures procedurally. They could replay
a fight from a save, check it in CI and compare captures with 15 and 100
citizens. Crowds still make individual heroes hard to follow at choke points.

The harder question was why someone would come back to play tomorrow.
The agents could make a hit easier to see or a boss harder to kill. They
struggled to make the next upgrade feel worth another trip. Once you had
chosen a build, the game often gave you little reason to intervene. We
stopped here because the result felt closer to a handsome painted screensaver
than an RPG we wanted to keep playing.

## Earlier game · 0.3.0

The [0.3.0 release](https://github.com/nnamon/Idlin/releases/tag/v0.3.0) preserves the
earlier server and viewer. They use separate saves from Orchard Lock.
A city on spider legs followed a 13-minute cycle. Each scripted chatter
controlled a citizen through a small program called Deckhand.

### 0.3.0 captures

On 10 December 2026, `tools/capture` recorded the first cycle and the next
landing with seed 1 and 15 scripted chatters.

![Twelve frames across a cycle](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/storyboard.png)

|                                                                                       |                                                                                       |                                                                                   |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| ![Transit](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/transit.png) | ![Landing](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/landing.png) | ![Siege](https://raw.githubusercontent.com/nnamon/Idlin/media/showcase/siege.png) |

The original build used a generated map, scripted chat and a timed end to
the siege. See the [slice specification](docs/slice.md), [art brief](docs/art.md)
and [release notes](CHANGELOG.md#030-2026-12-10) for its scope and limitations.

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

Run the same checks as CI with

```sh
docker compose run --rm dev pnpm gate
```

[docs/stack.md](docs/stack.md) lists every service and the capture commands.

### Development records

[Design](docs/design.md) · [Tactics](docs/tactics.md) · [Decisions](docs/decisions/) ·
[Credits](assets/CREDITS.md) · [Releases](process/release.md)

Release 0.0.1 was an earlier codebase, cleared from `main` on 26 November 2026
and still in its history. An older one is on the branch
`archive/idlin-pre-2.0-2026-09-02`.

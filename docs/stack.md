# Stack

## Orchard Lock

Start with the [build and verification commands](../orchard/README.md#build-and-verify).
Use Docker Compose for development. The portable edition runs locally with
Node 24 and desktop Chromium. It needs no workspace installation.

- **Standalone.** Open the built [viewer](../orchard/index.html). The tab
  steps the simulation and saves locally. Add `?voyage` for the expedition
  route. Use this mode to reproduce a scene at a chosen tick.
- **Broadcast.** Follow the [owner instructions](../orchard/LOCAL.md).
  One Node process owns the clock and save. The viewer on port 4320 reads
  frames from `/frame`. A changed session makes it reconnect. Closing the
  viewer leaves the city running. The owner accepts trusted local input.
  For [Twitch chat](../orchard/LOCAL.md#twitch-chat), `--twitch` replaces terminal
  input with a read-only EventSub subscription. Run `orchard/twitch-test.cjs`
  to exercise the reader with simulated events.

### Where to make a change

[Input](../orchard/input.cjs) resolves the sender before the
[clock](../orchard/clock.cjs) applies an order. Account bindings stay
outside the world. Test identity and restarts with `crew-test.cjs`.
The owner remembers the last 128 command attempts per account in memory.
Custom saves from version 4 onward keep digests of the last 128 accepted
message IDs per citizen. The order and digest share a checkpoint. The
adapter needs its own cursor for older deliveries and rejected attempts.

[Runtime](../orchard/runtime.cjs) still loads JavaScript files into a
shared scope. Put reusable rules behind [rules.ts](../orchard/rules.ts).
The checkout loads TypeScript directly in Node. The portable owner and
browser load the compiled bundle. Exercise both paths with the same inputs.
Keep draw code in the viewer and record the resulting state in the simulation
before displaying a change. The [migration record](decisions/0081-orchard-runtime.md)
explains which rules come from the workspace.

The owner envelope and [world graph](../orchard/save.js) have separate
versions. Changing crew admission need not change the graph. A route edit
must preserve old landmark identities or provide a migration. Verify a
save from before the change, then compare the resumed outcome with an
uninterrupted run through departure.

## Workspace packages and earlier client

The table below covers the earlier client and server. Their ports, save
format and 3D viewer commands belong to that client. Orchard uses the
workspace for shared rules, building and testing.

| Part            | Choice                                  | Why                                                                                                                                                                                                                                                          |
| --------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Language        | TypeScript (strict) on Node 24          | The simulation runs unchanged in the server, the browser (replays and captures) and tests. One toolchain is less to maintain.                                                                                                                                |
| Workspace       | pnpm workspace                          | `packages/sim`, `packages/chat`, `packages/server`, `packages/client`, `tools/capture`.                                                                                                                                                                      |
| Simulation      | `packages/sim`, no runtime dependencies | Pure and deterministic: integers, a seeded generator, no clock. Holds the world, the bot VM, the Tactics compiler, items and drops (docs/items.md).                                                                                                          |
| Chat            | `packages/chat`, depends on the sim     | Pure. The gate from a chat's messages to the world's inputs: the parser, flood control, the ignore list, the input queue, and the scripted crowd (docs/chat.md).                                                                                             |
| Server          | `packages/server`, Node + `ws`          | Runs the world in real time, saves snapshots and their input logs to `data/` and streams the world over a WebSocket on port 4311.                                                                                                                            |
| Viewer          | `packages/client`, Vite, Canvas 2D      | Draws the whole frame on one canvas with the browser's own drawing calls. three.js (pinned) draws the 3D landing, the default view; `?2d` draws the 2D one without loading it. It can also drive the sim itself from a seed, which is how captures are made. |
| Captures        | `tools/capture`, Playwright (Chromium)  | Loads the viewer in capture mode, steps the clock, saves frames, and with `--review` the watch-review set and its metrics.                                                                                                                                   |
| Tests           | Vitest                                  | Unit tests beside the code; determinism and snapshot tests in `packages/sim`.                                                                                                                                                                                |
| Lint and format | Biome                                   | One fast tool for both.                                                                                                                                                                                                                                      |
| CI              | GitHub Actions                          | The required `gate` job runs the workspace checks and builds and tests both portable Orchard entry points.                                                                                                                                                   |

## Containers

Nothing is installed or run on the host except `git`, `gh` and `docker`.

```sh
docker compose run --rm dev pnpm install                       # install dependencies
docker compose run --rm dev pnpm gate                          # workspace and Orchard tests, lint and typecheck
docker compose up server client                                # the world server and the viewer, at http://localhost:4310
docker compose run --rm dev pnpm --filter @idlin/client build  # build the viewer for captures
docker compose run --rm capture captures/now                   # transit, legs-plant, the peace and the siege with crowd-15
docker compose run --rm capture captures/review --review       # the watch-review set (docs/watch-rubric.md)
docker compose run --rm capture captures/look --lookdev all    # the look-development scenes, and the renderer bench
docker compose run --rm --entrypoint node capture tools/capture/src/faces.ts  # the tests' lettering widths against Chromium's
```

- `dev` is `node:24-slim` with pnpm baked in; the repo is bind-mounted, so
  `node_modules` (Linux builds, and the pnpm store beside them so packages can
  be hard-linked) lives in the checkout and is ignored by git.
- `orchard` builds the art and runs the Orchard owner and broadcast at
  http://localhost:4320/. Install dependencies once with
  `docker compose run --rm dev pnpm install`, then run `docker compose up orchard`.
  The default port mapping accepts only local connections. The generated
  crew and voyage survive restarts in `data/orchard/`. The container binds
  to `0.0.0.0` internally. Direct runs bind to `127.0.0.1` unless
  `IDLIN_HOST` is set. To use a trusted network, override the published
  port in an untracked `compose.override.yaml` and set `IDLIN_ORIGINS` to
  the exact browser origins, separated by commas. Include the scheme
  and any nonstandard port. Each request must match its own host.
  The service starts the local chat page with `--chat`. The **Private chat**
  link in `docker compose logs orchard` includes a key that changes each time
  the service starts. Use the latest link. Keep that link and the logs off
  stream. For another allowed origin, replace only the origin in the link.
  The key gives full control of every test account, including the streamer.

  Open the link in a separate window. **Broadcast ↗** opens the game.
  Choose a citizen to chat or type `!help` for commands. The feed mixes
  public messages with the selected account’s private orders and replies.
  Switching accounts clears those private lines. The Streamer button selects the original account even
  after a rename. Join reserves a place at the next landing. Until then the
  account can chat and ask for help. Citizens aboard keep playing while offline. At capacity a new arrival
  can take an offline reservation before boarding.
  Rejoin resumes control. For a trade during travel, use
  `!give 1 Rowan` with a piece you own and the recipient’s current name.
  Switch to the recipient and send `!accept 1`.
  Public chat and each account’s private log keep the last 64 entries
  in memory. Restarting clears the logs and keeps the roster and orders.
  Running `preview.cjs` without `--chat` leaves the page disabled.
- `server` runs the world server (`packages/server/src/main.ts`) on port 4311.
  The world is the walking city (`createCity` in `packages/sim/src/world.ts`):
  a new one starts at its first cycle's 0:00 on its deck, with nobody aboard
  until chatters join. It resumes from the newest valid snapshot in `data/`, saves one every 600 ticks (a
  minute of real time) and when the service stops. It sends each viewer the
  world when it connects, with the beat the city is in beside it
  (`viewerMessage` in `packages/sim/src/world.ts`), and after every tick what
  changed since, with that tick's blows and knockbacks (`MessageWriter` in
  `packages/sim/src/stream.ts`, one for all viewers). A viewer whose world a
  change does not fit sends `resync` and is sent the whole world with the
  next tick; the server ignores anything else a viewer sends. Every 100 ticks
  a change carries the world's hash, which the viewer checks. The state
  holds the cycle, from which the viewer works out the deck or the landing the
  city stands on. The messages leave out what no viewer draws: each
  citizen's chat account and tokens, and every monster's orders. A snapshot taken with other programs or
  monsters than the server now has, or on a landing the generator now makes
  differently, is adopted: the world goes on with the new content,
  and the log lists what that changed (actors removed or moved, memory
  cleared; see `docs/decisions/0021-keeping-the-world-through-content-changes.md`).
  Version 22 and 23 snapshots load with an empty hold and no raid in progress.
  Version 22 also starts with no landing work or banked ore.
  A snapshot it cannot use is skipped with the reason in the
  log. One the simulation refuses (cut short, damaged, or of an unsupported version)
  is also renamed to end in `.bad` (`.1.bad`, `.2.bad` and so on if that name is
  taken, so nothing set aside is replaced). The new name is a hard link, or a
  copy where links are refused, and the old name is removed only after that
  works. If neither works, the file stays under its own name and that run of
  the server neither saves over it nor deletes it. One that cannot be read from
  disk at all is left where it is. Snapshots from before version 13 are of
  the camp world and are refused, so a `data/` folder from then is set aside
  snapshot by snapshot, its logs with them, and the server starts a new city
  in it; nothing is deleted. To start a new city by hand, stop the server and
  move `data/` away. After each save it keeps the newest three snapshots up to
  the current tick and deletes the rest; snapshots at a later tick, which it
  could not resume from, are never deleted. An old snapshot that cannot be
  deleted is logged and left.
  Beside each snapshot is its input log, `world-<tick>.log`, one line for each
  tick stepped since with the inputs applied at it, written ten ticks at a
  time; a write that fails or writes only part is retried with the next, so
  the file has no gaps. A new world is saved at once so that every tick is in
  a log, and any log already in `data/` is set aside as `.bad`, since it
  belongs to another world. On start the server replays the resumed
  snapshot's log up to its last whole line, so a kill of the process loses at
  most ten ticks (nothing is fsynced, so a machine going down can lose more).
  A torn last line ends the replay there. A log that cannot be read, or has
  a bad line before its end, is copied aside as `.bad` with a line in the log,
  and stays under its name until the new log with the lines used replaces it.
  A log used to its end reaches the tick of the next snapshot, and when that
  snapshot was refused the replay goes on into its log. Logs later than the
  one the replay ends in are set aside, since the world goes on past their
  ticks with other inputs. A world that replayed
  anything is saved at once. A save sets aside a log with lines that is
  already under its tick's name, and fails if it cannot. A log is deleted
  once its snapshot is.
  `IDLIN_CHAT=crowd:crowd-150` reads that crowd file from `content/chat/` as
  the server's chat, from the tick it starts at.
  Settings are environment variables, listed at the top of `main.ts`. Memory is capped at 256 MB. It takes up to 16
  viewers, only from the viewer's own page (`http://localhost:4310` or
  `http://127.0.0.1:4310`, plus any listed in `IDLIN_ORIGINS`, a
  comma-separated list of exact Origins such as `http://viewer.example:4310` for a
  page served under another host name) (a client that sends no
  Origin header, such as a test, is let in), and drops one more than 1 MiB
  behind on reading. On SIGTERM or SIGINT it saves, closes every connection
  (waiting at most a second) and exits; a snapshot on the way down that cannot
  be written makes it exit with status 1.
- `client` runs the viewer with hot reload. By default it follows the server
  (`?server=ws://host:port` for another address). With `?local`, or with
  `?seed=3`, `?tick=1800` or `?chat=crowd-15`, it runs a city of its own
  instead. `?chat=` reads a crowd file from `content/chat/` as the city's
  chat, and its chatters are the citizens; `?tick=` runs the city on to that
  tick before the first frame. `?kit=mixed`, with `?chat=`, puts the crowd's
  chatters aboard at tick 0 in the Arms, coat and weapon that
  `content/kits/mixed.txt` gives each name (`packages/sim/src/kit.ts`). Either way the deck in transit and the close on
  the deck as the city leaves are drawn with the look target's renderer
  (`packages/client/src/lookdev/world.ts`), each chosen by the cycle's beat at
  the world's tick. From the reveal through the march the landing is drawn in
  direction C by `packages/client/src/landing/live.ts`, on a canvas of its own
  over the old one: the country past the map's edge and the ground
  (`landing/ground.ts`), the city, places, citizens and monsters from the pose
  tables in `landing/poses.ts`, the crowds aboard and the fodder heaps
  (`landing/crowds.ts`), the black and the horde (`landing/black.ts`), drop
  markers, den lettering, numbers (`landing/numbers.ts`), name plates
  (`landing/plates.ts`) and the corners. It draws
  through a WebGL 2 batcher of atlas pages (`landing/batch.ts`), or Canvas 2D
  without it, and `?nonames` leaves its lettering off. In the 300 ticks before
  legs-plant it makes the coming landing a piece a tick (`prepareLanding` in the
  sim, then the site map, the ground's plan, its bakes and their textures, and
  the frames and drawings the landing draws first), so the landed tick finds
  them made; the server makes the sim's part the same way. The sim's generated
  landing is turned into the renderer's map by `sitemap.ts`. `MessageReader`
  (`packages/sim/src/stream.ts`) puts each tick's world together from the
  server's messages and `message.ts` reads it; a city of its own writes and
  reads the same messages the server sends. `?renderer=canvas` draws with Canvas 2D.
  The frame fills the window (`packages/client/src/fill.ts`): the landing is
  laid out at the window's size in CSS pixels, so a wider window shows more
  ground and the lettering and corners keep their size, and it is drawn at the
  screen's pixel ratio, at most 2 and never more than twice the pixels of a
  1920 by 1080 frame. The 2D view and Canvas 2D draw at one pixel a pixel. The
  old deck scene is drawn at 1920 by 1080 and stretched over the window.
  The landing is drawn by the 3D renderer (`packages/client/src/three/`,
  three.js) unless `?2d` asks for the 2D one, which doesn't load three.js;
  `?3d` is the default by its old name. On a landing and in transit the live
  landing hands it each frame's figures at their 2D places. It draws the frame through the cabinet
  projection as a camera, and the landing puts that down as its ground and
  letters over it as usual. Its city (`three/city*.ts`) is the Sitter, built
  from the plan in `three/sitter.ts`, with its smoke and flag moved by the
  tick. The same file puts the citizens the sim stands on the old deck onto
  the Sitter's floors, for the 3D frame and its lettering.
  Its monsters and dens are `three/monster.ts` and `three/den.ts`. Its
  country is laid over the same terrain the 2D viewer draws past the map's
  edge (`three/layout.ts`: woods, rock outcrops, boulders, grass). In transit
  the city walks on jointed legs over the landings behind and ahead
  (`three/transit.ts`), and the camera moves between deck and landing in one
  eased move (art.md section 12). Its blows and kill rings are
  `three/blows.ts`, one for each blow in the tick's message
  ([decisions/0078](decisions/0078-a-lit-3d-landing-through-the-cabinet-projection.md)).
  The citizen is a lit model five heads tall: `three/rig.ts` lays the poses of
  `citizen/pose.ts` on that body, `three/figure.ts` builds the armour, cloth
  and weapon for a dress, pose and facing from the solids in `three/shape.ts`,
  and `three/citizen.ts` gives it its material, contact shadow and the drawing
  of a citizen behind cover. `?3d=close` puts the camera on the first citizen
  in a blow at 250 px (100 px in transit), and `?citizen3d=<page>` (`close`, `poses`, `facings`,
  `crowd`) is the model's own sheet, from `three/citizen-sheet.ts`.
  Until the server sends a world, and while it cannot be reached, the page says
  "waiting for the world" over the frame.
  Ports bind to 127.0.0.1 only.
- `capture` is the Playwright image. It serves the built viewer, opens it in
  capture mode (`?capture`: the page draws only when told to, so a frame is a
  pure function of seed and tick) and saves frames. Arguments after the output
  folder are `name:tick[:width[:height]]`, the tick of the city's first cycles
  to draw; a tick such as `3001.4` draws the frame that far into the tick.
  These frames use `crowd-15` by default. Pass `--chat <crowd>` to
  choose another crowd file or `--chat none` for an empty city. The command
  stops before saving a crowd frame if the viewer reports zero citizens.
  Shots and `--review` show the 3D landing, the viewer's default; `--2d`
  shoots the 2D one (`?2d`), and `--close` the 3D close view (`?3d=close`).
  The window is 1920 by 1080 unless a shot gives its own size; `--size
  1920x950` sets it for every shot that doesn't, and `--dpr 2` the screen's
  pixel ratio. `--citizen --3d <pages>` shoots the lit citizen's sheet.
  A 3D shot also writes `<name>.bright.json`: of the frame's brightest
  0.05% of pixels, how many fall inside the boxes the page reports round its
  blows and kill rings, and the brightest pixel inside them and outside them.
  `--no-names` shoots the landing without names, numbers and corners, and
  `--bench <n>` times n frames after each shot and writes `<name>.bench.json`
  (`whole` is the drawing, `step` the world's sixtieth of a second before it,
  the sim's ticks and the page reading their messages, `frame` the step and
  `build` together, the page's own work for a frame, and `slowest` the ten
  longest of those with their tick; `landing.prepared` says whether the landing
  was found made ahead, and `plateMoves` counts the moves name plates already
  shown started, a glide over several ticks counting once). With names on, a shot also writes
  `<name>.plates.json`, the name-plate layout behind the frame and its
  inputs, and with `--bench` `<name>.history.json`, the layout's inputs and result for
  each tick of the timed frames (the last 64 ticks of them, for a long bench).
  `--seq <n>` saves n frames after each shot, a sixth of a tick apart (the full
  60 a second), as `<name>-seq/000.png` on, with `<name>-seq.history.json`, and
  prints the flicker index of the worst step from one frame to the next, with
  every step's index in `<name>-seq.flicker.json`.
  A page opened at a tick is handed only the last 20 seconds before it, so it
  sees a transit as a page opened in the middle of one would. `--keep` takes
  every shot on one page instead, in order, running it on from the last shot
  and drawing every 10 ticks on the way, with a frame saved every 100 ticks as
  `keep/<tick>.png`: that shows a lift-off and the transit after it as a page
  left open sees them.
  `--kit mixed` starts the crowd dressed from `content/kits/mixed.txt`, as
  `?kit=` does: crowd-15 at hour 1, 10 and 100 for the citizen's look.
  The `--review` set takes a frame from each beat of the first cycle with the
  15-chatter crowd aboard (`tools/capture/src/index.ts` lists them), and
  prints a flicker index.
  With `--lookdev <scenes>` (`all`, or names separated by commas) it shoots the
  look-development page instead: for each scene, stills at 1920 and the same
  frames averaged down to 640, `<scene>.json` with who is out and aboard and
  how many monsters are alive in each still, a sheet of twelve frames a
  sixtieth of a second apart, a storyboard, and a short GIF; then, if
  `expedition150` was among them, `bench.json`, the frame times of that scene
  on WebGL and on Canvas 2D. A scene's plan can also name crops of its stills,
  saved blown up as `<scene>-<name>.png` so small drawings can be counted
  pixel by pixel. `--stills` leaves out everything but the stills.
- The look-development page is the viewer opened with `?lookdev=<scene>`
  (`packages/client/src/lookdev/`). It has no world behind it: `deck` and
  `deck150` (the city from above in transit), `reveal`, `expedition`,
  `expedition-b`, `expedition150` (landings), `siege` and `siege150` (the
  shield siege), `deckside` (#371's side-on deck, kept for comparison until
  the look target is signed off), the `shield-levels`, `beasts`,
  `figures` and `scale` sheets, `model-sheets`, the citizen's model
  sheet a page a second, `place-sheets`, the places, pines and rocks the
  same way, and `monster-sheets`, the monsters' sheets the same way. Each is
  a function of time,
  drawn with WebGL 2 through one pen, or with Canvas 2D where the browser has
  no WebGL 2 (`body[data-renderer]` says which); a lost WebGL context is
  replaced by a new surface when the browser gives it back (`hold.ts`). A
  landing is drawn from a feed (`feed.ts`): who is where by id, and what has
  happened in time order. The scripted landings feed it from a fight
  (`fray.ts`) stepped once from a seed and read back by time; `message.ts`
  feeds the live viewer from the world's viewer messages. The scenes are the
  target the game's drawing is built to (#362), and the live viewer draws
  with the same renderer.
- Bodies drawn from model sheets are stored path data, not computed from pose
  numbers. `lookdev/model.ts` is the renderer: under 60 px a drawing is its
  fills and one 2 px contour with no roughness; from 100 px the contour is
  3 px with the pen's pressure and wander, seeded by id and pose name. A
  `shadow` shape is laid first, flat at 24%, and left out of the black
  drawing. The citizen's sheet is `lookdev/citizen-sheet.ts`. The live viewer
  uses its blade, maul, spear and bow poses through `lookdev/live-citizen.ts`.
  Live citizens have flat, registered fills. The viewer caches each visible
  drawing as a bitmap for both Canvas 2D and WebGL. Dens, piles, seams,
  the chest, shrines, wrecks, pines and rocks are in `lookdev/place-sheet.ts`,
  each kind in builds that share their shapes and point counts;
  `drawPine` and `drawRock` take the build and size a placement gives. The
  monsters' sheet is `lookdev/monster-sheet.ts`: the hound with its three
  builds, the leader's ridge and the kill's cut points, the brute, the mite
  and its heap of nine, and each kind's elite with its crest.
  `lookdev/inbetween.ts`
  blends two poses to start an in-between and is never imported by drawing
  code.
  [decisions/0038](decisions/0038-renderer-scale-and-the-siege.md) has the
  renderer choice, the sizes a citizen is drawn at, and how the siege draws
  the shield; [decisions/0041](decisions/0041-the-renderer-for-the-live-viewer.md)
  how a frame is kept under 8 ms and the live seam.
  `docker compose run --rm dev node packages/client/scripts/bench.ts` times
  the JavaScript that builds the bench frames, with no GPU in the way; with
  `--live <tick>` (and `--chat crowd-150`) it times the live viewer on a city
  of its own from that tick. In capture mode the page also offers
  `idlin.bench(frames)`, which times frames in the browser and reports the
  citizen bitmap entries, bytes, hits and lookups.
- Lettering is laid out by its width (`measure` in `lookdev/surface.ts`). In
  the browser that is `measureText`; in the tests, which have no browser, it
  comes from `lookdev/face-widths.ts`, a table of the three faces' advances,
  kerning and ligatures, which `vitest.setup.ts` hands to `measure` so the
  viewer's bundle doesn't carry it. `tools/capture/src/faces.ts --write` makes
  the table from the font files, with each glyph's advance at 14, 18, 20, 22,
  24, 32 and 48 px measured in the capture container's Chromium, which hints the faces to
  whole pixels; the table throws at any other size. Without `--write` it
  checks the table against Chromium for every crowd chatter, every scripted
  name, the numbers 0 to 999 and the strings the corners letter, and fails on
  a gap over 1 px; the capture workflow runs it on every push to
  `main`. A browser on another system hints differently or not at all, so
  widths there can differ by a pixel or two from the table.
- Every service uses Docker's default bridge (`network_mode: bridge`), so the
  project creates no network of its own.

CI runs `pnpm gate` directly on the runner. The same required job then
installs the Chromium shell for the workspace Playwright version and runs
`sh orchard/baseline.sh --portable`. This builds in an empty directory so
the rules bundle from the simulation tests cannot hide a missing build
step. See [Orchard verification](../orchard/README.md#build-and-verify)
for the local capture command.

The capture workflow's `long-tests` job runs `pnpm test` with `IDLIN_LONG=1`,
the long sweeps at full size, and then the landing generator's time budget in
`packages/sim/src/landing.test.ts` on its own with `IDLIN_TIMED=1`. Without
that variable the budget test only prints its times, because the other test
files running beside it change them by more than the budget allows for.
Vitest runs test files side by side but the tests in one file one after
another, so a sweep that takes many minutes at full size goes in files of its
own: the home-ahead sweep is `packages/sim/src/home-ahead-*.test.ts`, a file
for each city size, which the gate skips.
New pushes leave a running `long-tests` job in place and replace its queued
successor. Captures and the face check cancel their older jobs on a new push.

## Rules that follow from the stack

- Simulation code never uses `Math.random`, `Date`, floating-point state or
  anything else that can differ between two machines.
- A dependency is added only with a reason in the pull request. The sim takes
  none.
- The art is drawn in code, so there are no image assets. A font is committed
  only when its licence allows redistribution, with an entry in
  `assets/CREDITS.md` and its licence file beside it.
- Captures and other generated images are never committed to `main`. They live
  in `captures/` (ignored) and as CI artifacts; the curated set shown in the
  README lives on the orphan `media` branch.

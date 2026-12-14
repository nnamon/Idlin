# Orchard Lock

[Restart handoff](HANDOFF.md) · [Source and art catalogue](CATALOGUE.md) ·
[Design record](../docs/decisions/0080-orchard-lock.md)

Open `orchard/index.html` directly in a desktop Chromium browser. The page runs
one local world with the 15 citizens from `content/chat/crowd-15.txt`. Use one
tab. It has no connection to the earlier server, chat, saves or Tactics VM.

The browser saves locally every 100 ticks, on orders, on pause and when leaving
the page. Reopen the same file in the same browser profile to resume. Time does
not advance while closed. A session-only warning means the page cannot save or
another tab changed the save. An unreadable save is left untouched. To start
over, close other copies, remove `idlin.orchard.v1` in browser local storage
and reload. Moving the file or changing profiles may give it separate storage.

## Build and verify

From the repository root, install the workspace dependencies once with
`docker compose run --rm dev pnpm install`. Check that no other capture is
running before starting the build:

```sh
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint sh capture -ec 'node orchard/build.cjs && node orchard/smoke.cjs'
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/wardrobe.cjs
docker compose run --rm dev node orchard/dispatch.cjs
docker compose run --rm dev node orchard/resume.cjs
```

Wait for an empty capture list before each capture command. The build paints
the scenery and animation sheets into ignored `orchard/dist/`. Open
`orchard/dist/wardrobe.html` for the moving comparison and directional stills.
The smoke test opens the page from disk, checks selection and playback, then
writes `610.jpg`, `2471.jpg` and `3262.jpg` there. The dispatch test runs the
world without a browser, including small crews, fittings, hunts and flood losses.
The resume test compares 100 round trips with uninterrupted play. `save.js`
stores references by index, including shared points on the map. Change the save
key version if changing the fixed route table or incompatible world fields.

## Play

Space pauses or resumes. With reduced motion enabled, press Space to start.
Click a citizen or pennon to follow without moving the camera. F cycles through
citizens. Click the portrait or press O to see available orders. Escape closes
orders, then clears the selection. Tab shows exposed cargo during a landing.

With someone selected, R changes work preference, T requests a route, B chooses
the next fitting, L offers or requests glass and P volunteers for the press.
On expeditions H recalls a scout, C requests a hawk and G changes the risk order
or offers a tow at the winter waterworks.

The runner spends the first two pieces of glass on cleats and a harness with
split tails. The third goes into the blade. Choosing the blade first puts all
three into the blade and earns the long embroidered cloak. A change of order
takes effect at the next fitting. The lynx mantle can go over either outfit.

## Where to change things

`world.js` owns the 100 ms simulation step and route geometry. `orders.js` checks
the named citizen's current choices in `issueOrder(world, name, id)` before
applying an order. Unknown citizens and unavailable orders return false.
`view.js` handles
input, interpolates between ticks and draws the scene. `road.js` positions the
city and landscape. The canvas is capped at 1600 pixels wide; the HUD uses
`broadcast.css` at display resolution. Reload after editing these files.

`attire.js` fits cloth and equipment to anchors from each pose. Following a
citizen draws their poses at twice the atlas resolution, caching up to 48
frames. Clothing is composited separately so a fitting can change mid-stride.

Rebuild after editing `art/`, `portrait.js` or the roster. The atlas and portrait
strip currently assume 15 identities. The world uses floating-point paths and
direct object references; it isn't a compatible replacement for the server's
deterministic save format.

# Orchard Lock source and art catalogue

Use the [runbook](README.md) for builds. The editable artwork is JavaScript.
`build.cjs` paints it in Chromium and writes WebP sheets and `data.js` into
`dist/`. No downloaded art pack, remote renderer or image service is needed.
`index.html` loads classic scripts in dependency order. The older client build
does not build this page.

## Places and actors

| Subject                                    | Source and entry point                                                                                       | Where to inspect it                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Country, city, winter and foreground masks | `art/banks.js` → `paintBanks`, `art/shelf.js` → `paintShelf`; layer order in `build.cjs`                     | `lock.webp`, `lock-ship.webp`, `lock-winter.webp`, `lock-pass.webp`, `lock-screen.webp`, `lock-bridge.webp`, `lock-arcade.webp`, `lock-toll.webp` |
| Travel, tracks, wake, lift and gangway     | `road.js` → `roadView`, `paintUndercarriage`, `trackWake`, `drawGangway`; `view.js` → `crossing`, `drawLift` | Travel into unloading; watch the feet cross the joint                                                                                             |
| Quay, workshops and planted court          | `view.js` → `glassShops`, `kilnView`; `garden.js` → `orangery`, `showGarden`; `road.js` → `oliveWorks`       | Follow a client through bench work or a press shift                                                                                               |
| Winter mill, abbey, mews and hawk          | `mill.js` → `snowMill`; `abbey.js` → `showAbbey`; `mews.js` → `courtHawk`                                    | Winter work, seal, courier flight                                                                                                                 |
| Hart, heron, lynx and boar                 | `art/hart.js`, `art/herd.js`, `art/lynx.js`; `view.js` → `winterBoar`                                        | `lock-harts.webp`, `lock-lynx.webp`; boar drawn at runtime                                                                                        |
| Citizens and likenesses                    | `portrait.js` → `residents`, `miniature`; `art/cast.js` → `paintCast`; `art/oils.js` → `cameo`               | `lock-cast-0.webp`, `lock-cast-1.webp`, `lock-faces.webp`, `data.js`                                                                              |
| Follow, selection, cargo and orders        | `index.html`, `broadcast.css`, `view.js`, `orders.js`                                                        | F, O, Tab; `#reed` sets `--alpha` for the wash                                                                                                    |

## Pose contract

`costumes` maps sorted fixture names to the 15 `residents` rows. Each row
holds shadow, cloth, light, trim, skin index, hair index, cut, style and scale.
`miniature` draws from those tables. `paintCast` records its mounts alongside
each crop. `atlas.frames[slot][mode + atlas.modes * (direction + 1)]` is a
cycle. Directions are −1 away, 0 profile, 1 toward. Only cycles 0, 3 and 6
have all three; the others use profile. A handoff uses `receivePose` instead.

| Pose indices | Meaning                                                                           |
| ------------ | --------------------------------------------------------------------------------- |
| 0–6          | Sheet, crop x/y, width/height and offset from foot origin. Sheet −1 is a handoff. |
| 7–12         | Two feet, each x/y/rotation                                                       |
| 13–17        | Shoulder x/y, lean, cloth motion and direction                                    |
| 18–22        | Hip x/y, rear and front hem bounds, hem depth                                     |
| 23–26        | Optional palm x/y, grip angle and blade length when present                       |

Keep `miniature`, `paintCast`, `view.js` and `attire.js` in sync. The atlas
uses 1.08 pixels per drawing unit. `detailedFigure` draws a followed pose at
2.16 with a 48-frame limit. `dressedPose` paints back fittings, body and front
fittings into a per-member surface. `showLikeness` uses the portrait transform
and a separate appearance key. When adding gear, check both cache keys, the
rear arm's occlusion and the portrait crop. Only paint what's visible there.

## Fittings

| Earned state            | Visible result                                                              | Source of change                                        |
| ----------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------- |
| `grip`, then `harness`  | Cleats, then pack and split tails                                           | `fitGlass` with `bootsFirst`; B orders the next fitting |
| `inlay`                 | Glass edge and insets; the blade path adds plates and a long cloak at three | `fitGlass`; `hunt` reads damage from the count          |
| `pelt`, `fur`, `mantle` | Carried roll, then tawny or silver shoulder fur                             | Lynx hunt and tailoring at the bench                    |
| `seal`, `rosin`         | Flower clasp, sole treatment                                                | Abbey and winter work                                   |

These are fields on a citizen. Glass can be refitted; choosing B does not
grant an item immediately. `world.js` owns the result. Do not award an upgrade
from the animation or save a second copy of equipment on the portrait.

## Evidence to regenerate

Run the [commands](README.md#build-and-verify) from the repo root.

- `smoke.cjs` opens a fresh browser at 1600×900. Inspect `dist/610.jpg`,
  `2471.jpg`, `3262.jpg`, `orders.jpg` and `session.jpg`. They cover different
  moments and UI states, not a performance measurement.
- `wardrobe.cjs` uses the same fixture citizen in two fresh worlds. It changes
  the fitting order, steps until three pieces are fitted, and renders the
  starting pose and both earned outfits. `dist/wardrobe.html` loops the
  24 walking poses and displays all three bearings. The comparison stages
  poses on neutral ground; it is not a live broadcast capture.
- `dispatch.cjs` exercises decisions and consequences without rendering.
  `resume.cjs` checks 100 save boundaries. `save.js` indexes shared references
  and fixed routes. Never reorder that table without a migration or key change.

Generated comparisons belong in `dist/`. Record the input, scene, failure
and repair in the PR so a reviewer can regenerate them from that revision.

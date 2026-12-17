# Orchard Lock source and art catalogue

Use the [runbook](README.md) for builds. The editable artwork is JavaScript.
`build.cjs` paints it in Chromium and writes WebP sheets and `data.js` into
`dist/`. No downloaded art pack, remote renderer or image service is needed.
`index.html` loads classic scripts in dependency order. The older client build
does not build this page.

## Places and actors

For new human designs and preview casting, follow the [casting brief](HANDOFF.md#art-baseline-and-stopping-point).

| Subject                                    | Source and entry point                                                                                       | Where to inspect it                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Country, city, winter and foreground masks | `art/banks.js` → `paintBanks`, `art/shelf.js` → `paintShelf`; layer order in `build.cjs`                     | `lock.webp`, `lock-ship.webp`, `lock-winter.webp`, `lock-pass.webp`, `lock-screen.webp`, `lock-bridge.webp`, `lock-arcade.webp`, `lock-toll.webp` |
| Travel, tracks, wake, lift and gangway     | `road.js` → `roadView`, `paintUndercarriage`, `trackWake`, `drawGangway`; `view.js` → `crossing`, `drawLift` | Travel into unloading; watch the feet cross the joint                                                                                             |
| Quay, workshops and planted court          | `view.js` → `glassShops`, `kilnView`; `garden.js` → `orangery`, `showGarden`; `road.js` → `oilWorks`         | Follow a client through bench work or a press shift                                                                                               |
| Winter mill, abbey, mews and hawk          | `mill.js` → `snowMill`; `abbey.js` → `showAbbey`; `mews.js` → `courtHawk`                                    | Winter work, seal, courier flight                                                                                                                 |
| Hart, heron, lynx and boar                 | `art/hart.js`, `art/herd.js`, `art/lynx.js`; `view.js` → `winterBoar`                                        | `lock-harts.webp`, `lock-lynx.webp`; boar drawn at runtime                                                                                        |
| Giant otter                                | `art/otter.js` → `mereOtter`                                                                                 | `otter-bank.jpg`, `otter-turn.webp`, `otter-dive.webp`                                                                                            |
| Citizens and likenesses                    | `portrait.js` → `residents`, `miniature`; `art/cast.js` → `paintCast`; `art/oils.js` → `cameo`               | `lock-cast-0.webp`, `lock-cast-1.webp`, `lock-faces.webp`, `data.js`                                                                              |
| Follow, selection, cargo and orders        | `index.html`, `broadcast.css`, `view.js`, `orders.js`                                                        | F, O, Tab; `#reed` sets `--alpha` for the wash                                                                                                    |

## Court hawk fittings

On the first landing, `postTrades` in `world.js` gives each maker a slot.
`postPiece` in `mews.js` caches the bronze clasp, silk cord, leather satchel
and waxed lining in that order. Each 144 × 120 drawing has its bottom
centre at (72, 108). One work cycle adds one stage. The packing pose takes
the finished item from the bench at `laceAge` 11. `miniature` puts it under
the basket rim and fingers using the same mount in all three bearings.

The mews table uses `post.delivered`. With all four pieces delivered,
the hawk carries the clasped satchel on its practice flight. The ordinary
glass pickup keeps its own tether. Small crews can train the hawk with
fewer makers and see only the pieces they made.

`court.cjs` captures the fittings at six times game scale and the deck
at ticks 31, 78 and 238 in `court-kit.png`. The packing clip covers 50
frames at 20 fps. The 90-frame practice clip follows the bird for inspection.
The game camera stays fixed.

## Wide landing

Most landings use compact maps where viewers can follow individual citizens.
Alder Basin is an example of an exceptional destination. Its overview can
hold for the entire stop. The 5760 × 3240 extent covers nine times the ground
of a 1920 × 1080 field. Apply the camera to the entire scene, including
the ship, crew and vegetation. Keep their relative sizes fixed.

`destinations.ts` supplies the site names, cargo per trip, guardians and waypoints.
`basinTrail` rounds the waypoints for both the baked tracks and the walkers.
The last point is the working position. When moving a site, check its local
art and the approaches to both bridges at 1× and 4×. The city is registered
at the gangway foot (847, 526 in ship space). Camera scale never changes
travel distance or encounter timing.

In `art/basin.js`, place buildings by their ground contact. The pear press
uses `pressYard` at 0.54 of its compact-map drawing size. On the far bank,
the croft and chapel use 1.06 and 0.81 of their own local drawings. Compare
doors against the walkers before placing trees. Shared lengths of `basinTrail`
determine the painted road wear at bake time. The northern mill uses a
yard spur for deliveries. See `dist/basin-press.png`, `dist/basin-spire.png`,
`dist/basin-kilns.png` and `dist/basin-cart.png`.

The 22 loads in `art/cargo.js` use the site name as their key. `harvestLoad`
caches a transparent 144 × 144 drawing with its origin at bottom centre.
`miniature` fits it into 24 local units behind the basket rim and fingers.
Pass `basinCargo(member)` in the cargo slot of `dressedPose` while the
citizen carries a load. The hoist takes it during milling. Include the name
in both the pose and `detailedFigure` cache keys or a
citizen can keep the last load after changing jobs. `dist/loads.png` holds
one likeness constant across three bearings. `basin.cjs` compares the 22
pixel digests per bearing and checks the actual carrier from pickup to deposit.

`basinCrossings` supplies the stone viaduct and timber freight bridge to the
ground painter, `basinTrail` and `pierWake`. Extend a route with the complete
`northFord` or `southFord` prefix. The third waypoint identifies the crossing.
Rounding a fork too early put the outer walkers over the water. The trail now
eases onto the deck over 54 world units. Its centre stays within one unit of
the bridge axis, leaving room for the three lanes at −9, 0 and +9. The tests
sample the three northern and six southern routes in both directions.
`dist/basin-north-bridge.png` centres the northern crossing at tick 820.
The stepped stone noses meet the water at the origin of each live wake.
Keep the carved posts on the far parapet so they pass behind the walkers.

`basinFarms` lays out the outer farms before the woods and roads. Each
boundary has six numbers: start, control and end coordinates for a quadratic
curve. Supply the back edge first and run both curves left to right. The
field interpolates between them. Its seed comes from the first point, so
changing one harvest does not redraw the next farm. The last two arguments
select a hawthorn hedge and a gap along the Pitch road. The three plots
beside that road sample its rounded trail at each row's elevation. Keep
those plots on the southbound stretch where each row crosses it once.
The broad haystacks on cut ground are scenery. Reserve tied grain for
the harvest site. At tick 820, `basin.cjs` captures `basin-terrace.png`
and `basin-pitch-road.png` at 4×. The smaller beds
beside the gangway still use the kitchen garden painter.

The six bound sheaves at Barley are live sprites in `basin.js`. `paintStooks`
caches one row of 96-pixel cells, drawn at 32 world units with the foot
at (12,26). Draw the farthest first. Each represents `site.yieldSize`
in stock. `basin.cjs` compares sprite count with stock on either side of
the first pickup and writes `barley-pickup.png`. The crop behind them stays
in the ground painting. Flax, reeds, hemp and madder use `art/beds.js`.
`basinBeds` places six clumps relative to the road end. `paintBed` caches
six columns of 112 px cells, full above cut, drawn at 56 px with the foot
at (28,44). `drawBed` reads `stock / yieldSize` for the first three beds
and the individual bits in `site.picked` for Madder. Keep those beds
out of the baked ground; rebuild with `regions.cjs` when moving them.
`basin.cjs` checks the rows against carried loads (`bed-pickups.png`).
All 22 sites show stock changes. Ten have individual pickup positions.

The Flax road ends at (698, 678). `art/linen.js` caches the posts, hazel
hurdle and roses at three pixels per world unit. The linen and loose
fibres share a breeze sampled from the fractional Basin clock. Draw the
hems from their pinned ends each frame. Keep the drying green behind the
blue flowers. Only the six flower clumps count toward harvestable stock.
`basin.cjs` samples every site road against the yard and records the
first pickup in `flax.webp`. Check the handoff on frames 41 and 42.

### North bank dye works

`art/dyehouse.js` anchors the hall at the Madder road end (921, −435).
`paintDyehouse` checks the washing pond against the roads before baking
the masonry, pond and line posts. Keep the hanging cloth and reflected light
in `drawDyehouse` so folds and ripples follow the scene clock.

Keep the far row first in `basinBeds.Madder`. Workers claim the near row
first, choosing the shortest walk within it. Each stops eight units to
the right of the roots and four below. The pickup bit and bundle change
together even when workers finish in a different order.

`madder.cjs` sends three citizens to the beds. The clip starts at tick 461
and plays 72 frames at 15 fps. Compare `madder.jpg` at tick 481 with
`madder-wide.jpg` after pickup. The script checks spacing, reach and cargo.

The first load reaches the quay at tick 1028 in this run. The carrier
earns a madder outfit when the roots are banked. The roots still count
toward the haul. Press Y to switch between the original look and a copy
with the existing madder palette and `floweringHem`. The copy keeps the
citizen's face, haircut and garment. The border follows `hemCurve` inside
the skirt clip in `portrait.js`. Include the border in `lookId` so a
plain red garment and an embroidered one get different cached frames.

Only the ordinary Basin reads or writes `idlin.basin.madder.v1:<name>`.
Valid values are `earned` and `worn`. A fresh named encounter ignores
these keys. The circuit save and its ordinary dye choices are unchanged.
Compare the portrait and three walking directions in `madder-cloth.jpg`,
one stride in `madder-walk.webp` and the next journey in `madder-return.jpg`.
The test reloads the worn look, restores the original pixels and reloads
again to check that all three carriers retained the unlock.

### Orchard, timber and mineral yards

`harvestYards` in `basin.js` gives six load positions per site, relative to
the road end. Keep their order stable. The same index identifies the painted
cell, the worker's claim and the bit set in `site.picked` when lifted.
`nextHarvest` chooses the nearest unclaimed load by walking distance. It
subtracts the worker's lane offset from the destination. The last eight
units are within arm's reach. The route at Bog oak bends around the fallen
sower. Workers retrace their own path before rejoining the road.

An order to return or change destinations releases an unfinished claim
immediately. Keep the path until the citizen gets back to the main road.
Stock drops only on the pickup tick. A late departure can cost the return
load. Before repeating a trip, `timeForHarvest` includes the walk to the
nearest available load in both directions. The actual claim is made at
the road end. Another worker can reach it first. The extra walk delays
the first available shield lens to Basin tick 702 in the 15-person voyage.

Silver keeps its six loads between the keeper and the furnace. Leave the
road clear for the keeper's longest shove. Each new Silver site records
`furnaceYard: true`. Older expeditions lack that field and keep the roadside
arrangement until departure, including the first lens at tick 680. Use
`yardPositions(site)` for both painting and pickup routes. The site's
stock and pickup mask refer to that layout for the whole expedition.

`art/harvest.js` paints the fixed structure once in a 900×420 layer at
3× with its road end at (150,116) in world units. The six transparent load
cells are 144×128 at 4× with the foot at (18,26). Smoke drifts above the
Silver furnace and Pitch kiln independently of stock. Rebuild the terrain
after moving the orchard or pitch groves in `art/basin.js`.

`harvest.cjs` records the eight sites in `dist/harvest.png`. The rows of
`harvest-pickups.png` are Pears, Cider apples, Bog oak, Amber, Silver, Tin,
Resin and Pitch, with six loads, three and zero. It checks the drawn count
against cargo and ground stock, reach at the picking pose and reassignment
on recall. The three-worker cider clip starts at 525 and covers 84 frames
at 15 fps. The remaining thirteen sites still collect at the road end.

At Iron and Copper, `drawOreWagons` in `art/river-yard.js` draws two wagons
beside the mine entrance. The near wagon empties first. Each holds up to
three loads. `paintOreWagon` uses the same mineral colours as the basket
in `art/cargo.js`. Cache by ore, load count and wagon position. The empty
frame keeps the wheels and the inside of the box. In `sortie.cjs` two
groups of three leave 64 ticks apart in addition to their usual departure
spacing. Compare the remaining loads with the goods in hand at each pickup.
Read `dist/mine-wagons.png` from full to empty, Copper above Iron.

`art/spring.js` paints the bath relative to the Opal road end (912,1809).
The shell and columns are sampled before the water goes in. The reflection
reads one row at a time from that copy. `art/river-yard.js` adds the moving
water under the bowl at (44,−257) and six removable lots of rough opal.
The lip is 46 units above the splash. Keep the spray within the site's
culling bounds in `drawBasin` when changing the fall.

`checkShore` in `art/basin.js` tests all three foot lanes of every Basin
route against the Slate and Opal water outlines during `regions.cjs`.
It samples at most one world unit apart. It doesn't check the river,
walls or foliage. Check those against the moving crew in the viewer.

`art/tarn.js` paints the western lake relative to the Slate road end
(−1533,689). `paintTarn` samples the far bank after painting the chapel
and trees. The lake path clips the reflected rows and supplies the bank
points. The view ends in open water on the left. Keep the western edge
of the path outside the canvas or it will grow a strip of reeds.

`tarnWater` in `art/river-yard.js` draws small rings at the moorings and
moving highlights below the chapel. The boat and the pier are scenery.
The party walks along the south shore to the six stacks of slate. A stack
holds 13. Keep the near ridge west of the last point on the road and the
eastern outcrop clear of the bend.

`art/winding-house.js` bakes the Lead yard around the last point of the
eastern road. `drawOreCable` in `art/river-yard.js` draws the two wires
and hangs the empty tubs at t = 0.28 and 0.73 on the upper curve.
The rollers follow the tangent. Each hanger pivots independently in
the wind. The reaper hits the ground 11 ticks after `site.fall` and
the nearer tub swings first. The wheels stay still. Keep 320 units of
clearance above the site when culling the cable. The ingots use the
same cell layout as the glass piles. `basin.cjs` checks each pickup
against the stack count and verifies that 42 lead reaches the quay.

`paintRiverYard` in `art/basin.js` bakes the salt pans and the broken
glasshouse at the road ends. `art/river-yard.js` draws the moving reflections
and keeps the stock separate. Each `riverSheet` has six 96 px cells. Draw
each at 32 world units with its foot at (16,24). The last entry in
`riverLoads` leaves first. The glass piles hold 16.
`basin.cjs` counts drawn cells before and after pickup,
compares them with the cargo and checks that a load reaches the quay.

`art/post-house.js` paints the eastern post at (2832, 439). The clearing
in `woodland` includes the crowns below its approach. The three lamps
use the same origin at runtime. `postTraffic` checks for citizens east
of the last shared waypoint (x = 2490) on Quartz, Lead and Hemp. Those
roads all stay east of the threshold after crossing. If a road doubles
back west, switch the test to distance along that road.
`basin.cjs` captures the split at tick 585 and checks that the lights
go out on return. `east-post.webp` runs 40 frames at 20 fps.

`art/hamlets.js` paints three farmyard additions. Their origins are
the wool hall (−1320, 148), orchard cellar (−1104, 1150) and Pitch
lookout (2150, 1423). The hall and cellar are scenery. The sheep pasture
still owns the wool. Pass each painter as the fourth entry in the yard
table in `art/basin.js`. `tools.detail` restores the landscape seed after
each yard. Rebuild the ground with `regions.cjs` and check the 4× crops
`basin-wool-hall.png`, `basin-cellar.png` and `basin-lookout.png`.

The lookout mast at (19, −150) and gallery windows at y = −71 share
the `pitchLookout` origin with `drawPitchLookout`. The pennant follows
the fractional world clock. The gallery lights when a citizen on the
Pitch road reaches y = 1318 and stays lit while anyone is beyond the bend.
`basin.cjs` sends three citizens to Pitch and records `pitch-gallery.webp`
(50 frames, 560 × 320, 20 fps). The first light appears on frame 24,
counting from zero. The default fifteen assignments leave that road empty.

`art/salt-house.js` places the boiling house against the two kiln
towers at the Salt road end (1539, 493). Keep the aisle between the
platforms clear. `saltHeaps` in `basin.js` locates the six loads in
left-to-right order. Each holds six salt. The same bit in `site.picked`
clears the heap and dims its hearth. Bits 0 and 1 control the left
hearth, 2 and 3 the centre and 4 and 5 the right. The hearths convey
remaining stock. They don't create more salt.

`green.cjs` checks where each of six workers stands when picking up a
different load. It also checks that the lone carrier banks 24 and stays
aboard when the last round trip would run past departure.

`art/quarry.js` paints the eastern quarry relative to the Quartz road end.
`regions.cjs` loads this file only for the terrain bake. The cliff and
aqueduct must be in place before sampling the reflection. The pool path
clips the reflected rows and sets the shoreline for the reeds. Keep the
approach from the southwest clear of the near bank. The crew follow the
road past the pool; neither the water nor the mine interior is traversable.

`quarryWater` in `art/river-yard.js` uses the same local coordinates. The
water leaves the last arch at (−300,−126) and lands at (−277,20). The
falling highlights, spray and rings use the interpolated simulation tick.
The six crystal clusters each hold 11 quartz. Moving the spillway also
requires checking the culling bounds in `drawBasin` at 4× zoom.

At Wool, `art/basin.js` paints the enclosure around the last road point.
`art/fold.js` places the bench and flock relative to that same point.
`foldFlock` records each animal's foot position, bearing, size and grazing
phase. Grazing uses the interpolated world tick. The sheep stay in place;
they have no pathfinding or production cycle. Each roll on the bench
represents seven wool. A pickup reduces stock before the carrier returns
to the quay. `basin.cjs` checks both transfers.

The Basin tree studies keep the trunk at (120,198). Leave room on the
right for the shadow: a 98-unit tree casts shade out to x=294. Draw the
whole 312 × 256 study at the tree's scale. Check the south edge of the
wood above the pasture in `dist/fold.jpg` for clipped shadows.

`paintCurrent` takes the same outlines as the two meadows. It clips the
reflections to the channel and follows each shore for the rush beds. Its
separate seed keeps changes to the water from moving the villages. The
river wakes move below the five interior piers. Inspect
`dist/crossings.png` at 4× camera zoom and `dist/crossing.webp` (75 frames,
448×180 at 30 fps) for the four workers on the freight bridge.

`regions.cjs` bakes `art/basin.js` through `paintBanks` to a 5760 × 3240
WebP for the optional view. A ledge has one clipped surface from crest to
toe. Paint the beds across its full width before placing vegetation. Check
the ridge above copper for repeating seams in `basin-copper.jpg`.

`art/woodland.js` paints seven variants each of silver birch, ridge pine,
fir, larch, copper beech, oak and bluebell thicket during the terrain bake.
Each study is 312 × 256 with
the roots at (120, 198). Pass a local seed to `study` when adding a new
tree so changes to its branch count leave the next settlement in place.
The regional palette reuses the existing root positions. `woodland` in
`art/basin.js` checks the new canopies against the curved site roads
before drawing. The viewer loads the same single terrain image.
The central woods use `clearings` to thin the stand from full crowns to
bracken, then open ground. On the east bank, `blossom` selects from the
three flowering orchard studies supplied by the ground painter. On the
west road, oaks meet ridge pines above the clearings. The fallen oak at
(−300, 724) belongs to the glade and carries no stock. The ground goes
down before the surrounding trees. Inspect `basin-west-oaks.png`,
`basin-bluebells.png` and `basin-east-blossom.png` at tick 820 after
running `regions.cjs` and `basin.cjs`.

On the eastern ridge, `hollows` thins the canopy and `sun` locates pockets
of larch. A null tree leaves the ground exposed. Make that choice after
sampling the root's size and species so the next tree keeps its place.
Compare `east-post.jpg`, `quarry.jpg` and `foundry.jpg` for continuity along
the fork. Keep the branches clear of the keeper and the head of the road.

For matching detail crops in `dist/lock-basin.webp`, take 780 × 350 from
(510, 1400) by the western tarn, (4620, 1320) above the foundry and
(920, 2100) on the southern road. Check the pale trunks against the
shore, the pine crowns behind the chimney and the beech forks beside
the footpath. Compare with the full valley in `dist/basin-820.jpg`.

`basin.cjs` checks assignments, retreat, assistance, late cargo loss and
zoom. It captures the overview and gangway detail at tick 820, the mine at 337 and 60 samples
of the same encounter at 20 fps. The normal expedition still uses its own
routes and encounters. Standalone Basin orders, site stocks and wounds reset
on reload. In a voyage the same fields travel with the save.

`fall.cjs` follows an archer at Opal through the fifth hit at field tick
640. Compare the 48 frames in `fall.webp` with the six enlarged poses in
`fall-detail.png`. Viewer mode 13 uses the hurt cycle for timing and draws
miniature mode 14 at both densities. The knees follow the hip and ankle
separation. Toe roll precedes the open hand reaching the ground. The last
pose holds until the seven-tick fade. The recovery resets both positions
so the camera never interpolates a body across the valley.

The same capture records the automatic retreat at Opal. In `pursuit.webp`
the camera stays still from tick 654 through 677. Compare frame 30
with the last two steps before impact. The running citizen turns away
and falls in that direction. The 72 units of reach are measured along
the road from the deposit. A runner covers 66 units during the 20 steps
before a fresh strike resolves. Fighters can draw the drake away until
the final five ticks of its charge. A killing blow can interrupt the dive.
The save carries the existing target reference, charge and road position.
The renderer uses the same aim for a runner and a standing fighter.

The drake starts a pursuit only if it can reach the runner at contact.
In the `aim-view.cjs` escape sequence the sword scout leaves first.
At 535 the warning moves to the archer. After both leave, the drake
cannot cover the remaining distance in time. Check that neither scout
has a chevron at 540 or when the sword scout passes 72 units at 556.
At Copper, compare the two `banked` frames with the first scout using
Bow and Musket. The second scout has the same retreat rule in both.

The upper deck has twenty rises and the gangway approach has eight.
`deckFlights` in `deck.ts` sets the run and rise for both the painted
oak steps in `paintCitadel` and the poses in `deckPosition`. Bake with
`build.cjs` after a change. The first endpoint is the top. The feet
move down to the right here and down to the left on the Sun Steps.
Boarders and postal workers take opposite sides according to their
direction, easing into a six-unit offset over the last 22 units on
the landing. Workshop paths that lack a transfer or post route stay
in the centre. Use `deck-foot.cjs` for the court crossing at tick 102
(396×202, 80 frames at 20 fps) and checks of the loaded, boarding
and unloading poses. It measures the anchors actually used by the
outfit. Across 641 samples the largest distance from a tread was
0.47 vertical pixels and the largest movement in stance was 1.18
pixels at 1920×1080.

The ordinary boarding stair uses each traveller’s distance from the
bottom step. The last three stops of an upper route are the foot, the
top and the berth. Keep that order when adding routes. On approach,
leave 22 units behind the previous position of the next climber. The
upper stair uses the saved path positions. Run `traffic.cjs` for 72 frames at
20 fps starting when four citizens are on the stair. Lower deck traffic
can still cross in front of the queue. The Basin uses its own smaller
flight and only admits one worker at a time.

On the lower deck, `scheduleDeck` gives longer walks first choice of
a time at the head of the gangway. Through 20 citizens the target separation is six ticks.
A shorter trip can take five or four ticks of separation if needed.
When none fits before the longest walk ends, it leaves without waiting.
For larger crews, reserve four ticks and extend boarding as needed.
Keep 16 units clear on the ramp when the upper stair fills.
Only people still at their origin can be rescheduled. The save stores
remaining ticks in `transfer.wait`. Older saves leave immediately.
Keep the lower head at (785,402) and the upper foot at (697,402) in
sync with `deckSlot` if either flight moves.

`deckPoint` carries through traffic behind the berths and in front
of the winch. Both stride and projection sample that curve. The
longitudinal distance and the landings on each tread stay unchanged.
Run `lower-deck.cjs` for the two 384×180 clips at 20 fps. The first
starts at tick 1835 and the second at 5408. The PNGs sample eight
frames each. In `crossing.cjs` a pair counts once per tick when the
feet are less than 14 units apart horizontally and 17 in depth on
the lower deck. Over seven departures this fell from 3651 to 899.
The longest continuous close pass lasted nine ticks. These are
route positions before the stair offset, not a count of obscured faces.

### South fields

`art/south-green.js` measures from the Barley road end at (−127, 1690).
The wind pump stands 254 units east and 110 south of the sheaves. The
pond supplies the surrounding fields. The pump is scenery and has no
effect on stock or milling orders. The crew processes grain at the north
bridge.

`regions.cjs` bakes the shore, cart track and tower after the other
landmarks. The pond outline goes through `checkShore` for all three
walking lanes. Keep the origin shared between the bake and `drawSouthGreen`.
The live pass draws the water and rotates four copies of a cached sail
around the cap. The wind varies with the fractional Basin clock.

### North bridge mill

`canMill` reserves the single hoist for one barley carrier. At the quay
`stepBasin` switches to `world.mill.road` without banking anything. The
last point (1137,327) places the worker at the rope. This path has no lane
offset. After 36 ticks the bundle changes from 8 barley to 12 flour. A
recall before that tick keeps the barley. The deposit goes to the original
field or the mill according to what came back. The expedition tally counts
the delivery once. Flour currently has no second recipe or campaign save.

`art/headrace.js` caches the building and stone yard at twice world
resolution and the wheel at three times. The origin is (1199,318); the axle
is (48,−20) from there. Both rims turn together once per 240 ticks. Keep
the waterline mask fixed. `drawBridgeLights` places the lanterns over the
wheel and below the walkers. Rebuild `regions.cjs` after changing the baked
bridge; the lantern bases and willow belong to the ground painting.

`basin.cjs` checks the quay transfer, processing tick, completed delivery,
recall on tick 35 and the playable `?basin&mill` start. Compare
`mill-approach.jpg` with `basin-north-bridge.png`. `milling.webp` has 80
frames at 360 × 202, 20 fps. `milling.png` shows four samples.

Ordinary animals and road guards grow by 2.5% at each of the four
health increases. Both ranks use the same multiplier so a leader
remains larger. The road camera and citizen scale stay fixed.

### Basin combat

`basinStyles` in `world.js` gives the stopping distance along the road and
the timing in tenths of a second. The default is Sword. A wound cancels
an unfinished wind-up. A shot already in `world.shots` resolves at its
arrival tick even if the caster is hurt or recalled. Survivors walk the
remaining distance before gathering. Briar holds the enemy charge for
five ticks with the default tool. A thorn switch holds for nine ticks,
a briar staff for ten and an elder staff for fifteen. A second hit cannot
extend an active hold. The carbine, musket and long musket take two, five and
eight ticks off the recovery respectively.
The release pose and projectile travel time stay fixed.

`art/sortie.js` stores poses as phase, hip shift, height, lean, hand x,
hand y and angle. `miniature` draws the tool at the near palm and passes
the far hand in local coordinates. `sortieCycle` samples long attacks at
30 poses per second or better. `detailedFigure` caches by style and phase
as well as outfit. The source poses use the side bearing during a fight;
the approach uses the existing three walking bearings. The smoke and
missiles draw behind the party. Impact positions follow `drakeBeat` and
`keeperBeat`; machines share the hull centre in `enginePose` through the
charge, recoil and collapse. The last road segment sets
`site.west` for machines and drakes. When a machine guards a westbound
road, `drawBasin` reflects its pose about the road end and `basinTarget`
puts the impact on the same side.

The Last Basin row in Inspect uses the same `harvestLoad` art as the
carrier's bundle. The quay records the resource and amount on unloading,
including flour after processing. Departure replaces the previous receipt.
The receipt counts personal deliveries before city spending and spoilage.
Older mid-trip saves group unitemised deliveries under Earlier cargo.
Compare `broadcast-home.jpg` with the siege view for the same citizen.

On ordinary landings, `huntEnd` measures the last stretch in road units.
The saved `basinStyle` belongs to the citizen. A missing choice keeps the
13-tick sword cycle. The other styles read `basinStyles` in world.js.
A pack stores each shot's origin, owner index, rank and arrival tick.
Stagger cancels preparation. After release the shot can land through
stagger while the hunter remains in the fight. A recall or rank change
forfeits pending damage. Only a resolved impact consumes a tusk. Briar shares the Basin charge hold.
The renderer takes each rank's target from the painted pose on that
frame. Those coordinates never feed back into damage or saving.

Run hunt-test.cjs for a save in flight and hunt.cjs for the two trails
at tick 737. Compare hunt.jpg with hunt.webp (60 frames at 30 fps).
The nine samples in hunt.png cover all three ranged impacts.
The rows in hunt-guards.png show the reaper, drake and widow, then
the sower, keeper and dredger. Check the gap between the hunters as
they emerge from the fog at Pale Mere.

On the plain `?basin` page, `bindBasin` reads and writes one local preference
per citizen under `idlin.basin.style.v1:<name>`. Only keys in `basinStyles`
are valid. Extra query parameters isolate encounter studies from these
preferences. If storage fails, the Following card says “Session only”.
The saved campaign, ammunition and equipment economy remain separate.

For gathering, deck work and carrying, `miniature` keeps the hands free
and calls `paintTravelKit` in hip coordinates. The far layer goes behind
the coat on the side and approaching bearings. The departing view puts
the gear over the cloak and under the nearer arm. Sword keeps its original
unarmed work frames. The bow has a quiver and two bindings. Use the same
stave as the combat pose. Check the three bearings in `sortie-carry.png`
and the live return in `sortie-return.webp` (90 frames, 360×164 at 30 fps).
The latter follows the middle carrier for the capture only.

Use an old black-powder musket for the Basin's heavy ranged style.
The walnut has a broad heel and dark grain. Break the reflection on
the iron into short strokes so it stays dull beside the worn brass.
The leather sling settles after the shoulder has moved.
The flash lasts less than a tenth of a second. Smoke catches the light
along its upper edge and clears over 1.4 seconds. A thin wisp separates
from the rolling cloud. Check the plume against
the trees at Copper: separate bright beads read as a spell. Reserve the
coloured trail for Briar.

`sortie.cjs` checks the Copper encounter and the delay to the Amber bite.
The reference page plays `sortie.webp` then `sortie-finish.webp` (84 frames
each, 400×192 at 30 fps). `sortie-poses.png` shows three close views per
style. The audio check verifies scheduling only.
The musket close-up in `sortie-musket.webp` runs through one full cycle
(108 frames, 224×144 at 30 fps). The capture checks the outer column
for clipping. Keep the painted tip and the release pose in `art/sortie.js`
in sync with the effect through `powderOrigin`. It projects the same local
point for either facing. Smoke stays in world space during recoil.

### Nightwing siege

`ward.ts` makes three flights of 60. Their first hits are at ticks 2120,
2310 and 2500. Each arrival is resolved once by `stepSiege`, after movement
and deposits. From visit six the last wave on even visits and the middle
wave on odd visits strike within six seconds. Loaded flights retain their
saved arrival times. From tick 1930 through 2619 a citizen at home and out of delay
adds one charge on the working stroke of a 24-tick winch cycle. At Engineering 25 the stroke gives two charges if the shield
has fewer than eight and the reserve is empty. It earns XP once. The 20 deck
positions in `wardStations` use Basin coordinates. Extra winches fill the painted rails
from the foredeck to the upper deck. The shield starts with
room for 25 charges. `lensAvailable` checks the delivered totals at the
amber and silver sites. B toggles the order until `wardStart` (1930).
On that tick the lens costs one amber and two silver and raises capacity
to 29. It adds no charge. There is no other spending before the siege.
An ordinary moth needs one charge and a matron needs two. A shortfall drains
the reserve and spoils up to the full cost from what is already aboard.
`world.banked`, `site.banked` and each citizen's `saved` count deliveries.
Use `wardStock` for the town balance after `siege.spent` and `siege.spoiled`.
`world.lost` only counts cargo
left ashore. There is no item-by-item storage model in this trial.

`home` is a return order, not proof that the citizen has reached a winch.
`wardRoute` projects the ship's gangway and stairs into the Basin. Each
worker walks up to 2.65 units per tick along `deckPath`. Up to 20 citizens, the
upper workers queue 13 units apart and reserve the stair individually
until they reach a station or step back onto the ramp. See `crossing.cjs`.

Above 20, `ward.advance` checks the shared approach before a worker
leaves the quay or a winch. Climbers follow one another up the flight.
Both decks keep at least 13 units between walkers on the ramp. The
back rail needs two extra strides when its path crosses the stair in
projection. The painted stair and all winches stay in place.

At a large landing, citizens waiting to set out stand in two files on
each of the five roads. A recall can send them back to the ramp before
they leave. The files also take groups returning empty-handed before
the siege. Deliveries continue straight to the gate. Each scout keeps
their road, side and place in the checkpoint. When a place opens, only
the people behind it in that file advance. A step of 13 units takes six
ticks. The walk to the ramp uses the centre of the road.
Two people waiting at the gate hold the heads of the files. A recall
can catch walkers inside the first places. They approach in order of
distance, with Pears and Flax sharing the last bend. A paused approach
keeps its position across a restart.

`quay-test.cjs` checks the opening recall and a second run recalled
at tick 300, including a restart while a scout joins the file.
`ward-view.cjs --quay` compares live and replay frames at both widths.
The empty crop marks the waiting places for inspection.

A lone walker or the last worker up a clear ramp can turn immediately.
A worker with others behind them finishes the walk before turning.
When both ends want the ramp, a request to go ashore lets the current
column clear. The first tick a departure holds the quay is saved as
`holdSince`. Cancelling an unused reservation gives the quay its turn.
Overlapping requests share the same 160-tick limit on clearing the
walk. Once the descent starts, other workers have 30 ticks to
join it. After the last one steps off, the quay has priority for 90
ticks, enough for up to 18 admissions. An empty queue yields to the
other side. The expedition stores the two deadlines as `leaveUntil` and
`boardUntil` so a restart cannot renew a turn. A returning order during
a descent still takes the worker to the quay if people are waiting.
Late trips can still miss departure. A stopped file from an older save backs down the
ramp if it would otherwise meet a descending worker. The last two deck positions in the
checkpoint give the direction of travel, including after a restart.
A worker only contributes at the last point, after
unloading. On reassignment they must walk to the foot of the ramp before
making progress on their next road. The three road lanes converge over
the last 35 units for crews through 20. Larger crews walk down the
centre for the first 220 units from the gate, then fan out over 35
units. `ward-view.cjs --opening` shows ticks 30–80 with no orders.
Keep the upper stations behind the stair head and the
lower stations out of the passage to the ramp. `wardMachinery` draws the
shafts behind the workers and the foreground railing covers their feet.

`art/nightwing.js` builds two sets of 24 transparent frames on demand.
The wing pigment follows the veins from the thorax and fades at the
edge-on pose. Check all eight samples in `dist/nightwing.png` before
watching the flight against the city in `dist/siege.webp`.
The thorax is at (96, 100) on a 224 × 192 plate. `mothFlight` returns world
coordinates for the body and shield contact. Both bearings use the same
profile with the incoming side set by the flight. A deflected moth tumbles
outward; one that gets through dives toward the stores. The simulation owns
`turned`. Flight paths, winch hands and sparks interpolate between ticks.

`amberLens` in `art/nightwing.js` clips the rising mast at the glasshouse
ridge (687,336). Each leaf has a lit and unlit drawing. The four insets
show charges 26 through 29. `dist/lens.webp` starts at tick 1929 (76 frames,
312×208 at 20 fps). `lens.png` samples deployment and `lens.jpg` shows the
charged lens just before the first impact.

`siege.cjs` checks every approach against the canopy and runs the same crew
four ways. Without orders, five moths get through and spoil 6 of 279 goods.
Recalling the pear picker at 1990 leaves three breaches and 272 of 276 goods.
The flywheel order in `ward.ts` draws on prior stores at field tick
1930. This happens before the first shield stroke. It leaves the current
haul and the lens budget alone. A full shield diverts each working stroke
to the reserve until all 6, 9 or 12 sockets are lit. At contact the clutch pays
only the shortfall needed to turn a moth. A weak reserve is retained
if the combined charge cannot stop it. Installation persists on the town.
Speed, angle and stored strokes belong to the expedition. The painted
crank pin follows the shaft and the sliding end keeps the rod 27 units long.

Run `flywheel.cjs` for deployment and discharge on the second stop and
the extra row of sockets on stops three and four.
Compare `flywheel.jpg` with `reserve.webp` at frames 0, 12 and 50.
In `crossing.cjs` the second stop loses six goods without the wheel
and zero with it. Both runs leave the lens off. The test also follows
the wheel to the third stop. Run `owner-test.cjs` for sender permissions.

The lens alone leaves two breaches and 273 goods after spending three
and losing three. Combining the orders turns all 180 moths and leaves 273.
The stair test reverses an assignment on the steps and checks the worker
count as the citizen leaves and returns. `siege.webp` and
`siege-recall.webp` start at 2200 (90 frames at 30 fps). `siege-contact.png`
compares frames 42, 54 and 78. The timing sample runs 120 frames at each of
1× and 4× after 15 warmup frames. This covers the 15-citizen Basin only.

## Expedition contracts

`world.js` chooses a stop with `regionIndex(town, ahead)`. Zero means the
current landing and one means the destination. `newPacks` makes the actors
for that stop. `waitingPacks` places them before arrival so they also appear
while travelling. `road.js` and `view.js` call the same `clearing` painter.
`smoke.cjs` and `pace.cjs` pin the old two-stop route for timed checks.
`expedition.cjs` uses the normal route. It advances real town ticks, including
later trips when the first party takes its loot home before the elder fights.

| Stop             | First trail          | Far trail                              | What reaches the quay                               |
| ---------------- | -------------------- | -------------------------------------- | --------------------------------------------------- |
| Orchard Lock     | Hart                 | Reed herons                            | River glass and feathers                            |
| Rimewater        | Hart                 | Lynxes                                 | Pelts for tailoring                                 |
| Calder Works     | Reaper               | Furnace drakes above the hot runoff    | Reel bearing, governor, copper or enamel scale      |
| Pale Mere        | Hart and giant otter | Mere widows in the freezing fog        | Otter fang, lake or moon pearl                      |
| The Sun Steps    | Seed drill           | Aqueduct keepers by the collapsed road | Seed wheel, metering gear, laurel pin or sun brooch |
| Rimewater return | Dredger              | Lynxes                                 | Winch drum and capstan                              |

The reaper still sweeps a field in front of its reel. The drill stamps rows
with its tines. The dredger drags a bucket over the ice. `fieldEngines` owns
shell and core health, warning time and the two salvage names. `drawEngine`
in `art/engines.js` takes the interpolated herd origin and distance remaining.
The ground is the foot baseline. The cached 3× shell uses a local origin at
(110,138) on its 220×180 plate. Keep the front tool and exposed drive separate
from the body. `charge` counts down, `rush` marks contact, `lastHit` recoil,
`entry` shell release and `spent` the wreck. Test both states of the shell
against the horizon. Don't move planted feet with the rocking cabin.

`bankGuards` gives the drake a dive, the widow a long chill and the keeper
a short shove. Each uses the hunt target and interrupt rules. `art/guards.js`
draws onto a reusable transparent 2× surface with the ground at (112,152)
in local units. Pass a world clock in ticks including the render fraction.
The elder arrives from behind the first body over `leaderApproach` ticks.
The common furnace drake is a small species. Its head reaches a hunter's
thigh and its wings reach the shoulders. `commonDrakeSize` sets both body
and shadow to 0.52 of the elder. Both ranks use the same foot origin.
`art/drake.js` draws the right-facing pose for sites west of the final
approach. The bite reaches 53 local units right or 62 left from the feet.
Pass the current target in the same coordinate system as the feet. At
`rush`, save its position in `landing` for the next ten ticks so a new
target cannot pull the recovering drake sideways. Compare `amber.webp`
(90 frames, 256×144 at 30 fps) with `drake-rush.webp` for the opposite
bearing. Both enter diagonally. The keeper turns left and the widow lifts
her gaze towards the bank. Guards stay within their sites.

The left-facing drake turns towards the viewer during the elder's
entrance at Calder Works and the Opal climb. In `drakeBeat`, `glance`
leads the muzzle and crest, `bank` opens the far wing and changes the
foot positions, and `trail` carries the tail below the near wing. All
three return to zero before the bite lands. The elder enters 16 units
to the right of its resting position and 39 units farther back. At full
spread the wing still needs room beyond the feet.

`bank.cjs` records 54 frames at 30 fps per scene. `spring-bank.webp`
shows the Opal character layer from tick 528 at 360 × 300.
`elder-bank.webp` shows the 424 × 276 gameplay crop
from tick 4814. Each has a six-frame PNG beside it. Check the trailing
claws below the breast and the gap between the upper wing and the
screen edge. The capture checks both sprite boundaries and the right
camera edge during entry. Only these two movements use the quarter
turn. The other drake encounters keep their side views.

The left profile keeps one skull and three-stop wash through the turn.
The muzzle drops six units and swings nine towards the cheek. The eye
travels six. The lower jaw pivots at (−4, 2) and shortens with the
snout. The far horn rises behind the crown and the second nostril
widens as the nose turns. The right profile has its own drawing.

Use `spring-bank-face` and `elder-bank-face` in the gallery at 30 fps,
then ¼ speed and step with the arrow keys. Each PNG shows all 54 frames.
Check Opal frames 3–4 and 44–45 for the cheek stripe and jaw. At each
crossing of 0.12, 0.28 and 0.65 in either direction, `bank.cjs` holds
the pose and paints at ±0.0000001 around the crossing. The summed
absolute channel difference divided by 255 must round to eight or less.
Each frame also checks opacity along the first 30% of the neck.

Keep paint attached to the part that carries it. On the drake, each
`neckStation` returns a point and tangent between the skull and shoulder.
The scale rows overlap more as those anchors come together. Keep the
variation in each row fixed across poses. `bank.cjs` checks all seven
row positions during both turns. Inspect the marks just below the jaw
at half speed as well. A test of the centreline cannot catch sliding
paint inside a correctly placed outline.

On each wing panel, interpolate between the two bounding quadratic ribs.
A vein at fraction s takes that fraction of the gap between the control
points and between the tips. Both ribs start at the wrist. On the near
wing of the spring drake, the four gold spots follow the middle vein
(s = ½) at t = 0.45, 0.53, 0.61 and 0.69 along the curve. The outer panel
narrows at the wrist and uses 0.54, 0.59, 0.64 and 0.69. Keep those
coordinates fixed through the bank. A straight line from wrist to tip
cuts across the panel during the dive. As the wing folds, `ribGap`
projects each centre onto the neighbouring spars to bound the spot size.

`bank.cjs` reads the brush paths in both bearings at 30 fps for 54 frames
from Opal tick 528 and Calder tick 4814. It checks the vein curves and
spot centres against the ribs within 0.000001 drawing units and samples
each rib at 101 points for clearance from the solid 2.2-unit stroke.
It checks 32 points around each spot, expanding both radii by 0.1 units
inside the clipping path to catch marks cut off by the scalloped edge.
Compare frames 0, 18, 48 and 53 in `spring-bank-bearings.png` and
`elder-bank-bearings.png`. Watch the turn studies in the baseline gallery,
then open each for quarter speed and step with the arrow keys. Look for
paint crossing a spar and for marks disappearing under the trailing edge.

The tail marks follow the cubic spine.
Each leg has two painted segments. The scales use segment coordinates and
the shading projects the overhead light onto those axes. During the climb
the front wrist folds first. The hind foot follows and curls farther back.
Keep the chest and tail clear of the floor when folding the legs on a fall.

Run bank.cjs to inspect dist/drake-feet.png. The two bearings each show
rest, leap, impact, recovery and collapse, with enlarged crops underneath.
The study samples 73 poses per bearing against the ground at y=304 on the
guard surface. It checks the lower silhouette within 46 units of centre.
Use the live bank strips for the timing of each foot against the wing beat.

The skull and shoulder carry their own local grain. A single texture clipped to a moving silhouette
stays fixed while the skin moves through it. The drake's lower jaw turns
at the cheek. The palate fills the opening between chin and muzzle.
Check the last two frames in `spring-bank.png` for the open bite.

The guards have no shared grain overlay. `clothThread` in `art/guards.js`
places short strokes along the same quadratic used for each long fold
on the keeper's mantle and the widow's gown and veil. The shield engraving
and surface wear share the projected width of its bronze rim. Check the
bird during `keeper-collapse.webp` as the shield tips onto the terrace.

At Opal, `springDrake` adds a climbing turn to the common drake. Its feet
move back 48 units and across 54 in guard coordinates. The wing stroke
continues during a Briar hold, but the dive waits for the charge to resume.
The shadow follows the feet and fades with height. Use `drakeBeat` for
both the drawing and the shot endpoint. On a lethal hit `basinHit` saves
`finalCharge` before clearing the countdown. The fall keeps that ground
position even if the last hit caught the drake in midair.

The two heads have separate profiles. Keep the bite points fixed when
changing the shapes of the jaw or snout. The shoulder plates overlap the
near wing root, and the curved spur sits at the moving wrist. The membrane
clips the ribs and veins. The tail's highlights follow the same curve as
its outer edge. All four surfaces use the cached pigment from `portrait.js`.
Keep the brush coordinates relative to each part so the pigment follows
the wing stroke and the jaw.

`basin.cjs` writes `spring-poses.png` from the transparent guard surface
before the scene scales it down. Read across at ticks 528, 535, 536, 541,
543 and 544. Compare the upper wing clearance at 535 with the folded
membrane at 544. The study enlarges the drake relative to the landscape;
use `spring.webp` for the encounter with the party.

`art/widow.js` separates the pose (`widowBeat`) from the figure (`paintWidow`)
and the ice on the ground (`chillIce`). For a head change, run `widow.cjs` after
`bank.cjs`. Inspect all 36 frames in `widow-face.png`, including frames 6–22
where the eye opens and she raises her chin. Compare the same movement in `veil-entry.webp` at
game resolution. The enlarged pass calls the same painter at four times
the sampling density, centred on the head. Keep the entire profile on one skull pivot.
The eyelid moves first. The chest follows the head and the veil settles
last. The earring swings from the lobe under gravity. Keep the throat below the ear, with the collar
on the chest when the head tilts. Check `widow-cast.png` and `widow-sink.png`
for extension and flexion. The horizontal cut in the last two sinking
poses is the water plane. Use the gameplay clip to check the ripple.

The hand draws back to the face before
the cast. Five ticks before impact, cracks start tracing the path to the
hunter. Project the saved `landing` through `snowStance` once to match the
feet on the bank. An interrupt records `interruptedCharge` so the arm can
recover over five ticks without finishing the spell. A hit sets `chilled`
and `icePoint` on the hunter. `rimeAtFeet` follows the stagger while fighting;
if the fight ends first, the ice melts at the original point. The veil sinks
before the reed crown. The fog on the approach uses eleven samples along
the slow stretch and a shared translucent brush in `art/trades.js`.

`art/keeper.js` uses the same target and contact convention as the drake.
On approach the keeper changes support at 24%, 50% and 74% of the
ground distance. For each foot, subtract the moving root from its planted
world position before drawing the boot. The shield widens as it turns
towards the viewer. Project the bird and scumbling with the rim.
Compare the 36 frames of `keeper-entry.webp` from tick 7987 with
`veil-entry.webp` from 6519. The widow floats into her turn. Follow her
eyes and the separation of the wrists, then the trailing crown pendants.
Both studies use the transparent actor pass of the live circuit at 30 fps.

The keeper lowers into the shove eleven ticks before contact. Up to 16
drawing units on level or descending ground, the rear boot stays planted
and the front foot
takes the step. Longer runs start up to eight ticks before contact. The
trailing boot passes first. Reverse the step order when backing up at Tin.
Limit each pair of steps to 48 units of travel. Allow 22 across the lane
downhill and 10 uphill, where the planted boot has farther to reach.
Subtract the body's displacement on both axes from the fixed footprints.
Only the height of the swinging boot contributes to the bounce.
The keeper retraces the steps over nine ticks using the saved landing.
Briar holds the stride until the countdown can advance. A keeper killed
during a shove keeps the beat and aim in `lastShove` for the 13 ticks
of the fall. This lets the next guard acquire a new target while the
first folds in place, even across a reload.

In `bank.cjs`, check the common shove at 7965 and the elder at 27220.
Play `keeper-common.webp` and `keeper-elder.webp` at 30 fps, then step
through contact at frame 24 and compare the PNG sheets. In Silver,
`keeper-view.cjs` records the short and running shoves at 20 fps in
`keeper-sword-feet.webp` and `keeper-briar-feet.webp`. Contact is frame
28. At `rush` the body root is 43 local units to the right of the hunter.
The shield centre is 30 units left of the root and its rim reaches the hunter.
Keep the target in world coordinates on the Sun Steps and in site coordinates on the Basin, where
one guard unit is 0.55 map units. The common keeper wears blue-green cloth;
the elder has a red crest and a sun above the water bird. A fall bends the
knee before the torso folds over and the shield lands on its side.

`art/reaches.js` paints the banks at build time via `regions.cjs`. To add a
stop, register its WebP in `index.html` and `prepareTerrain`, check both ends
of the travel cut and keep the west landing ramp aligned. The viewer caches
all five plates at 1600 × 900 with quarter-width edge strips. The two-stop
circuit keeps two. Source images decode once and are released after resizing. `farTrails` and the circuit hazards share the last
stretch of the route with `bankWeather` in `art/trades.js`. Distances count
backwards from the clearing. Cleats halve the speed penalty. Existing crossings
still depend on journey parity; adding an odd number of stops requires moving
the winter checks to explicit region data first.

Calder's west bank uses `recoveryYard` in `art/reaches.js` in place of the
olive house and quarry. Leave the pump crank at (226.45, 711) for the
operator at (238, 747). `oilWorks` takes the region of the plate being
drawn, including the approaching stop in travel. `calderDrive` operates
the pump piston and gauge during the 22-tick pickup. The ore gate at
(828, 830) uses the largest opening requested by any sorter. Each worker
starts a separate fall of ore. The skip on the incline is stationary.
Both yards use the existing roads and return one unit of oil or iron to
the city per delivery. `dispatch.cjs` follows both loads to the stores.

At Calder Works, `regionTrails(2)` returns `worksTrails`. The upper party
follows the haul line. `haulYard` samples a curve through the bend so the
sleepers and rails turn together. The crew closes ranks between the bridge
and the bend to pass the discharge pipe. The lower party works the gate
at (1749, 676). Its glass raises seven timber and iron spans over the brick
piers. `paintAbbey` caches them separately. `showAbbey` lifts them from
east to west over 42 ticks. Each span follows a segment of `abbeyWay`
starting at point 1. Check the hunter's feet against the narrower deck.
The rail bed has uneven sleepers. Its `stairStart` and `stairEnd`
bound the narrow part of the trail. On that section `railFooting`
samples `shorePoint` for each boot over a 26-unit cycle. The supporting
foot stays on one point while the other steps into the bend. Cache
the relative positions to a quarter of a drawing unit. The shoulders,
cloth and boots use the same phase as the rest of the walk.
`rail-walk.cjs` compares the two directions in `rail-walk.webp`
(408×244, 66 frames at 30 fps) and measures the sole at game scale.
The test allows 0.3 pixels of movement during a stance. It samples
the approach and return, starting at ticks 4677 and 4826. The 120
playback frames starting at tick 4675 had a 16.7 ms interval at the
95th percentile with one interval over 33 ms.

The signal on the smaller iron frame uses the same (1410, 274) lamp as
the abbey. Bake both frames after the far shrubs or the lamp floats.

`outfall` paints the pool crossing the far trail near
(1534, 493). `bankWeather` draws ripples there and places the steam along
the slowed section of the trail. Move the pool and ripple origin together
if changing the trail. The grate marks the downhill edge. The winding hall
and the large valve yard remain scenery. The smaller wheel on the
discharge pipe at (1434,429) is operable.

Use X or `!valve` on the upper route with more than 290 units left.
The first volunteer reserves the wheel on `packs[2].valve`. A second
order from the same hunter before the final 40 units cancels. Recalling
the hunter before work starts releases the wheel. After that the hunter
finishes the turn before leaving. The reservation expires with the pack.
At 250 units from the end the scout stops for 18 ticks. Both the wheel
in `dischargeValve` and the winching pose use `valveTurn`. The two
foot anchors sample the same approach as the body through `railPoint`.
After nine more ticks `trailPace` restores normal speed across the ford
in both directions. Nobody volunteers by default.

Run valve.cjs for valve.webp (324×206, 75 frames at 15 fps from tick
4659), valve.png and valve-return.jpg. Run resume.cjs for the two
returns with and without the stop. With the fixture crew the far party
banks at ticks 4953 and 4927 with the valve closed, 4966 and 4935
with it open. These times include the hunt.

Pale Mere's drive meets a giant otter at (812, 828) on the near bank.
`winterDrive` sets `town.boar.otter` for this stop only. `resolveDrive` saves
the previous side when it chooses a hunter. `otterBeat` uses the first six
ticks of the warning to turn through a front view. A broken dive releases
from the interrupted pose over four ticks. The reward uses the winter tusk
slot: `member.otterFang` identifies its source after the carrier gets home.
The next elite hit consumes the item for six extra damage. Older saves with
a hunt already running keep their original boar for that hunt.

`otter.cjs` reproduces the contact sheets and clips. The pivot sheet samples
15 consecutive frames from tick 6315. Compare the tail behind the chest
against the foreground hunter's feet. The creature stays on the bank;
there are no swimming or pursuit frames yet.

Pale Mere opens into a lake below the ferry. The drowned tower lights up when the
belfry worker rings the bell. Its reflection samples the finished stonework
before the moonlight pass. Bake the ice shelf before that pass too. `mereTrails` supplies the ice
tracks, mill path and fog route to both the bank painter and `regionTrails(3)`.
The belfry and shelf meet the same endpoints as Rimewater's mill and shortcut. Keep the
widow's silhouette clear of the trees at the right edge; check `veil-attack.jpg`
as well as `mere.jpg`. `dispatch.cjs` checks all three routes in both directions.

Use G or `!tow` on the belfry route to change the worker's offer.
At turn 79 the worker spends one glass. The far window lights first.
At bellDelay (14 ticks) all three windows and the ice votives are lit.
The fog lifts from the widow trail. Both directions now run at full
speed until the crossing resets. Without a bell the fog permits 56% pace
or 78% with cleats. In dispatch.cjs the two hunters deliver at 6651 and
6652 when the bell rings, instead of 6655 and 6663.

Keep drownedVigil in art/trades.js aligned with drownedBell in
art/reaches.js at (1453,995). Its figures and candle sit behind the
mullions. The light and reflection use the mill's saved start tick.
Run vigil.cjs for the two simultaneous crops in vigil.webp (594×256,
63 frames at 20 fps). Check the third window against the last ice light
in vigil.jpg. The marks under the tower belong to the water.

On the west bank, `vestry` in `art/reaches.js` paints the flooded gate and
chapel after the moonlight pass. The surviving window uses the same pointed
arches as the submerged tower. The lamps hang at (382,826), (412,808) and
(443,833). The worker stands at (539,903) beside the spout at (523,887).
Keep the lamp bowls on the plate; `mereWorks` in `road.js` draws the flames
and the oil stream. `winterWorks` takes the region of the visible bank so the
mine cart and chimney stay in Rimewater when the city travels.

The iron worker stops at (245,668). The hoist rises at x=170 from water
clipped at y=658. Its basket extends 19 units either side of the cable. Lift
the bottom clear of the planks at (199,643) before rolling to x=211. During
the 22-tick pickup the iron leaves the basket and the empty basket returns
to the pool. Only an approaching worker raises it. `world.js` queues workers
42 units apart at each Mere station. Changing the queue can shift later
journey times. `dispatch.cjs` checks single occupancy and both deliveries.

At tick 7932 on a fresh standard circuit, check the Sun Steps aqueduct
above the seed drill. The distant run continues behind the near arches.
Only the near run has a collapse. Its last stones project beyond the
broken pier. In `art/reaches.js`, keep each call to `arcade` inside
`tools.isolated` so edits to the masonry leave the trees and gardens
in place. Both runs bake into `lock-steps.webp` with `regions.cjs`.

The Sun Steps has a separate shoreline in `art/banks.js`. The olive terraces
and flooded portico in `sunGardens` sit outside the walking routes. Use
`regionTrails(4)` for both the arriving party and the landed crew. The
terrain bake reads the same `sunTrails` points from `routes.ts`. Keep the
bridge span and sluice endpoint fixed until their moving layers change.
The seed drill takes the upper path. The keeper guards the middle flight,
and the lower path ends at the sluice.

The loose stone in `art/trades.js` sits at (1614,536). The first outbound
hunter in cleats to cross the foot of the middle stair dislodges it. The
far pack stores `clearedAt` and `clearedBy` for this visit. After six ticks
both directions run at full pace. With no cleats the hazard costs 29% of
normal speed on both trips. The Following card reports the same hazard
as `trailPace`, including the Works runoff and Mere fog. Check the return
at tick 8027 in `dist/stair-return.jpg`. Run `footing.cjs` for the approach
and clearance (348×168, 90 frames at 15 fps in `stair-crossing.webp`).

The two paved landings centre on the upper and middle trail endpoints.
The spring in `sunGardens` and `terraceSpring` in `road.js` share the
origin (1842,441). The bill ends at (−26,−36) and the stream hits the pool
at (−31,−14) relative to that origin. `bankWeather` draws the stream and
ripples during arrival and while landed. The bird on the keeper's shield
repeats the carving above it. Spending glass on the road feeds the spring.
Both the overflow and the reward use the gate's raised tick and
`springFillTicks` (42). If the pool is full when the second keeper falls,
the citizen who lands the last blow carries one extra glass. The regular
courier, flood and banking rules apply. Keeping the glass leaves the
spring at a trickle even if the crew opens the sluice for extra time.
`spring.cjs` captures ticks 7956–8015 of the standing crew in
`terrace-spring.webp` (348×168, 90 frames at 15 fps).

`stairStart` and `stairEnd` measure distance along a trail. `shorePoint`
narrows the party on the climb and descent. `deckApproach` offsets both
distances by the extra walk from a small crew's starting berth. When changing
the path, check the waypoint tests in `dispatch.cjs`. Each entry in
`sunFlights` couples one trail segment to the number and width of its
treads. The terrain bake and the live walk both use the projected rise,
run and edge slope from that entry. An approach from a berth changes
the distance to the first flight. Measure subsequent flights relative
to the first one to keep the artwork aligned.

`stairPosition` eases the lane onto the stair over 18 world units.
`gait` picks the nearer leading foot on entry and advances a full cycle
every four treads. In `miniature`, the support foot holds the same tread
for twelve poses. The trailing boot lifts early climbing and clears the
drop late descending. Each knee folds between the hip and its boot.
Cleats and the contact shadow use the new anchors. Keep a distinct
cache key for each flight. A flat walk painted for an outfit cannot
supply the stair contacts.

`treads.cjs` checks projected soles against all three flights, in both
directions, and checks the approach from three berths. In the standard
15-person replay, 326 samples were within 0.56 vertical pixels of the
nearest tread at 1920×1080. The support boot stayed on the same tread
throughout each stance. The largest displacement from initial contact
was 1.21 pixels as the continuous root crossed discrete poses. Inspect `tread-pair.webp` at normal speed and
in slow motion (480×152, 90 frames at 30 fps). Use the separate deck and haul line checks for the city and Calder Works.

Loose `find` and `scrap` travel with the carrier. Banking reserves the first
Reaper governor, seed wheel and winch drum. The reel bearing supplies an
insert to the court loom and its housing still counts as a fitting.
Other scrap becomes `parts`.
The carrier retains the best rank per family. `jewels[kind]` owns a record
with `owner`, `kind`, `rank` and `id`. The ID encodes the fixed roster name
and family as a JSON pair. Higher ranks upgrade the same piece in place.
This assumes one piece per family and stable roster names. Replace the name
with an account ID before supporting renames. `jewel` references the worn
record. `jewelStored` remembers which family to put back on after U.
The optional `amber` flag belongs to the owned piece. When set, a higher
rank in another family cannot displace the worn jewel automatically.
The order is available during travel. Its cost comes from prior Basin
stores. Ordinary hunts use `settingPower` for elite damage, additional
stagger protection or extra carried glass. The glass can still be lost
before banking. Expedition casualties destroy the setting with the jewel.
The two appearance cache keys include the flag. Run amber.cjs to inspect
all six pieces at both sizes in amber.png, then compare amber-panel.png
and amber.jpg at world tick 11443. The test uses the live travel order.

Opal and amber are mutually exclusive. Q spends six opal and two silver
on the worn piece during travel. The rank reduces fieldStagger from nine
ticks to eight or seven. The reaction pose and the recovery of an interrupted
ranged action use the same duration. The fifth wound still kills.
In crossing.cjs a second hunter leaves 52 ticks after the first. Both
brooch runs bring back 15 opal with three wounds. With the stone set,
the wearer finishes the drake at 626, two ticks before it would strike
the helper. With a bare brooch the helper takes the hit and the drake
falls at 632. A solo run checks loss on
death and survival of a stored setting. See opal-setting.png for the six
mounts and the bare, amber and opal brooch, then opal-setting.jpg for the
worn item during the second expedition.

Older rank maps migrate on load. The reader rejects cross-owner references.
Compare `jewel-worn.png` and `jewel-stored.png` from `replay.cjs`. The
portrait and three walking views must return to identical pixels after J.
`art/salvage.js` indexes `fieldEngines.parts` by name and caches one transparent
160×160 painting per component. Use `paintSalvage` with the entry from
`salvageParts`. The last part hangs below the pouch at the hand mount
(`pose[18]`, `pose[19]`), even when the hawk takes the glass. Inspection lists
the whole load. During the 20 unloading ticks `partsReceipt` lists the names
under Delivered. Only the town owns the fittings after deposit.
Compare `dist/salvage.png` with `carrier.png`, `haul.png` and `deposit.png`
in the same directory. The latter three follow one reaper hunt.

### Seed wheel

The first seed wheel delivered from the Sun Steps sets `town.seedWheel`
to `stored`. `pressFruit` installs it when a grower reaches the press at
shift tick 66. If neither berth has a grower it stays in storage. The
first oil batch pays two flasks at shift tick 119 and sets `town.extraOil`.
`bookGarden` clears that flag at the next departure. Resin still yields
one bottle. The second sight glass fills only for `work.secondDraw`.

`garden.js` draws the installed disc face-on at (232,242) on the terrace.
Keep the three filled pockets in the same order as the loose wheel in
`art/salvage.js`. The light stays fixed as the pockets turn once in 39
ticks. `otter.cjs` records `seed-press.webp` from tick 8874 (82 frames,
288×198 at 15 fps). The clip includes the receiving still below the rail.
`seed-press.jpg` shows the receipt on the last frame.

### Court loom

The first reel bearing reaches the quay at tick 4967. Its housing supplies
one fitting. The court keeps the insert in `town.reelBearing` until a citizen
starts weaving. At tick 7200 quietkoala installs it. The spindle turns once
per shuttle cycle (13 ticks) while the loom is in use. The upgrade changes
the cloth only. The city can still make plain pennons without a Reaper kill.

`courtReel` mounts the spindle at (436,407) in deck coordinates. The frame
and the hanging pennon share `wovenBorder`. Each pennon records `brocade`
on completion so existing cloth keeps its original finish. Check slot 2
at 7278 in `expedition.cjs` and play `dist/loom.webp` from tick 7196
(144 frames at 15 fps).

### Ferry governor

A flood washes away unbanked scrap. On deposit, the first governor sets
`town.governor` to `stored` instead of adding one fitting. If the ferry has
a counterweight and a lower-deck worker can make the round trip, `assignFreight`
books a driver alone. Otherwise the part waits for a later crossing. The
job needs neither iron nor a porter. The driver seats the governor at
stage 95 and finishes riveting at 125. `launch` consumes the counterweight
on a weighted rescue until the governor is `installed`. The keeper still
has to secure the ferry. Later governors count as ordinary fittings.

`castPart` takes elapsed ticks since `governorTick` for the working spindle.
Pass zero for the upright, stationary part or omit the argument for inventory.
The cradle carries its foot from (932,228) to (940,218) in city coordinates.
At half scale the spindle centre sits eight units above the foot. The drive
ramps up over twelve ticks. View `dist/governor.jpg` for the full crossing
and `governor.png` for contact frames. `otter.cjs` records `governor.webp`
before arrival at the Mere (tick 5652, 108 cells, 224×132 at 20 fps).

### Bridge winch

The first dredger drum reaches the quay at tick 9643. It sets
`town.winchDrum` to `stored`. The governor takes precedence if both jobs
are ready. `assignFreight` books a free lower-deck worker only when the
trip fits between landings. No porter or extra iron is needed.

The worker stops at (927,332). `drumGrip` in `road.js` converts the
socket at (944,306) to figure coordinates. Its key identifies a handoff
pose in both figure caches. Draw the drum between the sleeves in
`miniature` and keep its scale at 0.76 in city space. The lower cradle
takes over at stage 95. `rivetingBeat` drives the hammer and the retaining
strap. After the second blow, stage 125 records `installed` and `drumTick`.
`castPart` takes the drum angle in radians when seated. Omit the angle
for the loose part with its trailing rope.

`liftTicks` controls the lever, scout dispatch and moving bridge. The
installed drum shortens the lift from 30 to 20 ticks. Flood timing stays
the same. `liftProgress` also drives the cable, pulley and drum rotation.
The keeper pays out the line on the approach and it retracts after the
bridge sinks.

`winch.cjs` records `drum.webp` from tick 10418 (120 frames, 298×136)
and `drum-lift.webp` from tick 11028 (72 frames, 312×224), both at 20 fps.
The matching PNGs sample nine poses each. The JPEGs show the full crew.
At tick 11053 the first scout starts crossing. `dispatch.cjs` repeats
the opening without the drum from the same state and checks both starts.

### Equipment layers

`attire.js` uses the shoulder mount in all three bearings and the portrait.
Include changes in both `dressedPose` and `showLikeness` cache keys. `tradeDress`
reads the current work assignment. `deckTrades` uses the same jobs to run the
press irrigation, forge wheels and court loom. `itemStudy` paints 80×80 canvases
only when the open inventory changes. Related goods share a motif. The following
card keeps its 35% wash and does not list the whole inventory.

`guardRewards` in `art/trades.js` maps the names in `bankGuards` to their
family and one-based rank. `paintReward` draws each piece about (0,0).
Allow 20 units on each side. The inventory and portrait use the detailed
drawing, including the same dry pigment as the clothing. The walking figure
omits those marks. Its shoulder mount sits farther inboard on the rear view
so the pin stays within the sleeve. Check the lower edge of the moon pearl
and the outside leaves of the sun brooch when changing that mount.

`wardrobe.cjs` fits a copy of one citizen with each reward and checks for
duplicate renders in the icon, portrait and three walking views. Inspect
`dist/rewards.png` for placement. This is a fitting study; `dist/jewels.png`
shows a citizen who earned and equipped an item in the running expedition.
At broadcast size use the inventory for exact identification. The pins are
only a few pixels across on the full landing.

### Reproduce the evidence

Run [the clean baseline](README.md#build-and-verify). In `dist/` inspect
`{reaper,sower,dredger}-{walk,wind,drive,wreck}.jpg`, `mere.jpg` and the
60-frame vertical strips `reaper.webp` (392×256 per cell) and `runoff.webp`
(420×240). Both run at 30 fps. The four dredger stills follow the same
fight from tick 18885 to the wreck at 19256. The first dredger still
has 16 health at boarding. The ford clip starts on the approach to
the slow stretch and the reel clip starts during the windup. Check
`calder-lift.webp` for the lift (96 frames, 384×160 at 20 fps) and
`calder-return.jpg` for a loaded hunter on the raised road. `calder-pump.webp`
and `calder-ore.webp` start when the worker reaches the machine (72 frames,
336×224 at 30 fps). `mere-oil.webp` uses the same format. `mere-iron.webp`
includes the approach, so its 72 frames run at 20 fps. `belfry.webp` starts
when a worker spends one glass to ring the bell (48 frames, 400×320 at 30 fps).
`snowMill` uses `mereBelfry` on terrain 3 and the timber mill elsewhere.
On Rimewater the tow descends the eastern bank from (1468,315) to
(1392,539). The northern shelf is a separate route for hunters with
cleats. `iceTowLine` builds the cable once. `towHitch` places the grip
from the road elevation and lane. Use the rendered figure for the belt
end only: the body can still be recovering from the last hit when the
hunter starts home. The sling slackens as the hunter leaves the ice.
The posts, tracks and moving grips add no saved state. `iceDrag` in
`world.js` still determines the speed penalty when the tow is idle.

`expedition.cjs` captures `ice-tow.webp` from tick 3284 (112 frames,
300 × 144 at 20 fps). Two loaded hunters take the tow. Check that
the slings move independently and both release before the bridge.

On the second Rimewater landing, breaking the dredger shell starts a
fracture. `breakShelf` waits until the section between x 1088 and 1302
is clear. It records `splitAt` on the pack and replaces the middle of
the route. Hunters east of the break keep their distance from the far
end. The bend passes through (1198,355) and (1238,351). Keep the southern
edge below it when changing `art/calving.js`. The outer lip starts at
y 373. `skirtingIce` slows the carrier to 4.4 units per tick before the
harness bonus. New returns allow twelve extra ticks for the narrow stretch.

The return route belongs to the hunter. Save its geometry with the hunter
because the fracture determines the path at runtime. The departing bank
uses the same fracture clock. The snowy rim is cached at 2× and the four
plates move independently over the water.

`calving.cjs` captures `calving.webp` from tick 9519 (100 frames at 15 fps,
584×160) and five samples in `calving.png`. The frame at 9574 is
`split-shelf.jpg`. The carrier banks the winch drum at 9643.

`ringMereBell` swings the bell and clapper separately. `mereLights` caches
three carvings and draws their reflections over the ice. The last light
reaches full brightness 14 ticks after `mill.started`, when `bellPath`
allows a returning hart hunter without cleats to use the shelf. The usual
one-glass load limit and remaining crossing time still apply. The bell
also removes the ice penalty for hunters already on the longer route.
The order key stays `tow` for saved preferences. The bell does not enable
early outward trips; those still require cleats.

`expedition.cjs` gives the order at 6400. The bell rings at 6508 and
`bell-path.webp` starts at 6628 (96 frames, 540×160 at 20 fps). Compare
`bell-path.jpg` with `3262.jpg` to check the two winter crossings.
Pass the bank's terrain explicitly during travel: both banks can be in view.
The wheel axle stays at (1695, 718) for both sets of hand cranks.
`climb.webp` captures 60
frames of the Sun Steps ascent at 20 fps (480×256 per frame). Windups
are full 1920×1080 frames. `{drake,veil,keeper}-{watch,attack,fall}.jpg` are
game crops. Guard `-rush.webp` and `-collapse.webp` strips use 300×216 cells
at 30 fps. The widow's rush runs 75 frames with contact at frame 48; the
other rushes run 48 with contact at frame 9. The keeper and widow have
48-frame collapse clips. Frame numbers start at zero.
`trade-{garden,forge,court}.jpg` pairs a live workshop crop with
the same worker's portrait overlaid for review. `jewels.png` is the inspection
panel. Capture logs give ticks. The generated files are local, not source.

### Voyage references

`voyage.cjs` follows one citizen through the siege at world tick 4484,
the cargo receipt at 4935 and Rimewater at 5900. See the corresponding
`dist/voyage-*.jpg` files. The browser compares three reloads with the
uninterrupted simulation. `crossing.cjs` covers the lens deduction, a
late flax run and the next detour at tick 14488.

### Remaining content work, in order

1. All five regions share the city approach, resource economy, flood and
   main bridge mechanics. The Mere has a separate northern return route.
   On the second Rimewater visit, the dredger can break the ice shelf.
2. All guards need rear views
   before roaming beyond their sites. The current
   drake is a small regional dragon; there is no airborne boss encounter.
   The widow is confined to the Mere. The nightwing siege runs in the Basin
   only. The saved circuit still ends landings with a flood. The lens lasts
   one expedition. Check occlusion beside the winch with different crew sizes.
3. The Loot page uses the coat, charm and twelve weapon studies in `art/trades.js`.
   `wardrobe.cjs` draws magic and rare pieces in `rewards.png` beside
   the portrait, three walking bearings and the release pose.
   Worn pieces appear on the moving figure and Following portrait.
   Skill selection and a full character editor remain open.
4. Measure frame pacing on the expanded circuit on the target broadcast host.
   The original two-stop performance sample cannot establish that result.
5. The Basin's 22 field loads and flour sack also appear in Last Basin and
   City stores. Loose ground drops still need separate artwork.

### Voyage playback

Run `voyage-pace.cjs` in the capture container with the capture lock free.
It samples 53 seconds across four windows at 1920×1080. The page follows
one citizen from the first landing. Gaps between windows advance through
the simulation. See `dist/voyage-pace.json` for frame intervals and callback
costs in milliseconds (median, p95, maximum), counts over 33 ms and the
tick of the worst interval. For a local broadcast run, pass one of
`--founders`, `--twenty`, `--equipped` or `--custom`. The equipped run starts
20 citizens with a rolled coat and charm each. The corresponding
`dist/{founders,twenty,equipped,custom}-pace.json` records hits, misses and
evictions per window and peak retained pixel bytes per cache since
startup. The benchmark checks snapshot parity at each window end.
After timing, `--custom` also fills the cache and checks that a second
full stroke reuses all 640 layers.

Use `population-view.cjs` in the capture service for 15, 20, 21, 32,
48 and 64 seats. It checks live and replay frames at both widths,
keyboard selection, and a join, rename and restart at seat 64.
Use `--follow` for the same 64-person voyage with seat 32 selected.
Pass `--actions` for the first hunt, a shield breach, the bench and a
coat swap. With `--motion`, the gangway and shield stair sheets each contain 96 frames
at 20 fps, read left to right in rows of eight. Use `--mixed` for the founding cast with extra names and one long
login. The `--controls` comparison expects a copy of the base revision
with built assets and its own rules bundle in captures/spotlight-main.
With the same comparison build, run `node orchard/quiet-view.cjs` in
the capture service. It records the names in the three rows every ten
ticks through tick 4647. The two sheets per width start at ticks 900 and
1700. Read each sheet left to right, four samples per row, one second
apart. Use `--growth` for just the shield check across seat 21.

Above 20, waiting citizens take staggered places on the quay. Their
boarding paths start at those places. The lower left shows totals, the followed
citizen and three activity rows. At most eight individual names have
leaders to a head or feet. Crowds at the gangway, lift, ferry and
shield share count labels. During boarding and unloading the label
stays beside the gangway. Walkers count on the side they left until
they reach the other end. Shield charge appears below the stores,
separate from the number tending it. The flood survey cycles through three
carriers at a time. Follow and hover belong to one viewer.

Above 20, the viewer crops transparent pixels from poses and limits
the normal cache to 256 MiB. The detailed cache still holds 56 poses
(17.5 MiB). The viewer prepares walks and shield work during idle
time and prepares fitting strokes in appointment order. Run
`voyage-pace.cjs --crew=64 --equipped` to sample boarding, Basin,
siege and fitting work. Add `--warm` to prepare common cycles before
timing. This measures steady playback and logs preparation separately.
Use `--lead` in place of `--warm` to play the initial landing in real
time before sampling the four windows. A cold jump to a busy scene
can still miss frames.

For a continuous local broadcast, pass `--continuous` alone. Allow eleven
minutes. The custom crew starts on the quay at tick 1 and boards twice.
The last sample is the first frame of travel after Rimewater (6453).
The viewer receives every step at ten ticks per second, including catch-up
steps after a late frame. The same page, selection and pose caches survive
the whole run. After the first draw of each phase, the benchmark compares the packed
viewer with the producer. The cost of that check counts toward viewer time.

In `dist/continuous-pace.json`, each entry in `phases` counts receipts
and callbacks. The initial snapshot has no receipt. The first callback
has no preceding interval. Each interval belongs to the phase at the end
of the callback. `over50` counts callback starts more than 50 ms apart,
`longest` keeps both samples around the largest such interval and
`slowest` records the most expensive callback. Run
`node orchard/continuous-check.cjs` in the dev service for the short
accounting test. If the voyage changes, verify the phase ticks against
the rules before changing the expected stops.

For each window, compare `longestFrame` (largest difference between
animation timestamps) with `longestEntry` (largest time between actual
callback starts). Each pair reports both intervals in milliseconds.
A delayed callback can still carry an earlier timestamp. Its `delay`
is the time from that timestamp to entry. The entry interval equals
the frame interval plus the change in delay.

Check the preceding sample's `ownerAndReceipt` and `viewer` before
attributing a gap to a slow draw. The former covers the producer and
snapshot round trip in streamed runs. In local playback it is zero
and the viewer advances the simulation. Both modes report the number
of ticks advanced as `steps`. Viewer time includes the roster check. `outside`
runs from the preceding measurement's end to the next callback entry.
It includes benchmark bookkeeping and any wait before the callback.
These timings cannot identify what ran during that wait.
`slowestCallback` includes the first call, which has no preceding interval.

For a boarding pause, run `voyage-pace.cjs --custom --boarding` and
repeat with `--twenty --boarding`. Each invocation covers ticks
1780–1880 and overwrites its own `dist/{custom,twenty}-boarding.json`.
Keep a copy between runs. The trace includes the first callback in
`slowest`. The interval and callback percentiles start with the second
callback. Compare `beforeGap` and `afterGap` on either side
of the longest interval. Each sample counts producer ticks in `steps`
so a catch-up callback is visible. Timings cover the owner step,
packing, snapshot receipt, dressed and handoff poses, portrait, road
view and bounding rectangle reads. Remaining callback time appears
under `other`. The trace cannot attribute time between callbacks.
Use the full benchmark without the per-operation wrappers for frame budgets.

The first run stalled for 533 ms on entry. The voyage now prepares the
valley before playback. Only idle guardians at the widest zoom reuse
13 breathing poses per appearance. At closer zoom, in combat and during
falls the renderer draws the full pose. All five circuit backgrounds
resize once to 1600×900 before playback. The renderer releases the source
images and keeps the two quarter-width edge strips per region.
In the follow-up run all four p95 intervals were at most 16.8 ms. The
worst intervals were 100.06 ms on the first sample, 33.4 ms during siege,
50 ms leaving the Basin and 33.5 ms entering Rimewater. The samples
exclude startup and do not establish sustained performance.

### Dredger capstan

From hunt tier two, the exposed core aims its first charge at the hunter
with the longest reach. After it lands a hit, the core turns on the closest
hunter. Equal reach favours the heavier load. The Rattle still draws the
charge. The target is fixed when the windup starts.

With `!stay lift_eta > 40` from moss_and_mud at tick 9300, the hunters
bring the first capstan home at tick 9903.
The town sets it aside. Later copies go into parts. On the next Rimewater
visit the mill can use the recovered drive. The operator still decides
whether to run the tow. Its first use changes `town.capstan` from
`stored` to `installed`. The operator keeps the glass. The bell at Pale
Mere still costs one glass.

`capstan.cjs` orders the tow at 12489. Compare the two returns with and
without the capstan. Both engage at 12537. The equipped operator banks
one extra glass at 12668. Inspect `dist/capstan.png` and the 72 frames of
`dist/capstan.webp`. The capstan and the mill wheel share a drive clock.
`art/salvage.js` supplies the same casting for inventory and the mill.
`resume.cjs` checks the saved order, engagement and return.

### Resin still

`meter.cjs` follows the seed drill salvage at 8223. At 8300 a grower
joins the winter press and two hunters without cleats request the dredger
trail. The workshop copies the gear pattern using one fitting at 8874.
The final fitting stays available for the lift. Watch the two glass tubes
under the rail in `dist/meter.webp` as they fill and drain. Two measures
enter stock at 8927. Each hunter uses one on the way out.
`dispatch.cjs` checks that a short supply delays installation and the
unmodified still produces its usual single measure.

### Moving wool

In `attire.js` each pleat supplies four control points to `nap`. Its pigment
samples use fixed positions along that cubic. The shoulder moves with the
wearer and the lower edge takes its wind from four drawings earlier. Keep
the eight soft samples separately clipped in `woolDabs`. A destination-in
mask can erase neighbouring samples on the sheet.

Run `wardrobe.cjs` to regenerate the profile and rear loops. Inspect
`dist/mantles-steps.png` for the two earned winter mantles at frames
0, 4, 8, 12, 16 and 20. Check the embroidered branch against the hem
and follow the patches of pigment between the folds.

## Character variation

`startingLook` maps founding names to their original likenesses regardless of
roster order. Other names start with a face from the name hash.
When a new crew forms, assignLikenesses reserves the founders present
and one first choice for each other face. Sorted names break ties. Citizens
who share a face take unused slots in that same order. If two citizens
start with matching hair, cut and dye, the later one takes the next unused
dye for that combination, when available. Once all fifteen faces have been
used, a face can appear a second time. The second citizen gets a different
garment and hair shape, comparing the style indices in `portrait.js`.
Exclude used combinations and the first wearer's dye before selecting by
name hash. Later player choices are free.
A different starting roster can change the result. A save
stores `look.face`, `look.hair`, `look.garment` and `look.dye`. Null selects
the founder's original drawing for that part. `unpackWorld` fills in missing appearances
on older saves. Changing the saved roster is still rejected.

Run `hud-view.cjs` for 15 and 64 citizens at both widths. Give it the
path to an earlier portable copy to write paired strips, earlier frame
above current. Compare `hud-64-796-1920.jpg` with tick 816 for the rare
and five magic drops. Tick 9351 has four simultaneous hits. The clock
carries the shield charge during the siege. Following distinguishes
Rule return from Recalled. On the Loot card the serial identifies the
item for orders, and Replaces identifies the worn piece. Follow
[0082](../docs/decisions/0082-orchard-hud.md) for new tags and stat rows.

Run `lift-view.cjs` for the Following card and crew band on Orchard Lock.
The worker and the opening log line read the current fuel and fittings.
The still turns oil into fuel and the forge makes iron fittings. The
viewer supplies these labels without changing saved actions or notices.
In the fifteen-citizen voyage the still and forge are working at tick 420.
Fuel arrives at 462 and OatmilkOtis primes the lift at 476. With six
citizens the final fitting arrives after Ravenclaw_Rae checks the stores
at 426. Both supplies show as ready until priming at 427. The fuel-only
shortage uses a save with one fitting already in stock. Compare
`dist/lift-{empty,working,fittings,prime,open,other,ready,spent,fuel}-{1920,1280}.jpg`
against the same owner frames in the read-only replay. The ten-person
crew passes the lift from tinytoaster at 120 to quietkoala at 6594
(`initial` and `handover`). `boarding` shows three citizens at 1195.
`crowded` shows twenty with five full-length names. For a paired run,
make a portable copy of the reference build in `captures/mine-before`
and run the capture with `--before` first. The second run compares snapshot
hashes. The band keeps its height at 1920 and may grow by up to three
pixels per row at 1280.

With more than ten citizens, the gap between columns three and four
leaves the mine road clear at Orchard Lock, Calder Works (7044) and
Sun Steps (10323). Compare the first
carrier at ticks 147, 172 and 194 in the fifteen-person run with the
last at 300, 329 and 341 in the twenty-person run. The files are named
`dist/lift-mine-{count}-{tick}-{width}.jpg`. Check the load on the
return as well as the locator above the derrick. At 1830 the gap stays
open while the first citizens board. The Following pin clears
the rows under its name.

Run `press-view.cjs` for the winter press. Make the portable reference
copy in `captures/winter-band-before` and run with `--before` first.
The comparison requires reference heights and snapshot hashes for every frame.
Check that the five long names in `five-long` leave the press worker above
the wash at 5245 and on the return at 5272.
The files are `dist/press-{crew}-{tick}-{width}.jpg`. From six citizens
up, the band leaves the road between columns two and three clear through
boarding. Compare the five- and ten-person crews at ticks 6057 and 7092.
At 5742, compare crew 20 with `long` (five 25-character logins). Follow
joshyboy88 at 5748. Check the last oil loads at 5904 and 5929 and the
glass carrier at the tow bend in `long` at 5815. At Pale Mere (20, 8743)
the opening also clears the otter fight east of the road.

For Pale Mere, make the portable reference from the parent of the
spacing change in `captures/mere-before`. Run `press-view.cjs --mere --before`
and then `press-view.cjs --mere`. The reference at tick 8743 should show
the narrow gap between names. The current layout leaves at least 20 px
at 1920 and 13 px at 1280 between each eastern column’s lettering or
progress line and the next seat. The columns stay fixed through boarding.
A wrapped name can add one line at 1920. At 1280 the height allowance
is three pixels per row. Check the 1280 frames for breaks in ordinary
logins, especially seat 19 at 8743. Only the 25-character test names
need two lines. Leave 5 px between a seat number and the first letter,
and 2 px from a progress rule to the next row’s line box.

Compare `dist/mere-{crew}-{tick}-{width}.jpg` at the turn into the hunt
(20 at 8666 and 8674, long at 8519 and 8527), first loaded return
(8765 and 8587) and boarding (9210–9211 and 9081–9082). Six and ten
citizens make the return without an otter party. The last column of
measurements before the heights gives clearance from the wash in pixels,
including the outer fade. The control crops isolate the band over a
fixed background at Orchard Lock, in the Basin, on deck and at both
Rimewater stops. Check the full shelf frame at 11927 for the dredger.

The still and forge show how much raw material the next batch needs.
Idle hands take complete batches in crew order. A full store takes priority
over a ready batch. With six citizens, compare `oil-small` and `iron-small`
at ticks 121 and 122 with `oil-delivery` at 329. With twenty, compare
`oil-short` and `iron-short` at 364 and 365 with `oil-batch` and `iron-batch`
at 378 and 414. Both workshops run at 420. See `forge-full` at 1140 and
`still-full` in the ten-person crew at 6595. Run `workshop-test.cjs` to
check the idle labels against the next tick across crew sizes 1 to 20.

For a custom broadcast, crew.cjs binds the streamer and sorted ID/name
pairs to the save. crew-test.cjs resumes crews of 1 to 20 in the
Basin. crew-view.cjs opens a portable copy with 1, 5, 8, 15 and 20 citizens.
It checks visible names and inventory width at the Lock and in the Basin.
See dist/crew.jpg for the five-person landing at tick 611. The same test
renders the fifteen portraits beside their figures in dist/crew-faces.jpg. Compare the larger crew in
dist/twenty-crew-faces.jpg and the renamed last seat in dist/twenty-rename.jpg.
The three people in dist/crew-stride.webp originally shared one face.
The strip shows a full walk cycle in three bearings, 24 frames of 720 × 222.
These frames use the live character renderer on a flat ground for comparison.

`miniature` paints the body, hair and base outfit into one transparent frame.
A selects braid, knot, crop or flowers. W selects apron, gown, short coat or
fleece. Y changes the four cloth values. Face, hair colour, build and stride
stay with the citizen. `hairstyles` and `garments` map saved names to drawing
styles in `portrait.js`. The controls skip a matching default style. Keep
the order labels in `orders.js` aligned with those maps. Sleeves and trousers
are part of the cut; there are no separate image files for them.

The laurel cloak costs four wool and two hemp. Press N or send
`!laurel`. A citizen may own both court pieces but can only queue one.
The shared loomOrder includes the recipe kind. Older sashOrder saves
resume as sash commissions. The clasp sits above the trade uniform.
An equipped jewel occupies its mount. The train changes drawing order
on the far bearing. Run `node orchard/sash.cjs --laurel` to regenerate
laurel.png, laurel-cast.png, laurel-walk.webp and the weaving captures.

The court commission uses the same shoulder mount as the mantle.
On a voyage, `!sash` reserves three flax and two silver. The request time
and roster index set the queue order. At boarding, dressCourt assigns
a free hand on either side before considering pennons. Each order
stores its maker by citizen key and the loom holds a reference to the client.
A repeat order refunds the reservation until assignment. After 78 ticks
of work, the completed sash equips and the maker leaves the loom.
The sash reduces ordinary hunt stagger by one tick while worn. It does
not change the Basin wound count. The two tails use delayed gait samples
and carry their own silver edging as they turn.

Each finished piece keeps its number and maker through trades. The client
can own one of each kind. A reservation blocks gifts of that kind until
cancellation or completion. The cloak covers a mantle without changing
the protection underneath. The numbered sash and cloak follow the same
loss rules as the mantle.

Run `node orchard/mantle-view.cjs --court` for the owner and replay
comparisons at both widths. The `court-` strips pair each card with the
portrait and figure. Run court-test.cjs for capacity, offers, duplicate
completion and expedition losses.

Run sash-test.cjs for reservation, refund, simultaneous orders, a save
during weaving, stagger and transfer to the next expedition. sash.cjs
uses the voyage from tick 4935. Compare sash.jpg with sash-return.jpg,
then check sash.png for the stored and worn layers, sash-cast.png for
all 15 portraits and sash-walk.webp for all three bearings over 24 poses.

The unmodified crowd uses packed sheets. Custom drawings return their own
hem bounds for the boot mask. `attire` paints behind and in front of the
figure. `cameo` returns its own mounts for portrait fittings. The viewer
caches up to 24 custom portraits, 24 painted equipment layers and
640 normal-resolution custom poses (160 × 128) plus 56 close-ups
(320 × 256). Together the two pose maps retain at most 67.5 MiB of RGBA
pixels. This excludes canvas overhead and outfit layers. The viewer
reuses each layer by seat across snapshots. During a Basin expedition,
the city and expedition can each retain one layer per seat. Each layer
adds 80 KiB at normal size or 320 KiB in close-up. The 32 frames of a shield stroke fit for all twenty
citizens.
Portrait fittings run through
`paintOils` on a transparent 288 × 344 surface. It skips empty pixels
and advances the brush seed for skipped dabs. Changing the brooch
leaves unrelated brushwork in place. Release the oldest bitmap when
the equipment cache fills. Keep every visible slot in both the outfit
and portrait cache keys.
`wardrobe.cjs` checks save round trips and body anchors, renders `dyes.png`
and `cuts.png`, then samples 120 frame intervals with 15 customised citizens
at tick 610 and saves `tailors.jpg`. This does not exercise a larger roster.

Compare the third column of `cuts.png` with its portrait. At the rear bearing
the light should catch a shoulder and break across the gathered gown. A
continuous bright band down the spine makes wool look like polished metal.
Keep steel reflections short enough to leave some dark edge against the sky.
Use `scumble` in `portrait.js` inside the moving part's transform. Its brush
marks are made once and clipped to the garment or fitting. Check the walk
strip for crawling texture. The still portrait can afford the extra brush
passes in `art/oils.js`; the crowd cannot run them on each pose change.

The expedition page also replays each elder attack (`*-rush.webp`, 48 cells
at 300×216, 30 fps). The first frame is three ticks before contact.
`keeper-collapse.webp` uses the same layout starting on the killing blow.
`expedition.cjs` follows a fighter for four 120-frame
samples on the expanded circuit, using the same timing method as `pace.cjs`.

## Rimewater silk study

Open [the flight and fitting study](silk.html) after `baseline.sh`. For a
separate bake after `smoke.cjs`, check the capture lock and run
`docker compose run --rm --entrypoint node capture orchard/silk.cjs`.
The study uses the winter capture as a backdrop. These are candidate assets;
the simulation has no moth encounters, silk recipe or clasp slot yet.

`art/silk.js` draws the adult and its materials. `silk.cjs` checks each
transparent cell for clipping and empty frames before saving the sheets.

| Sheet in `dist/` | Layout                                               | Use                                                                                                                                          |
| ---------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `lock-moth.webp` | 8 columns × 6 rows, 352 × 320 per drawing, row first | One bearing, hover at 24 fps for 2 seconds. Centre on the thorax at (176,160) and draw at half size. The ground shadow belongs to the scene. |
| `lock-silk.webp` | Four 240 × 240 cells across                          | Fir bough, loose cocoon, reel, clasp. Use the bough in the landscape and the last three in item detail.                                      |

The wing spots repeat in the clasp. A gathering route could take silk from
empty cases without killing an adult. Decide how occupied boughs behave
before drawing an attack. The hover does not cover pursuit or landing.
`silk-fitting.png` uses the shoulder mount on portraits 3, 6 and 13. The
optional `cameo` drawing hook runs before the oil strokes so a fitting takes
the same light as the coat. For equipping, check the mount against braids
and existing pins and author the walking bearings separately. Keep the
sheets out of the live viewer until it needs them.

## Pose contract

`costumes` maps names through `look.face` to the 15 `residents` rows. Each row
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
2.16 with a 56-frame limit. `dressedPose` paints back fittings, body and front
fittings into a per-member surface. `showLikeness` uses the portrait transform
and a separate appearance key. When adding gear, check both cache keys, the
rear arm's occlusion and the portrait crop. Only paint what's visible there.

`dressedPose` samples cloth motion at the current drawing and two and four
drawings earlier in the same bearing. The short tail responds first; the
long tail and embroidered train follow. Walks wrap around their 24 drawings.
Strikes stop at the first drawing when looking back. The samples come from
the pose sheet, so a seek and a continuous run produce the same folds.
Keep the skirt outline in `dressEdge`: the cleat mask uses it too.

## Fittings

| Earned state            | Visible result                                                              | Source of change                                                           |
| ----------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `grip`, then `harness`  | Cleats, then pack and split tails                                           | `fitGlass` with `bootsFirst`; B orders the next fitting                    |
| `inlay`                 | Glass edge and insets; the blade path adds plates and a long cloak at three | `fitGlass`; `hunt` reads damage from the count                             |
| `pelt`, `fur`, `mantle` | Carried pelt, stored fur, then the worn shoulder piece’s rank.              | Lynx hunt and tailoring at the bench; M toggles collar                     |
| `quill`, `plume`        | A heron feather moves from Carried to Equipped on return                    | Reed or mantled heron; the flood takes loose feathers                      |
| `seal`, `rosin`         | Flower clasp, sole treatment                                                | Abbey and winter work                                                      |
| `tusk`, `otterFang`     | Trophy carried until consumed on the next elite hit                         | Winter boar or Pale Mere otter drive                                       |
| `jewels`, `jewel`       | Shoulder pin, pearl or scale; optional `amber` or `opal` setting            | Guard elites; U/J store or wear, E/`!setAmber` and Q/`!setOpal` set stones |
| `sash`, `laurel`        | Court-woven silver sash (stagger reduction) and green laurel wool cloak     | Court loom from Basin stores; V/`!sash` and N/`!laurel`                    |
| `cordial`               | Glasshouse pear cordial flask; 20% faster loaded return on next normal stop | Glasshouse bottling from Basin stores; Z/`!cordial`                        |
| `basinStyle`            | Sword, musket, bow or briar carried across hunts and Basin trips            | K or `!sword`/`!musket`/`!bow`/`!briar` (1–4 in Basin)                     |
| `look.floweringHem`     | Embroidered madder-dyed hem unlocked after banking madder roots             | North bank dye works; Y or `!madder` toggles worn/original colours         |

The worn glass kit supplies `inlay`, `grip` and `harness`. Storing it clears
all three. B changes the next fitting. `glass.ts` projects the result. Do not award an upgrade
from the animation or save a second copy of equipment on the portrait.

## Evidence to regenerate

Run the [commands](README.md#build-and-verify) from the repo root.

- `smoke.cjs` opens a fresh browser at 1600×900. Inspect `dist/610.jpg`,
  `2471.jpg`, `3262.jpg`, `orders.jpg` and `session.jpg`. Compare `following.jpg`
  and `inventory.jpg` at ticks 8241 and 8243. The inventory opens only on request. The
  test checks that the six rows fit at 1280×720, 1600×900 and 1920×950.
- `principalStudies` in `portrait.js` supplies the same face variations to
  the animation bake, custom poses and portraits. Pass `true` as the final
  `backgroundStudy` argument of `miniature` or `cameo` to draw an earlier
  study in the same slot. These alternates are source only. They add no
  atlas pages, roster entries or NPCs to the simulation.
- `mantle-view.cjs` compares the live inventory text, pose and portrait
  against a fresh replay at 1920 and 1280. Check the numbered mantle
  through fitting, upgrade, storage, offer and acceptance. Compare the
  two Basin losses with the ferry rescue and the stored replacement.
- Run `mantle-view.cjs --jewel` for the clasp, inventory and Loot card.
  Compare `jewel-carried-strip.png` with `jewel-bank-kit-strip.png` at
  the city and `jewel-bare-contact-strip.png` with `jewel-amber-contact-strip.png`
  after the gift. The 64-person run includes a repeat find at tick 21170
  and a rank increase at 51650. Use `--layers` with `--jewel` for the
  flood rescue and the cloak, mantle and sash through conversion.
- `mantles.png` pairs full and collar-only fittings when xXxKittyKatxXx
  earns silver fur and OatmilkOtis earns tawny fur. `mantles.webp` loops the profile walk.
  Compare `mantles-rear.webp` at the same stride (24 frames in 0.88 seconds).
  The train draws behind the figure in profile and on approach. From behind
  it draws over the back and under the pack. Both passes take wind at two
  and four frames of delay from the same walk. The portrait flips the
  shoulder axis, so positive local x carries the embroidery across the chest.
  `mantle-landing.jpg` shows the silver fitting on her next qualifying far crossing at Calder Works.
  The cloak replaces the back cloth under the pack. The yoke and fur use
  the shoulder mount. Both options keep the same protection.
- `wardrobe.cjs` uses the same fixture citizen in two fresh worlds. It changes
  the fitting order, steps until three pieces are fitted, and renders the
  starting pose and both earned outfits. `dist/wardrobe.html` loops the
  24 walking poses and displays all three bearings. The comparison stages
  poses on neutral ground; it is not a live broadcast capture. `costumes.png`
  shows all 15 starting outfits in roster order, five per row, each in a
  sampled unarmed walking pose. Below it,
  the named register uses `lock-studies.webp`, the same 288×344 paintings
  before the build reduces them to the 144×172 broadcast cells. The game
  does not load the larger sheet. Check the register for likeness and the
  live follow portrait for legibility with equipment.
- `pace.cjs` finds two real hits and saves fixed crops at −500, −100, 0,
  150 and 400 ms from contact (`dist/hit-<tick>-<offset>.png`, offsets in
  ticks). It checks that the stance and name stay within two desktop pixels
  of their positions one tick before impact through the sampled recovery.
  `dist/finish-8210.webp` is a two-second strip of the crown hart's fall
  (120 cells, 300×132 each, starting half a second before contact).
  `art/hart.js` records the seven blossom positions as the antlers tip.
  `atlas.blossoms` stores release time in ticks and offsets in atlas pixels
  from the animal's ground anchor. Rebuild after moving the branches.
  `dist/pounce-0.webp` and `pounce-1.webp` are 96-frame vertical strips
  of the first tawny and silver lynx pounces, sampled at 60 Hz. Each cell
  is a 300×150 canvas crop without the DOM label. `pounce-<rank>-<offset>.png`
  includes the label at eight offsets from the knock. The baked lynx poses
  and their live ground shadows share `lynxLeap` in `road.js`.
  `dist/orangery.png` follows Ravenclaw_Rae halfway through tick 2498.
  Check the gap between the bent head and the fruit. The lower branches
  leave shaded glass behind the pickers on both sides of the press.
  `dist/anvil.webp` shows the forge from tick 2293 (96 cells, 240×120 at
  30 Hz). The smith spends one iron at 2301 and finishes the weight at 2309.
  The porter collects it at 2314. Without a free smith, the porter takes
  one iron from stock instead. The crop tracks the anvil during departure.
  `dist/crane.webp` follows the first counterweight installation (96 cells,
  176×100 at 30 Hz). `road.js` supplies the same `rivetingBeat` to the
  driver and the bolt. The driver takes 16 ticks for the first blow and
  14 for the second. The ferry only benefits when `freightWork` records
  the fitting at stage 125.
  The three broadcast stills from `smoke.cjs` use 50 ms into the tick so
  stopping live playback cannot change the sampled pose. For comparisons
  use those stills; `pace-*.jpg` ends on a live frame and can vary.
  A separate 1920×1080 page runs seven playback samples. The last two follow
  a three-inlay citizen and a harness wearer. `travellingFrames` counts
  samples where the selected citizen advanced along a route; each outfit
  check requires at least 100 such frames. Each run skips 15 frames
  and records 120. `interval` (animation frame timestamps) and `callback`
  (time inside the frame function) report median, p95 and maximum in ms.
  `over33` counts intervals over 33 ms. `fightingFrames` counts frames where
  the selected citizen is still fighting. `dist/pace-<start>.jpg` shows the
  end of each sample, which can be after the fight. These short headless
  samples don't measure GPU time or predict sustained stream performance.
- `dispatch.cjs` exercises decisions and consequences without rendering.
  `resume.cjs` checks 171 save boundaries, including the shelf break, the four workshop upgrades,
  the double oil draw, the chill at tick 6492,
  the fall at 6493 and the interrupted otter dive at 15877. `content-test.cjs`
  checks shared references and reordered routes. Keep the legacy slot
  list in `save.js` frozen for old saves.

Generated comparisons belong in `dist/`. Record the input, scene, failure
and repair in the PR so a reviewer can regenerate them from that revision.

## Walking contacts

The 24 samples in portrait.js cover two steps. Each step starts on the
heel. Frame 2 takes the weight, frame 6 passes the planted leg and
frame 8 reaches the high point. The free ankle trails the knee. The
shoulder reverses before the wrist. Both hem and train respond to the
step, with the outer ribbon sampling four frames behind.

Keep the stance ankle linear with distance. Subtract the pelvis drift
before drawing it. A cycle spans 64 drawing units empty or 52 laden.
A diagonal projects one forward unit to 0.58 across and 0.36 vertically.
Basin roads accumulate projected distance at corners. The return phase
uses the road end as origin so releasing a pickup spur keeps continuity.
Run crossing.cjs for distance checks and wardrobe.cjs for all 3,240
stance anchors. These checks cannot judge natural motion. Compare the
three bearings at normal speed and step through toe-off at quarter speed.

## Painted walk strips

Both landings accept complete outfits through registerWalk in attire.js.
Pass a decoded vertical image strip, the outfit as worn, direction
(-1 away, 0 profile, 1 towards), mode (0 armed or 3 free hands),
style (empty for the default), density in pixels per drawing unit and
frames. Each frame is [originX, groundY, stanceX] in cell pixels.
Measure the first two from the top left of each cell to the root on
the ground. The third places the contact shadow under the loaded boot.
All cells have the same dimensions. Use transparent margins for loose
hair and equipment. The viewer mirrors the entire figure for travel left.

Register the complete strip after decoding. A second registration for
the same outfit and bearing replaces the first. The caller owns the image.
For a base outfit pass {look: {face: slot}}. Include each visible reward
in the outfit when painting a fitted citizen. Both the strip and the
modular drawing use outfitKey. The viewer samples by stride phase before
rounding to any atlas frame. It falls back to the modular drawing on a
missing match, cargo, work, rescue or transfer. The normal build registers
no external art. wardrobe.cjs tests phase, anchor placement, wrapping,
bad dimensions and changes of kit on a small in-memory strip.

The side view in portrait.js takes the sitter's jaw length, chin depth,
lid opening, eye width, gaze and mouth corner from the portrait table.
Place the eye relative to the bridge. The ear sits above the throat,
behind the jaw. Compare the moving head against the front study before
changing proportions. Check long hair at the ear and collar in profile.

## Missed departures and casualties

loseFieldKit in basin.js records lost rewards by item name and quantity.
The field copy loses them on the fifth wound or at the departure tick
if the citizen is still out. A banked delivery, stored item or unfinished
loom order stays aboard. The underlying identity, colours and combat
choice survive. Cleats, harness, inlays, seals, feathers, mantle, resin,
fang or tusk, equipped jewel and worn court garments can all be lost.

The city roster is frozen while the party is away. fieldKitMatches checks
the loss against that roster during reload. departBasin applies it once
to the returning citizen and keeps a receipt in Lost gear. A save
from before receipts existed still settles at departure. crossing.cjs
checks a missed departure with a stored sash and equipped cloak, a
tampered save, a fifth wound and a return after the recovery interval.
The ferry at the ordinary flood returns before the city leaves.

### Expedition inventory

`bindBasin` keeps the site map on O and inspection on I. The two views
exclude one another. The field ledger follows the scout on each owner
snapshot. Departure closes it before the ordinary inventory takes over.
The field copy only holds gear that travels with the citizen. Preview
losses on a copy with no jewellery collection, as in `fieldInventory`.
A pushed delivery with four wounds adds 1200 pending Hunting XP.
The inventory and Following card show it until departure. In the city,
Skills shows the new level and damage. See trade-view.cjs for both views.

Run manifest.cjs for SirNapsAlot’s second flax delivery and the queued
pear order at tick 2670. Compare dist/manifest.jpg with the receipt on
return. fall.cjs checks the risk order and recovery. broadcast-test.cjs
checks that the panel survives new frames without exposing order buttons.

### Pear cordial

On the High Road, `availableOrders` reserves the earliest free grower
and charges three pears, one salt and two reeds. The requester can cancel
through local press time 127 before the simulation runs that step. West
starts at travel 73 and east at 171. The grower spends 22 extra ticks at
the press after oil or resin. At 148 the client gets the maker's name in
`cordial`. The shift releases at 179 after the walk home. A grower can
bottle for themselves. Stores stay untouched without an order.

`paintCordial` in art/trades.js draws the inventory flask and the
two spouts in garden.js use the same artwork at 0.42 scale. Fill and cork
use the local press clock. The racked flask stays visible until unloading.
`cordial.webp` begins at tick 5133, 52 frames at 20 fps. Compare
`cordial.jpg` and `cordial-return.jpg` for storage and use.

The first loaded walk back on an ordinary landing transfers the maker
credit to `drinking`. Speed multiplies by 1.2 alongside the pack harness.
Arrival or ferry rescue clears it. Waiting for a crossing consumes no extra
doses. The unopened provision survives journeys in storage. With the
fifteen-person fixture, dunkmaster3000 unloads at tick 6016 instead of
6038. See cordial-test.cjs for save checks during filling and use.

# Orchard Lock: restart handoff

Status, 2026-12-15: local prototype. Automated development was paused by
the operator. This file is not authorisation to resume, publish or deploy.

Read [0080](../docs/decisions/0080-orchard-lock.md) for the intended game,
the [runbook](README.md) to play it and the [catalogue](CATALOGUE.md) to find
the implementation and reproduce the visual evidence.

See the [runtime migration plan](../docs/decisions/0081-orchard-runtime.md)
before adding simulation rules or changing the save format.

## Art baseline and stopping point

Keep the current 15 founding designs. The two existing Black characters
are the blue-armoured guard and the woman in the feathered ochre hat
(zero-based slots 4 and 12). The casting brief calls for no additional
Black character designs. Keep the East Asian studies in slots 2, 6, 8
and 10. Use the fair-haired and red-haired leads for equipment previews.
The earlier variants are archived, including for background reference.
This is an art direction note. Leave player identity, save data and
gameplay rules independent of appearance.

After a face change rebuild the cast and portrait sheets together. Compare
`dist/lock-studies.webp` with `dist/costumes.png` in roster order. The
wardrobe page also shows the earned winter layers with `M` on and off.
The earlier face studies remain available for background art in source.

Use [the local reference](baseline.html) after the [clean build](README.md#build-and-verify).
The broadcast frames establish the framing and relative scale of the
15 citizens. The orchard and winter should stay distinct even without their
titles. Keep the city readable from the moving tracks up through the working
decks to the roof garden and towers. Compare Following with Inspect at the
same tick: the larger panel only opens on request. Use the wardrobe link for
the three bearings, two earned outfits and portrait originals. Open a motion study to review it at quarter speed. Left and right step one frame and Escape restores the gallery. The motion
studies show where to look for contact and how long the recovery takes.
Compare the court carriers at tick 102 in `deck-foot.webp` with
the boarding queue in `traffic.webp`. Run `deck-foot.cjs` to check
the upper and lower flights with an empty hand and with cargo.
Compare lower-up.webp and lower-down.webp for the two directions.
Run crossing.cjs for gangway waits, saved queues and departure times.
In `rail-walk.webp` compare the uphill and downhill approach to
the discharge pipe. Run `rail-walk.cjs` after editing the haul line.
The selected citizen's worst stance drift fell from 11.26 pixels
to 0.18 pixels in these two crops. The test covers the rail bed
between the bridge and the bend. Check the turn onto the level
track separately before extending that stride to another trail.

At Calder Works, check the ford during the approach and the lift after a
citizen spends glass. Compare the raised crossing with the hunter's return.
On the west bank, check the pump handle against the worker’s hand and
the gauge against the piston. The container changes hands before the
worker turns. The ore gate should be visible even when the crew is away.
At Pale Mere, watch the ice reach the boots at frame 48 of `veil-rush`.
The courier crosses above the hunter during this cast. Check the ice at
ground level separately from the line hanging from the bird. In the fall,
look for the tips of the reeds sinking through the ripple.
Check `mere-iron` on the way back down. The basket should clear the dock
before it sinks and stay empty as the worker leaves. `mere-oil` shows the
spout and pickup. The two stations each serve one citizen at a time.
Compare `belfry` and `bell-path` with Rimewater's tow. The Mere has no
overhead cable. After the bell rings, three lights come on from east to
west. At 6605 the returning hunter is on the shelf. Without the order at
6400 the same hunter is heading south to the bridge.
On the second Rimewater visit, compare `dist/calving.webp` with
`dist/split-shelf.jpg`. The crack starts at the dredger after its shell
breaks. The winch drum carrier should slow down above the open water.
Check the boot positions against the ice rim at tick 9574.
At the water's edge compare `dist/otter-bank.jpg` with `dist/otter-pivot.png`.
`otter.cjs` captures two 96-frame sequences at 30 fps with the same crew.
In `otter-turn`, a second hunter interrupts the dive on frame 66. The otter
falls six frames later. In `otter-dive` the hit lands on frame 54.
At the Sun Steps, run `node orchard/footing.cjs` in the capture service.
Watch the bottom stone move down the bank in `dist/stair-crossing.webp`
and check the credit on the Following card in `dist/stair-return.jpg`.
Use `node orchard/treads.cjs` for both directions. In the reference
viewer, open “Sun Steps · ascent and descent” and slow the clip. Check
the rear boot at push-off and the loaded return on the right. In a
120-frame playback sample per direction the 95th-percentile intervals
were 16.7 and 16.8 ms. One climb and five descent intervals exceeded
33 ms while the repository gate was running. A second run after the gate
recorded 16.7 ms at the 95th percentile and no intervals over 33 ms in
either direction. These samples do not establish sustained performance.
At the Sun Steps compare the small shield emblem with the carved bird above
the spring. In the keeper clips check the shield against the hunter on frame
9 (counting from zero), then watch the knee and shield land separately in
the fall. Compare the two furnace drakes against nearby citizens, since the
Amber clip uses a different camera from Calder Works.
Watch the elder enter from the right in `elder-bank`. The far wing clears
the shoulder before the near foot comes down. Compare `spring-bank` with
`spring` to see the same turn during the Opal climb at gameplay scale.

Open `?basin` to check combat preferences. Select a citizen, choose a style
with 1–4, then reload and select the same citizen. The choice survives the
restart. The expedition itself starts over. Use `?basin&sortie` for repeatable
combat and compare the returning party with `dist/sortie-carry.png`. This
start ignores stored preferences and leaves them untouched.

At Calder Works, compare `dist/haul.png` and `dist/deposit.png`. Two glass
move to personal storage. The bearing housing counts as a fitting. The
court loom takes the insert and weaves a gold border on new pennons
(see `dist/loom.webp` from tick 7196). The
town keeps the governor for the ferry. The receipt disappears when the
carrier finishes unloading. On the next crossing, check `dist/governor.webp`
at frames 18 and 78. The governor sits on the winch before the first blow
and starts spinning after the second. A weighted rescue now leaves the
counterweight in place.

Follow the [winch drum](CATALOGUE.md#bridge-winch) from the broken shelf
to the lower quay. In `dist/drum.webp` the near hand supports the hub up
to frame 31. At frame 32 the drum sits in the cradle and leaves inventory.
At frame 92 the spindle starts its test turn. The upper governor stays
in place. In `dist/drum-lift.webp` the first scout steps forward as the
bridge reaches full height at frame 50.

The Sun Steps crew delivers the first seed wheel at tick 8092. In
`dist/seed-press.webp`, watch the green disc above the citrus press and
both glass tubes below the rail. At tick 8927 the still receives two oil.
The next oil draw on the same crossing would pay one. The part mounts
when the grower reaches the press; there is no separate installation pose.

In Alder Basin, compare the four settlement crops listed in the
[wide landing notes](CATALOGUE.md#wide-landing) to the roads in `dist/basin-820.jpg`.
Use `dist/loads.png` for a controlled comparison of basket contents. For
live movement use `dist/flax.webp` (90 frames of 320 × 176 at 30 fps).
Frame 42 is tick 137. Three flax enter the basket as the carrier turns uphill.
Check the hand and the direction of the first step in `dist/flax-contact.png`.

At the [western pasture](index.html?basin&fold), `dist/fold.webp` starts
at tick 832 (80 frames of 360 × 200 at 20 fps). On frame 52 the top roll
on the right leaves the bench. The carrier takes seven wool back to town.
The remaining 35 stay on the bench.

At the [south fields](index.html?basin&barley), `green.cjs` records
`dist/green.jpg` and `dist/green.webp` (60 frames of 576 × 272 at 20 fps).
Check that the sail tips clear the ground and that the water meets the
pond below the wooden trough. The carrier takes the first sheaf at tick 705.

Open [the grain delivery](index.html?basin&mill) to see the carrier leave
the bridge road for the [mill yard](CATALOGUE.md#north-bridge-mill).
In `dist/milling.webp` work starts at tick 1542. The sack rises into the
loft and returns with a red stripe. On frame 72 it leaves the hook.
Look for both bridge lanterns in `dist/basin-north-bridge.png`.

The [glassworks](index.html?basin&glassworks) opens when the archer comes
into range. Check the road under the willow in `dist/glassworks.jpg` and
the drake's approach in `dist/glassworks.webp` (72 frames of 420 × 224 at
20 fps). `dist/river-pickups.png` pairs the last gathering tick with the
first return tick at River Glass (404) and Salt (281).

The [salt house](index.html?basin&salt) opens at tick 252. In
`dist/salt.webp` (72 frames of 480 × 224 at 20 fps), frame 58 transfers
the first load. Compare the three fires in `dist/salt-hearths.png`.
The centre hearth goes dark after the second load at 800. The last
image shows a separate run with six carriers at tick 296.

The [eastern quarry](index.html?basin&quarry) opens at tick 825. Compare
the northeast corner of `dist/basin-820.jpg` with `dist/quarry.jpg` at
4×. `dist/quarry.webp` starts at 834 (80 frames of 480 × 200 at 20 fps).
The keeper hits the sword carrier at both 846 and 867. Check
that the spillway meets its reflection while they fight. `basin.cjs`
checks the two pickups at 913 and 932 and the 22 quartz delivered.

At the [western tarn](index.html?basin&slate), compare `dist/slate.jpg`
with `dist/slate.webp` (480 × 200, 80 frames at 20 fps from tick 789).
The reaper faces right toward the crew. Check the hull impact against
the opposite bearing at the [Lead works](index.html?basin&foundry).
`dist/ore-cable.webp` shows the Lead yard from the start of the fall
(448 × 304, 50 frames at 20 fps). The roller pairs should stay on the
upper cable as the empty tubs swing.
`basin.cjs` counts the stacks at ticks 856, 876 and 882 and follows the
three loads back to the city.

[Opal spring](index.html?basin&spring) starts at tick 518. Compare the
south bend in `dist/basin-820.jpg` with `dist/spring.jpg` at 4×.
`dist/spring.webp` starts at 527 (480 × 200 at 20 fps). Watch the climb
over the pool, the hold at 536 and the bite at 544. The three pickups
at 590, 604 and 611 leave three lots on the paving. `basin.cjs` checks
the visible lots against the stock and follows 45 opals back to the quay.

Open [the Copper party](index.html?basin&sortie) for the [ranged styles](CATALOGUE.md#basin-combat).
Compare `dist/sortie-poses.png` with `dist/sortie.png` at the mine. In the
reference clip the flash starts on frame 30 and iron chips fly on frame 33.
The reaper catches the caster after the spell leaves her hand. The second
arrow brings it down on frame 108. The party then walks up to the ore.

For individual harvests, watch the three carriers in `dist/cider.webp`.
Each walks to a separate basket and takes it back to the road. Check
`dist/harvest-pickups.png` for the eight sites using the same routing.
The [yard contract](CATALOGUE.md#orchard-timber-and-mineral-yards) covers
asset anchors and interrupted orders.

At the [dye works](CATALOGUE.md#north-bank-dye-works), watch
`dist/madder.webp` for three distinct picking poses. Each clump should
disappear as its carrier lifts the roots. The rear row stays intact.
After delivery compare `dist/madder-cloth.jpg` with `dist/madder-return.jpg`.
The second trip should show red cloth on the selected carrier and portrait.
The other two carriers still wear their original colours.

For the [nightwing siege](CATALOGUE.md#nightwing-siege), compare the first
flight above the river in `dist/siege-approach.jpg` with the same route near
the clock tower in `dist/siege-shield.jpg`. Check the first breach at tick
2203 against the early recall. The camera stays where the viewer puts it.
`dist/ward-stairs.webp` follows the upper deck approach from tick 1477
(96 frames at 20 fps). Check feet against the stair rail in `ward-stairs.png`
and the two occupied foredeck stations in `dist/siege-deck.jpg`.

Run `IDLIN_LONG=1 node orchard/ward-test.cjs` for fixed and growing crews,
recalls at 1, 900 and 1800, and reversals. The shortest gap along a lane
and the squared-distance check between feet cover walkers on the deck
routes and workers at stations. The quay formation is drawn separately.
Run `node orchard/ward-view.cjs` in the capture service for the broadcast
and replay comparison. Check `return-64-1800-motion.webp` at 20 fps and
`return-64-1.png` for the early recall. The three cuts in
`return-reverse-motion.webp` start at ticks 21, 99 and 195.
Press B with 80 seconds left to compare the same flight with the amber lens.
`dist/lens.png` shows the mast clearing the roof. In `dist/lens.jpg`, check
the four lit insets against the 29 charges shown in the lower left.

See the [expedition contracts](CATALOGUE.md#expedition-contracts) for the
six-stop world, its local captures and the limits of the sample. A general
inventory is separate work. Record specific defects against
the affected scene rather than reopening the whole direction. The generated
page is a review aid, not a verdict on a new build. Keep a copy of the base
page with its `dist/` directory outside the candidate checkout for comparison.

## Before a new worktree

The root checkout may contain work that Git has never recorded. Run
`git status --short -uall -- orchard docs README.md` and
`git ls-tree -r --name-only HEAD -- orchard`. A child starting from a commit
cannot see untracked source. Before assigning work, ensure the intended base
contains all the source and documents, including the capture scripts. Verify
from a clean checkout with the runbook. Generated `dist/` files stay local.
Never sweep unrelated scratch files into the change.

## Before resuming the queue

The operator assigned Orchard art direction to Codex. When a different
model conducts, reserve a Codex subagent for visual direction and review.
The conductor choice is open. Give the art reviewer the source, full desktop
capture, enlarged drawing and motion at normal speed. A still alone cannot
show whether a joint slips or a wing shimmers. The [silk study](silk.html)
is an example of reviewing a new family before writing its game rules.

The old `AGENTS.md` picture, issue #361, the old art gate and the scheduled
prompts were written for a different client. The older server, viewer and
their tests remain in place. Their passing gate cannot certify Orchard.
The redesign has no standing swarm policy of its own. On an authorised
restart, reconcile those instructions through the section 10 process before
dispatching builders. Review pending PRs and issues against 0080, keep any
useful simulation work separate and retire renderer tasks tied to the rejected
look. Check what each schedule would run before enabling it. Keep captures
serial and local. No new agents or schedules are needed to read this handoff.

## What actually runs

`index.html` runs a self-contained browser world. The roster comes from a
fixture, local orders act on a name, and one tab owns the save. The crew
travels, works, lands, hunts, moves freight, recovers cargo and fits gear.
Track the same member across phases. Following changes detail and controls,
not the camera target. The browser stops simulating when closed.

The optional local owner can advance without an attached renderer.
Run `docker compose run --rm -e IDLIN_LONG=1 dev node orchard/endurance.cjs`
for eight hours of accelerated simulation. The 15-person fixture reached
146 crossings and 25 Basin visits. All 719 snapshots matched after repeated
restarts with the same commands. The largest sampled world snapshot was 170,288
bytes with the shared rules and named landmarks. The short run covers one
hour. Neither run measures browser memory or frame pacing.

Orchard uses the shared Tactics VM for hunt decisions and the item
generator for rolled coats, charms and four weapon families. Other fittings
still have separate save fields. Saves use drawing coordinates and snapshots retain shared
object references. See the [runtime guide](../docs/stack.md#orchard-lock)
for the local input boundary and the [roadmap](../docs/roadmap.md#idlin-30)
for the remaining work.

The live owner admits 64 citizens, including pending arrivals. Keep the first 20 berths and shield
stations in order. New deck routes enter the freight planks at (785, 402).
Apron walkers turn at (397, 410) or (497, 410) to clear the glass bench.
The lower winches extend the existing pipes only as their seats fill.
A busy bench shortens the gaps between fittings so the last hand can
return before unloading. The job itself lasts 40 ticks.

Above 20 citizens, schema 4 and the stream carry public call times,
pending news and three highlights. Calls use permanent citizen keys.
The owner sorts simultaneous calls by key and gives each of four places
60 ticks. Repeated calls share the existing place. The simulation samples
danger and combat every ten ticks. The owner saves the order of citizen
keys and a slot on each highlight and visible call. A call keeps its row
when a new turn starts. Earlier saves start in crew order.
When several people share a rank, the next opening goes to the first
eligible key in the queue. A finished turn moves to the back.

Ordinary work fills spare rows. One such turn can start every 20 ticks
and lasts up to 60 ticks. A call or event can interrupt it at the next
sample. A turn cut short before 20 ticks keeps its place in the queue.
Follow and pointer positions stay out of the save. See spotlight-test.cjs
for the queue and restart checks. The new fields change checkpoint hashes
above 20 citizens only.

The simulation adds main-deck ranks of 20 with one fitting station per
five seats. Extra winches fill gaps along the foredeck and upper rails.
The upper row shares the painted stair. Stations use citizen indices. A
temporary swap of press duties changes the deck berth only. A scout
still holds the same shield station in every expedition.

Above 20, `occupations.ts` keeps the larger of the usual scout share and
crew size less twelve, subject to duty orders and essential work. Each
party numbers its own waves. The two files for each trail start in
adjacent rows on the quay. New arrivals step into their assigned places
from the west. The six files narrow to the width of the planks before
the crossing. For parties of 10 to 22 the upper hunt starts first. The
other hunt leaves 36 ticks later and the glass carriers start at 52. The
early ice route keeps its own start. On a level bridge, the rear ranks wait to fan out until
their feet clear the rails. Parties of 10 to 22 stagger their fighting
ranks there. The viewer draws the followed hunter last during combat
in these large crews. A recall can pass outbound hunters. Above 22
requests on a trail, send
four ranks at a time and allow a round trip before the next group.
The shelf has a separate start before the lift opens. On the return,
compare distances to the first shared stone when paths start at different
quay places.

Keep `wave`, `partySize` and `quaySlot` from the checkpoint until the next
allocation. A landing without the two optional fields uses global waves
and citizen indices. The owner and viewer share `formations.ts` through
`shorePoint`. A moving scout can step aside for another scout. The optional
`sidestep` records both ends of that step in tenths of a pixel so a
viewer can join mid-stride. Rebuild the rules bundle before comparing paths.

Run `IDLIN_LONG=1 node orchard/population-test.cjs` in the dev service
for fixed and growing crews through two expeditions, up to 64.
The quay probe also runs 100 starters and a crew growing from 64 to 100.
The six files extend west by six places each for crews over 66.
Use `node orchard/population-view.cjs --quay` for the five 100-person
landing and transfer scenes at both widths. Run `node orchard/population-view.cjs 100` for the full trip
including the winch close-up. Public admissions stop at 64.

For 65 to 100 workers, the Basin uses three pairs of winch rails. The
outer pair stands on a split timber apron. The workers walk at the city
deck pace and take the longer routes first. The existing layouts and
slower stair pace apply through 64. Both the painter and the walkers use
`ward.station`. Check staggered recalls with `node orchard/ward-test.cjs`.

A gather order at a winch records whether the trip looked safe in
`checkReturn`. Recheck safe trips at both ends of the ramp before
reserving the next turn. Old orders without a marker retain their timing.
An exhausted site cancels a queued trip at either end. The paired capture
`mantle-view.cjs --returns` follows Demo22 through the last safe tick.
See CATALOGUE for broadcast and replay captures.

The 15 founding likenesses have preferred slots and `member.look`
travels with each save. A fresh non-founder gets
a hairstyle and garment from the name hash. Fresh crews resolve matching
faces and outfit colours in sorted name order. A late founder whose face
is taken gets a spare face if available. After all 15 faces have been
used, the second wearer gets a distinct haircut and garment. Further arrivals use the least occupied face and can repeat an outfit on a different face. Settled citizens keep theirs. Existing saves keep their
choices, including duplicates. See
`CATALOGUE.md` under Character variation for pose and cache rules. From version
2 onward the initial crew keeps its first names as immutable keys.
If an arrival reuses one of those keys, the owner assigns the new citizen
a key made from `~` and the zero-based registration index. The public label can
then differ from the stored key for both citizens. Use `citizenLabel`
for display and the stored key for Following. The crew file sets
the initial crew's display names at owner startup. Versions 3 through 6 record late
arrivals in input order. The first `aboard` entries follow the sorted
initial crew in the world. The remainder wait for the next ordinary
unloading tick. The owner checkpoints both reservation and boarding.
Version 5 stores each arrival's account hash, first name, current name and
last accepted rename revision in that order. Revision zero means the first
name still applies. Rebuild keys from first names in seat order, reserving
each key before deriving the next. Reserve current names separately for
display. A change to an active label rotates the viewer session. Compare
`reused-name.jpg` and `renamed-arrival.jpg` from `crew-view.cjs` at the
same Rimewater tick.

Version 7 adds `arrivals.line` when boarding order differs from registration
order. Its entries index `arrivals.seats`. The first `aboard` indices match
the world, followed by pending reservations. Omitted indices are standby
accounts with saved connection revisions. Derive keys in registration order
before reading the line, even for accounts without a place. The owner keeps
at most one extra roster of registrations to bound churn.

## First integration work

The browser replay in `replay.cjs` follows LuckyLuka_ from the forge to
the hart trail. It sends F and T at tick 610 and reloads in transit at
2471 and with one glass at 3250. The saved world must match a separate
uninterrupted simulation at both points and after banking at 3500.
`sessionStorage` holds the followed name per circuit in that tab. Only
the simulation goes in the world save. Compare `dist/replay-2471.jpg`
and `dist/replay-3250.jpg` for the request and return reason.

The replay then removes an earned shoulder piece, reloads and puts it back
on. See `resume.cjs` for ownership, older saves and stagger with the slot
empty or filled. Guard jewels use the same serials as hunt drops. The
finder stays on the piece through trades. `jewels.ts` rebuilds the
clasp and family index from bag order and the scout's worn serials.
Run `jewel-test.cjs` for competing offers, settings and legacy conversion.

**Shared rules.** `runtime.cjs` loads the simulation for the owner and its
tests. In a checkout it imports `rules.ts` directly. The portable
owner and file viewer both load `dist/rules.js`. Run
`docker compose run --rm dev node packages/client/orchard.mjs` after
changing a rule or the shared curve. The asset build does this too.

**Owner checkpoints.** Schema 4 writes a plain town, tables of shared
records, the stop ID and equipment. Declare each new simulation field in
`checkpoint.ts` and test a restart while it matters. Give shared state a
named relationship or a key. Keep drawing state local. The owner writes
the new form on the next save after a successful load.

**Broadcast frames.** Use `packWorld(town, true)` to write a `$frame: 1`
record and `unpackWorld(text, names, arrivals, true)` to read it. The
public layouts omit private programs, conditions and the rotation queue.
The viewer gets a retreat flag and the custom plan tag `Hunt rule`.
The reader also removes custom conditions from earlier graph frames.
Use `packGraph(town)` for old fixtures. Run
`checkpoint-test.cjs` after rebuilding the bundle.

**Routes and stops.** The world schema and the owner's account envelope
have separate version numbers. In `save.js`, a root without `$schema`
uses the 132 original slots in `legacyLandmarks` followed by the graph
records. Never append to that list. For graph fields, schemas 2 and 3 write
`[string]` for a fixed landmark, `[number]` for a zero-based record
and `[]` for an absent value. Preserve the shared objects on reload.
Each runtime calls `createRoutes()` in `routes.ts` once. Register fixed
paths there with `namedRoute`. For Calder, Pale Mere and Sun Steps use
`regionalPaths`. Keep shared points by reference and give shared prefixes
a permanent name like `steps/stair` independent of registration order.
The reader matches inline approaches in older schema 2 and 3 saves
against the full trail after the home and lift points. Waypoint IDs
include coordinates and station IDs include trade names. Provide a
migration before moving a registered point or renaming a trade.

`deck.ts` owns berth access, gangway reservations and transfer steps.
`world.js` supplies the bank or shore starting point and advances
walkers in crew order. The transfer reads the earlier walkers’ previous
positions so everyone sees the same queue at the start of a tick.
Define new roads and speeds in drawing units and drawing units per tick.
Use `advanceRoute` from `routes.ts` for shore walks and ferry rescue legs.
It rounds the current distance, signed stride and limit separately to
millionths, the same precision as deck transfers. Pass the original stop
as the limit so a queue, hunt or route end keeps its exact coordinate.
The painter and saves still use floating point. The saved transfer
contains its route, including cumulative stops. Keep the arrival ticks
in `content-test.cjs` as a reference for integer movement.

The stop ID in `$stop` must agree with the journey counter. Changing
the circuit order requires migration. Both Rimewater visits have
distinct IDs. `content.ts` defines the encounters and validates saved
event participants and times. A new combination can reuse these rules.
New terrain still needs routes, painted layers and movement checks.
Run `content-test.cjs` after rebuilding the browser rules.

**Landing recipes.** In `recipes.ts`, give each conversion a permanent ID,
input and output stock keys, the costs below and above the ten-citizen
threshold (ten pays the larger cost), and the output count that stops
new batches. Set the two saved action strings. Bind the recipe to its
role in `landingRecipe`. A new role also needs an assignment, a work
road and viewer wording. Keep the existing bindings for paid loads.
The still and forge each deliver one unit. Their workers take whole
batches in crew order. The viewer estimates available inputs in the
same order without changing the snapshot. The deck refinery spends
surplus oil under a separate rule.

Rebuild the browser rules and run `workshop-test.cjs`. Its trial still
costs three oil and stops at two fuel. The nine- and ten-person voyages
reload both paid jobs and reach the first lift at ticks 507 and 891.

**Equipment.** Schema 4 stores `equipment` in crew order. Schema 3 calls it `$equipment`. Each
entry has the permanent citizen name, glass slots, a bag and a field
record. Use `equipment.ts` for the record and `loot.ts` for item rolls,
offers, wear and loss. The bag holds the rolled pieces themselves.
The Blot uses rarity draws 0–99 at level 10 and above. It takes the
first attack line of a blade roll. The existing rare signal covers
both rare and unique drops. Orchard puts the burst from slice §3.9
on the second rank of the same trail pack. Other trails are separate
encounters. The killing contact records the burst for replay. Check
`blot-test.cjs` and `mantle-view.cjs --blot` against the ordinary blade
with the same line.

`loot.tempering` prices each numbered line from its tier and item level.
The local confirmation and chat order both use that recipe. Spending
moves personal glass from `member.stash` to `town.setGlass` (Glass in gear).
The total glass banked stays fixed. A trade or loss never refunds glass.
Only the existing roll changes in the save. Run `temper-test.cjs` and
`mantle-view.cjs --temper` for the paired third-trail hunt with charm #12.

A rolled piece with state `stashed` occupies one of twelve reserve
places aboard. It stays in the same array and counts against the roll
sequence. Load and gift checks skip it. Only `take` moves it back.
Run `stash-test.cjs` and `mantle-view.cjs --stash` for the transfer
and the full Loot card. A null
bag means the citizen has never held a piece. An empty array means the last
piece left the bag. The field lists worn serials from that owner's bag.
On a fall the field list empties. The owner's pieces stay aboard until
the expedition settles the loss. Keep that distinction on restart.

For a new fitting, define its slot, payment, capabilities and loss rule
before adding a drop source. An inlay, cleats and a harness share three
glass units. A new order can change the next pattern while the current
kit stays worn. Never infer the worn slots from the pending order.
The first fitting at age 34 or loan handoff at age 60 sets
`kitVersion: 1`. The glass piece in the bag owns all three slots.
Check the saved projections against it. A stored kit projects zeroes.
Use `glass.held` for loan eligibility, the kiln and the held sensor.
Use the projected fields for movement, attacks and drawing.

Older private saves gain kit serials in crew order after validation.
Convert the field references and any pending loss receipt too. Older
public frames keep the unnumbered slots. A numbered save must specify
`nextRoll`. After accounting for the three older types of awards,
the remaining serials must cover every roll and every surviving kit.
A kit lost in the Basin still used a serial. Run `glass-test.cjs` for
both loss paths and `mantle-view.cjs --glass` for the live handoffs.

**Fitting benches.** `benches.ts` places five shops and sets the queue
on departure. Keep the shop IDs stable when editing the deck. The fitting
runs for 40 ticks. At age 34, `fitGlass` spends the glass or replaces the
mantle. Run `bench-test.cjs` to replay the handoff in both builds.
`fit-test.cjs` checks the Tactics decision before booking. Run
`fit-view.cjs` for the Plan line. At tick 5040 SirNapsAlot takes the
fitting with two glass. At tick 5150 brb_snacks has kept one glass and
is calling the hawk back. Both sent `!fit banked(glass) > 1` at tick 2283.

**Winter press.** On departure, `gardenShift` checks the two orchard
berths after fittings and the kiln are booked. A reservation makes resin
instead of oil. A Basin loss can cancel a trade-in after booking without
sending that citizen to the press. Travel pauses during this detour.
The west press draws first. Each draw adds one maker name to `balm`,
or two if the meter is installed at the time of the draw. The east
worker can install it between draws. Saves omit the installation tick,
so once both workers have reached the still the reader accepts either
one or two earlier west measures. On landing, hunters take measures from
the front. The next boarding can change berths before the queue resets.
Run `cordial-test.cjs` for both shifts, the meter and partial use.

**Freight.** The city books freight before the kiln and assigns an anvil
worker after the other jobs. Keep that ordering when adding work. The
porter reserves one iron until the smith starts or the porter collects
it. The driver installs the load 125 ticks after the lift starts.
The owner and viewer restore each job through `createFreight` using the
same deck and anvil. Run `freight-test.cjs` after rebuilding the rules
to check the handoffs and delivery counts through unloading.

**Hunt loot.** `loot.ts` restricts the shared affix pool to effects the
fight can resolve. The citizen’s identity and the next hunt roll number
seed each roll. The level starts at one and increases with journeys up
to the shared limit. Fortune increases the base 25% rare chance by its
relative percentage. Draw the slot before rarity and draw a weapon family
only for the weapon slot. Five rolls out of eight match the hunter's
style. Each other family gets one. Bases change at levels 20 and 45.
A matching weapon and a worn charm resolve together on contact in ordinary hunts
and at release for Basin shots. Coat armour and matching resistance
reduce stagger to a minimum of three ticks.

The containing citizen owns each record. Both `nextLoot` and
`nextRoll` start at one. Every issued piece takes a serial. Only a hunt
drop takes a roll. An upgrade keeps its serial. On loading an older
owner save, subtract lifetime mantle, court and jewel counts from the
next serial to recover the next roll. Public frames omit the roll.
The Basin references worn records and checks their identity
on load. A loss receipt removes them from the owner on departure. Offers
store the recipient’s simulation key until accepted or unloaded.
`loot-test.cjs` checks both loss paths, browser roll parity and solo fights.
Run `worn-view.cjs --styles` to replay the same hunts before and after each
swap. The contact strips enlarge the live road canvas four times. The
field uses its own Following camera. The two views use different scales.
`smoke.cjs` captures the inventory in `loot.png`. The chat replay in
`broadcast-test.cjs` writes `broadcast-loot.jpg` after a gift and equip.

**Tailoring.** A mantle in the shoulder slot supplies the rank used by
the figure and the hunt. The reader checks that projection against the
bag. Before the first tailored serial, a legacy rank becomes a piece in
crew order and the field gets a reference or a numbered loss receipt.
The owner keeps all six hunt places. Run `mantle-test.cjs` for the bench,
trade and loss paths and `mantle-view.cjs` for live and replay captures.

**Worn pieces.** `dressedLook` in `attire.js` reads the active citizen or
scout. Pose keys include the worn coat, charm and active weapon base
and rarity. Keep the coat beneath
the head, arms and loads in `miniature` in `portrait.js`. The chevrons
and cloth grain live in torso coordinates. The charm swings with the
stride and only its cord shows from behind. The portrait uses a separate
pendant over the wraps so the clasp stays visible in the tighter crop.

Run `fittings.cjs` for the 15 faces, four wearing states, layered wraps,
directional walk and action studies in `dist/hunt-*`. Run `worn-view.cjs`
for a portable voyage and read-only replay. SirNapsAlot receives two
coats and a charm from pixel_pete, stores one coat and misses lift-off
on the Opal road. The two `worn-*-20fps.webp` sheets each hold 64
consecutive 320 × 224 crops in eight columns, read left to right.
The 20-citizen run in `worn-view.cjs --gear-only` checks the same
portrait and pose pixels live and on replay. In `gear-compare.jpg`
joshyboy88 replaces #25 with #71. The preview shows Hit 8 → 9 and
Fire 1 → 0. The long blade hits for 9 at tick 48220. The flood receipt lasts
until the ferry passenger reaches the quay.
Use `voyage-pace.cjs --equipped` for the 20-citizen stress run.

**Ordered Tactics.** See [chat examples](LOCAL.md#ordered-tactics).
At departure, `bookCrossing` previews the mews and glass loan before
choosing the caster. If that choice shifts either job to a tentative
weaver, the weaver can try a later row, including glass. Each retry
excludes another weaver from the preview. The loom uses the actual
bookings once the caster, keeper and loan are settled. Resume uses
the saved jobs. `make-test.cjs` covers both conflicts at tick 8222.

The style decision in `styles.ts` reads completed parties on trails one
and three. Basin scouts choose after all site changes on that tick.
A gather order that sends someone out immediately also runs the decision.
The usual style fields carry the choice through reload and settlement.
Run `style-test.cjs` for both builds and `mantle-view.cjs --style` for the
manual and rule-selected shots.

The citizen owns the rows, fallback and latest decision for each context.
Pass the owner into stepBasin for voyage decisions. The scout keeps no
second copy. The checkpoint reader validates programs before play and
public frames omit them. `occupations.ts` allocates the landing roster
and swaps existing stations in assignment order. Never add a station
to satisfy a preference.

Run `node orchard/programs-test.cjs --cost` for the 64-person comparison.
It alternates five pairs of 5,400-tick runs after warmup. Every citizen
has four conditions per decision in the programmed run. All miss, so
the two checkpoints must match after removing the programs.

**Followed hits.** A target keeps contacts for 20 ticks. The viewer
shows the latest hit from the followed citizen for nine ticks. The
optional `damage` field records health removed after the hit resolves.
A killing blow sets `finish` even if the pack immediately changes rank.
Older hits and loot awards carry no damage. Run `combat-test.cjs` and
`mantle-view.cjs --hits` for simultaneous strikes and fresh replay.

**Hunt decisions.** `tactics.ts` compiles the named programs once when
the rules load. To give a pack a different target preference, add a
program to `packs` and select it in `target`. Use `attack(carrier)` for
the heaviest load or `attack(nearest)` for the shortest reach. Equal
reach falls back to load, then the later roster slot. Choose once when
the charge starts. The snapshot holds the actual target through impact.

Citizens decide together when the first quarry falls. The hunt passes
the same group to each program before changing any direction. The
pair plan checks that a second hunter is staying. Custom conditions
read the group before this check. Only the condition or named plan
and margin are saved. The bounded cache can be cleared without changing
the outcome. New sensors need both a compiler allowlist entry and a
matching integer read in the adapter. Keep this decision stateless.
Use `tactics-test.cjs` for owner and bundle parity, then `smoke.cjs`
for the paired heron hunt and `broadcast-test.cjs --chat-events` for
a custom condition that survives a rename.

At level 10 and above The Rattle uses rarity draws 100–199 after
The Blot’s 0–99. The current charge target and fighting party decide
the extra chance at rare loot. Run `rattle-test.cjs` and
`mantle-view.cjs --rattle` for the trade of #123 and Demo13’s bow #135.

The Loot card and chat both call `loot.reforging`. The owner checks the
current material balance when the order arrives. See `reforge-test.cjs`
and `mantle-view.cjs --reforge` for pixel_pete’s first coat at Calder.

Hoist changes a stored magic padded coat in place. The field scout and owner
share the numbered piece, so tearing it on the fifth wound changes both
views. The optional scout field `hoisted` names the torn coat until the
scout returns, falls or misses departure. It drives the Followed card only.
Run `hoist-test.cjs` and `mantle-view.cjs --hoist` for #43 on the Opal road.

A numbered drop starts the haul decision in `programs.haulDrop`. A paid
dash records the carried serial until the runner banks or boards the ferry.
At tick 7768 in `dash-test.cjs`, Demo11 pays from stash and brings #11
home at 7877. Without Dash the flood takes it at 7892. Check both returns
with `mantle-view.cjs --dash`.

The operator decides whether to brace the lift just before earning the
opening XP. `programs.openLift` adds three seconds for one personal glass
at Engineering 2. The city’s lifetime glass count stays put. The spend
goes into `setGlass` and the three-second `brace` receipt stays visible alongside `award`. Check `brace-test.cjs`
and `mantle-view.cjs --brace` at tick 76479. The extra time lets
Ravenclaw_Rae and zzz_jen bring back pieces #90 and #91.

Guard XP lands before the hunt decision. At Hunting 20 the first
eligible snare row in crew order reserves the pack’s only snare.
That hunter stays and pays with the first glass before it enters
their load. The hold uses `rootUntil` and starts on the next tick.
The pack records the payer’s crew index in `snare`. The viewer counts
down from `entry` so a later Briar hit cannot extend the receipt.
Check `snare-test.cjs` and `mantle-view.cjs --snare` at Calder’s first
shell break at 7451. The snare holds through 7481.

**Progression.**

Save XP on the town citizen under stable trade IDs. Missing XP on old
saves starts at zero. Convert old skill points with progression.migrate
after validating the city and any pending Basin credit. New trades need a name,
a reward at the tick work resolves, a level effect and a ledger row.
Keep previews and estimates out of the save. The named tests below
cover two cases where awarding XP too early would pay twice.

- `hunt-test.cjs` checks that a shot arriving after a rank change earns
  nothing. A hit grants four XP per point of health removed, excluding
  overkill. A first machine or bank guard victory grants the party 4500 XP per fighter.
- `crossing.cjs` checks that expedition departure grants three Hauling XP
  per banked unit without a wheel and 80 with one. It also checks 60
  Engineering XP on each completed flywheel stroke. An empty return after a fall or stranding earns none.
- Run trade-view.cjs for the 15-opal delivery at tick 3585. Check the 1200
  pending Hunting XP and the Skills row after departure. The test compares
  browser and owner migration as well as live and replay text.

**Detached clock.** `clock.cjs` runs the full circuit in Node with the same
world, orders and save codec as the browser. `detached.cjs` compares it
with an uninterrupted trip. A local adapter passes the sender separately
from the command, for example `owner.chat("LuckyLuka_", "!trail")`.
The caller owns sender authentication. Unknown senders, unavailable orders
and extra arguments fail. A command changes owner state immediately and
appears in the next published tick. A single attached listener receives
an initial snapshot and one per step when it can keep up. Return a promise
from the listener. While it is pending the owner remembers only that the
world changed. The next delivery contains the latest tick. A rejected
delivery disconnects the listener. Detaching leaves the clock running.

The [portable edition](LOCAL.md) uses the same interface as detached.cjs.
In `--viewer` mode, broadcast.cjs serves the files named in index.html
plus the Basin landscape on 127.0.0.1:4320. There is no directory listing.
The view.js response includes the first snapshot and watch.js. Each tab
asks for the frame after its last serial number. A slow tab skips to the
latest snapshot. Up to eight requests can wait at once. A lost connection
leaves the last scene visible. A new process changes the session ID,
so the tab reloads from the new owner's snapshot even if the tick fell
back. The session ID identifies a restart. It does not authenticate a user.
Anyone with local access can read the world. Keep the adapter on loopback.
Only trusted standard input can supply orders.

The test injects `window.orchardStream.initial` before `view.js` loads.
After `window.built`, call `window.orchardStream.receive(snapshot)` with
the packed JSON string. Older and duplicate ticks are ignored. Selection,
gait and outfit caches follow the fixed roster index across snapshots.
The page interpolates the prior and current positions for up to 100 ms
and holds when updates stop. Following and inventory stay local. The
viewer cannot send orders or write a world save in this mode.

`openClock(names, file)` reads an existing save or starts a fresh circuit
when the path is absent. It saves each accepted order before returning, every
100 ticks and on stop. Call `checkpoint()` for a manual save. A failed
write halts the clock and prevents further checkpoints. Synchronous calls throw and timed
steps report the error to the optional third argument of `openClock`.
Reopen the owner from a verified save after resolving the error.
Use one writer per world. A checkpoint compares the previous contents,
syncs a sibling `.writing` file and renames it. An interrupted write may
leave that sibling behind. Preserve both files and inspect them before
recovery. The test reloads a checkpoint from a temporary directory,
exercises a listener stalled for 40 ticks and rejects a stale writer.

The [local input adapter](README.md#local-owner) accepts a trusted fixture
sender on standard input. With `--crew` it resolves `senderId` from a private
file. Only the local save contains the roster digest. The wire format
stays the packed world with names supplied at viewer startup. Boarding
rotates the viewer session. A 409 makes the viewer fetch the new roster
while keeping its Following key. Account hashes stay in the owner save.
Versions 4 and 5 store up to 128 accepted message ID digests per key.
The receipt and world advance together. Reopen after a failed checkpoint
before retrying a message. See [delivery limits](LOCAL.md#local-chat-adapter).
No external account is authenticated. Use
`openVoyage(crew.names, file, onError, crew)` with the result of
`readCrew(config)` for a custom crew and a separate file for
expeditions. Pair that owner with `index.html?voyage`. A route mismatch fails
before playback.
The viewer keeps its own focus and zoom. The owner's field orders and
camera remain untouched. The owner saves on both expedition boundaries.
`owner-test.cjs` exercises the process and `detached.cjs` covers reconnecting
during a siege and returning to the inventory after departure.

## Reading the broadcast without controls

Use [0082](../docs/decisions/0082-orchard-hud.md) for new HUD work.
Keep action wording in saves stable. Map it to short tags in `hud.js`.
The clock and stores use the same glyphs as the ticker. Each loot stat
has its own row. The sign shows the arithmetic change and the chevron
shows whether it helps. Read contact history from the target. A delayed
frame can contain several hits and drops.

The broadcast loads `band.js` before `view.js`. Standalone play shares
the route calculation and leaves the crew band empty. The band uses the
crew index, never the order of the depth-sorted figures. Keep the display
label separate from that index. Each marker starts above the projected
head. It searches nearby gaps between bodies, HUD panels and other markers.
Each seat through 20 fits on one line. Hover the icon for the activity
or the name for the full login and activity. Long names use an ellipsis. Departure warns when the remaining
time is at most the return trip at the citizen’s current carrying pace.
The gap in the Basin layout keeps the Opal fight visible at 1×.
On landing and boarding, `band.js` chooses a gap from the work road.
Above ten citizens the mine sits between columns three and four. Above
five the winter press sits between two and three. Pale Mere needs more
room on the east side of the press for the otter fight. The positions
depend on the road and roster, so a pickup or a change of task leaves
the columns in place. Check both routes with `lift-view.cjs` and
`press-view.cjs` at the ticks in the catalogue. Changing the camera,
hull or roster limit requires a fresh layout check.

Run `node orchard/band-test.cjs` in the capture service after the build.
It feeds owner snapshots through the viewer twice. Compare ticks 735,
750, 759 and 765 for an attack and recovery, 2440–2500 for deck movement,
and 4830–4900 for the shield and Opal party. The Opal order is issued at
4200. Check the actual viewer connection with `crew-view.cjs`. Its
`band-before.jpg` and `band-rename-*.jpg` show seat 09 at Rimewater with
Orla followed. The time suffix is in tenths of a second.

### A returning citizen

After building the art, check the capture lock and run
`docker compose run --rm --entrypoint node capture orchard/returning.cjs`.
The full baseline includes this test. It copies the portable owner and
starts with the 15 names in `crowd-15.txt` and temporary account IDs.
Iris boards in seat 16 and earns ice cleats by tick 8700. Compare
`dist/returning-before.jpg` with `dist/returning-restart.jpg` at Pale Mere
(tick 8800). The forge clothing comes off on landing. Following stays
with the same citizen, now called Linnet, through the owner restart.
The test compares portrait pixels before and after that restart.
The new Iris in `dist/returning-newcomer.jpg` has a separate kit in seat 17.

The same run checks the next public frame after rejoining, rejects a
duplicate duty order and a stale session, then exercises streamer-only
lens control at tick 15500. It uses local account events and no live
chat connection.

## Saved expeditions

Use `?voyage` to run the browser circuit with detours. Advance through
`stepVoyage` only. The city has boarded and booked its workshops when the
field crew leaves. The travel clock waits at zero while the world tick
advances. Field positions, orders and combat belong to `town.expedition`.
The initial crew uses sorted keys. Later arrivals keep their admission
order. Preserve field site and jewel references when saving. Restore
Following by the original key across reloads. The detached owner uses the
same step function with `openVoyage`.

Define Basin sites in `destinations.ts`. Append a permanent lowercase ID,
resource label, yield, encounter and at least two integer waypoints. Keep
assignment order stable. The Watermill has its own ID outside that order.
Check the painted road and add the resource to its harvest and cargo rules.
A save refers to each fixed road by `basin/<id>`. Changing its geometry
requires a migration for citizens already on the road.

Keep the old label map frozen. Only expeditions with no destination IDs
use that map and the embedded road check. The loader restores site order
without replacing objects held by citizens. Run `destinations-test.cjs`
after building the rules bundle to check both catalogues and replay.

At departure, deduct lens materials first. Apply spoilage in site order by
first delivery. Only then add cargo to stores and convert full batches of
iron and pitch. A missed departure costs the carried bundle and equipped rewards.
Stored items survive. The citizen returns for the next crossing.
A local join during the expedition waits until the next ordinary landing.
Leave and rejoin events in [LOCAL.md](LOCAL.md#disconnect-and-return)
change only the private order permissions. Use `orderInput` for adapter
traffic. Direct clock methods are trusted simulation controls.

The [Twitch reader](LOCAL.md#twitch-chat) authenticates the streamer and
passes joins and orders through `orderInput`. It has no presence feed.

A guarded trip defaults to retreat on wound four. Only the citizen can
commit to staying. A new destination before pickup cancels that commitment. Once loaded,
changing the next destination preserves the delivery bonus. A fifth
hit destroys the bundle and equipped rewards. Stored pieces and prior deliveries
survive. The field counts casualties immediately and departure books
deaths and pending Hunting XP once. Recovery takes 80 ticks at most, even without a
jewel. Run crossing.cjs for both choices and a reload during recovery.

At a keeper site, `basinTarget` runs before the charge advances.
The keeper sees the shortest active style range and the number of
other fighters. Its nearest choice draws from the zero-range scouts.
The hit count rotates ties. A VM fault falls back to crew rotation.
The resolved citizen is `site.target`. At contact `site.landing` holds
the impact point through recovery even when the target changes.

The reaper and drake run their programs when they acquire a target.
The reaper picks the nearest fighter and the drake picks the farthest.
The seed drill uses the hit count alone. All three keep the chosen scout
until contact or departure. A replacement starts a full charge. A saved
machine charge without a target uses the scout the old viewer would
have marked. The public frame carries the same scout as the owner.

Run `aim-view.cjs` in the capture service for Amber, Copper and Opal.
It checks the warning against the live owner and two replay pages at
both widths. The second page opens during the warning. The checkpoint
at ten ticks to contact must reproduce every frame through recovery.
Set `IDLIN_AIM_REFERENCE` to a portable build for comparison stills.

Run `keeper-view.cjs` in the capture service. Compare the Silver yard
in `keeper-briar-contact.jpg` and `keeper-sword-contact.jpg`.
The two 20 fps WebP sheets have eight columns and eight rows of
640 × 320 frames, with contact at frame 28 counting from zero.

The five pips show life left. The notch marks the safety limit.
The Following card and crew band read the last recovery when a wounded
scout turns back. A new destination or cargo takes precedence. The drake
warning overrides both while the scout is in reach. Run `retreat-view.cjs`
in the capture service to compare the portable broadcast and read-only
replay at 1920 and 1280. Check `retreat-early-1920.jpg` against
`retreat-stay-1920.jpg` at tick 2860 after restart.

In Alder Basin, `basinPin` measures the current name on each draw.
It tries either side of Find citizen before moving below the corner
readouts. The line to the citizen starts at the diamond. Compare
`retreat-early-passive-1280.jpg` with `retreat-finder-open-1280.jpg`
and `retreat-finder-wide-open-1280.jpg` for the wrapped name.

Opal’s spring drake can catch a retreating citizen. Run crossing.cjs to
compare a lone retreat with an early recall, a second fighter arriving
and an archer already beyond reach. The other guards stay at their sites.
The flying horde still attacks the shield alone. The cable ferry on ordinary landings rescues citizens before departure.
Its cargo protection still applies.

At Calder Works the upper party can close the discharge above the
far ford. Check valve.webp and valve-return.jpg against resume.cjs.
The flood deadline still applies. Check late orders on smaller crews
before changing the stop length.

The glasshouse flywheel uses tin, quartz and bog oak on repeat expeditions.
Check the reserve at the first wave with flywheel.cjs. Both city orders
default to keeping the materials. See the catalogue for charge timing.

The two glasshouse shifts can bottle stored pears with salt and reeds.
Run cordial-test.cjs for the paired journeys, owner-test.cjs for chat and
cordial.cjs for the live views. The expedition itself never uses the flask.
A crew with no available grower has to wait for another crossing.

Opal from the spring can shorten recovery in the next expedition.
Use Q during travel or send `!setOpal`. Compare the two runs at the end
of crossing.cjs and the inventory in dist/opal-setting.jpg. The settings
share one socket. General item affixes and changing settings remain open.

**Court equipment.** The loom hands a paid order to `court.finish` at work tick 78.
The bag owns each numbered piece. The sash and laurel records on the
citizen mirror the maker key, completion tick and worn state for the
portrait and field. A trade moves the piece and updates both records.
The loader uses the lifetime `woven` count to check the equipment sequence.
Its absence identifies older clothing records. Convert after checking
the old field kit and reuse the new serial on the loss receipt.
Run court-test.cjs and crossing.cjs for the two runtimes and old saves.

The court spends flax and silver on sashes and wool and hemp on cloaks. See
[the catalogue](CATALOGUE.md) and sash-test.cjs. Other unused Basin
goods still need recipes. A stored cloak or sash survives an expedition casualty. A worn one is lost. An order can wait several crossings for a free worker. In the solo
fixture the smith can weave once the fitting bench and forge are idle.

Pale Mere uses the same bell for both return routes. See vigil.cjs for
the drowned tower and the widow trail, dispatch.cjs for the paired trips
and resume.cjs for a restart between the bell and the lights.

## Coverage and outstanding checks

| Area            | Reproduce                                                        | Open work                                                                                                                          |
| --------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Normal landings | `expedition.cjs`, `spring.cjs` and `resume.cjs`                  | The five regions share the flood and bridge. Check each new hazard against both return routes.                                     |
| Wide landing    | `crossing.cjs`, `voyage.cjs` and `siege.cjs`                     | Extend the store recipes and handle roster changes during an expedition.                                                           |
| City            | `court.cjs`, `winch.cjs` and `madder.cjs`                        | Check winch occlusion with smaller crews in lower-deck.cjs. Check the tow and resin still with `capstan.cjs` and `meter.cjs`.      |
| Creatures       | `bank.cjs`, `expedition.cjs`, `otter.cjs` and `siege.cjs`        | Review the diagonal entries in veil-entry and keeper-entry. Test rear views before letting guards roam.                            |
| Citizen art     | `wardrobe.cjs` and `replay.cjs`                                  | Compare the moving hems against `mantles-steps.png` after a change to the walk. Check cloth during abrupt turns and handoffs next. |
| Combat          | `hunt-test.cjs`, `hunt.cjs` and `sortie.cjs`                     | Both maps use saved styles. The long hunt test covers 1–20 citizens. Check loot balance and freight defence separately.            |
| Viewer          | `smoke.cjs` and `replay.cjs`                                     | broadcast-test.cjs --chat-events covers reconnects and renames. Authenticate senders and support membership changes.               |
| Performance     | `pace.cjs` and the four short combat samples in `expedition.cjs` | Repeat `voyage-pace.cjs` after camera changes. Measure a full stream before claiming a frame budget.                               |

For the twenty-person broadcast, run `band-test.cjs --twenty` and
`band-test.cjs --twenty --motion` in the capture service. Check the
Lock at 750, deck at 2220, Rimewater at 3060 and Basin at 4600 in the
reference gallery. The four gallery clips start at ticks 742, 1770, 2190 and
2540. The additional `twenty-apron` strips start at 1864. Each uses two strips of 30 frames at 20 fps with the HUD visible.
Use `crew-view.cjs` for the portrait register and restart check.

Run `voyage-pace.cjs` with one flag per capture. `--founders` streams the
15 original citizens. `--twenty` adds five newcomers and `--custom` uses
AshRiver and Reed_0 through Reed_18. The page steps the producer,
serializes the world and receives a snapshot every 100 ms. This excludes
network latency. The callback timings in the JSON cover both producer
and viewer. Frame intervals also include scheduling delays.

Two isolated runs per crew at 1920 × 1080 gave a median of 16.7 ms in
each window. The table gives the higher p95 and longest interval in
milliseconds, plus normal-resolution pose misses in each run.

| Crew     | Ticks     |  p95 | Longest |      Misses |
| -------- | --------- | ---: | ------: | ----------: |
| founders | 2234–2334 | 16.8 |    33.3 |       0 / 0 |
| founders | 4370–4520 | 16.7 |    33.3 |   142 / 142 |
| founders | 4875–5015 | 16.8 |    33.4 |     22 / 22 |
| founders | 5290–5430 | 16.7 |    33.4 |     98 / 98 |
| twenty   | 1780–1880 | 16.8 |    33.3 |   165 / 168 |
| twenty   | 3880–4030 | 16.8 |    50.1 |   480 / 480 |
| twenty   | 4450–4590 | 16.7 |    33.3 |     88 / 88 |
| twenty   | 4750–4890 | 16.8 |    33.4 |   168 / 166 |
| custom   | 1780–1880 | 16.8 |    33.3 |   971 / 969 |
| custom   | 3880–4030 | 16.8 |    50.0 |   909 / 911 |
| custom   | 4450–4590 | 16.8 |    50.1 | 1238 / 1246 |
| custom   | 4750–4890 | 16.8 |    33.3 |   558 / 548 |

In the custom siege window (4450–4590), the median callback took
7.9 ms in both runs. The pose caches reached 50 MiB at normal size
and 17.5 MiB at double resolution. These short samples leave long
streams and network delays unmeasured.

### Continuous local playback

Run `voyage-pace.cjs --continuous` as described in the
[playback catalogue](CATALOGUE.md#voyage-playback). With the custom
twenty on 154e2700, 6,452 receipts and 38,536 frame intervals covered
ticks 1–6453. The original measurements compared snapshots immediately
after receipt at phase changes and after drawing the final frame. All
comparisons passed. The pose caches peaked at 50 and 17.5 MiB.
Those limits cover retained pose pixels only.

The median frame interval was 16.7 ms and p95 was 16.8 ms. The largest
interval was 66.6 ms in the Basin at tick 3432. Only one gap between
callback starts exceeded 50 ms. It lasted 62.3 ms, with 53.9 ms outside
the preceding callback. The longest callback took 38.5 ms. The two
boarding phases peaked at 28.6 and 29.1 ms between callback starts.
Both peaks include the phase change and its replay comparison.

A repeat on 0e4261d0 delivered the same 6,452 updates across 38,306
intervals. All checkpoints matched. Median and p95 stayed at 16.7 and
16.8 ms. At tick 16 the gap between callback starts reached 446.7 ms.
The preceding callback took 4.5 ms. The callback after the gap received no updates. One callback later, the
frame timestamp jumped by 433.3 ms and the viewer received four updates
in 4.7 ms. The recording does not identify what occupied the 442.2 ms
outside the measured work.
Nine callback intervals exceeded 50 ms, up from one in the first run.
Frame intervals over 33 ms rose from 175 to 364.
The longest callback took 74 ms during travel at 5184, including 72.6 ms
in the viewer. The boarding gaps peaked at 31.1 and 39.7 ms.

With the comparison moved after each phase’s first draw, the same crew
on 0e4261d0 passed all nine checks and the final comparison. The run
recorded 38,384 intervals and five gaps above 50 ms between callback
starts. At tick 53 the largest gap was 1,111.8 ms, including 1,104.2 ms
outside the measured work. A later frame timestamp jumped by 1,433.2 ms.
The callback processed 15 updates in 15.7 ms. Neither boarding showed
that pause. Their largest gaps were 52.8 and 32.0 ms.

Each run covers one voyage with the producer on the same page. A separate
owner, network delays and memory growth over repeated voyages still need
measurement.

### Boarding and frame delays

Five full 20-person runs measured the boarding window at ticks 1780–1880.
Each row gives the largest animation timestamp interval, the longest
interval between callback starts, and the part of that second interval
outside the measured work. All times are in milliseconds.

| Crew     | Frame | Entry | Outside |
| -------- | ----: | ----: | ------: |
| Custom 1 |  50.0 |  49.0 |    46.8 |
| Custom 2 |  33.4 |  37.5 |     7.0 |
| Mixed 1  |  16.8 |  27.3 |     9.5 |
| Mixed 2  |  33.4 |  44.5 |     5.4 |
| Equipped |  33.4 |  38.4 |     4.6 |

The half-second boarding pause in #1054 did not recur. A later gap in
the second custom run spanned ticks 4841–4844. The first callback took
11.1 ms and the next started 331 ms after the first. That leaves
319.9 ms outside the measured work. The next callback handled three
producer ticks in 9.7 ms including the draw. The trace cannot identify
what delayed that callback or whether the boarding pause has the same
cause. Keep the [full timing records](CATALOGUE.md#voyage-playback) when
investigating a repeat.

### Default voyage

At 1920 × 1080, voyage-pace.cjs followed LuckyLuka_ with 15 citizens
visible over ticks 2234–2334, 4370–4520, 4875–5015 and 5290–5430.
On the default voyage at `91dd3d0e`, six of 3,179 intervals exceeded
33 ms. The highest 95th percentile for the drawing callback was 12.6 ms
during departure. A separate run alongside the gate recorded a 350 ms
interval at tick 4384. In the repeat with the gate finished the longest
interval in that siege window was 16.8 ms. The cause is unknown. Keep
both results in mind when profiling the full voyage. Each run replaces
`dist/voyage-pace.json`.

Use the same trip when extending the [hunt programs](tactics.ts) or
[loot rules](loot.ts). Check both the return decision and the gear still
worn after departure.

For the wardrobe, a different weapon family requires a clean
hand pose and new choreography. Current inlays draw over a baked blade.

For a visual review, start with an uninterrupted desktop crossing and both
landings. Find one citizen among the crew, follow their decision and inspect
the same moment enlarged. Check for sliding feet, occlusion, flickering scenery
and uneven frame intervals on the running page. Record the worst moment,
what changed and how to reproduce it. A pose sheet cannot establish pacing;
a beautiful portrait cannot establish a readable crowd. Full-session frame
pacing, long-run resource use and final art quality are still unproven.

Keep this page current when a boundary changes. Update the catalogue with
new art or evidence, and record changes of direction in `docs/decisions/`.

### Motion review

Keep generated pose studies outside the distributable build pending
licence review. A sixteen-pose walk preserved the original four drawings but still
changes bearing and swaps hands. Several inserted poses repeat the
previous foot position. Keep it out of the default roster. The renderer
accepts reviewed strips as described in the catalogue. Cutting at the belt exposed a join and lost the free arm. Use
the weight shifts as a drawing reference. For another sheet, supply
one bearing, fix the occupied hand and include both passing poses.
Compare hand silhouette, boot contact and cloth overlap at landing size
before accepting any pose. Review loaded stairs and changes of direction
separately. The near shoulder changes the rib outline and the belt tilts with the hips.
A loaded walk limits the turn to keep the bundle steady.

# Orchard Lock

[Restart handoff](HANDOFF.md) · [Source and art catalogue](CATALOGUE.md) ·
[Design record](../docs/decisions/0080-orchard-lock.md)

In a repository checkout, build the ignored artwork in `orchard/dist/` once
before opening the page (see [Build and verify](#build-and-verify)). Then open
`orchard/index.html` directly in a desktop Chromium browser for the six-stop
circuit, or [index.html?voyage](index.html?voyage) for the live hunt. The page runs one local world with the 15 citizens from
`content/chat/crowd-15.txt`. Use one tab. It has no connection to the earlier
server or its saves. Ordinary hunts run the shared Tactics VM.

Use `!hero sun` for Cleave, `!hero storm` for Chain Lightning or `!hero frost`
for Frost Nova. Send `!hero` for your rank, progress and active gear bonus.
Stormcaller bolts jump
to two other foes at first and up to six at rank five. Frostbinders delay
the pack's attacks for five to nine ticks. Overlapping freezes share one
window. Each skill triggers on a trail or Basin hit, with 32 ticks between
casts even if you switch. Each school gains ranks after 8, 25, 60 and 120 casts.

## Live hunts

The Docker preview and the voyage viewer run at ten ticks per second.
A region stays open for 150 seconds. The city then walks for 20 seconds.
Heroes hunt independently and return to recover or bank what they picked up.
Send `!home` to recall your hero or `!hunt first` to bank after each pickup.
The clock at the top shows time to lift-off. Anyone too far from the gate
loses carried and worn items.

Choose `!risk edge` for one of the two outskirts camps, `!risk keep` for
elites or `!risk titan` to focus the local boss even when escorts return. Keep and Titan put worn
gear at stake until you bank. `!risk guard` moves out of marked attacks.
`!risk press` keeps attacking and leaves less time to get home.
`!rule defence guard if hp<=35` sets your own threshold.

The Lock Warden splits a shield slam into three strikes. The Rime Widow
freezes a cross in the snow. At the Works the Reaper turns its fire lane.
The Mere Dredger breaks the ice on a diagonal and the Sun Drake scatters
fire across the terraces. Frost stops a boss moving while its marked
attack still lands. Guard looks for a clear route around the painted
obstacles. At two thirds and one third health the boss calls back its pack.
Watch for the gold bars. These escorts hit harder and can reach the
back line. A dead boss stays down until the city returns.

If the whole party falls, the city leaves within four seconds. The walk
to the next stop still takes 20 seconds.

In the last 30 seconds the counter shows how many survivors are still
outside. Packs return faster and chase farther. Even ordinary kills
get the elite chance of a rare drop during this rush.

The sixth stop is Alder Basin. The northern span leads toward the keep
and the southern crossing leads to Ashwing. During the second phase,
step inside the clear center of the ring or get past its outer edge.
The final phase has faster, wider strikes. Ashwing’s fire can hit you
even if another monster just struck. A slain Ashwing stays down until
the next visit.

Blue, gold and orange pillars mark magic, rare and unique items.
A full bag turns new pickups into cloth when you bank. Existing items
stay in your bag. Bringing back any loot primes one Forge Burst. The
next hit deals six extra damage to the target and nearby pack members.
A charge lasts across travel until you strike or fall. Use `!ready N` to put on a stored item at the next
return. You can also trade and change gear while travelling. Watch heroes
try their equipped weapons on deck after they recover. Select a name to
keep the gold marker above that hero through the next landing.

## Earlier voyages

A voyage already in progress finishes its current stop before switching
at the next arrival. The following rules describe that route and the
original recordings.

The voyage starts each regional hunt with a powered crossing. Unless you
choose quay work or a specific trail, your hero joins one of the two
hunting parties. Packs facing more than ten hunters have tougher escorts.
Cleared pockets can draw another pack while dispatch
is open. Heroes stay for the leader by default. Send `!hunt first` to
return after the first kill or `!hunt second` to stay.

Regional leaders warn for 14 ticks before a shockwave. Guarding costs
attacks and cuts damage to a quarter. Heroes automatically guard at
35 HP or less on trails unless ordered otherwise. On the first landing
a hero facing a leader alone also guards at full health. Falling costs the
current haul and ends the hunt until the next landing. Stored gear stays
safe. Choose `!risk edge` to return before a regional leader.
If you have no hunt gear, the first rank can drop a magic item for you
on the outskirts. When everyone on a trail chooses the outskirts, fresh
packs replace the unchallenged leader while the lift still sends hunters out.

A double ring warns of a rare leader’s first pulse. It deals 16 extra
damage before armour and guard. Counter the escorts or snare the leader
to prevent it. Use `!rule defence guard if rare==1` to guard that pulse.

Use `!rule defence guard if hp<=35` and `!else defence press` for a
personal threshold on both trails and Basin hunts. Rules can also check
`friends` and `phase`. A regional leader counts as phase 2. The Ash King
advances from 1 to 3, alternating fire rings and lightning sweeps. Green
arcs mark guards who shield attacking allies from lightning. When half
the party guards, attackers take up to six less damage. A choice locks when the warning starts.
Use `!rules defence` to see the last decision.

From the fourth visit, the Rime Queen holds the Titan court on even visits.
Her first cold volley gains three damage for each escort still standing.
The next burst needs 30 to 36 charge ticks. Guard together to shelter
attackers from that burst, then press during the longer recovery. A new
phase calls in fresh escorts. Cold resistance helps against both attacks.

The Titan gains a tier on the third Basin visit and each visit after
that up to +4. Each tier adds three damage per strike before armour and
guard. The number beside the name shows the tier. The other two hunts
stay at their original difficulty.

Cleave hits the target and the enemies beside it. After 25 casts Twin
Cleave hits up to two neighbours on each side. A worn rare adds 2 ember
damage to any cast. A worn unique replaces that bonus with 4 damage to
the target and 2 to each other living escort.

On a live voyage each hero starts with a school. Send `!risk edge` for the
outskirts, `!risk keep` for the garrison or `!risk titan` for the Ash King.
The choice takes effect on arrival in Alder Basin. Send `!risk guard` to
stop attacking during warnings and block most of the blow, or `!risk press`
to keep swinging. Send `!risk` for current HP in combat,
active Basin stakes and next orders.
Use `!risk auto` to restore automatic assignments and defence. This keeps
your Tactics and any wager already in progress. Fallen heroes miss
the remaining rewards. Choosing the keep or Titan also stakes worn gear on
survival. Automatic assignments and the outskirts protect gear. Survivors earn hunting experience and can bank
one item every second outskirts kill, one per keep and three per Titan
if they have room. Titan drops go straight to the stash when the bag is full.
Check `!risk` before a Titan hunt. It warns if fewer than three drops fit.
During a regional hunt, use `!ready N` to equip a stored hunt item at departure
or swap a stashed item for the one you wear in its slot. Cancel before
departure with `!ready cancel`. Wagers include the new item.
Blue, gold and ember pillars mark magic, rare and
unique drops. Expeditions already past the opening tick finish their
original route.

Follow a hunter and press 1 to stay for the leader if another hunter
stays and the flood is more than 15 seconds away. Press 1 again to use
the same time limit alone. G returns to the fixed choices. The local
owner also accepts [custom hunt conditions](LOCAL.md#hunt-plans).

The browser saves locally every 100 ticks, on orders, on pause and when leaving
the page. Reopen the same file in the same browser profile to resume. Time does
not advance while closed. A session-only warning means the page cannot save or
another tab changed the save. An unreadable save is left untouched. To start
over, close other copies, remove `idlin.orchard.v1` (or `idlin.orchard.voyage.v1`
for `?voyage`, `idlin.orchard.lock.v1` for `?route=lock`) in browser local
storage and reload. Moving the file or changing profiles may give it separate
storage.

Choose Find citizen or press / and type part of a name. Use the arrows
and Enter or click a result. Escape dismisses the search. The small
chevron above a citizen marks danger. The card names the target and
warns of an incoming strike or stagger. In the Basin it also shows wounds.

Following survives a reload in the same tab on the saved circuit. Escape
clears it. During travel the card shows a requested trail when there is one.

Each hunter who helps defeat a pack leader can carry home a coat, charm
or weapon. Sword uses blades, Bow uses bows, Musket uses guns and Briar
uses thorn switches and staves. All four share the weapon slot. A style
change leaves the old weapon worn but inactive. Better guns shorten the
wait between shots and staves hold a charge longer.
The Loot page compares ordinary hits before criticals or trophy bonuses.
A flood rescue costs the new piece. Reaching the city banks it.
Press I and open Loot to page through up to six pieces. During travel,
Wear swaps the current piece into storage. Store takes it off. Discard
requires a second click. A Basin death or missed departure costs worn
gear. Stored pieces survive. See [chat orders](LOCAL.md#hunt-loot) to
offer a stored item to another citizen.

Outside the Basin, press I and choose Skills in the inventory header.
Hunting advances with damage dealt on ordinary hunts and prizes brought
back from winter drives. Engineering advances at the lift, mill, sluice
and forge. Hauling advances on deliveries. Basin cargo counts on departure
only if it reached the city. A flywheel raises the payment from 3 to 80
Hauling XP per delivered unit and earns each worker 60 Engineering XP
per shield stroke, even with a full reserve. Every ten levels add one point of hunt
damage, one second of lift time or a tenth of a second saved unloading,
respectively. Hunting grants another point at levels 93, 96 and 99.
Beating the first machine or bank guard earns each fighting scout 4500
Hunting XP before the elite fight. Choose Kit to return to equipment.
Assignments are settled at arrival. Parties larger than 22 leave at least seven
ticks between pairs. Hands who finish winding at the winter mill can carry
glass back while the rest of the crew works. The card keeps recent delivery and
credit messages ahead of the request.

## Portable broadcast

[Run the local edition](LOCAL.md) from its unpacked folder. It includes the
15-person fixture, the editable renderer and the art used during play.
The local edition needs Node.js 24 and Chromium. The viewer listens on
the owner's loopback interface. Nothing starts when building the folder.

To assemble a fresh copy after building the art, run
`docker compose run --rm dev node orchard/portable.cjs captures/Idlin`.
Choose an unused folder under captures. The builder refuses to overwrite a
previous copy. It includes no saves, review footage or dependency tree.
Use the unpacked copy on the streamer's computer. A process inside the
ordinary dev container has its own loopback interface.

For the integration check, wait for the capture list to clear, then run
`docker compose run --rm --entrypoint node capture orchard/broadcast-test.cjs`.
The test builds a temporary copy, launches its owner and Chromium in the
same container, and closes them afterwards. No port is published.

## Detached replay

Run `docker ps --filter label=com.docker.compose.service=capture`. When
the list is empty, run
`docker compose run --rm --entrypoint node capture orchard/detached.cjs`
after building the art. The Node process owns this trial world. It sends
an order from LuckyLuka_, disconnects the browser during the journey,
restores the owner from a temporary file and reconnects the viewer. Compare
`dist/detached-3250.jpg` with `dist/replay-3250.jpg` for the same hunter.
The run prints frame intervals for two short live sections. It advances
the longer stretches with explicit simulation steps.

This is a local integration test. It opens no listening port. The page
still runs independently when opened directly. The test does not connect
to chat or replace the server.

## A circuit through Alder Basin

Open [the voyage](index.html?voyage). The city calls at Alder Basin after
boarding at Orchard Lock, then once every six crossings. No order is
required. The ordinary circuit and this voyage keep separate browser saves.
The standalone Basin below still starts at the quay on each reload.

The siege can spoil cargo. A citizen who misses departure loses their
bundle and all worn rewards. Inspect Lost gear after departure.
Stored items, banked deliveries, appearance, skills and combat style survive. On return, five units of iron ore supply
one iron and ten pitch supply one fuel. The other cargo stays in city
stores. The next ordinary stop after the first siege is Rimewater.

## Alder Basin

With more than 20 citizens, the first walkers have six seconds to clear the quay.
Then each approach releases one citizen every half second. Pears and Flax
share a bend and take turns. At the shield alarm, crowded crews hurry up
the winch stairs at full deck speed.

Press I while following a citizen to see their current order and cargo.
Carried goods and worn rewards are lost on death or a missed departure.
Banked deliveries survive. The citizen keeps their fighting style.
O or the portrait switches to the site map. Escape closes the panel
without dropping the citizen.

Open [the wide landing](index.html?basin) from the reference page after building.
The 15 citizens can travel to 22 sites. The wheel switches between
the valley, 2× and 4×. Point at a location before zooming in. Escape returns
to the valley. Click a citizen or press F to select one, click a resource to
send them there via the quay, or press H to recall them. Space pauses play.

Press O or click the portrait to see remaining stock at all 22 sites.
Escape closes the labels first. At the two orchards, Bog oak,
Amber, Silver, Tin, Resin, Pitch and Madder, citizens walk from the road to separate
loads. Calling someone back before pickup leaves their load for another worker.

Send a citizen to the red cloth on the north bank. After they bring madder
back to the quay, select them and press Y to wear the dyed cloth. Press Y
again to restore their original colours. The ordinary Basin remembers the
choice per citizen in this browser. Named encounters start in their own kit.

Select a citizen before they reach the last 138 units of their route.
Press 1 for sword, 2 for musket, 3 for bow or 4 for briar magic. The
Following card shows their choice. The ordinary `?basin` landing remembers
each citizen's style in this browser. Choose 1 to return to Sword. Named
encounter starts use their own equipment and leave those choices alone.
Shift+S toggles sound throughout the voyage. S also works in the Basin.
Sound starts off. Listen for hits, musket fire, a double chime for loot
and a horn when shield work starts. The [Copper mine start](index.html?basin&sortie) opens on a
mixed party as the gunner comes into range. The rest of the expedition
continues while you watch. Escape shows the whole valley.

At the [eastern fork](index.html?basin&post), the tower lamps from left
to right show Quartz, Lead and Hemp. Each stays lit while someone is
beyond the fork on that road. The preview sends the Barley worker to Lead.

Open the [south fields](index.html?basin&barley) at the first barley harvest.
Select the barley carrier and press M to take the next load to the
[north bridge mill](index.html?basin&mill). Press M again before reaching
the quay to cancel. The carrier walks past the city with 8 barley and
returns with 12 flour, or 16 at Hauling 35. Press H before milling finishes to bring the grain
home instead. The extra trip leaves the whole load at risk until delivery.

The [western pasture](index.html?basin&fold) opens as the first carrier
approaches the wool bench. Each tied fleece holds seven wool. The flock
stays in the pasture when the bench empties.

The [glassworks](index.html?basin&glassworks) sends the Tin carrier to help
at River Glass with a bow. The drake usually drives the lone collector
back to the quay. Each load they bring home is worth 16 glass. Upriver,
the [salt house](index.html?basin&salt) has six heaps on two timber
platforms. Each heap yields six salt. Each pair supplies one hearth.

The [eastern quarry](index.html?basin&quarry) starts at the end of the
Quartz road. The Hemp carrier joins the expedition as an archer. The
pair can bring home 22 quartz if they defeat the keeper. The road runs
along the near shore. The aqueduct carries water only.

The [Lead works](index.html?basin&foundry) open as the first of three
citizens reaches the reaper. The party brings a musket, bow and sword.
Each stack they collect from the siding holds 14 lead.

At the [western tarn](index.html?basin&slate) a party with a bow, briar
magic and a sword approaches from the east. The reaper guards six stacks
of slate on the near shore. Each citizen can bring back 13 slate.

At [Opal spring](index.html?basin&spring) three citizens approach the
drake along the west edge of the bath. Each can bring back 15 opals.

This is a separate 265-second expedition. It never reads or writes the saved
campaign. Four wounds force a retreat. A crew can share a fight, and cargo
still out at departure is lost.

Once the crew has delivered one amber and two silver, press B to order a
shield lens. Press B again to cancel. With 72 seconds left the order locks,
the town spends the materials and the lens rises above the glasshouse.
The winches can now store 29 charges instead of 25.

In `?voyage`, on a later expedition press Q to order the glasshouse flywheel. It
costs six tin, five quartz and four bog oak from previous trips. Press Q again
to cancel before the last 72 seconds. By default the city keeps the goods.
The first wheel stores six surplus winch strokes. On later stops Q upgrades
it to nine strokes for 12 tin, 10 quartz and 8 bog oak, then to twelve
for 6 tin, 18 quartz and 12 bog oak. Each stop allows one purchase.
The fourth fitting costs 24 silver, 12 amber and 32 bog oak. Its split
clutch turns a heavy nightwing with one stored stroke at zero shield.
Its quartz lights go dark as the shield calls on the reserve. The wheel
stays aboard between expeditions and starts each stop empty.

Watch the river when the countdown reaches one minute. Flights of nightwings
are closing on the city. Citizens who finish their routes or return on recall
walk up the gangway to turn the shield winches. A new order sends a worker
back down the same stairs. To bring the pear picker back early, select the first
citizen with F and press H with 66 seconds left. Zoom in over the clock tower
to see the first impacts. A moth that gets through spoils one or two goods.
The town tally deducts those losses and the lens cost. Personal totals show
deliveries. Reload to restart. No stock carries into the saved campaign.

## Build and verify

For a handoff, install the workspace dependencies as described below, then
check `docker ps --filter label=com.docker.compose.service=capture`.
When empty, run `docker compose run --rm --entrypoint sh capture orchard/baseline.sh`.
This runs the world tests, builds the artwork in a fresh temporary directory,
captures the game and checks the review page. It copies the results into
`orchard/dist/` only after the checks pass. A failed run leaves the previous
review in place. Open [the reference](baseline.html) to compare the five
regions, crossing, Following and explicit inspection. The motion studies
and wardrobe are available from the same page. Open a motion study to step
with the arrow keys, scrub to a frame or play at quarter speed. Escape
restores the previous playback setting.

From the repository root, install the workspace dependencies once with
`docker compose run --rm dev pnpm install`. The full baseline includes
the thirteen Orchard gate suites, endurance and the reference page checks.
For the shorter CI check, first check the capture service as above. Run
`docker compose run --rm --entrypoint sh capture orchard/baseline.sh --portable`.
It builds fresh rules and artwork, opens the packaged HTML in Chromium,
then exercises the read-only viewer through a local owner restart. It
copies fifteen frames, including search, combat warnings and the broadcast
crew band, to `captures/orchard-portable/` and leaves the
reference page intact. CI keeps those frames for seven days in the
`orchard-` artifact for the tested commit.

To build only the artwork or run individual checks,
confirm no other capture is running before starting a capture command:

```sh
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint sh capture -ec 'node orchard/build.cjs && node orchard/smoke.cjs'
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/replay.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/voyage-pace.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/wardrobe.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/court.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/pace.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/expedition.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/bank.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/calving.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/winch.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/otter.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/basin.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/green.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/harvest.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/madder.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/sortie.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/hunt.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/siege.cjs
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/fall.cjs
docker compose run --rm dev node orchard/endurance.cjs
docker compose run --rm dev node packages/client/orchard.mjs
docker compose run --rm dev node orchard/progression-test.cjs
docker compose run --rm dev node orchard/tactics-test.cjs
docker compose run --rm dev node orchard/loot-test.cjs
docker compose run --rm dev node orchard/crossing.cjs
docker compose run --rm dev node orchard/owner-test.cjs
docker compose run --rm dev node orchard/crew-test.cjs
docker compose run --rm dev node orchard/twitch-test.cjs
docker compose run --rm dev node orchard/sash-test.cjs
docker compose run --rm dev node orchard/cordial-test.cjs
docker compose run --rm dev node orchard/dispatch.cjs
docker compose run --rm dev node orchard/hunt-test.cjs
docker compose run --rm dev node orchard/resume.cjs
```

Wait for an empty capture list before each capture command. The build paints
the scenery and animation sheets into ignored `orchard/dist/`. Open
`orchard/dist/wardrobe.html` for the moving comparison and directional stills.
The smoke test opens the page from disk, checks selection and playback, then
writes `610.jpg`, `2471.jpg` and `3262.jpg` there. The dispatch test runs the
world without a browser, including small crews, fittings, hunts and flood losses.
For the longer hunt check, run
`docker compose run --rm -e IDLIN_LONG=1 dev node orchard/hunt-test.cjs`.
It advances 20 crews through 12,000 ticks each, checking that each style
can land hits and the city can complete two journeys. It does not measure
reward balance or frame rate.
The resume test compares 169 save boundaries with uninterrupted play and separately
checks the Pale Mere bell order and return over the ice. `save.js`
stores references by index, including shared points on the map. Change the save
key version if changing the fixed route table or incompatible world fields.

## Play

A blue glow marks a magic leader as it takes the field. The Sun Steps keeper
with its ward moths and any leader with four or more escorts are rare.
A gold warning closes over
0.8 seconds before a shockwave interrupts nearby Sword users. Armour and
fire resistance shorten the stagger. With two moths the keeper needs both to cast.
Silence one to stop the blast or both for the extra roll. The blast delays
a swing for up to ten ticks and lets the hunter finish it. Larger packs
interrupt the swing entirely. Ranged hunters stay clear. Snare or
earning the pack's extra rare roll prevents the blast.

Each awarded item arcs out of the defeated pack and fades over two seconds.
Gold marks rare or unique drops and blue marks magic drops.

Two harts flank the northern herd on every lift at Orchard Lock. With up to
22 hunters each hart takes six health from the front rank. Larger parties
face two extra 24-health harts. A lone hunter keeps swing progress through
a Haste charge and takes shorter staggers from the harts. The herd glows amber and charges twice as often while either flanker
stands. Fire resistance shortens their stagger. Briar delays a charge.
Drop both flankers within one second of each other for an extra rare
roll when the elder falls.

In the southern reeds, two herons dive eight ticks apart. The first
warning lasts 3.2 seconds. Haste brings each bird back every 1.6 seconds.
Briar delays a dive. A bow and a musket can drop both birds before they strike. Drop both
within a second for an extra rare roll on the mantled heron.
The two-stop timing route keeps its original single-file encounter.

The standard circuit visits Orchard Lock, Rimewater, Calder Works, Pale Mere,
the Sun Steps and Rimewater again. At Rimewater the city stops below a
frozen ridge. The northern party climbs to the herd, the middle party
operates the mill and the western party hunts lynxes. With more than 20
citizens, the den hunters take the sled track as soon as the first scout
opens the ice shelf. Without an early crossing they leave when the lift
starts. Parties of up to 22 send one hunter every two ticks. Larger
parties leave four ticks apart to give returning hunters room.

A pair of lynxes guards the west den. Parties of 18 or more face two pairs,
with a third pair for groups of 23 to 30.
Their first pounces come seven ticks apart. Cold resistance reduces
stagger. Briar delays a pounce. With six or more hunters the cats have 24
health each. Drop each pair within a second of each other for an extra rare roll on the elder.

Two harts on the ridge each cast Frost Nova once. Watch for a shrinking blue ring. The
burst staggers sword users. Cold resistance shortens the stagger, ranged
weapons avoid it and Briar delays the cast. Kill both harts before either
casts for an extra rare roll on the elder. On the second
visit a dredger has reached
the ice. Breaking its shell takes out part of the shelf. Hunters using the
shortcut slow down and walk around the open water. `index.html?route=lock` repeats just the original two landings for
timed regression captures and uses `idlin.orchard.lock.v1` as a separate save.

At the Sun Steps the city parks below the amphitheater. The north stair climbs to the engine. Follow the lower garden west to the guard or take the east path to the spring gate.

The garden keeper has two sun moths. Seven hunters draw four moths and
fourteen draw six. Amber sparks trace each bolt before it hits.
Lightning resistance shortens the stun. Use `!rule style briar if ward==1`
to delay casts. Silence every moth before the first bolt for an extra
rare roll on the elder.

A sword finishing either powder cart bursts it and
staggers every sword hunter fighting the seed drill. Fire resistance helps.
From the fourth visit, sparks over the remaining cart warn of a chain blast.
A second blast within 1.8 seconds drives sword hunters back without the kill
if they take at least 16 ticks of fire stagger. As the sparks fade, only the
full 18 ticks force a retreat. The fuse cools after four seconds. Armour
and fire resistance reduce stagger. Use `!rule style bow if carts==1` to stay clear.
Finish both carts with ranged hits for an extra rare roll on the core.

At Calder Works two shock drones guard the reaper against small parties.
Ten or more hunters draw four reinforced drones. A single wave of 23 to 30
draws six. Larger parties arrive in separate waves and face four. Blue sparks
trace the squad’s aim before it fires. Lightning protection cuts the stun.
Use `!rule style briar if drones==1` to delay each drone you hit.
Destroy the squad before the first shot for an extra rare roll on the core.

At the return stop in Rimewater, two frost drones guard the dredger.
Damage left over after breaking a drone carries into the shell.
Ice sparks trace each shot. Cleats block it and cold resistance shortens
the chill. The same Briar rule delays these drones. Stop both shots for
an extra rare roll on the core.

In the west den the silver elder hunts with two Leech lynxes. Parties
of ten or more face four, with six for groups of 14 to 30.
Each bite can restore two health to the attacking cat. Cleats block the
bite. Kill the pack without letting any cat heal for an extra rare roll on the elder.

At Pale Mere the city stops on the eastern shore. Hunters cross the ice west
to the herd in the north and the Widow in the south. Ice spines mark two
thorn harts. Every sword hit chills its attacker, even the killing blow.
Cold resistance shortens the stagger. Shoot both from range without
triggering the thorns for an extra rare roll on the elder. The middle party rings
the bell to lift the fog from the Widow’s trail. Two spirits shield her. Break both before either casts and
the elder grants an extra rare roll, the same bonus as the Rattle. Cleats
block the spirits’ chill. Briar delays the spirit it hits. An older save
on the lift routes finishes that landing on its original paths.

Space pauses or resumes. With reduced motion enabled, press Space to start.
Click a citizen or pennon to follow without moving the camera. F cycles through
citizens. Click the portrait or press O to see available orders. Press I or
choose Inventory to inspect cargo, equipment and stored goods. Escape closes
the panel, then clears the selection. Tab shows exposed cargo during a landing.

The hunt and recall rules set the reason for a return when they turn the
citizen around. The card shows that decision until another action replaces
it. Changing the next hunt preference cannot rewrite a decision already made.

With someone selected, R changes work preference, T requests a route, B chooses
the next fitting, L offers or requests glass, P volunteers for the press and S
toggles whether the ferry operator spends salvage gear at the flood.
On expeditions H recalls a scout, C requests a hawk, D spends one glass at the
sluice to raise the shortcut (or fill the spring at the Sun Steps) and G changes
the risk order or offers one glass to power the Rimewater tow or ring the Pale
Mere bell.
The bell lights a path for returning hart hunters without cleats. They can
take it with at most one glass and enough time left before the flood.
When the drowned tower lights up, the fog lifts on the widow trail too.
Those hunters regain full walking speed even without cleats.

At Calder Works the city parks between the quarries. When the lift opens,
each trail sends its first hunter out within two ticks. Trail 1 turns east
onto the rail line. Trail 2 loops south to the gate. Trail 3 bends west
through the hot runoff to the drake. Spending glass at the gate opens
a shorter route home for the rail party. Two hatchlings guard the drake.
Each spits fire at the first hunter to shoot it, even on a killing hit.
Fire resistance cuts the stagger. Use `!rule style sword if brood==1`
to avoid the fire. Kill both without a spit for an extra rare roll
if the party stays and kills the elder.

Select an outbound hunter on the upper rail line and
press X to shut the discharge on the way past. The hunter stops for
1.8 seconds. Nine ticks later the runoff stops slowing the far party.
Press X again before reaching the pipe to cancel.

On the road after a Basin trip, select a citizen and press Z to order
pear cordial. The glasshouse needs three pears, one salt and two reeds.
Z cancels until bottling starts. I shows the flask in storage once filled.
Hover over it to see the grower. Following credits them on the next loaded
walk home. See `cordial-test.cjs` for the paired Rimewater runs.

K cycles through sword, musket, bow and briar before a hunt. The local
owner accepts `!sword`, `!musket`, `!bow` and `!briar` from the named
citizen. A hunter keeps the chosen style until back at the quay. In a
saved voyage the choice carries into and out of Alder Basin. The opening
crew still defaults to swords. Freight defence has its own timing.

A changes hair, W changes the cut of the clothes and Y changes the dye.
Each cycles back to the original. These choices are saved per citizen and
cost no resources. Pennants keep the dye used when they were hung.

N or `!laurel` orders a green wool cloak for four wool and two hemp.
Repeat before weaving starts for a full refund. After delivery the same
key toggles the cloak. It covers the winter mantle without changing
protection. The cloak and sash share the two looms.

On a voyage, V or `!sash` reserves three flax and two silver from the
last expeditions. Repeat to cancel before the court assigns a weaver.
At the next boarding, up to two available workers take the oldest orders.
Inspect the client to see who took the work. The sash equips when finished.
Use V again to store or wear it. It reduces stagger on ordinary hunts by
one tick, down to the existing three-tick minimum.

U puts the worn shoulder piece in storage. J puts it back on or switches
between banked pieces. The first find and higher ranks equip on return
unless you deliberately left the slot empty. Each equipped rank cuts
stagger by one tick, down to three ticks.
Parts recovered from feral machines enter the city stock on return. Before
that, both parts and jewellery can be lost to the flood.
The first seed wheel goes to the citrus press. On each crossing the first
oil batch then yields two flasks. Pressing boot resin leaves the extra
flask available for the next oil batch on that crossing.
The metering gear gives the glasshouse a pattern for a twin measure. On
the next resin shift the grower spends one fitting if at least two are
available. Each batch then supplies two hunters. The first capstan from
the dredger lets an operator power the ice tow and keep the glass.
The first winch drum from the dredger goes to the lower quay. A free worker
fits it during travel. The bridge then rises in two seconds instead of three,
giving the scouts an extra second before the flood.

The runner spends the first two pieces of glass on cleats and a harness with
split tails. The third goes into the blade. Choosing the blade first puts all
three into the blade and earns the long embroidered cloak. A change of order
takes effect at the next fitting. The lynx mantle can go over either outfit.
After a fitting, press `M` while following its owner to switch between the
full mantle and just the fur collar. The choice persists and keeps the same protection.

## Local owner

Run `docker compose run --rm -T dev node orchard/owner.cjs data/expedition.json --voyage`
from the repository root. For an initial crew of 1–100 and later arrivals, see [Use your own crew](LOCAL.md#use-your-own-crew).
Without a crew file the process starts the 15-citizen fixture and
runs while its input stays open. The owner advances once per 100 ms across every phase. Add `--viewer` to start the live hunt. The owner reads one
JSON object per line. For example, during an ordinary stop,

```json
{ "sender": "LuckyLuka_", "message": "!trail" }
```

At a guarded site, D or `!push` keeps your citizen fighting after four wounds.
Use D again or `!withdraw` before the fourth hit to restore the usual retreat.
If four or more scouts start for Amber, River Glass or Opal, two hatchlings
guard the drake. Each wounds the first scout to shoot it. Use
`!rule style sword if brood==1` to attack without drawing fire.
At Silver, Tin and Quartz, parties of four or more face two moths beside
the keeper. Amber sparks gather on the scout about to take a wound. Use
`!rule style briar if ward==1` to give the party longer to kill the moths.
At Bog Oak, Resin and Pitch, four or more scouts draw two powder carts.
A Sword kill sets off a cart and wounds the attacker. Ranged kills disarm it.
Use `!rule style bow if carts==1` to switch before the fight.
At Copper, Slate and Lead, parties of four or more face two shock drones.
Blue sparks point to the scout each one will wound. Briar delays the discharge.
Use `!rule style musket if drones==1` to try to destroy them first.
At Opal the spring drake can still reach you on the way out. With a sword,
recall early with H or `!recall`, or bring another citizen to cover the retreat.
Bring a load aboard with four wounds to bank 1200 Hunting XP. The city
credits it at departure. The fifth
hit costs your equipped rewards and carried load. You return aboard eight seconds
later or at departure if sooner.

Bank a guard jewel to give it a number. Open Loot to see its finder
and compare it with the one on your clasp. You can trade a stored
jewel during travel if the recipient lacks that family. A higher rank
keeps the number and the original finder. See [Guard jewels](LOCAL.md#guard-jewels).

During travel between landings, use E or `!setAmber` to set the worn
jewel with two amber and one silver from city stores. The setting stays
with the piece when stored, traded or upgraded. A drake scale adds damage against
elites, a pearl shortens stagger and a keeper pin or brooch adds glass
to the haul from an elite. The bonus equals the jewel rank. These effects
apply on ordinary hunts. J changes the worn piece and U removes it.
For expeditions, press Q or send `!setOpal` during travel to spend six opal
and two silver on an unset jewel. Rank one shortens Basin stagger by one
tick and rank two by two ticks. You can choose one setting per piece.
Once you own a setting you must finish a fight before changing jewellery.

During an expedition, try `!gather Bog oak`, `!recall`, `!mill`, `!madder`
or a style such as `!bow`. Only the designated streamer can toggle the lens
with `!lens` or the flywheel with `!flywheel` while the materials are available. The caller supplies the
sender separately from the command. Use trusted local input only. This
adapter cannot authenticate a real chatter.

Acknowledgements go to standard error. Add `--frames` to emit packed
worlds on standard output for a local viewer adapter. See
[the viewer contract](HANDOFF.md#first-integration-work). The browser
runs its own game unless an adapter supplies the initial frame.
Closing input stops the clock and saves. Restart with the same path and
route. Omit `--voyage` and use a different save for the ordinary circuit.
Only the optional `--viewer` mode opens a listener. It takes the place of
`--frames`. The two switches cannot be combined. There is no progress
while the process is stopped.

## Where to change things

`world.js` advances the simulation one step. The owner and viewer share
the step duration in `deck.ts`. `routes.ts` defines paths and
interpolation. `deck.ts` schedules the gangway and moves the crew between
the shore and their berths. Crews of more than 20 normally send the
longest walks first. Once dispatch closes with fewer than 360 ticks left,
returned hunters in those crews can board while others finish ashore
if the city has drive ready. When unloading starts, the scheduler also tries
filling each ramp slot with whoever can reach it first. It uses that
order only if the last walker finishes sooner. Above 40 walkers the
crew uses two staggered files in both directions. The upper stair feeds one file and
lower berth columns alternate between them.
Rebuild `dist/rules.js` after changes with
`docker compose run --rm dev node packages/client/orchard.mjs`.
`orders.js` checks
the named citizen's current choices in `issueOrder(world, name, id)` before
applying an order. Unknown citizens and unavailable orders return false.
`view.js` handles
input, interpolates between ticks and draws the scene. `road.js` positions the
city and landscape. The canvas is capped at 1600 pixels wide; the HUD uses
`broadcast.css` at display resolution. Reload after editing these files.

`attire.js` fits cloth and equipment to anchors from each pose. Following a
citizen draws their poses at twice the atlas resolution, caching up to 56
frames. Gear is drawn behind and in front of the dressed figure so a
fitting can change mid-stride. Hair and base clothes are drawn into the
figure from the citizen's saved choices.

Rebuild after editing `art/`, `portrait.js` or the roster. The atlas and portrait
strip hold 15 founding identities; custom crews of 1–100 citizens map onto them. When two citizens share a face, the second starts with a different haircut and garment.
The world uses floating-point paths and direct object references; it isn't a
compatible replacement for the server's deterministic save format.

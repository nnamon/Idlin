# Moving shared game rules into Orchard Lock

Orchard runs the same browser scripts in a tab and in the local owner.
`orchard/runtime.cjs` loads those scripts for the owner and tests. The read-only
viewer receives a versioned public record from `orchard/save.js`. Shared routes
have string IDs. Runtime objects still use graph references. It cannot load a
`packages/sim` save. The older game already has tested rules for programs,
items and skills. Its tile coordinates and actor model differ from Orchard’s.

Keep one simulation per save. Move rules across one at a time, with tests
against the original package. The viewer keeps the painted projection and
Following controls. It must never run a second copy of an owner’s world.

## Owner checkpoints

A schema 4 file holds `$schema`, `stop`, `town`, `equipment` and
`tables`. The owner account envelope has its own version. The roster,
packs, workshop jobs and expedition belong to the town. The writer in
`orchard/checkpoint.ts` selects fields by record type. Walking the whole
runtime object graph used to make a temporary property part of the save.
Camera focus and zoom now reset on load. Private fitting rules stay in
the checkpoint and the viewer receives only the decision.

Resolve citizen and scout references by permanent name, sites by ID and
active gates by pack index. A delivery can still refer to the prior gate.
Keep it in a separate table. Shared records such as notices, looks and
routes use the path of their first owner within the checkpoint. Fixed
paths and points retain their landmark IDs. Equal coordinates alone cannot
tell whether two paths share a waypoint. An `unset` list preserves fields
that exist with an undefined value. Equipment uses the owner's item
serials for the field loadout. Keep shot data as released, even after a
casualty. A road shot's owner must agree with its roster index. New Basin
shots carry a scout name. Older Basin shots use a null source on disk.

Keep jewel kinds in discovery order. The jewel command advances from
the worn kind to the next one in that order. The world digest sorts
keys, so the checkpoint test also issues the command after a restart.
Back up the owner file before upgrading if you need to run an earlier
build again. Earlier readers cannot open schema 4.

The reader indexes the owned rows, binds the references and runs the
same job, equipment and voyage checks as the earlier readers. Unmarked
arrays and schemas 2 and 3 still load through the graph reader. The next
successful save writes schema 4. An unsupported schema or broken binding
stops the load before the owner can replace the file.

Broadcasts use `$frame: 1` and the same named records as checkpoints.
Public layouts select fields before traversal. Encoding a private save
and removing rules afterwards could leave their text in shared notices.
Within a frame, short table keys preserve identity without repeating
checkpoint paths. The public reader accepts earlier graph recordings and
removes the custom hunt condition from both the citizen and the notice.
Private saves still need the expression to run the plan.

Run `checkpoint-test.cjs` and `voyage-hash-test.cjs` in the Orchard
suite. The latter computes its digest independently of either format.

## Workshop saves

[Landing recipes](../../orchard/recipes.ts) bind role 2 to `still-v1`
and role 3 to `forge-v1`. An outward worker carrying a load has already
paid. Their role identifies the product even if another worker fills
the store before they arrive. Keep those bindings for old saves. If a
role ever offers a choice, save the selected ID at payment before adding
the second recipe.

[Workshop shifts](../../orchard/shifts.ts) are booked at departure. Benches
take their clients first, followed by freight, the kiln, mews, garden,
glass loans, looms and the anvil. Each step reads the earlier bookings.
Later jobs may still name last crossing's workers. Both people in a glass
loan must attend. A garment client can work elsewhere while the weaver
sews. A lone smith can weave a paid order when the forge has no work.
Bottling uses an existing garden shift. On reload the saved jobs keep
their workers and clients without running the booking pass again.

[Glass casting](../../orchard/kiln.ts) stores a job directly in the world
record. `glass-v1` fixes the five walks, travel ticks, two oil and one iron
for one glass. The maker is a permanent citizen key. The berth checks
that key against the crew and selects the route. The owner and viewer
derive the schedule from the same deck landmarks. The travel counter
already says which debits and casts have happened.

Keep the old recipe available when adding a new one. Choose a recipe
when booking work and resolve the saved ID on load. Repeating selection
on load could give the job to another citizen after the cast changes the
maker’s tally. Older jobs with linked routes supply the original maker.

[Freight](../../orchard/freight.ts) stores the part and stage with a
citizen key and berth for each assigned hand. A counterweight uses a
driver and porter, with an optional smith. A winch drum or governor
needs only the driver. Rebuild the walks and handoff ticks from these
assignments. Running the anvil selection again after awarding Engineering
XP could change the smith. The travel counter advances after work, so a
save at the pickup tick still precedes the pickup. Check the saved stage
against that clock and check older linked schedules before discarding them.

[Bench bookings](../../orchard/benches.ts) keep the workshop ID, departure
berth and start tick on the citizen. Rebuild the approach from that berth.
A later boarding can change seats while the old booking is still present.
Check active queues in crew order. A loss in the Basin can cancel a fitting
without moving later appointments.

A loan for a first fitting reserves the centre bench after its regular
clients. Save the maker and client by citizen key and berth, plus the
original start tick. Check that tick against the same possible queues
as the individual bookings, including a cancelled last appointment.
The loss report names the citizens who fell or missed departure. It
does not say which of them held a booking. Restore can check that a
queue fits all surviving start times. It cannot identify the original
queue when several fit.
Rebuild both walks on load. Older jobs must match both routes and the
crew references before conversion. The maker hands over one glass at
age 60. A checkpoint with travel equal to the start plus 60 precedes
the handoff. After it, the client wears the first fitting and owes
the maker the next glass banked. Keep the reciprocal debt on the
citizens when the appointment ends.

Route geometry still uses floating point.

Run `node orchard/kiln-test.cjs` after building the rules. It resumes an
upper and a lower berth before, on and after both debits and the cast.
Run `node orchard/freight-test.cjs` for counterweight and retrofit
transitions in both builds, including migration from linked jobs. Run
`node orchard/bench-test.cjs` for a full deck using all five shops.
Run `node orchard/loan-test.cjs` for both first fittings, a cancelled
appointment, damaged saves and repayment. In the twenty-citizen case,
the maker and the earlier client fall in the Basin. The trade-in at
travel tick 97 is cancelled on departure at voyage tick 4785. The loan
still starts at travel tick 203. The borrower gets cleats at voyage
tick 5049 and repays the maker at 7494.

## Migration order

1. **Orders.** The portable owner now consumes the message fields of
   [ChatEvent](../../packages/chat/src/events.ts) through
   [input.cjs](../../orchard/input.cjs). A trusted local adapter supplies
   the authenticated account and message ID. The roster determines the
   citizen and city permissions. The old terminal input still works.
   See [LOCAL.md](../../orchard/LOCAL.md) for delivery limits. No account
   IDs enter the world. The optional [Twitch reader](../../orchard/twitch.cjs)
   authenticates the streamer and limits messages before admission. EventSub
   supplies stable account IDs without a public callback server. The reader
   has no moderation feed or durable replay cursor.
2. **Identity and saves.** Custom owner saves start at version 2. The
   original name is the permanent simulation key for gear, orders and
   Following. The owner stores these keys in account ID order and checks
   the original roster fingerprint on load. Only the adapter sees IDs.
   The viewer receives key and label pairs. The first owner upgrade keeps the legacy bytes in a sibling
   `.v1` file. Unknown versions fail before writing. Version 3 adds
   queued arrivals to saves without delivery history. The owner keeps account hashes
   and pending names private. Version 4 adds the last 128 accepted message
   digests per permanent citizen key to that same checkpoint. A separate
   receipt file could get ahead of the world or lag behind after a crash.
   New citizens enter in request order at
   the next ordinary landing so expedition outcomes stay with the crew
   that set out. A new account can reuse a retired name. When that name
   matches a permanent key, the arrival gets a key derived from the saved
   seat order. This leaves existing references intact. A seat stays assigned
   for the lifetime of this roster. Revisit the key scheme before allowing
   seats to be removed or reordered. Version 5 retains the original
   name in each seat and records the current label and rename revision
   beside it. A stale account update cannot undo a newer accepted rename
   after a restart. Changing the world key would orphan old item references
   and break Following.
   Version 6 adds private connection revisions by permanent key and uses
   the four-field arrival record even for citizens with no rename history.
   A disconnect gates future orders. Removing the citizen would change
   the expedition and orphan their seat. The adapter stamps orders before
   queuing them so a rejoin can reject messages from a prior session.
   The owner admits 64 citizens including those awaiting a berth. The
   limit follows the largest tested broadcast. A larger roster needs
   a legible name and a visible worker for each seat. Generating more
   coordinates alone cannot guarantee either. For crews over 20, a
   new citizen starts on the quay. The saved join tick also controls
   the viewer's 30-second highlight.
3. **Shared simulation.** Package pure rules for both local entry points.
   The browser and owner read both the original route offsets and the
   named landmarks in world schemas 2 and 3. Separate durable records
   from render snapshots. Require the same ordered inputs to give the
   same state hash after restart and in both runtimes.

   [Deck transfers and reservations](../../orchard/deck.ts) use millionths of a drawing
   unit. Round each route stop and walker position once before subtracting.
   A walker covers 4,600,000 units per tick. A negative slot means the
   walker has passed the head of the stairs. Compare signed distances
   directly and round up only when counting whole ticks of travel or wait.
   Subtracting fractional tick times could add a seventh tick to a
   six-tick gap. Only walkers at the exact origin can be rebooked.
   Above 20 citizens the gangway scheduler reserves four ticks per
   crossing and lets departure wait for the last booking. A queue
   on the stairs can back up onto the ramp. Walkers on the ramp
   leave at least 16 units behind the preceding walker.
   Each step uses the same units for progress and the 22-unit upper
   stair gap. Convert the result to drawing coordinates for the save
   and painter. Preserve the exact path length at the berth and zero
   at the other end, since the world uses equality to finish a transfer.
   An older save keeps its previous position until the walker moves.
   Shore walks and the walks onto and off the rescue ferry use the same
   precision. Round the signed stride after applying speed modifiers.
   Clamp to the original drawing coordinate at the destination. This
   keeps a five-stride return from taking six ticks after a reload.
   Route geometry and the animation distance still use floating point.
4. **Programs.** [Hunt programs](../../orchard/tactics.ts) use the shared
   compiler and VM for pack targeting and the choice to stay after a kill.
   The renderer reads the resolved target and action. The original stay, fit and retreat commands
   each supply one predicate. In the Basin, a scout can set a retreat condition for stagger
   recovery. It reads remaining health, others in the same fight and ticks
   to departure. The field record keeps the condition and latest decision
   until reset or departure. Basin keepers read `threat_distance` as the smallest
   active style range and `threat_friends` as the remaining fighter count.
   The owner resolves the program’s target before a blow.

   An eligible citizen can condition a personal fitting on `banked(glass)`.
   The VM reads the citizen’s stash after banking. Only `work` books a bench.
   An `idle` action or fault leaves the hand free for other jobs. The owner
   saves the condition and decision together. Broadcast and replay frames
   carry only the decision. The checkpoint reader rejects a decision without
   its rule so a viewer frame cannot silently reset a citizen’s plan.
   [Ordered programs](../../orchard/programs.ts) add a private list of
   conditions and a fallback per decision. Three VM parameters hold
   observations. The other five tell the VM which rows are legal,
   including the fallback. A work instruction selects the action at
   the winning rule index. Idle leaves the decision to the existing
   plan. This keeps eligibility inside the priority scan so an empty
   site or a claimed station cannot hide the next valid action.
   Source and numeric thresholds travel with the owner checkpoint.
   Compiled code can be discarded and rebuilt. [Occupations](../../orchard/occupations.ts)
   use the allocation order to break ties. See the [command table](../../orchard/LOCAL.md#ordered-tactics)
   for each decision and its inputs.
5. **Loot and skills.** [Progression](../../orchard/progression.ts) imports
   the level curve and XP ceiling from `packages/sim/src/skills.ts`.
   Hunting, Engineering and Hauling advance on resolved work. Only Hunting
   determines the damage bonus. Engineering XP breaks ties between equally
   willing smiths, giving the less experienced worker practice.
   The old general counter duplicated trade rewards without identifying
   the trade. Replaying those awards would pay twice. On load, keep the
   ledger and raise Hunting XP only as far as needed to retain earned damage.
   A citizen with nine Hunting bonuses and three general bonuses can keep
   all twelve through the extra ranks at levels 93, 96 and 99. An old
   delivery waiting for departure counts toward that floor after its XP
   lands. Drop both old counters so the conversion runs once.
   [Hunt loot](../../orchard/loot.ts) uses the seeded rolls and item reader
   in `packages/sim/src/items.ts`. Each citizen holds up to six numbered
   pieces. The viewer shows the rolled lines and whether each piece is
   carried, stored or worn. The owner resolves transfers on acceptance.
   Schema 3 stores those pieces and the glass kit in a plain
   [equipment record](../../orchard/equipment.ts) per citizen. A Basin
   scout refers to worn serials within that citizen’s bag. The reader
   restores the shared pieces before validating the expedition. Earlier
   saves keep their rolled lines and serials on conversion. The owner
   still uses the existing drop sequence and places each award directly
   in the hunter’s bag. Adding a ground pile would change who receives
   each item and the order of later rolls.

   Choose one of three slots, roll rarity, then choose a family for a weapon.
   Half the family rolls match the hunter's style. Half draw evenly
   from blades, bows, guns and staves to keep trades useful. The camp
   reader and drop table exclude guns and staves. A matching style applies its base damage,
   flat damage lines and critical chance alongside the charm. Keep
   the style independent so taking a gift cannot change a hunter’s
   orders. The comparison uses the ordinary hunt calculation without
   a critical roll or conditional trophies. Percentage damage can round
   away on early hits, so the weapon pool omits it.

   Directly adding shared item damage let late hunters kill a leader
   on first contact. Convert the rolled bonus to hunt damage by charging
   1, 4, 9, 16 and so on for successive points, rounding the last partial
   point up. Briar trades half this bonus for longer holds. Critical hits
   add a quarter rounded up. Encounters gain two health at each tenth
   item level through 40. The tier follows the journey, so a gift or
   style change cannot alter a fight already underway.

   The bench spends at most three glass on the edge, feet and back
   slots together. One serial follows the kit through upgrades and free
   refits. Only a worn kit projects those slots onto the existing
   inlay, grip and harness fields for movement, combat and painting.
   Court garments and guard jewels use bag serials. The owner keeps a
   separate hunt sequence so that new sources of equipment can issue
   serials without changing a hunter’s next roll. Older saves recover it
   from the next serial less the lifetime mantle, court and jewel counts.
   Trophies still have separate save fields.
6. **Content and build.** [The circuit](../../orchard/content.ts) selects
   the trails, machine, guard and hazard at each stop. The content test
   adds a stop using an existing event rule without changing the reader.
   The still and forge share their recipe data with the viewer. Special
   movement and lift priming still live in the world script.
   CI builds the portable game from
   fresh assets and tests both entry points. Compare landing, city and
   expedition captures against the approved references at broadcast size.

## Voyage reference

[The voyage test](../../orchard/voyage-hash-test.cjs) checks twelve SHA-256
digests from Orchard Lock through the Basin and back. It runs each set of
rules twice in Node, once continuously and once with a reload at every
checkpoint. The bundled run uses the browser build of the rules. The input
is the fifteen-person fixture with a bow order at tick 1 and an Opal order
at tick 2284. Changing that destination to Iron changes the fight at 2820.

Hash the live world before packing. Walk object fields in sorted order and
arrays in their original order. Number shared objects on first visit so
breaking a reference changes the digest. Compare only the first point of a Basin deck path by
value. Reload can copy this gate point. On the winter shelf, sharing the
first waypoint with a citizen’s home changes the return route. Exclude the expedition camera and
callbacks. The owner envelope stays outside the world. This still includes
floating point positions and runtime object sharing until the plain record
migration.

On a mismatch, start with the first differing tick and compare crew, route
progress and encounter state against the base revision. An extraction must
keep every digest. For an intentional rules or state change, record which
ticks moved and why in the pull request before updating the fixture.

## Current checks

`docker compose run --rm dev pnpm gate` builds the shared rules bundle and
runs the Orchard tests alongside the package tests. The progression test
compares the browser bundle and Node rules at all 99 level thresholds.
The crew test sends message events through the owner process and
checks the saved order. The browser test below also packages the portable
owner, observes the order in Following and reconnects after restart. Run it
after the [asset build](../../orchard/README.md#build-and-verify) when the
capture service is free.

```sh
docker ps --filter label=com.docker.compose.service=capture
docker compose run --rm --entrypoint node capture orchard/broadcast-test.cjs --chat-events
```

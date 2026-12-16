# 0080: Orchard Lock, the local redesign

2026-12-14. This records the operator's direction and the prototype built to
explore it. It does not switch the default client or change the swarm agreement.
See the [handoff](../../orchard/HANDOFF.md) for the gap between the two.

## The stream

One streamer owns and runs one world. A viewer's citizen keeps working when
the viewer leaves. Someone dropping into chat should be able to recognise their
citizen, see what they stand to lose and change their next decision. Following
reveals detail without taking the camera away from the rest of the crew.
The desktop broadcast comes first. An optional streamer-hosted editor and
encounters across worlds can wait. No central character service is assumed.

The detached trial runs the same circuit in a local Node process and in
an uninterrupted browser control. A viewer can leave and rejoin while the
owner advances the town. The owner accepts named orders (or local account-ID
orders when bound to a custom 1–15 citizen `--crew` file) and writes the
checkpoint. The viewer only chooses whom to follow or inspect. The trial
uses complete snapshots so a slow viewer can skip ahead without replaying
missing updates. Measure the cost again before increasing the roster.
See [the replay](../../orchard/detached.cjs) for the input and save checks.

The optional [local broadcast](../../orchard/LOCAL.md) runs inside the
same Node owner. The viewer requests the latest complete frame over
loopback. The owner never waits for a tab to paint. One request at a
time per tab bounds the number of snapshots in flight. Orders still
come through the trusted terminal input. The older workspace server
continues to serve the earlier client separately.

The optional voyage uses a separate save. It calls at Alder Basin after
the first boarding and every six crossings thereafter. This keeps normal
landings readable while giving the wide view a purpose. The siege can
destroy cargo before it reaches the workshops. A citizen who misses
departure loses the carried bundle and equipped rewards. Stored items
stay aboard. The owner's clock keeps advancing while the
ordinary crossing waits at the quay. See the [voyage](../../orchard/voyage.js)
and [local input adapter](../../orchard/README.md#local-owner).

The intended game still has programmable citizens and monsters, skill growth
and rolled equipment. A small crew, even one citizen, should be able to make
basic gear. Beyond that, work orders, specialisation and trade should matter.
Fuel gives the city a reason to harvest. Finite landings keep the simulation
bounded. Going deeper should risk something earned. Show what was saved,
lost or made, and let a power spike change a fight in view of the audience.

## How the picture works

Waterhouse's _The Lady of Shalott_ is a reference for light on skin, the
weight of woven cloth, clear local colour in shade and the intimacy of a
figure in a landscape. Draw original people, places and compositions. Keep
cool water and foliage separate from warm skin and worked metal. A uniform
amber wash loses that separation. The painterly target applies at portrait
distance as well as at broadcast scale.

Use a fixed, elevated view with walkable depth, overlapping architecture and
grounded feet. Paint the directions the camera can actually see. The early
flat map lost depth; orbiting around skewed planes or crude 3D actors lost
the drawing and exposed broken joints. The 3D default in 0078–0079 is a
fact about the older viewer, not the target for Orchard.

The tracked city should read as districts built by different people: working
cranes and iron at the quay, planted courts and glasshouses higher up, and
royal towers above them. Watch cargo and workers move through those places.
The old walking legs were difficult to ground convincingly. Keep motion in
the tracks, load transfer and the passing landscape. Give each landing its
own ecology, hazards and routes. A stronger animal should be recognisable
before it hits anything.

The orchard is a place where ordinary wildlife belongs. Its herons carry
silver and reddish-brown feathers that hunters can wear. Keep the landscape beautiful
even when the crossing is dangerous. A future expedition can take the city
into stranger country. Establish what lives there and what the crew wants
from it before deciding how far to push the horror. An unfamiliar sound or
an abandoned settlement can do more for that first sighting than adding
monstrous features to a familiar animal.

For a hunt return, the rule that chose the trip sets an action code.
`returnReasons` translates it for the viewer. The inventory reads current
holdings separately. A future bot can walk to the same tile to deposit loot
or fetch supplies. A movement command alone cannot distinguish those trips.
Only show a reason if the accepted decision supplies one. Clear it when
another action takes over, including a rescue or a failed trip.

Judge motion by where the weight came from and where it goes. An upswing
needs room to gather speed; a planted boot carries the turn. A heavy cloak
settles differently from ribbon. Draw the pose and occlusion for the actual
bearing. Stretching a finished frame cannot supply the missing drawing.

Keep names and orders quiet enough to see the scene. Follow
[0082](0082-orchard-hud.md) for new UI. Use drawn symbols, counters
and short tags. Keep each fact separate and pair colour with a shape or word. The accepted starting
point for Following is a compact 35% background wash, with opaque lettering.
Do not turn the broadcast into a phone interface or a single-character stage.

## Equipment

Preserve face, build and personal colours through a change of profession.
Make the silhouette convey the important choice from across the room. The
portrait should show the same fitting in the same materials. A new grip or
weight class needs its own movement, including the preparation and recovery.

The proposed inventory separates an item's rolled properties from its visual
family, cut, material and dye. A rare silhouette can be authored once and
used for many rolls. Fit visible pieces to each directional pose, splitting
them at real occlusions. This avoids baking a sheet for every combination.
Only the [limited fittings](../../orchard/CATALOGUE.md#fittings) exist today.

## Expedition losses

Keep the citizen attached to the chatter after death. Each guarded trip
starts with retreat enabled. The citizen may risk another hit to bring
home a four-wound load for one skill point. Award it at delivery so
recalling empty-handed gives nothing. A death or missed departure costs
the carried load and all equipped rewards. Banked stock and stored
items stay with the citizen. Combat style and appearance remain available. A death also
costs up to 80 ticks ashore and remains in the citizen's record.

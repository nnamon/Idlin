# 0044: Two citizens to a tile on the ground

Date: 2026-11-28. Decided on #460, open to veto. With a landing's packs in the
way, 150 citizens sent at one pack stopped on one grass tile, 7 to 10 of them,
and the viewer drew them as one pile of figures and tags.

| Decision                                                                                                                                                                                                                                                                                   | Rejected                                                                                                     | Why                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| At most two citizens with no walk left stand on one tile, on the ground as on the deck. A citizen that stops where two others stand still, or is held up on such a tile, walks to the nearest tile with room first. Walking citizens still pass through each other.                        | Citizens block each other on the ground.                                                                     | 0007 holds: nobody can hold a narrow way against the rest. Only standing is capped, which is what the viewer has to draw.                                                                                                                                                                           |
| A citizen's walk does not end on a tile where two others stand still or are walking to stop: `walk_to` that cannot reach its goal stops short of such tiles, `step_to` goes on past them, and `step_clear` passes over them. One does not step onto a full tile it could not walk on from. | Holding a walker behind a full tile until the two on it move.                                                | Two who stood still held every `step_to` behind them for as long as they stood, and a crowd held up at a monster waited, up to 13 to a tile, on the tile behind the two at the front. A citizen held back that way and giving its walk up counts as `stalled`, so its next walk goes round.         |
| A tile with room is one nobody else stands on or is walking to (two on the deck), with no blow about to land on it, reached round monsters. With none, the citizen stays.                                                                                                                  | Letting a hemmed-in citizen walk through monsters, or settle for a tile that already has one standing on it. | Monsters and citizens block each other. A crowd that walks a corridor in step can be shut in on one tile by monsters; that is the case left where three or more stand together, and it ends when a monster moves or falls. The second-best tile never made a difference in 66 runs of 150 citizens. |

Citizens held up by a monster with a walk left are not capped: they wait
together on their tile, as they did before, for 10 to 20 ticks. #472 has the
numbers and what is left to build.

A `walk_to` home that stops short of the full tiles beside a pack that bars
the way left citizens standing among the monsters until lift-off: 49 stripped
over city seeds 1 to 200 at the default margin, where main had 3. Deckhand
now has "cut a way home" above "turn back": with the lift near, a walk that
got nowhere (`stalled` above 0) and a monster in reach, it strikes the
monster. Over the same 200 seeds it strips none. Letting a walk home that
gets nowhere end on a full tile again, as before this change, was rejected:
it brings back the pile beside the monsters.

`step_to`'s further steps stop before a tile a monster could strike, unless
that is the tile asked for. Without that, a third fighter behind two who
strike from two tiles off walked on to the tile beside the monster.

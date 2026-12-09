# 0073: Deckhand clears the way home, and nobody steps out onto the band

Date: 2026-12-09. Decided on #860, open to veto. Three pull requests that
change how a landing plays out (#858, #859, #861) each left citizens on the
black in the long home-ahead sweep, where `main` before them left none.
#859 has since merged, and with it `main` misses two. Traced, the
seven misses came from three weak spots in Deckhand's way home.

| Decision                                                                                                                                                                                                                                                                                                                 | Rejected                                                                       | Why                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New sensors `bar_distance`, `bar_x` and `bar_y` name the monster that ends a walk home: from the sighting, where the way round monsters is more than 8 steps longer than the way through, `wayTo` walks up to the first monster on the way through, and the sensors read where it stands and how many steps along it is. | Keeping "cut a way home" on `threat_x, threat_y`.                              | The nearest monster need not be the one in the way. BoltBea (city 2 large, seed 89) struck a brute to its north from tick 4914 to 5409 while a pack monster held the tile west of it, its way home, and about 25 citizens queued behind it at a 3-tile gap; crowbarCal stood there 400 ticks. wanderwen (city 1 medium, seed 61, with #861) did the same, ringed by a pack. |
| Deckhand's "clear the way home", above "cut a way home": on the way home, while `bar_distance == 1`, it strikes that monster. Cutting through wins over walking while a monster bars the way, and the rule needs no failed walk first.                                                                                   | Keeping the walk first and striking only after it got nowhere (`stalled > 0`). | A blow sets `stalled` back to 0, so after each blow "turn back" walked again, got nowhere, stood the 5-tick pause, and only then struck again: one blow in ten ticks, while the monsters struck the whole time. With the sensor the program sees the way is still barred without walking into it. "cut a way home" stays for walks stopped some other way.                  |
| `wayClear` never steps a citizen out of a blow onto the sighting's band.                                                                                                                                                                                                                                                 | Ranking band tiles last (0069), which still took one when it was nearer.       | Pancake_Pip (city 1 medium, seed 7), rustbucket7 (city 1 small, seed 84) and pinecone_pia (city 2 medium, seed 40) stepped onto the band in the last seconds before the sighting. The monster they fought then stood on the one tile off the black beside them and followed them along it, so they walked along the black until it had them.                                |

With nowhere off the band to step to, a citizen gets nowhere, and after two
such tries (`dodged`) stands and strikes. The band rule holds all landing
long: a step out has no clock for when the sighting comes, and a step onto
the band is never needed to stay alive.

## Results

Citizens missed in the long home-ahead sweep (`IDLIN_LONG=1`, 200
landings):

| Code              | Before                                                                       | With this change |
| ----------------- | ---------------------------------------------------------------------------- | ---------------- |
| `main`, with #859 | 1 landing, 2 citizens (city 2 large, 150, seed 89)                           | none             |
| #861's branch     | 2 landings, 2 citizens (city 1 medium, 150, seeds 7 and 61)                  | none             |
| #858's branch     | 3 landings (city 1 small, 150, seeds 42 and 84; city 2 medium, 150, seed 40) | none             |

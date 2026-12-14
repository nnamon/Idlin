# Orchard Lock: restart handoff

Status, 2026-12-14: local prototype. Automated development was paused by
the operator. This file is not authorisation to resume, publish or deploy.

Read [0080](../docs/decisions/0080-orchard-lock.md) for the intended game,
the [runbook](README.md) to play it and the [catalogue](CATALOGUE.md) to find
the implementation and reproduce the visual evidence.

## Before a new worktree

The root checkout may contain work that Git has never recorded. Run
`git status --short -uall -- orchard docs README.md` and
`git ls-tree -r --name-only HEAD -- orchard`. A child starting from a commit
cannot see untracked source. Before assigning work, ensure the intended base
contains all the source and documents, including the capture scripts. Verify
from a clean checkout with the runbook. Generated `dist/` files stay local.
Never sweep unrelated scratch files into the change.

## Before resuming the queue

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

There is no live chat, general item inventory, affix generator, persistent
streamer process or Tactics execution in Orchard. The old packages contain
related systems with different assumptions. Float paths, shared object
references and browser saves are prototype choices. Do not pass them off as
the deterministic server contract. The 15 painted identities are indexed by
sorted fixture names. Adding a name can reassign faces; use stable identity
IDs before enabling joins. The small-crew simulation tests do not prove that
the viewer supports arbitrary rosters.

## First integration work

Preserve one reproducible trip before moving any ownership out of the page.
Record named orders, handoff of glass, bank or loss, and the next fitting.
Replay the same trip across a save boundary. Then isolate world stepping and
orders from rendering so a local streamer process can own time and saves.
Decide which existing VM and item rules survive by running that trip, rather
than importing the old camera, city, equipment economy or cycle wholesale.

For the wardrobe, keep the earned fork in `wardrobe.cjs` as a baseline. Next
prove a removable item with a persistent ID, a visible change and a matching
gameplay effect across a save. A different weapon family requires a clean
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

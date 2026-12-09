# The work cycle

One cycle takes one issue as far as it can, ideally to merged. A builder child
does the work in its own worktree: building and opening the pull request
(steps 4 and 5), fixing review findings and conflicts, taking the captures for
the look pass (step 7), and squashing its branch before the merge (the
first block of step 8). The conductor does everything else. Its only edits
to a branch are applying a reviewer's `suggestion` blocks (step 6) and
re-squashing or rebasing a branch for merge (step 8); it builds nothing
else. The conductor keeps up to three cycles going at once, one per
builder, and starts a new one as soon as a builder finishes. The "Idlin work
cycle" schedule does the conductor's job too, if nobody else holds the lock.
All state is in the repo and the tracker, so a cycle can start knowing nothing
about the last one.

## Posting on GitHub, and the board

The agents talk to each other on the issue and the pull request, where the
operator can follow along. Every post is signed with its role tag
(`[conductor]`, `[builder]`, `[reviewer]`, `[watch judge]`, `[art director]`) and is checked
against section 1 of `AGENTS.md` before it goes up.

Issues are tracked on the project board
(https://github.com/users/nnamon/projects/5). Its Status field takes Todo, In
progress, In review, Blocked and Done; its Area field takes sim, viewer,
server, content, capture and process. The conductor adds each new issue with
its Area. The builder sets In progress when it starts and In review when its
pull request is up. The conductor sets Blocked, and Done after the merge if
the board has not already moved it.

```sh
# the issue's item id on the board
gh project item-list 5 --owner nnamon --format json --limit 500 \
  --jq '.items[] | select(.content.number == <N>) | .id'
# set Status: In progress 3bbd9161, In review d95d5a8c, Blocked ce22604a, Done 887b74a8
gh project item-edit --project-id PVT_kwHOAA_bz84BtYOR --id <item id> \
  --field-id PVTSSF_lAHOAA_bz84BtYORzhrh-0o --single-select-option-id <option>
# conductor: add a new issue, then set its Area
gh project item-add 5 --owner nnamon --url <issue url> --format json --jq .id
gh project item-edit --project-id PVT_kwHOAA_bz84BtYOR --id <item id> \
  --field-id PVTSSF_lAHOAA_bz84BtYORzhrh-9k --single-select-option-id <option>
# Area: sim 2b43c094, viewer a3cae329, server 4d2ab61e, content b02564d9,
#       capture 211176d4, process e8508346
```

## 0. Lock

The repo checkout is shared with the daily digest. Before anything else:

```sh
cat "$(git rev-parse --git-dir)/idlin.lock" 2>/dev/null
```

- A lock younger than 150 minutes means another run is working, unless this
  session wrote it. Report "busy" in one line and end.
- A lock that is older may still belong to a session that forgot to refresh
  it, or one whose children are still working while it waits. Before taking
  it, a scheduled run (and the digest, before it takes or clears a lock)
  checks for activity in the last 150 minutes (9000 seconds): a comment signed
  with a role tag that is not from a scheduled run, or a push to any branch.
  If either command prints a number above 0, report "busy" and end.

  ```sh
  gh api 'repos/nnamon/Idlin/issues/comments?sort=updated&direction=desc&per_page=100' \
    --jq '[.[] | select(.body | test("^\\[(conductor|builder|reviewer|watch judge|art director)\\]"))
           | select(.body | startswith("[conductor] (scheduled run)") | not)
           | select(now - (.created_at | fromdateiso8601) < 9000)] | length'
  gh api 'repos/nnamon/Idlin/activity?per_page=1' \
    --jq '[.[] | select(now - (.timestamp | fromdateiso8601) < 9000)] | length'
  ```

- Otherwise write `<UTC time> cycle` to that file. A scheduled cycle removes
  it as its last step, including when it ends early. Everything a scheduled
  run posts starts with `[conductor] (scheduled run)`, so the check above
  doesn't count its own posts.
- A session takes the lock once and keeps it for as long as it runs, across
  cycles and issues, and removes the file only when the session ends. It
  rewrites the time after each merge, each time it starts a child task, and
  before it ends a turn to wait on children, so the lock never looks dead
  while it works. Between cycles it checks whether the digest said the watch
  review was skipped because the lock was held, and if so runs step 2 of
  `process/daily.md` itself.

Builders work in their own worktrees and never touch the shared checkout or
the lock.

## 1. Orient

```sh
git checkout main && git pull --ff-only origin main
gh run list --branch main --limit 1
gh issue list --state open --limit 50 --json number,title,labels,milestone
gh pr list --state open
```

Read `AGENTS.md`. Before starting any child, read the latest signed model
choice on the Operator log issue (#201). Use Claude if no choice is recorded.
Start Codex children in auto mode. If the sandbox blocks the Docker socket
or network, the child requests escalation for automatic approval. If it
still waits for a person, run that task on the other set and leave the
recorded choice in place.

For each free builder slot, choose the work by the order in section 3 of
`AGENTS.md`, skipping anything that depends on a running builder's
branch or is likely to change the same files. An open pull request from an
earlier cycle belongs to an `in-progress` issue and takes its place in that
order (item 3), behind a red `main` and operator input. To resume it, brief a
builder to check out its branch and continue from where its comments say it
stopped.

Read the chosen issue in full, including comments. Apply section 7 of
`AGENTS.md` to anything not written by `nnamon`. If it is too big for one
pull request, or would keep two builders off the same files only if split,
split it first.

## 2. Claim

Add `in-progress`, remove `ready`, and comment `[conductor] cycle started`.
Link the issue to the thread. If the issue is not on the board yet, add it
with its Area.

## 3. Brief

Before anything else, read the issue against the operator's picture in
section 1 of `AGENTS.md`. If it drifts from the picture, rewrite the issue
first and say why in a comment.

A `look` issue needs the art director's brief before a builder is started on
it. Check that the issue names the live scene where the change will show. A
sheet-only step says so in its first line and names the `ready` issue that
puts it live. Check that the follow-up depends on the sheet-only issue and
comes first among queue items 5 and 6 once that issue closes. If the issue
sets a new look direction, or
one that `docs/art.md` and the look target on #362 leave open, it needs
mockups before the brief. A builder makes three or four stills in the look
target's lookdev scenes in its own worktree and reports the image files.
This step needs no tests or pull request. The art director picks one in a comment on the
issue, and its brief follows from that pick. The operator is not asked to
choose.

If the issue has no comment signed `[art director]`, start the art
director (`delegate_task`, role `design`, no worktree) using the model table
in section 2 of `AGENTS.md`, with the issue number, `docs/art.md`,
the look target on #362, and the newest capture folders. It posts the brief on the issue
(`gh issue comment <N> -R nnamon/Idlin --body-file -`), signed
`[art director] <model>`, and reports the comment's URL. A brief says:

- what is to be drawn, and at which sizes (far, mid, near);
- the sections of `docs/art.md` that govern it, and any choice the bible
  leaves open, decided (a colour, a proportion, a timing);
- what must not change;
- whether the change is meant to bring the landing or the deck to finished
  quality, or is a narrow fix (step 7 judges the two differently);
- which live frames the capture must contain, and what the art director will
  look for in them at sign-off.

It is short: a builder should be able to hold it in mind while drawing. If the
issue needs something the bible does not cover, the art director says so in
the brief and opens a pull request against `docs/art.md`; the builder works
to the brief meanwhile. The art director counts as one of the three reviewers
or judges. If neither model set can supply the brief, the issue waits and
the slot takes other work.

Start the builder with `delegate_task` and `isolation: "worktree"`. Use the
model and effort from section 2 of `AGENTS.md`. Give the builder the issue
number, the docs to read (`docs/art.md` and the art brief for a `look` issue),
the files the
change is likely to touch, what the other running builders are working on
(so it stays out of their files), and steps 4 and 5 of this procedure, plus
step 7 for a `look` issue. A brief for hard work also names the engineering
approach. Every brief asks for the design note of step 4 before any code.
Every brief for a child that runs code (a builder, a reviewer, a mockup
builder) says again that only `git`, `gh` and `docker` run on the host, and
that every project command runs through `docker compose`, never a one-off
`docker run`. The builder reports the pull request URL and head commit. It
does not push to `main`.

A builder's task ends when it reports, so a pull request waiting for review,
a look pass or the merge holds no builder slot. Later work on it (review
fixes, conflicts, captures, the squash) goes to a new builder started on the
branch, which takes a slot while it works and ends when it reports.

Git will not check out a branch that another worktree has checked out, and
an old builder's worktree may still have one of this branch's names. Before
starting a builder on an existing branch, the conductor looks for those
worktrees and removes them:

```sh
git worktree list                     # every line whose branch is [<branch>], [<branch>-work] or [<branch>-squash]
git worktree remove --force <path>    # each such line's path; only a builder's worktree, never the shared checkout
```

A builder's worktree that holds capture folders for a look pass (step 7) is
kept until the art director has posted it, and the removal above skips it
until then. The art director reads the folders from there.

The new builder still never checks out `<branch>` itself, in case a worktree
holding it was missed. It works on a local branch of another name made from
the remote one, and pushes to the remote branch by name:

```sh
git fetch origin
git checkout -B <branch>-work origin/<branch>   # -B: resets the name if an earlier builder left it
# ... commits ...
git push origin HEAD:<branch>         # an ordinary push, never --force
```

A builder with no activity for 60 minutes is taken to have failed, stalled or
run out of quota. Activity is a pushed commit, a comment on the issue or pull
request, or a message in its thread. A builder held up by the capture rule in
section 1 of `AGENTS.md` says so in its thread, which starts the 60 minutes
again. The conductor stops a stalled builder (`task_cancel`), comments on the
issue with what it got to, removes every worktree holding `<branch>`,
`<branch>-work` or `<branch>-squash` as above, and starts a fresh
builder: on the existing branch if it has commits, or from a clean
`origin/main` if not. The fresh builder takes the same slot.

## 4. Build (builder)

- Read the issue and all its comments (`gh issue view <N> --comments`), since
  scope often changes there. Comment `[builder] starting: ` and the plan in
  two lines, and set the board Status to In progress.
- Before writing code, post a design note on the issue, starting
  `[builder] design note:`. It says how the change will be built (the
  approach, and the choice made where the brief left one open), the files
  and data it touches, and what it leaves out. For a small change the
  starting comment's two lines can be the note. For hard work it follows the
  approach the brief named, and says so where it has to depart from it.
- While building, comment on the issue when you make a decision the next
  person would want to know: a choice between two designs, something left
  out, a surprise in the code.
- Branch `i<issue>-<slug>` from fresh `origin/main`. An issue that needs an
  unmerged branch waits for it; branches are not stacked.
- Run `docker compose run --rm dev pnpm gate` until it passes. Tests go where
  section 5 of `AGENTS.md` asks for them; there is no need to prove each one
  fails on revert. A new long sweep runs a sample in the gate and its full
  size under `IDLIN_LONG=1`, as section 6 says.
- For a visible change, run the capture, open the frames and look at them. Fix
  what looks wrong before anyone else sees it. Check for a running capture
  first, as section 1 of `AGENTS.md` says. For a `look` issue, capture the
  named landing or deck scene from a real run. Add sheets or lookdev frames
  if they help show the work.

## 5. Pull request (builder)

Before pushing or posting anything, check the text against section 1 of
`AGENTS.md`: nothing about the machine or the environment. This holds for every
commit message, pull request, comment and issue in the cycle. Commit with
`TZ=UTC git commit …`, so the commit date does not carry the local time zone.
Agent sessions get `TZ=UTC` from `.claude/settings.json`, and `gate` fails on
any commit in the pull request whose author or committer date is not `+0000`;
fix it with `TZ=UTC git commit --amend --no-edit --reset-author` on the squashed
commit (a plain amend or rebase keeps the author date's offset).

Push the branch and open a pull request: title from the issue, body with
"Closes #N", what changed, the evidence (test names, numbers, what the frames
show), and anything left out. Comment `[builder] pull request up: #P` on the
issue and set the board Status to In review. The conductor links the pull
request to the thread. Wait for CI.

When the builder reports, its task ends and its slot is free: the conductor
starts the next cycle's builder (step 1) before going on to review this pull
request.

A merge to `main` does not by itself send other branches back to a builder. A
branch is brought up to date only when GitHub shows its pull request as
conflicting (`gh pr view <P> --json mergeable` gives `CONFLICTING`; GitHub
gives `UNKNOWN` while it is still working that out, so ask again), or when
its squash in step 8 hits a conflict. Then a builder on the branch, as in
step 3, merges `origin/main` into it, resolves the conflicts, runs the gate,
pushes the merge commit and reports the new head. The new head is what gets
reviewed: a resolution that changes code goes back to review (step 6). A pull
request already squashed and waiting on `gate` before its push to `main` is
left alone; if `main` moves under it, step 8 says what happens.

## 6. Review

Start the reviewer (`delegate_task`, role `review`, `isolation: "worktree"`
so that it never switches the shared checkout) with this brief, filled in. The
reviewer is a fresh child that did not build the change. Use the model and
effort from section 2 of `AGENTS.md` for the kind of change and name the
model in the brief. This review is the pull request's one code gate. For a
sheet-only `look` step it is the only gate: add to the brief that the reviewer
opens the sheet pages as well and says whether they do what the issue asked.

> You are reviewing pull request #P in this repository. Your job is to refute
> the claim that the change is correct, complete and well made. Read
> `AGENTS.md` and the issue #N, then the diff (`gh pr diff P`). Check out the
> branch and run `docker compose run --rm dev pnpm gate`. Only `git`, `gh` and
> `docker` run on the host; every project command runs through `docker
> compose`, never a one-off `docker run`. For each defect give file and line,
> a concrete way to trigger it, and how serious it is. Look
> hardest at: <the risks of this change>. Mark a finding BLOCKING only for a
> real defect: a crash, lost data, wrong behaviour a viewer would see, broken
> determinism or snapshots, or a security hole. List missing tests, style and
> design points (duplication, needless abstraction) as non-blocking, except
> missing tests of determinism or saving, which block. Do not edit files or
> push. Post the review on the pull request yourself, as described under
> "Posting the review" in step 6 of `process/cycle.md`: a summary signed
> `[reviewer] <model>`, and one inline comment per finding on the line it is
> about, with a `suggestion` block where the fix is a few lines. The
> summary's last line is MERGE-OK or DO-NOT-MERGE and a one-line reason.
> Report the review's URL.

### Posting the review

Every agent posts as the same account, and GitHub refuses an approve or a
request-changes review on one's own pull request, so the review uses the
`COMMENT` event and the verdict goes in the summary's last line. Inline
comments go on lines of the diff, on the new side; a line outside the diff
goes in the summary instead.

````sh
gh api repos/{owner}/{repo}/pulls/<P>/reviews --input - <<'EOF'
{
  "commit_id": "<head sha reviewed>",
  "event": "COMMENT",
  "body": "[reviewer] <model>\n\n<summary of findings>\n\nDO-NOT-MERGE: <reason>",
  "comments": [
    {
      "path": "packages/sim/src/world.ts",
      "line": 42,
      "side": "RIGHT",
      "body": "BLOCKING: <what breaks and how to trigger it>\n\n```suggestion\n<replacement for line 42>\n```"
    }
  ]
}
EOF
````

For a suggestion over several lines, add `"start_line"` and `"start_side":
"RIGHT"`; the suggestion replaces lines `start_line` to `line`.

Each pull request gets one review. Check each finding against the code. Send
the real blocking ones to a builder on the branch, as step 3 says, to fix
once on the same branch. Answer the rest in one pull request comment,
`[conductor] review triage`, which links to the review and gives each finding
a line (fix, follow-up, or why not) without restating it. Non-blocking
findings never hold the merge. Batch the ones worth doing into one follow-up
issue per piece, built only after the piece shows in the live viewer and only
for what the live capture shows.

The builder fixing findings replies to each inline comment it was sent, with
the commit that fixed it or why it did not, and resolves that thread:

```sh
gh api repos/{owner}/{repo}/pulls/<P>/comments/<comment id>/replies \
  -f body='[builder] fixed in <sha>'
gh api graphql -f query='query { repository(owner: "nnamon", name: "Idlin") {
  pullRequest(number: <P>) { reviewThreads(first: 100) { nodes {
    id isResolved comments(first: 1) { nodes { databaseId path line } } } } } } }'
gh api graphql -f query='mutation { resolveReviewThread(input: {threadId: "<thread id>"}) {
  thread { isResolved } } }'
```

The comment id is the `databaseId` of the thread's first comment.

When every blocking finding comes with a `suggestion` block that fixes it,
the conductor may apply the blocks itself instead of starting a builder. It
applies them exactly as written, in a worktree of its own, never the shared
checkout, and changes nothing else. If a suggestion does not apply cleanly,
or the fix needs more than the blocks, it goes to a builder as above.

```sh
git fetch origin
git worktree add "$TMP/fix" origin/<branch> --detach   # TMP: a fresh temporary directory
cd "$TMP/fix"
# apply each suggestion block to its file and lines
docker compose run --rm dev pnpm install --frozen-lockfile   # a fresh worktree has no node_modules
docker compose run --rm dev pnpm gate               # must pass before anything is pushed
TZ=UTC git commit -am "Apply review suggestions"
git push origin HEAD:<branch>                       # an ordinary push, never --force
```

It then replies to and resolves each thread as a builder would, signed
`[conductor]`, and runs the first block of step 8 in the same worktree with
that commit as the reviewed head, so the squash needs no builder either. It
removes the worktree once the squashed commit is pushed.

After the fix the conductor checks the fixed diff against the blocking
findings and merges, with no second review, unless the fix itself was large
or risky; then start a new review of the fix. If the same kind of finding keeps returning, have the
cause fixed in one place.

If the chosen reviewer is out of quota or cannot be reached, give the same
brief to a fresh child from the other model set. Note in the triage comment
which model reviewed. If neither set can supply a reviewer, follow section 5
of `AGENTS.md`: leave the pull request open and say why.

A reviewer with no activity for 90 minutes (no comment, and nothing visible
happening in its thread: no message, no command run) is stopped with
`task_cancel`, and the review goes to the other model set with the same
brief if that set has yet to be tried.

## 7. Look pass (changes to the live viewer)

A sheet-only `look` step gets no look pass; its review (step 6) covers the
pages. Everything below applies to a pull request that changes the live
viewer.

The builder captures the live scene named in the issue from a real run on
both branches. Use the same seed for both, one
capture at a time, after the check in section 1 of `AGENTS.md`. Use the
builder's worktree for the branch and a clean worktree of `origin/main` for
the baseline. Add live frames if the standard review set misses the scene.
From the builder's worktree:

```sh
git fetch origin
git worktree add "$TMP/base" origin/main --detach   # TMP: a fresh temporary directory
(cd "$TMP/base" &&
  docker compose run --rm dev pnpm install &&
  docker compose run --rm dev pnpm --filter @idlin/client build &&
  docker compose run --rm capture captures/base --review)
rm -rf captures/base                                # or cp puts the new set inside the old one
cp -R "$TMP/base/captures/base" captures/base       # captures/ is ignored by git
git worktree remove --force "$TMP/base"
docker compose run --rm dev pnpm --filter @idlin/client build
docker compose run --rm capture captures/branch --review --baseline captures/base
```

The builder reports the two capture folders, `captures/base` and
`captures/branch` in its worktree, to the conductor, with the frames that
show the change and any supporting sheets. A sheet-only step needs no
captures. That worktree stays
until the look pass is posted (step 3).

The conductor starts the art director (`delegate_task`, role `design`, no
worktree) using the model table in section 2 of `AGENTS.md`. Give it the two
capture folders, `docs/watch-rubric.md`, `docs/art.md`, the issue number and
the pull request number. It reads the issue and its own brief there. It
need not read the diff. If the art director has no activity for 60 minutes,
stop it with `task_cancel` and try the other set with the same folders if
that set has yet to be tried.

It looks once per pull request and posts one comment on it
(`gh pr comment <P> -R nnamon/Idlin --body-file -`), signed
`[art director] <model>`, and reports the comment's URL. It opens the
live viewer frames at full size, 1920 wide, by day and at night, and the
comment gives, in this order:

- where the change shows in the live scene, or that it is absent there;
- any hard fail from `docs/watch-rubric.md`;
- the comparison with `main`: better, the same or worse, and where;
- the comparison with the look target on #362: for what the change draws
  that the target shows, how close it comes, and where it falls short;
- the absolute verdict from the seat of a viewer who owns one resident among
  15 (find, follow, stay: yes or no each, with the frames), and the fix-now
  findings, as `docs/watch-rubric.md` describes;
- the answer to the finish question, for the landing and for the deck: would
  this frame pass in a released indie game, at full size? Yes or no, with
  the frames. This is not a fix-now finding by itself;
- each hard item of the checklist in section 13 of `docs/art.md` as met or
  missed, a miss with the frame and the place in it;
- the soft items it found missed, at most five, ranked by how much each hurts
  the picture;
- a last line of `ART-OK` or `ART-REDO`.

Use `ART-REDO` if the change is absent from the live viewer, unless the
issue meets the sheet-only rule in step 3 (such a step has no look pass at
all). Also use `ART-REDO` for a hard item missed in what the issue set out
to draw, or for a "no" to the finish question when the art brief says the
change is meant to bring the landing or the deck to finished quality. A narrow fix-now
pull request is judged only against what it set out to fix, and a "no" to
the finish question there does not hold it. Something rough that the change
did not touch is not a reason; it goes into the batched follow-up issue for
its piece. A hard fail, a "worse" verdict or
an `ART-REDO` sends the change back to a builder (step 4) once. There is no
second look: the conductor checks the fixed capture against the items the
look pass named and merges. Soft misses and anything else it noticed are
batched into one `look` issue per piece, with the frame each was seen in,
and built only after the piece shows in the live viewer and only for what
the live capture shows.

The conductor files each fix-now finding (every "no", and anything else the
look pass lists as fix-now, in the change's scope or not) as a `watch` issue
whose body links the verdict. When an open issue already covers a finding,
it comments on that issue instead, starting `[conductor] raised again:` and
linking the verdict. These issues go ahead of polish and new features in the
queue. A finding against a look that a merged spec has already replaced is
not built: the conductor closes the issue that holds it with a link to the
build issue that replaces that look, and files no new issue for it. A
fix-now issue with a "raised again" comment has been raised twice, and
holds the merge of every `look` pull request until it is closed, except
a pull request that closes one such issue. The
conductor checks for one before each `look` merge:

```sh
gh issue list --label watch --state open --limit 1000 --json number,title,comments \
  --jq '.[] | select(any(.comments[]; .body | startswith("[conductor] raised again:")))
        | "\(.number) \(.title)"'
```

Anything else the look pass finds goes into the batched follow-up issue and
does not hold the merge. The conductor takes no captures for a look pass; it only
runs the daily one in `process/daily.md`.

Which checks apply depends on what exists so far; see "What applies when" in
`docs/watch-rubric.md`.

When the art backlog is thin, or after a milestone closes, the conductor may
start the art director on the daily capture alone to audit the screen and
file what to redraw next, in order. The audit answers the finish question
for the landing, which sets whether look work goes ahead of new slice pieces
(section 3 of `AGENTS.md`, item 5).

## 8. Merge

Before merging a `look` pull request, the conductor opens the branch's live
capture and checks that the change shows in the scene the operator would
see in the live viewer. For a sheet-only step, check the first line of the
issue and confirm the named follow-up is `ready`, depends on the sheet-only
issue and comes first among queue items 5 and 6 once the sheet-only issue
closes.

Merge as soon as the review says MERGE-OK and CI is green, and the look pass
says ART-OK where one is required. When `main` has moved, the conductor
rebases the branch itself rather than sending it to a builder.

When every gate in section 5 of `AGENTS.md` holds, merge the branch as one
commit. GitHub's squash and rebase methods rewrite the commit and stamp one of
its dates in the time zone it last saw for the account, whatever the request
says. So the squash is done on the branch, and once that commit has passed
`gate` the same commit is pushed to `main` as a fast-forward. The squash is a
builder's, in its own worktree, so the shared checkout stays on `main`; a
re-squash after `main` moves is the conductor's, in a worktree of its own (see
below). The push to `main` is the conductor's, and needs no checkout of the
branch.

When the review is clean, the conductor starts a builder on the branch (step
3) to squash it, giving it the reviewed head and the pull request's title and
number. The builder runs, in its worktree:

```sh
(
set -e                                            # stop at the first command that fails
test -z "$(git status --porcelain)"               # nothing uncommitted lying about
git fetch origin
git merge-base --is-ancestor HEAD <reviewed head sha>   # fails if this worktree has commits that were not reviewed
test "$(git rev-parse origin/<branch>)" = <reviewed head sha>   # the branch on GitHub is what was reviewed
git checkout -B <branch>-squash origin/<branch>   # a name of its own: another worktree may hold <branch>
TZ=UTC git merge --no-edit origin/main            # always; it does nothing if main has not moved
git merge-base --is-ancestor origin/main HEAD     # or the reset below would undo work on main
git reset --soft origin/main
TZ=UTC git commit -m "<pull request title> (#<P>)"   # P is the pull request, not the issue
git diff --stat origin/main HEAD                  # read it: only this pull request's files
git push --force-with-lease=<branch>:<reviewed head sha> origin HEAD:<branch>   # the branch, never main
)
```

A builder new to the branch first runs the `git checkout -B <branch>-work`
line from step 3, so that its `HEAD` is the reviewed head.

Run it as one block, brackets included; it stops at the first failure.
Carrying on after a failed merge would commit a change that undoes newer work
on `main`. If the merge conflicts, the block stops with the merge still in
progress on `<branch>-squash`. The builder resolves the conflict there (if
the merge is no longer in progress, it runs `TZ=UTC git merge origin/main`
again and resolves that), commits with `TZ=UTC git commit`, pushes with
`git push origin HEAD:<branch>`, and reports the new head; the pull request
goes back
through `gate` and review, as in step 5. If the push is refused, someone else
pushed to the branch: the builder stops and tells the conductor, who reads the
new commits and sends them to review if they change code.

The commit carries the pull request's title only; the detail stays in the
pull request.

The builder waits for `gate` on the new head and reports its sha. The
conductor then runs:

```sh
(
set -e
git fetch origin
head=$(git rev-parse origin/<branch>)
test "$head" = <the sha the builder reported>
if git merge-base --is-ancestor origin/main <reviewed head sha>; then
  git diff --quiet <reviewed head sha> "$head"    # main had not moved: the same tree as was reviewed
else
  git diff --stat <reviewed head sha> "$head"     # main moved: only what main brought in may show
  test "${CONFIRMED:-no}" = yes                   # the first run stops here; the second sets CONFIRMED=yes
fi
test "$(gh api "repos/{owner}/{repo}/commits/$head/check-runs" \
  --jq '[.check_runs[] | select(.name == "gate")][0].conclusion')" = success   # gate passed on it
test "$(git rev-parse "$head^")" = "$(git rev-parse origin/main)"   # directly on main
test "$(git rev-list --count origin/main.."$head")" = 1             # and one commit only
git push origin "$head":main                      # a fast-forward; never with --force
git fetch origin && git log -1 --format='%ad | %cd' --date=format:%z origin/main   # both +0000
)
```

Run it as one block, brackets included. The reviewed head is the commit the
review passed, or, after a re-squash, the previous squashed commit. When
`main` has moved since that commit, the first run stops after printing the
stat; read it, and if it shows only what `main` brought in, run the block
again after setting `CONFIRMED=yes` in the same shell (the bracketed block
inherits it). Branch protection accepts the push only because `gate` has
passed on that commit. GitHub marks the pull request as merged and closes the
issues its body names.

If `main` moved in the meantime the "directly on main" test fails, and if it
moves between the tests and the push, the push is rejected. Either way the
conductor re-squashes the branch itself, without waiting for a builder: it
adds a worktree of its own for the purpose (`git worktree add "$TMP/squash"
origin/<branch> --detach`, never the shared checkout), runs the first block
there with the squashed commit as the reviewed head, removes the worktree and
waits for `gate` again. If that merge conflicts, it aborts the merge, removes
the worktree and sends the conflict to a builder as above.

If either date is not `+0000`, file a `process` issue. `main` is not
rewritten to fix it.

Then:

```sh
git checkout main && git pull --ff-only origin main
git log --oneline -1            # the merge is here
gh run list --branch main --limit 1   # wait for it by run id; it must pass
```

If `main` goes red, the next free builder slot goes to fixing it, ahead of
anything else in the queue.

## 9. Close out

- Comment on the issue: `[conductor] shipped in #P` with the evidence. It
  closes with the merge; check that it did, and that its board Status is
  Done (set it if not).
- A decision of consequence gets a short file in `docs/decisions/`, in the same
  pull request where possible.
- Remove every worktree a builder of this branch left, that is each one whose
  branch is `<branch>`, `<branch>-work` or `<branch>-squash` (`git worktree
  list`, then `git worktree remove --force <path>`, as in step 3), then delete the
  merged branch, remote and local, along with the local `<branch>-work` and
  `<branch>-squash` branches builders made. Git will not delete a branch that
  a worktree still has checked out.
- File follow-up issues for anything found and left out.
- A scheduled cycle removes the lock. A session keeps it.

## 10. Report

The work-cycle thread gets one short line per merge: the issue, the pull
request link and what merged. For a `look` merge, say what changed in the
live viewer. For a sheet-only step, name the sheet and the issue that puts
it live. A pull request that is stuck gets one line saying why, when it gets
stuck. Nothing else is reported per cycle.

When a milestone closes, the conductor posts a fuller report, in at most
twenty lines: what the milestone shipped, its exit check and the closing
review's verdict, what the reviews and look passes kept finding, any
`process` issue waiting on the operator (section 10 of `AGENTS.md`), and the
plan for the next milestone. Embed the closing review's storyboard.

## Chores

The conductor's own small chores (board moves, labels, triage and close-out
comments, follow-up issues, branch and worktree clean-up) are done in
batches: after starting or checking on children, the conductor clears every
chore that has built up, rather than stopping for each one as it comes up. A
chore that blocks a builder or a merge is done at once.

## Limits

- One issue per cycle, one builder per issue. A conductor working in a
  session fills a builder slot as soon as one frees up. A scheduled run fills
  the slots once and stops when each of its pull requests has merged or waits
  on something it cannot get this run.
- At most three builders at a time, and at most three reviewers or judges at
  a time, as section 1 of `AGENTS.md` says; the art director is one of those
  three whenever it runs. The conductor may apply a reviewer's `suggestion`
  blocks (step 6) and may re-squash or rebase a branch for merge (step 8).
  It builds nothing else.
- A builder with no activity for 60 minutes is replaced, as in step 3. A
  reviewer with none for 90 minutes, or an art director with none for 60, is stopped
  and its work goes to the fallback model, as in steps 6 and 7.
- Captures run one at a time across the team, by the rule in section 1 of
  `AGENTS.md`. Up to six `pnpm gate` runs may overlap.
- If the same issue has taken three cycles of building, split it or label it
  `blocked`. Cycles spent only waiting for a reviewer do not count.
- If something outside the repo is broken (Docker down, GitHub unreachable,
  no reviewer on any provider), say so plainly, remove the lock and end.

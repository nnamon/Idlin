# Releases

A release is a tag on `main` and a GitHub release with notes and captures, so
someone who finds the repo can see what the game is and what changed. Nothing
is deployed or published anywhere else (section 1 of `AGENTS.md`).

## Versions

`0.MINOR.PATCH` until the slice
([#361](https://github.com/nnamon/Idlin/issues/361)) is done. The release
that closes the slice is `1.0.0`. What comes after is planned with the next
milestone.

- **Minor** (`0.2.0`): the live viewer changed in a way a player would
  notice, such as a new look going live, a new piece of the cycle on screen,
  or a change to how citizens fight or what they bring home. Also cut one at
  least once a week if anything merged since the last release, even if each
  change on its own was small.
- **Patch** (`0.1.1`): only fixes merged since the last release.

`CHANGELOG.md` has one section per release, newest first, titled
`## X.Y.Z (YYYY-MM-DD)`. Each section sums up what changed for someone
watching or running the game, grouped under the headings the change touches
(Simulation, Chat and server, Live viewer, Art sheets, Tooling). It is a
summary, not the commit log: one line for a feature, with the issue number,
and fixes together in one line where they are small.

## When one is due

The daily digest says so ([daily.md](daily.md), section 4) when either holds:

- a pull request that changed the live viewer in a way a player would notice
  merged since the last tag;
- the last tag is seven days old or more and something merged since.

Otherwise it says when the last release was and how many commits are on
`main` since. The conductor cuts a release the digest calls due on the same
day.

## Cutting it

The conductor does this, between cycles.

1. Pick the version by the rules above. List what changed since the last
   tag:

   ```sh
   git fetch origin --tags
   git log --oneline "$(git describe --tags --abbrev=0 origin/main)"..origin/main
   ```

2. Take a fresh capture of `main` for the showcase, by the capture rule in
   section 1 of `AGENTS.md` (one capture at a time across the team):

   ```sh
   git checkout main && git pull --ff-only origin main
   git rev-parse HEAD            # must equal origin/main
   docker compose run --rm dev pnpm --filter @idlin/client build
   docker compose run --rm capture captures/release --review
   ```

   Look at `captures/release/showcase/`. If the frames show what the release
   notes say, publish them to the `media` branch with
   `tools/publish-media.sh captures/release`.

3. On a branch `release-X.Y.Z` from fresh `main`, add the release's section
   to the top of `CHANGELOG.md`, update the version line and the capture date
   in `README.md`, and update anything else in the README the release has
   made stale (what runs today, what isn't there yet). One commit, made with
   `TZ=UTC`.
4. Open a pull request titled `Release X.Y.Z`. It gets one review like any
   other (section 5 of `AGENTS.md`); the reviewer checks the changelog
   against the commits and the README against the captures. Merge it as in
   step 8 of [cycle.md](cycle.md).
5. Tag the merge commit on `main` and publish the release, with the
   changelog section as its notes and the showcase frames attached:

   ```sh
   v=X.Y.Z
   git fetch origin
   git tag -a "v$v" -m "Idlin $v" origin/main
   git push origin "v$v"
   git show origin/main:CHANGELOG.md |
     docker compose run --rm -T dev sed -n "/^## $v /,/^## /{/^## /!p;}" > captures/release/notes.md
   gh release create "v$v" --title "Idlin $v" --notes-file captures/release/notes.md \
     captures/release/showcase/*.png
   ```

6. Post one line in the work-cycle thread with the version and the release's
   link.

The tag and the release name only the version. The notes and attached
frames are checked against section 1 of `AGENTS.md` before they go up, like
any other post.

A bad release is not deleted or re-tagged. The fix goes out as the next
patch.

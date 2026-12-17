set -eu

case "$#:${1:-}" in
  0:|1:--portable) ;;
  *) echo "Usage: sh orchard/baseline.sh [--portable]" >&2; exit 2 ;;
esac
root=$PWD
study=$(mktemp -d)
trap 'rm -rf "$study"' EXIT
mkdir -p "$study/orchard" "$study/content/chat" "$study/tools/capture"
cp orchard/LOCAL.md orchard/*.ts orchard/*.js orchard/*.cjs orchard/*.css orchard/*.html "$study/orchard/"
mkdir -p "$study/packages/client"
cp packages/client/orchard.mjs "$study/packages/client/"
ln -s "$root/packages/client/node_modules" "$study/packages/client/node_modules"
ln -s "$root/packages/sim" "$study/packages/sim"
cp -R orchard/art "$study/orchard/"
cp content/chat/crowd-15.txt "$study/content/chat/"
ln -s "$root/tools/capture/node_modules" "$study/tools/capture/node_modules"
cd "$study"
node orchard/build.cjs
node orchard/portable.cjs Idlin
node orchard/smoke.cjs Idlin/orchard/index.html
node orchard/broadcast-test.cjs --chat-events
node orchard/local-chat-test.cjs
node orchard/twitch-test.cjs Idlin/orchard
node orchard/band-test.cjs
if [ "${1:-}" = --portable ]; then
  evidence="$root/captures/orchard-portable"
  mkdir -p "$evidence"
  for frame in 610.jpg 2471.jpg 3262.jpg following.jpg find-search.jpg find-incoming.jpg find-stagger.jpg find-winter.jpg skills.png hunt-plan.jpg broadcast-siege.jpg broadcast-loot.jpg band-750.jpg band-2471.jpg band-4900.jpg; do
    cp "orchard/dist/$frame" "$evidence/"
  done
  echo 'Portable review in captures/orchard-portable'
  exit 0
fi
for task in content-test destinations-test kiln-test freight-test bench-test fit-test progression-test tactics-test retreat-test keeper-test loot-test dispatch hunt-test resume voyage-hash-test crossing owner-test crew-test sash-test cordial-test endurance voyage replay detached broadcast-test crew-view returning retreat-view keeper-view trade-view fit-view fittings worn-view silk wardrobe pace expedition capstan meter cordial court sash calving winch otter basin bank widow spring footing treads deck-foot vigil valve rail-walk green harvest madder hunt sortie manifest fall lower-deck traffic flywheel amber siege; do
  node "orchard/$task.cjs"
done
node orchard/sash.cjs --laurel
node orchard/band-test.cjs --twenty
node orchard/band-test.cjs --twenty --motion
node orchard/check-baseline.cjs
mkdir -p "$root/orchard/dist"
cp orchard/dist/* "$root/orchard/dist/"
echo 'Open orchard/baseline.html'

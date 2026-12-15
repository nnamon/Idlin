set -eu

root=$PWD
study=$(mktemp -d)
trap 'rm -rf "$study"' EXIT
mkdir -p "$study/orchard" "$study/content/chat" "$study/tools/capture"
cp orchard/LOCAL.md orchard/*.js orchard/*.cjs orchard/*.css orchard/*.html "$study/orchard/"
cp -R orchard/art "$study/orchard/"
cp content/chat/crowd-15.txt "$study/content/chat/"
ln -s "$root/tools/capture/node_modules" "$study/tools/capture/node_modules"
cd "$study"
for task in dispatch hunt-test resume crossing owner-test crew-test sash-test cordial-test endurance build smoke voyage replay detached broadcast-test crew-view silk wardrobe pace expedition capstan meter cordial court sash calving winch otter basin bank widow spring footing treads deck-foot vigil valve rail-walk green harvest madder hunt sortie manifest fall lower-deck traffic flywheel amber siege; do
  node "orchard/$task.cjs"
done
node orchard/sash.cjs --laurel
node orchard/check-baseline.cjs
mkdir -p "$root/orchard/dist"
cp orchard/dist/* "$root/orchard/dist/"
echo 'Open orchard/baseline.html'

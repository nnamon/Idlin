const path = require("node:path");
const fs = require("node:fs");
const { viewerFiles } = require("./broadcast.cjs");

function portable(folder) {
  if (!folder) throw Error("Usage: node orchard/portable.cjs FOLDER");
  const { files } = viewerFiles();
  fs.mkdirSync(path.dirname(folder), { recursive: true });
  fs.mkdirSync(folder);
  const entries = [
    ...files.values(),
    ...[
      "index.html",
      "owner.cjs",
      "input.cjs",
      "twitch.cjs",
      "clock.cjs",
      "runtime.cjs",
      "crew.cjs",
      "broadcast.cjs",
      "watch.js",
      "../content/chat/crowd-15.txt",
    ].map((name) => path.join(__dirname, name)),
  ];
  for (const file of entries) {
    const destination = path.join(folder, path.relative(path.dirname(__dirname), file));
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(file, destination, fs.constants.COPYFILE_EXCL);
  }
  fs.copyFileSync(path.join(__dirname, "LOCAL.md"), path.join(folder, "README.md"));
}
if (require.main === module) portable(process.argv[2]);
module.exports = { portable };

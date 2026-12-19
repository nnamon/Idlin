// Run a local voyage with stable account IDs and no terminal input.
const fs = require("node:fs");
const path = require("node:path");
const { readCrew } = require("./crew.cjs");
const { openVoyage } = require("./clock.cjs");
const { broadcast } = require("./broadcast.cjs");

function preview(folder, withChat, live = true) {
  fs.mkdirSync(folder, { recursive: true });
  const config = path.join(folder, "crew.json");
  if (!fs.existsSync(config)) {
    const { names, streamer } = readCrew();
    const citizens = names.map((name, i) => ({ id: "local:" + i, name }));
    const roster = { streamer: citizens.find((c) => c.name === streamer).id, citizens };
    fs.writeFileSync(config, JSON.stringify(roster), { flag: "wx", mode: 0o600 });
  }
  const crew = readCrew(config, undefined, (roster) => {
    fs.writeFileSync(config + ".next", JSON.stringify(roster), { mode: 0o600, flush: true });
    fs.renameSync(config + ".next", config);
  });
  const owner = openVoyage(crew.names, path.join(folder, "voyage.json"), fail, crew, true);
  owner.prepareHeroes(true);
  const chat =
    withChat &&
    require("./local-chat.cjs").localChat(
      crew,
      owner,
      JSON.parse(fs.readFileSync(config, "utf8")),
      fail,
    );
  const display = broadcast(owner, true, fail, chat?.serve);
  display.server.once("listening", () => {
    owner.checkpoint();
    if (!live) return;
    owner.start();
    if (chat) console.log("Private chat http://localhost:4320/chat#" + chat.token);
    console.log("Orchard http://localhost:4320/");
  });
  function fail(error) {
    console.error(error.message);
    process.exitCode = 1;
    display.close();
  }
  function stop() {
    display.close();
    owner.stop();
  }
  return { owner, display, chat, stop };
}
if (require.main === module) {
  const { stop } = preview(path.resolve("data/orchard"), process.argv.includes("--chat"));
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, stop);
}
module.exports = { preview };

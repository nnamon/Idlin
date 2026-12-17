// Run a local voyage with stable account IDs and no terminal input.
const fs = require("node:fs");
const path = require("node:path");
const { readCrew } = require("./crew.cjs");
const { openVoyage } = require("./clock.cjs");
const { broadcast } = require("./broadcast.cjs");

const folder = path.resolve("data/orchard");
fs.mkdirSync(folder, { recursive: true });
const config = path.join(folder, "crew.json");
if (!fs.existsSync(config)) {
  const { names, streamer } = readCrew();
  const citizens = names.map((name, i) => ({ id: "local:" + i, name }));
  const roster = { streamer: citizens.find((c) => c.name === streamer).id, citizens };
  fs.writeFileSync(config, JSON.stringify(roster), { flag: "wx", mode: 0o600 });
}
const crew = readCrew(config);
const owner = openVoyage(crew.names, path.join(folder, "voyage.json"), fail, crew);
const display = broadcast(owner, true, fail);
display.server.once("listening", () => {
  owner.checkpoint();
  owner.start();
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
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, stop);

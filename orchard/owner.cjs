// Local terminal adapter. Only a trusted caller may supply the sender.
const fs = require("node:fs");
const path = require("node:path");
const { createInterface } = require("node:readline");
const { once } = require("node:events");
const { openClock } = require("./clock.cjs");
const { readCrew } = require("./crew.cjs");
const { orderInput } = require("./input.cjs");

function run(args) {
  const [file, ...flags] = args;
  const at = flags.indexOf("--crew");
  let crewFile;
  if (at >= 0) {
    crewFile = flags[at + 1];
    if (!crewFile || crewFile.startsWith("-")) throw Error("Expected a crew file after --crew");
    flags.splice(at, 2);
  }
  const twitch = flags.includes("--twitch");
  if (
    (twitch && !crewFile) ||
    !file ||
    file.startsWith("-") ||
    flags.some((flag) => !["--voyage", "--frames", "--viewer", "--twitch"].includes(flag)) ||
    (flags.includes("--frames") && flags.includes("--viewer"))
  )
    throw Error(
      "Usage: node orchard/owner.cjs FILE [--crew CREW.json [--twitch]] [--voyage] [--frames | --viewer]",
    );
  const crew = readCrew(crewFile);
  const { names, binding } = crew;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const owner = openClock(names, file, fail, flags.includes("--voyage"), binding && crew);
  if (flags.includes("--voyage") && flags.includes("--viewer")) owner.prepareHeroes(true);
  const dispatch = orderInput(
    crew,
    owner,
    twitch ? undefined : (account, result) => console.error(JSON.stringify({ account, result })),
  );
  const input = twitch ? null : createInterface({ input: process.stdin, crlfDelay: Infinity });
  let closed = false,
    detach,
    display,
    stopChat;
  function fail(error) {
    process.exitCode = 1;
    console.error(error.message);
    close(true);
  }
  function close(failed = false) {
    if (closed) return;
    closed = true;
    detach?.();
    display?.close();
    stopChat?.();
    input?.close();
    if (input) process.stdin.pause();
    if (!failed) owner.stop();
  }
  if (twitch) {
    const { twitchReader } = require("./twitch.cjs");
    stopChat = twitchReader({
      streamer: crew.streamerId,
      token: process.env.IDLIN_TWITCH_TOKEN,
      dispatch,
      fail,
    });
  }
  owner.checkpoint();
  if (flags.includes("--viewer")) {
    const { broadcast } = require("./broadcast.cjs");
    display = broadcast(owner, flags.includes("--voyage"), fail);
    display.server.once("listening", () => {
      if (closed) return;
      console.error("Viewer http://127.0.0.1:4320/");
      owner.start();
    });
  }
  if (flags.includes("--frames")) {
    process.stdout.on("error", (error) => {
      if (error.code === "EPIPE") detach?.();
      else fail(error);
    });
    detach = owner.attach(
      (text) => {
        if (!process.stdout.write(text + "\n")) return once(process.stdout, "drain");
      },
      (error) => {
        if (error.code !== "EPIPE") fail(error);
      },
    );
  }
  input?.on("line", (line) => {
    if (closed) return;
    let event;
    try {
      if (line.length <= 512) event = JSON.parse(line);
    } catch {}
    try {
      const accepted = dispatch(event);
      console.error(accepted ? "accepted" : "rejected");
    } catch (error) {
      fail(error);
    }
  });
  input?.on("close", () => close());
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => close());
  if (!display) owner.start();
}
run(process.argv.slice(2));

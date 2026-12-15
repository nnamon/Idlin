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
  if (
    !file ||
    file.startsWith("-") ||
    flags.some((flag) => !["--voyage", "--frames", "--viewer"].includes(flag)) ||
    (flags.includes("--frames") && flags.includes("--viewer"))
  )
    throw Error(
      "Usage: node orchard/owner.cjs FILE [--crew CREW.json] [--voyage] [--frames | --viewer]",
    );
  const crew = readCrew(crewFile);
  const { names, binding } = crew;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const owner = openClock(names, file, fail, flags.includes("--voyage"), binding && crew);
  const dispatch = orderInput(crew, owner);
  owner.checkpoint();
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let closed = false,
    detach,
    display;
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
    input.close();
    process.stdin.pause();
    if (!failed) owner.stop();
  }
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
  input.on("line", (line) => {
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
  input.on("close", () => close());
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => close());
  if (!display) owner.start();
}
run(process.argv.slice(2));

// Local fixture adapter. Only a trusted caller may supply the sender.
const fs = require("node:fs");
const path = require("node:path");
const { createInterface } = require("node:readline");
const { once } = require("node:events");
const { openClock, openVoyage } = require("./clock.cjs");

function run(args) {
  const [file, ...flags] = args;
  if (
    !file ||
    file.startsWith("-") ||
    flags.some((flag) => !["--voyage", "--frames", "--viewer"].includes(flag)) ||
    (flags.includes("--frames") && flags.includes("--viewer"))
  )
    throw Error("Usage: node orchard/owner.cjs FILE [--voyage] [--frames | --viewer]");
  const roster = fs
    .readFileSync(path.join(__dirname, "../content/chat/crowd-15.txt"), "utf8")
    .split("\n");
  const names = roster
    .filter((line) => line.startsWith("names "))
    .flatMap((line) => line.trim().split(/\s+/).slice(1));
  const streamer = roster
    .find((line) => line.startsWith("streamer "))
    .split(" ")[1]
    .trim();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const open = flags.includes("--voyage") ? openVoyage : openClock;
  const owner = open(names, file, fail);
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
      const { sender, message } = event ?? {};
      const accepted =
        message === "!flywheel"
          ? sender === streamer && owner.flywheel()
          : message === "!lens"
            ? sender === streamer && owner.lens()
            : owner.chat(sender, message);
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

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { once } = require("node:events");

const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

const before = process.argv.includes("--before");
async function compare(browser, folder) {
  const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
  const { names } = load("crew").readCrew();
  const file = path.join(folder, "trip.json");
  const open = () => load("clock").openVoyage(names, file);
  let owner = open();
  let clock = 1;
  const advance = (to) => {
    while (clock < to) {
      owner.step();
      clock++;
    }
  };

  const maker = "SirNapsAlot",
    other = "brb_snacks",
    fault = "frogsong_";
  advance(2283);
  if (!before) {
    for (const name of [maker, other]) assert.ok(owner.chat(name, "!fit banked(glass) > 1"));
    assert.ok(owner.chat(fault, "!fit 1 / 0"));
  }
  advance(5039);
  const initial = owner.snapshot();
  owner.stop();
  owner = open();
  assert.equal(owner.snapshot(), initial);
  const errors = [];
  const display = load("broadcast").broadcast(owner, true, (e) => errors.push(e.message));
  try {
    await once(display.server, "listening");
    const pages = await Promise.all(
      [false, true].map(async (replay) => {
        const page = await browser.newPage({
          viewport: { width: 1920, height: 1080 },
          reducedMotion: "reduce",
        });
        page.on("pageerror", (e) => errors.push(e.message));
        if (replay) {
          await page.route("**/*", (route) => {
            const url = new URL(route.request().url());
            return url.origin === "http://orchard.test"
              ? route.fulfill({ path: path.join(folder, "orchard", url.pathname) })
              : route.abort();
          });
          await page.addInitScript(
            (data) => {
              window.orchardStream = data;
            },
            { initial, names, arrivals: [] },
          );
        }
        await page.goto(
          replay ? "http://orchard.test/index.html?voyage" : "http://127.0.0.1:4320/",
        );
        await page.waitForFunction(() => window.built && visible.length === 15);

        return page;
      }),
    );
    const [live, replay] = pages;

    for (const [tick, name, stage, decision] of [
      [5040, maker, "accepted", "accepted"],
      [5041, fault, "fault", "fault, held"],
      [5042, fault, "crowded-fault", "fault, held"],
      [5150, other, "held", "held"],
      [5151, other, "pending", "pending"],
      [5152, other, "crowded", "pending"],
      [5153, other, "reset", ""],
      [5154, maker, "default", ""],
    ]) {
      if (!before) {
        if (stage === "pending") assert.ok(owner.chat(other, "!fit banked(glass) >= 1"));
        if (stage.startsWith("crowded")) assert.ok(owner.chat(name, "!hunt pair 180"));
        if (!decision) assert.ok(owner.chat(name, "!fit default"));
      }
      advance(tick);
      const snapshot = owner.snapshot();
      assert.doesNotMatch(snapshot, /banked\(glass\)|fitRule|1 \/ 0|private:/);
      assert.ok(await replay.evaluate((data) => stream.receive(data), snapshot));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, tick);
      for (const width of [1920, 1280]) {
        const results = [];
        for (const page of pages) {
          await page.setViewportSize({ width, height: (width * 9) / 16 });
          results.push(
            await page.evaluate((name) => {
              if (!orders.hidden) toggleOrders(true);
              selected = town.crew.find((m) => m.name === name);
              draw();
              toggleOrders(true);
              const line = Array.from(orders.querySelectorAll("dd")).find((el) =>
                el.textContent.startsWith("Fit rule"),
              );
              if (line) {
                line.scrollIntoView({ block: "nearest" });
                const box = line.getBoundingClientRect(),
                  section = orders.querySelector("section").getBoundingClientRect();
                const range = document.createRange();
                range.selectNodeContents(line);
                if (
                  range.getClientRects().length !== 1 ||
                  line.scrollWidth > line.clientWidth + 1 ||
                  box.top < section.top - 1 ||
                  box.bottom > section.bottom + 1
                )
                  throw Error("Fitting line clipped: " + line.textContent);
              }
              const box = orders.getBoundingClientRect(),
                follow = get("follow").getBoundingClientRect();
              if (
                box.left < 0 ||
                box.top < 0 ||
                box.right > innerWidth ||
                box.bottom > follow.top ||
                getComputedStyle(get("follow")).getPropertyValue("--alpha").trim() * 1 !== 0.35
              )
                throw Error("Inventory bounds or wash");
              const text =
                document.body.innerText +
                Array.from(
                  document.querySelectorAll("[title],[aria-label]"),
                  (e) => e.title + e.getAttribute("aria-label"),
                ).join(" ");
              if (/banked\(glass\)|1 \/ 0|private:|~\d+/.test(text)) throw Error("Private data");
              return {
                line: line?.textContent ?? "",
                inventory: orders.innerText,
                action: selected.action,
              };
            }, name),
          );
        }
        assert.deepEqual(results[0], results[1]);
        assert.equal(results[0].line, before || !decision ? "" : "Fit rule · " + decision);
        if (stage === "default") assert.doesNotMatch(results[0].inventory, /Plan/);
        if (stage === "held")
          assert.equal(results[0].action, before ? "Setting glass" : "Calling the hawk back");
        if (stage === "accepted") assert.equal(results[0].action, "Setting glass");
        assert.equal(owner.snapshot(), snapshot);
        console.log(stage, width, results[0].line, results[0].action);
        await live.screenshot({
          path:
            (before ? "captures/fitting-before/" : "orchard/dist/") +
            "fit-" +
            stage +
            "-" +
            width +
            ".jpg",
          quality: 94,
        });
      }
    }
    await Promise.all(pages.map((page) => page.close()));
    assert.deepEqual(errors, []);
  } finally {
    const closed = once(display.server, "close");
    display.close();
    await closed;
    owner.stop();
  }
}
async function run() {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "fit-"));
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const folder = path.join(dir, "Idlin");
    if (before) fs.cpSync("captures/fitting-before", folder, { recursive: true });
    else portable(folder);
    await compare(browser, folder);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

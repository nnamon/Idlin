// Count names on the rendered band at every schedule sample. Photograph
// the two minute-long windows separately from the live/replay comparisons.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");
const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));

async function open(browser, source, size, width) {
  const root = path.resolve(source, "orchard");
  const crew = names.slice(0, size);
  const r = require(path.join(root, "runtime.cjs"));
  const initial = r.valley(crew, true);
  initial.voyage = true;
  r.stepTown(initial);
  const page = await browser.newPage({
    viewport: { width, height: (width * 9) / 16 },
    reducedMotion: "reduce",
  });
  await page.addInitScript(
    (data) => {
      window.orchardStream = data;
    },
    {
      initial: r.packWorld(initial, true),
      names: crew,
      arrivals: [],
    },
  );
  await page.route("**/*", (route) =>
    route.fulfill({
      path: path.join(root, new URL(route.request().url()).pathname),
    }),
  );
  await page.goto("http://orchard.test/index.html?voyage");
  await page.waitForFunction(() => window.built);
  await page.evaluate(async () => {
    playing = false;
    cancelAnimationFrame(request);
    await document.fonts.ready;
    window.control = valley(streamNames, true);
    control.voyage = true;
  });
  return page;
}

async function sample(tick) {
  while (control.tick < tick) stepVoyage(control);
  if (tick > 1 && !stream.receive(packWorld(control, true))) throw Error("Frame " + tick);
  const rows = [...get("crew-band").children].slice(2);
  const labels = rows.map((row) => {
    const name = row.querySelector("strong");
    if (!name.getBoundingClientRect().width) return "";
    if (row.scrollWidth > row.clientWidth + 1) throw Error("Overflow at " + tick);
    return name.innerText;
  });
  const plates = [...get("locators").querySelectorAll("[data-key]:not([hidden])")].map(
    (m) => m.dataset.key,
  );
  const events = town.highlights ?? [];
  for (const e of events) {
    if (!labels.includes(e.name) || !plates.includes(e.name))
      throw Error("Missing " + e.name + " at " + tick);
  }
  return { tick, labels, plates, events };
}

async function coverage(browser, source, width) {
  const page = await open(browser, source, 64, width);
  const records = [];
  const key = source === "." ? "quiet" : "baseline";
  const band = page.locator("#crew-band");
  const shots = [];
  for (let tick = 1; tick <= 4647; tick++) {
    if (tick !== 1 && tick % 10 && ![1666, 1997, 4647].includes(tick)) continue;
    const row = await page.evaluate(sample, tick);
    records.push(row);
    if (source === "." && [910, 1210, 1550, 4170, 4550].includes(tick))
      await page.screenshot({ path: "orchard/dist/quiet-seat-" + tick + "-" + width + ".png" });
    if (
      source === "." &&
      ((tick >= 900 && tick < 1500) || (tick >= 1700 && tick < 2300)) &&
      tick % 10 === 0
    ) {
      shots.push((await band.screenshot()).toString("base64"));
      if (shots.length === 60) {
        const data = await page.evaluate(async (frames) => {
          const c = document.createElement("canvas");
          const ink = c.getContext("2d");
          for (const [i, frame] of frames.entries()) {
            const im = new Image();
            im.src = "data:image/png;base64," + frame;
            await im.decode();
            if (!i) {
              c.width = im.width * 4;
              c.height = im.height * 15;
            }
            ink.drawImage(im, (i % 4) * im.width, Math.floor(i / 4) * im.height);
          }
          return c.toDataURL().split(",")[1];
        }, shots);
        fs.writeFileSync(
          "orchard/dist/quiet-" + (tick - 590) + "-" + width + ".png",
          Buffer.from(data, "base64"),
        );
        shots.length = 0;
      }
    }
  }
  fs.writeFileSync("orchard/dist/" + key + "-" + width + ".json", JSON.stringify(records));
  console.log(key, width, new Set(records.flatMap((e) => e.labels).filter(Boolean)).size, "names");
  await page.close();
  return records.map((e) => e.labels);
}

// Exercise the same band across two sieges. Skip the intervening frames
// to leave the old shield count visible right up to the roster change.
async function growth(browser) {
  const page = await open(browser, ".", 20, 1280);
  await page.evaluate(() => {
    while (control.expedition?.tick !== 2450 && control.tick < 6000) stepVoyage(control);
    stream.receive(packWorld(control, true));
    const old = get("locators").firstElementChild;
    if (old.hidden || !old.textContent.includes("Shield")) throw Error("No shield control");
    const arrival = "Demo21";
    while (control.crew.length === 20 && control.tick < 7000) stepVoyage(control, [arrival]);
    while (control.expedition?.tick !== 2450 && control.tick < 25000) stepVoyage(control);
    if (control.crew.length !== 21 || control.expedition?.tick !== 2450)
      throw Error("Missed next siege");
    stream.arrivals.push(arrival);
    costumes.set(arrival, control.crew.at(-1).look.face);
    stream.receive(packWorld(control, true));
    const groups = [...get("locators").querySelectorAll(".group:not([hidden])")];
    const field = town.expedition;
    const count = field.crew.filter((m) => tendingWard(m, field.tick)).length;
    if (!old.hidden || old.isConnected || !groups.some((g) => g.innerText === count + " tending"))
      throw Error("Stale shield grouping after admission");
  });
  await page.close();
}

async function calls(browser, width) {
  for (const fresh of [false, true]) {
    const page = await open(browser, ".", 64, width);
    await page.evaluate((fresh) => {
      while (control.tick < 60) {
        stepVoyage(control);
        if (control.tick === 2) orchardRules.spotlight.call(control, "Demo64");
        if (control.tick === 24) orchardRules.spotlight.call(control, "Demo63");
        if (control.tick < 2 || (fresh && control.tick < 60)) continue;
        if (!stream.receive(packWorld(control, true))) throw Error("Call frame " + control.tick);
        const rows = [...get("crew-band").children].slice(2).map((row) => row.dataset.key);
        if (rows[0] !== "Demo64" || (control.tick >= 24 && rows[2] !== "Demo63"))
          throw Error("Call moved at " + control.tick + " " + rows);
      }
    }, fresh);
    const file = "orchard/dist/quiet-calls-" + width + ".png";
    const shot = await page.locator("#crew-band").screenshot();
    if (fresh) assert.ok(shot.equals(fs.readFileSync(file)), "Call replay mismatch");
    else fs.writeFileSync(file, shot);
    await page.close();
  }
}

async function run() {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    for (const width of [1280, 1920]) await calls(browser, width);
    if (process.argv.includes("--calls")) return;
    await growth(browser);
    if (process.argv.includes("--growth")) return;
    for (const source of ["captures/spotlight-main", "."]) {
      const a = await coverage(browser, source, 1280);
      const b = await coverage(browser, source, 1920);
      assert.deepEqual(a, b);
    }
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

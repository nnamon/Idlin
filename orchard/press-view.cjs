const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { createHash } = require("node:crypto");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");
const { withBroadcast } = require("./lift-view.cjs");

const before = process.argv.includes("--before");
const mere = process.argv.includes("--mere");
const reference = mere ? "captures/mere-before" : "captures/winter-band-before";
// First press arrival and last loaded departure in each crew's first winter.
const studies = [
  [1, 5745, 6720],
  [3, 5111, 5704],
  [5, 6057, 6086],
  ["five-long", 5245, 5272],
  [6, 5636, 6241],
  [10, 7092, 7411],
  [15, 5793, 6114],
  [20, 5742, 5904],
  ["long", 5779, 5929],
];

// Approach, hunt, first load, last landing frame, boarding. The smaller
// crews reach the press without sending an otter party.
const mereStudies = [
  [20, [329, 2640, 4880, 5742, 8666, 8674, 8743, 8765, 9210, 9211, 11927]],
  ["long", [5742, 8519, 8527, 8587, 8743, 9081, 9082]],
  [6, [9177]],
  [10, [10994]],
];

async function inspect(mere) {
  if (mere) {
    playing = false;
    cancelAnimationFrame(request);
    elapsed = 99.99;
  }
  draw();
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  if (get("crew-band") || get("locators").querySelector("span:not([hidden])"))
    throw Error("Unexpected roster or locator");
  if (new Set(visible.map((u) => u.member.name)).size !== town.crew.length)
    throw Error("Missing citizen");
  if (selected && get("name").textContent !== citizenLabel(selected.name)) throw Error("Wrong pin");
  const workers = [];
  for (const { member } of visible) {
    if (member.role > 1 && member.role !== 6) continue;
    workers.push([
      member.name,
      member.role,
      member.load,
      member.direction,
      member.hold,
      member.progress,
    ]);
  }
  return { workers, selected: selected?.name, journey: town.journeys, phase: town.phase };
}
async function compare(browser, folder, [crew, arrival, departure]) {
  const names = require(path.join(folder, "orchard", "crew.cjs"))
    .readCrew()
    .names.slice(0, crew === "five-long" ? 0 : Number(crew) || 15);
  if (crew === 20) names.push("A", "B", "C", "D", "E16".padEnd(25, "e"));
  if (crew === "long" || crew === "five-long")
    names.push(...Array.from("ABCDW", (c) => c.repeat(25)));
  const file = path.join(folder, "press-" + crew + ".json");
  const ticks = mere ? arrival : [arrival - 25, arrival, departure];
  if (!mere && crew === 20) ticks.push(5748, 6048, 6049, 8743);
  if (!mere && crew === "long") ticks.push(5742, 5815);
  await withBroadcast(browser, folder, names, file, async ({ owner, pages, advance }) => {
    const [live, replay] = pages;

    for (const tick of ticks.sort((a, b) => a - b)) {
      advance(tick);
      const snapshot = owner.snapshot();
      assert.ok(await replay.evaluate((data) => stream.receive(data), snapshot));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, tick);
      if (crew === 20 && tick === (mere ? 8666 : 5748)) {
        for (const page of pages) {
          await page.click("#find");
          await page.fill("#query", "joshyboy88");
          await page.click("#matches [role=option]");
        }
      }
      for (const width of [1920, 1280]) {
        const results = [];
        for (const page of pages) {
          await page.setViewportSize({ width, height: (width * 9) / 16 });
          results.push(await page.evaluate(inspect, mere));
        }
        assert.deepEqual(results[0], results[1]);
        const { workers, journey, selected, phase } = results[0];
        const id = (mere ? "mere-" : "press-") + crew + "-" + tick + "-" + width;
        const digest = createHash("sha256").update(snapshot).digest("hex");
        const metrics = path.join(reference, id + ".json");
        if (!before)
          assert.ok(fs.existsSync(metrics), id + " reference missing. Run with --before first.");
        const prior = before ? null : JSON.parse(fs.readFileSync(metrics, "utf8"));
        if (mere) {
          assert.equal(journey, tick === 11927 ? 5 : tick === 5742 ? 1 : tick < 5742 ? 0 : 3, id);
          if (journey === 3) {
            if (crew === 20) assert.equal(selected, "joshyboy88");
            if ([8765, 8587, 9177, 10994].includes(tick))
              assert.ok(
                workers.some(([, role, load, direction]) => role === 0 && load && direction === -1),
                id,
              );
            assert.equal(phase, [9211, 9082].includes(tick) ? "boarding" : "landing");
          }
        } else {
          assert.equal(phase, tick === 6049 ? "boarding" : "landing");
          assert.equal(journey, tick === 8743 ? 3 : 1);
          if (tick === arrival || tick === 8743)
            assert.ok(
              workers.some(
                ([, role, , direction, hold]) => role === 0 && direction === 1 && hold === 22,
              ),
              id + " pickup",
            );
          if (tick === departure)
            assert.ok(
              workers.some(([, role, load, direction]) => role === 0 && load && direction === -1),
              id + " return",
            );
          if (tick === 5748) assert.equal(selected, "joshyboy88");
          if (tick === 5815)
            assert.ok(
              workers.some(([name, role, load]) => name === "Ravenclaw_Rae" && role === 6 && load),
            );
        }
        assert.equal(owner.snapshot(), snapshot);
        if (before) fs.writeFileSync(metrics, JSON.stringify({ digest }));
        else assert.equal(digest, prior.digest, id);
        await live.screenshot({
          path: path.join(before ? reference : "orchard/dist", id + ".jpg"),
          quality: 95,
        });
      }
    }
  });
}
async function run() {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "press-"));
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const folder = path.join(dir, "Idlin");
    if (before) fs.cpSync(reference, folder, { recursive: true });
    else portable(folder);
    for (const study of (mere ? mereStudies : studies).slice().reverse())
      await compare(browser, folder, study);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

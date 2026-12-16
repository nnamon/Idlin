const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { createHash } = require("node:crypto");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");
const { withBroadcast } = require("./lift-view.cjs");

const before = process.argv.includes("--before");
const reference = "captures/winter-band-before";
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

async function inspect() {
  draw();
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const band = get("crew-band"),
    layer = get("locators"),
    card = get("follow");
  const rect = (e) => e.getBoundingClientRect(),
    frame = rect(layer),
    scale = frame.width / 1920;
  const overlaps = (a, b) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const rows = [...band.children],
    boxes = rows.map(rect);
  const blocked = (box) => boxes.some((row) => overlaps(box, row));
  const conflicts = [];
  const labels = rows.map((row, index) => {
    const [seat, name, job] = row.children;
    if (
      name.textContent !== citizenLabel(town.crew[index].name) ||
      Number(seat.textContent) !== index + 1
    )
      throw Error("Seat " + index);
    for (const node of [name, job])
      if (node.scrollWidth > node.clientWidth + 1) throw Error("Overflow " + node.textContent);
    return [name.textContent, job.textContent];
  });
  const wash = getComputedStyle(band, "::before");
  const washTop = rect(band).top + parseFloat(wash.top);
  const washRight = rect(band).right - parseFloat(wash.right);
  const workers = [];
  for (const { member, left, base, size } of visible) {
    const half = (member.load ? 24 : 18) * size;
    const bounds = {
      left: frame.left + (left - half) * scale,
      right: frame.left + (left + half) * scale,
      top: frame.top + (base - 73 * size) * scale,
      bottom: frame.top + base * scale,
    };
    if (blocked(bounds)) conflicts.push(member.name);
    if (town.crew.length <= 5 && member.role === 0 && !(bounds.bottom <= washTop))
      throw Error("Press wash " + member.name);
    if (
      town.tick === 5815 &&
      member.name === "Ravenclaw_Rae" &&
      !(bounds.left >= washRight || bounds.bottom <= washTop)
    )
      throw Error("Tow wash " + member.name);
    if (member.role > 1 && member.role !== 6) continue;
    const chip = member === selected ? get("pin") : layer.children[member.index + 1];
    if (chip.hidden || !rect(chip).width || blocked(rect(chip)))
      throw Error("Hidden locator " + member.name);
    workers.push([
      member.name,
      member.role,
      member.load,
      member.direction,
      member.hold,
      member.progress,
    ]);
  }
  if (blocked(rect(card)) || blocked(rect(get("log"))) || blocked(rect(get("pin"))))
    throw Error("HUD overlap");
  if (
    wash.opacity !== "0.35" ||
    getComputedStyle(card).getPropertyValue("--alpha").trim() !== "0.35"
  )
    throw Error("Wash");
  if (labels.length !== town.crew.length || visible.length !== labels.length)
    throw Error("Missing citizen");
  return {
    columns: boxes.slice(0, 5).map((box) => box.left),
    labels,
    workers,
    conflicts,
    top: rect(band).top,
    selected: selected?.name,
    journey: town.journeys,
    phase: town.phase,
  };
}
async function compare(browser, folder, [crew, arrival, departure]) {
  const names = require(path.join(folder, "orchard", "crew.cjs"))
    .readCrew()
    .names.slice(0, crew === "five-long" ? 0 : Number(crew) || 15);
  if (crew === 20) names.push("A", "B", "C", "D", "E16".padEnd(25, "e"));
  if (crew === "long" || crew === "five-long")
    names.push(...Array.from("ABCDW", (c) => c.repeat(25)));
  const file = path.join(folder, "press-" + crew + ".json");
  const ticks = [arrival - 25, arrival, departure];
  if (crew === 20) ticks.push(5748, 6048, 6049, 8743);
  if (crew === "long") ticks.push(5742, 5815);
  await withBroadcast(browser, folder, names, file, async ({ owner, pages, advance }) => {
    const [live, replay] = pages;
    const columns = new Map();
    for (const tick of ticks.sort((a, b) => a - b)) {
      advance(tick);
      const snapshot = owner.snapshot();
      assert.ok(await replay.evaluate((data) => stream.receive(data), snapshot));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, tick);
      if (crew === 20 && tick === 5748) {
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
          results.push(await page.evaluate(inspect));
        }
        assert.deepEqual(results[0], results[1]);
        const { top, conflicts, workers, journey, selected, phase } = results[0];
        const id = "press-" + crew + "-" + tick + "-" + width;
        assert.equal(phase, tick === 6049 ? "boarding" : "landing");
        if (tick === 6048) columns.set(width, results[0].columns);
        if (tick === 6049 && !before) assert.deepEqual(results[0].columns, columns.get(width));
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
        assert.equal(owner.snapshot(), snapshot);
        const digest = createHash("sha256").update(snapshot).digest("hex");
        const metrics = path.join(reference, id + ".json");
        console.log(id, top, conflicts);
        if (before) {
          if (crew === 20 && tick === 5742) assert.ok(conflicts.includes("joshyboy88"));
          fs.writeFileSync(metrics, JSON.stringify({ top, digest }));
        } else {
          assert.deepEqual(conflicts, [], id);
          assert.ok(fs.existsSync(metrics), id + " reference missing. Run with --before first.");
          const prior = JSON.parse(fs.readFileSync(metrics, "utf8"));
          assert.equal(digest, prior.digest);
          assert.ok(
            prior.top - top <= (width === 1920 ? 0 : 3 * Math.ceil(names.length / 5)),
            id + " height",
          );
        }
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
    for (const study of studies.slice().reverse()) await compare(browser, folder, study);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

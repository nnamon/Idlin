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
  if (mere && town.journeys !== 3)
    return {
      top: rect(band).top,
      journey: town.journeys,
      labels: rows.map((row) => row.innerText),
    };
  const blocked = (box) => boxes.some((row) => overlaps(box, row));
  const conflicts = [];
  const range = document.createRange();
  let gap = frame.width,
    westGap = frame.width,
    seatGap = frame.width,
    rowGap = frame.height,
    wrapped = false;
  let clearance = frame.width;
  const targets = [];
  const labels = rows.map((row, index) => {
    const [seat, name, job] = row.children;
    if (
      name.textContent !== citizenLabel(town.crew[index].name) ||
      Number(seat.textContent) !== index + 1
    )
      throw Error("Seat " + index);
    if (
      job.scrollWidth > job.clientWidth + 1 ||
      rect(name).right > rect(job).left ||
      (name.scrollWidth > name.clientWidth + 1 &&
        (getComputedStyle(name).textOverflow !== "ellipsis" ||
          !row.title.startsWith(name.textContent)))
    )
      throw Error("Overflow " + name.textContent);
    if (mere && frame.width === 1280) {
      range.selectNodeContents(seat);
      const numberEnd = range.getBoundingClientRect().right;
      range.selectNodeContents(name);
      const lines = name.getClientRects();
      seatGap = Math.min(seatGap, lines[0].left - numberEnd);
      if (name.textContent.length < 25 && lines.length > 1) conflicts.push(name.textContent);
      if (index >= 5) {
        const previous = getComputedStyle(rows[index - 5], "::after");
        const ruleBottom = boxes[index - 5].bottom - parseFloat(previous.bottom);
        rowGap = Math.min(rowGap, Math.min(rect(seat).top, rect(name).top) - ruleBottom);
      }
    }
    if (index % 5 >= 2 && name.textContent.length > 20) {
      range.selectNodeContents(name);
      if (range.getClientRects().length > 1) wrapped = true;
    }
    if (mere && rows[index + 1] && [0, 2, 3].includes(index % 5)) {
      const rule = getComputedStyle(row, "::after");
      let end = boxes[index].left + parseFloat(rule.left) + parseFloat(rule.width);
      for (const node of row.children) {
        end = Math.max(end, rect(node).right);
      }
      const distance = rect(rows[index + 1].firstElementChild).left - end;
      if (index % 5 === 0) westGap = Math.min(westGap, distance);
      else gap = Math.min(gap, distance);
    }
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
    targets.push(bounds);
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
    if (chip.hidden || !rect(chip).width || (!mere && blocked(rect(chip))))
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
  if (mere) {
    if (!band.classList.contains("mere")) throw Error("Missing Pale Mere layout");
    for (const chip of [...layer.children, get("pin")])
      if (!chip.hidden && rect(chip).width) targets.push(rect(chip));
    // The outer tail sweep and the diving head both stay within 86 units of the den.
    if (town.boar?.otter && !(town.tick - town.boar.fall > 20))
      targets.push({
        left: frame.left + 726 * scale,
        right: frame.left + 898 * scale,
        top: frame.top + 754 * scale,
        bottom: frame.top + 837 * scale,
      });
    const washLeft = rect(band).left + parseFloat(wash.left);
    const washBottom = rect(band).bottom - parseFloat(wash.bottom);
    // Read the two fully transparent stops in the middle of the gradient.
    const stops = [...wash.backgroundImage.matchAll(/rgba\(0, 0, 0, 0\) ([\d.]+)px/g)];
    if (stops.length === 2) {
      const west = washLeft + Number(stops[0][1]),
        east = washLeft + Number(stops[1][1]);
      for (const box of targets) {
        if (blocked(box)) conflicts.push("marker or figure");
        for (const [l, r] of [
          [washLeft, west],
          [east, washRight],
        ]) {
          const distance = Math.max(
            l - box.right,
            box.left - r,
            washTop - box.bottom,
            box.top - washBottom,
          );
          clearance = Math.min(clearance, distance);
        }
      }
    } else clearance = null;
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
    gap,
    westGap,
    seatGap,
    rowGap,
    wrapped,
    clearance,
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
  const ticks = mere ? arrival : [arrival - 25, arrival, departure];
  if (!mere && crew === 20) ticks.push(5748, 6048, 6049, 8743);
  if (!mere && crew === "long") ticks.push(5742, 5815);
  await withBroadcast(browser, folder, names, file, async ({ owner, pages, advance }) => {
    const [live, replay] = pages;
    const columns = new Map();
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
        const { top, conflicts, workers, journey, selected, phase } = results[0];
        const id = (mere ? "mere-" : "press-") + crew + "-" + tick + "-" + width;
        const digest = createHash("sha256").update(snapshot).digest("hex");
        const metrics = path.join(reference, id + ".json");
        if (!before)
          assert.ok(fs.existsSync(metrics), id + " reference missing. Run with --before first.");
        const prior = before ? null : JSON.parse(fs.readFileSync(metrics, "utf8"));
        if (mere) {
          const { gap, clearance, columns: tracks } = results[0];
          assert.equal(journey, tick === 11927 ? 5 : tick === 5742 ? 1 : tick < 5742 ? 0 : 3, id);
          if (journey === 3) {
            const target = width === 1920 ? 20 : 13;
            if (crew === 20 && tick === 8743 && before) assert.ok(gap < target);
            console.log(id, gap.toFixed(2), clearance?.toFixed(2), prior?.top, top, conflicts);
            if (!before) {
              assert.ok(gap >= target, id + " gutter");
              assert.ok(results[0].westGap >= target, id + " west gutter");
              console.log("west", id, results[0].westGap);
              if (width === 1280) {
                const { seatGap, rowGap } = results[0];
                console.log("seat and row", id, seatGap, rowGap);
                assert.ok(seatGap >= 5 && rowGap >= 2, id + " seat or row spacing");
              }
              assert.ok(clearance > 0, id + " wash");
              if (columns.has(width)) assert.deepEqual(tracks, columns.get(width), id);
              columns.set(width, tracks);
            }
            if (crew === 20) assert.equal(selected, "joshyboy88");
            if ([8765, 8587, 9177, 10994].includes(tick))
              assert.ok(
                workers.some(([, role, load, direction]) => role === 0 && load && direction === -1),
                id,
              );
            assert.equal(phase, [9211, 9082].includes(tick) ? "boarding" : "landing");
          } else {
            // Compare the lettering and wash over a fixed background. The full
            // frame below retains the live painted scene.
            const crop = await live.locator("#crew-band").screenshot({
              style: "canvas[aria-label], #locators, #pin { visibility: hidden !important; }",
            });
            const file = path.join(reference, id + "-band.png");
            if (before) fs.writeFileSync(file, crop);
            else assert.ok(crop.equals(fs.readFileSync(file)), id + " band changed");
          }
        } else {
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
          console.log(id, top, conflicts);
          if (before && crew === 20 && tick === 5742) assert.ok(conflicts.includes("joshyboy88"));
        }
        assert.equal(owner.snapshot(), snapshot);
        if (before) fs.writeFileSync(metrics, JSON.stringify({ top, digest }));
        else {
          assert.equal(digest, prior.digest, id);
          if (conflicts) assert.deepEqual(conflicts, [], id);
          const allowance =
            width === 1280
              ? 3 * Math.ceil(names.length / 5)
              : journey === 3 && results[0].wrapped
                ? 19
                : 0;
          assert.ok(prior.top - top <= allowance, id + " height");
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

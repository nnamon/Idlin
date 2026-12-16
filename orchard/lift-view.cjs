const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { once } = require("node:events");

const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

const before = process.argv.includes("--before");
async function compare(browser, folder, count, stocked = false, workshops = false) {
  const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
  const names = load("crew").readCrew().names.slice(0, count);
  if (workshops) names.push("A", "B", "C", "D", "E16".padEnd(25, "e"));
  else if (count === 20)
    names.push(
      "A".repeat(25),
      "B".repeat(25),
      "C".repeat(25),
      "D52".padEnd(25, "d"),
      "W".repeat(25),
    );
  const file = path.join(folder, "trip-" + count + "-" + workshops + "-" + stocked + ".json");

  if (stocked) {
    const runtime = load("runtime");
    const town = runtime.valley(names, true);
    town.voyage = true;
    town.parts = 1;
    runtime.stepVoyage(town);
    fs.writeFileSync(file, runtime.packWorld(town));
  }
  await withBroadcast(browser, folder, names, file, async ({ pages, owner, advance }) => {
    const [live, replay] = pages;
    const forge = "Tending the forge",
      still = "Tending the still";
    const mine = (ticks) =>
      ticks.map((tick) => [
        tick,
        "mine-" + count + "-" + tick,
        0,
        0,
        "Waiting for fuel and fittings",
        count === 20 ? "dunkmaster3000" : "OatmilkOtis",
      ]);
    const stages = workshops
      ? [
          [120, "iron-empty", 0, 0, "Waiting for 2 iron", names[19], forge],
          [121, "oil-empty", 0, 0, "Waiting for 2 oil", "OatmilkOtis", still],
          ...mine([146, 172, 194, 221, 270, 300, 329, 341, 345]),
          [364, "oil-short", 0, 0, "Waiting for 1 more oil", "OatmilkOtis", still],
          [365, "iron-short", 0, 0, "Waiting for 1 more iron", names[19], forge],
          [378, "oil-batch", 0, 0, "Oil ready", "OatmilkOtis", still],
          [414, "iron-batch", 0, 0, "Iron ready", names[19], forge],
          [420, "both-working", 0, 0, "Forging iron fittings", names[19], "Forging fittings"],
          [1140, "forge-full", 3, 3, "Fittings store full", names[19], forge],
          [1825, "mine-20-1825", 3, 3, "Tending the lock", "dunkmaster3000"],
          [1826, "mine-20-1826", 3, 3, "Boarding", "dunkmaster3000"],
          [1830, "mine-20-1830", 3, 3, "Boarding", "dunkmaster3000"],
          [7044, "mine-20-7044", 2, 2, "Returning", "Ravenclaw_Rae"],
          [10323, "mine-20-10323", 2, 3, "Returning", "moss_and_mud"],
        ]
      : count === 3
        ? [[1195, "boarding", 0, 0, "Refining oil", "goofguy"]]
        : count === 20
          ? [[120, "crowded", 0, 0, "Waiting for fuel and fittings", names[18]]]
          : count === 10
            ? [
                [120, "initial", 0, 0, "Waiting for fuel and fittings", "tinytoaster"],
                [172, "mine-10-172", 0, 0, "Waiting for fuel and fittings", "tinytoaster"],
                [6594, "handover", 3, 0, "Waiting for fittings", "quietkoala"],
                [6595, "still-full", 3, 0, "Fuel store full", "xXxKittyKatxXx", still],
              ]
            : stocked
              ? [[120, "fuel", 0, 1, "Waiting for fuel"]]
              : count === 6
                ? [
                    [120, "other", 0, 0, "Waiting for fuel and fittings"],
                    [121, "oil-small", 0, 0, "Waiting for oil", "moss_and_mud", still],
                    [122, "iron-small", 0, 0, "Waiting for iron", "joshyboy88", forge],
                    [329, "oil-delivery", 0, 0, "Oil ready", "moss_and_mud", still],
                    [426, "ready", 1, 1, "Fuel and fittings ready"],
                    [427, "spent", 0, 0, "Priming the lift"],
                  ]
                : [
                    [120, "empty", 0, 0, "Waiting for fuel and fittings"],
                    ...mine([147, 172, 183, 194, 221, 270, 292]),
                    [420, "working", 0, 0, "Waiting for fuel and fittings"],
                    [462, "fittings", 1, 0, "Waiting for fittings"],
                    [476, "prime", 0, 0, "Priming the lift"],
                    [678, "open", 0, 0, "Tending the lock"],
                    [1805, "mine-15-1805", 3, 3, "Tending the lock", "OatmilkOtis"],
                    [1806, "mine-15-1806", 3, 3, "Boarding", "OatmilkOtis"],
                    [1830, "mine-15-1830", 3, 3, "Aboard"],
                  ];
    const landingColumns = new Map();
    const usual = count === 6 ? "Ravenclaw_Rae" : "OatmilkOtis";
    for (const [tick, stage, fuel, parts, label, name = usual, workshop] of stages) {
      advance(tick);
      const snapshot = owner.snapshot();
      assert.ok(await replay.evaluate((data) => stream.receive(data), snapshot));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, tick);
      for (const page of pages) {
        if (await page.evaluate((n) => selected?.name === n, name)) continue;
        await page.click("#find");
        await page.fill("#query", name);
        await page.click("#matches [role=option]");
      }
      for (const width of [1920, 1280]) {
        const results = [];
        for (const page of pages) {
          await page.setViewportSize({ width, height: (width * 9) / 16 });
          results.push(
            await page.evaluate(async (name) => {
              draw();
              await new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              );
              if (selected?.name !== name) throw Error("Lost worker");
              const card = get("follow"),
                line = get("activity"),
                band = get("crew-band"),
                job = band.querySelector("li.tracked span");
              const rect = (e) => e.getBoundingClientRect(),
                inside = (a, b) =>
                  a.left >= b.left - 1 &&
                  a.right <= b.right + 1 &&
                  a.top >= b.top - 1 &&
                  a.bottom <= b.bottom + 1;
              const boxes = [card, ...band.children, get("log"), get("pin")].map(rect);
              for (const [i, a] of boxes.entries()) {
                if (!inside(a, { left: 0, top: 0, right: innerWidth, bottom: innerHeight }))
                  throw Error("Outside viewport " + i);
                for (const b of boxes.slice(i + 1))
                  if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
                    throw Error("Overlapping HUD " + i + " " + boxes.indexOf(b));
              }
              const range = document.createRange();
              range.selectNodeContents(line);
              const lines = range.getClientRects().length;
              if (
                lines > 2 ||
                (innerWidth === 1920 && line.textContent.length < 29 && lines !== 1) ||
                !inside(rect(line), rect(card)) ||
                !inside(rect(job), rect(job.parentElement)) ||
                job.scrollWidth > job.clientWidth + 1 ||
                rect(card).height > rect(get("cameo")).height + 1 ||
                Number(getComputedStyle(card).getPropertyValue("--alpha")) !== 0.35
              )
                throw Error(
                  "Lift layout " +
                    JSON.stringify([lines, rect(card), rect(get("cameo")), rect(job)]),
                );
              if (lines === 2 && line.textContent.includes("1\u00a0more")) {
                range.setStart(line.firstChild, 12);
                range.setEnd(line.firstChild, line.textContent.length);
                if (range.getClientRects().length !== 1) throw Error("Split batch");
              }
              if (
                lines === 2 &&
                line.textContent.endsWith("and fittings") &&
                line.textContent.includes("\u00a0")
              ) {
                range.setStart(line.firstChild, 0);
                range.setEnd(line.firstChild, 16);
                if (range.getClientRects().length !== 1) throw Error("Split fuel phrase");
                range.setStart(line.firstChild, 17);
                range.setEnd(line.firstChild, line.textContent.length);
                if (range.getClientRects().length !== 1) throw Error("Split fittings phrase");
              }
              const rows = Array.from(band.children, (row) => {
                const task = row.querySelector("span"),
                  who = row.querySelector("strong");
                range.selectNodeContents(task);
                if (
                  !inside(rect(task), rect(row)) ||
                  task.scrollWidth > task.clientWidth + 1 ||
                  who.scrollWidth > who.clientWidth + 1
                )
                  throw Error("Overflow " + row.textContent);
                return [who.textContent, task.textContent, range.getClientRects().length];
              });
              if (
                visible.length !== town.crew.length ||
                rows.length !== town.crew.length ||
                town.crew.some(
                  (m) =>
                    !visible.some((u) => u.member === m) ||
                    rows[m.index][0] !== citizenLabel(m.name),
                )
              )
                throw Error("Missing crew");
              const layer = rect(get("locators"));
              const scale = layer.width / 1920;
              const obscured = [];
              const entries = Array.from(band.children, rect);
              const intersects = (a) =>
                entries.some(
                  (b) =>
                    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
                );
              for (const { left, base, size, member } of visible) {
                const half = 18 * size;
                if (
                  intersects({
                    left: layer.left + (left - half) * scale,
                    right: layer.left + (left + half) * scale,
                    top: layer.top + (base - 73 * size) * scale,
                    bottom: layer.top + base * scale,
                  })
                )
                  obscured.push(member.name);
                if (member.role === 1 && member !== selected) {
                  const chip = get("locators").children[member.index + 1];
                  if (chip.hidden || !rect(chip).width || intersects(rect(chip)))
                    throw Error("Hidden carrier chip " + member.name);
                }
              }
              return {
                obscured,
                mineStops: visible
                  .filter(
                    ({ member }) => member.role === 1 && member.direction === 1 && member.hold > 0,
                  )
                  .map(({ member }) => member.name),
                rows,
                top: rect(band).top,
                lowest: Math.max(...visible.map((u) => u.base)),
                wash: getComputedStyle(band, "::before").opacity,
                log: get("job").textContent,
                action: line.textContent.replaceAll("\u00a0", " "),
                job: job.textContent,
                lines,
                fuel: town.fuel,
                parts: town.parts,
                raw: selected.action,
                role: selected.role,
                open: town.open,
                phase: town.phase,
                columns: entries.slice(0, 5).map((box) => box.left),
                cost: get("cost").textContent,
              };
            }, name),
          );
        }
        assert.deepEqual(results[0], results[1]);
        const value = results[0];
        assert.deepEqual([value.fuel, value.parts], [fuel, parts]);
        const expected =
          stage === "ready"
            ? "Fuel and fitting ready"
            : stage === "boarding"
              ? "Refining oil into fuel"
              : label;
        const tasks = Object.fromEntries(value.rows);
        assert.ok(
          value.rows.every(([, , n]) => n >= 1 && n <= (width === 1920 ? 1 : 2)),
          stage + " task wrap",
        );
        if (stage === "mine-20-329") assert.deepEqual(value.mineStops, ["B"]);
        if (stage === "mine-15-183") assert.deepEqual(value.mineStops, ["tinytoaster"]);
        if (stage === "mine-20-7044") assert.deepEqual(value.mineStops, ["OatmilkOtis"]);
        if (stage === "mine-20-10323") assert.deepEqual(value.mineStops, ["Ravenclaw_Rae"]);
        if (tick === 1805 || tick === 1825) {
          assert.equal(value.phase, "landing");
          landingColumns.set(width, value.columns);
        }
        if (tick === 1806 || tick === 1826 || tick === 1830) {
          assert.equal(value.phase, "boarding");
          if (!before) assert.deepEqual(value.columns, landingColumns.get(width));
        }
        const bandTop = (value.top * 1920) / width;
        // The workshops and lift are above the lock gates, which end at y=650.
        assert.ok(bandTop > 650, stage + " lock clearance");
        if (!before || !stage.startsWith("mine-"))
          assert.deepEqual(value.obscured, [], stage + " " + width + " band clearance");
        const digest = require("node:crypto").createHash("sha256").update(snapshot).digest("hex");
        const metrics = "captures/mine-before/" + stage + "-" + width + ".json";
        if (before)
          fs.writeFileSync(
            metrics,
            JSON.stringify({
              top: value.top,
              snapshot: digest,
            }),
          );
        else if (fs.existsSync(metrics)) {
          const prior = JSON.parse(fs.readFileSync(metrics, "utf8"));
          assert.ok(
            prior.top - value.top <= (width === 1920 ? 0 : 3 * Math.ceil(count / 5)),
            stage + " band growth",
          );
          assert.equal(digest, prior.snapshot);
        }

        assert.equal(value.wash, "0.35");
        if (["empty", "other", "initial", "crowded", "fuel"].includes(stage))
          assert.equal(value.log, expected);
        if (stage === "working") {
          assert.equal(tasks.LuckyLuka_, "Forging iron fittings");
          assert.equal(tasks.joshyboy88, "Refining oil into fuel");
        }
        if (stage === "handover") {
          assert.equal(tasks.tinytoaster, "Waiting for the lift");
          assert.equal(tasks.xXxKittyKatxXx, "Fuel store full");
        }
        if (stage === "boarding")
          assert.ok(
            !value.rows.some(([, task]) =>
              [
                "Waiting for fuel",
                "Waiting for fittings",
                "Waiting for fuel and fittings",
                "Waiting for parts",
              ].includes(task),
            ),
          );

        if (workshop) {
          assert.equal(value.role, workshop === still ? 2 : 3);
          assert.equal(value.raw, workshop);
        } else {
          if (stage !== "boarding") assert.equal(value.role, 4);
          assert.equal(
            value.raw,
            label.startsWith("Waiting") || stage === "ready" ? "Waiting for parts" : label,
          );
        }
        if (stage === "both-working") assert.equal(tasks.OatmilkOtis, "Refining oil into fuel");
        assert.equal(value.action, expected);
        if (!value.open && value.phase !== "boarding")
          assert.equal(
            value.cost,
            fuel + " fuel · " + parts + (parts === 1 ? " fitting" : " fittings"),
          );
        assert.equal(value.job, expected);
        assert.equal(owner.snapshot(), snapshot);
        console.log(
          stage,
          width,
          value.lines,
          value.action,
          value.cost,
          value.log,
          value.top,
          value.lowest,
          value.rows.map(([, task, n]) => n + ":" + task).join("|"),
        );
        for (const id of ["crew-band", "follow"])
          await live.locator("#" + id).screenshot({
            path:
              (before ? "captures/mine-before/" : "orchard/dist/") +
              "lift-" +
              stage +
              "-" +
              id +
              (width === 1920 ? "" : "-1280") +
              ".png",
          });
        await live.waitForFunction(() => get("save-status").hidden);
        await live.screenshot({
          path:
            (before ? "captures/mine-before/" : "orchard/dist/") +
            "lift-" +
            stage +
            "-" +
            width +
            ".jpg",
          quality: 94,
        });
      }
    }
    if (count === 15 && !stocked) {
      const name = usual;
      const index = await replay.evaluate(() => selected.index);
      await replay.keyboard.press("Escape");
      assert.ok(await replay.evaluate(() => !selected));
      for (let i = 0; i <= index; i++) await replay.keyboard.press("f");
      assert.equal(await replay.evaluate(() => selected.name), name);
      await replay.keyboard.press("Escape");
      const [x, y] = await replay.evaluate((name) => {
        const unit = visible.find((u) => u.member.name === name);
        const box = canvas.getBoundingClientRect();
        return [
          box.left + (unit.left * box.width) / 1920,
          box.top + ((unit.base - 25) * box.height) / 1080,
        ];
      }, name);
      await replay.mouse.click(x, y);
      assert.equal(await replay.evaluate(() => selected?.name), name);
      for (const key of ["o", "i", "cameo"]) {
        if (key === "cameo") await replay.click("#cameo");
        else await replay.keyboard.press(key);
        assert.ok(
          await replay.evaluate(() => !orders.hidden && orders.classList.contains("inventory")),
        );
        await replay.keyboard.press("Escape");
      }
      await replay.reload();
      await replay.waitForFunction(() => window.built);
      assert.equal(await replay.evaluate(() => selected?.name), name);
      assert.equal(
        (await replay.textContent("#activity")).replaceAll("\u00a0", " "),
        "Waiting for fuel and fittings",
      );
      if (!before)
        await replay.evaluate(() => {
          for (const action of [
            "Winching the ferry",
            "Tending the lock",
            "Saving for departure",
            "Priming the lift",
          ]) {
            if (workerActivity(town, { ...selected, action }) !== action)
              throw Error("Masked " + action);
          }
        });
    }
  });
}

async function withBroadcast(browser, folder, names, file, inspect) {
  const count = names.length;
  const owner = require(path.join(folder, "orchard", "clock.cjs")).openVoyage(names, file);
  let clock = 1;
  const advance = (to) => {
    while (clock < to) {
      owner.step();
      clock++;
    }
  };

  const initial = owner.snapshot();
  const errors = [];
  const display = require(path.join(folder, "orchard", "broadcast.cjs")).broadcast(
    owner,
    true,
    (e) => errors.push(e.message),
  );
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
        await page.waitForFunction((n) => window.built && visible.length === n, count);

        return page;
      }),
    );
    await inspect({ pages, owner, advance });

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
  const dir = fs.mkdtempSync(path.join(tmpdir(), "lift-"));
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const folder = path.join(dir, "Idlin");
    if (before) fs.cpSync("captures/mine-before", folder, { recursive: true });
    else portable(folder);
    await compare(browser, folder, 20, false, true);
    for (const count of [20, 3, 10, 15]) await compare(browser, folder, count);
    await compare(browser, folder, 6);
    await compare(browser, folder, 15, true);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
module.exports = { withBroadcast };
if (require.main === module)
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });

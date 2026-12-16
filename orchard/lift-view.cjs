const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { once } = require("node:events");

const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

const before = process.argv.includes("--before");
async function compare(browser, folder, count, stocked = false) {
  const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
  const names = load("crew").readCrew().names.slice(0, count);
  const file = path.join(folder, "trip-" + count + "-" + stocked + ".json");

  if (stocked) {
    const runtime = load("runtime");
    const town = runtime.valley(names, true);
    town.voyage = true;
    town.parts = 1;
    runtime.stepVoyage(town);
    fs.writeFileSync(file, runtime.packWorld(town));
  }
  const owner = load("clock").openVoyage(names, file);
  let clock = 1;
  const advance = (to) => {
    while (clock < to) {
      owner.step();
      clock++;
    }
  };

  const initial = owner.snapshot();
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
        await page.waitForFunction((n) => window.built && visible.length === n, count);

        return page;
      }),
    );
    const [live, replay] = pages;

    const stages = stocked
      ? [[120, "fuel", 0, 1, "Waiting for fuel"]]
      : count === 6
        ? [
            [120, "other", 0, 0, "Waiting for fuel and fittings"],
            [426, "ready", 1, 1, "Fuel and fittings ready"],
            [427, "spent", 0, 0, "Priming the lift"],
          ]
        : [
            [120, "empty", 0, 0, "Waiting for fuel and fittings"],
            [420, "working", 0, 0, "Waiting for fuel and fittings"],
            [462, "fittings", 1, 0, "Waiting for fittings"],
            [476, "prime", 0, 0, "Priming the lift"],
            [678, "open", 0, 0, "Tending the lock"],
          ];
    const name = count === 6 ? "Ravenclaw_Rae" : "OatmilkOtis";
    for (const page of pages) {
      await page.click("#find");
      await page.fill("#query", name);
      await page.click("#matches [role=option]");
    }
    for (const [tick, stage, fuel, parts, label] of stages) {
      advance(tick);
      const snapshot = owner.snapshot();
      assert.ok(await replay.evaluate((data) => stream.receive(data), snapshot));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, tick);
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
              if (selected?.name !== name || selected.role !== 4) throw Error("Lost lift worker");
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
              const boxes = [card, band, get("log"), get("pin")].map(rect);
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
              return {
                action: line.textContent,
                job: job.textContent,
                lines,
                fuel: town.fuel,
                parts: town.parts,
                raw: selected.action,
                cost: get("cost").textContent,
              };
            }, name),
          );
        }
        assert.deepEqual(results[0], results[1]);
        const value = results[0];
        assert.deepEqual([value.fuel, value.parts], [fuel, parts]);
        const expected = before && value.raw === "Waiting for parts" ? value.raw : label;
        assert.equal(
          value.raw,
          label.startsWith("Waiting") || stage === "ready" ? "Waiting for parts" : label,
        );
        assert.equal(value.action, expected);
        if (stage !== "open")
          assert.equal(
            value.cost,
            fuel + " fuel · " + parts + (parts === 1 ? " fitting" : " fittings"),
          );
        assert.equal(value.job, expected);
        assert.equal(owner.snapshot(), snapshot);
        console.log(stage, width, value.lines, value.action, value.cost);
        await live.screenshot({
          path:
            (before ? "captures/lift-before/" : "orchard/dist/") +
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
        await replay.textContent("#activity"),
        before ? "Waiting for parts" : "Waiting for fuel and fittings",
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
    if (before) fs.cpSync("captures/lift-before", folder, { recursive: true });
    else portable(folder);
    await compare(browser, folder, 15);
    await compare(browser, folder, 6);
    await compare(browser, folder, 15, true);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

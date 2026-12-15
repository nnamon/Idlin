const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

const crowded = process.argv.includes("--twenty");
chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return url.origin === "http://orchard.test"
        ? route.fulfill({ path: path.join(__dirname, url.pathname) })
        : route.abort();
    });
    if (crowded) {
      const names = require("./crew.cjs")
        .readCrew()
        .names.concat(["AshRiver", "BirchBark", "Cedar_9", "Dovetail", "Eider"])
        .sort();
      const owner = require("./clock.cjs").localClock(names, null, null, undefined, true);
      await page.addInitScript(
        (initial) => {
          window.orchardStream = initial;
        },
        { names, initial: owner.snapshot(), arrivals: [] },
      );
    }
    await page.goto("http://orchard.test/index.html?voyage");
    await page.waitForFunction(() => window.built);
    await page.keyboard.press("f");
    const measurements = [];
    for (const [start, end] of crowded
      ? [
          [1780, 1880],
          [3880, 4030],
          [4450, 4590],
          [4750, 4890],
        ]
      : [
          [2234, 2334],
          [4370, 4520],
          [4875, 5015],
          [5290, 5430],
        ]) {
      const record = await page.evaluate(
        ([start, end]) => {
          // Simulate the local producer and include the snapshot round trip.
          const producer = stream ? unpackWorld(packWorld(town), stream.names, []) : town;
          while (producer.tick < start) stepVoyage(producer);
          if (stream) stream.receive(packWorld(producer));
          last = elapsed = 0;
          draw();
          const original = window.frame,
            gaps = [],
            costs = [];
          let prior = 0,
            peak = 0,
            worst = 0;
          return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error("Stalled at " + town.tick)), 35000);
            let sent;
            window.frame = (now) => {
              const before = performance.now();
              if (stream) {
                sent ??= now;
                while (now - sent >= 100) {
                  stepVoyage(producer);
                  stream.receive(packWorld(producer));
                  sent += 100;
                }
              }
              original(now);
              if (
                visible.length !== (stream ? 20 : 15) ||
                selected?.name !== (stream ? "AshRiver" : "LuckyLuka_")
              )
                throw Error("Lost a citizen at " + town.tick);
              if (prior) {
                const gap = now - prior;
                if (gap > peak) {
                  peak = gap;
                  worst = town.tick;
                }
                gaps.push(gap);
                costs.push(performance.now() - before);
              }
              prior = now;
              if (town.tick < end) return;
              clearTimeout(timer);
              cancelAnimationFrame(request);
              playing = false;
              window.frame = original;
              function stats(data) {
                data.sort((a, b) => a - b);
                return [0.5, 0.95, 1].map((q) => +data[Math.ceil(q * data.length) - 1].toFixed(2));
              }
              resolve({
                start,
                end,
                frames: gaps.length,
                interval: stats(gaps),
                callback: stats(costs),
                over33: gaps.filter((x) => x > 33).length,
                worst,
              });
            };
            playing = true;
            request = requestAnimationFrame(frame);
          });
        },
        [start, end],
      );
      console.log(record);
      assert.ok(record.frames > end - start);
      measurements.push(record);
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      crowded ? "orchard/dist/twenty-pace.json" : "orchard/dist/voyage-pace.json",
      JSON.stringify(measurements, null, 2),
    );
  } finally {
    await browser.close();
  }
});

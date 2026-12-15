const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

const custom = process.argv.includes("--custom");
const crowded = custom || process.argv.includes("--twenty");
const streaming = crowded || process.argv.includes("--founders");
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
    if (streaming) {
      const names = custom
        ? ["AshRiver", ...Array.from({ length: 19 }, (_, i) => "Reed_" + i)].sort()
        : require("./crew.cjs")
            .readCrew()
            .names.concat(crowded ? ["AshRiver", "BirchBark", "Cedar_9", "Dovetail", "Eider"] : [])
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
    await page.evaluate(() => {
      window.profile = {};
      for (const [name, cache] of Object.entries({ crowdFrames, detailFrames })) {
        const count = { hits: 0, misses: 0, evictions: 0, peakBytes: 0 };
        profile[name] = count;
        cache.has = function (key) {
          const hit = Map.prototype.has.call(this, key);
          count[hit ? "hits" : "misses"]++;
          return hit;
        };
        cache.delete = function (key) {
          count.evictions++;
          return Map.prototype.delete.call(this, key);
        };
        cache.set = function (key, frame) {
          Map.prototype.set.call(this, key, frame);
          count.peakBytes = Math.max(
            count.peakBytes,
            this.size * frame.layer.width * frame.layer.height * 4,
          );
          return this;
        };
      }
    });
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
          for (const count of Object.values(profile))
            count.hits = count.misses = count.evictions = 0;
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
                  const check = start === 4450 && producer.tick === start;
                  const layer = check && outfits.get(circuitControls.field.crew[0])?.layer;
                  stepVoyage(producer);
                  stream.receive(packWorld(producer));
                  if (
                    check &&
                    (!layer || outfits.get(circuitControls.field.crew[0])?.layer !== layer)
                  )
                    throw Error("Lost the followed citizen's Basin outfit across snapshots");
                  sent += 100;
                }
              }
              original(now);
              if (
                visible.length !== (stream ? stream.names.length : 15) ||
                selected?.name !== (stream ? stream.names[0] : "LuckyLuka_")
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
              if (stream && packWorld(town) !== packWorld(producer))
                throw Error("Viewer changed replay at " + town.tick);
              resolve({
                start,
                end,
                frames: gaps.length,
                interval: stats(gaps),
                callback: stats(costs),
                over33: gaps.filter((x) => x > 33).length,
                worst,
                profile,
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
      assert.ok(record.profile.crowdFrames.peakBytes <= 640 * 160 * 128 * 4);
      assert.ok(record.profile.detailFrames.peakBytes <= 56 * 320 * 256 * 4);
      measurements.push(record);
    }
    if (custom) {
      await page.evaluate(() => {
        // Start with an unrelated pose to exercise eviction. A second stroke must reuse every layer.
        const crew = town.crew;
        function stroke() {
          return crew.flatMap((member) => {
            const face = member.look.face;
            const cycle = atlas.frames[face][atlas.modes + 9];
            return cycle.map((pose) => detailedFigure(face, pose, 9, cycle, member.look, false));
          });
        }
        crowdFrames.clear();
        const { look } = crew[0];
        const idle = atlas.frames[look.face][atlas.modes + 4];
        detailedFigure(look.face, idle[0], 4, idle, look, false);
        const first = stroke();
        if (
          first.length !== 640 ||
          crowdFrames.size !== 640 ||
          !stroke().every((frame, i) => frame === first[i])
        )
          throw Error("Lost a pose during the second shield stroke");
      });
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      `orchard/dist/${custom ? "custom" : crowded ? "twenty" : streaming ? "founders" : "voyage"}-pace.json`,
      JSON.stringify(measurements, null, 2),
    );
  } finally {
    await browser.close();
  }
});

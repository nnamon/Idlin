const assert = require("node:assert/strict");
const { checkVoyage, lastTick } = require("./continuous-check.cjs");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

const lead = process.argv.includes("--lead");
const warm = process.argv.includes("--warm");
const continuous = process.argv.includes("--continuous");
const size = Number(process.argv.find((arg) => arg.startsWith("--crew="))?.slice(7) ?? 0);
const custom = size > 0 || continuous || process.argv.includes("--custom");
const equipped = process.argv.includes("--equipped");
const crowded = equipped || custom || process.argv.includes("--twenty");
const boarding = process.argv.includes("--boarding");
if (lead && (!size || warm || boarding || continuous))
  throw Error("Use --lead with --crew alone or --equipped");
if (continuous && (boarding || equipped || size)) throw Error("Use --continuous alone");
if (boarding && !crowded) throw Error("Use --boarding with --twenty, --equipped or --custom");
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
    let sample;
    if (streaming) {
      const names = size
        ? Array.from({ length: size }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"))
        : custom
          ? ["AshRiver", ...Array.from({ length: 19 }, (_, i) => "Reed_" + i)].sort()
          : require("./crew.cjs")
              .readCrew()
              .names.concat(
                crowded ? ["AshRiver", "BirchBark", "Cedar_9", "Dovetail", "Eider"] : [],
              )
              .sort();
      const owner = require("./clock.cjs").localClock(names, null, null, undefined, true);
      const { unpackWorld, packWorld } = require("./runtime.cjs");
      const town = unpackWorld(owner.snapshot(), names);
      if (equipped) {
        // Stress the full outfit path with two real rolled pieces per citizen.
        const loot = require("./loot.ts");
        for (const member of town.crew) {
          const bases = new Set();
          for (let tries = 0; tries < 64 && bases.size < 2; tries++) {
            loot.drop(town, member);
            const piece = member.loot.at(-1);
            if (loot.weaponStyle(piece) || bases.has(piece.item.base)) member.loot.pop();
            else {
              bases.add(piece.item.base);
              piece.state = "worn";
            }
          }
          assert.equal(bases.size, 2);
        }
      }
      if (size) sample = town;
      await page.addInitScript(
        (initial) => {
          window.orchardStream = initial;
        },
        { names, initial: packWorld(town, true), arrivals: [] },
      );
    }
    await page.goto("http://orchard.test/index.html?voyage");
    await page.waitForFunction(() => window.built);
    await page.keyboard.press("f");
    if (warm) {
      const preparation = await page.evaluate(() => {
        const start = performance.now();
        for (const _ of prepareCrew()) {
        }
        return { ms: performance.now() - start, bytes: crowdPixels * 4 };
      });
      console.log("Prepared", preparation);
    }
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
            name === "crowdFrames"
              ? crowdPixels * 4
              : this.size * frame.layer.width * frame.layer.height * 4,
          );
          return this;
        };
      }
    });
    if (boarding) {
      await page.evaluate(() => {
        // Wrap only disjoint operations. All counters belong to this diagnostic page.
        function time(target, key, label) {
          const run = target[key];
          target[key] = function (...args) {
            if (!window.trace?.current) return run.apply(this, args);
            const start = performance.now();
            const result = run.apply(this, args);
            trace.current[label] += performance.now() - start;
            return result;
          };
        }
        time(window, "stepVoyage", "step");
        time(window, "packWorld", "pack");
        time(stream, "receive", "receive");
        time(window, "dressedPose", "pose");
        time(window, "receivePose", "pose");
        time(window, "showLikeness", "portrait");
        time(window, "roadView", "terrain");
        time(Element.prototype, "getBoundingClientRect", "bounds");
      });
    }
    const windows = [];
    if (size) {
      const { stepVoyage } = require("./runtime.cjs");
      const t = sample;
      while (t.tick < 8000 && windows.length < 4) {
        stepVoyage(t);
        if (
          (!windows.length && t.phase === "boarding") ||
          t.expedition?.tick === 1550 ||
          t.expedition?.tick === 2300 ||
          (!t.expedition && t.phase === "travel" && t.travel === 110)
        )
          windows.push([t.tick, t.tick + 80]);
      }
      assert.equal(windows.length, 4);
      if (lead) windows.unshift([1, windows[0][0]]);
    }
    const measurements = [];
    for (const [start, end] of size
      ? windows
      : continuous
        ? [[1, lastTick]]
        : crowded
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
        ([start, end, diagnostic, uninterrupted]) => {
          if (diagnostic) window.trace = { current: null, slowest: null };
          // Keep the producer across samples. Public frames omit its rotation queue.
          if (stream) window.paceOwner ??= unpackWorld(packWorld(town), stream.names, []);
          const producer = stream ? window.paceOwner : town;
          if (uninterrupted && producer.tick !== start) throw Error("Wrong initial tick");
          while (producer.tick < start) stepVoyage(producer);
          if (stream && !uninterrupted) stream.receive(packWorld(producer, true));
          const phases = [];
          function recordPhase() {
            const phase = town.expedition
              ? town.expedition.tick >= wardStart
                ? "siege"
                : "basin"
              : town.phase;
            if (phases.at(-1)?.phase === phase) return;
            phases.push({
              phase,
              start: town.tick,
              frames: 0,
              receipts: 0,
              over50: 0,
              longest: null,
              slowest: null,
            });
          }
          if (uninterrupted) recordPhase();
          last = elapsed = 0;
          draw();
          for (const count of Object.values(profile))
            count.hits = count.misses = count.evictions = 0;
          const original = window.frame,
            gaps = [],
            costs = [];
          let previous, longestEntry, longestFrame, slowestCallback;
          let prior = 0,
            peak = 0,
            worst = 0;
          return new Promise((resolve, reject) => {
            const timer = setTimeout(
              () => reject(Error("Stalled at " + town.tick)),
              35000 + (end - start) * 100,
            );
            let sent;
            const measure = (now) => {
              const entry = performance.now();
              const initialTick = producer.tick;
              if (diagnostic) {
                trace.steps = 0;
                trace.current = {
                  step: 0,
                  pack: 0,
                  receive: 0,
                  pose: 0,
                  portrait: 0,
                  terrain: 0,
                  bounds: 0,
                };
              }
              if (stream) {
                sent ??= now;
                while (now - sent >= 100 && (!uninterrupted || producer.tick < end)) {
                  const check = start === 4450 && producer.tick === start;
                  const layer = check && outfits.get(circuitControls.field.crew[0])?.layer;
                  stepVoyage(producer);
                  if (diagnostic) trace.steps++;
                  const received = stream.receive(packWorld(producer, true));
                  if (uninterrupted) {
                    if (!received || town.tick !== producer.tick)
                      throw Error("Missed receipt at " + producer.tick);
                    recordPhase();
                    phases.at(-1).receipts++;
                  }
                  if (
                    check &&
                    (!layer || outfits.get(circuitControls.field.crew[0])?.layer !== layer)
                  )
                    throw Error("Lost the followed citizen's Basin outfit across snapshots");
                  sent += 100;
                }
              }
              const viewerStart = stream ? performance.now() : entry;
              original(now);
              if (
                visible.length !== (stream ? stream.names.length : 15) ||
                selected?.name !== (stream ? stream.names[0] : "LuckyLuka_")
              )
                throw Error("Lost a citizen at " + town.tick);
              // A catch-up callback can receive several ticks before its first draw.
              const section = phases.at(-1);
              if (section?.frames === 0 && packWorld(town, true) !== packWorld(producer, true))
                throw Error("Replay mismatch after drawing tick " + town.tick);
              const finish = performance.now();
              const cost = finish - entry;
              // A frame timestamp can precede callback entry by several frames.
              // Keep both clocks, including the cost of the preceding callback.
              const current = {
                tick: town.tick,
                steps: producer.tick - initialTick,
                delay: entry - now,
                ownerAndReceipt: viewerStart - entry,
                viewer: finish - viewerStart,
                total: cost,
              };
              if (section) {
                section.frames++;
                if (!section.slowest || cost > section.slowest.total) section.slowest = current;
              }
              if (!slowestCallback || cost > slowestCallback.total) slowestCallback = current;
              if (previous) {
                if (current.tick - previous.sample.tick !== current.steps)
                  throw Error("Tick count mismatch at " + current.tick);
                const span = {
                  frame: now - prior,
                  entry: entry - previous.entry,
                  outside: entry - previous.finish,
                  before: previous.sample,
                  after: current,
                };
                if (section) {
                  if (span.entry > 50) section.over50++;
                  if (!section.longest || span.entry > section.longest.entry)
                    section.longest = span;
                }
                if (!longestEntry || span.entry > longestEntry.entry) longestEntry = span;
                if (!longestFrame || span.frame > longestFrame.frame) longestFrame = span;
              }
              previous = { entry, finish, sample: current };
              if (diagnostic) {
                const sample = trace.current;
                if (prior && now - prior > peak) {
                  trace.beforeGap = trace.previous;
                  trace.afterGap = sample;
                }
                trace.previous = sample;
                trace.current = null;
                sample.other = cost - Object.values(sample).reduce((a, b) => a + b, 0);
                sample.steps = trace.steps;
                sample.total = cost;
                sample.tick = town.tick;
                if (!trace.slowest || cost > trace.slowest.total) trace.slowest = sample;
              }
              if (prior) {
                const gap = now - prior;
                if (gap > peak) {
                  peak = gap;
                  worst = town.tick;
                }
                gaps.push(gap);
                costs.push(cost);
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
              if (stream && packWorld(town, true) !== packWorld(producer, true))
                throw Error("Viewer changed replay at " + town.tick);
              resolve({
                start,
                end,
                frames: gaps.length,
                interval: stats(gaps),
                callback: stats(costs),
                over33: gaps.filter((x) => x > 33).length,
                worst,
                longestFrame,
                longestEntry,
                slowestCallback,
                profile,
                ...(uninterrupted && { phases }),
                ...(diagnostic && {
                  slowest: trace.slowest,
                  beforeGap: trace.beforeGap,
                  afterGap: trace.afterGap,
                }),
              });
            };
            window.frame = (now) => {
              try {
                measure(now);
              } catch (error) {
                clearTimeout(timer);
                cancelAnimationFrame(request);
                playing = false;
                window.frame = original;
                reject(error);
              }
            };
            playing = true;
            request = requestAnimationFrame(frame);
          });
        },
        [start, end, boarding, continuous],
      );
      console.log(record);
      if (continuous) checkVoyage(record);
      assert.equal(record.longestFrame.after.tick, record.worst);
      assert.equal(+record.longestFrame.frame.toFixed(2), record.interval[2]);
      for (const span of [record.longestFrame, record.longestEntry]) {
        assert.ok(span.outside >= 0 && span.entry >= span.outside);
        assert.ok(Math.abs(span.frame + span.after.delay - span.before.delay - span.entry) < 0.01);
        assert.ok(Math.abs(span.before.total + span.outside - span.entry) < 0.01);
        assert.equal(span.after.tick - span.before.tick, span.after.steps);
        for (const sample of [span.before, span.after, record.slowestCallback])
          assert.ok(Math.abs(sample.ownerAndReceipt + sample.viewer - sample.total) < 0.01);
      }
      if (boarding) {
        assert.ok(record.slowest.total > 0 && record.beforeGap.tick >= start);
        assert.equal(record.afterGap.tick, record.worst);
        assert.equal(record.afterGap.tick - record.beforeGap.tick, record.afterGap.steps);
        for (const sample of [record.slowest, record.beforeGap, record.afterGap])
          assert.ok(sample.pose >= 0 && sample.other >= -0.01);
      }
      assert.ok(record.frames > end - start);
      assert.ok(
        record.profile.crowdFrames.peakBytes <=
          (size > 20 ? 256 * 1024 * 1024 : 640 * 160 * 128 * 4),
      );
      assert.ok(record.profile.detailFrames.peakBytes <= 56 * 320 * 256 * 4);
      measurements.push(record);
      if (boarding) break;
    }
    if (custom && !boarding) {
      await page.evaluate(() => {
        // A second stroke must reuse every layer.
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
        const seed = detailedFigure(look.face, idle[0], 4, idle, look, false);
        if (crew.length > 20) {
          // Force one eviction without generating 256 MiB of extra poses.
          // Fill the remaining budget with an accounting offset and then
          // remove it before measuring the complete shield cycle.
          crowdFrames.delete(crowdFrames.keys().next().value);
          crowdFrames.set("oldest", seed);
          const padding = crowdLimit - crowdPixels;
          crowdPixels += padding;
          const second = detailedFigure(look.face, idle[0], 4, idle, look, false);
          crowdPixels -= padding;
          if (
            crowdFrames.size !== 1 ||
            seed.layer.width !== 0 ||
            crowdPixels !== second.layer.width * second.layer.height
          )
            throw Error("Crowd eviction lost track of retained pixels");
        }
        const first = stroke();
        if (
          first.length !== crew.length * 32 ||
          crowdFrames.size < first.length ||
          !stroke().every((frame, i) => frame === first[i])
        )
          throw Error("Lost a pose during the second shield stroke");
      });
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      size
        ? "orchard/dist/population-" + size + (warm ? "-warm" : lead ? "-lead" : "") + "-pace.json"
        : continuous
          ? "orchard/dist/continuous-pace.json"
          : `orchard/dist/${equipped ? "equipped" : custom ? "custom" : crowded ? "twenty" : streaming ? "founders" : "voyage"}-${boarding ? "boarding" : "pace"}.json`,
      JSON.stringify(measurements, null, 2),
    );
  } finally {
    await browser.close();
  }
});

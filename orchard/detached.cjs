const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { openClock, openVoyage } = require("./clock.cjs");
const os = require("node:os");

const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const tick = (snapshot) => JSON.parse(snapshot).town.tick;
async function run(browser, file, voyage = false) {
  let owner = voyage ? openVoyage(names, file) : openClock(names, file);
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    reducedMotion: "reduce",
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === "http://orchard.test"
      ? route.fulfill({ path: path.join(__dirname, url.pathname) })
      : route.abort();
  });
  // Each navigation reads a fresh snapshot before the viewer scripts load.
  let recording;
  await page.route("http://orchard.test/dist/data.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body:
        fs.readFileSync(path.join(__dirname, "dist/data.js"), "utf8") +
        "\nwindow.orchardStream={initial:" +
        JSON.stringify(recording ?? owner.snapshot()) +
        "};",
    }),
  );
  const connect = async (expected = owner.snapshot()) => {
    await page.goto("http://orchard.test/index.html" + (voyage ? "?voyage" : ""));
    await page.waitForFunction(() => window.built);
    assert.ok(await page.evaluate((text) => packWorld(town, true) === text, expected));
  };
  const advance = (target) => {
    for (let i = tick(owner.snapshot()); i < target; i++) owner.step();
    assert.equal(tick(owner.snapshot()), target);
  };
  const deliver = (text) => page.evaluate((value) => window.orchardStream.receive(value), text);
  if (voyage) {
    advance(2279);
    await connect();
    await page.keyboard.press("f");
    advance(2284);
    assert.ok(await deliver(owner.snapshot()));
    const name = "LuckyLuka_";
    assert.equal(await page.evaluate(() => selected === town.expedition.crew[0]), true);
    assert.throws(() => openClock(names, file), /Wrong circuit/);
    assert.equal(owner.chat("stranger", "!recall"), false);
    assert.equal(owner.chat(name, "!gather Pears someone"), false);
    assert.equal(owner.chat(name, "!trail"), false);
    assert.ok(owner.chat(name, "!bow"));
    assert.ok(owner.chat(name, "!gather Barley"));
    assert.ok(owner.chat(name, "!mill"));
    const saved = owner.snapshot();
    owner = openVoyage(names, file);
    assert.ok(owner.snapshot() === saved);
    advance(2290);
    await deliver(owner.snapshot());
    await page.keyboard.press("4");
    await page.keyboard.press("h");
    await page.keyboard.press("Space");
    assert.ok(await page.evaluate((text) => packWorld(town, true) === text, owner.snapshot()));
    await page.mouse.move(960, 540);
    await page.mouse.wheel(0, -100);
    await page.waitForFunction(() => circuitControls.field.zoom === 2);
    advance(2300);
    await deliver(owner.snapshot());
    assert.deepEqual(
      await page.evaluate(() => [
        selected.name,
        selected.site.name,
        selected.style,
        selected.millOrder,
        circuitControls.field.zoom,
      ]),
      [name, "Barley", "Bow", true, 2],
    );
    assert.ok(await page.evaluate((text) => packWorld(town, true) === text, owner.snapshot()));
    await page.goto("about:blank");
    advance(4484);
    await connect();
    assert.ok(
      await page.evaluate(() => selected === town.expedition.crew[0] && visible.length === 15),
    );
    await page.screenshot({ path: "orchard/dist/owner-siege.jpg", quality: 95 });
    assert.equal(await page.evaluate(() => selected.style.toLowerCase()), "bow");
    assert.equal(await page.locator("#name .glyph,#name .life").count(), 0);
    advance(4935);
    assert.ok(openVoyage(names, file).snapshot() === owner.snapshot());
    await deliver(owner.snapshot());
    assert.equal(await page.locator("#name").getAttribute("data-icon"), null);
    assert.equal(await page.locator("#name .glyph").count(), 0);
    await page.keyboard.press("i");
    assert.ok(await page.locator("#orders.inventory").isVisible());
    assert.ok(
      await page.evaluate(
        () =>
          selected === town.crew[0] &&
          town.crew[0].basinStyle === "Bow" &&
          town.lastBasin.stock > 0,
      ),
    );
    assert.equal(await page.evaluate(() => localStorage.getItem(saveKey)), null);
    assert.deepEqual(errors, []);
    console.log(
      "Voyage owner resumed at siege and banked cargo",
      await page.evaluate(() => town.lastBasin.stock),
    );
    await page.close();
    return;
  }
  async function liveSample(combat) {
    await page.evaluate(() => {
      playing = true;
      request = requestAnimationFrame(frame);
      window.samples = [];
      function sample(time) {
        if (!playing) return;
        window.samples.push([time, town.tick, elapsed, !!selected.fighting, visible.length]);
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    const end = tick(owner.snapshot()) + 24;
    try {
      await new Promise((resolve, reject) => {
        const disconnect = owner.attach(async (text) => {
          if (tick(text) >= end) {
            owner.stop();
            disconnect();
            await deliver(text);
            resolve();
          } else await deliver(text);
        }, reject);
        owner.start();
      });
    } finally {
      owner.stop();
    }
    const samples = await page.evaluate(() => {
      playing = false;
      cancelAnimationFrame(request);
      return window.samples;
    });
    assert.ok(samples.length > 24 && samples.every((row) => row[4] === 15));
    assert.equal(
      samples.some((row) => row[3]),
      combat,
    );
    assert.ok(
      samples.some((row, i) => i && row[1] === samples[i - 1][1] && row[2] > samples[i - 1][2]),
    );
    assert.ok(await page.evaluate((text) => packWorld(town, true) === text, owner.snapshot()));
    const intervals = samples
      .slice(1)
      .map((row, i) => row[0] - samples[i][0])
      .sort((a, b) => a - b);
    console.log(
      combat ? "Hunt" : "Transit",
      samples.length,
      "frames, p95",
      intervals[Math.floor(intervals.length * 0.95)],
      "over 33 ms",
      intervals.filter((n) => n > 33).length,
    );
  }
  const state = () =>
    page.evaluate(() => [
      town.tick,
      visible.length,
      selected?.name,
      selected?.role,
      selected?.load,
      selected?.stash,
    ]);
  const name = "LuckyLuka_";
  advance(610);
  const beforeOrder = owner.snapshot();
  await connect();
  const reference = await page.evaluate(() => {
    const other = valley(viewers, true);
    while (other.tick < 610) stepTown(other);
    if (!issueOrder(other, "LuckyLuka_", "trail")) throw Error("Missing order");
    if (!issueOrder(other, "LuckyLuka_", "stay lift_eta > 180")) throw Error("Missing plan");
    return [2471, 3250, 3500].map((t) => {
      while (other.tick < t) stepTown(other);
      return packWorld(other, true);
    });
  });
  await page.keyboard.press("f");
  await page.keyboard.press("t");
  assert.ok(await page.evaluate((text) => packWorld(town, true) === text, owner.snapshot()));
  assert.equal(owner.chat(name, "!trail someone"), false);
  assert.equal(owner.chat("unknown", "!trail"), false);
  assert.equal(owner.chat(name, "!trail"), true);
  assert.ok(owner.chat(name, "!stay lift_eta > 180"));
  owner.step();
  owner.checkpoint();
  const stale = owner.snapshot();
  assert.doesNotMatch(stale, /lift_eta|huntCondition/);
  assert.ok(await deliver(stale));
  const r = require("./runtime.cjs");
  const legacy = r.packGraph(r.unpackWorld(fs.readFileSync(file, "utf8"), names), true);
  assert.match(legacy, /lift_eta/);
  const images = new Map();
  for (const mode of ["live", "replay", "legacy"]) {
    if (mode !== "live") {
      await page.setViewportSize({ width: 1920, height: 1080 });
      recording = mode === "legacy" ? legacy : beforeOrder;
      await connect(mode === "legacy" ? stale : beforeOrder);
      if (mode === "replay") assert.ok(await deliver(stale));
    }
    for (const width of [1920, 1280]) {
      await page.setViewportSize({ width, height: (width * 9) / 16 });
      await page.waitForFunction((w) => canvas.width === Math.min(w, terrainWidth), width);
      for (const panel of ["ticker", "plan"]) {
        if (panel === "plan") await page.keyboard.press("i");
        await page.evaluate(() => {
          elapsed = 0;
          draw();
        });
        assert.match(
          await page.locator(panel === "plan" ? "#orders" : "#job").innerText(),
          /Hunt rule/,
        );
        assert.doesNotMatch(await page.content(), /lift_eta|> 180/);
        assert.ok(
          await page.evaluate(
            () =>
              !stream.initial &&
              !("huntCondition" in selected) &&
              !packGraph(town).includes("lift_eta"),
          ),
        );
        const key = panel + "-" + width;
        if (mode !== "legacy") {
          const shot = await page.screenshot({
            path: "orchard/dist/hunt-" + mode + "-" + key + ".png",
          });
          if (mode === "live") images.set(key, shot);
          else assert.ok(shot.equals(images.get(key)), key);
        }
        if (panel === "plan") await page.keyboard.press("i");
      }
    }
  }
  recording = undefined;
  await page.setViewportSize({ width: 1920, height: 1080 });
  assert.ok(openClock(names, file).snapshot() === stale);
  await page.goto("about:blank");
  owner.start();
  try {
    await new Promise((resolve) => setTimeout(resolve, 350));
  } finally {
    owner.stop();
  }
  assert.ok(tick(owner.snapshot()) > 610);
  assert.ok(openClock(names, file).snapshot() === owner.snapshot());
  advance(2471);
  assert.ok(owner.snapshot() === reference[0]);
  await connect();
  assert.deepEqual(await state(), [2471, 15, name, 3, 0, 0]);
  assert.equal(await deliver(stale), false);
  await page.keyboard.press("i");
  assert.ok(await page.locator("#orders.inventory").isVisible());
  const frames = [];
  const detach = owner.attach((text) => frames.push(text));
  owner.step();
  owner.step();
  detach();
  assert.equal(frames.length, 3);
  assert.ok(await deliver(frames[1]));
  assert.ok(await deliver(frames[2]));
  assert.equal(await deliver(frames[1]), false);
  assert.ok(await page.locator("#orders.inventory").isVisible());
  await page.keyboard.press("i");
  await liveSample(false);
  await page.goto("about:blank");
  owner.checkpoint();
  owner = openClock(names, file);
  advance(3172);
  await connect();
  await liveSample(true);
  await page.goto("about:blank");
  advance(3250);
  assert.equal(frames.length, 3);
  assert.ok(owner.snapshot() === reference[1]);
  await connect();
  assert.deepEqual(await state(), [3250, 15, name, 5, 1, 0]);
  await page.screenshot({ path: "orchard/dist/detached-3250.jpg", quality: 96 });
  await page.keyboard.press("i");
  assert.match(await page.locator("#orders").innerText(), /Hunt rule/);
  await page.keyboard.press("i");
  advance(3500);
  assert.ok(await deliver(owner.snapshot()));
  assert.ok(owner.snapshot() === reference[2]);
  assert.deepEqual(await state(), [3500, 15, name, 5, 0, 2]);
  assert.equal(await page.evaluate(() => localStorage.getItem(saveKey)), null);
  const delayed = [];
  let finish;
  const slow = owner.attach((text) => {
    delayed.push(tick(text));
    if (delayed.length === 1)
      return new Promise((resolve) => {
        finish = resolve;
      });
  });
  advance(3540);
  assert.deepEqual(delayed, [3500]);
  assert.equal(tick(openClock(names, file).snapshot()), 3500);
  finish();
  await Promise.resolve();
  slow();
  assert.deepEqual(delayed, [3500, 3540]);
  const staleOwner = openClock(names, file);
  owner.checkpoint();
  assert.throws(() => staleOwner.checkpoint(), /changed on disk/);
  assert.ok(openClock(names, file).snapshot() === owner.snapshot());
  const interrupted = openClock(names, file);
  const prior = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file + ".writing", "unfinished");
  assert.throws(
    () => {
      for (let i = 0; i < 100; i++) interrupted.step();
    },
    { code: "EEXIST" },
  );
  assert.throws(() => interrupted.step(), { code: "EEXIST" });
  assert.equal(fs.readFileSync(file, "utf8"), prior);
  assert.equal(fs.readFileSync(file + ".writing", "utf8"), "unfinished");
  fs.unlinkSync(file + ".writing");
  fs.writeFileSync(file, "broken");
  assert.throws(() => openClock(names, file));
  assert.equal(fs.readFileSync(file, "utf8"), "broken");
  assert.deepEqual(errors, []);
  console.log("Detached crossing and restart matched at 2471, 3250 and 3500");
}
chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "idlin-clock-"));
  try {
    await run(browser, path.join(folder, "voyage.json"), true);
    await run(browser, path.join(folder, "world.json"));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    await browser.close();
  }
});

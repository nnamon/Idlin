const assert = require("node:assert/strict");
const { localClock } = require("./clock.cjs");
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
  });
  return page;
}

async function check(browser, size, width) {
  const crew = names.slice(0, size);
  const owner = localClock(crew, null, null, undefined, true);
  const page = await open(browser, ".", size, width);
  const marks = page.locator("#locators span:visible");
  const frames = [];
  const send = async (target) => {
    while (owner.currentTick() < target) owner.step();
    frames.push(owner.frame());
    assert(await page.evaluate((data) => stream.receive(data), frames.at(-1)));
  };
  for (const tick of [750, 2100, 4100]) {
    await send(tick);
    assert.equal(await marks.count(), 0);
    const [x, y, name] = await page.evaluate(() => {
      const field = circuitControls?.field;
      const { west, north, zoom } = field ? basinCamera(field) : { west: 0, north: 0, zoom: 1 };
      const rect = canvas.getBoundingClientRect();
      const units = visible.map((u) => [
        rect.left + ((u.left - west) * zoom * rect.width) / 1920,
        rect.top + ((u.base - north - (field ? 18 : u.size * 36.5)) * zoom * rect.height) / 1080,
        u.member.name,
      ]);
      return units.find(
        ([x, y]) =>
          y > 80 && units.every(([a, b]) => (a === x && b === y) || Math.hypot(a - x, b - y) > 10),
      );
    });
    await page.mouse.move(x, y);
    assert.deepEqual(await marks.allTextContents(), [name]);
    await page.mouse.move(0, 0);
    assert.equal(await marks.count(), 0);
    assert(owner.chat(name, "!where"));
    await send(tick + 1);
    assert.deepEqual(await marks.allTextContents(), [name]);
    await page.evaluate(() => {
      elapsed = 99.99;
      draw();
    });
    const shot = await page.screenshot({
      path: "orchard/dist/call-" + size + "-" + width + "-" + tick + ".png",
    });
    const fresh = await open(browser, ".", size, width);
    assert(await fresh.evaluate((frames) => frames.every((data) => stream.receive(data)), frames));
    await fresh.evaluate(() => {
      elapsed = 99.99;
      draw();
    });
    assert(
      shot.equals(await fresh.screenshot({ path: "orchard/dist/call-fresh.png" })),
      "Replay differs at " + tick,
    );
    await fresh.close();
    await send(tick + 55);
    assert.equal(await marks.evaluate((el) => el.style.opacity), "0.5");
    await send(tick + 60);
    assert.equal(await marks.count(), 0);
    await page.keyboard.press("/");
    await page.locator("#query").fill(name);
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#name").innerText(), name);
    assert.equal(await marks.count(), 0);
    await page.keyboard.press("Escape");
    assert(await page.locator("#pin").isHidden());
    console.log(size, width, tick, name);
  }
  await page.close();
}
async function run() {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    for (const size of [15, 64])
      for (const width of [1280, 1920]) await check(browser, size, width);
  } finally {
    await browser.close();
  }
}
run();

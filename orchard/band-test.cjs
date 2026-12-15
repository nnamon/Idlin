const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { readCrew } = require("./crew.cjs");
const { localClock } = require("./clock.cjs");
const names = readCrew().names.slice().sort();

function inspect() {
  const field = circuitControls?.field;
  const world = field ?? town;
  const rows = [...get("crew-band").children];
  const marks = [...get("locators").children].filter((el) => !el.hidden);
  const rect = (el) => el.getBoundingClientRect();
  const overlap = (a, b) =>
    a.left < b.right && a.top < b.bottom && a.right > b.left && a.bottom > b.top;
  const fail = (reason) => {
    throw Error(town.tick + " " + reason);
  };
  if (rows.length !== world.crew.length) fail("missing crew");
  if (getComputedStyle(get("reed")).getPropertyValue("--alpha").trim() !== "0.35") fail("wash");
  const band = rect(get("crew-band"));
  if (
    get("crew-band").querySelector("button,input,a") ||
    get("crew-band").textContent.includes("~")
  )
    fail("private key or controls");
  if (rows.filter((row) => row.classList.contains("tracked")).length !== 1) fail("selection");
  if (
    overlap(band, rect(get("pin"))) ||
    overlap(band, rect(get("follow"))) ||
    overlap(band, rect(get("log")))
  )
    fail("HUD overlap");
  for (const [i, row] of rows.entries()) {
    const member = world.crew[i];
    const [number, label, action] = row.children;
    if (
      label.textContent !== citizenLabel(member.name) ||
      number.textContent !== String(i + 1).padStart(2, "0")
    )
      fail("identity");
    const danger = dangerFor(world, member, !!field);
    if (danger && !action.textContent.includes(danger)) fail("missing danger");
    for (const node of [label, action]) {
      if (
        getComputedStyle(node).transform !== "none" ||
        parseFloat(getComputedStyle(node).fontSize) < 11
      )
        fail("compressed text");
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (
        r.right > rect(row).right + 1 ||
        r.left < rect(row).left ||
        r.bottom > rect(row).bottom + 2 ||
        r.bottom > innerHeight
      )
        fail("text overflow " + node.textContent);
    }
  }
  const hud = [...document.querySelectorAll("#follow,#orders,#log,.where,.party,#finder")].filter(
    (el) => el.offsetWidth,
  );
  for (const [i, mark] of marks.entries()) {
    const r = rect(mark);
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)
      fail("offscreen " + mark.textContent);
    if (
      overlap(r, rect(get("pin"))) ||
      hud.some((el) => overlap(r, rect(el))) ||
      rows.some((row) => overlap(r, rect(row))) ||
      marks.slice(i + 1).some((m) => overlap(r, rect(m)))
    )
      fail(
        "overlap " +
          JSON.stringify([
            mark.textContent,
            r,
            rect(get("pin")),
            marks
              .slice(i + 1)
              .filter((m) => overlap(r, rect(m)))
              .map((m) => [m.textContent, rect(m)]),
          ]),
      );
  }
  return {
    count: marks.length,
    shield: field?.siege.workers,
    job: rows[10].lastElementChild.textContent,
    markers: marks.map((m) => m.textContent),
  };
}

// Sample the rendered ink and shadow inside each name and action. This is
// a regression check on the raster, not a contrast guarantee for every glyph.
async function contrast(jpeg) {
  const image = new Image();
  image.src = "data:image/jpeg;base64," + jpeg;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const pen = canvas.getContext("2d");
  pen.drawImage(image, 0, 0);
  const linear = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const ratios = [];
  for (const node of document.querySelectorAll(
    "#crew-band strong, #crew-band span, #locators span:not([hidden])",
  )) {
    const text = document.createRange();
    text.selectNodeContents(node);
    const { x, y, width, height } = text.getBoundingClientRect();
    const { data } = pen.getImageData(x, y, width, height);
    const light = [];
    for (let i = 0; i < data.length; i += 4)
      light.push(
        0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2]),
      );
    light.sort((a, b) => a - b);
    const sample = (fraction) => light[Math.floor(light.length * fraction)] + 0.05;
    ratios.push(sample(0.99) / sample(0.1));
  }
  return Math.min(...ratios);
}

async function run() {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    for (const voyage of [false, true]) {
      const owner = localClock(names, null, null, undefined, voyage);
      let tick = 1;
      const page = await browser.newPage({
        viewport: { width: 1920, height: 1080 },
        reducedMotion: "reduce",
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(
        (initial) => {
          window.orchardStream = initial;
        },
        { names, initial: owner.snapshot(), arrivals: [] },
      );
      await page.goto(pathToFileURL(__dirname + "/index.html").href + (voyage ? "?voyage" : ""));
      await page.waitForFunction(() => window.built);
      await page.keyboard.press("f");
      const targets = voyage
        ? [4830, 4840, 4850, 4860, 4870, 4880, 4890, 4900]
        : [
            715, 725, 735, 745, 750, 759, 765, 775, 785, 795, 805, 2440, 2450, 2460, 2471, 2480,
            2490, 2500, 3262,
          ];
      const replay = [];
      for (const target of targets) {
        while (tick < target) {
          owner.step();
          tick++;
          if (voyage && tick === 4200) assert.ok(owner.chat("pixel_pete", "!gather Opal"));
        }
        const bytes = owner.snapshot();
        const after = await page.evaluate((s) => {
          if (!stream.receive(s)) throw Error("frame");
          return packWorld(town);
        }, bytes);
        assert.equal(after === bytes, true, "viewer changed the world");
        const report = await page.evaluate(inspect);
        replay.push({ bytes, report });
        console.log(tick, report.shield, report.job);
        if (voyage)
          assert.ok(report.shield >= 10 && report.markers.includes("Shield ×" + report.shield));
        if (tick === 750) assert.match(report.job, /Incoming strike/);
        if (tick === 759) assert.match(report.job, /Staggered/);
        if (tick === 4830) assert.match(report.job, /Departure/);
        if (tick === 4900) assert.match(report.job, /wounds/);
        const frame = await page.screenshot({
          path: "orchard/dist/band-" + tick + ".jpg",
          quality: 95,
        });
        const ratio = await page.evaluate(contrast, frame.toString("base64"));
        assert.ok(ratio >= 4.5, "Low local contrast at tick " + tick + " (" + ratio + ")");
      }
      const overlay = async () => {
        const style = await page.addStyleTag({
          content: "figure > :not(#crew-band,#locators){visibility:hidden !important}",
        });
        const frame = await page.screenshot();
        await style.evaluate((el) => el.remove());
        return frame;
      };
      const reference = await overlay();
      await page.reload();
      await page.waitForFunction(() => window.built);
      if (!(await page.evaluate(() => selected))) await page.keyboard.press("f");
      for (const { bytes, report } of replay) {
        assert.ok(await page.evaluate((s) => stream.receive(s), bytes));
        assert.deepEqual(await page.evaluate(inspect), report);
      }
      assert.ok(reference.equals(await overlay()), "HUD pixels differ after replay");
      for (const width of [1920, 1600, 1280]) {
        await page.setViewportSize({ width, height: (width * 9) / 16 });
        await page.evaluate(() => {
          for (const m of town.crew)
            crewLabels.set(m.name, "W".repeat(23) + String(m.index).padStart(2, "0"));
          selected = (circuitControls?.field ?? town).crew[10];
          draw();
        });
        await page.evaluate(inspect);
        await page.screenshot({
          path: "orchard/dist/band-wide-" + width + "-" + tick + ".jpg",
          quality: 92,
        });
      }
      if (voyage) {
        await page.evaluate(() => {
          const field = circuitControls.field;
          selected = field.crew[0];
          toggleOrders(true);
          field.zoom = 4;
          field.focus = [canopy.left, canopy.base];
          draw();
        });
        assert.ok(await page.locator("#orders").isVisible());
        await page.evaluate(inspect);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
run();

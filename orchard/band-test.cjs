const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { readCrew } = require("./crew.cjs");
const { localClock } = require("./clock.cjs");
const crowded = process.argv.includes("--twenty");
const names = readCrew()
  .names.concat(crowded ? ["AshRiver", "BirchBark", "Cedar_9", "Dovetail", "Eider"] : [])
  .sort();
const prefix = crowded ? "twenty" : "band";

function inspect() {
  const field = circuitControls?.field;
  const world = field ?? town;
  if (!field && town.phase === "travel") {
    const seconds = Math.ceil(((430 - town.travel) * 24) / 1000);
    const expected = "0:" + String(seconds).padStart(2, "0");
    if (get("miles").textContent.trim() !== expected)
      throw Error("Wrong landing countdown " + expected);
  }
  const marks = [...get("locators").querySelectorAll("span:not([hidden])")];
  if (new Set(visible.map((v) => v.member.name)).size !== world.crew.length)
    throw Error("Missing figure");
  if (
    get("crew-band") ||
    marks.length ||
    Boolean(selected) === get("pin").hidden ||
    get("pin").querySelector(".life,.glyph")
  )
    throw Error("Unrequested label or pips");
  if (selected && get("name").textContent !== citizenLabel(selected.name))
    throw Error("Wrong follow pin");
  const pete = world.crew.find((m) => m.name === "pixel_pete");
  const job = field
    ? fieldTag(pete, field)
    : dangerFor(world, pete, false) || roadTag(workerActivity(world, pete));
  return {
    shield: field?.siege.workers,
    life: field ? 5 - pete.wounds : null,
    job,
    name: selected?.name,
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
  for (const node of document.querySelectorAll("#name, #current-name")) {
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

// Capture the actual browser overlay and the interpolated city together.
async function motion(page, owner, tick, name, x, y) {
  const frames = [];
  for (let i = 0; i < 60; i++) {
    if (i % 2 === 0) {
      owner.step();
      tick++;
      assert.ok(await page.evaluate((bytes) => stream.receive(bytes), owner.frame()));
    } else
      await page.evaluate(() => {
        elapsed = 50;
        draw();
      });
    await page.evaluate(inspect);
    const shot = await page.screenshot({
      type: "jpeg",
      quality: 95,
      clip: { x, y, width: 600, height: 360 },
    });
    frames.push(shot.toString("base64"));
  }
  for (const offset of [0, 30]) {
    const data = await page.evaluate(
      async (frames) => {
        const sheet = document.createElement("canvas");
        sheet.width = 600;
        sheet.height = 360 * 30;
        const ctx = sheet.getContext("2d");
        for (const [i, frame] of frames.entries()) {
          const img = new Image();
          img.src = "data:image/jpeg;base64," + frame;
          await img.decode();
          ctx.drawImage(img, 0, i * 360);
        }
        return sheet.toDataURL("image/webp", 0.95);
      },
      frames.slice(offset, offset + 30),
    );
    require("node:fs").writeFileSync(
      "orchard/dist/twenty-" + name + (offset ? "-finish" : "") + ".webp",
      Buffer.from(data.split(",")[1], "base64"),
    );
  }
  return tick;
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
        { names, initial: owner.frame(), arrivals: [] },
      );
      await page.goto(pathToFileURL(__dirname + "/index.html").href + (voyage ? "?voyage" : ""));
      await page.waitForFunction(() => window.built);
      await page.keyboard.press("f");
      const targets = crowded
        ? voyage
          ? [4250, 4400, 4500, 4550, 4600]
          : [750, 753, 759, 1740, 1960, 2130, 2220, 2340, 2450, 2520, 2600, 3060]
        : voyage
          ? [4830, 4840, 4850, 4860, 4870, 4880, 4890, 4900]
          : [
              715, 725, 735, 745, 750, 753, 759, 765, 775, 785, 795, 805, 2440, 2450, 2460, 2471,
              2480, 2490, 2500, 3262,
            ];
      if (crowded && process.argv.includes("--motion") && !voyage) {
        for (const [start, name, x, y] of [
          [742, "fight", 1320, 198],
          [1770, "boarding", 186, 180],
          [1864, "apron", 315, 180],
          [2190, "quay", 1250, 290],
          [2540, "unloading", 582, 290],
        ]) {
          while (tick < start - 1) {
            owner.step();
            tick++;
          }
          tick = await motion(page, owner, tick, name, x, y);
          console.log(name, tick);
        }
        await page.close();
        return;
      }
      const replay = [];
      for (const target of targets) {
        while (tick < target) {
          owner.step();
          tick++;
          if (voyage && tick === (crowded ? 4000 : 4200))
            assert.ok(owner.chat("pixel_pete", "!gather Opal"));
        }
        const bytes = owner.frame();
        const after = await page.evaluate((s) => {
          if (!stream.receive(s)) throw Error("frame");
          return packWorld(town, true);
        }, bytes);
        assert.equal(after === bytes, true, "viewer changed the world");
        if ([750, 2471, 4900, 4600].includes(tick)) {
          await page.evaluate(() => {
            selected = null;
            draw();
          });
          await page.evaluate(inspect);
          for (const width of [1280, 1920]) {
            await page.setViewportSize({ width, height: (width * 9) / 16 });
            await page.evaluate(() => draw());
            await page.screenshot({
              path: "orchard/dist/" + prefix + "-clean-" + tick + "-" + width + ".jpg",
              quality: 95,
            });
          }
          await page.keyboard.press("f");
        }
        const report = await page.evaluate(inspect);
        replay.push({ tick, bytes, report });
        console.log(tick, report.shield, report.job);
        if (crowded && voyage && tick === 4600) {
          assert.ok(report.shield > 15);
          await page.evaluate(() => {
            const f = circuitControls.field;
            f.zoom = 4;
            f.focus = [canopy.left, canopy.base];
            draw();
          });
          await page.screenshot({ path: "orchard/dist/twenty-shield-close.jpg", quality: 96 });
          await page.evaluate(() => {
            circuitControls.field.zoom = 1;
            draw();
          });
        }
        if (voyage) assert.ok(report.shield >= 10);
        if (tick === 753) assert.match(report.job, /Incoming/);
        if (tick === 750 || tick === 759) assert.match(report.job, /Staggered/);
        if (tick === 4830)
          assert(
            await page.evaluate(() => {
              const f = circuitControls.field,
                m = f.crew.find((m) => m.name === "pixel_pete");
              return (
                f.tick + Math.ceil(m.run / (m.bundle ? basinPace * 0.85 : basinPace)) >=
                basinDeadline
              );
            }),
          );
        if (tick === 4900) assert.ok(report.life > 0 && report.life < 5);
        const frame = await page.screenshot({
          path: "orchard/dist/" + prefix + "-" + tick + ".jpg",
          quality: 95,
        });
        const ratio = await page.evaluate(contrast, frame.toString("base64"));
        assert.ok(ratio >= 4.5, "Low local contrast at tick " + tick + " (" + ratio + ")");
      }
      const overlay = async () => {
        await page.evaluate(() => {
          elapsed = 0;
          draw();
        });
        const style = await page.addStyleTag({
          content:
            "figure > :not(#pin,#locators){visibility:hidden !important} #reed .pin{will-change:auto}",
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
      const actual = await overlay();
      if (!actual.equals(reference)) {
        require("node:fs").writeFileSync("orchard/dist/label-reference.png", reference);
        require("node:fs").writeFileSync("orchard/dist/label-actual.png", actual);
        throw Error("HUD pixels differ after replay");
      }
      const stress = async (tick) => {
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
            path: "orchard/dist/" + prefix + "-wide-" + width + "-" + tick + ".jpg",
            quality: 92,
          });
        }
      };
      if (crowded && voyage) {
        // Send a late scout down the Opal road while the other hands hold the shield.
        const sortie = localClock(names, null, null, undefined, true);
        for (let t = 1; t < 4590; t++) {
          if (t === 4050) assert.ok(sortie.chat("pixel_pete", "!gather Opal"));
          sortie.step();
        }
        await page.reload();
        await page.waitForFunction(() => window.built);
        assert.ok(
          await page.evaluate((bytes) => {
            selected = town.crew[0];
            if (!stream.receive(bytes)) return false;
            const scout = circuitControls.field.crew.find((m) => m.name === "pixel_pete");
            return scout.site.name === "Opal" && scout.state === "fight";
          }, sortie.frame()),
        );
        await page.evaluate(inspect);
        await page.screenshot({ path: "orchard/dist/twenty-opal.jpg", quality: 95 });
        await stress(4590);
      } else await stress(tick);
      if (crowded && !voyage) {
        await page.reload();
        await page.waitForFunction(() => window.built);
        while (tick < 8388) {
          owner.step();
          tick++;
        }
        assert.ok(
          await page.evaluate((bytes) => {
            if (!stream.receive(bytes)) return false;
            const hands = town.crew.filter((m) => m.work?.stitching);
            return [1, 4].every((slot) => hands.some((m) => m.embroidery.slot === slot));
          }, owner.frame()),
        );
        await page.setViewportSize({ width: 1920, height: 1080 });
        await page.evaluate(() => {
          selected = town.crew[0];
          draw();
        });
        await page.evaluate(inspect);
        await page.screenshot({ path: "orchard/dist/twenty-loom.jpg", quality: 96 });
        await page.reload();
        await page.waitForFunction(() => window.built);
        const crossing = replay.find((sample) => sample.tick === 2220);
        assert.ok(
          await page.evaluate((s) => {
            selected = null;
            return stream.receive(s);
          }, crossing.bytes),
        );
        await stress(2220);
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
        if (crowded) await page.screenshot({ path: "orchard/dist/twenty-shield.jpg", quality: 96 });
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
run();

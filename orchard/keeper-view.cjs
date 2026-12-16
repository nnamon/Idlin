const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { once } = require("node:events");

const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

// Use the same framing for both scouts so changing Following never pans the comparison.
function read(index) {
  const field = circuitControls.field;
  selected = field.crew[index];
  field.zoom = 4;
  field.focus = [1650, 298];
  draw();
  const site = selected.site;
  const { west, north, zoom } = basinCamera(field);
  const unit = visible.find((u) => u.member === selected);
  const scale = canvas.width / 1920;
  const x = Math.round((unit.left - west) * zoom * scale),
    y = Math.round((unit.base - 36 - north) * zoom * scale);
  if (x < 12 || y < 12 || x > canvas.width - 12 || y > canvas.height - 12)
    throw Error("Scout outside frame");
  const pixels = pen.getImageData(x - 9, y - 9, 18, 15).data;
  let chevron = false;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    if (r >= 245 && b >= 106 && b <= 130 && (Math.abs(g - 150) <= 3 || Math.abs(g - 202) <= 3))
      chevron = true;
  }
  const chip = [...get("locators").children].find(
    (el) => !el.hidden && el.textContent.startsWith(index ? "01" : "02"),
  );
  const row = (i) => get("crew-band").children[i].lastElementChild.textContent;
  const pin = get("pin").getBoundingClientRect();
  for (const el of document.querySelectorAll(
    "#finder,.where,.party,#crew-band,#log,#follow,#locators span:not([hidden])",
  )) {
    const b = el.getBoundingClientRect();
    if (pin.left < b.right && pin.right > b.left && pin.top < b.bottom && pin.bottom > b.top)
      throw Error("Pin overlap " + el.textContent);
  }
  const text =
    document.body.innerText +
    Array.from(document.querySelectorAll("[title]"), (el) => el.getAttribute("title")).join(" ");
  if (/threat_distance|threat_friends|attack[(]|private:/.test(text)) throw Error("Internal label");
  if (site.rush === field.tick) {
    const aim = basinAim(site.target);
    const pose = keeperBeat(site, field.tick, aim, 45, 0, 0, 0, 0.8);
    if (Math.abs(pose.left - aim[0] - 0.8 * 43) > 0.001 || Math.abs(pose.base - aim[1]) > 0.001)
      throw Error("Contact missed");
  }
  return {
    chevron,
    target: site.target?.index,
    danger: get("danger").textContent,
    activity: get("activity").textContent,
    chip: chip?.textContent,
    rows: [row(0), row(1)],
    wash: getComputedStyle(get("reed")).getPropertyValue("--alpha").trim(),
  };
}

async function compare(browser, folder, style) {
  const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
  const { names } = load("crew").readCrew();
  const file = path.join(folder, style + ".json");
  const open = () => load("clock").openVoyage(names, file);
  let owner = open();
  const tick = style === "sword" ? 255 : 250;
  const victim = style === "sword" ? 1 : 0;
  let clock = 1;
  const advance = (to) => {
    while (clock < to) {
      owner.step();
      clock++;
    }
  };
  advance(2284);
  const roster = [...names].sort();
  const command = (i, text) => assert.ok(owner.chat(roster[i], "!" + text), text);
  command(0, "bow");
  command(0, "recall");
  command(1, style);
  command(1, "gather Silver");
  const field = load("runtime").unpackWorld(owner.snapshot(), names).expedition;
  for (const m of field.crew.slice(2)) if (m.site.name === "Silver") command(m.index, "recall");
  advance(2294);
  command(0, "gather Silver");
  const start = tick - 14;
  advance(2284 + start);
  const initial = owner.snapshot();
  owner.stop();
  owner = open();
  assert.equal(owner.snapshot(), initial);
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
        await page.waitForFunction(() => window.built && visible.length === 15);
        await page.evaluate(read, 0);
        return page;
      }),
    );
    const [live, replay] = pages;
    if (style === "briar") {
      await live.evaluate(() => {
        circuitControls.field.zoom = 1;
        draw();
      });
      await live.screenshot({ path: "orchard/dist/keeper-yard-wide.jpg", quality: 96 });
      await live.evaluate(read, 0);
    }
    const film = await live.evaluateHandle(() => new OffscreenCanvas(8 * 640, 8 * 320));
    for (let frame = 0; frame < 32; frame++) {
      const at = start + frame;
      if (frame) {
        owner.step();
        assert.ok(await replay.evaluate((s) => stream.receive(s), owner.snapshot()));
        await live.waitForFunction((t) => town.tick === t, 2284 + at);
      }
      const beat =
        at === tick - 4 ? "warning" : at === tick ? "contact" : at === tick + 4 ? "recovery" : null;
      if (beat) {
        for (const i of [1, 0]) {
          const [a, b] = await Promise.all(pages.map((p) => p.evaluate(read, i)));
          assert.deepEqual(a, b);
          assert.equal(a.wash, "0.35");
          const target = beat === "recovery" ? 1 - victim : victim;
          assert.equal(a.target, target);
          const hit = at >= tick;
          const expected = (j) =>
            hit && j === victim
              ? "Hit · 1/5"
              : j === target
                ? hit
                  ? "Targeted"
                  : "Incoming strike"
                : "";
          assert.equal(a.danger, expected(i));
          assert.equal(a.chevron, !!expected(i), style + " " + beat + " " + i);
          assert.equal(a.chip, [i ? "01" : "02", expected(1 - i)].filter(Boolean).join(" "));
          if (expected(i)) assert.ok(a.rows[i].endsWith(expected(i)));
          else assert.doesNotMatch(a.rows[i], /Targeted|Incoming strike|Hit ·/);
          assert.equal(a.activity, hit && i === victim ? "Wounded" : "Facing the aqueduct keeper");
          if (i === 0 || beat === "warning")
            await live.screenshot({
              path: "orchard/dist/keeper-" + style + "-" + beat + (i ? "-other" : "") + ".jpg",
              quality: 94,
            });
        }
        assert.ok(await live.evaluate((s) => packWorld(town) === s, owner.snapshot()));
      }
      await live.evaluate(
        ({ film, frame }) => {
          const ctx = film.getContext("2d");
          for (let i = 0; i < 2; i++) {
            elapsed = i * 50;
            draw();
            const n = frame * 2 + i,
              scale = canvas.width / 1920;
            ctx.drawImage(
              canvas,
              640 * scale,
              340 * scale,
              640 * scale,
              320 * scale,
              (n % 8) * 640,
              Math.floor(n / 8) * 320,
              640,
              320,
            );
          }
          elapsed = 0;
        },
        { film, frame },
      );
    }
    const feet = await live.evaluate((sheet) => {
      const strip = document.createElement("canvas");
      strip.width = 400;
      strip.height = 240 * 64;
      const ctx = strip.getContext("2d");
      for (let n = 0; n < 64; n++)
        ctx.drawImage(
          sheet,
          (n % 8) * 640 + 125,
          Math.floor(n / 8) * 320 + 50,
          400,
          240,
          0,
          240 * n,
          400,
          240,
        );
      return strip.toDataURL("image/webp", 0.97);
    }, film);
    assert.ok(feet.startsWith("data:image/webp;base64,"));
    fs.writeFileSync(
      "orchard/dist/keeper-" + style + "-feet.webp",
      Buffer.from(feet.split(",")[1], "base64"),
    );
    const strip = await live.evaluate(async (sheet) => {
      const blob = await sheet.convertToBlob({ type: "image/webp", quality: 0.96 });
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    }, film);
    fs.writeFileSync(
      "orchard/dist/keeper-" + style + "-20fps.webp",
      Buffer.from(strip.split(",")[1], "base64"),
    );
    // The second Briar shove lands one tick before the keeper dies.
    if (style === "briar") {
      let landing;
      for (let at = start + 32; at <= 285; at++) {
        owner.step();
        assert.ok(await replay.evaluate((s) => stream.receive(s), owner.snapshot()));
        await live.waitForFunction((t) => town.tick === t, 2284 + at);
        if (at < 277) continue;
        const [a, b] = await Promise.all(
          pages.map((page) =>
            page.evaluate(() => {
              const site = circuitControls.field.crew[0].site;
              if (site.fall !== 277 || site.rush !== 276) throw Error("Missing Silver collapse");
              return [0, 1 / 30, 0.5].map((part) =>
                basinTarget(site, circuitControls.field.tick + part),
              );
            }),
          ),
        );
        landing ??= a[0];
        assert.deepEqual(a, b);
        for (const point of a) assert.deepEqual(point, landing);
        if ([277, 280, 285].includes(at))
          await live.screenshot({ path: "orchard/dist/keeper-fall-" + at + ".jpg", quality: 94 });
      }
    }
    await Promise.all(pages.map((page) => page.close()));
    assert.deepEqual(errors, []);
    console.log(style, tick, "64 frames at 20 fps");
  } finally {
    const closed = once(display.server, "close");
    display.close();
    await closed;
    owner.stop();
  }
}
async function run() {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "keeper-"));
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const folder = path.join(dir, "Idlin");
    portable(folder);
    for (const style of ["briar", "sword"]) await compare(browser, folder, style);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

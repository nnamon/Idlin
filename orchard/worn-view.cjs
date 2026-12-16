const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { once } = require("node:events");

const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

function inspect({ stage, expected, baseline, item }) {
  if (!orders.hidden) toggleOrders(true);
  const field = circuitControls?.field;
  selected = (field ?? town).crew[3];
  elapsed = 0;
  draw();
  if (field) {
    const unit = visible.find((u) => u.member === selected);
    field.zoom = stage === "overview" ? 1 : 4;
    field.focus = [unit.left, unit.base - 22];
    draw();
  }
  if (item) {
    toggleOrders(true);
    orders.querySelector('[aria-label="Inspect loot"]').click();
    for (
      let i = 0;
      i < selected.loot.length &&
      !orders.querySelector("small").textContent.startsWith("#" + item + " ");
      i++
    )
      orders.querySelector('[aria-label="Next item"]').click();
    const description = orders.querySelector("small").textContent;
    if (!description.startsWith("#" + item + " ") || !description.includes("worn"))
      throw Error("Expected worn piece");
  }
  const gear =
    selected.loot
      ?.filter((p) => p.state === "worn")
      .map((p) => p.item.base)
      .sort()
      .join() ?? "";
  if (gear !== expected) throw Error(stage + " got " + gear);
  const outfit = outfits.get(selected);
  if (!baseline) {
    for (const [key, base] of [
      [":coat", "padded_coat"],
      [":charm", "charm"],
    ]) {
      if (outfit.gear.includes(key) !== gear.includes(base))
        throw Error(stage + " stale figure " + key);
    }
  }
  const pixels = document.createElement("canvas");
  pixels.width = outfit.layer.width;
  pixels.height = outfit.layer.height;
  pixels.getContext("2d").drawImage(outfit.layer, 0, 0);
  return { portrait: get("likeness").toDataURL(), pose: pixels.toDataURL(), state: selected.state };
}

async function compare(browser, folder, baseline) {
  const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
  const { names } = load("crew").readCrew();
  const r = load("runtime");
  const file = path.join(folder, "voyage.json");
  const open = () => load("clock").openVoyage(names, file);
  let owner = open(),
    clock = 1;
  const advance = (to) => {
    while (clock < to) {
      owner.step();
      clock++;
    }
  };
  const state = () => r.unpackWorld(owner.snapshot(), names);
  advance(13084);
  const crew = state().crew;
  const command = (i, text) => assert.ok(owner.chat(crew[i].name, "!" + text), text);
  for (const id of [1, 3, 9]) {
    command(10, "give " + id + " " + crew[3].name);
    command(3, "accept " + id);
  }
  command(3, "wear 1");
  command(3, "wear 9");
  const saved = owner.snapshot();
  owner.stop();
  owner = open();
  assert.equal(owner.snapshot(), saved);
  assert.ok(!state().crew[10].loot.some((p) => [1, 3, 9].includes(p.id)));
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
        await page.waitForFunction(() => window.built && visible.length === 15);

        return page;
      }),
    );
    const [live, replay] = pages;
    let tick = clock;
    const motion = async (scene) => {
      const sheet = await live.evaluateHandle(() => new OffscreenCanvas(8 * 320, 8 * 224));
      for (let i = 0; i < 32; i++) {
        if (i) await sync(clock + 1);
        await live.evaluate(
          ({ sheet, i }) => {
            const ctx = sheet.getContext("2d");
            for (let half = 0; half < 2; half++) {
              elapsed = half * 50;
              draw();
              const unit = visible.find((u) => u.member === selected);
              const field = circuitControls?.field;
              const { west, north, zoom } = field
                ? basinCamera(field)
                : { west: 0, north: 0, zoom: 1 };
              const x = (unit.left - west) * zoom,
                y = (unit.base - north) * zoom;
              const ratio = canvas.width / 1920,
                n = i * 2 + half;
              ctx.drawImage(
                canvas,
                (x - 160) * ratio,
                (y - 160) * ratio,
                320 * ratio,
                224 * ratio,
                (n % 8) * 320,
                Math.floor(n / 8) * 224,
                320,
                224,
              );
            }
            elapsed = 0;
          },
          { sheet, i },
        );
      }
      const data = await live.evaluate(async (sheet) => {
        const bitmap = await sheet.convertToBlob({ type: "image/webp", quality: 0.97 });
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(bitmap);
        });
      }, sheet);
      fs.writeFileSync(
        "orchard/dist/worn-" + scene + "-20fps.webp",
        Buffer.from(data.split(",")[1], "base64"),
      );
      await sheet.dispose();
    };
    const both = "charm,padded_coat";
    const sync = async (to) => {
      advance(to);
      const snapshot = owner.snapshot();
      assert.ok(await replay.evaluate((s) => stream.receive(s), snapshot));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, to);
      return snapshot;
    };
    const check = async (stage, expected, item) => {
      const before = owner.snapshot();
      const [a, b] = await Promise.all(
        pages.map((p) => p.evaluate(inspect, { stage, expected, item, baseline })),
      );
      assert.ok(a.pose === b.pose && a.portrait === b.portrait, stage + " replay");
      assert.equal(owner.snapshot(), before);
      await live.screenshot({ path: "orchard/dist/worn-" + stage + ".jpg", quality: 95 });
      console.log(stage, clock, expected, a.state);
      return a;
    };
    const loaded = await check("reload", both, 9);
    command(3, "store 9");
    await sync(++tick);
    const coat = await check("coat", "padded_coat", 1);
    command(3, "wear 3");
    await sync(++tick);
    const swap = await check("swap", "padded_coat", 3);
    assert.ok(coat.portrait === swap.portrait);
    command(3, "store 3");
    await sync(++tick);
    const bare = await check("stored", "");
    command(3, "wear 9");
    await sync(++tick);
    const charm = await check("charm", "charm", 9);
    command(3, "wear 1");
    await sync(++tick);
    const worn = await check("both", both, 1);
    assert.ok(loaded.portrait === worn.portrait);
    if (!baseline) assert.equal(new Set([bare, coat, charm, worn].map((x) => x.portrait)).size, 4);
    for (const p of pages) await p.evaluate(() => toggleOrders(true));
    await motion("deck");
    // Pass the spare coat back and forth while Following stays on its wearer.
    for (const [from, to] of [
      [3, 10],
      [10, 3],
    ]) {
      command(from, "give 3 " + crew[to].name);
      command(to, "accept 3");
      await sync(clock + 1);
      for (const page of pages) {
        const same = await page.evaluate(
          ({ from, to, portrait }) => {
            const hasSpare = (i) =>
              town.crew[i].loot?.some((p) => p.id === 3 && p.state === "stored");
            return (
              !hasSpare(from) &&
              hasSpare(to) &&
              selected === town.crew[3] &&
              get("likeness").toDataURL() === portrait
            );
          },
          { from, to, portrait: worn.portrait },
        );
        assert.ok(same, "Spare transfer changed Following or the display of worn gear");
      }
    }
    const next = state();
    while (!next.expedition && next.tick < 16000) r.stepVoyage(next);
    assert.ok(next.expedition);
    const start = next.tick;
    advance(start);
    for (const m of crew) command(m.index, "recall");
    advance(start + 2500);
    command(3, "bow");
    command(3, "gather Opal");
    await sync(start + 2600);
    await check("overview", both);
    await check("road", both);
    await motion("basin");
    await sync(start + r.basinDeadline);
    const loss = await check("loss", "");
    assert.equal(loss.state, "stranded");
    if (!baseline) assert.ok(loss.portrait !== worn.portrait);
    await sync(clock + 1);
    assert.deepEqual(
      state().crew[3].loot.map((p) => [p.id, p.state]),
      [[3, "stored"]],
    );
    await check("return", "");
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
  const dir = fs.mkdtempSync(path.join(tmpdir(), "worn-"));
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const folder = path.join(dir, "Idlin");
    portable(folder);
    await compare(browser, folder, process.argv.includes("--baseline"));
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

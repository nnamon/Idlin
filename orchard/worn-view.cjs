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
      ?.filter((p) => p.state === "worn" && p.item.rarity !== "glass")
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

async function openPages(browser, folder, initial, names, errors) {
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
      if (!replay)
        await page.addInitScript(() => {
          const timeout = AbortSignal.timeout.bind(AbortSignal);
          AbortSignal.timeout = (ms) => timeout(ms === 2500 ? 60000 : ms);
        });
      await page.goto(replay ? "http://orchard.test/index.html?voyage" : "http://127.0.0.1:4320/");
      await page.waitForFunction(() => window.built && visible.length === streamNames.length);

      return page;
    }),
  );
  return pages;
}
function sampleShot(pages, owner, publish, advance, hero) {
  const [live, replay] = pages;
  return async (stage, to, item, pattern, name = hero) => {
    advance(to);
    const before = owner.snapshot();
    publish();
    assert.ok(await replay.evaluate((s) => stream.receive(s), owner.frame()));
    await live.waitForFunction((t) => town.tick === t, to);
    const [a, b] = await Promise.all(
      pages.map((page) =>
        page.evaluate(
          ({ name, item }) => {
            if (!orders.hidden) toggleOrders(true);
            elapsed = 0;
            draw();
            const field = circuitControls?.field;
            selected = (field ?? town).crew.find((m) => m.name === name);
            draw();
            if (field) {
              const unit = visible.find((u) => u.member === selected);
              field.focus = [unit.left, unit.base - 22];
              field.zoom = 4;
              draw();
            }
            if (item !== null) {
              toggleOrders(true);
              if (item) {
                orders.querySelector('[aria-label="Inspect loot"]').click();
                for (
                  let i = 0;
                  i < selected.loot.length &&
                  !orders.querySelector("small").textContent.startsWith("#" + item + " ");
                  i++
                )
                  orders.querySelector('[aria-label="Next item"]').click();
                if (!orders.querySelector("small").textContent.startsWith("#" + item + " "))
                  throw Error("Missing item " + item);
              }
            }
            const layer = outfits.get(selected).layer;
            const copy = document.createElement("canvas");
            copy.width = layer.width;
            copy.height = layer.height;
            copy.getContext("2d").drawImage(layer, 0, 0);
            const unit = visible.find((u) => u.member === selected);
            return {
              point: unit && [unit.left, unit.base],
              portrait: get("likeness").toDataURL(),
              pose: copy.toDataURL(),
              card: item === null ? "" : orders.innerText,
            };
          },
          { name, item },
        ),
      ),
    );
    assert.ok(a.pose === b.pose && a.portrait === b.portrait, stage + " replay");
    assert.equal(a.card, b.card);
    if (pattern) assert.match(a.card, pattern);
    assert.equal(owner.snapshot(), before);
    await live.screenshot({ path: "orchard/dist/gear-" + stage + ".jpg", quality: 95 });
    console.log(stage, to, a.card.match(/Hit [^\n]+/)?.[0] ?? "");
    return a;
  };
}
async function styleVoyages(browser, folder) {
  const { samples, runs } = require("./style-voyage.cjs");
  const r = require("./runtime.cjs");
  const broadcast = require(path.join(folder, "orchard", "broadcast.cjs")).broadcast;
  for (const style of Object.keys(runs)) {
    const { names, result } = samples(style);
    for (const side of ["prior", "current"]) {
      const errors = [];
      const first = r.valley(names, true);
      first.voyage = true;
      r.stepVoyage(first);
      let publish,
        frame = r.packWorld(first, true);
      const owner = { frame: () => frame, snapshot: () => frame };
      const display = broadcast(
        {
          names,
          arrivals: () => [],
          attach(receive) {
            publish = () => receive(frame);
            publish();
            return () => {};
          },
        },
        true,
        (e) => errors.push(e.message),
      );
      try {
        await once(display.server, "listening");
        const pages = await openPages(browser, folder, frame, names, errors);
        const shot = sampleShot(pages, owner, publish, () => {});
        for (const sample of result) {
          const { name, id, level } = sample;
          const run = sample[side];
          const label = style + "-" + level + "-" + side;
          const town = r.unpackWorld(side === "prior" ? sample.before : sample.after, names);
          frame = r.packWorld(town, true);
          const card = await shot(label, town.tick, id, side === "prior" ? /Hit/ : /worn/i, name);
          if (style === "Critical") {
            assert.match(card.card, /3%/);
            assert.equal(sample.current.damage, 4);
            assert.equal(sample.prior.damage, 3);
          }
          if (side === "prior")
            assert.ok(
              card.card.includes("→ " + (style === "Critical" ? 3 : sample.current.damage)),
              card.card,
            );
          const sheet = await pages[0].evaluateHandle(
            (n) => new OffscreenCanvas(448 * n, 320),
            run.frames.length,
          );
          for (const [i, snapshot] of run.frames.entries()) {
            frame = snapshot;
            const tick = JSON.parse(frame).town.tick;
            const { point } = await shot(label + "-" + i, tick, null, null, name);
            await pages[0].evaluate(
              ({ sheet, point: [x, y], i }) => {
                const scale = canvas.width / 1920;
                sheet
                  .getContext("2d")
                  .drawImage(
                    canvas,
                    (x - 56) * scale,
                    (y - 60) * scale,
                    112 * scale,
                    80 * scale,
                    i * 448,
                    0,
                    448,
                    320,
                  );
              },
              { sheet, point, i },
            );
          }
          const strip = await pages[0].evaluate(async (sheet) => {
            const data = await (await sheet.convertToBlob()).arrayBuffer();
            return new Uint8Array(data).toBase64();
          }, sheet);
          await sheet.dispose();
          fs.writeFileSync(
            "orchard/dist/gear-" + label + "-strip.png",
            Buffer.from(strip, "base64"),
          );
          console.log(label, run.first, run.damage, run.contacts, run.end);
        }
        if (style === "Sword") {
          const { after, name, id } = result[2];
          const town = r.unpackWorld(after, names);
          while (!town.expedition && town.tick < 110000) r.stepVoyage(town);
          const field = town.expedition,
            scout = field.crew.find((m) => m.name === name);
          for (const ally of field.crew) r.basinOrder(ally, null);
          const missed = side === "prior";
          if (missed)
            while (
              field.tick <
              r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20
            )
              r.stepVoyage(town);
          for (const cmd of ["bow", "gather Opal", "push"])
            assert.ok(r.fieldCommand(field, name, cmd));
          while (!scout.lostKit && field.tick < r.basinDeadline) r.stepVoyage(town);
          const state = missed ? "stranded" : "fallen";
          assert.equal(scout.state, state);
          frame = r.packWorld(town, true);
          await shot(state, town.tick, 0, new RegExp("#" + id + " great blade.*45"), name);
          const owner = town.crew.find((m) => m.name === name);
          while ((town.expedition || town.phase !== "landing") && town.tick < 101000)
            r.stepVoyage(town);
          assert.equal(town.phase, "landing");
          assert.ok(!owner.loot.some((p) => p.id === id));
          frame = r.packWorld(town, true);
          await shot(state + "-return", town.tick, null, null, name);
        }
        await Promise.all(pages.map((p) => p.close()));
        assert.deepEqual(errors, []);
      } finally {
        const closed = once(display.server, "close");
        display.close();
        await closed;
      }
    }
  }
}
async function gearVoyage(browser, folder) {
  const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
  const names = load("crew").readCrew().names.concat(["A", "B", "C", "D", "E"]);
  const r = load("runtime");
  const owner = load("clock").localClock(names, null, null, undefined, true);
  let tick = 1,
    publish;
  const errors = [];
  // Publish the sampled owner frames only. The clock still advances every tick.
  const display = load("broadcast").broadcast(
    {
      names,
      arrivals: () => [],
      attach(receive) {
        publish = () => receive(owner.frame());
        publish();
        return () => {};
      },
    },
    true,
    (e) => errors.push(e.message),
  );
  const hero = "joshyboy88";
  const order = (text, name = hero) => assert.ok(owner.chat(name, "!" + text), text);
  const advance = (to) => {
    while (tick < to) {
      owner.step();
      tick++;
    }
  };
  const state = () => r.unpackWorld(owner.snapshot(), names);
  try {
    await once(display.server, "listening");
    const pages = await openPages(browser, folder, owner.frame(), names, errors);
    const shot = sampleShot(pages, owner, publish, advance, hero);
    await shot("drop", 1590, 4, /carried/i);
    await shot("flood", 1826, 0, /#6 Heavy short blade/, "moss_and_mud");
    await shot("bank", 2050, 4, /stored/i);
    advance(5000);
    order("wear 4");
    await shot("wear", 5001, 4, /worn/i);
    order("give 5 " + hero, "pixel_pete");
    await shot("offer", 5002, 5, /Offered/i, "pixel_pete");
    order("accept 5");
    await shot("gift", 5003, 5, /Replaces #4/);
    order("wear 5");
    await shot("mismatch", 5004, 5, /Off-style/);
    order("store 5");
    await shot("store", 5005, 5, /stored/i);
    order("wear 4");
    advance(14068);
    for (const name of names) order("recall", name);
    for (const cmd of ["bow", "gather Opal", "push"]) order(cmd);
    await shot("field", 14578, null);
    await shot("fall", 14708, 0, /#4 short blade/);
    advance(17336);
    order("sword");
    advance(44411);
    // The tailored mantle fills the sixth gift space. Retire the spare bow.
    order("discard 5");
    const gear = state().crew;
    const weapon = (who, base) =>
      gear.find((m) => m.name === who).loot.find((p) => p.item.base === base).id;
    const short = weapon(hero, "short_blade"),
      long = weapon("E", "long_blade");
    order("wear " + short);
    order("give " + long + " " + hero, "E");
    order("accept " + long);
    const comparison = await shot("compare", 44412, long, new RegExp("Replaces #" + short));
    order("wear " + long);
    const swap = await shot("swap", 44413, long, /worn/i);
    assert.notEqual(comparison.portrait, swap.portrait);
    advance(48219);
    const hp = state().packs[0].health;
    await shot("contact", 48220, null);
    const after = state();
    assert.equal(after.crew.find((m) => m.name === hero).contact, tick);
    const damage = hp - after.packs[0].health;
    assert.match(comparison.card, new RegExp("Hit\\s+8 → " + damage + "\\s+\\+1 ▲"));
    assert.match(comparison.card, /Fire\s+1 → 0\s+−1 ▼/);
    console.log("Long blade contact", damage);
    await Promise.all(pages.map((p) => p.close()));
    assert.deepEqual(errors, []);
  } finally {
    const closed = once(display.server, "close");
    display.close();
    await closed;
    owner.stop();
  }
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
  const state = () => r.unpackWorld(owner.snapshot(), names, [], true);
  advance(13084);
  const crew = state().crew;
  const command = (i, text) => assert.ok(owner.chat(crew[i].name, "!" + text), text);
  const charmId = crew[10].loot.find((p) => p.item.base === "charm").id;
  for (const id of [1, 3, charmId]) {
    command(10, "give " + id + " " + crew[3].name);
    command(3, "accept " + id);
  }
  command(3, "wear 1");
  command(3, "wear " + charmId);
  const saved = owner.snapshot();
  owner.stop();
  owner = open();
  assert.equal(owner.snapshot(), saved);
  assert.ok(!state().crew[10].loot.some((p) => [1, 3, charmId].includes(p.id)));
  const initial = owner.snapshot();
  const errors = [];
  const display = load("broadcast").broadcast(owner, true, (e) => errors.push(e.message));
  try {
    await once(display.server, "listening");
    const pages = await openPages(browser, folder, initial, names, errors);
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
    const loaded = await check("reload", both, charmId);
    command(3, "store " + charmId);
    await sync(++tick);
    const coat = await check("coat", "padded_coat", 1);
    command(3, "wear 3");
    await sync(++tick);
    const swap = await check("swap", "padded_coat", 3);
    assert.ok(coat.portrait === swap.portrait);
    command(3, "store 3");
    await sync(++tick);
    const bare = await check("stored", "");
    command(3, "wear " + charmId);
    await sync(++tick);
    const charm = await check("charm", "charm", charmId);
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
    if (process.argv.includes("--styles")) return await styleVoyages(browser, folder);
    if (!process.argv.includes("--gear-only"))
      await compare(browser, folder, process.argv.includes("--baseline"));
    if (!process.argv.includes("--baseline")) await gearVoyage(browser, folder);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

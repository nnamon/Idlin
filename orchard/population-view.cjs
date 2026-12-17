const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { withBroadcast } = require("./lift-view.cjs");
const { valley, stepVoyage } = require("./runtime.cjs");

function stages(names) {
  const t = valley(names, true);
  t.voyage = true;
  const samples = new Map();
  while (t.tick < 8000 && samples.size < 6) {
    stepVoyage(t);
    if (t.tick === 329) samples.set("landing", t.tick);
    if (t.phase === "boarding" && !samples.has("boarding")) samples.set("boarding", t.tick + 65);
    if (t.expedition?.tick === 900) samples.set("field", t.tick);
    if (t.expedition?.tick === 2450) samples.set("siege", t.tick);
    if (!t.expedition && t.phase === "travel" && t.travel === 150) samples.set("deck", t.tick);
    if (t.phase === "unloading") samples.set("unloading", t.tick + 30);
  }
  assert.equal(samples.size, 6);
  if (names.length > 20) {
    if (names.length > 64) samples.set("winches", samples.get("siege") + 5);
    samples.set("quiet", 60);
    samples.set("gangway", 1810);
    samples.set("aboard", 1920);
  }
  if (names.length === 64) {
    samples.set("flood", 672);
    samples.set("hunt", 781);
    samples.set("loot", 5797);
  }
  if (process.argv.includes("--quay"))
    return new Map(
      ["quiet", "landing", "boarding", "gangway", "unloading"].map((stage) => [
        stage,
        samples.get(stage),
      ]),
    );
  return new Map([...samples].sort((a, b) => a[1] - b[1]));
}

// The fixture stops its clock to collect two lossless images per page.
// Give the next long poll time to span that deliberate pause. A failed
// connection still shows Signal lost and fails the comparison.
async function holdClock(page) {
  await page.evaluate(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms === 2500 ? 15000 : ms);
  });
}
async function inspect(scene) {
  if (scene === "winches") {
    const field = circuitControls.field;
    field.focus = [818, 419];
    field.zoom = 4;
  }
  playing = false;
  cancelAnimationFrame(request);
  elapsed = 99.99;
  await document.fonts.ready;
  await new Promise((resolve) => requestAnimationFrame(resolve));
  resize();
  // A resized band changes the room for map labels. Wait for its
  // ResizeObserver before measuring collisions at the new width.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const stroke = pen.stroke;
  let leaders = 0;
  pen.stroke = function (path) {
    if (
      path instanceof Path2D &&
      Math.abs(this.lineWidth - 1.2) < 0.001 &&
      this.strokeStyle.startsWith("rgba(246, 230, 189,")
    )
      leaders++;
    return stroke.apply(this, arguments);
  };
  draw();
  pen.stroke = stroke;
  // Repaint the pin shadow after resizing and after restoring Follow.
  {
    const pin = get("pin");
    get("locators").style.visibility = "hidden";
    pin.style.visibility = "hidden";
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    pin.style.visibility = "";
    get("locators").style.visibility = "";
  }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const band = get("crew-band");
  const box = band.getBoundingClientRect();
  const wash = getComputedStyle(band, "::before");
  const rows = Array.from(band.children);
  const world = circuitControls?.field ?? town;
  const figures = new Set(visible.map((u) => u.member.name));
  const company = world.crew.length > 20;
  if (rows.length !== (company ? 5 : world.crew.length) || figures.size !== world.crew.length)
    throw Error("Missing seat");
  if (company && rows.some((row) => row.getBoundingClientRect().right > box.right + 1))
    throw Error("Band overflow " + band.scrollWidth + "/" + band.clientWidth);
  const labels = company
    ? rows.map((r) => r.innerText)
    : rows.map((row, index) => {
        const member = world.crew[index];
        const [number, label] = row.children;
        if (
          !figures.has(member.name) ||
          Number(number.textContent) !== index + 1 ||
          label.textContent !== citizenLabel(member.name)
        )
          throw Error("Wrong seat " + index);
        const letters = document.createRange();
        letters.selectNodeContents(label);
        if (
          label.textContent.length <= 20 &&
          letters.getBoundingClientRect().right > row.getBoundingClientRect().right + 1
        )
          throw Error("Name overflow " + member.name);
        return row.innerText;
      });
  let longest = 0;
  if (company) {
    const layer = get("locators");
    const shield = get("shield-status");
    if (world !== town && world.tick === 2450) {
      if (
        !shield?.getBoundingClientRect().height ||
        shield.firstElementChild?.textContent !== world.siege.charge + "/" + world.siege.capacity ||
        shield.lastElementChild?.textContent !== String(world.siege.workers)
      )
        throw Error("Missing shield charge");
    } else if (world === town && !shield.hidden) throw Error("Stale shield charge");
    if (world === town && town.phase === "unloading") {
      const aboard = town.crew.filter((m) => {
        const { path, at } = m.transfer;
        const foot = path.points.findIndex(([x, y]) => x === 844 && y === 521);
        return foot >= 0 ? at > path.stops[foot] : path.points.at(-1)[1] < 522;
      }).length;
      if (rows[0].firstElementChild.innerText !== "Aboard " + aboard)
        throw Error("Incorrect landing count");
      const tag = Array.from(layer.querySelectorAll(".group:not([hidden])")).find((el) =>
        el.textContent.startsWith("Gangway "),
      );
      if (
        !tag &&
        town.crew.filter((m) =>
          m.transfer.path.points.some(
            ([x, y], j) => x === 844 && y === 521 && m.transfer.at > m.transfer.path.stops[j],
          ),
        ).length >= 3
      )
        throw Error("Missing gangway tag");
      if (tag) {
        const rect = tag.getBoundingClientRect(),
          bounds = layer.getBoundingClientRect();
        const x = (((rect.left + rect.right) / 2 - bounds.left) * 1920) / bounds.width;
        const y = (((rect.top + rect.bottom) / 2 - bounds.top) * 1080) / bounds.height;
        if (Math.hypot(x - 827, y - 447) > 130) throw Error("Detached gangway tag");
      }
    }
    if (rows.slice(1).some((row) => row.querySelector("b")))
      throw Error("Cargo inherited meter styling");
    const marks = [...layer.querySelectorAll("[data-key]:not([hidden])")];
    if (marks.length > 8 || new Set(marks.map((m) => m.dataset.key)).size !== marks.length)
      throw Error("Crowd labels");
    if (selected && rows[1].dataset.key !== selected.name) throw Error("Follow lost");
    if (box.height > innerHeight * 0.17 || box.width > innerWidth * 0.32)
      throw Error("Activity strip too large");
    if (marks.length && !leaders) throw Error("Missing leader stroke");
    const frame = layer.getBoundingClientRect();
    const camera = circuitControls?.field ? basinCamera(world) : { west: 0, north: 0, zoom: 1 };
    const boxes = Array.from(layer.querySelectorAll("span:not([hidden])"), (el) =>
      el.getBoundingClientRect(),
    );
    for (const unit of visible) {
      const ratio = frame.width / 1920;
      const x = frame.left + (unit.left - camera.west) * camera.zoom * ratio;
      const y = frame.top + (unit.base - camera.north) * camera.zoom * ratio;
      const h = (circuitControls?.field ? 36 * camera.zoom : unit.size * 73) * ratio;
      if (
        selected === unit.member &&
        x >= frame.left &&
        x <= frame.right &&
        y >= frame.top &&
        y <= frame.bottom &&
        !marks.some((m) => m.dataset.key === selected.name)
      )
        throw Error("Missing follow marker");
      for (const b of boxes) {
        const w = Math.max(0, Math.min(x + 0.24 * h, b.right) - Math.max(x - 0.24 * h, b.left));
        const overlap = Math.max(0, Math.min(y, b.bottom) - Math.max(y - h, b.top));
        if (w * overlap > 0.25 * 0.48 * h * h) throw Error("Covered figure " + unit.member.name);
      }
      const mark = marks.find((m) => m.dataset.key === unit.member.name);
      if (!mark) continue;
      const b = mark.getBoundingClientRect();
      const scale = frame.width / 1920;
      const dx =
        (unit.left - camera.west) * camera.zoom * scale - (b.left + b.right) / 2 + frame.left;
      const dy =
        (unit.base - camera.north) * camera.zoom * scale - (b.top + b.bottom) / 2 + frame.top;
      const height = (circuitControls?.field ? 36 * camera.zoom : unit.size * 73) * scale;
      longest = Math.max(longest, Math.hypot(dx, Math.min(Math.abs(dy), Math.abs(dy - height))));
    }
  }
  const stations = world.crew
    .filter((m) => (world === town ? false : tendingWard(m, world.tick)))
    .map((m) => wardStation(m.index, world.crew.length));
  for (const [i, [x, y]] of stations.entries())
    for (const [u, v] of stations.slice(0, i))
      if (Math.hypot(x - u, y - v) < 18) throw Error("Overlapping winches");
  return {
    bounds: [box.x, box.y, box.width, box.height],
    plates: get("locators").querySelectorAll("[data-key]:not([hidden])").length,
    positions: visible.map((u) => [u.member.name, u.left, u.base]),
    height: company ? box.height : box.height - parseFloat(wash.top) - parseFloat(wash.bottom),
    labels,
    tick: town.tick,
    stations: stations.length,
    longest,
  };
}

async function checkKeys(page, names) {
  await page.keyboard.press("/");
  await page.keyboard.insertText(names.at(-1));
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => selected?.name), names.at(-1));
  if (names.length >= 64)
    for (const name of names) {
      await page.keyboard.press("/");
      await page.keyboard.insertText(name);
      await page.keyboard.press("Enter");
      assert.equal(
        await page.evaluate(() => {
          draw();
          return get("crew-band").children[1].dataset.key;
        }),
        name,
      );
    }
  for (const key of ["Tab", "f"]) {
    for (const name of names) {
      await page.keyboard.press(key);
      assert.equal(await page.evaluate(() => selected?.name), name, key + " missed " + name);
    }
  }
  await page.keyboard.press("/");
  await page.keyboard.insertText(names[0].slice(0, -1));
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => selected?.name), names[0]);
  await page.keyboard.press("Escape");
}

async function arrival(browser, folder) {
  const { readCrew } = require("./crew.cjs");
  const { openVoyage } = require("./clock.cjs");
  const { broadcast } = require("./broadcast.cjs");
  const { once } = require("node:events");
  const file = path.join(folder, "company.json");
  const citizens = Array.from({ length: 63 }, (_, i) => ({
    id: String(i).padStart(2, "0"),
    name: "Crew" + String(i + 1).padStart(2, "0"),
  }));
  fs.writeFileSync(file, JSON.stringify({ streamer: "00", citizens }));
  const crew = readCrew(file);
  const open = () => openVoyage(crew.names, path.join(folder, "owner"), undefined, crew);
  let owner = open();
  for (let i = 1; i < 329; i++) owner.step();
  assert.ok(owner.join("new", "Marigold"));
  assert.ok(!owner.join("extra", "Dahlia"));
  for (let i = 0; i < 6000 && !owner.arrivals().length; i++) owner.step();
  assert.deepEqual(owner.arrivals(), ["Marigold"]);
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let display;
  async function connect() {
    display = broadcast(owner, true, (e) => errors.push(e.message));
    await once(display.server, "listening");
    await page.goto("http://127.0.0.1:4320/");
    await page.waitForFunction(() => window.built && visible.length === 64);
  }
  async function shot(stage, label) {
    const live = new Map();
    for (const width of [1920, 1280]) {
      await page.setViewportSize({ width, height: (width * 9) / 16 });
      await page.evaluate(inspect);
      const state = await page.evaluate(() => {
        const last = town.crew.at(-1);
        return [
          selected === last,
          last.index,
          get("current-name").innerText,
          get("crew-band").querySelector(".tracked").classList.contains("recent"),
          last.huntPlan ?? null,
        ];
      });
      assert.deepEqual(state, [true, 63, label, true, stage === "restart" ? "first" : null]);
      assert.ok(await page.locator("#save-status").isHidden());
      live.set(
        width,
        await page.screenshot({ path: "orchard/dist/crew-64-" + stage + "-" + width + ".png" }),
      );
    }
    const replay = await browser.newPage({ reducedMotion: "reduce" });
    try {
      await replay.addInitScript(
        (data) => {
          window.orchardStream = data;
        },
        {
          initial: owner.snapshot(),
          names: owner.names,
          labels: owner.labels,
          arrivals: owner.arrivals(),
        },
      );
      await replay.goto(
        require("node:url").pathToFileURL(path.join(__dirname, "index.html")).href + "?voyage",
      );
      await replay.waitForFunction(() => window.built);
      await replay.keyboard.press("/");
      await replay.locator("#query").fill(label);
      await replay.keyboard.press("Enter");
      for (const [width, frame] of live) {
        await replay.setViewportSize({ width, height: (width * 9) / 16 });
        await replay.evaluate(inspect);
        const copy = await replay.screenshot();
        if (!frame.equals(copy)) {
          fs.writeFileSync("orchard/dist/crew-64-" + stage + "-" + width + "-replay.png", copy);
          throw Error(stage + " replay " + width);
        }
      }
    } finally {
      await replay.close();
    }
  }
  try {
    await connect();
    await page.keyboard.press("/");
    await page.locator("#query").fill("mari");
    await page.keyboard.press("Enter");
    await shot("arrival", "Marigold");
    const session = await page.evaluate(() => stream.session);
    assert.ok(owner.rename("new", "Honeysuckle", 1));
    await page.waitForFunction(
      (old) => window.built && stream.session !== old && selected,
      session,
    );
    await shot("rename", "Honeysuckle");
    await page.keyboard.press("/");
    await page.locator("#query").fill("honey");
    assert.equal(await page.getByRole("option").count(), 1);
    await page.keyboard.press("Enter");
    assert.ok(owner.chat("Honeysuckle", "!hunt first"));
    assert.ok(!owner.chat("Marigold", "!hunt second"));
    owner.step();
    const expected = owner.snapshot();
    owner.stop();
    display.close();
    owner = open();
    assert.equal(owner.snapshot(), expected);
    await connect();
    await shot("restart", "Honeysuckle");
    for (const age of [299, 300]) {
      const tick = await page.evaluate(() => town.crew.at(-1).joinedAt);
      const now = await page.evaluate(() => town.tick);
      for (let i = now; i < tick + age; i++) owner.step();
      await page.waitForFunction((value) => town.tick === value, tick + age);
      assert.equal(await page.locator("#crew-band .recent").count(), age === 299 ? 1 : 0);
    }
    assert.deepEqual(errors, []);
    console.log(
      "Seat 64 kept Follow, the new name and hunt order through reload. Ring expired after 300 ticks.",
    );
  } finally {
    await page.close();
    display?.close();
    owner.stop();
  }
}

function likenesses() {
  const faces = Map.groupBy(town.crew, (m) => m.look.face);
  const group = [...faces.values()].sort((a, b) => b.length - a.length)[0];
  const board = document.createElement("canvas");
  board.width = 1280;
  board.height = 250;
  const ink = board.getContext("2d");
  ink.fillStyle = "#243537";
  ink.fillRect(0, 0, board.width, board.height);
  const prior = selected;
  for (const [i, m] of group.entries()) {
    selected = m;
    showLikeness(m);
    const left = ((i + 0.5) * 1280) / group.length;
    ink.drawImage(get("likeness"), left - 90, 5, 130, 130);
    const cycle = atlas.frames[m.look.face][atlas.modes * 2];
    dressedPose(m, cycle[6], 0, cycle);
    ink.drawImage(outfits.get(m).layer, left - 120, 5, 320, 256);
  }
  selected = prior;
  draw();
  return { count: group.length, image: board.toDataURL() };
}

function motion({ crop: [x, y, w, h], snapshots }) {
  const frames = document.createElement("canvas");
  frames.width = w * 8;
  frames.height = h * 12;
  const ink = frames.getContext("2d");
  const ratio = canvas.width / 1920;
  if (circuitControls) {
    circuitControls.field.zoom = 4;
    circuitControls.field.focus = [772, 360];
  }
  let prior;
  for (let i = 0; i < 96; i++) {
    if (i && !(i % 2)) {
      if (!stream.receive(snapshots[i / 2 - 1])) throw Error("Lost motion frame");
    }
    elapsed = (i % 2) * 50;
    draw();
    if (circuitControls) {
      const unit = visible.find((u) => u.member.index === 49);
      const { west, north, zoom } = basinCamera(circuitControls.field);
      const left = (unit.left - west) * zoom,
        base = (unit.base - north) * zoom;
      if (left < x || left > x + w || base < y || base > y + h)
        throw Error("Off stair sheet " + [left, base]);
      if (
        prior &&
        Math.hypot(prior.left - unit.left, prior.base - unit.base) > deckPace / 2 + 0.001
      )
        throw Error("Stair jump " + i);
      prior = { left: unit.left, base: unit.base };
    }
    ink.drawImage(
      canvas,
      x * ratio,
      y * ratio,
      w * ratio,
      h * ratio,
      (i % 8) * w,
      Math.floor(i / 8) * h,
      w,
      h,
    );
  }
  return frames.toDataURL("image/webp", 0.97);
}

// Yield between batches so the transport can deliver intermediate frames.
function playback(advance) {
  let current = 1;
  return async (tick) => {
    while (current < tick) {
      // A pending poll gets the first step of a batch and the next poll
      // gets the last. Avoid a one- or two-step tail that could also
      // deliver the preceding gait tick only to the live page.
      current = tick - current <= 202 ? tick : current + 200;
      advance(current);
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
}

async function actions(browser, folder) {
  const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  await withBroadcast(
    browser,
    process.cwd(),
    names,
    path.join(folder, "actions"),
    async ({ pages, advance, owner }) => {
      const [live, replay] = pages;
      await holdClock(live);
      const write = (file, url) =>
        fs.writeFileSync("orchard/dist/crew-64-" + file, Buffer.from(url.split(",")[1], "base64"));
      const gear = [];
      const expedition = stages(names).get("field") - 900;
      const play = playback(advance);
      for (const [stage, tick, follow, crop] of [
        ["hunt", 727],
        ["gangway", 1672, null, [620, 280, 320, 270]],
        ["stair", expedition + 957, null, [930, 455, 390, 250]],
        ["contact", expedition + 2120],
        ["breach", expedition + 2163],
        ["bench", expedition + 2815, "Demo57"],
        ["stored", expedition + 2816, "Demo44"],
        ["worn", expedition + 2817, "Demo44"],
      ]) {
        if (Boolean(crop) !== process.argv.includes("--motion")) continue;
        if (stage === "breach")
          for (const name of names) assert.ok(owner.chat(name, "!gather Pitch"));
        if (stage === "worn") assert.ok(owner.chat(follow, "!wear 17"));
        await play(tick);
        assert.ok(await replay.evaluate((snapshot) => stream.receive(snapshot), owner.snapshot()));
        await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, tick);
        if (crop) {
          await replay.setViewportSize({ width: 1920, height: 1080 });
          await replay.evaluate(inspect);
          // Public frames omit the owner's scheduling queue. Step the real owner.
          const snapshots = Array.from({ length: 47 }, (_, i) => {
            advance(tick + i + 1);
            return owner.snapshot();
          });
          write(stage + ".webp", await replay.evaluate(motion, { crop, snapshots }));
          continue;
        }
        const images = new Map();
        for (const page of pages) {
          if (follow && stage !== "worn") {
            await page.keyboard.press("/");
            await page.locator("#query").fill(follow);
            await page.keyboard.press("Enter");
          }
          const result = await page.evaluate(() => {
            const m = selected;
            return [
              m?.name,
              m?.action,
              !!(m && dressedLook(m).wornCoat),
              town.expedition?.siege.breaches,
            ];
          });
          if (follow) assert.equal(result[0], follow);
          if (stage === "contact")
            assert.equal(await page.evaluate(() => town.expedition.tick), 2120);
          if (stage === "worn")
            assert.ok(
              await page.evaluate(
                () =>
                  outfits.get(selected).gear.includes(":coat") &&
                  get("likeness").dataset.appearance.includes(":coat"),
              ),
            );
          if (stage === "bench") assert.equal(result[1], "Setting glass");
          if (stage === "breach") assert.ok(result[3] > 0);
          assert.equal(result[2], stage === "worn");
          for (const width of [1920, 1280]) {
            await page.setViewportSize({ width, height: (width * 9) / 16 });
            await page.evaluate(inspect);
            if (!(await page.locator("#save-status").isHidden()))
              throw Error("Signal lost at " + stage);
            const shot = await page.screenshot();
            if (page === live) images.set(width, shot);
            else if (!images.get(width).equals(shot)) {
              fs.writeFileSync("orchard/dist/crew-64-" + stage + "-" + width + "-replay.png", shot);
              throw Error(stage + " replay " + width);
            }
            fs.writeFileSync("orchard/dist/crew-64-" + stage + "-" + width + ".png", shot);
          }
        }
        if (stage === "hunt") {
          const sheet = await replay.evaluate(likenesses);
          assert.equal(sheet.count, 5);
          write("likenesses.png", sheet.image);
        }
        if (stage === "stored" || stage === "worn") {
          gear.push(
            await replay.evaluate(() => [get("likeness").toDataURL(), outfits.get(selected).gear]),
          );
        }
        console.log(stage, tick);
      }
      if (process.argv.includes("--motion")) return;
      for (const i of [0, 1]) assert.ok(gear[0][i] !== gear[1][i], "Outfit failed to change");
    },
  );
}

async function run() {
  const folder = fs.mkdtempSync(path.join(tmpdir(), "population-"));
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    if (process.argv.includes("--actions") || process.argv.includes("--motion"))
      return await actions(browser, folder);
    if (process.argv.includes("--join")) return await arrival(browser, folder);
    if (process.argv.length === 2) await arrival(browser, folder);
    const follow = process.argv.includes("--follow");
    const mixed = process.argv.includes("--mixed");
    const controls = process.argv.includes("--controls");
    const checks = new Map();
    for (const source of controls ? ["captures/spotlight-main", "."] : ["."]) {
      for (const size of process.argv.includes("--quay")
        ? [100]
        : mixed || follow
          ? [64]
          : controls
            ? [15, 20]
            : process.argv.length > 2
              ? process.argv.slice(2).map(Number)
              : [15, 20, 21, 32, 48, 64]) {
        const names = Array.from(
          { length: size },
          (_, i) => "Demo" + String(i + 1).padStart(2, "0"),
        );
        if (mixed)
          names.splice(
            0,
            16,
            ...require("./crew.cjs").readCrew().names,
            "SilverBirch".padEnd(25, "e"),
          );
        await withBroadcast(
          browser,
          path.resolve(source),
          names,
          path.join(folder, "world" + size + (source === "." ? "" : "-main")),
          async ({ owner, pages, advance }) => {
            const [live, replay] = pages;
            await holdClock(live);
            const play = playback(advance);
            if (follow)
              for (const page of pages) {
                await page.keyboard.press("/");
                await page.locator("#query").fill("Demo32");
                await page.keyboard.press("Enter");
                assert.equal(await page.evaluate(() => selected?.name), "Demo32");
              }
            for (const [scene, tick] of stages(names)) {
              // Let the live page load the scene before holding the owner
              // on the comparison tick. Its long poll expires after 2.5s.
              await play(tick - 1);
              assert.ok(await replay.evaluate((data) => stream.receive(data), owner.snapshot()));
              await live.waitForFunction((t) => town.tick === t, tick - 1);
              if (scene === "flood" && !mixed) {
                for (const name of names.slice(42, 47).reverse())
                  assert.ok(owner.chat(name, "!where"));
              }
              await play(tick);
              await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, tick);
              if (scene === "flood" && !mixed) {
                assert.equal(await live.locator("#locators .called:visible").count(), 4);
                assert.equal(await live.locator("#crew-band .alert").innerText(), "In danger 52");
              }
              const pairs = new Map();
              for (const page of pages)
                for (const width of [1920, 1280]) {
                  const height = (width * 9) / 16;
                  const { results, images } = pairs.get(width) ?? { results: [], images: [] };
                  pairs.set(width, { results, images });
                  const key = [
                    follow ? "follow" : mixed ? "mixed" : "crew",
                    size,
                    scene,
                    width,
                  ].join("-");

                  if (page === replay && width === 1920)
                    assert.ok(
                      await replay.evaluate((data) => stream.receive(data), owner.snapshot()),
                    );
                  await page.setViewportSize({ width, height });
                  results.push(await page.evaluate(inspect, scene));
                  if (!(await page.locator("#save-status").isHidden()))
                    throw Error(key + " signal lost");
                  images.push(await page.screenshot({ type: "png" }));
                  if (page === live) continue;
                  assert.deepEqual(results[0], results[1], key);
                  assert.equal(results[0].tick, tick);
                  if (size > 20)
                    assert.ok(Math.abs(results[0].height - (170 * width) / 1920) < 1, key);
                  if (controls) {
                    const hash = (data) =>
                      require("node:crypto").createHash("sha256").update(data).digest("hex");
                    const control = [hash(owner.snapshot()), hash(images[0]), results[0].height];
                    if (source !== ".") checks.set(key, control);
                    else assert.deepEqual(control, checks.get(key), key + " changed from main");
                  }
                  fs.writeFileSync(
                    path.join("orchard/dist", key + (source === "." ? "" : "-main") + ".png"),
                    images[0],
                  );
                  if (!images[0].equals(images[1])) {
                    fs.writeFileSync(path.join("orchard/dist", key + "-replay.png"), images[1]);
                    throw Error(key + " replay mismatch");
                  }
                  console.log(
                    key,
                    tick,
                    results[0].height,
                    results[0].stations,
                    results[0].longest,
                    results[0].plates,
                    results[0].bounds.join(","),
                  );
                }
            }
            if (size > 20 && !mixed && !follow) await checkKeys(replay, [...names].sort());
          },
        );
      }
    }
  } finally {
    await browser.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

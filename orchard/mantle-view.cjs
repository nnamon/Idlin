const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const { tmpdir } = require("node:os");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

function samples(load, court, jewel, make) {
  const groups = [];
  const r = load("runtime");
  function run(size, name, save) {
    const names = Array.isArray(size)
      ? size
      : Array.from({ length: size }, (_, i) => "Demo" + (i + 1));
    const open = (s) => load("clock").localClock(names, s, null, undefined, true);
    let owner = open(save);
    const start = owner.frame();
    const shots = [];
    const group = { names, start, shots };
    groups.push(group);
    let tick = JSON.parse(start).town.tick;
    function advance(to) {
      while (tick < to) {
        owner.step();
        tick++;
      }
    }
    function order(text, who = name) {
      assert.ok(owner.chat(who, "!" + text), who + " " + text);
    }
    function restart() {
      const before = owner.snapshot();
      owner = open(before);
      assert.equal(owner.snapshot(), before);
    }
    function shot(to, stage, item, pattern, who = name) {
      advance(to);
      const snapshot = owner.snapshot();
      const frame = owner.frame();
      assert.equal(owner.snapshot(), snapshot);
      shots.push({ stage, tick, frame, item, pattern, who });
    }
    return {
      group,
      advance,
      order,
      shot,
      restart,
      save: () => owner.snapshot(),
      state: () => r.unpackWorld(owner.snapshot(), names),
      refuse: (who, text) => assert.ok(!owner.chat(who, "!" + text)),
    };
  }
  if (make) {
    require("./make-view.cjs")(run, r);
    return groups;
  }
  if (jewel) {
    require("./jewel-view.cjs")(run, r);
    return groups;
  }
  if (court) {
    require("./court-view.cjs")(run, r);
    return groups;
  }
  const winter = run(3, "Demo3");
  winter.shot(6245, "pelt", 0, /Tawny lynx pelt/i);
  winter.shot(7006, "fitting-before", 0, /Tawny lynx pelt/i);
  winter.restart();
  winter.shot(7007, "fitting", 1, /Tawny mantle/i);
  winter.shot(7007, "fitting-kit", 0, /#1 Tawny mantle/i);
  const first = winter.save();
  winter.shot(23349, "winter", 0, /Silver lynx pelt/i);
  winter.shot(23826, "upgrade-before", 1, /Tawny mantle/i);
  const old = JSON.parse(winter.save());
  old.equipment[2].bag = old.equipment[2].bag.filter((p) => p.id !== 1);
  delete old.town.nextRoll;
  delete old.town.tailored;
  const legacy = run(3, "Demo3", JSON.stringify(old));
  legacy.shot(23826, "legacy", 0, /Tawny mantle/i);
  winter.shot(23827, "upgrade", 1, /Silver mantle/i);
  const full = run(3, "Demo3", winter.save());
  full.order("store 1");
  full.order("give 1 Demo1");
  for (const id of [6, 9, 10]) {
    full.order("give " + id + " Demo1");
    full.order("accept " + id, "Demo1");
  }
  full.refuse("Demo1", "accept 1");
  full.shot(23828, "full", 10, /Full/, "Demo1");
  winter.order("mantle");
  winter.shot(23828, "collar", 1, /worn/i);
  winter.order("store 1");
  winter.shot(23829, "store", 1, /stored/i);
  winter.order("wear 1");
  winter.shot(23830, "wear", 1, /worn/i);
  winter.order("store 1");
  winter.order("give 1 Demo1");
  winter.shot(23831, "offer", 1, /Offered\s+Demo1/i);
  winter.restart();
  winter.shot(23831, "restart", 1, /Offered\s+Demo1/i);
  winter.order("accept 1", "Demo1");
  winter.shot(23832, "accept", 1, /stored/i, "Demo1");
  winter.order("wear 1", "Demo1");
  winter.shot(23833, "recipient", 1, /worn/i, "Demo1");
  winter.shot(23834, "donor", 0, null);
  const second = run(3, "Demo3", first);
  second.order("store 1");
  second.shot(23831, "replacement", 1, /Replaces #11/);
  second.advance(35114);
  for (const missed of [false, true]) {
    const label = missed ? "missed" : "fall";
    const loss = run(3, "Demo3", second.save());
    for (const who of ["Demo1", "Demo2", "Demo3"]) loss.order("recall", who);
    const scout = loss.state().expedition.crew[2];
    if (missed)
      loss.advance(35114 + r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20);
    for (const cmd of ["bow", "gather Opal", "push"]) loss.order(cmd);
    const probe = loss.state();
    while (!probe.expedition.crew[2].lostKit) r.stepVoyage(probe);
    loss.shot(probe.tick - 1, label + "-before", 0);
    loss.shot(probe.tick, label, 0, /#11 Silver mantle/i);
    loss.shot(35114 + r.basinDeadline + 1, label + "-return", 1, /stored/i);
  }
  const drive = run(15, "Demo7");
  drive.shot(18009, "boar", 0, /mantle/i);
  drive.shot(18016, "recovered", 0, /mantle/i);
  const flood = run(10, "Demo1");
  flood.advance(14242);
  flood.order("hunt second");
  flood.shot(21196, "flood-before", 0, /mantle/i);
  flood.shot(21197, "flood", 0, /mantle/i);
  return groups;
}
async function inspect({ who, item, stage }) {
  if (!orders.hidden) toggleOrders(true);
  elapsed = 0;
  draw();
  const field = circuitControls?.field;
  selected = (field ?? town).crew.find((m) => m.name === who);
  draw();
  if (field) {
    const u = visible.find((u) => u.member === selected);
    field.focus = [u.left, u.base - 22];
    field.zoom = 4;
    draw();
  }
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
  draw();
  // Repaint the transformed name plates after switching viewport widths,
  // as in hud-view. Compare the complete frame with every plate visible.
  const paint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const labels = [get("pin"), get("locators")];
  for (const el of labels) el.style.visibility = "hidden";
  await paint();
  for (const el of labels) el.style.visibility = "";
  await paint();
  if (["fall", "missed", "flood"].includes(stage) && !item) {
    const ledger = orders.querySelector("section");
    const lost = [...ledger.querySelectorAll("dt")].find((el) => el.textContent === "Lost gear");
    if (!lost) throw Error("Missing flood receipt");
    const end = lost.parentElement.getBoundingClientRect().bottom;
    ledger.scrollTop += Math.max(0, Math.ceil(end - ledger.getBoundingClientRect().bottom));
  }
  const layer = outfits.get(selected).layer;
  const copy = document.createElement("canvas");
  copy.width = layer.width;
  copy.height = layer.height;
  copy.getContext("2d").drawImage(layer, 0, 0);
  const b = orders.getBoundingClientRect();
  return {
    gait: steps.get(selected)?.start,
    pose: copy.toDataURL(),
    portrait: get("likeness").toDataURL(),
    card: orders.innerText,
    activity: get("activity").innerText,
    hints: [...orders.querySelectorAll("[title]")].map((n) => n.title),
    box: [b.left, b.top, b.width, b.height],
  };
}
async function run() {
  const court = process.argv.includes("--court");
  const jewel = process.argv.includes("--jewel");
  const make = process.argv.includes("--make");
  const prefix = make ? "make" : jewel ? "jewel" : court ? "court" : "mantle";
  const dir = fs.mkdtempSync(path.join(tmpdir(), "mantle-"));
  const folder = path.join(dir, "Idlin");
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    portable(folder);
    const sheet = await browser.newPage();
    const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
    const errors = [];
    const beforeConversion = new Map();
    const controls = new Map();
    for (const { names, shots, start, labels } of samples(load, court, jewel, make)) {
      if (
        jewel &&
        process.argv.includes("--layers") &&
        !shots.some((s) => ["layers", "legacy", "flood"].includes(s.stage))
      )
        continue;
      let current = start,
        publish;
      const display = load("broadcast").broadcast(
        {
          names,
          labels,
          arrivals: () => [],
          attach(receive) {
            publish = () => receive(current);
            publish();
            return () => {};
          },
        },
        true,
        (e) => errors.push(e.message),
      );
      try {
        await once(display.server, "listening");
        const page = async (replay) => {
          const p = await browser.newPage({
            viewport: { width: 1920, height: 1080 },
            reducedMotion: "reduce",
          });
          p.on("pageerror", (e) => {
            errors.push(e.message);
            console.error(e.message);
          });
          // The owner pauses while a fresh replay builds and both widths
          // are photographed. Keep the real long poll open during that pause.
          if (!replay)
            await p.addInitScript(() => {
              const timeout = AbortSignal.timeout.bind(AbortSignal);
              AbortSignal.timeout = (ms) => timeout(ms === 2500 ? 60000 : ms);
            });
          if (replay) {
            await p.route("**/*", (route) =>
              route.fulfill({
                path: path.join(folder, "orchard", new URL(route.request().url()).pathname),
              }),
            );
            await p.addInitScript(
              (data) => {
                window.orchardStream = data;
              },
              { initial: current, names, labels, arrivals: [] },
            );
          }
          await p.goto(replay ? "http://orchard.test/index.html?voyage" : "http://127.0.0.1:4320/");
          await p.waitForFunction(() => window.built && visible.length === streamNames.length);
          return p;
        };
        if (
          process.argv.includes("--losses") &&
          !shots.some((s) => ["fall", "missed", "flood"].includes(s.stage))
        )
          continue;
        const onlyLegacy = process.argv.includes("--legacy");
        const compare = (s) => [jewel ? "layers" : "upgrade-before", "legacy"].includes(s.stage);
        if (onlyLegacy && !shots.some(compare)) continue;
        const live = await page(false);
        for (const { stage, tick, frame, item, pattern, who } of shots) {
          if (current !== frame) {
            current = frame;
            publish();
          }
          await live.waitForFunction((t) => town.tick === t, tick);
          if (onlyLegacy && !compare({ stage })) continue;
          const replay = await page(true);
          for (const width of [1920, 1280]) {
            const [a, b] = await Promise.all(
              [live, replay].map(async (p) => {
                await p.setViewportSize({ width, height: (width * 9) / 16 });
                await p.evaluate(
                  () =>
                    new Promise((resolve) =>
                      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
                    ),
                );
                return p.evaluate(inspect, { who, item, stage });
              }),
            );
            assert.equal(a.card, b.card, stage);
            if (make) {
              assert.equal(a.activity, b.activity, stage);
              assert.deepEqual(a.hints, b.hints, stage);
              if (stage.endsWith("rename-kit")) assert(a.hints.includes("Woven by Reed"));
              const key = stage.replace(/^control-/, "") + width;
              if (/^(held-|late-edit)/.test(key)) {
                const evidence = [frame, a.card, a.activity, a.pose, a.portrait];
                if (stage.startsWith("control-")) controls.set(key, evidence);
                else assert.deepEqual(evidence, controls.get(key), stage);
              }
              const privateText =
                /"plans"|"(?:applied|context)"\s*:|(?:weave|glass) if |orders[<>=]|held[<>=]|iron[<>=]|volunteer/i;
              assert.doesNotMatch(frame, privateText);
              for (const viewer of [live, replay])
                assert.doesNotMatch(
                  await viewer.evaluate(
                    () =>
                      document.body.innerText +
                      " " +
                      [...document.querySelectorAll("[title],[aria-label]")]
                        .flatMap((el) => [el.title, el.getAttribute("aria-label")])
                        .join(" "),
                  ),
                  privateText,
                );
            }
            if (stage === (jewel ? "layers" : "upgrade-before") || stage === "both")
              beforeConversion.set(width, a);
            if (stage === "legacy") {
              const original = beforeConversion.get(width);
              assert.ok(
                a.pose === original.pose && a.portrait === original.portrait,
                "Legacy appearance at " + width,
              );
            }
            assert.ok(
              a.pose === b.pose && a.portrait === b.portrait,
              [stage, width, a.pose === b.pose, a.portrait === b.portrait, a.gait, b.gait].join(
                " ",
              ),
            );
            assert.doesNotMatch(a.card, /undefined/);
            if (pattern) assert.match(a.card, pattern);
            if (!court && stage === "donor") assert.doesNotMatch(a.card, /mantle/i);
            if (stage === "fitting-kit") assert.doesNotMatch(a.card, /lynx pelt/i);
            assert.ok(await live.locator("#save-status").isHidden(), stage + " disconnected");
            const file = "orchard/dist/" + prefix + "-" + stage + "-" + width + ".jpg";
            const pixels = await live.screenshot({ path: file, quality: 95 });
            if (stage === "restart")
              assert.ok(
                pixels.equals(fs.readFileSync(file.replace("-restart-", "-offer-"))),
                "offer changed on restart",
              );
            if (width === 1920) {
              const png = await live.screenshot();
              const strip = await sheet.evaluate(
                async ({ pose, portrait, box, shot }) => {
                  const panel = document.createElement("canvas");
                  const [x, y, w, h] = box;
                  panel.width = Math.ceil(w) + 480;
                  panel.height = Math.max(300, Math.ceil(h));
                  const ink = panel.getContext("2d");
                  ink.fillStyle = "#3a4244";
                  ink.fillRect(0, 0, panel.width, panel.height);
                  for (const src of [shot, portrait, pose]) {
                    const image = new Image();
                    image.src = src;
                    await image.decode();
                    if (src === shot) ink.drawImage(image, x, y, w, h, 0, 0, w, h);
                    else
                      ink.drawImage(
                        image,
                        w + (src === pose ? 320 : 96) - image.width / 2,
                        (panel.height - image.height) / 2,
                      );
                  }
                  return panel.toDataURL();
                },
                { ...a, shot: "data:image/png;base64," + png.toString("base64") },
              );
              fs.writeFileSync(
                "orchard/dist/" + prefix + "-" + stage + "-strip.png",
                Buffer.from(strip.split(",")[1], "base64"),
              );
            }
          }
          await replay.close();
          console.log(stage, tick);
        }
        await live.close();
      } finally {
        const closed = once(display.server, "close");
        display.close();
        await closed;
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

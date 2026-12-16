const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { pathToFileURL } = require("node:url");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

const rule = "!retreat hp <= 3";
const safe = "!retreat hp < 1";
const fight = "Fighting";
const hurt = "!rule hurt return if hp<=3";
const cases = [
  ["tactic", [hurt], 2860, "Rule return", "0 banked"],
  ["tactic-recall", [hurt, "!recall"], 2860, "Recalled", "0 banked"],
  ["tactic-resume", ["!rule hurt resume if hp<=3"], 2860, fight, "Opal"],
  ["tactic-rename", [hurt], 2860, "Rule return", "0 banked"],
  ["default", [], 2820, fight, "Opal"],
  ["active", [rule], 2820, fight, "Retreat rule"],
  ["hit", [], 2840, "Wounded", "Opal"],
  ["stagger", [rule], 2840, "Wounded", "Retreat rule"],
  ["stay", [], 2860, fight, "Opal"],
  ["early", [rule], 2860, "Rule return", "0 banked"],
  ["fault", ["!retreat 1 / 0"], 2860, "Rule fault", "0 banked"],
  ["recall", [rule, "!recall"], 2860, "Recalled", "0 banked"],
  ["queue", [rule, "!gather Pears"], 2860, "Rerouting", "Next  Pears"],
  ["reset", [rule, "!retreat default"], 2860, fight, "Opal"],
  ["limit", [safe], 2910, "Wound limit", "0 banked"],
  ["push", [safe, "!push"], 2860, fight, "Pushing"],
  ["fatal", [safe, "!push"], 2900, "Wounded", "Fatal hit"],
  ["pursuit", [rule], 2870, "Fleeing", "Pursued"],
  ["leap", [safe], 2945, "Fleeing", "Fatal hit"],
];

function inspect() {
  if (selected?.site.springDrake && selected.state === "fight" && selected.site.hp) {
    const field = circuitControls.field;
    const { west, north, zoom } = basinCamera(field);
    const site = selected.site;
    const [left, base] = site.road.points.at(-1);
    const pose = drakeBeat(
      site,
      field.tick + elapsed / 100,
      site.target ? basinAim(site.target) : null,
      site.west ? -62 : 62,
      0,
      0,
      0,
      0,
      commonDrakeSize,
    );
    const x = (left + 0.55 * pose.left - west) * zoom;
    const y = (base + 0.55 * (pose.base - pose.lift) - north) * zoom + 10;
    if (!combatBounds.some((bar) => bar.h === 7 && Math.hypot(bar.x - x, bar.y - y) < 1))
      throw Error("Drake health bar separated from pose");
  }
  const boxes = ["follow", "crew-band", "log", "pin"].map((id) => get(id).getBoundingClientRect());
  for (const [i, a] of boxes.entries()) {
    if (a.left < 0 || a.top < 0 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1)
      throw Error("outside HUD");
    for (const b of boxes.slice(i + 1))
      if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
        throw Error("HUD overlap");
  }
  const pin = boxes[3];
  for (const el of document.querySelectorAll(
    "#finder,.where,.party,#locators span:not([hidden])",
  )) {
    const box = el.getBoundingClientRect();
    const gap = el.id === "finder" ? 10 : 0;
    if (
      box.width &&
      pin.left < box.right + gap &&
      pin.right > box.left - gap &&
      pin.top < box.bottom + gap &&
      pin.bottom > box.top - gap
    )
      throw Error("pin collision with " + el.textContent);
  }
  const row = get("crew-band").firstElementChild;
  for (const [el, parent] of [
    [row.lastElementChild, row],
    [get("haul"), get("follow")],
    [get("activity"), get("follow")],
  ]) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect(),
      bounds = parent.getBoundingClientRect();
    if (
      box.right > bounds.right + 1 ||
      box.left < bounds.left - 1 ||
      box.bottom > bounds.bottom + 2
    )
      throw Error("clipped " + el.textContent);
  }
  const text =
    document.body.innerText +
    Array.from(
      document.querySelectorAll("[title],[aria-label]"),
      (el) => el.title + " " + (el.getAttribute("aria-label") ?? ""),
    ).join(" ");
  if (
    /(?:hp|friends|ticks)\s*[<=>]|!rule|!else|friends_near|lift_eta|1 \/ 0|private:|~\d+/.test(text)
  )
    throw Error("private or raw text");
  return {
    life: row.querySelectorAll(".life .filled").length,
    fatal: !!row.querySelector(".life.fatal"),
    pin: [pin.left, pin.top, pin.width, pin.height].map(Math.round),
    activity: get("activity").textContent,
    haul: get("haul").textContent,
    job: row.lastElementChild.textContent,
    danger: get("danger").textContent,
    wash: getComputedStyle(get("reed")).getPropertyValue("--alpha").trim(),
  };
}

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "retreat-view-"));
  const bundle = path.join(dir, "Idlin");
  let browser;
  try {
    portable(bundle);
    const load = (name) => require(path.join(bundle, "orchard", name + ".cjs"));
    const { openVoyage } = load("clock");
    const { broadcast } = load("broadcast");
    const { readCrew } = load("crew");
    const citizens = readCrew().names.map((name, i) => ({ name, id: "private:" + i }));
    const config = path.join(dir, "crew.json");
    fs.writeFileSync(config, JSON.stringify({ citizens, streamer: citizens[1].id }));
    const crew = readCrew(config);
    const name = "LuckyLuka_";
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const errors = [];
    // Open a fresh connection for each paused finder study. A frozen owner
    // sends no new frames while we inspect the label.
    const sizes = [
      [1920, 1080],
      [1280, 720],
    ];
    const studies = cases.flatMap((c) =>
      c[0] === "early"
        ? [...sizes, [1920, 980], [2560, 1080]].map((size) => [c, [size]])
        : [[c, sizes]],
    );
    for (const [[label, orders, target, activity, haul], viewports] of studies) {
      const file = path.join(dir, label + "-" + viewports[0].join("x") + ".json");
      let roster = crew;
      let query = name;
      const open = () => openVoyage(roster.names, file, undefined, roster);
      let owner = open(),
        tick = 1;
      const to = (end) => {
        while (tick < end) {
          owner.step();
          tick++;
        }
      };
      const send = (message) => assert.ok(owner.chat(name, message), message);
      if (!["pursuit", "leap"].includes(label)) send("!bow");
      to(2284);
      send("!gather Opal");
      to(Math.min(target, 2820));
      for (const order of orders) send(order);
      if (label.startsWith("tactic"))
        assert.ok(owner.chat(citizens[1].name, "!rule hunt stay if ticks>137"));
      if (target >= 2840) {
        to(2840);
        owner.stop();
        if (label === "tactic-rename") {
          query = "LukaRenamed";
          fs.writeFileSync(
            config,
            JSON.stringify({
              citizens: citizens.map((c) => (c.name === name ? { ...c, name: query } : c)),
              streamer: citizens[1].id,
            }),
          );
          roster = readCrew(config);
        }
        owner = open();
      }
      to(target);
      const initial = owner.snapshot();
      assert.doesNotMatch(
        initial,
        /(?:hp|friends|ticks)\s*[<=>]|!rule|!else|friends_near|lift_eta|1 \/ 0|private:|"plans"/,
      );
      const display = broadcast(owner, true, (e) => errors.push(e.message));
      try {
        await once(display.server, "listening");
        const pages = await Promise.all(
          [false, true].map(async (replay) => {
            const page = await browser.newPage({
              reducedMotion: label === "early" ? "reduce" : "no-preference",
              viewport: { width: 1920, height: 1080 },
            });
            page.on("pageerror", (e) => errors.push(e.message));
            if (replay)
              await page.addInitScript(
                (data) => {
                  window.orchardStream = data;
                },
                { initial, names: owner.names, arrivals: [], labels: owner.labels },
              );
            // The owner is paused while the same tick is inspected at several widths.
            else
              await page.addInitScript(() => {
                const timeout = AbortSignal.timeout.bind(AbortSignal);
                AbortSignal.timeout = (ms) => timeout(ms === 2500 ? 60000 : ms);
              });
            await page.goto(
              replay
                ? pathToFileURL(path.join(bundle, "orchard/index.html")).href + "?voyage"
                : "http://127.0.0.1:4320/",
            );
            await page.waitForFunction(() => window.built && visible.length === 15);
            await page.mouse.move(950, 535);
            await page.mouse.wheel(0, -100);
            await page.mouse.wheel(0, -100);
            await page.waitForFunction(() => circuitControls.field.zoom === 4);
            return page;
          }),
        );
        for (const [width, height] of viewports) {
          const results = await Promise.all(
            pages.map(async (page) => {
              await page.setViewportSize({ width, height });
              await page.keyboard.press("/");
              await page.locator("#query").fill(query);
              await page.keyboard.press("Enter");
              await page.waitForFunction(() => selected?.name === "LuckyLuka_");
              assert.ok(
                await page.evaluate((snapshot) => packWorld(town, true) === snapshot, initial),
              );
              if (query !== name)
                assert.ok((await page.locator("#follow").innerText()).includes(query));
              return page.evaluate(inspect);
            }),
          );
          const [live, replay] = results;
          assert.deepEqual(live, replay);
          assert.equal(live.activity, activity, label);
          assert.equal(live.fatal, ["fatal", "leap"].includes(label), label);
          if (live.fatal || label === "limit") assert.equal(live.life, 1);
          assert.equal(live.haul, haul, label);
          assert.equal(live.wash, "0.35");
          if (label === "stagger") assert.equal(live.danger, "Hit");
          const shot = (tag) =>
            pages[0].screenshot({
              path:
                "orchard/dist/retreat-" +
                tag +
                "-" +
                width +
                (height * 16 === width * 9 ? "" : "x" + height) +
                ".jpg",
              quality: 94,
            });
          await shot(label);
          if (label.startsWith("tactic")) {
            const [a, b] = await Promise.all(pages.map((p) => p.locator("#follow").screenshot()));
            assert.ok(a.equals(b), "Following card differs in replay for " + label);
          }
          if (["early", "fault", "tactic"].includes(label)) {
            assert.equal(live.job, activity);
            assert.equal(live.life, 3);
            const passive = await Promise.all(
              pages.map(async (page) => {
                await page.keyboard.press("/");
                await page.locator("#query").fill(owner.names[1]);
                await page.keyboard.press("Enter");
                assert.equal(await page.evaluate(() => selected.index), 1);
                return page.evaluate(inspect);
              }),
            );
            assert.deepEqual(passive[0], passive[1]);
            assert.equal(passive[0].job, live.job);
            await shot(label + "-passive");
            if (label === "early") {
              assert.ok(Math.abs(live.pin[0] + live.pin[2] / 2 - width / 2) < 2);
              assert.ok(passive[0].pin[1] >= 11);
              for (const mode of ["open", "wide", "wide-open", "restore"]) {
                const pair = await Promise.all(
                  pages.map(async (page) => {
                    await page.keyboard.press(mode.endsWith("open") ? "/" : "Escape");
                    assert.equal(await page.evaluate(() => playing), false);
                    if (mode === "wide") {
                      assert.deepEqual(await page.evaluate(inspect), passive[0]);
                      await page.keyboard.press("/");
                      await page.locator("#query").fill("Oatmilk");
                      await page.evaluate(inspect);
                      await page.keyboard.press("Escape");
                      assert.deepEqual(await page.evaluate(inspect), passive[0]);
                    }
                    if (mode === "wide" || mode === "restore")
                      await page.evaluate((wide) => {
                        if (wide) crewLabels.set(selected.name, "W".repeat(25));
                        else crewLabels.delete(selected.name);
                        const member = selected;
                        selected = null;
                        draw();
                        selected = member;
                        draw();
                      }, mode === "wide");
                    assert.equal(await page.locator("#lookup").isVisible(), mode.endsWith("open"));
                    assert.ok(
                      await page.evaluate(
                        (snapshot) => packWorld(town, true) === snapshot,
                        initial,
                      ),
                    );
                    return page.evaluate(inspect);
                  }),
                );
                assert.deepEqual(pair[0], pair[1]);
                if (mode === "restore") assert.deepEqual(pair[0], passive[0]);
                else await shot("finder-" + mode);
                assert.ok(await pages[0].locator("#save-status").isHidden());
              }
            }
          }
        }
        await Promise.all(pages.map((p) => p.close()));
        assert.ok(owner.snapshot() === initial);
        assert.deepEqual(errors, []);
        console.log(label, target, activity, haul);
      } finally {
        const closed = display.server.listening && once(display.server, "close");
        display.close();
        if (closed) await closed;
        owner.stop();
      }
    }
  } finally {
    await browser?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

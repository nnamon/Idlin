const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { withBroadcast } = require("./lift-view.cjs");
const { portable } = require("./portable.cjs");

const reference = process.env.IDLIN_AIM_REFERENCE;
const prefix = "orchard/dist/aim-" + (reference ? "main-" : "");
// The owner waits for two replay pages and the film sheet between steps.
async function prepare(pages, width) {
  await pages[0].evaluate(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms === 2500 ? 30000 : ms);
  });
  for (const page of pages) await page.setViewportSize({ width, height: (width * 9) / 16 });
}
const cases = [
  // site, first scout's style, first warning, expected contact
  ["Amber", "bow", 187, 207],
  ["Copper", "bow", 277, 304],
  ["Copper", "musket", 266, 293],
  ["Opal", "bow", 528, 548],
];

// Keep the camera on the stop when changing scouts.
function inspect({ siteId, index, baseline }) {
  const field = circuitControls.field;
  const site = field.sites.find((s) => s.id === siteId);
  selected = index === null ? null : field.crew[index];
  field.zoom = selected ? 4 : 1;
  field.focus = site.road.points.at(-1).slice();
  elapsed = 0;
  draw();
  const { west, north, zoom } = basinCamera(field);
  const scale = canvas.width / 1920;
  const marks = [];
  for (const { member, left, base } of visible) {
    if (member.site !== site || !["fight", "hurt", "back", "out"].includes(member.state)) continue;
    const x = Math.round((left - west) * zoom * scale);
    const y = Math.round((base - 36 - north) * zoom * scale);
    if (x < 10 || y < 10 || x > canvas.width - 10 || y > canvas.height - 10) continue;
    // Sample the point of the V. Its outer arms can reach into a
    // neighbouring scout's box at the wide camera setting.
    const pixels = pen.getImageData(x - 3, y - 5, 6, 6).data;
    let red = 0,
      gold = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (r >= 245 && b >= 106 && b <= 130) {
        if (Math.abs(g - 150) <= 3) red++;
        if (Math.abs(g - 202) <= 3) gold++;
      }
    }
    const warning =
      site.charge && site.hp && field.tick >= site.rootUntil && site.target === member;
    // Ignore isolated flecks of the same colour in the painted ground.
    const mark = Math.max(red, gold) < 2 ? "" : red > gold ? "Incoming" : "Targeted";
    const expected = warning ? (site.charge <= 10 ? "Incoming" : "Targeted") : "";
    if (
      !baseline &&
      ["Incoming strike", "Targeted"].includes(dangerFor(field, member, true)) !== !!warning
    )
      throw Error("Wrong warning for " + member.name);
    if (!baseline && mark !== expected)
      throw Error(
        JSON.stringify({
          siteId,
          index,
          tick: field.tick,
          member: member.index,
          mark,
          expected,
          red,
          gold,
          x,
          y,
        }),
      );
    marks.push([member.index, mark]);
  }
  if (
    !baseline &&
    site.charge &&
    field.tick >= site.rootUntil &&
    !marks.some(([i]) => i === site.target?.index)
  )
    throw Error("Missing marked scout at " + field.tick);
  if (site.guard === "drake" && site.rush === field.tick) {
    const aim = basinAim(site.target);
    const pose = drakeBeat(
      site,
      field.tick,
      aim,
      site.west ? -62 : 62,
      0,
      0,
      0,
      0,
      commonDrakeSize,
    );
    const nose = pose.left + (site.west ? 53 : -62) * commonDrakeSize;
    if (Math.abs(nose - aim[0]) > 0.001 || Math.abs(pose.base - aim[1]) > 0.001)
      throw Error("Drake missed");
  }
  const text =
    document.body.innerText +
    Array.from(
      document.querySelectorAll("[title],[aria-label]"),
      (el) => el.title + " " + el.getAttribute("aria-label"),
    ).join(" ");
  if (/threat_distance|threat_friends|attack\(|private:|hp\s*<=|!rule\b/.test(text))
    throw Error("Internal label");
  return {
    tick: field.tick,
    marks,
    target: site.target?.index,
    charge: site.charge,
    danger: get("danger").textContent,
  };
}

async function freshPage(browser, folder, initial, names, width) {
  const page = await browser.newPage({
    viewport: { width, height: (width * 9) / 16 },
    reducedMotion: "reduce",
  });
  await page.route("**/*", (route) =>
    route.fulfill({ path: path.join(folder, "orchard", new URL(route.request().url()).pathname) }),
  );
  await page.addInitScript(
    (data) => {
      window.orchardStream = data;
    },
    { initial, names, arrivals: [] },
  );
  await page.goto("http://orchard.test/index.html?voyage");
  await page.waitForFunction(() => window.built && circuitControls.field);
  return page;
}

async function compare(browser, folder, [siteName, style, start, hit], width) {
  const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
  const { names } = load("crew").readCrew();
  const id = siteName.toLowerCase() + "-" + style + "-" + width;
  const file = path.join(folder, id + ".json");
  await withBroadcast(browser, folder, names, file, async ({ pages, owner, advance }) => {
    const [live, replay] = pages;
    await prepare(pages, width);
    const roster = [...names].sort();
    const order = (i, text) => assert.ok(owner.chat(roster[i], "!" + text), text);
    advance(2284);
    order(0, style);
    order(0, "recall");
    order(1, "sword");
    order(1, "gather " + siteName);
    order(1, "retreat hp <= 4");
    const field = load("runtime").unpackWorld(owner.snapshot(), names, [], true).expedition;
    for (const m of field.crew.slice(2)) if (m.site.name === siteName) order(m.index, "recall");
    advance(2299);
    order(0, "gather " + siteName);
    const siteId = field.crew[1].site.id;
    const fileBase = prefix + id + "-";
    const film = await live.evaluateHandle(() => new OffscreenCanvas(640 * 8, 320 * 8));
    let fresh, resumed;
    for (let at = start; at <= hit + 4; at++) {
      advance(2284 + at);
      const frame = owner.snapshot();
      if (at === hit - 10) {
        owner.checkpoint();
        resumed = load("clock").localClock(
          names,
          fs.readFileSync(file, "utf8"),
          undefined,
          undefined,
          true,
        );
      } else resumed?.step();
      if (resumed) assert.ok(resumed.frame() === frame, "Owner restart at " + at);
      if (!fresh) fresh = await freshPage(browser, folder, frame, names, width);
      else assert.ok(await fresh.evaluate((data) => stream.receive(data), frame));
      assert.ok(await replay.evaluate((data) => stream.receive(data), frame));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, 2284 + at);
      const stage =
        at === start
          ? "start"
          : at === hit - 10
            ? "incoming"
            : at === hit
              ? "contact"
              : at === hit + 4
                ? "after"
                : null;
      for (const index of stage ? [null, 0, 1] : [1]) {
        const states = await Promise.all(
          [live, replay, fresh].map((p) =>
            p.evaluate(inspect, { index, siteId, baseline: !!reference }),
          ),
        );
        assert.deepEqual(states[0], states[1]);
        assert.deepEqual(states[0], states[2]);
        if (stage) {
          const label = stage + "-" + (index ?? "wide");
          await live.screenshot({ path: fileBase + label + ".jpg", quality: 95 });
          if (index === null) console.log(id, stage, JSON.stringify(states[0]));
        }
      }
      await live.evaluate(
        ({ film, offset }) => {
          const ctx = film.getContext("2d"),
            scale = canvas.width / 1920;
          for (let i = 0; i < 2; i++) {
            elapsed = i * 50;
            draw();
            const n = offset * 2 + i;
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
        { film, offset: at - start },
      );
    }
    const data = await live.evaluate(async (sheet) => {
      const blob = await sheet.convertToBlob({ type: "image/webp", quality: 0.96 });
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    }, film);
    fs.writeFileSync(fileBase + "20fps.webp", Buffer.from(data.split(",")[1], "base64"));
    if (siteName === "Copper") {
      advance(2284 + 800);
      const frame = owner.snapshot();
      for (const page of [replay, fresh])
        assert.ok(await page.evaluate((data) => stream.receive(data), frame));
      await live.waitForFunction(() => town.tick === 3084 && get("save-status").hidden);
      const banked = await Promise.all(
        [live, replay, fresh].map((page) =>
          page.evaluate(() => {
            const field = circuitControls.field;
            selected = field.crew[1];
            field.zoom = 1;
            draw();
            toggleOrders(true);
            if (selected.saved && !/Copper.*14/s.test(orders.innerText))
              throw Error("Missing Copper receipt " + orders.innerText);
            return selected.saved;
          }),
        ),
      );
      for (const amount of banked)
        assert.equal(amount, reference ? banked[0] : style === "musket" ? 14 : 0);
      await live.screenshot({ path: fileBase + "banked.jpg", quality: 95 });
    }
    await fresh.close();
  });
}

// See both the handoff before takeoff and the point the runner leaves reach.
async function departures(browser, folder, width, crowd) {
  const names = crowd
    ? Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"))
    : require(path.join(folder, "orchard/crew.cjs")).readCrew().names;
  const id = (crowd ? "crowd-" : "escape-") + width;
  const file = path.join(folder, id + ".json");
  const siteId = crowd ? "copper" : "opal";
  const start = crowd ? 1997 : 2284;
  await withBroadcast(browser, folder, names, file, async ({ pages, owner, advance }) => {
    const [live, replay] = pages;
    await prepare(pages, width);
    const order = (i, text) => assert.ok(owner.chat(owner.names[i], "!" + text));
    if (!crowd) {
      advance(start);
      order(0, "bow");
      order(0, "recall");
      order(1, "sword");
      order(1, "gather Opal");
      const r = require(path.join(folder, "orchard/runtime.cjs"));
      for (const m of r.unpackWorld(owner.snapshot(), names, [], true).expedition.crew.slice(2))
        if (m.site.id === siteId) order(m.index, "recall");
      advance(start + 15);
      order(0, "gather Opal");
    }
    let fresh;
    for (const tick of crowd ? [406, 416, 425, 426, 433] : [534, 535, 539, 540, 555, 556, 557]) {
      advance(start + tick);
      const frame = owner.snapshot();
      if (!fresh) fresh = await freshPage(browser, folder, frame, names, width);
      else assert.ok(await fresh.evaluate((s) => stream.receive(s), frame));
      assert.ok(await replay.evaluate((s) => stream.receive(s), frame));
      await live.waitForFunction((t) => town.tick === t && get("save-status").hidden, start + tick);
      const states = await Promise.all(
        [live, replay, fresh].map((p) =>
          p.evaluate(inspect, { index: null, siteId, baseline: !!reference }),
        ),
      );
      assert.deepEqual(states[0], states[1]);
      assert.deepEqual(states[0], states[2]);
      if (!reference && !crowd)
        assert.equal(states[0].target, tick === 534 ? 1 : tick < 540 ? 0 : undefined);
      await live.screenshot({ path: prefix + id + "-" + tick + ".jpg", quality: 96 });
      console.log(id, tick, JSON.stringify(states[0]));
      if (!crowd && tick === 534) order(1, "recall");
      if (!crowd && tick === 539) order(0, "recall");
    }
    await fresh.close();
  });
}

async function run() {
  const dir = fs.mkdtempSync(path.join(tmpdir(), "aim-"));
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const folder = path.join(dir, "Idlin");
    if (reference) fs.cpSync(reference, folder, { recursive: true });
    else portable(folder);
    if (!process.argv[2] || process.argv[2] === "departures")
      for (const width of [1280, 1920])
        for (const crowd of [false, true]) await departures(browser, folder, width, crowd);
    for (const spec of cases)
      for (const width of [1280, 1920]) {
        if (process.argv[2] && ![...spec.slice(0, 2), width].join("-").includes(process.argv[2]))
          continue;
        await compare(browser, folder, spec, width);
      }
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

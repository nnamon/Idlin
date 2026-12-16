const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const { chromium } = require("../tools/capture/node_modules/playwright");
const root = path.resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "orchard");
const r = require(path.join(root, "runtime.cjs"));
const { broadcast } = require(path.join(root, "broadcast.cjs"));
const output = path.join(root, "dist");
function voyage(n, initial, recall, reverse, restart, at) {
  const names = Array.from({ length: n }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  const late = names.splice(initial);
  const t = r.valley(names, true);
  t.voyage = true;
  while (!t.expedition || t.expedition.crew.length < n)
    r.stepVoyage(t, t.crew.length === n ? [] : late);
  const f = t.expedition;
  let peak = -1,
    start,
    save,
    current;
  while (f.tick < 2500) {
    if (recall && f.tick === recall) for (const m of f.crew) r.basinOrder(m, null);

    r.stepVoyage(t);
    if (f.tick < recall) continue;
    const count = f.crew.filter((m) => {
      const p = m.deckPath,
        [x, y] = p.points.at(-1);
      return x < 850 && y < 400 && m.deckAt > p.stops[3] && m.deckAt <= p.stops[4];
    }).length;
    if (count > peak) {
      peak = count;
      start = f.tick;
      save = r.packWorld(t);
      current = r.packWorld(t, true);
    }
    if (at ? f.tick === at : (reverse && f.tick === 21) || (restart && f.tick === 105)) {
      start = f.tick;
      save = r.packWorld(t);
      current = r.packWorld(t, true);
      break;
    }
  }
  return { names, late, start, save, peak, current };
}
function sheet({ frames, cols, restart, quay, empty, opening }) {
  const c = document.createElement("canvas"),
    w = quay ? 1536 : 530,
    h = quay ? 960 : restart ? 360 : 256;
  const scale = quay && frames.length > 1 ? 3 : 1;
  c.width = (cols * w) / scale;
  c.height = (Math.ceil(frames.length / cols) * h) / scale;
  const ink = c.getContext("2d");
  ink.scale(1 / scale, 1 / scale);
  for (const [i, { frame, half }] of frames.entries()) {
    if (frame && !stream.receive(frame)) throw Error("Frame lost");
    const field = circuitControls.field;
    field.zoom = quay ? 9 : 4;
    field.focus = quay ? [930, 510] : [790, 413];
    elapsed = half ? 50 : 0;
    draw();
    if (opening) {
      for (const a of visible) {
        if (!a.waiting || a.dx || a.dy) continue;
        for (const b of visible) {
          if (a === b || (!b.dx && !b.dy)) continue;
          if (Math.hypot(a.left - b.left, a.base - b.base) < 6)
            throw Error(
              "Road collision at " +
                field.tick +
                " between " +
                a.member.index +
                " and " +
                b.member.index,
            );
        }
      }
    }
    if (empty) {
      drawBasin(field, 0, true);
      pen.fillStyle = "#ffed95";
      pen.strokeStyle = "#412c24";
      pen.lineWidth = 0.7;
      for (const member of field.crew) {
        const place = orchardRules.quay.pose(basinRoads, member, 0);
        if (!place) continue;
        pen.beginPath();
        pen.arc(place.x, place.y, 2, 0, Math.PI * 2);
        pen.fill();
        pen.stroke();
      }
    }
    const s = canvas.width / 1920;
    ink.drawImage(
      canvas,
      (960 - w / 2) * s,
      (540 - h / 2) * s,
      w * s,
      h * s,
      (i % cols) * w,
      Math.floor(i / cols) * h,
      w,
      h,
    );
  }
  return c.toDataURL(frames.length === 1 ? "image/png" : "image/webp", 0.97);
}
async function capture(browser, n, initial, recall, reverse, restart, at) {
  const { names, late, start, save, peak, current } = voyage(
    n,
    initial,
    recall,
    reverse,
    restart,
    at,
  );
  const label = at
    ? [n, recall, at].join("-")
    : restart
      ? "restart"
      : reverse
        ? "reverse"
        : initial !== n
          ? "growth"
          : n + "-" + recall;
  const t = r.unpackWorld(save, names, late);
  assert.ok(current === r.packWorld(t, true), "Restart frame changed");
  const display = broadcast(
    {
      names,
      arrivals: () => late,
      attach(receive) {
        receive(current);
        return () => {};
      },
    },
    true,
    (e) => {
      throw e;
    },
  );
  await once(display.server, "listening");
  const errors = [];
  const pages = await Promise.all(
    [false, true].map(async (replay) => {
      const p = await browser.newPage({
        viewport: { width: 1920, height: 1080 },
        reducedMotion: "reduce",
      });
      p.on("pageerror", (e) => errors.push(e.message));
      if (replay) {
        await p.route("**/*", (route) =>
          route.fulfill({ path: path.join(root, new URL(route.request().url()).pathname) }),
        );
        await p.addInitScript(
          (data) => {
            window.orchardStream = data;
          },
          { initial: r.packWorld(t, true), names, arrivals: late },
        );
      } else
        await p.addInitScript(() => {
          const timeout = AbortSignal.timeout.bind(AbortSignal);
          AbortSignal.timeout = (ms) => timeout(ms === 2500 ? 60000 : ms);
        });
      await p.goto(replay ? "http://orchard.test/index.html?voyage" : "http://127.0.0.1:4320/");
      await p.waitForFunction(
        () => window.built && visible.length === streamNames.length + stream.arrivals.length,
      );
      await p.evaluate(() => {
        playing = false;
        elapsed = 0;
        draw();
      });
      return p;
    }),
  );
  try {
    const file = path.join(output, "return-" + label);
    for (const width of [1280, 1920]) {
      const [a, b] = await Promise.all(
        pages.map(async (p) => {
          await p.setViewportSize({ width, height: (width * 9) / 16 });
          await p.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) => requestAnimationFrame(resolve));
            resize();
            elapsed = 0;
            draw();
            await new Promise((resolve) => requestAnimationFrame(resolve));
          });
          return p.screenshot();
        }),
      );
      if (!a.equals(b)) {
        fs.writeFileSync(file + "-a.png", a);
        fs.writeFileSync(file + "-b.png", b);
      }
      assert.ok(a.equals(b), "Replay " + label + " " + width);
      fs.writeFileSync(file + "-" + width + ".png", a);
    }
    const strip = async (suffix, frames, cols, quay = false, empty = false) => {
      const [a, b] = await Promise.all(
        pages.map((p) =>
          p.evaluate(sheet, { frames, cols, restart, quay, empty, opening: recall === 0 }),
        ),
      );
      assert.ok(a === b, "Motion " + label + suffix);
      fs.writeFileSync(file + suffix, Buffer.from(a.split(",")[1], "base64"));
    };
    await strip(".png", [{}], 1);
    if (n > 20) await strip("-quay.png", [{}], 1, true);
    if (at && at !== 100 && !reverse && recall) {
      if (n === 64 && at === 1 && t.expedition.crew.some((m) => m.quay))
        await strip("-empty.png", [{}], 1, true, true);
      return;
    }
    if (!restart && n === 64 && initial === 64) {
      const f = t.expedition;
      const advance = (to) => {
        while (f.tick < to) {
          if (reverse) {
            if (at && f.tick === 23) {
              const middle = f.crew.find((m) => m.quay?.rank === 4 && m.quay.road === "reeds");
              assert.ok(middle);
              r.basinOrder(middle, f.sites[0]);
            }
            if (f.tick === 26) r.basinOrder(f.crew[3], f.sites[0]);
            if (f.tick === 29) r.basinOrder(f.crew[3], null);
            if (f.tick === 105) r.basinOrder(f.crew[2], f.sites[0]);
            if (f.tick === 200) r.basinOrder(f.crew[0], f.sites[1]);
          }
          r.stepVoyage(t);
        }
        return r.packWorld(t, true);
      };
      const frames = [];
      for (let i = 0; i < (reverse ? 36 : recall ? 48 : 51); i++) {
        const tick = start + i + (reverse ? [0, 66, 150][Math.floor(i / 12)] : 0);
        frames.push({ frame: i ? advance(tick) : null }, { half: true });
      }
      await strip("-motion.webp", frames, 8, !!at);
      if (at) return;
      const steps = Array.from({ length: 12 }, () => ({ frame: advance(f.tick + 20) }));
      await strip("-steps.webp", steps, 3);
    }
    assert.deepEqual(errors, []);
    console.log(label, start, peak);
  } finally {
    await Promise.all(pages.map((p) => p.close()));
    display.close();
  }
}
(async () => {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    if (process.argv.includes("--opening")) {
      await capture(browser, 64, 64, 0, false, false, 30);
      return;
    }
    if (process.argv.includes("--quay-motion")) {
      await capture(browser, 64, 64, 1, false, false, 100);
      await capture(browser, 64, 64, 1, true, false, 21);
      for (const at of [2038, 2465]) await capture(browser, 64, 64, 1800, false, false, at);
      return;
    }
    if (process.argv.includes("--quay")) {
      for (const n of [64, 21, 32, 48]) await capture(browser, n, n, 1, false, false, 1);
      for (const at of [105, 195, 248, 365, 517])
        await capture(browser, 64, 64, 1, false, false, at);
      await capture(browser, 64, 64, 93, false, false, 247);
      await capture(browser, 64, 64, 300, false, false, 500);
      for (const n of [15, 20]) await capture(browser, n, n, 1800, false);
      return;
    }
    await capture(browser, 64, 64, 1, false, true);
    if (process.argv.includes("--restart")) return;
    for (const n of [15, 20, 64, 21, 32, 48]) await capture(browser, n, n, 1800, false);
    await capture(browser, 64, 20, 1800, false);
    await capture(browser, 64, 64, 1, false);
    await capture(browser, 64, 64, 1, true);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

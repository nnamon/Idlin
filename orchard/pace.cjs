const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("../tools/capture/node_modules/playwright");

function findContact(start) {
  const probe = valley(viewers, true, true);
  while (probe.tick < start + 5000) {
    stepTown(probe);
    if (probe.tick < start + 5) continue;
    const hunter = probe.crew.find(
      (member) => [5, 7].includes(member.role) && member.contact === probe.tick,
    );
    if (hunter) return { hit: probe.tick, name: hunter.name };
  }
  throw Error(`No contact after ${start}`);
}

async function poses(page, { hit, name }) {
  let clip;
  let contact;
  for (const offset of [-5, -1, 0, 1.5, 4]) {
    const point = await page.evaluate(
      ({ hit, name, offset }) => {
        while (town.tick < Math.floor(hit + offset)) stepTown(town);
        selected = town.crew.find((member) => member.name === name);
        if (!offset && selected.contact !== hit) throw Error(`Missed hit at ${hit}`);
        elapsed = (hit + offset - town.tick) * 100;
        draw();
        const { left, base } = visible.find((item) => item.member === selected);
        return { left, base, pin: get("pin").getBoundingClientRect().bottom };
      },
      { hit, name, offset },
    );
    clip ??= {
      x: Math.min(1570, Math.round(point.left) - 110),
      y: Math.round(point.base) - 145,
      width: 350,
      height: 220,
    };
    if (offset === -1) contact = point;
    if (offset >= 0) {
      assert.ok(
        Math.abs(point.pin - contact.pin) < 2,
        `Label jumped during hit ${hit} at ${offset}`,
      );
      assert.ok(
        Math.hypot(point.left - contact.left, point.base - contact.base) < 2,
        `Feet slid during hit ${hit} at ${offset}`,
      );
    }
    await page.screenshot({ clip, path: path.join(__dirname, `dist/hit-${hit}-${offset}.png`) });
  }
}

function sample({ start, combat, kit }) {
  while (town.tick < start) stepTown(town);
  const name = combat?.name ?? kit?.name;
  selected = name ? town.crew.find((member) => member.name === name) : town.crew[2];
  if (!selected) throw Error(`No ${name} at ${start}`);
  if (kit && (kit.runner ? !selected.harness : selected.inlay !== 3))
    throw Error(`Missing kit for ${name} at ${start}`);
  const tick = town.tick;
  const phase = town.phase;
  const intervals = [];
  const costs = [];
  const original = window.frame;
  let previous = 0;
  let warmup = 15;
  let fightingFrames = 0;
  let travellingFrames = 0;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error(`Playback stalled at ${town.tick}`)), 30000);
    window.frame = (now) => {
      const before = performance.now();
      original(now);
      if (warmup) warmup--;
      else {
        costs.push(performance.now() - before);
        if (selected.fighting) fightingFrames++;
        if (selected.progress !== selected.prior) travellingFrames++;
        intervals.push(now - previous);
      }
      previous = now;
      if (intervals.length < 120) return;
      clearTimeout(timeout);
      cancelAnimationFrame(request);
      playing = false;
      window.frame = original;
      function summary(values) {
        values.sort((first, second) => first - second);
        return [0.5, 0.95, 1].map((fraction) =>
          Number(values[Math.ceil(values.length * fraction) - 1].toFixed(2)),
        );
      }
      resolve({
        tick,
        phase,
        end: town.tick,
        combat,
        fightingFrames,
        kit,
        travellingFrames,
        interval: summary(intervals),
        callback: summary(costs),
        over33: intervals.filter((time) => time > 33).length,
      });
    };
    last = elapsed = 0;
    playing = true;
    request = requestAnimationFrame(frame);
  });
}

async function anvilStudy(page) {
  const data = await page.evaluate(() => {
    const film = document.createElement("canvas");
    film.width = 240;
    film.height = 96 * 120;
    const brush = film.getContext("2d");
    selected = null;
    for (let frame = 0; frame < 96; frame++) {
      while (town.tick < 2293 + Math.floor(frame / 3)) stepTown(town);
      elapsed = ((frame % 3) * 100) / 3;
      const [left, base] = roadView(elapsed / 100).project(568, 387);
      draw();
      const scale = canvas.width / 1920;
      brush.drawImage(
        canvas,
        left * scale - 120,
        base * scale - 90,
        240,
        120,
        0,
        frame * 120,
        240,
        120,
      );
    }
    return film.toDataURL("image/webp", 0.97);
  });
  assert.ok(data.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, "dist/anvil.webp"),
    Buffer.from(data.split(",")[1], "base64"),
  );
}

async function craneStudy(page) {
  const data = await page.evaluate(() => {
    const job = town.freight;
    if (!job || job.state !== "lifting") throw Error("Missed the first hoist");
    const film = document.createElement("canvas");
    film.width = 176;
    film.height = 96 * 100;
    const brush = film.getContext("2d");
    selected = null;
    for (let frame = 0; frame < 96; frame++) {
      const stage = 94 + Math.floor(frame / 3);
      while (town.travel - 1 < job.ready + stage && town.freight === job) stepTown(town);
      if (town.freight !== job || town.travel - 1 !== job.ready + stage)
        throw Error("Missed crane stage");
      if (
        job.driver.work.riveting !== (stage >= 95 && stage < 125) ||
        Boolean(town.counterweight) !== stage >= 125
      )
        throw Error(`Unexpected crane state at ${stage}`);
      elapsed = ((frame % 3) * 100) / 3;
      draw();
      brush.drawImage(canvas, 1280, 255, 176, 100, 0, frame * 100, 176, 100);
    }
    return film.toDataURL("image/webp", 0.97);
  });
  assert.ok(data.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, "dist/crane.webp"),
    Buffer.from(data.split(",")[1], "base64"),
  );
}

async function finishStudy(page, { hit, name }) {
  const data = await page.evaluate(
    ({ hit, name }) => {
      const strip = document.createElement("canvas");
      strip.width = 300;
      strip.height = 120 * 132;
      const brush = strip.getContext("2d");
      let origin;
      for (let frame = 0; frame < 120; frame++) {
        const tick = hit - 5 + Math.floor(frame / 6);
        while (town.tick < tick) stepTown(town);
        selected = town.crew.find((member) => member.name === name);
        if (town.tick !== tick || (tick === hit && town.packs[0].fall !== hit))
          throw Error(`Expected a finishing blow at ${hit}`);
        elapsed = ((frame % 6) * 100) / 6;
        draw();
        const { left, base } = visible.find((item) => item.member === selected);
        const ratio = canvas.width / 1920;
        origin ??= [Math.round(left * ratio) - 100, Math.round(base * ratio) - 105];
        brush.drawImage(canvas, ...origin, 300, 132, 0, frame * 132, 300, 132);
      }
      return strip.toDataURL("image/webp", 0.96);
    },
    { hit, name },
  );
  assert.ok(data.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, `dist/finish-${hit}.webp`),
    Buffer.from(data.split(",")[1], "base64"),
  );
}

async function pounce(page, rank) {
  const rush = await page.evaluate((rank) => {
    const probe = valley(viewers, true, true);
    while (probe.tick < 24000) {
      stepTown(probe);
      const pack = probe.packs[2];
      if (probe.journeys % 2 && pack?.rank === rank && pack.rush === probe.tick)
        return { tick: probe.tick, target: pack.target.name };
    }
    throw Error("No winter pounce");
  }, rank);
  const sheet = await page.evaluateHandle(() => {
    const strip = document.createElement("canvas");
    strip.width = 300;
    strip.height = 150 * 96;
    return strip;
  });
  for (let index = 0; index < 96; index++) {
    const offset = Math.floor(index / 6) - 9;
    await page.evaluate(
      ({ tick, target, offset, index, sheet }) => {
        while (town.tick < tick + offset) stepTown(town);
        selected = town.crew.find((member) => member.name === target);
        if (!offset && selected.knock !== tick) throw Error("Pounce missed its target");
        elapsed = ((index % 6) * 100) / 6;
        draw();
        const ratio = canvas.width / 1920;
        sheet
          .getContext("2d")
          .drawImage(
            canvas,
            1560 * ratio,
            336 * ratio,
            360 * ratio,
            180 * ratio,
            0,
            index * 150,
            300,
            150,
          );
      },
      { ...rush, offset, index, sheet },
    );
    if (index % 6 || ![-7, -3, -1, 0, 1, 2, 4, 6].includes(offset)) continue;
    await page.screenshot({
      clip: { x: 1570, y: 300, width: 350, height: 220 },
      path: path.join(__dirname, `dist/pounce-${rank}-${offset}.png`),
    });
  }
  const data = await sheet.evaluate((strip) => strip.toDataURL("image/webp", 0.96));
  assert.ok(data.startsWith("data:image/webp;base64,"));
  fs.writeFileSync(
    path.join(__dirname, `dist/pounce-${rank}.webp`),
    Buffer.from(data.split(",")[1], "base64"),
  );
  await sheet.dispose();
}

async function openStudy(browser, errors) {
  const study = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    reducedMotion: "reduce",
  });
  study.on("pageerror", (error) => errors.push(error.message));
  await study.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://orchard.test") return route.abort();
    return route.fulfill({ path: path.join(__dirname, url.pathname) });
  });
  await study.goto("http://orchard.test/index.html?route=lock");
  await study.waitForFunction(() => window.built);
  return study;
}

async function run(browser) {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${pathToFileURL(path.join(__dirname, "index.html")).href}?route=lock`);
  await page.waitForFunction(() => window.built, null, { timeout: 5000 });
  const study = await openStudy(browser, errors);
  await anvilStudy(study);
  await study.evaluate(() => {
    while (town.tick < 2498) stepTown(town);
    selected = town.crew.find((member) => member.name === "Ravenclaw_Rae");
    if (!selected?.garden || town.tick !== 2498) throw Error("Missed the orangery shift");
    elapsed = 50;
    draw();
  });
  await study.screenshot({
    path: path.join(__dirname, "dist/orangery.png"),
    clip: { x: 300, y: 290, width: 740, height: 260 },
  });
  await craneStudy(study);
  await pounce(study, 0);
  const fights = [];
  for (const start of [4200, 8200]) {
    const combat = await study.evaluate(findContact, start);
    await poses(study, combat);
    fights.push([combat.hit - 5, "landing", combat]);
  }
  await pounce(study, 1);
  await study.close();
  const finish = await openStudy(browser, errors);
  await finishStudy(finish, fights[1][2]);
  await finish.close();
  for (const [start, phase, combat, kit] of [
    [610, "landing", false],
    [2471, "travel", false],
    [3262, "landing", false],
    ...fights,
    [11392, "landing", false, { name: "dunkmaster3000", runner: false }],
    [12963, "landing", false, { name: "zzz_jen", runner: true }],
  ]) {
    const result = await page.evaluate(sample, { start, combat, kit });
    assert.equal(result.phase, phase);
    assert.ok(result.end > result.tick);
    if (combat) assert.ok(result.fightingFrames > 0);
    if (kit) assert.ok(result.travellingFrames >= 100);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(result));
    await page.screenshot({
      path: path.join(__dirname, `dist/pace-${result.tick}.jpg`),
      quality: 92,
    });
  }
}

module.exports = sample;
if (require.main === module)
  chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
    try {
      await run(browser);
    } finally {
      await browser.close();
    }
  });

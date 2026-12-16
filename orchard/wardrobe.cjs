const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

function winterFitting() {
  const panel = document.createElement("canvas");
  panel.width = 768;
  panel.height = 848;
  const film = document.createElement("canvas");
  film.width = 768;
  film.height = 24 * 224;
  const rear = film.cloneNode();
  const brush = panel.getContext("2d");
  brush.fillStyle = "#233337";
  brush.fillRect(0, 0, panel.width, panel.height);
  const world = valley(viewers, true);
  const fittings = [
    [5000, "OatmilkOtis", 1],
    [60000, "xXxKittyKatxXx", 2],
  ];
  for (const [pair, [deadline, name, rank]] of fittings.entries()) {
    const wearer = world.crew.find((member) => member.name === name);
    while (world.tick < deadline && wearer.mantle !== rank) stepTown(world);
    if (wearer.mantle !== rank) throw Error("Unexpected fur rank");
    const slot = costumes.get(name);
    selected = wearer;
    for (const option of [0, 1]) {
      const column = (1 - pair) * 2 + option;
      if (option && !issueOrder(world, name, "mantle")) throw Error("Missing collar");
      showLikeness(wearer);
      brush.drawImage(get("likeness"), column * 192 + 24, 2);
      for (const [row, direction] of [1, 0, -1].entries()) {
        const cycle = atlas.frames[slot][atlas.modes * (direction + 1)];
        for (const [frame, pose] of cycle.entries()) {
          if (!row && frame !== 5) continue;
          dressedPose(wearer, pose, 0, cycle);
          const strip = row === 2 ? rear : film;
          const target = row ? strip.getContext("2d") : brush;
          const top = row ? frame * 224 : 176;
          target.save();
          target.translate(column * 192, top);
          target.beginPath();
          target.rect(0, 0, 192, 224);
          target.clip();
          target.fillStyle = "#788784";
          target.fillRect(0, 0, 192, 224);
          target.drawImage(outfits.get(wearer).layer, -56, -6);
          target.restore();
          if (row && frame === 5)
            brush.drawImage(
              strip,
              column * 192,
              frame * 224,
              192,
              224,
              column * 192,
              176 + row * 224,
              192,
              224,
            );
        }
      }
    }
  }
  selected = null;
  return [
    panel.toDataURL(),
    film.toDataURL("image/webp", 0.98),
    rear.toDataURL("image/webp", 0.98),
  ];
}

function compare() {
  // Follow the load-bearing boot through both steps of every baked walk.
  for (const set of atlas.frames) {
    for (const bearing of [-1, 0, 1]) {
      for (const mode of [0, 3, 6]) {
        const cycle = set[mode + atlas.modes * (bearing + 1)];
        for (const [i, pose] of cycle.entries()) {
          const side = i < 12 ? 1 : -1;
          const anchor = side > 0 ? 10 : 7;
          const forward = (mode === 6 ? 13 : 16) * (1 - (i % 12) / 6);
          const x = bearing ? forward * 0.58 - side * 4 : forward;
          const y = bearing ? forward * bearing * 0.36 + side * 1.36 : 0;
          const floor = pose[anchor + 1] + soleDepth(bearing, pose[anchor + 2]) + 0.28;
          if (Math.abs(pose[anchor] - x) > 0.001 || Math.abs(floor - y) > 0.002)
            throw Error("Sliding boot " + [bearing, mode, i]);
        }
      }
    }
  }
  const starting = town.crew.find((member) => member.name === "xXxKittyKatxXx");
  const states = [starting];
  const ticks = [];
  for (const boots of [true, false]) {
    const world = valley(viewers, true);
    const member = world.crew.find((citizen) => citizen.name === starting.name);
    if (member.bootsFirst !== boots) issueOrder(world, member.name, "kit");
    while (world.tick < 42000 && (fitted(member) < 3 || member.grip !== boots)) stepTown(world);
    states.push(member);
    ticks.push(world.tick);
  }
  const sheet = document.createElement("canvas");
  sheet.width = 840;
  sheet.height = 24 * 252;
  const ink = sheet.getContext("2d");
  const strip = document.createElement("canvas");
  strip.width = 840;
  strip.height = 756;
  const light = ink.createLinearGradient(0, 0, 0, 252);
  light.addColorStop(0, "#435c61");
  light.addColorStop(0.72, "#b9bdab");
  light.addColorStop(1, "#939681");
  const slot = costumes.get(starting.name);
  for (const [row, direction] of [0, -1, 1].entries()) {
    const cycle = atlas.frames[slot][atlas.modes * (direction + 1)];
    if (cycle.length !== 24) throw Error("Expected 24 walking poses");
    for (const [frame, pose] of cycle.entries()) {
      if (row && frame !== 5) continue;
      const context = row ? strip.getContext("2d") : ink;
      context.save();
      context.translate(0, (row || frame) * 252);
      context.fillStyle = light;
      context.fillRect(0, 0, 840, 252);
      for (const [index, member] of states.entries()) {
        selected = member;
        dressedPose(member, pose, 0, cycle);
        context.save();
        context.translate(130 + index * 280, 222);
        context.fillStyle = "#14202344";
        context.beginPath();
        context.ellipse(0, 0, 50, 6, 0, 0, Math.PI * 2);
        context.fill();
        contactShade(context, pose, 2.16);
        context.drawImage(outfits.get(member).layer, -160, -208);
        context.restore();
      }
      context.restore();
    }
  }
  strip.getContext("2d").drawImage(sheet, 0, 5 * 252, 840, 252, 0, 0, 840, 252);
  const cast = document.createElement("canvas");
  cast.width = 1000;
  cast.height = 720;
  const paint = cast.getContext("2d");
  const roster = [...town.crew].sort(
    (first, second) => costumes.get(first.name) - costumes.get(second.name),
  );
  for (const [index, member] of roster.entries()) {
    const direction = [1, 0, -1, 1, 0][index % 5];
    const walk = atlas.frames[costumes.get(member.name)][3 + atlas.modes * (direction + 1)];
    const pose = walk[(index * 7 + 4) % walk.length];
    selected = member;
    dressedPose(member, pose, 3, walk);
    paint.save();
    paint.translate((index % 5) * 200, Math.floor(index / 5) * 240);
    paint.fillStyle = light;
    paint.fillRect(0, 0, 200, 240);
    paint.translate(108, 207);
    paint.fillStyle = "#13252840";
    paint.beginPath();
    paint.ellipse(0, 0, 49, 6, 0, 0, Math.PI * 2);
    paint.fill();
    contactShade(paint, pose, 2.16);
    paint.drawImage(outfits.get(member).layer, -160, -208);
    paint.restore();
  }
  const dyes = document.createElement("canvas");
  dyes.width = 900;
  dyes.height = 412;
  const cloth = dyes.getContext("2d");
  cloth.fillStyle = light;
  cloth.fillRect(0, 0, 900, 412);
  cloth.fillStyle = "#16252a";
  cloth.fillRect(0, 234, 900, 178);
  const walk = atlas.frames[slot][atlas.modes];
  selected = starting;
  const swatches = [];
  for (let index = 0; index < 5; index++) {
    dressedPose(starting, walk[5], 0, walk);
    cloth.drawImage(outfits.get(starting).layer, index * 180 - 102, 0);
    showLikeness(starting);
    cloth.drawImage(get("likeness"), index * 180 + 18, 237);
    swatches.push(starting.look.dye);
    if (!issueOrder(town, starting.name, "dye")) throw Error("Missing dye");
    if (unpackWorld(packWorld(town), viewers).crew[starting.index].look.dye !== starting.look.dye)
      throw Error("Dye lost on restore");
  }
  if (new Set(swatches).size !== 5 || starting.look.dye !== null) throw Error("Dye cycle");
  const cuts = document.createElement("canvas");
  cuts.width = 900;
  cuts.height = 850;
  const study = cuts.getContext("2d");
  study.fillStyle = "#183237";
  study.fillRect(0, 0, 900, 850);
  for (const [row, direction] of [1, 0, -1].entries()) {
    study.fillStyle = light;
    study.save();
    study.translate(0, row * 224);
    study.fillRect(0, 0, 900, 223);
    const cycle = atlas.frames[slot][atlas.modes * (direction + 1)];
    const pose = cycle[5];
    for (let column = 0; column < 5; column++) {
      dressedPose(starting, pose, 0, cycle);
      study.drawImage(outfits.get(starting).layer, column * 180 - 102, -8);
      const { anchors } = detailedFigure(slot, pose, 0, cycle, starting.look, true);
      for (let mount = 7; mount < pose.length; mount++) {
        if (mount >= 20 && mount <= 22) continue;
        if (!(Math.abs(anchors[mount] - pose[mount]) < 0.001)) throw Error(`Moved mount ${mount}`);
      }
      if (row === 0) {
        showLikeness(starting);
        study.drawImage(get("likeness"), column * 180 + 18, 675);
      }
      for (const part of ["hair", "garment"]) {
        if (!issueOrder(town, starting.name, part)) throw Error(`Missing ${part}`);
        if (
          unpackWorld(packWorld(town), viewers).crew[starting.index].look[part] !==
          starting.look[part]
        )
          throw Error(`Lost ${part}`);
      }
    }
    study.restore();
  }
  if (lookId(starting.look)) throw Error("Outfit did not reset");
  const fittings = document.createElement("canvas");
  fittings.width = guardRewards.size * 150 + 48;
  fittings.height = 612 + 25 * 178;
  const sample = fittings.getContext("2d");
  sample.fillStyle = "#16252a";
  sample.fillRect(0, 0, fittings.width, fittings.height);
  sample.fillStyle = "#eae0c7";
  sample.font = "16px Georgia";
  sample.textAlign = "center";
  const distinct = Array.from({ length: 5 }, () => new Set());
  const fitting = { ...starting };
  selected = fitting;
  for (const [column, [name, jewel]] of [...guardRewards].entries()) {
    fitting.jewel = jewel;
    const left = column * 150;
    const item = itemStudy(name);
    distinct[0].add(item.toDataURL());
    sample.drawImage(item, left + 35, 3);
    sample.fillText(name, left + 75, 99);
    showLikeness(fitting);
    distinct[1].add(get("likeness").toDataURL());
    sample.drawImage(get("likeness"), left + 3, 112);
    for (const [row, direction] of [1, 0, -1].entries()) {
      const cycle = atlas.frames[slot][atlas.modes * (direction + 1)];
      dressedPose(fitting, cycle[5], 0, cycle);
      const layer = outfits.get(fitting).layer;
      const top = 289 + row * 108;
      sample.drawImage(layer, 87, 30, 146, 106, left + 2, top, 146, 106);
      const pixels = sample.getImageData(left + 2, top, 146, 106).data;
      distinct[2 + row].add(
        pixels.reduce((hash, value) => Math.imul(hash ^ value, 16777619), 2166136261),
      );
    }
  }
  for (const [index, images] of distinct.entries())
    if (images.size !== guardRewards.size)
      throw Error(`Reward row ${index} has ${images.size} distinct images`);
  const bases = [
    "short_blade",
    "long_blade",
    "great_blade",
    "short_bow",
    "long_bow",
    "war_bow",
    "carbine",
    "musket",
    "long_musket",
    "thorn_switch",
    "briar_staff",
    "elder_staff",
  ];
  const examples = [
    null,
    ...bases.flatMap((base) => ["magic", "rare"].map((rarity) => ({ base, rarity }))),
  ];
  const icons = new Set(),
    portraits = new Set();
  delete fitting.jewel;
  for (const [i, item] of examples.entries()) {
    const top = 612 + i * 178;
    fitting.loot = item ? [{ id: 1, state: "worn", item }] : [];
    fitting.basinStyle = item ? loot.weaponStyle({ item }) : "Sword";
    const style = fitting.basinStyle === "Sword" ? "" : fitting.basinStyle;
    if (item) {
      const icon = itemStudy(item.base);
      icons.add(icon.toDataURL());
      sample.drawImage(icon, 32, top + 12);
      sample.fillText(item.base.replace("_", " "), 72, top + 112);
      sample.fillText(item.rarity, 72, top + 136);
    } else sample.fillText("Default", 72, top + 94);
    showLikeness(fitting);
    portraits.add(get("likeness").toDataURL());
    sample.drawImage(get("likeness"), 145, top + 3);
    for (const [column, dir] of [-1, 0, 1, 0].entries()) {
      const mode = column === 3 ? 1 : 0;
      const frames = atlas.frames[slot][mode + atlas.modes * (dir + 1)];
      const cycle = mode && style ? sortieCycle(frames, style) : frames;
      const pose = cycle[mode ? Math.floor(cycle.length / 2) : 5];
      dressedPose(fitting, pose, mode, cycle, "", style);
      sample.drawImage(outfits.get(fitting).layer, 290 + column * 150 - 30, top + 4, 210, 168);
    }
  }
  if (icons.size !== bases.length || portraits.size !== examples.length)
    throw Error(
      "Rolled gear not distinct: " + icons.size + " icons, " + portraits.size + " portraits",
    );
  const salvage = document.createElement("canvas");
  salvage.width = 900;
  salvage.height = 203;
  const parts = salvage.getContext("2d");
  parts.fillStyle = "#16252a";
  parts.fillRect(0, 0, salvage.width, salvage.height);
  parts.font = "16px Georgia";
  parts.textAlign = "center";
  parts.fillStyle = "#eae0c7";
  const drawings = new Set();
  for (const [index, name] of Object.values(fieldEngines)
    .flatMap((engine) => engine.parts)
    .entries()) {
    if (!salvageParts.has(name)) throw Error(`No drawing for ${name}`);
    const item = itemStudy(name);
    drawings.add(item.toDataURL());
    const center = index * 150 + 75;
    parts.save();
    parts.translate(center, 70);
    parts.scale(3.4, 3.4);
    paintSalvage(parts, salvageParts.get(name));
    parts.restore();
    parts.fillText(name, center, 155);
    parts.drawImage(item, center - 9, 167, 19, 19);
  }
  if (drawings.size !== salvageParts.size) throw Error("Duplicate salvage artwork");
  selected = starting;
  return {
    salvage: salvage.toDataURL(),
    fittings: fittings.toDataURL(),
    cuts: cuts.toDataURL(),
    dyes: dyes.toDataURL(),
    name: starting.name,
    kits: states.map((member) => [member.inlay, !!member.harness]),
    ticks,
    motion: sheet.toDataURL("image/webp", 0.95),
    strip: strip.toDataURL(),
    cast: cast.toDataURL(),
  };
}

async function capture(browser) {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 1920, height: 1080 },
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://orchard.test") return route.abort();
    return route.fulfill({ path: path.join(__dirname, url.pathname) });
  });
  await page.goto("http://orchard.test/index.html");
  await page.waitForFunction(() => window.built, null, { timeout: 5000 });
  await page.evaluate(() => {
    const image = new OffscreenCanvas(10, 30);
    const art = image.getContext("2d");
    for (const [i, colour] of ["red", "lime", "blue"].entries()) {
      art.fillStyle = colour;
      art.fillRect(0, i * 10, 10, 10);
    }
    const layer = new OffscreenCanvas(32, 32);
    const ink = layer.getContext("2d", { willReadFrequently: true });
    ink.translate(15, 15);
    const outfit = { look: { face: 3 } };
    const strip = {
      image,
      outfit,
      direction: 0,
      mode: 0,
      density: 1,
      frames: [
        [5, 8, 4],
        [5, 8, 6],
        [5, 8, 7],
      ],
    };
    for (const bad of [
      { direction: 2 },
      { density: 0 },
      { mode: 6 },
      {
        frames: [
          [5, 8, 4],
          [5, 8, 11],
        ],
      },
    ]) {
      let failed = false;
      try {
        registerWalk({ ...strip, ...bad });
      } catch {
        failed = true;
      }
      if (!failed) throw Error("Accepted bad walk");
    }
    registerWalk(strip);
    const draw = (member, phase, direction = 0, mode = 0, style = "") =>
      paintedWalk(ink, member, mode, direction, style, phase, 1);
    for (const [phase, channel] of [
      [0, 0],
      [0.34, 1],
      [0.65, 2],
      [0.98, 0],
      [1.34, 1],
    ]) {
      if (!draw(outfit, phase) || ink.getImageData(10, 7, 1, 1).data[channel] !== 255)
        throw Error("Walk phase or origin lost");
    }
    if (
      draw(outfit, 0, 1) ||
      draw(outfit, 0, -1) ||
      draw(outfit, 0, 0, 3) ||
      draw(outfit, 0, 0, 0, "Bow")
    )
      throw Error("Wrong walk");
    for (const override of [
      { look: { face: 2 } },
      { look: { face: 3, dye: 1 } },
      { look: { face: 3, hair: 2 } },
      { grip: true },
      { harness: true },
      { jewel: { kind: "drake" } },
      { sash: { worn: true } },
      { laurel: { worn: true } },
    ])
      if (draw({ ...outfit, ...override }, 0)) throw Error("Walk concealed a change of kit");
    paintedWalks.clear();
  });
  const cast = await page.evaluate(() => ({
    founders: town.crew.map((member) => member.look.face),
    revised: Object.keys(principalStudies).map(Number),
    size: residents.length,
  }));
  assert.deepEqual(
    cast,
    {
      founders: Array.from({ length: 15 }, (_, index) => index),
      revised: [0, 1, 2, 6, 8, 10, 14],
      size: 15,
    },
    "Check the founding cast against the art handoff before changing the register",
  );
  const result = await page.evaluate(compare);
  assert.deepEqual(result.kits, [
    [0, false],
    [1, true],
    [3, false],
  ]);
  const output = path.join(__dirname, "dist");
  const winter = await page.evaluate(winterFitting);
  const contact = await page.evaluate(async (data) => {
    const film = new Image();
    film.src = data;
    await film.decode();
    const sheet = document.createElement("canvas");
    sheet.width = 6 * 160;
    sheet.height = 2 * 208;
    const ink = sheet.getContext("2d");
    for (const [i, n] of [0, 4, 8, 12, 16, 20].entries()) {
      for (const row of [0, 1])
        ink.drawImage(film, row * 384 + 16, n * 224 + 16, 160, 208, i * 160, row * 208, 160, 208);
    }
    return sheet.toDataURL();
  }, winter[2]);
  const opacity = await page.evaluate(() => {
    const ink = woolDabs().getContext("2d");
    return Array.from({ length: 8 }, (_, i) => {
      const pixels = ink.getImageData(i * 32, 0, 32, 40).data;
      let total = 0;
      for (let n = 3; n < pixels.length; n += 4) total += pixels[n];
      return total;
    });
  });
  console.log("Wool pigment", opacity);
  assert.ok(
    opacity.every((value) => value > 0),
    "A pigment sample was erased",
  );
  await page.evaluate(() => {
    for (const citizen of town.crew) {
      for (const [offset, id] of ["hair", "garment", "dye"].entries()) {
        const count = 1 + (((citizen.index >> (offset % 2)) + offset * 3) % 4);
        for (let step = 0; step < count; step++)
          if (!issueOrder(town, citizen.name, id)) throw Error(id);
      }
    }
  });
  const pace = await page.evaluate(require("./pace.cjs"), { start: 610 });
  assert.ok(pace.end > pace.tick);
  console.log("Custom crew", JSON.stringify(pace));
  await page.screenshot({ path: path.join(output, "tailors.jpg"), quality: 94 });
  await page.goto("http://orchard.test/index.html?mantle");
  await page.waitForFunction(() => window.built);
  await page.evaluate(() => {
    selected = town.crew.find((member) => member.name === "xXxKittyKatxXx");
    while (
      town.tick < 72000 &&
      !(
        selected.mantle === 2 &&
        regionIndex(town) === 2 &&
        town.phase === "landing" &&
        selected.role === 7 &&
        selected.progress > 450
      )
    )
      stepTown(town);
    if (town.tick === 72000) throw Error("No silver fitting at the Works");
    if (selected.mantle !== 2) throw Error("Missing earned silver mantle");
    draw();
  });
  await page.screenshot({ path: path.join(output, "mantle-landing.jpg"), quality: 96 });
  const likeness = () => page.evaluate(() => get("likeness").toDataURL());
  const full = await likeness();
  await page.keyboard.press("m");
  assert.equal(await page.evaluate(() => selected.collarOnly), true);
  assert.notEqual(await likeness(), full, "Following still shows the full cloak");
  await page.keyboard.press("m");
  assert.equal(await likeness(), full, "Following did not restore the cloak");
  for (const [file, data] of [
    ["walk.webp", result.motion],
    ["mantles.png", winter[0]],
    ["mantles-steps.png", contact],
    ["mantles.webp", winter[1]],
    ["mantles-rear.webp", winter[2]],
    ["bearings.png", result.strip],
    ["costumes.png", result.cast],
    ["dyes.png", result.dyes],
    ["cuts.png", result.cuts],
    ["rewards.png", result.fittings],
    ["salvage.png", result.salvage],
  ]) {
    fs.writeFileSync(path.join(output, file), Buffer.from(data.split(",")[1], "base64"));
  }
  fs.writeFileSync(
    path.join(output, "wardrobe.html"),
    `<!doctype html><meta charset="utf-8">
<title>Orchard Lock · Fittings</title><style>
body{margin:2rem auto;max-width:840px;background:#16252a;color:#eee8d9;font:17px Georgia}
header{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin:1em 0}
section{aspect-ratio:840/252;overflow:hidden;margin-bottom:2rem}img{width:100%;display:block}
@media(prefers-reduced-motion:no-preference){section img{animation:walk .88s steps(24) infinite}}
@keyframes walk{to{transform:translateY(-100%)}}</style>
<header><span>Starting clothes</span><span>Runner · tick ${result.ticks[0]}</span><span>Blade · tick ${result.ticks[1]}</span></header>
<section><img src="walk.webp" alt="Walking cycle"></section><img src="bearings.png" alt="Profile, away and toward">
<p>Y · Original, madder, indigo, myrtle and mulberry</p><img src="dyes.png" alt="The same citizen wearing five colours">
<p>A · Hair &nbsp; W · Clothes</p><img src="cuts.png" alt="One citizen in five outfits, from three bearings"><img src="tailors.jpg" alt="Fifteen customised citizens on the landing">
<p>Guardian rewards · fitting study</p><img src="rewards.png" alt="Six inventory drawings and the corresponding shoulder pieces on one citizen, seen from three bearings">
<p>M · Silver mantle and collar, then tawny mantle and collar</p>
<section style="aspect-ratio:768/224"><img src="mantles.webp" alt="Walking with both ranks of lynx fur"></section>
<section style="aspect-ratio:768/224"><img src="mantles-rear.webp" alt="The same fittings from behind"></section><img src="mantles.png" alt="Mantle fittings from three bearings">
<p>Machine salvage · shell and drive pairs</p><img src="salvage.png" alt="Reaper, dredger and sower parts enlarged and at inventory size">
<img src="costumes.png" style="margin-top:2rem" alt="Citizens in starting clothes, in roster order">
<main style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px 4px;text-align:center;margin-top:2rem"></main>
<script src="data.js"></script><script>
const register=document.querySelector('main');
[...viewers].sort().forEach((name,index)=>{
  const portrait=document.createElement('div');
  const panel=document.createElement('div');
  panel.style.cssText='aspect-ratio:288/344;margin-bottom:6px;background:url(lock-studies.webp) '+(index%3)*50+'% '+Math.floor(index/3)*25+'% / 300% auto no-repeat';
  portrait.append(panel,name);
  register.append(portrait);
});
</script>`,
  );
  console.log(result.name, result.ticks, "→ orchard/dist/wardrobe.html");
}

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    await capture(browser);
  } finally {
    await browser.close();
  }
});

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const { tmpdir } = require("node:os");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

function samples(load, court, jewel, make, glass) {
  const groups = [];
  const r = load("runtime");
  const oldSave = (names, tick, style) =>
    r.packWorld(require("./legacy-herd.cjs")(r, names, tick, style));
  function run(size, name, save, arrivals = []) {
    const names = Array.isArray(size)
      ? size
      : Array.from({ length: size }, (_, i) => "Demo" + (i + 1));
    const open = (s) =>
      load("clock").localClock(
        names,
        s,
        null,
        undefined,
        true,
        arrivals.length ? { active: () => arrivals, pending: () => [] } : undefined,
      );
    let owner = open(save);
    const start = owner.frame();
    const shots = [];
    const group = { names, start, shots, arrivals };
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
      flywheel: () => assert(owner.flywheel()),
      lens: () => assert(owner.lens()),
      advance,
      order,
      shot,
      restart,
      save: () => owner.snapshot(),
      state: () => r.unpackWorld(owner.snapshot(), names, arrivals),
      refuse: (who, text) => assert.ok(!owner.chat(who, "!" + text)),
    };
  }
  if (process.argv.includes("--returns")) {
    const names = Array.from({ length: 97 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
    const trip = run(names, "Demo22");
    trip.advance(2173);
    for (const name of names) trip.order("recall", name);
    trip.advance(2172 + 1910);
    for (const name of names) trip.order("gather Copper", name);
    trip.shot(2172 + 1934, "queued", 0);
    trip.restart();
    trip.shot(2172 + 1935, "held", 0);
    return groups;
  }
  if (process.argv.includes("--reel")) {
    for (const wear of [false, true]) {
      const trip = run(require("./crew.cjs").readCrew().names, "xXxKittyKatxXx");
      if (wear) trip.shot(32400, "recipe", 54, /Field reel.*!reel 54 keep 1/s);
      else trip.advance(32400);
      trip.order("reel 45 keep 1");
      trip.order("wear 31");
      if (wear) {
        trip.order("wear 45");
        trip.shot(32401, "equipped", 45, /Field reel.*14 ticks/s);
      }
      trip.advance(39220);
      trip.restart();
      trip.shot(39232, wear ? "loaded" : "gathering", 0);
      trip.shot(40145, wear ? "banked" : "returning", 0);
    }
    return groups;
  }
  if (process.argv.includes("--fletch")) {
    const names = require("./crew.cjs").readCrew().names;
    for (const crafted of [false, true]) {
      const trip = run(names, "joshyboy88");
      for (const name of names) trip.order("else style bow", name);
      trip.advance(32200);
      if (crafted) {
        trip.shot(32200, "recipe", 53, /Kestrel.*!fletch 53 keep 2/s);
        trip.order("fletch 53 keep 2");
        trip.shot(32220, "crafted", 53, /Kestrel.*another fighter/s);
      }
      trip.order("wear 53");
      trip.order("else site lead");
      trip.order("else site lead", "LuckyLuka_");
      const release = crafted ? 38845 : 38782;
      trip.advance(release);
      trip.restart();
      trip.shot(release, crafted ? "cover" : "ordinary", 0);
      trip.shot(release + 3, crafted ? "covered-hit" : "ordinary-hit", 0);
    }
    return groups;
  }
  if (process.argv.includes("--bind")) {
    const names = require("./crew.cjs").readCrew().names;
    const trip = run(names, "xXxKittyKatxXx", oldSave(names, 32399, "briar"));
    trip.advance(32400);
    trip.order("give 48 xXxKittyKatxXx", "dunkmaster3000");
    trip.order("accept 48");
    trip.shot(32400, "recipe", 48, /Bindweed.*!bind 48 keep 1/s);
    trip.order("bind 48 keep 1");
    trip.shot(32401, "bound", 48, /Bindweed.*18 ticks/s);
    trip.order("wear 48");
    trip.advance(34658);
    trip.restart();
    trip.shot(34671, "held-briar", 48, /Bindweed/);
    return groups;
  }
  if (process.argv.includes("--winding")) {
    for (const fit of [false, true]) {
      const trip = run(require("./crew.cjs").readCrew().names, "pixel_pete");
      trip.order("rule site copper if stock<28");
      for (const tick of [14489, 26223, 37974, 49964, 61882]) {
        trip.advance(tick);
        if (fit || tick < 61882) trip.flywheel();
      }
      trip.restart();
      trip.advance(99419);
      trip.restart();
      trip.shot(99435, fit ? "winding-live" : "winding-base", 0);
      trip.shot(99480, fit ? "winding-end" : "winding-control", 0);
    }
    return groups;
  }
  if (process.argv.includes("--stock")) {
    const trip = run(require("./crew.cjs").readCrew().names, "LuckyLuka_");
    for (const order of [
      "rule site reeds if stock<4",
      "rule site salt if stock<6",
      "rule site flax if stock<6",
      "rule site pears if stock<10",
      "else site copper",
    ])
      trip.order(order);
    trip.shot(2500, "reeds", 0);
    trip.restart();
    trip.shot(2615, "salt", 0);
    trip.shot(3140, "pears", 0);
    trip.shot(14495, "next", 0);
    return groups;
  }
  if (process.argv.includes("--starch")) {
    for (const starch of [false, true]) {
      const trip = run(require("./crew.cjs").readCrew().names, "dunkmaster3000");
      trip.advance(2285);
      trip.order("mill", "tinytoaster");
      trip.advance(21548);
      if (starch) trip.shot(21548, "starch-menu", 43, /Buckram.*!starch 43 keep 2/s);
      trip.order((starch ? "starch" : "hoist") + " 43 keep 2");
      if (starch) trip.shot(21549, "buckram", 43, /Buckram.*Trail stagger/s);
      trip.order("wear 43");
      trip.advance(24141);
      trip.restart();
      trip.shot(24190, starch ? "early" : "late", 0);
    }
    return groups;
  }
  if (process.argv.includes("--hoist")) {
    for (const rig of [false, true]) {
      const trip = run(require("./crew.cjs").readCrew().names, "dunkmaster3000");
      trip.advance(21548);
      if (rig) {
        trip.shot(21548, "recipe", 43, /!hoist 43 keep 1.*Lose.*!hoist 43 keep 2/s);
        trip.order("hoist 43 keep 1");
        trip.shot(21549, "rigged", 43, /Hoist.*lethal/s);
      }
      trip.order("wear 43");
      const start = rig ? 26265 : 26208;
      trip.advance(start);
      trip.order("gather Opal");
      trip.order("bow");
      trip.advance(start + 1);
      trip.order("push");
      if (rig) {
        trip.shot(26901, "rescue", 0);
        trip.restart();
        trip.shot(27000, "returning", 0);
        trip.shot(27411, "aboard", 0);
      } else trip.shot(26840, "fallen", 0);
    }
    return groups;
  }
  if (process.argv.includes("--reach")) {
    for (const escort of [false, true]) {
      const trip = run(require("./crew.cjs").readCrew().names, escort ? "goofguy" : "OatmilkOtis");
      trip.advance(96600);
      for (const [who, style] of [
        ["LuckyLuka_", "sword"],
        ["OatmilkOtis", "bow"],
        ...(escort ? [["goofguy", "musket"]] : []),
      ]) {
        trip.order("else site quartz", who);
        trip.order("else style " + style, who);
      }
      trip.order("else site flax", "xXxKittyKatxXx");
      trip.advance(97463);
      trip.restart();
      trip.shot(97464, escort ? "reach-musket" : "reach-bow", 0);
      trip.shot(97471, escort ? "hit-musket" : "hit-bow", 0);
      trip.shot(97481, escort ? "early-kill" : "still-fighting", 0, undefined, "OatmilkOtis");
    }
    return groups;
  }
  if (process.argv.includes("--sweep")) {
    for (const paired of [true, false]) {
      const trip = run(require("./crew.cjs").readCrew().names, "OatmilkOtis");
      trip.advance(84700);
      for (const who of ["LuckyLuka_", "OatmilkOtis"]) {
        trip.order("else site opal", who);
        if (!paired) trip.order("rule style musket if sweep==2", who);
        trip.order("else style bow", who);
      }
      trip.advance(85316);
      trip.restart();
      trip.shot(85317, paired ? "sweep-warning" : "split", 0);
      trip.shot(85327, paired ? "swept" : "separate", 0);
      trip.shot(85425, paired ? "retreat" : "harvest", 0);
    }
    return groups;
  }
  if (process.argv.includes("--parry")) {
    const names = require("./crew.cjs").readCrew().names;
    const who = "joshyboy88";
    const trip = run(names, who);
    trip.advance(80500);
    trip.order("wear 53");
    trip.order("else site lead");
    trip.advance(85783);
    const prior = trip.state();
    const scout = prior.crew.find((m) => m.name === who);
    scout.xp.hunting = require("../packages/sim/src/skills.ts").XP_TABLE[40] - 1;
    const control = run(names, who, r.packWorld(prior));
    control.shot(85784, "wounded", 0);
    trip.restart();
    trip.shot(85783, "parry-ready", 0);
    trip.shot(85784, "blocked", 0);
    trip.shot(85795, "cleared", 0);
    trip.shot(87600, "parry-skills", "skills", /Blade parries reaper hit 3/);
    return groups;
  }
  if (process.argv.includes("--reaper")) {
    for (const relief of [false, true]) {
      const trip = run(require("./crew.cjs").readCrew().names, "joshyboy88");
      trip.advance(73167);
      if (relief) trip.order("gather Copper", "LuckyLuka_");
      trip.advance(73507);
      trip.restart();
      trip.shot(73510, relief ? "reaper-relief" : "reaper-fast", 0);
      trip.shot(73523, relief ? "reaper-warning" : "reaper-hit", 0);
    }
    const solo = run(require("./crew.cjs").readCrew().names, "joshyboy88");
    solo.advance(73000);
    solo.order("rule style musket if reaper==1");
    solo.advance(73167);
    solo.restart();
    solo.shot(73523, "solo-kill", 0);
    solo.shot(73950, "solo-bank", 0);
    return groups;
  }
  if (process.argv.includes("--drill")) {
    for (const sword of [false, true]) {
      const trip = run(require("./crew.cjs").readCrew().names, "LuckyLuka_");
      trip.advance(61350);
      trip.order("else style bow");
      trip.order("else style bow", "OatmilkOtis");
      if (sword) trip.order("rule style sword if drill==1", "OatmilkOtis");
      trip.advance(61353);
      for (const name of ["LuckyLuka_", "OatmilkOtis"]) {
        trip.order("gather Bog oak", name);
      }
      trip.order("recall", "Ravenclaw_Rae");
      trip.advance(61620);
      trip.restart();
      trip.shot(61622, sword ? "drill-open" : "drill-guard", 0);
      trip.shot(61622, sword ? "drill-full" : "drill-reduced", [sword ? "−3" : "−1"]);
      if (!sword) trip.shot(61671, "drill-spent", 0);
    }
    return groups;
  }
  if (process.argv.includes("--dredger")) {
    const trip = run(require("./crew.cjs").readCrew().names, "quietkoala");
    trip.advance(36000);
    for (const m of trip.state().crew) {
      trip.order("else hunt stay", m.name);
      if (m.index % 2) trip.order("else style bow", m.name);
    }
    trip.shot(59425, "core-bow", 0);
    trip.restart();
    trip.shot(59457, "core-sword", 0, null, "pixel_pete");
    trip.shot(59465, "core-stagger", 0, null, "pixel_pete");
    trip.shot(94720, "core-range", 0, null, "dunkmaster3000");
    trip.shot(94748, "core-switch", 0, null, "tinytoaster");
    return groups;
  }
  if (process.argv.includes("--pack")) {
    const who = "dunkmaster3000";
    const trip = run(require("./crew.cjs").readCrew().names, who);
    trip.advance(14488);
    trip.flywheel();
    trip.shot(56215, "pack-ready", "skills", /!help pack/);
    trip.order("else hunt stay");
    trip.order("rule pack stash if bag>=6");
    trip.shot(56216, "pack-stashed", 11, /Bag 5\/6 · Stash 1\/12/);
    trip.restart();
    trip.shot(56675, "pack-drop", 86, /carried/i);
    trip.shot(56966, "pack-bank", 86, /Bag 6\/6 · Stash 1\/12/);
    return groups;
  }
  if (process.argv.includes("--recall") || process.argv.includes("--cargo")) {
    const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
    const trip = run(names, "Demo41");
    for (const at of [15351, 28658, 41934]) {
      trip.advance(at);
      trip.flywheel();
    }
    trip.shot(95109, "recall-skill", "skills", /!recall full pace/);
    if (process.argv.includes("--cargo")) {
      trip.order("rule cargo recall if ticks<=700");
      trip.shot(95935, "recall-ready", 0);
      trip.advance(97121);
    } else {
      trip.shot(97161, "recall-ready", 0);
      trip.order("recall");
    }
    trip.restart();
    trip.shot(97311, "recall-fast", 0);
    trip.shot(97723, "recall-shield", 0);
    return groups;
  }
  if (process.argv.includes("--flank")) {
    const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
    const trip = run(names, "Demo41");
    for (const at of [15351, 28658, 41934]) {
      trip.advance(at);
      trip.flywheel();
    }
    trip.shot(108492 + 1750, "flank-warning", 0);
    const control = run(names, "Demo41", trip.save());
    control.shot(108492 + 2650, "flank-control", 0);
    trip.order("recall");
    trip.shot(108492 + 2145, "flank-hit", 0);
    trip.restart();
    trip.shot(108492 + 2650, "flank-end", 0);
    return groups;
  }
  if (process.argv.includes("--opening")) {
    const { names } = require("./crew.cjs").readCrew();
    const trip = run(names, names[0]);
    for (const tick of [14489, 26223, 37974]) {
      trip.advance(tick);
      trip.flywheel();
    }
    trip.advance(97301);
    trip.order("gather Amber");
    trip.order("gather Silver", names[1]);
    trip.shot(97300 + 1800, "opening", 0);
    trip.lens();
    trip.restart();
    trip.shot(97300 + 2140, "opening-hit", 0);
    trip.shot(97300 + 2620, "opening-end", 0);
    return groups;
  }
  if (process.argv.includes("--flour")) {
    const trip = run(require("./crew.cjs").readCrew().names, "OatmilkOtis");
    trip.advance(14489);
    trip.flywheel();
    trip.advance(144598);
    trip.order("recall", "tinytoaster");
    trip.order("gather Barley");
    trip.order("mill");
    trip.order("rule cargo recall if load>=16");
    trip.advance(146104);
    trip.restart();
    trip.shot(146109, "hoist", 0);
    trip.shot(146122, "flour-back", 0);
    trip.shot(146230, "flour-stored", 0);
    trip.shot(147248, "flour-skills", "skills", /!mill → 16 flour/);
    return groups;
  }
  if (process.argv.includes("--transfer")) {
    const trip = run(require("./crew.cjs").readCrew().names, "goofguy");
    trip.advance(14489);
    trip.flywheel();
    trip.shot(275792, "salt", 0);
    trip.order("gather Iron");
    trip.restart();
    trip.shot(275900, "transfer", 0);
    trip.shot(276012, "iron", 0);
    trip.shot(277575, "banked-iron", 0);
    trip.shot(278162, "transfer-skills", "skills", /New site → full pace/);
    return groups;
  }
  if (process.argv.includes("--restart")) {
    const trip = run(require("./crew.cjs").readCrew().names, "pixel_pete");
    trip.advance(14489);
    trip.flywheel();
    trip.shot(277444, "dry", 0);
    trip.restart();
    trip.shot(277445, "restarted", 0);
    trip.shot(278131, "saved-stock", 0);
    trip.shot(278162, "restart-skills", "skills", /Shield \+ wheel empty → 4/);
    return groups;
  }
  if (process.argv.includes("--lens")) {
    const trip = run(require("./crew.cjs").readCrew().names, "tinytoaster");
    trip.advance(14489);
    trip.flywheel();
    trip.advance(168465);
    trip.order("gather Amber", "LuckyLuka_");
    trip.order("gather Silver", "OatmilkOtis");
    trip.advance(168464 + 1900);
    trip.lens();
    trip.restart();
    trip.shot(168464 + 2140, "lens-rush", 0);
    trip.shot(168464 + 2620, "lens-end", 0);
    trip.shot(168464 + 2651, "lens-skills", "skills", /Shield ×2 <8 or lens/);
    return groups;
  }
  if (process.argv.includes("--rush")) {
    const trip = run(require("./crew.cjs").readCrew().names, "SirNapsAlot");
    trip.advance(14488);
    trip.flywheel();
    trip.shot(61881 + 1800, "warning", 0);
    trip.restart();
    trip.shot(61881 + 2549, "attack", 0);
    trip.shot(61881 + 2651, "engineer", "skills", /Shield ×2 below 8/);
    trip.shot(73737 + 1800, "middle", 0);
    return groups;
  }
  if (process.argv.includes("--reforge")) {
    const who = "pixel_pete";
    const seed = run(require("./crew.cjs").readCrew().names, who);
    seed.order("else site copper");
    seed.order("else bench bank");
    seed.shot(6550, "forge-menu", 1, /!reforge 1 1 fire.*6% lightning → fire · 2 Copper \(84\)/s);
    for (const change of [false, true]) {
      const trip = run(seed.group.names, who, seed.save());
      if (change) {
        trip.order("reforge 1 1 fire");
        trip.restart();
        trip.shot(6551, "forged", 1, /Fire Resistance/i);
      } else trip.advance(6551);
      trip.order("wear 1");
      trip.order("else job third");
      trip.order("else hunt stay");
      trip.shot(
        7398,
        change ? "drake-fire" : "drake-lightning",
        1,
        change ? /Fire Resistance/i : /Lightning Resistance/i,
      );
    }
    return groups;
  }
  if (process.argv.includes("--dash")) {
    const who = "Demo11";
    const control = run(12, who);
    control.order("else hunt stay");
    control.shot(1, "learning", "skills", /Dash at 2/);
    control.advance(7751);
    const tide = control.state();
    tide.open = 121;
    const ordinary = run(12, who, r.packWorld(tide));
    const trip = run(12, who, r.packWorld(tide));
    trip.order("rule haul dash if ticks<=137");
    trip.shot(7752, "drop", "skills", /Dash ready[\s\S]*!rule haul dash if ticks<=150/);
    trip.restart();
    trip.shot(7830, "running", 10, /#10/);
    ordinary.shot(7830, "ordinary", 10, /#10/);
    ordinary.shot(7872, "flood", null, /#10/);
    trip.shot(7872, "safe", 10, /#10/);
    return groups;
  }
  if (process.argv.includes("--brace")) {
    const who = "tinytoaster",
      names = require("./crew.cjs").readCrew().names;
    const control = run(names, who);
    control.shot(1, "learning", "skills", /Brace at 2/);
    control.advance(76478);
    const collision = control.state();
    Object.assign(collision.crew[14], {
      direction: -1,
      progress: 1,
      load: 1,
      creditor: collision.crew[0].name,
    });
    collision.crew[0].client = collision.crew[14].name;
    const repayment = run(names, who, r.packWorld(collision));
    repayment.order("else lift brace");
    repayment.shot(76479, "repaid", "skills", /Brace ready/);
    const trip = run(names, who, control.save());
    trip.order("rule lift brace if glass>=2");
    trip.restart();
    control.shot(76479, "ordinary", "skills", /Brace ready/);
    trip.shot(76479, "braced", "skills", /Brace ready/);
    trip.restart();
    trip.shot(76499, "paid", "skills", /Brace ready/);
    trip.shot(76509, "brace-ended", "skills", /Brace ready/);

    return groups;
  }
  if (process.argv.includes("--counter")) {
    const names = require("./crew.cjs").readCrew().names;
    const trip = run(names, "joshyboy88", oldSave(names, 54876, "musket"));
    trip.shot(54876, "counter-hit", ["−26"]);
    trip.shot(54877, "musket", "skills", /Hunting 35.*Musket \+6/s);
    const later = run(names, "dunkmaster3000", oldSave(names, 128359, "musket"));
    later.restart();
    later.shot(128360, "counter-save", ["Kill −21"], null, "dunkmaster3000");
    return groups;
  }
  if (process.argv.includes("--aim")) {
    const trip = run(require("./crew.cjs").readCrew().names, "joshyboy88");
    trip.advance(35000);
    for (const who of ["SirNapsAlot", "joshyboy88"]) {
      trip.order("else hunt snare", who);
      trip.order("else style bow", who);
    }
    trip.shot(35801, "archer", "skills", /Bow \+4 in Snare at 30/);
    trip.shot(35816, "aimed", ["−19"]);
    trip.restart();
    trip.shot(35830, "aim-kill", ["Kill −7"]);
    trip.shot(35834, "archer-ready", "skills", /Hunting 30.*Bow \+4 in Snare(?! at)/s);
    return groups;
  }
  if (process.argv.includes("--snare")) {
    const who = "xXxKittyKatxXx";
    const group = require("./crew.cjs").readCrew().names;
    const control = run(group, who);
    control.shot(7472, "charged", "skills", /Snare ready/);
    const trip = run(group, who);
    trip.advance(7433);
    trip.order("rule hunt snare if ticks>=0");
    const collision = trip.state();
    trip.shot(7444, "locked", "skills", /Snare at 20/);
    // One turn from opening, on the same tick as the shell break.
    // Hold the drake party until the rail hunters land their blow.
    for (const hunter of collision.crew) if (hunter.role === 7) hunter.stun = 11;
    while (collision.tick < 7444) r.stepVoyage(collision);
    const gate = collision.packs[1];
    delete gate.raised;
    delete gate.donor;
    gate.turns = 213;
    Object.assign(collision.crew[3], { winding: true, divert: false });
    // Line up the drake's last hit with the shell break as well.
    const other = collision.crew[11];
    other.xp.hunting = 4600;
    other.strike = 7;
    Object.assign(collision.packs[2], { health: 1, charge: 18 });
    const sluice = run(group, who, r.packWorld(collision));
    sluice.order("else hunt snare", other.name);
    sluice.shot(7445, "sluice", "skills", /Snare ready/);
    sluice.restart();
    sluice.shot(7475, "last", "skills", /Snare ready/);
    sluice.shot(7476, "expired", "skills", /Snare ready/);
    trip.restart();
    trip.shot(7445, "unlocked", "skills", /Snare ready/);
    trip.restart();
    trip.shot(7472, "held", "skills", /Snare ready/);
    trip.shot(7629, "snared-finish", ["Kill −4"]);
    return groups;
  }
  if (process.argv.includes("--rattle")) {
    const names = Array.from({ length: 28 }, (_, i) => "Demo" + (i + 1));
    const seed = run(names, "Demo7", oldSave(names, 19000));
    seed.order("else job first", "Demo17");
    seed.order("else hunt stay", "Demo17");
    seed.order("else job first");
    seed.order("else hunt stay");
    seed.shot(20454, "rattle-drop", 123, /The Rattle.*carried/is);
    seed.advance(21097);
    seed.order("discard 112", "Demo20");
    seed.order("give 123 Demo20");
    seed.order("accept 123", "Demo20");
    seed.order("else job third");
    seed.order("else job third", "Demo20");
    seed.order("else hunt stay", "Demo20");
    seed.order("else job third", "Demo26");
    seed.order("else job first", "Demo24");
    for (const wear of [false, true]) {
      const start = run(28, "Demo20", seed.save());
      if (wear) start.order("wear 123");
      start.advance(21800);
      const solo = require("./legacy-herd.cjs").soloKeeper(start.state());
      const trip = run(28, "Demo20", r.packWorld(solo));
      trip.advance(21952);
      trip.restart();
      trip.shot(
        21956,
        wear ? "rattle-target" : "rattle-stored",
        123,
        wear ? /worn.*Draw trail charges/is : /stored/i,
      );
      trip.shot(
        21974,
        wear ? "rattle-rare" : "rattle-magic",
        134,
        wear ? /rare/i : /magic/i,
        "Demo26",
      );
    }
    return groups;
  }
  if (process.argv.includes("--blot")) {
    require("./blot-view.cjs")(run, r);
    return groups;
  }
  if (process.argv.includes("--silver")) {
    const names = require("./crew.cjs").readCrew().names;
    for (const silver of [false, true]) {
      const trip = run(names, "joshyboy88");
      for (const tick of [14489, 26223, 37974]) {
        trip.advance(tick);
        trip.flywheel();
      }
      trip.advance(99951);
      if (silver) {
        trip.shot(99951, "silver-skills", "skills", /!help temper/);
        trip.shot(
          99951,
          "recipe-silver",
          44,
          /!temper 44 1.*\+4 T5.*!temper 44 1 silver.*\+6 T5.*4 Silver.*4 Salt/s,
        );
      }
      trip.order("temper 44 1" + (silver ? " silver" : ""));
      trip.restart();
      trip.advance(99952);
      trip.order("wear 44");
      for (let i = 0; i < 3; i++) trip.order("trail");
      trip.shot(100866, silver ? "silver-finish" : "ordinary-hit", [silver ? "Kill −13" : "−12"]);
    }
    return groups;
  }
  if (process.argv.includes("--temper")) {
    require("./temper-view.cjs")(run);
    return groups;
  }
  if (process.argv.includes("--stash")) {
    require("./stash-view.cjs")(run, r);
    return groups;
  }
  if (process.argv.includes("--style")) {
    require("./style-view.cjs")(run);
    return groups;
  }
  if (process.argv.includes("--hits")) {
    require("./hit-view.cjs").samples(run, r);
    return groups;
  }
  if (glass) {
    require("./glass-view.cjs")(run, r, process.argv.includes("--control"));
    return groups;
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
  winter.advance(7007);
  const mantleId = (trip) =>
    trip.state().crew[2].loot.find((p) => p.state === "worn" && p.item.rarity === "tailored").id;
  const mantle = mantleId(winter);
  winter.shot(7007, "fitting", mantle, /Tawny mantle/i);
  winter.shot(7007, "fitting-kit", 0, new RegExp("#" + mantle + " Tawny mantle", "i"));
  const first = winter.save();
  function huntSilver(trip) {
    trip.advance(21500);
    trip.order("else job third");
    trip.order("else hunt stay");
  }
  huntSilver(winter);
  winter.shot(23349, "winter", 0, /Silver lynx pelt/i);
  winter.shot(24128, "upgrade-before", mantle, /Tawny mantle/i);
  const old = JSON.parse(r.packWorld(require("./legacy-glass.cjs")(winter.state())));
  old.equipment[2].bag = old.equipment[2].bag.filter((p) => p.id !== mantle);
  delete old.town.nextRoll;
  delete old.town.tailored;
  const legacy = run(3, "Demo3", JSON.stringify(old));
  legacy.shot(24128, "legacy", 0, /Tawny mantle/i);
  winter.shot(24129, "upgrade", mantle, /Silver mantle/i);
  const loaded = winter.state();
  const { loot } = require("./rules.ts");
  const buyer = loaded.crew[0];
  for (let i = loot.giftCount(buyer.loot); i < 4; i++) loot.drop(loaded, buyer);
  loot.bank(buyer);
  const full = run(3, "Demo3", r.packWorld(loaded));
  full.order("store " + mantle);
  full.order("give " + mantle + " Demo1");
  const gifts = full
    .state()
    .crew[2].loot.filter(
      (p) => p.state === "stored" && ["padded_coat", "charm"].includes(p.item.base),
    );
  assert.equal(gifts.length, 2);
  for (const { id } of gifts) {
    full.order("give " + id + " Demo1");
    full.order("accept " + id, "Demo1");
  }
  full.refuse("Demo1", "accept " + mantle);
  full.shot(24130, "full", gifts[1].id, /Full/, "Demo1");
  winter.order("mantle");
  winter.shot(24130, "collar", mantle, /worn/i);
  winter.order("store " + mantle);
  winter.shot(24131, "store", mantle, /stored/i);
  winter.order("wear " + mantle);
  winter.shot(24132, "wear", mantle, /worn/i);
  winter.order("store " + mantle);
  winter.order("give " + mantle + " Demo1");
  winter.shot(24133, "offer", mantle, /Offered\s+Demo1/i);
  winter.restart();
  winter.shot(24133, "restart", mantle, /Offered\s+Demo1/i);
  winter.order("accept " + mantle, "Demo1");
  winter.shot(24134, "accept", mantle, /stored/i, "Demo1");
  winter.order("wear " + mantle, "Demo1");
  winter.shot(24135, "recipient", mantle, /worn/i, "Demo1");
  winter.shot(24136, "donor", 0, null);
  const second = run(3, "Demo3", first);
  second.order("store " + mantle);
  huntSilver(second);
  second.advance(24133);
  const replacement = mantleId(second);
  second.shot(24133, "replacement", mantle, new RegExp("Replaces #" + replacement));
  second.advance(35239);
  for (const missed of [false, true]) {
    const label = missed ? "missed" : "fall";
    const loss = run(3, "Demo3", second.save());
    for (const who of ["Demo1", "Demo2", "Demo3"]) loss.order("recall", who);
    const scout = loss.state().expedition.crew[2];
    if (missed)
      loss.advance(35239 + r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20);
    for (const cmd of ["bow", "gather Opal", "push"]) loss.order(cmd);
    const probe = loss.state();
    while (!probe.expedition.crew[2].lostKit) r.stepVoyage(probe);
    loss.shot(probe.tick - 1, label + "-before", 0);
    loss.shot(probe.tick, label, 0, new RegExp("#" + replacement + " Silver mantle", "i"));
    loss.shot(35239 + r.basinDeadline + 1, label + "-return", mantle, /stored/i);
  }
  const drive = run(15, "Demo7");
  drive.shot(18009, "boar", 0, /mantle/i);
  drive.shot(18016, "recovered", 0, /mantle/i);
  const flood = run(10, "Demo1");
  flood.advance(14242);
  flood.order("hunt second");
  flood.shot(21187, "flood-before", 0, /mantle/i);
  flood.shot(21188, "flood", 0, /mantle/i);
  return groups;
}
async function inspect({ who, item, stage }) {
  if (!orders.hidden) toggleOrders(true);
  elapsed = 0;
  // Compare outfits at the same stride phase as a newly opened replay.
  for (const m of town.crew) steps.delete(m);
  draw();
  const field = circuitControls?.field;
  selected = (field ?? town).crew.find((m) => m.name === who);
  draw();
  if (field) {
    const u = visible.find((u) => u.member === selected);
    field.focus = stage.startsWith("winding-") ? [646, 352] : [u.left, u.base - 22];
    field.zoom = 4;
    draw();
  }
  toggleOrders(true);
  if (item === "skills") {
    orders.querySelector('[aria-label="Show skills"]').click();
    const credit = get("brace").textContent;
    if (credit !== (["braced", "paid", "repaid"].includes(stage) ? who + "−1Brace +3 s" : ""))
      throw Error("Wrong lift credit " + credit);
    if (
      stage === "repaid" &&
      (!get("job").textContent.includes("LuckyLuka_") ||
        !get("subject").textContent.includes("zzz_jen"))
    )
      throw Error("Missing repayment " + get("job").textContent);
    if (document.body.innerText.includes("glass>=2")) throw Error("Private lift rule visible");
    const receipt = get("snare0").textContent;
    const seconds = { unlocked: 3, sluice: 3, held: 1, last: 1 }[stage];
    if (seconds ? receipt !== who + "−1Snare " + seconds + " s" : receipt)
      throw Error("Wrong snare receipt at " + stage + ": " + receipt);
    if (["sluice", "last", "expired"].includes(stage)) {
      if (!get("job").textContent.includes("+9 s"))
        throw Error("Missing sluice release at " + stage);
      const second = get("snare2").textContent;
      if (seconds ? second !== "quietkoala−1Snare " + seconds + " s" : second)
        throw Error("Wrong second snare receipt at " + stage + ": " + second);
    }
    if (document.body.innerText.includes("ticks>=0")) throw Error("Private rule visible");
  } else if (item) {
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
  if (stage === "recipe" || stage === "starch-menu") {
    const rig = orders.querySelector(stage === "recipe" ? ".hoist" : ".starch");
    rig.open = true;
    if (rig.querySelector("button")) throw Error("Public Hoist control");
  }
  if (stage === "forge-menu") {
    const forge = orders.querySelector(".reforge");
    forge.open = true;
    if (forge.querySelector("button")) throw Error("Public reforge control");
    await paint();
  }
  if (stage === "dry" || stage === "restarted") {
    const charge = stage === "dry" ? 0 : 4;
    if (
      !get("shield-status").textContent.includes(charge + "/25") ||
      !get("cost").textContent.includes("0/6")
    )
      throw Error("Wrong restart charge");
  }
  if (stage === "saved-stock" && !get("cost").textContent.includes("6 spoiled"))
    throw Error("Wrong spoilage");
  if (stage.startsWith("winding-")) {
    const expected = {
      "winding-live": 19,
      "winding-base": 16,
      "winding-end": 2,
      "winding-control": 5,
    }[stage];
    const shown =
      stage === "winding-live" || stage === "winding-base"
        ? get("shield-status").textContent.includes(expected + "/25")
        : get("cost").textContent.includes(expected + " spoiled");
    if (!shown)
      throw Error(stage + " " + get("shield-status").textContent + " " + get("cost").textContent);
  }
  if (stage.startsWith("drake-") && selected.stagger !== (stage === "drake-fire" ? 5 : 6))
    throw Error("Wrong stagger " + selected.stagger);
  if (
    stage === "flank-control" &&
    (get("tank").textContent.trim() !== "805" || !get("cost").textContent.includes("2 spoiled"))
  )
    throw Error("Wrong control cargo");
  if (stage === "flank-warning" || stage === "flank-hit") {
    const shield = get("shield-status");
    if (shield.hidden || !shield.textContent.includes("Wave 1 · both banks"))
      throw Error("Missing west flight");
  }
  if (
    stage === "flank-end" &&
    (get("tank").textContent.trim() !== "791" || !get("cost").textContent.includes("1 spoiled"))
  )
    throw Error("Wrong recall settlement");
  if (["warning", "attack", "middle", "opening", "opening-hit"].includes(stage)) {
    const shield = get("shield-status");
    if (
      shield.hidden ||
      !shield.textContent.includes(
        stage.startsWith("opening")
          ? "Wave 1 rush"
          : stage === "middle"
            ? "Wave 2 rush"
            : "Wave 3 rush",
      )
    )
      throw Error("Missing rush warning at " + stage);
  }
  if (
    stage === "opening-end" &&
    (!get("shield-status").hidden ||
      get("tank").textContent.trim() !== "256" ||
      !get("cost").textContent.includes("3 spent") ||
      !get("cost").textContent.includes("2 spoiled"))
  )
    throw Error("Wrong opening rush outcome");
  if (stage.startsWith("recipe-")) {
    orders.querySelector(".temper").open = true;
    await paint();
  }
  if (
    stage === "forge-menu" ||
    item === "skills" ||
    stage.startsWith("rattle-") ||
    stage.startsWith("blot-") ||
    stage.startsWith("reserve-") ||
    stage.startsWith("recipe-")
  ) {
    const panel = orders.querySelector("section");
    if (panel.scrollWidth > panel.clientWidth + 1 || panel.scrollHeight > panel.clientHeight + 1)
      throw Error(
        "Clipped Loot card " + stage + " " + panel.scrollHeight + "/" + panel.clientHeight,
      );
  }
  if (who === "Demo11" && ["drop", "running", "ordinary", "safe", "flood"].includes(stage)) {
    if (
      get("haul").textContent.includes("Dash −1 glass · +25%") !==
      ["drop", "running"].includes(stage)
    )
      throw Error("Wrong Dash receipt at " + stage + " " + get("haul").textContent);
    if (document.body.innerText.includes("ticks<=137")) throw Error("Private dash condition");
  }
  if (
    stage.startsWith("reach-") &&
    (!get("haul").textContent.includes("Quartz · Back line") ||
      !get("danger").textContent.includes("Incoming"))
  )
    throw Error("Missing back line warning");
  if (document.body.innerText.includes("sweep==2")) throw Error("Private sweep condition");
  if (
    stage === "sweep-warning" &&
    (!get("haul").textContent.includes("Sweep · Mix styles") ||
      !get("danger").textContent.includes("Incoming"))
  )
    throw Error("Missing Opal warning");
  if (stage === "parry-ready" && !get("haul").textContent.includes("Parry ready"))
    throw Error("Missing parry");
  if (
    stage.startsWith("reaper-") &&
    get("haul").textContent.includes("Fast swing") !== (stage === "reaper-fast")
  )
    throw Error("Unexpected reaper warning " + get("haul").textContent);
  if (
    stage.startsWith("drill-") &&
    get("haul").textContent.includes("Guard −2") !== (stage === "drill-guard")
  )
    throw Error("Wrong drill guard: " + get("haul").textContent);
  if (stage.startsWith("core-")) {
    const core = town.packs[0];
    if (
      core.target !== selected ||
      (stage === "core-stagger"
        ? selected.knock !== town.tick
        : dangerFor(town, selected, false) !== (core.charge <= 10 ? "Incoming strike" : "Targeted"))
    )
      throw Error("Wrong Dredger target at " + stage);
  }
  if (["rattle-target", "rattle-stored"].includes(stage)) {
    const target = stage === "rattle-target";
    if (
      town.packs[2].target.name !== (target ? "Demo20" : "Demo7") ||
      (dangerFor(town, selected, false) === "Targeted") !== target ||
      get("haul").textContent.includes("Rattle") !== target
    )
      throw Error("Wrong target " + stage);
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
  const glass = process.argv.includes("--glass");
  const style = process.argv.includes("--style");
  const prefix =
    [
      "returns",
      "reel",
      "fletch",
      "bind",
      "winding",
      "stock",
      "starch",
      "hoist",
      "reach",
      "sweep",
      "parry",
      "reaper",
      "drill",
      "dredger",
      "pack",
      "flour",
      "transfer",
      "restart",
      "lens",
      "rush",
      "opening",
      "flank",
      "recall",
      "cargo",
      "counter",
      "aim",
      "rattle",
      "reforge",
      "dash",
      "brace",
      "snare",
      "blot",
      "silver",
      "temper",
      "stash",
      "style",
      "glass",
      "make",
      "jewel",
      "court",
    ].find((key) => process.argv.includes("--" + key)) ?? "mantle";
  const dir = fs.mkdtempSync(path.join(tmpdir(), "mantle-"));
  const folder = path.join(dir, "Idlin");
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    portable(folder);
    const sheet = await browser.newPage();
    const load = (name) => require(path.join(folder, "orchard", name + ".cjs"));
    if (
      prefix === "fletch" ||
      prefix === "reel" ||
      prefix === "hoist" ||
      prefix === "bind" ||
      prefix === "starch"
    )
      await require("./stash-view.cjs").controls(
        browser,
        folder,
        load("runtime"),
        false,
        false,
        prefix,
      );
    if (prefix === "reforge")
      await require("./stash-view.cjs").controls(browser, folder, load("runtime"), false, true);
    if (process.argv.includes("--stash") || process.argv.includes("--temper"))
      await require("./stash-view.cjs").controls(
        browser,
        folder,
        load("runtime"),
        process.argv.includes("--temper"),
      );
    const errors = [];
    const beforeConversion = new Map();
    const controls = new Map();
    for (const { names, shots, start, labels, arrivals } of samples(
      load,
      court,
      jewel,
      make,
      glass,
    )) {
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
          arrivals: () => arrivals,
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
              { initial: current, names, labels, arrivals },
            );
          }
          await p.goto(replay ? "http://orchard.test/index.html?voyage" : "http://127.0.0.1:4320/");
          await p.waitForFunction(() => window.built && visible.length === town.crew.length);
          return p;
        };
        if (
          process.argv.includes("--losses") &&
          !shots.some((s) => ["fall", "missed", "flood"].includes(s.stage))
        )
          continue;
        const onlyLegacy = process.argv.includes("--legacy");
        const compare = (s) =>
          [jewel ? "layers" : court ? "both" : "upgrade-before", "legacy"].includes(s.stage);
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
          if (Array.isArray(item)) {
            await require("./hit-view.cjs").check([live, replay], who, stage, item);
            await replay.close();
            continue;
          }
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
            if (glass) {
              const hash = require("node:crypto")
                .createHash("sha256")
                .update(a.pose)
                .update(a.portrait)
                .digest("hex");
              console.log(stage, width, hash);
              if (item) assert.doesNotMatch(a.card, /Gifts Full|Duplicate|Discard|Replaces/);
            }
            if (style) {
              assert.equal(a.activity, b.activity, stage);
              const key = stage.replace(/^manual-/, "") + width;
              const evidence = [a.pose, a.portrait, a.activity, a.card];
              if (stage.startsWith("manual-")) controls.set(key, evidence);
              else if (!stage.startsWith("sword-"))
                assert.deepEqual(evidence, controls.get(key), stage);
            }
            if (make || style) {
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
                /"plans"|"(?:applied|context)"\s*:|(?:weave|glass|match|bow) if |else style |destination[<>=]|orders[<>=]|held[<>=]|iron[<>=]|volunteer/i;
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
            if ((prefix === "recall" || prefix === "cargo") && stage !== "recall-skill") {
              assert.equal(a.activity, b.activity);
              assert.equal(
                a.activity,
                {
                  "recall-ready": "Delivering",
                  "recall-fast": "Fast recall",
                  "recall-shield": "Shield",
                }[stage],
              );
            }
            if (prefix === "transfer" && stage !== "transfer-skills") {
              assert.equal(a.activity, b.activity);
              if (stage === "salt") assert.equal(a.activity, "Delivering");
              if (stage === "transfer") assert.equal(a.activity, "Fast delivery");
            }
            if (prefix === "returns") {
              assert.equal(a.activity, b.activity);
              assert.equal(a.activity, stage === "queued" ? "Queued" : "Shield");
            }
            if (prefix === "hoist") {
              assert.equal(a.activity, b.activity);
              if (["rescue", "returning"].includes(stage))
                assert.match(a.activity, /Hoist torn · #43/);
              if (stage === "fallen") assert.match(a.activity, /Fallen/);
            }
            if (pattern) assert.match(a.card, pattern);
            if (!court && stage === "donor") assert.doesNotMatch(a.card, /mantle/i);
            if (stage === "fitting-kit") assert.doesNotMatch(a.card, /lynx pelt/i);
            assert.ok(await live.locator("#save-status").isHidden(), stage + " disconnected");
            const file = "orchard/dist/" + prefix + "-" + stage + "-" + width + ".jpg";
            if (
              process.argv.includes("--temper") ||
              prefix === "blot" ||
              prefix === "snare" ||
              prefix === "rattle" ||
              prefix === "returns" ||
              prefix === "winding" ||
              prefix === "stock" ||
              prefix === "reel" ||
              prefix === "starch" ||
              prefix === "hoist" ||
              prefix === "fletch" ||
              prefix === "bind" ||
              prefix === "silver" ||
              prefix === "reforge" ||
              prefix === "dash" ||
              prefix === "flour" ||
              prefix === "transfer" ||
              prefix === "restart" ||
              prefix === "lens" ||
              prefix === "opening" ||
              prefix === "reach" ||
              prefix === "sweep" ||
              prefix === "parry" ||
              prefix === "reaper" ||
              prefix === "drill" ||
              prefix === "flank" ||
              prefix === "cargo" ||
              prefix === "recall" ||
              prefix === "brace"
            )
              await replay.screenshot({ path: file.replace(".jpg", "-replay.jpg"), quality: 95 });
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

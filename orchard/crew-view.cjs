const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { once } = require("node:events");
const { chromium } = require("../tools/capture/node_modules/playwright");
const { portable } = require("./portable.cjs");

function lineup() {
  const panel = document.createElement("canvas");
  panel.width = 5 * 296;
  panel.height = Math.ceil(town.crew.length / 5) * 232;
  const brush = panel.getContext("2d");
  brush.fillStyle = "#243537";
  brush.fillRect(0, 0, panel.width, panel.height);
  const film = document.createElement("canvas");
  film.width = 720;
  film.height = 24 * 222;
  const ink = film.getContext("2d");
  ink.fillStyle = "#586967";
  ink.fillRect(0, 0, film.width, film.height);
  const prior = selected;
  for (const member of town.crew) {
    selected = member;
    const left = (member.index % 5) * 296,
      top = Math.floor(member.index / 5) * 232;
    showLikeness(member);
    brush.drawImage(get("likeness"), left + 8, top + 12);
    brush.fillStyle = "#e9dfc6";
    brush.font = "18px Georgia";
    brush.fillText(member.name, left + 10, top + 209);
    for (const direction of [1, 0, -1]) {
      const cycle = atlas.frames[member.look.face][atlas.modes * (direction + 1)];
      const column = ["Elspeth", "Fern", "Hazel"].indexOf(member.name);
      for (const [i, pose] of cycle.entries()) {
        if (column < 0 && i !== 6) continue;
        dressedPose(member, pose, 0, cycle);
        const { layer } = outfits.get(member);
        if (i === 6 && direction === 1) brush.drawImage(layer, left + 94, top + 12, 256, 205);
        if (column !== -1 && direction === 1 - column) {
          ink.save();
          ink.beginPath();
          ink.rect(column * 240, i * 222, 240, 222);
          ink.clip();
          ink.drawImage(layer, column * 240 - 40, i * 222 - 4);
          ink.restore();
        }
      }
    }
  }
  selected = prior;
  return [panel.toDataURL("image/jpeg", 0.97), film.toDataURL("image/webp", 0.98)];
}

async function check() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "crew-view-"));
  let browser, display;
  try {
    const bundle = path.join(folder, "Idlin");
    portable(bundle);
    const { openClock } = require(path.join(bundle, "orchard/clock.cjs"));
    const { readCrew } = require(path.join(bundle, "orchard/crew.cjs"));
    const { broadcast } = require(path.join(bundle, "orchard/broadcast.cjs"));
    browser = await chromium.launch({ args: ["--no-sandbox"] });
    const errors = [];
    for (const count of [1, 5, 8, 15, 20]) {
      const config = path.join(folder, "crew.json");
      const citizens = [
        "Elspeth",
        "Hazel",
        "Margot",
        "Robin",
        "Sable",
        "Weir",
        "Ysabel",
        "June",
        "Fern",
        "May",
        "Grey",
        "Iris",
        "Wren",
        "Rowan",
        "Brook",
        "AshRiver",
        "BirchBark",
        "Cedar_9",
        "Dovetail",
        "Eider",
      ]
        .slice(0, count)
        .map((name, i) => ({ id: "private:" + i, name }));
      if (count === 1) citizens[0].name = "W".repeat(25);
      fs.writeFileSync(config, JSON.stringify({ citizens, streamer: citizens[0].id }));
      const crew = readCrew(config);
      const { names } = crew;
      const save = path.join(folder, count + ".json");
      let owner = openClock(names, save, undefined, true, crew);
      if (count === 8) {
        owner.stop();
        citizens[0].name = "Orla";
        fs.writeFileSync(config, JSON.stringify({ citizens, streamer: citizens[0].id }));
        const renamed = readCrew(config);
        owner = openClock(renamed.names, save, undefined, true, renamed);
      }
      if (count === 20) {
        owner.stop();
        const original = [...names].sort().at(-1);
        citizens.find((c) => c.name === original).name = "Linnet";
        fs.writeFileSync(config, JSON.stringify({ citizens, streamer: citizens[0].id }));
        const renamed = readCrew(config);
        owner = openClock(renamed.names, save, undefined, true, renamed);
      }
      let landing;
      let tick = 1;
      for (const target of [610, 2285]) {
        while (tick < target) {
          owner.step();
          tick++;
        }
        if (target > 2000) {
          while (tick < 12000 && !JSON.parse(owner.snapshot()).town.expedition) {
            for (let i = 0; i < 100; i++) {
              owner.step();
              tick++;
            }
          }
        }
        display = broadcast(owner, true, (e) => errors.push(e.message));
        await once(display.server, "listening");
        const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
        page.setDefaultTimeout(5000);
        page.on("pageerror", (e) => {
          errors.push(e.message);
          console.error(e.message);
        });
        await page.goto("http://127.0.0.1:4320/");
        await page.waitForFunction(() => window.built && visible.length, null, { timeout: 20000 });
        assert.deepEqual(
          await page.evaluate(() => visible.map((v) => v.member.name).sort()),
          names.slice().sort(),
        );
        assert.ok(!(await page.evaluate(() => JSON.stringify(stream))).includes("private:"));
        const faces = await page.evaluate(() =>
          (town.expedition ?? town).crew.map((m) => [
            m.name,
            m.look.face,
            m.look.hair,
            m.look.garment,
            m.look.dye,
          ]),
        );
        assert.equal(new Set(faces.map((row) => row[1])).size, Math.min(15, count));
        if (count === 20) {
          assert.equal(new Set(faces.map((row) => row.slice(2).join("/"))).size, 20);
          assert.ok(
            await page.evaluate(() => {
              for (const { look } of town.crew) {
                const peers = town.crew.filter((m) => m.look.face === look.face && m.look !== look);
                if (peers.length > 1) return false;
                const prior = peers[0]?.look;
                if (
                  prior &&
                  ((hairstyles[look.hair] ?? look.face) ===
                    (hairstyles[prior.hair] ?? prior.face) ||
                    (garments[look.garment] ?? look.face) ===
                      (garments[prior.garment] ?? prior.face))
                )
                  return false;
              }
              return true;
            }),
          );
        }
        if (!landing) landing = faces;
        else assert.deepEqual(faces, landing);
        if (count >= 15 && target === 610) {
          const studies = await page.evaluate(lineup);
          for (const [i, file] of ["crew-faces.jpg", "crew-stride.webp"].entries())
            fs.writeFileSync(
              "orchard/dist/" + (count === 20 ? "twenty-" : "") + file,
              Buffer.from(studies[i].split(",")[1], "base64"),
            );
        }
        await page.keyboard.press("f");
        owner.step();
        tick++;
        await page.waitForFunction((t) => town.tick === t && selected, tick);
        assert.deepEqual(
          await page.evaluate(() => [
            selected.name,
            !!town.expedition,
            localStorage.getItem(saveKey),
          ]),
          [names.slice().sort()[0], target > 2000, null],
        );
        if (count === 20 && target === 610) {
          await page.keyboard.press("/");
          await page.keyboard.type("Linnet");
          await page.keyboard.press("Enter");
          assert.equal(await page.evaluate(() => selected.index), 19);
          assert.equal(await page.locator("#current-name").innerText(), "Linnet");
          await page.screenshot({ path: "orchard/dist/twenty-rename.jpg", quality: 96 });
        }
        if (count === 5 && target === 610)
          await page.screenshot({ path: "orchard/dist/crew.jpg", quality: 96 });
        await page.keyboard.press("i");
        const panel = page.locator("#orders.inventory");
        await panel.waitFor({ state: "visible" });
        assert.ok(
          await panel.evaluate((p) => p.scrollWidth <= p.clientWidth),
          "Inventory overflow",
        );
        if (count === 5 && target === 2285) {
          const previous = await page.evaluate(() => stream.session);
          assert.ok(owner.join("private:late", "Ada"));
          while (!owner.arrivals().length && tick < 12000) {
            owner.step();
            tick++;
          }
          assert.deepEqual(owner.arrivals(), ["Ada"]);
          await page.waitForFunction(
            (session) => window.built && stream.session !== session && visible.length === 6,
            previous,
            { timeout: 20000 },
          );
          assert.equal(await page.evaluate(() => selected?.name), "Elspeth");
          assert.ok(!(await page.evaluate(() => JSON.stringify(stream))).includes("private:"));
          await page.keyboard.press("/");
          await page.locator("#query").fill("ada");
          await page.keyboard.press("Enter");
          await page.waitForFunction(() => selected?.name === "Ada");
          for (let i = 0; i < 200; i++) owner.step();
          await page.waitForFunction((t) => town.tick === t, tick + 200);
          assert.equal(await page.locator("#name").textContent(), "Ada");
          assert.equal(await page.locator("#current-name").textContent(), "Ada");
          await page.screenshot({ path: "orchard/dist/arrival.jpg", quality: 95 });
        }
        if (count === 8 && target === 2285) {
          const previous = await page.evaluate(() => stream.session);
          assert.ok(owner.join("private:reuse", "Elspeth"));
          while (!owner.arrivals().length && tick < 12000) {
            owner.step();
            tick++;
          }
          await page.waitForFunction(
            (session) => window.built && stream.session !== session && visible.length === 9,
            previous,
            { timeout: 20000 },
          );
          assert.equal(await page.evaluate(() => selected?.name), "Elspeth");
          assert.equal(await page.locator("#current-name").innerText(), "Orla");
          await page.screenshot({ path: "orchard/dist/renamed-owner.jpg", quality: 95 });
          await page.keyboard.press("/");
          await page.locator("#query").fill("elspeth");
          assert.equal(await page.getByRole("option").count(), 1);
          await page.keyboard.press("Enter");
          const [key] = owner.arrivals();
          assert.equal(await page.evaluate(() => selected.name), key);
          assert.equal(await page.locator("#current-name").innerText(), "Elspeth");
          assert.deepEqual(
            await page.evaluate(
              (key) => [
                activityLabel("Fitting Elspeth"),
                activityLabel("Weaving for " + key),
                activityLabel("Used " + key + "’s boot resin"),
                activityLabel("Steps cleared by Elspeth"),
                activityLabel("Earned an abbey seal · Elspeth brought back 3 glass"),
                activityLabel("Earned an abbey seal · " + key + " brought back 12 glass"),
                document.body.innerText.includes(key),
              ],
              key,
            ),
            [
              "Fitting Orla",
              "Weaving for Elspeth",
              "Used Elspeth’s boot resin",
              "Steps cleared by Orla",
              "Earned an abbey seal · Orla brought back 3 glass",
              "Earned an abbey seal · Elspeth brought back 12 glass",
              false,
            ],
          );
          await page.screenshot({ path: "orchard/dist/reused-name.jpg", quality: 95 });
          await page.reload();
          await page.waitForFunction(() => window.built && selected, null, { timeout: 20000 });
          assert.equal(await page.evaluate(() => selected.name), key);
          assert.equal(await page.locator("#current-name").innerText(), "Elspeth");
          const session = await page.evaluate(() => stream.session);
          const before = owner.snapshot();
          assert.ok(owner.rename("private:reuse", "Iris", 1));
          assert.equal(owner.snapshot(), before);
          await page.waitForFunction(
            (prior) => window.built && stream.session !== prior && selected,
            session,
            { timeout: 20000 },
          );
          assert.equal(await page.evaluate(() => selected.name), key);
          assert.equal(await page.locator("#current-name").innerText(), "Iris");
          assert.equal(await page.locator("#name").textContent(), "Iris");
          assert.ok(!(await page.evaluate(() => JSON.stringify(stream))).includes("private:"));
          await page.screenshot({ path: "orchard/dist/renamed-arrival.jpg", quality: 95 });

          // Private changes must not release a waiting viewer at the same tick.
          assert.ok(owner.join("private:queued", "Linden"));
          const { serial, session: current } = await page.evaluate(() => ({
            serial: stream.serial,
            session: stream.session,
          }));
          const accepted = [];
          const request = fetch("http://127.0.0.1:4320/frame", {
            headers: { "X-Session": current, "X-Frame": String(serial), "X-Probe": "rename" },
            signal: AbortSignal.timeout(5000),
          });
          // The broadcast handler runs first and holds the probe for the next frame.
          display.server.on("request", function probe(req) {
            if (req.headers["x-probe"] !== "rename") return;
            display.server.off("request", probe);
            accepted.push(owner.rename("private:queued", "Cedar", 1));
            accepted.push(owner.rename("private:reuse", "Iris", 2));
            accepted.push(owner.connection("private:reuse", 1, false));
            accepted.push(owner.connection("private:reuse", 2, true));
            owner.step();
          });
          const response = await request;
          assert.deepEqual(accepted, [true, true, true, true]);
          assert.equal(response.status, 200);
          assert.equal(Number(response.headers.get("x-frame")), serial + 1);
          const frame = await response.text();
          assert.doesNotMatch(frame, /private:|connections/);
          assert.equal(JSON.parse(frame).town.tick, tick + 1);

          // Keep Orla followed while a passive viewer tracks the ninth seat.
          await page.waitForFunction((t) => town.tick === t, tick + 1);
          assert.deepEqual(await page.evaluate(() => [stream.session, selected.name]), [
            current,
            key,
          ]);
          await page.keyboard.press("/");
          await page.locator("#query").fill("Orla");
          await page.keyboard.press("Enter");
          const ninth = page.locator("#crew-band li").nth(8).locator("strong");
          assert.equal(await ninth.textContent(), "Iris");
          await page.screenshot({ path: "orchard/dist/band-before.jpg", quality: 95 });
          const prior = await page.evaluate(() => stream.session);
          assert.ok(owner.rename("private:reuse", "Linnet", 3));
          await page.waitForFunction(
            (old) => window.built && stream.session !== old && selected,
            prior,
            { timeout: 20000 },
          );
          for (let elapsed = 0; elapsed <= 50; elapsed += 10) {
            if (elapsed) for (let frame = 0; frame < 10; frame++) owner.step();
            await page.waitForFunction((t) => town.tick === t, tick + 1 + elapsed);
            assert.equal(await ninth.textContent(), "Linnet");
            const distance = await page.evaluate(() => {
              const layer = get("locators");
              const box = layer.getBoundingClientRect();
              const chip = layer.children[9].getBoundingClientRect();
              const unit = visible.find((u) => u.member.index === 8);
              return Math.hypot(
                ((chip.left + chip.width / 2 - box.left) * 1920) / box.width - unit.left,
                ((chip.top + chip.height / 2 - box.top) * 1920) / box.width -
                  unit.base +
                  unit.size * 73,
              );
            });
            assert.ok(distance < 90, "Seat 09 marker drifted " + distance);
            assert.equal(await page.locator("#current-name").textContent(), "Orla");
            assert.doesNotMatch(await page.locator("#crew-band").innerText(), /private:|~\d/);
            await page.screenshot({
              path: "orchard/dist/band-rename-" + elapsed + ".jpg",
              quality: 95,
            });
          }
          await page.keyboard.press("/");
          await page.locator("#query").fill("Linnet");
          assert.equal(await page.getByRole("option").count(), 1);
        }
        await page.close();
        display.close();
        display = null;
        console.log(count, tick);
      }
      owner.stop();
    }
    assert.deepEqual(errors, []);
  } finally {
    display?.close();
    await browser?.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
check();

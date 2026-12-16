function contactShade(brush, pose, size, stance = 0) {
  const direction = pose[17];
  for (const side of [-1, 1]) {
    if (stance && side !== stance) continue;
    const anchor = side < 0 ? 7 : 10,
      across = pose[anchor],
      level = pose[anchor + 1];
    const floor = stance
      ? level + soleDepth(direction, pose[anchor + 2]) + 0.28
      : direction
        ? (direction * (across + side * 4) * 0.36) / 0.58 + side * 1.36
        : 0;
    const turn = pose[anchor + 2],
      along = Math.sin(turn),
      sole = soleDepth(direction, turn);
    const lift = Math.max(0, floor - level - sole - 0.28);
    const contact = Math.max(0, 1 - lift / 4);
    if (!contact) continue;
    brush.fillStyle = "#171a22";
    brush.globalAlpha = 0.31 * contact;
    brush.beginPath();
    brush.ellipse(
      (across + (direction ? 1 : 2) + 3 * along) * size,
      floor * size,
      (direction ? 4.9 : 6.4) * size,
      1.39 * size,
      direction * 0.16,
      0,
      Math.PI * 2,
    );
    brush.fill();
  }
  brush.globalAlpha = 1;
}
function tradeDress(member) {
  if (!member.work) return null;
  if (member.embroidery) return "court";
  if (member.garden) return "garden";
  if (member.work.riveting || member.booking || member.work.setting) return "forge";
  return null;
}
// Small soft-edged samples of the same pigment used on the tunic.
let woolSheet;
function woolDabs() {
  if (woolSheet) return woolSheet;
  woolSheet = new OffscreenCanvas(256, 40);
  const ink = woolSheet.getContext("2d");
  for (let i = 0; i < 8; i++) {
    ink.save();
    ink.translate(i * 32, 0);
    ink.beginPath();
    ink.rect(0, 0, 32, 40);
    ink.clip();
    scumble(ink, "M0 0H32V40H0Z", -35 * (i % 4), -47 * Math.floor(i / 4), 140, 106, 1.72);
    ink.globalCompositeOperation = "destination-in";
    const fade = ink.createRadialGradient(16, 20, 3, 16, 20, 16);
    fade.addColorStop(0, "#fff");
    fade.addColorStop(1, "#fff0");
    ink.fillStyle = fade;
    ink.fillRect(0, 0, 32, 40);
    ink.restore();
  }
  return woolSheet;
}
const woolTufts = Array.from({ length: 8 }, (_, index) =>
  Array.from({ length: 9 }, (_, n) => {
    const phase = 17 * index + 31 * n;
    const t = (n + 0.6 + 0.34 * Math.sin(phase)) / 9;
    const u = 1 - t;
    return {
      a: u * u * u,
      b: 3 * u * u * t,
      c: 3 * u * t * t,
      d: t * t * t,
      stamp: (index * 3 + n * 5) % 8,
      offset: 1.9 * Math.cos(phase * 0.51),
    };
  }),
);
function attire(
  brush,
  pose,
  member,
  behind,
  portrait = false,
  drift = pose[16],
  billow = pose[16],
) {
  const slot = costumes.get(member.name);
  const cloakLength =
    cloakLengths[member.look.garment ? garments[member.look.garment] : residents[slot][7]];
  if (
    !(portrait && dressedLook(member).wornCharm) &&
    !member.laurel?.worn &&
    !member.sash?.worn &&
    !member.grip &&
    !member.inlay &&
    !member.rosin &&
    !member.seal &&
    !member.mantle &&
    !member.plume &&
    !member.jewel &&
    !tradeDress(member) &&
    !member.pelt &&
    (!behind || !cloakLength)
  )
    return;
  const [
    ,
    ,
    ,
    ,
    ,
    ,
    ,
    rearX,
    rearY,
    rearTurn,
    frontX,
    frontY,
    frontTurn,
    across,
    level,
    lean,
    wind,
    direction,
    shift,
    hip,
    back,
    front,
    hem,
    palm,
    knuckle,
    angle,
    length,
  ] = pose;
  function move(left, top, turn, draw) {
    brush.save();
    brush.translate(left, top);
    brush.rotate(turn);
    draw();
    brush.restore();
  }
  function fill(path, tone) {
    brush.fillStyle = tone;
    brush.fill(new Path2D(path));
  }
  function mark(path, tone, width) {
    brush.strokeStyle = tone;
    brush.lineWidth = portrait ? width * 0.52 : width;
    brush.stroke(new Path2D(path));
  }
  const [shadow, dye, light, trim] = clothDyes[member.look.dye] ?? atlas.dyes[slot];
  const bronze = "#a56436",
    deep = "#35232b",
    gold = "#efcc87";
  function spot(left, top, wide, high, tone) {
    brush.beginPath();
    brush.ellipse(left, top, wide, high, 0, 0, 2 * Math.PI);
    brush.fillStyle = tone;
    brush.fill();
  }
  function edge(shape, body, rim = deep, width = 0.65) {
    mark(shape, rim, width);
    fill(shape, body);
  }
  function clip(shape, draw) {
    brush.save();
    brush.clip(new Path2D(shape));
    draw();
    brush.restore();
  }
  function silk(left, top, right, base, ...tones) {
    const wash = brush.createLinearGradient(left, top, right, base);
    tones.forEach((tone, index) => {
      wash.addColorStop(index / (tones.length - 1), tone);
    });
    return wash;
  }
  brush.save();
  brush.lineJoin = "round";
  brush.lineCap = "round";
  const laurel = member.laurel?.worn;
  const winter = !laurel && member.mantle && !member.collarOnly;
  const silverMantle = member.mantle === 2;
  const wool = silverMantle
    ? ["#1d2236", "#354961", "#7f97a5", "#c2ced0"]
    : ["#371f2a", "#813f36", "#b06e49", "#e8be87"];
  if (member.rosin && !behind) {
    for (const [left, base, turn] of [
      [rearX, rearY, rearTurn],
      [frontX, frontY, frontTurn],
    ])
      move(left, base, turn, () => {
        mark("M-3 2.3H7.6", "#9e491d", 2.2);
        mark("M-2.6 2H7.1", "#ffca61", 1.1);
      });
  }
  // The shoulder stays put. Each tuft travels along the same cubic as
  // the cloth, with the lower controls trailing the gait.
  function nap(index, x0, y0, x1, y1, x2, y2, x3, y3) {
    for (const { a, b, c, d, stamp, offset } of woolTufts[index]) {
      const x = a * x0 + b * x1 + c * x2 + d * x3 + offset;
      const y = a * y0 + b * y1 + c * y2 + d * y3;
      brush.drawImage(woolDabs(), stamp * 32, 0, 32, 40, x - 7, y - 8, 14, 16);
    }
  }
  function winterTrain() {
    move(across, level, lean * 0.35, () => {
      const [deep, body, fold, thread] = wool;
      const train = -(silverMantle ? 36 : 29) - billow * 1.34 + (direction < 0 ? 7 : direction * 3);
      const drop = (silverMantle ? 51 : 39) - billow * 0.85;
      const ridge = -13 - drift * 1.1;
      const rear = direction < 0;
      const tail = rear ? 6 - billow * 0.53 : 6;
      const border = `M${train} ${drop - 5}q4 -2 9 2t10 1C${train + 23} ${drop - 4} ${tail - 8} ${drop + 3} ${tail} ${drop - 4}`;
      const returnEdge = rear
        ? `C${tail + 5} ${drop * 0.67} 4 17 6 9Q7 1 3 -1Q-6 4 -12 3`
        : "L5 1Q-9 -8 -12 3";
      const wrap = `${border}${returnEdge}C${ridge - 4} 16 ${ridge} ${drop * 0.56} ${train} ${drop - 5}Z`;
      edge(wrap, silk(train, drop, -5, 5, body, fold, body, deep), deep, 0.8);
      clip(wrap, () => {
        for (const [index, offset] of [0.1, 0.24, 0.39, 0.63, 0.8].entries()) {
          const tip = train * (1 - offset) + tail * offset;
          const mid = ridge * (1 - offset) - 5;
          const pleat = `M${-12 + offset * 12} 1C${mid} 17 ${mid + 3} ${drop - 15} ${tip} ${drop + 2}`;
          mark(pleat, deep + "79", index % 2 ? 5.7 : 2.7);
          nap(index, -12 + offset * 12, 1, mid, 17, mid + 3, drop - 15, tip, drop + 2);
          move(-1.8, 0, 0, () => mark(pleat, fold + "59", index % 2 ? 2.5 : 1.2));
        }
        if (rear) {
          fill(`M4 4Q-3 12 ${tail - 3} ${drop}Q${tail - 7} 20 -3 6Z`, deep + "ad");
          fill(`M5 5Q3 19 ${tail} ${drop - 3}Q${tail - 5} 22 5 5`, fold + "91");
          fill(`M-12 5Q-6 13 6 6L7 13Q-5 18 -12 5`, deep + "68");
          mark("M-10 6Q-5 13 5 7", fold + "86", 0.82);
        }
        mark(wrap, deep, 3.8);
        mark(wrap, thread, rear ? 0.68 : 1.1);
        if (rear) {
          fill("M-12 3Q-3 3 3 -1Q-2 7 -11 6Z", deep);
          mark("M-11 7Q-4 9 3 1", fold + "b8", 1.2);
          mark("M-10 8Q-5 10 2 4", deep + "b8", 0.67);
          mark("M4 1Q7 4 4 16", deep + "ad", 1.2);
        }
        move(0, -4, 0, () => {
          mark(border, deep, 2.1);
          mark(border, thread, 0.65);
        });
        move(train + 7, drop - 10, Math.atan2(-train - 6, drop), () => {
          mark("M0 2Q3 -2 1 -9T3 -23M1 -8Q6 -11 7 -17", thread, 0.55);
          for (const [left, top, turn] of [
            [1, -5, -1],
            [2, -10, 0.6],
            [1, -13, -0.6],
            [1, -17, 0.4],
            [6, -13, 0.8],
          ])
            move(left, top, turn, () => fill("M0 1Q-2 -2 0 -5Q2 -2 0 1", thread));
          if (silverMantle)
            for (const [left, top] of [
              [3, -23],
              [7, -17],
            ]) {
              fill(`M${left} ${top}q-4 0 -2 -5q4 -1 2 5`, "#e9d8b9");
              spot(left - 1, top - 1, 0.7, 0.9, "#ac673a");
            }
        });
      });
    });
  }
  function laurelTrain() {
    move(across, level, lean * 0.33, () => {
      const rear = direction < 0;
      const tip = -(rear ? 24 : direction ? 32 : 36) - billow * 1.22;
      const low = 49 - billow * 0.74;
      const bend = -14 - drift * 1.3;
      const edgeX = rear ? 7 : 1;
      const border = `M${tip} ${low}q3 -3 7 -2q5 2 10 -2Q${edgeX - 7} ${low - 3} ${edgeX} ${low - 10}`;
      const shape =
        border +
        `Q${edgeX + 1} 16 5 1Q-5 -4 -11 2C${bend} 16 ${tip - 5} ${low - 16} ${tip} ${low}Z`;
      edge(
        shape,
        silk(tip, low, -6, 3, "#5e6a42", "#32462c", "#233930", "#192828"),
        "#162426",
        0.74,
      );
      clip(shape, () => {
        for (const [i, t] of [0.09, 0.24, 0.37, 0.64, 0.84].entries()) {
          const root = -10 + 14 * t,
            elbow = bend * (1 - t) + 3 * t,
            end = tip + (edgeX - tip) * t;
          const y = low - 8 * t;
          const pleat = `M${root} 1C${elbow} 15 ${end + 4} ${y - 18} ${end} ${y + 2}`;
          fill(pleat + `l6 -2Q${elbow + 5} 17 ${root} 1`, "#101e22a3");
          mark(
            pleat,
            silk(root, 3, end, y, "#243c32", "#8d95535e", "#a8a16b7b"),
            i % 2 ? 2.3 : 1.4,
          );
          nap(i, root, 1, elbow, 15, end + 4, y - 18, end, y + 2);
        }
        mark(border, "#182126", 4);
        mark(border, "#af966a", 0.86);
        move(0, -3, 0, () => mark(border, "#baa8799c", 0.45));
        if (rear) {
          fill("M-14 1Q-2 9 6 2L7 9Q-5 15 -14 1", "#111e1f99");
          mark("M-12 3Q-4 11 6 4", "#95a471", 1.1);
        }
      });
    });
  }
  if (behind) {
    if (laurel) {
      if (direction >= 0) laurelTrain();
    } else if (winter) {
      if (direction >= 0) winterTrain();
    } else if (member.harness || member.inlay === 3) {
      move(across, level, lean * 0.32, () => {
        const sweep = direction < 0 ? 0.72 : direction ? 0.85 : 1;
        if (member.harness) {
          for (const near of [false, true]) {
            const ripple = near ? drift : billow;
            const tip = -(near ? 32 + ripple * 1.3 : 23 + ripple * 1.15) * sweep;
            const drop = (near ? 29 : 43) - ripple * (near ? 1.12 : 0.83);
            const crest = drop + (wind - ripple) * 1.35;
            const end = tip + 7;
            const streamer = `M0 0C-14 -1 -10 ${crest - 1} ${tip + 12} ${drop - 3}Q${tip + 5} ${drop - 5} ${tip} ${drop + 1}Q${tip + 4} ${drop} ${end} ${drop + 3}L${end - 2} ${drop + 6}C${tip + 15} ${drop + 1} -9 ${crest + 8} 3 4Z`;
            edge(
              streamer,
              silk(
                tip,
                drop,
                -2,
                5,
                near ? "#ffe9b9" : trim,
                near ? "#f7e6bd" : light,
                dye,
                shadow,
                deep,
              ),
              deep,
              0.42,
            );
            clip(streamer, () => {
              fill(
                `M${tip} ${drop + 1}C${tip + 9} ${drop - 5} -14 ${crest + 5} -4 1Q-11 ${crest + 9} ${tip} ${drop + 1}`,
                shadow + "b0",
              );
              mark(streamer, near ? "#fff2c9cc" : light, 1.08);
              mark(`M${end} ${drop - 4}q1 5 5 10`, shadow, 2.4);
              mark(`M${end + 1} ${drop - 4}q1 5 5 10`, gold, 0.57);
              spot(end + 3, drop + 1, 0.8, 0.72, gold);
            });
          }
          return;
        }
        const train = -(25 + billow * 1.48) * sweep;
        const drop = 52 - billow * 0.65;
        const bend = -11 - drift * 1.22;
        const hemline = `M${train} ${drop - 5}Q${train + 3} ${drop - 7} ${train + 7} ${drop - 2}C${train + 11} ${drop} ${train + 14} ${drop - 4} ${train + 19} ${drop + 1}Q-4 ${drop + 4} 6 ${drop - 7}`;
        const cloak = `${hemline}L7 0C-13 -9 ${bend + 5} 12 ${bend} 24Q${bend - 4} 36 ${train} ${drop - 5}Z`;
        edge(
          cloak,
          silk(train, drop - 10, 1, 9, "#284441", "#296064", "#224854", "#152b39", shadow),
          "#18222e",
          0.45,
        );
        clip(cloak, () => {
          for (const [pleat, portion] of [0.06, 0.23, 0.32, 0.53, 0.78, 0.91].entries()) {
            const end = train + (6 - train) * portion;
            const root = -8 + portion * 11;
            const middle = bend * (1 - portion) + 3 * Math.sin(pleat * 3.7);
            const ridge = `M${root} 1C${root - 2} 19 ${middle} 24 ${end} ${drop + 3}`;
            fill(
              `${ridge}l5 0Q${middle + 1} 31 ${root} 1`,
              silk(root, 7, end, drop, "#0f162522", "#0b1727aa", "#1116295c"),
            );
            mark(
              ridge,
              silk(root, 6, end, drop, "#bfbea222", "#90b8ab77", "#65797522", "#adbea478"),
              1.05 + portion,
            );
            mark(ridge, "#b6c8b637", 0.38);
            nap(pleat, root, 1, root - 2, 19, middle, 24, end, drop + 3);
          }
          const thread = silk(
            train,
            drop - 4,
            0,
            drop,
            "#9a6435",
            "#f6ce86",
            "#805234",
            "#e5b869",
            "#74543e",
          );
          mark(cloak, "#160f23aa", 2.8);
          mark(cloak, thread, 1.15);

          move(0, -2.7, 0, () => mark(hemline, thread, 0.52));
          move(0, -1.6, 0, () => {
            brush.setLineDash([0.42, 1.57]);
            mark(hemline, "#e3bc7cb8", 0.55);
          });
          move(train + 6, drop - 8, Math.atan2(-train - 8, drop), () => {
            mark("M0 3C-2 -4 3 -9 1 -18Q4 -14 7 -14", thread, 0.48);
            for (let leaf = 0; leaf < 7; leaf++) {
              const base = -leaf * 2.21;
              move(leaf * 0.26, base, leaf % 2 ? 0.78 : -0.63, () => {
                fill("M0 0Q-1.9 -2.3 .3 -4.7Q1.7 -1.8 0 0", leaf % 2 ? "#dec28f" : "#b49362");
                mark("M0 0L.16 -3.3", "#544127", 0.26);
              });
            }
            for (const [left, top] of [
              [1, -18],
              [7, -14],
            ]) {
              for (let petal = 0; petal < 5; petal++)
                spot(
                  left + Math.sin(petal * 1.257) * 1.28,
                  top + Math.cos(petal * 1.257) * 1.28,
                  0.82,
                  0.91,
                  "#f5dbb6",
                );
              spot(left, top, 0.85, 0.85, "#b76739");
            }
          });
        });
      });
    } else if (member.grip || member.inlay > 1 || cloakLength)
      move(across, level, lean * 0.53, () => {
        const trail = member.grip ? 40 : member.inlay > 1 ? 26 : cloakLength,
          tip = -17 - billow * 1.53,
          drop = trail - billow * 0.76;
        const wrap = `M1 -3C-14 -8 -10 15 ${tip} ${drop - 4}C${tip + 6} ${drop - 5} ${tip + 6} ${drop + 2} ${tip + 13} ${drop}Q-2 ${drop + 3} 3 ${drop - 5}L5 1Z`;
        edge(wrap, silk(tip, drop, -3, 1, shadow, dye, shadow, "#221d2d"));
        clip(wrap, () => {
          for (let fold = 0; fold < 8; fold++) {
            const end = tip + fold * 3.8,
              root = -9 + fold * 1.4;
            const mid = root - 1 - drift * 0.46;
            const seam = `M${root} 0 C${root - 1} ${drop * 0.34} ${mid} ${drop * 0.62} ${end} ${drop + 3}`;
            nap(fold, root, 0, root - 1, drop * 0.34, mid, drop * 0.62, end, drop + 3);
            mark(seam, fold % 2 ? "#17142293" : light + "51", fold % 2 ? 2.1 : 1.6);
            mark(seam, fold % 2 ? shadow : trim + "90", 0.31);
          }
          const border = `M${tip - 2} ${drop - 7}C${tip + 6} ${drop - 8} ${tip + 6} ${drop - 1} ${tip + 13} ${drop - 3}Q-2 ${drop} 3 ${drop - 8}`;
          mark(border, "#241e2a", 1.24);
          mark(border, trim + "ab", 0.54);
          mark(wrap, trim + "85", 0.75);
        });
      });
    if (member.harness && direction >= 0)
      move(across - (direction === 1 ? 1 : 0), level + 1, lean * 0.91, () => {
        const bag = "M-6 2C-11 1 -16 2 -17 7Q-18 10 -17 13C-19 18 -16 21 -11 20L-5 19Z";
        edge(bag, silk(-18, 10, -6, 12, "#3b2830", "#936043", "#b2835c", "#57382c", "#281d28"));
        mark("M-16 10Q-11 13 -7 10M-16 16Q-14 20 -9 19", "#37262a88", 1);
        const flap = "M-17 5Q-13 2 -7 4L-7 9Q-11 12 -16 10Q-18 8 -17 5Z";
        edge(flap, silk(-17, 5, -9, 12, "#e2b17a", "#a46039", "#663625", "#352329"));
        mark("M-16 6Q-16 12 -8 8", "#f0bd7f", 0.39);
        const roll = "M-17 2C-15 0 -8 0 -6 2Q-4 6 -9 6L-16 6Q-20 5 -17 2Z";
        edge(roll, silk(-11, 1, -11, 6, light, dye, shadow));
        spot(-16, 4, 2.1, 2.33, shadow);
        mark("M-16 4q.5 -1 .9 .1q0 1.6 -1.2 1.15q-1.9 -.5 -.65 -2.4", trim, 0.43);
        mark("M-13 1Q-14 5 -13 9L-12 15", "#42272a", 1.75);
        mark("M-13.5 1Q-14 6 -13.4 8L-12.5 14", "#c18a58", 0.46);
        mark("M-14 10l2.5 -.18.25 2.2 -2.4 .2Z", gold, 0.56);
        mark("M-17 13Q-15 15 -14 14M-16 17L-15 18", "#efb97a9c", 0.46);
        scumble(brush, bag, -19, 0, 14, 22, 0.78);
      });
  } else {
    if (laurel && direction < 0) laurelTrain();
    if (winter && direction < 0) winterTrain();
    if (member.harness && direction < 0)
      move(across + 1.5, level + 5, lean * 0.84, () => {
        for (const end of [-1, 1]) {
          const strap = `M${end * 6} -5Q${end * 4} -4 ${end * 4} 3`;
          mark(strap, deep, 1.92);
          mark(strap, "#aa7147", 1.12);
          mark(strap, "#e9c289", 0.29);
        }
        const hide = "M-6 1Q-1 -1 6 1L7 12Q6 15 3 15L-5 15Q-7 14 -7 11Z";
        edge(hide, silk(-7, 6, 7, 8, "#442731", "#965e3e", "#b07b4c", "#693c2e", "#341f25"));
        mark("M-6 12Q0 14 6 12M-5 11L-2 12M4 10L6 9", "#44243199", 0.56);
        edge("M-6 2Q0 .6 6 2L6 6Q2 10 -6 7Z", silk(0, 1, 1, 8, "#ca925d", "#865033", "#522e27"));
        mark("M-5 6Q1 8 5 6", "#dfac74", 0.34);
        edge(
          "M-7 -1Q-3 -2 7 -1C9 0 8 3 6 3L-7 3Q-9 1 -7 -1Z",
          silk(0, -1, 0, 3, light, dye, shadow),
        );
        for (const end of [-4, 4]) {
          mark(`M${end} -1Q${end + 1} 1 ${end} 4V11`, deep, 1.56);
          mark(`M${end - 0.4} -1Q${end + 0.6} 1 ${end - 0.4} 4V11`, "#bf8151", 0.52);
          mark(`M${end - 1} 7h2v1.7h-2Z`, gold, 0.48);
        }
      });
    if (member.grip) {
      function boot(left, top, turn) {
        move(left, top, turn, () => {
          if (hem > 24 && top - hip < hem - 2.5 && left > back + 1 && left < front - 3) return;
          if (direction) {
            const sole =
              direction < 0
                ? "M-3 1Q0 3 4 -.8L5 -.2L1 3.4L-3 2.3Z"
                : "M-3 1L1 3.5Q4 4.8 6 3L6 4.5Q4 6.6 0 5L-3 2Z";
            edge(sole, silk(-3, 0, 5, 4, "#657782", "#abc2b6", "#26303e"), deep, 0.39);
            mark(direction < 0 ? "M-2 2v1.5M2 2v1.4" : "M-1 4v1.4M4 5v1.4", "#262336", 1);
            return;
          }
          fill(
            "M-3 .4L2 .8Q5 1 8 0L8 2L6 3L5 2L1 3L-2 4L-3 2Z",
            silk(0, 0, 0, 4, "#799893", "#516776", "#19242f"),
          );
          mark("M-3 1L7 1L8 0", "#d2be8d", 0.53);
          mark("M-2 2V3.5M5 2V3.5", "#262336", 1);
        });
      }
      brush.save();
      brush.translate(shift, hip);
      brush.clip(new Path2D("M-90 -80H90V100H-90Z" + dressEdge(back, front, hem, wind)), "evenodd");
      brush.translate(-shift, -hip);
      boot(rearX, rearY, rearTurn);
      boot(frontX, frontY, frontTurn);
      brush.restore();
    }
    if (member.inlay) {
      if (length)
        move(palm, knuckle, angle, () => {
          const tip = length - 2;
          const glass = `M5 -1.9L${tip - 5} -1.6L${length} 0L${tip - 5} 1.6L5 1.9Z`;
          fill(glass, silk(5, 0, length, 0, "#214147", "#4c7875", "#253946", "#54757b", "#293443"));
          fill(
            `M5 -1.9L${tip - 5} -1.6L${length} 0L5 -.3Z`,
            silk(5, 0, length, 0, "#acac95", "#669d94", "#bfd0c2", "#577482"),
          );
          scumble(brush, glass, 5, -2, length - 5, 4, 0.62);
          mark(`M8 .2L${tip - 4} -.1`, "#acdbcd98", 0.44);
          mark(`M6 -1.7L10 -1.78M${tip - 8} -1.6L${tip - 5} -1.6L${length} 0`, "#ece9ce", 0.55);
          for (let inset = 0; inset < member.inlay; inset++)
            fill(`M${7 + inset * 4} 0q2 -1.9 3 -.5q-1 1.2 -3 .5`, gold);
          edge(
            "M3 -7Q8 -4 6 0Q8 4 3 7Q6 4 4 0Q6 -4 3 -7Z",
            silk(3, -6, 6, 6, gold, bronze, "#6c412b", gold),
          );
        });
    }
  }
  if (!behind)
    move(across - (direction < 0 ? 3.6 : direction ? 2 : 0), level, lean * 0.83, () => {
      if (member.grip) {
        edge(
          "M-10 -2Q-6 -6 -2 -3Q1 -1 5 -2Q1 3 -4 2L-10 5Z",
          silk(-5, -4, -5, 5, light, dye, shadow),
        );
        mark("M-10 3Q-6 -1 -3 0Q0 1 4 -2", trim, 0.55);
        if (member.harness) mark("M-10 3Q-8 1 -9 -2Q-6 -5 -3 -3", "#714130", 1.5);
      } else if (member.inlay) {
        for (let plate = member.inlay - 1; plate >= 0; plate--)
          move(-4, plate * 1.68, -0.09 * plate, () => {
            const shell = "M-6 2Q-5 -4 -1 -4Q3 -4 5 1Q1 0 -2 2L-5 4Z";
            edge(shell, silk(-6, 0, 5, 0, "#643e2f", "#b98248", "#ffda90", "#a06c44", "#452f2c"));
            mark("M-5 3Q0 -1 4 .35", gold, 0.44);
            if (!plate) {
              fill("M-4 1Q-2 -5 2 -1Q-1 -2 -4 1", "#29615c");
              mark("M-3 -.5Q-1 -3 1 -1.5", "#b3ddc8", 0.55);
            }
          });
      }
      if (laurel) {
        const wrap = portrait
          ? "M-14 9Q-12 -3 -7 -3Q0 0 6 -3Q13 -2 16 9L15 13Q8 10 2 3Q-5 4 -11 14Z"
          : direction < 0
            ? "M-8 1Q-4 -3 3 -2L9 2Q5 7 -3 6L-9 4Z"
            : "M-12 7Q-11 -3 -6 -3Q1 -1 5 -4L9 4Q5 5 2 3Q-6 4 -11 10Z";
        edge(
          wrap,
          silk(-5, -4, -2, 9, "#263934", "#587044", "#283d2f", "#75804b", "#263a31", "#142326"),
          "#1c2425",
          0.58,
        );
        clip(wrap, () => {
          mark("M-13 7Q-9 0 -3 1Q3 2 8 -3", "#192821aa", 1.6);
          mark("M-12 6Q-8 -1 -3 .3Q3 1 8 -4", "#b9b47794", 0.73);
          mark("M-11 9Q-5 3 1 2Q9 7 17 10", "#aaa060", 0.58);
          if (portrait) {
            fill("M3 1Q12 1 16 8L17 12Q8 8 3 1", "#12282198");
            mark("M6 1Q11 3 15 6M-10 11Q-7 5 -3 4", "#9baf737c", 0.83);
          }
          scumble(brush, wrap, -14, -4, 31, 18, 0.83);
        });
      } else if (member.mantle) {
        const silver = member.mantle === 2;
        if (winter && direction >= 0) {
          const [deep, body, fold, thread] = wool;
          const yoke = portrait
            ? "M-12 9Q-12 -3 -6 -3L4 -2Q6 -1 7 2Q8 5 9 14H-10Z"
            : "M-12 6Q-10 -4 -2 -2L5 -3Q3 1 -1 2Q-5 3 -6 10L-10 9Z";
          edge(yoke, silk(-8, 0, 1, 7, body, fold, deep), deep, 0.7);
          clip(yoke, () => {
            mark(yoke, thread, 1.1);
            mark("M-10 8Q-8 1 -3 1T6 -2", deep, 0.85);
            if (portrait) {
              fill("M1 0Q6 -3 8 0Q5 0 5 12L1 13Q4 4 1 0", silk(1, 2, 6, 3, deep, fold, body, deep));
              fill("M8 -1Q6 2 7 12L11 11Q8 7 8 -1", silk(6, 2, 10, 3, deep, body, fold, body));
              mark("M3 -1Q.5 4 2 12M3.65 -1Q1.15 4 2.65 12", thread, 0.4);
              mark("M5 10C2 5 7 4 5 1M4.5 5Q6 4 6.8 2", thread, 0.39);
              for (const [x, y, turn] of [
                [4.4, 6, -0.72],
                [4.7, 4, 0.9],
                [4.6, 7.2, 0.72],
                [5.1, 3, -0.6],
              ])
                move(x, y, turn, () => fill("M0 0Q-.8 -.5 0 -1.8Q.65 -.7 0 0", thread));
              if (silver)
                for (const [x, y] of [
                  [5, 0.6],
                  [6.8, 1.7],
                ])
                  move(x, y, 0.24, () => {
                    fill("M0 0Q-1 0 -.64 1.4L-.2 1L.05 1.6Q1 .44 0 0", "#efe1c5");
                    spot(0, 0, 0.22, 0.18, "#be8f53");
                  });
              fill("M-9 10Q-9 1 -3 -1Q-6 4 -4 10Z", deep + "9d");
              fill("M-6 11Q-7 3 -2 0Q-5 4 -3 10Z", fold + "8b");
              mark("M-1 0Q-3 4 -.8 10", thread, 1.2);
              mark("M-1.5 0Q-3.5 4 -1.3 10", deep, 0.72);
              mark("M-3.5 9Q-7 3 -2 1", thread, 0.58);
              for (const [left, top, turn] of [
                [-3.8, 2, -1],
                [-4.8, 3.3, 0.7],
                [-4.6, 4.8, -1],
                [-4.2, 6, 0.8],
              ])
                move(left, top, turn, () => fill("M0 0Q-1 -1 0 -2Q1 -1 0 0", thread));
            }
            scumble(brush, yoke, -13, -6, 25, 20, 1.9);
          });
        }
        const base = silver ? "#748391" : "#9f623f",
          end = silver ? "#39394b" : "#56372f";
        const fur = "M-12 4Q-11 -4 -6 -5Q-2 -5 1 -3Q3 -2 5 -3Q3 1 -2 1Q-7 1 -10 5Z";
        edge(
          fur,
          silk(-5, -5, -3, 4, "#ffeed2", silver ? "#dce0dc" : "#deb375", base, end),
          end,
          0.52,
        );
        for (let tuft = 0; tuft < 42; tuft++) {
          const root = -10 + tuft * 0.32,
            top = -4.35 + 0.53 * Math.sin(tuft * 3.34) + 0.044 * (root + 5) ** 2;
          const flow = -1.4 + Math.sin(tuft * 4.13) * 0.7;
          const depth = 2.2 + Math.sin(tuft * 2.73) * 0.78 + Math.max(0, -root - 6) * 0.67;
          mark(
            `M${root} ${top}q${flow} .55 ${flow} ${depth}`,
            ["#fff2d6c2", base + "a3", "#fff4d8cd", end + "bb"][tuft % 4],
            0.47,
          );
        }
      }
      if (member.sash?.worn) {
        move(direction < 0 ? 1 : -1, portrait ? 1.6 : 1, lean * 0.08, () => {
          if (portrait) {
            // The near shoulder carries the weight. The lower fold continues
            // across the chest beyond the edge of the portrait.
            const wrap = "M-5 -2Q-2 -4 1 -2C2.8 1 6 3 16 6L15 12C7 9 -1 7 -5 -2Z";
            edge(
              wrap,
              silk(4, 0, 1, 6, "#302334", "#68516c", "#928198", "#524462", "#382841", "#766276"),
              "#392739",
              0.52,
            );
            clip(wrap, () => {
              mark("M-3 -2Q1 5 16 8", "#30243e8c", 1.4);
              mark("M-4 -2Q2 6.5 16 8.7", "#c3a69f70", 0.61);
              mark("M-3 -3Q0 3.8 16 7.2", "#dcd3c7", 0.65);
              mark("M-4 0Q1 6 15 11", "#b7ac9a", 0.68);
              for (const [x, y, r] of [
                [-1, 0.55, -0.6],
                [0.6, 2.1, 0.5],
                [2.2, 3.4, -0.4],
                [4, 4.6, 0.54],
                [6, 5.6, -0.45],
                [8, 6.5, 0.4],
                [10, 7.3, -0.3],
              ]) {
                move(x, y, r, () => {
                  fill("M-.6 .8Q-1 -.3 .4 -.92Q.9 .24 -.6 .8", "#ddd3bb");
                  mark("M-.6 .76L.15 -.4", "#644a53", 0.32);
                });
              }
              scumble(brush, wrap, -6, -4, 24, 18, 1.8);
            });
            return;
          }
          const rear = direction < 0;
          const band = rear
            ? "M-9 -2Q-3 3 8 -3L10 2Q4 7 -10 3Z"
            : "M-10 -2Q-7 -4 -4 -3Q-2 1 5 0L5 3Q-1 6 -7 2L-11 5Z";
          {
            // Two cut ends settle separately below the knot. Keep the
            // embroidered hem in each end's moving coordinate system.
            for (const layer of [0, 1])
              move(-7, 1, 0.32 + (layer ? 0.041 * drift : 0.24 + 0.035 * billow), () => {
                const end = layer ? 17 : 23;
                const strip = `M-2 0Q-4 5 -2 ${end - 4}L1 ${end}L3 ${end - 5}Q1 6 3 0Z`;
                edge(
                  strip,
                  silk(-3, 1, 3, 0, "#231d36", "#655778", "#473d63", "#958495", "#382a47"),
                  "#221d2b",
                  0.46,
                );
                mark(`M-1.8 ${end - 6}L.7 ${end - 3}L2.5 ${end - 7}`, "#dfd7b8", 0.62);
                mark(`M-.8 2Q-2 8 .4 ${end - 6}`, "#b0acbd", 0.38);
                scumble(brush, strip, -4, 0, 9, end, 1.15);
              });
          }
          edge(
            band,
            silk(-2, -3, -3, 5, "#35233a", "#8a7893", "#51486c", "#231f38", "#635573"),
            "#282032",
            0.56,
          );
          mark(rear ? "M-9 2Q1 5 9 1" : "M-10 3Q-8 -1 -4 2Q0 4 5 2", "#c4b9a3", 0.59);
          mark(rear ? "M-7 0Q0 3 8 -2" : "M-8 -2Q-6 -3 -3 0Q0 2 4 1", "#ebdfc1", 0.44);
          for (const [x, y, turn] of [
            [-6, -0.6, -0.5],
            [-4, 0.6, 0.36],
            [-2, 1.5, -0.41],
            [0.2, 2, 0.29],
            [2.5, 1.7, -0.5],
          ])
            move(x, rear ? 1.45 : y, turn, () => fill("M0 0Q-1 -1 -.1 -1.5Q1 -.5 0 0", "#c5c8c3"));
          scumble(brush, band, -12, -4, 23, 11, 1.6);
        });
      }
      if (member.plume) {
        const russet = member.plume === 2;
        move(-2, 0, wind * 0.018, () => {
          edge(
            "M0 0Q-9 1 -13 -3L-11 -3Q-16 -5 -18 -10Q-9 -10 -7 -6L-7 -7Q-2 -5 0 0Z",
            silk(
              -10,
              -9,
              -12,
              -1,
              russet ? "#f6b67f" : "#fff4d7",
              russet ? "#b34f30" : "#a8bdc1",
              russet ? "#6e292a" : "#425361",
            ),
            deep,
            0.52,
          );
          mark("M0 0Q-10 -3 -16 -9", russet ? "#eda268" : "#f3f0d8", 0.58);
        });
      }
      if (
        direction >= 0 &&
        (member.seal || member.grip || (member.mantle && !laurel) || member.plume)
      )
        move(-1, 0, 0, () => {
          if (portrait) brush.scale(0.67, 0.67);
          if (member.seal) {
            const tip = -6 - wind * 0.36;
            edge(
              `M-1 0Q-1 5 ${tip} 13L${tip + 3} 11L${tip + 4} 14Q1 7 1 1Z`,
              silk(-4, 0, -2, 12, "#172934", "#357f80", "#92c2af", "#295265"),
              deep,
              0.55,
            );
            mark(`M-1 2Q-1 6 ${tip + 1} 12`, gold, 0.39);
            for (const turn of [-1.15, 1.15, -0.57, 0.57, 0])
              move(0, 0.6, turn, () => {
                edge(
                  "M0 .6Q-2.8 -2 0 -5Q2 -2 0 .6",
                  silk(0, -5, 0, 0, "#fffdfa", "#efdbaf", "#8a8f7b"),
                  "#574433",
                  0.51,
                );
              });
          }
          spot(0, 0.4, 1.84, 1.89, deep);
          spot(0, 0.25, 1.57, 1.63, gold);
          spot(0, 0.25, 1.04, 1.24, member.seal ? "#cb722c" : "#1e5658");
          spot(-0.32, -0.34, 0.46, 0.36, "#fffbce");
        });
      const uniform = tradeDress(member);
      if (uniform)
        move(-5, 2, lean * 0.15, () => {
          if (uniform === "forge") {
            edge(
              "M-6 3Q-3 -8 3 -4L6 -1L2 2L-3 4L-5 11L-7 10Z",
              silk(-6, -4, 0, 5, "#efd394", "#995737", "#472d2a"),
            );
            mark("M-5 4Q-4 0 4 -1", gold, 0.54);
            for (const offset of [0, 2, 4]) spot(-4 + offset, 1 - offset * 0.42, 0.51, 0.48, gold);
          } else if (uniform === "garden") {
            for (const side of [-1, 1])
              for (let leaf = 0; leaf < 4; leaf++)
                move(-1 - leaf * 1.1, 1 - leaf * 1.5, side * 0.91 - 0.55, () => {
                  edge(
                    "M0 0Q-2 -2 0 -4Q2 -2 0 0",
                    silk(-1, 0, 1, 0, "#233e35", "#aac578", "#426755"),
                    deep,
                    0.26,
                  );
                });
            for (const level of [0, 2, 4])
              spot(-2 - level * 0.53, -level, 0.87, 0.98, level ? "#ffd88c" : "#ad3326");
          } else {
            for (const drop of [3, 5, 7]) mark(`M-6 1Q-3 ${drop} 5 -2`, gold, 0.68);
            for (let thread = 0; thread < 6; thread++)
              mark(`M${thread - 6} 1l-.6 ${6 - thread * 0.53}`, thread % 2 ? bronze : gold, 0.8);
          }
        });
      if (laurel && direction >= 0 && !member.jewel)
        move(portrait ? -1.8 : -3, 1.45, -0.14, () => {
          const size = portrait ? 0.145 : 0.21;
          brush.scale(size, size);
          laurelClasp(brush);
        });
      if (portrait && dressedLook(member).wornCharm)
        move(direction ? 4.7 : 4.3, 0.1, -0.14, () => {
          brush.scale(0.75, 0.75);
          riverPendant(brush, 0, true);
        });
      if (member.jewel)
        move(direction < 0 ? -3.2 : -1, portrait ? -1.2 : 0.5, wind * 0.018, () => {
          const scale = portrait ? 0.132 : direction < 0 ? 0.18 : 0.221;
          brush.scale(scale, scale);
          if (member.jewel.kind === "drake") {
            const mount = "M-14 -7Q-12 -16 0 -16Q12 -15 14 -7Q12 8 0 19Q-12 8 -14 -7Z";
            edge(mount, silk(-8, -14, 7, 15, "#f1da99", "#674838", "#c59453"), deep, 2);
          }
          paintReward(brush, member.jewel, portrait);
        });
    });
  if (behind && member.pelt)
    move(across - 9, level + 6, lean * 0.4, () => {
      const roll = "M-9 -3Q-5 -6 0 -2L-1 16L-5 13L-10 19L-8 12L-13 15Z";
      mark(roll, "#352636", 1.6);
      fill(
        roll,
        silk(
          -10,
          0,
          0,
          3,
          "#433746",
          member.pelt === 2 ? "#c4d4de" : "#cc873f",
          "#fff1d0",
          "#40333c",
        ),
      );
      mark("M-10 3L0 6", "#7a442a", 2.1);
    });
  brush.restore();
}

// Keep item rolls and bag order out of the painted pose caches.
function dressedLook(member) {
  if (!member.loot?.length) return member.look;
  let wornCoat = false,
    wornCharm = false;
  for (const piece of member.loot) {
    if (piece.state !== "worn") continue;
    if (piece.item.base === "padded_coat") wornCoat = true;
    if (piece.item.base === "charm") wornCharm = true;
  }
  const weapon = loot.weaponLook(member);
  return wornCoat || wornCharm || weapon
    ? { ...member.look, wornCoat, wornCharm, weapon }
    : member.look;
}
function outfitKey(member, mode, cargo, style, look = dressedLook(member)) {
  return [
    member.look.face,
    lookId(look),
    !!member.look.floweringHem,
    mode,
    cargo.key ?? cargo,
    style,
    member.grip || 0,
    member.inlay || 0,
    member.rosin || 0,
    member.seal || 0,
    member.mantle || 0,
    member.collarOnly || 0,
    member.pelt || 0,
    member.plume || 0,
    member.quill || 0,
    member.jewel?.kind || 0,
    member.jewel?.rank || 0,
    member.jewel?.amber || 0,
    member.jewel?.opal || 0,
    member.laurel?.worn || 0,
    member.sash?.worn || 0,
    tradeDress(member),
    member.harness || 0,
  ].join(":");
}

// A painted walk replaces a complete outfit. Only use it for the bearing
// and equipment the artist checked. Phase comes from distance travelled.
const paintedWalks = new Map();
function registerWalk({ image, outfit, direction, mode, density, frames, style = "" }) {
  const face = outfit.look.face;
  const width = image.naturalWidth ?? image.width;
  const height = image.naturalHeight ?? image.height;
  const cell = height / frames.length;
  if (
    !Number.isInteger(face) ||
    face < 0 ||
    face >= atlas.frames.length ||
    ![-1, 0, 1].includes(direction) ||
    ![0, 3].includes(mode) ||
    !Number.isFinite(density) ||
    density <= 0 ||
    typeof style !== "string" ||
    width <= 0 ||
    cell <= 0 ||
    !Number.isInteger(cell) ||
    frames.length < 2 ||
    !frames.every(
      ([x, y, sole]) =>
        [x, y, sole].every(Number.isFinite) &&
        x >= 0 &&
        x < width &&
        y >= 0 &&
        y < cell &&
        sole >= 0 &&
        sole < width,
    )
  )
    throw Error("Invalid painted walk");
  const key = direction + ":" + outfitKey(outfit, mode, "", style);
  paintedWalks.set(key, { image, width, cell, density, frames });
}
function paintedWalk(brush, member, mode, direction, style, phase, size) {
  if (!paintedWalks.size || (mode !== 0 && mode !== 3)) return false;
  const walk = paintedWalks.get(direction + ":" + outfitKey(member, mode, "", style));
  if (!walk) return false;
  const { image, width, cell, density, frames } = walk;
  const index = Math.round(phase * frames.length) % frames.length;
  const [x, y, sole] = frames[index];
  brush.save();
  brush.scale(size / density, size / density);
  brush.fillStyle = "#171a224f";
  brush.beginPath();
  brush.ellipse(sole - x, 0, density * 5.4, density * 1.38, 0, 0, Math.PI * 2);
  brush.fill();
  brush.drawImage(image, 0, cell * index, width, cell, -x, -y, width, cell);
  brush.restore();
  return true;
}

function contactShade(brush, pose, size) {
  const direction = pose[17];
  for (const side of [-1, 1]) {
    const anchor = side < 0 ? 7 : 10,
      across = pose[anchor],
      level = pose[anchor + 1];
    const floor = direction ? (direction * (across + side * 4) * 0.36) / 0.58 + side * 1.36 : 0;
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
function attire(brush, pose, member, behind, portrait = false) {
  const slot = costumes.get(member.name);
  const cloakLength = cloakLengths[residents[slot][7]];
  if (
    !member.grip &&
    !member.inlay &&
    !member.rosin &&
    !member.seal &&
    !member.mantle &&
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
  const [shadow, dye, light, trim] = atlas.dyes[slot];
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
  if (behind) {
    if (member.harness || member.inlay === 3) {
      move(across, level, lean * 0.32, () => {
        const sweep = direction < 0 ? 0.72 : direction ? 0.85 : 1;
        if (member.harness) {
          for (const near of [false, true]) {
            const tip = -(near ? 28 + wind * 2.3 : 21 + wind * 1.5) * sweep;
            const drop = (near ? 22 : 36) - wind * (near ? 1.13 : 0.64);
            const end = tip + 8;
            const streamer = `M0 0C-13 -3 -9 ${drop - 5} ${tip} ${drop}L${end} ${drop + 1}L${end + 1} ${drop + 5}Q-6 ${drop - 1} 3 4Z`;
            edge(
              streamer,
              silk(tip, drop, -2, 5, near ? trim : shadow, near ? light : dye, shadow, dye, deep),
              deep,
              0.42,
            );
            clip(streamer, () => {
              mark(`M-3 1Q-7 ${drop - 3} ${tip} ${drop + 3}`, near ? trim : light, 1.2);
              mark(`M${end} ${drop - 5}l5 11`, shadow, 2.6);
              mark(`M${end + 1} ${drop - 5}l5 11`, gold, 0.56);
            });
          }
          return;
        }
        const train = -(25 + wind * 1.48) * sweep;
        const drop = 52 - wind * 0.65;
        const cloak = `M4 -2C-15 -9 -10 15 ${train} ${drop - 5}Q${train + 4} ${drop - 6} ${train + 7} ${drop - 1}Q${train + 14} ${drop - 3} ${train + 17} ${drop + 2}Q-3 ${drop + 1} 6 ${drop - 7}L7 0Z`;
        edge(cloak, silk(train, drop, 0, 4, "#172532", "#286061", "#152b39", shadow, deep));
        clip(cloak, () => {
          for (let fold = 0; fold < 6; fold++) {
            const end = train + ((5 - train) * fold) / 5;
            const root = -9 + fold * 2;
            fill(
              `M${root} 1Q${root - 2} 22 ${end - 2} ${drop + 3}L${end + 3} ${drop + 3}Q${root + 1} 21 ${root} 1`,
              silk(end, drop, root, 4, "#75b0a780", "#091425ac", "#8db3a566"),
            );
          }
          mark(cloak, "#37272a", 4);
          mark(cloak, "#d0a766", 2.1);
          mark(cloak, "#482d27", 0.65);
          move(train + 6, drop - 8, Math.atan2(-train - 8, drop), () => {
            mark("M0 3Q-1 -5 0 -14", "#cab380", 0.46);
            for (let leaf = 0; leaf < 4; leaf++) {
              const base = -leaf * 3;
              fill(
                `M0 ${base}q-4 -1 -3 -4Q0 ${base - 3} 0 ${base}q3 -1 3 -5Q0 ${base - 3} 0 ${base}`,
                leaf % 2 ? "#dbbe84" : "#ac814a",
              );
            }
          });
        });
      });
    } else if (member.grip || member.inlay > 1 || cloakLength)
      move(across, level, lean * 0.53, () => {
        const trail = member.grip ? 40 : member.inlay > 1 ? 26 : cloakLength,
          tip = -17 - wind * 1.53,
          drop = trail - wind * 0.76;
        const wrap = `M1 -3C-14 -8 -10 15 ${tip} ${drop - 4}C${tip + 6} ${drop - 5} ${tip + 6} ${drop + 2} ${tip + 13} ${drop}Q-2 ${drop + 3} 3 ${drop - 5}L5 1Z`;
        edge(wrap, silk(tip, drop, -3, 1, shadow, dye, shadow, "#221d2d"));
        clip(wrap, () => {
          for (let fold = 0; fold < 8; fold++) {
            const end = tip + fold * 3.8,
              root = -9 + fold * 1.4;
            const seam = `M${root} 0 Q${root - 1} ${drop * 0.59} ${end} ${drop + 3}`;
            mark(seam, fold % 2 ? "#17142293" : light + "51", fold % 2 ? 2.1 : 1.6);
            mark(seam, fold % 2 ? shadow : trim + "90", 0.31);
          }
          const border = `M${tip - 2} ${drop - 7}C${tip + 6} ${drop - 8} ${tip + 6} ${drop - 1} ${tip + 13} ${drop - 3}Q-2 ${drop} 3 ${drop - 8}`;
          mark(border, "#241e2a", 1.24);
          mark(border, trim, 0.54);
          mark(wrap, trim, 1.03);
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
      });
  } else {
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
          fill(
            `M5 -2L${tip - 5} -2.23L${tip} 0L${tip - 5} 2L5 2Z`,
            silk(0, -2, 0, 2, "#dfebdd", "#649e99", "#295061", "#24303f"),
          );
          mark(`M8 .2L${tip - 4} -.6`, "#acdbcd", 0.55);
          mark(`M6 -1.7L${tip - 5} -1.97L${length} 0`, "#faffeb", 0.84);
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
      if (member.mantle) {
        const silver = member.mantle === 2;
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
      if (direction >= 0 && (member.seal || member.grip || member.mantle))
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

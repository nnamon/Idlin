function cameo(identity, fittings, dress, palette, look, backgroundStudy = false) {
  const panel = document.createElement("canvas");
  panel.width = 288;
  panel.height = 344;
  const mark = panel.getContext("2d", { willReadFrequently: true });
  let state = 1291 + identity * 23;
  const noise = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const light = mark.createLinearGradient(0, 0, 235, 320);
  light.addColorStop(0, "#d6d7bf");
  light.addColorStop(0.37, "#6e9492");
  light.addColorStop(0.68, "#324e52");
  light.addColorStop(1, "#202c39");
  mark.fillStyle = light;
  mark.fillRect(0, 0, 288, 344);
  const grove = [12, 4, 20, 9, 6, 21, 11, 3, 15, 20, 4, 8, 24, 10, 5][identity];
  const ridge = 69 + noise() * 117;
  for (let hill = 0; hill < 4; hill++) {
    mark.fillStyle = ["#5062774f", "#2c536766", "#3050516e", "#17353998"][hill];
    mark.beginPath();
    mark.moveTo(0, 344);
    for (let point = 0; point <= 300; point += 5)
      mark.lineTo(
        point,
        ridge + hill * 36 + Math.sin(point * 0.023 + identity + hill) * 24 + noise() * 6,
      );
    mark.lineTo(300, 344);
    mark.fill();
  }
  for (let stem = 0; stem < grove; stem++) {
    const left = noise() * 420 - 60,
      angle = noise() * 1.1 - 0.65,
      top = noise() * 290 - 55;
    mark.save();
    mark.translate(left, top);
    mark.rotate(angle);
    mark.strokeStyle = "#1c30346e";
    mark.lineWidth = noise() * 4;
    mark.beginPath();
    mark.moveTo(0, 0);
    mark.quadraticCurveTo(7, 32, -4, 135);
    mark.stroke();
    for (let leaf = 0; leaf < 45; leaf++) {
      mark.fillStyle = [
        "#24434576",
        "#2e474582",
        "#76834c74",
        "#b9b17765",
        "#18333680",
        "#a3a97f66",
      ][leaf % 6];
      mark.beginPath();
      mark.ellipse(
        noise() * 50 - 23,
        noise() * 89 - 16,
        6 + noise() * 15,
        2 + noise() * 7,
        noise() * 3,
        0,
        Math.PI * 2,
      );
      mark.fill();
    }
    mark.restore();
  }
  // Paint the active kit behind the shoulder, before the hair and collar.
  if (look?.weapon) {
    const weapon = look.weapon;
    mark.save();
    const bow = weapon.family === "bow";
    mark.translate(bow ? 25 : 47, bow ? 184 : 297);
    mark.rotate(bow ? 0.35 : -0.13);
    mark.scale(5, 5);
    if (weapon.family === "bow") paintBasinArm(mark, "Bow", 0, 0, 0, 1, weapon);
    else if (weapon.family === "musket" || weapon.family === "briar") {
      mark.rotate(-Math.PI / 2 + 0.05);
      if (weapon.family === "briar") mark.translate(14, 0);
      else mark.scale(0.82, 0.82);
      paintBasinArm(mark, weapon.family === "briar" ? "Briar" : "Musket", 0, 0, 0, 1, weapon);
    } else {
      const { rod, path, wash } = ironwork(mark);
      const tip = [-32, -41, -48][weapon.index];
      const width = weapon.index === 2 ? 2.8 : 2;
      path(
        `M-${width} 0L-1.5 ${tip + 7}L0 ${tip}L1.5 ${tip + 7}L${width} 0Z`,
        wash(-width, 0, width, 0, "#4a5158", "#b5c4bf", "#60727e", "#354450"),
      );
      if (weapon.rare) path(`M0 ${tip + 8}l0 12m-1.2 -7l1.2 -2 1.2 2 -1.2 2Z`, "#e4c483", 0.65);
      rod(0, 0, 0, 12, 2.7, weapon.rare ? "#d6ab63" : "#542c24");
      path("M-6 1Q0 -2 6 1", "#cdaa69", 1.6);
    }
    mark.restore();
  }
  const profile = [1, 6, 10, 14].includes(identity),
    tilt = [
      -0.04, 0.02, -0.085, 0.07, -0.08, 0.055, -0.06, -0.05, 0.11, 0.04, 0.08, -0.09, -0.04, 0.1,
      -0.045,
    ][identity];
  mark.save();
  mark.translate(144, 147);
  mark.rotate(tilt);
  mark.translate(profile ? 85 : 67, -5);
  mark.scale(-13.5, 13.5);
  mark.translate(0, 71);
  const pose = Array(7).fill(0);
  miniature(
    mark,
    identity,
    3,
    0.25,
    profile ? 0 : 1,
    pose,
    palette,
    look,
    undefined,
    backgroundStudy,
  );
  dress?.(mark, pose);
  const { a, b, c, d, e, f } = mark.getTransform();
  fittings.push({ pose, transform: [a / 2, b / 2, c / 2, d / 2, e / 2, f / 2] });
  mark.restore();
  paintOils(mark, noise);
  return panel;
}
function paintOils(mark, noise, layer = false) {
  const source = mark.getImageData(0, 0, 288, 344),
    pixels = source.data;
  const offset = (left, top) =>
    4 * (Math.min(343, Math.max(0, top)) * 288 + Math.min(287, Math.max(0, left)));
  const tone = (index) => pixels[index] * 0.25 + pixels[index + 1] * 0.6 + pixels[index + 2] * 0.15;
  const value = (left, top) => tone(offset(left, top));
  for (let top = 0; top < 344; top++)
    for (let left = 0; left < 288; left++) {
      const index = offset(left, top);
      if (layer && !pixels[index + 3]) continue;
      const level = tone(index),
        shadow = 1 - level / 255;
      const falloff = Math.min(1, Math.hypot((left - 74) / 234, (top - 122) / 252));
      const exposure = 1.07 - 0.28 * falloff + 0.014 * Math.sin(top * 0.1 + left * 0.03);
      pixels[index] = pixels[index] * exposure + shadow * 5;
      pixels[index + 1] = pixels[index + 1] * exposure + shadow * 9;
      pixels[index + 2] = pixels[index + 2] * exposure + shadow * 13;
    }
  mark.putImageData(source, 0, 0);
  for (const [span, count, opacity] of [
    [10, 3900, 0.55],
    [5, 7800, 0.58],
    [2, 13600, 0.51],
  ]) {
    for (let dab = 0; dab < count; dab++) {
      const left = Math.floor(noise() * 288),
        top = Math.floor(noise() * 344),
        index = offset(left, top);
      if (layer && pixels[index + 3] < 140) {
        // A hidden dab consumes the same samples so an added badge cannot
        // change every brush mark on the coat.
        for (let n = 0; n < (span === 2 ? 5 : 11); n++) noise();
        continue;
      }
      const focus = Math.min(
        1,
        Math.max(0, (Math.hypot((left - 119) / 98, (top - 170) / 94) - 0.38) * 1.28),
      );
      const across = value(left + span, top) - value(left - span, top),
        rise = value(left, top + span) - value(left, top - span);
      const direction = Math.atan2(across, -rise) + (noise() - 0.5) * 0.69;
      const extent = span * (0.45 + noise() * 1.56) * (0.31 + focus * 0.59),
        width = extent * (0.18 + noise() * 0.29);
      const grain = (noise() - 0.5) * (span === 2 ? 24 : 36),
        cool = (noise() - 0.5) * 16;
      mark.fillStyle = `rgb(${pixels[index] + grain + cool} ${pixels[index + 1] + grain} ${pixels[index + 2] + grain - cool})`;
      mark.globalAlpha = opacity * (0.64 + focus * 0.36);
      mark.beginPath();
      mark.ellipse(left, top, extent, width, direction, 0, Math.PI * 2);
      mark.fill();
      if (span === 2) continue;
      mark.globalAlpha *= 0.62;
      for (let bristle = 0; bristle < 3; bristle++) {
        const shift = width * (noise() * 2.7 - 1.35);
        mark.beginPath();
        mark.ellipse(
          left + shift * Math.sin(direction),
          top - shift * Math.cos(direction),
          extent * (0.8 + noise() * 0.57),
          0.4,
          direction,
          0,
          Math.PI * 2,
        );
        mark.fill();
      }
    }
  }
  const painted = mark.getImageData(0, 0, 288, 344);
  for (let top = 0; top < 344; top++)
    for (let left = 0; left < 288; left++) {
      const index = offset(left, top);
      if (layer && !pixels[index + 3]) {
        painted.data[index + 3] *= 0.22;
        noise();
        continue;
      }
      const eye = Math.hypot((left - 115) / 76, (top - 152) / 26),
        lip = Math.hypot((left - 109) / 52, (top - 193) / 27);
      const detail = 0.1 + 0.39 * Math.max(0, 1 - Math.min(eye, lip) ** 2);
      const grit = (noise() - 0.5) * 7;
      for (let channel = 0; channel < 3; channel++)
        painted.data[index + channel] =
          pixels[index + channel] * detail + painted.data[index + channel] * (1 - detail) + grit;
    }
  mark.putImageData(painted, 0, 0);
  mark.globalAlpha = 1;
}

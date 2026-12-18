// Integrate a smooth speed ramp at either end of the crossing. The odometer
// is shared by the road, wheels and tread shoes, including after a Basin stop.
const roadLength = 2940;
function roadMotion(time, journeys) {
  const ramp = 0.2;
  const edge = Math.min(time, 1 - time);
  const u = Math.min(1, edge / ramp);
  const speed = u * u * (3 - 2 * u);
  const distance =
    (roadLength / (1 - ramp)) * (edge < ramp ? ramp * u ** 3 * (1 - u / 2) : edge - ramp / 2);
  const miles = time < 0.5 ? distance : roadLength - distance;
  const odometer = journeys * roadLength + miles;
  // Acceleration loads the rear bogies. The foredeck dips under braking,
  // then unloads over the last few metres before the gangway drops.
  const load = (time < 0.5 ? -1 : 1) * 16 * u * u * (1 - u) * (1 - u);
  const heave =
    0.86 * load * load + speed * (0.62 * Math.sin(odometer / 104) + 0.29 * Math.sin(odometer / 43));
  const pitch = 0.0026 * load + speed * 0.00084 * Math.sin(odometer / 132);
  return { miles, odometer, speed, heave, pitch };
}

const treadLength = 2 * 134 + 2 * Math.PI * 35;
function treadPose(along) {
  if (along < 134) return [along - 67, -35, 0];
  const curve = (along - 134) / 35;
  if (curve < Math.PI) return [67 + 35 * Math.sin(curve), -35 * Math.cos(curve), curve];
  const back = along - 134 - Math.PI * 35;
  if (back < 134) return [67 - back, 35, Math.PI];
  const angle = Math.PI + (back - 134) / 35;
  return [-67 + 35 * Math.sin(angle), -35 * Math.cos(angle), angle];
}

// The soil changes under the middle bogie halfway through the crossing.
const groundSpans = [-600, roadLength / 2 + 360];
function groundMix(x) {
  return Math.min(1, Math.max(0, (x - groundSpans[1]) / 560));
}
function countryCamera(miles) {
  const ramp = (distance) => {
    const t = Math.min(1, distance / 950);
    return t * t * (3 - 2 * t);
  };
  const focus = ramp(miles) * ramp(roadLength - miles);
  const zoom = 1 + focus * 0.62;
  const offset = focus * 452;
  const west = miles + 960 - offset - 960 / zoom;
  return { focus, zoom, offset, west, east: west + 1920 / zoom };
}
function outskirts(miles, west, east) {
  const ahead = Number(miles > roadLength / 2);
  const distance = ahead ? roadLength - miles : miles;
  const u = Math.min(1, Math.max(0, (distance - 44) / 174));
  // Keep the outside edge of the landing in frame until the hills take
  // over. At full width a few pixels of pan expose a hard vertical seam.
  const left = ahead ? Math.min(roadLength, west) : Math.max(0, east - 1920);
  return { ahead, left, opacity: 1 - u * u * (3 - 2 * u) };
}

// Workers can reach the pit a few ticks apart. A second hold can
// keep the skip aloft without restarting the first worker's stroke.
function pitStroke(crew, fraction) {
  let height = 0;
  for (const m of crew) {
    if (
      m.role !== 1 ||
      m.direction !== 1 ||
      !m.hold ||
      m.progress !== m.road.length ||
      m.work ||
      m.transfer ||
      m.rescue
    )
      continue;
    const age = 22 - m.hold + fraction;
    height = Math.max(height, Math.min(age / 10, (22 - age) / 9, 1));
  }
  return height * height * (3 - 2 * height);
}

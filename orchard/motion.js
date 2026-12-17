// Integrate a smooth speed ramp at either end of the crossing. The odometer
// is shared by the road, wheels and tread shoes, including after a Basin stop.
function roadMotion(time, journeys) {
  const ramp = 0.2;
  const edge = Math.min(time, 1 - time);
  const u = Math.min(1, edge / ramp);
  const speed = u * u * (3 - 2 * u);
  const distance =
    (3920 / (1 - ramp)) * (edge < ramp ? ramp * u ** 3 * (1 - u / 2) : edge - ramp / 2);
  const miles = time < 0.5 ? distance : 3920 - distance;
  const odometer = journeys * 3920 + miles;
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

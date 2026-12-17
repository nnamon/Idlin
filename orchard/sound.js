// Viewer only. A redraw can repeat a tick and a live frame can skip several.
let basinAudio,
  sounds,
  reportTick = -1,
  soundTick,
  soundField;
const lastCue = new Map();
function toggleSound() {
  if (basinAudio) {
    basinAudio.close();
    basinAudio = sounds = soundTick = undefined;
    lastCue.clear();
    return;
  }
  if (typeof AudioContext === "undefined") return;
  basinAudio = new AudioContext();
  basinAudio.resume();
  const rate = basinAudio.sampleRate;
  const reportBuffer = basinAudio.createBuffer(1, rate, rate);
  const samples = reportBuffer.getChannelData(0);
  let low = 0,
    seed = 74;
  for (let index = 0; index < rate; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1,
      time = index / rate;
    low += 0.08 * (noise - low);
    samples[index] =
      0.22 * noise * Math.exp(-95 * time) +
      low * 0.8 * Math.exp(-5 * time) +
      0.32 * Math.sin(303 * time + 14 * (1 - Math.exp(-48 * time))) * Math.exp(-15 * time);
    for (const delay of [0.135, 0.219]) {
      if (time > delay) samples[index] += 0.16 * samples[index - Math.floor(rate * delay)];
    }
  }

  // Leave room for the shield horn over a volley.
  for (let i = 0; i < samples.length; i++) samples[i] *= 0.25;

  function tone(seconds, sample) {
    const buffer = basinAudio.createBuffer(1, Math.ceil(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      data[i] = sample(t) * Math.min(1, t * 500, (seconds - t) * 30);
    }
    return buffer;
  }
  const ring = (hz, t) => Math.sin(2 * Math.PI * hz * t);
  const bell = (t) =>
    t <= 0 ? 0 : Math.min(1, t * 180) * Math.exp(-9 * t) * (ring(880, t) + 0.33 * ring(2230, t));
  sounds = {
    musket: reportBuffer,
    hit: tone(
      0.17,
      (t) => 0.1 * Math.exp(-32 * t) * (ring(148, t) + 0.4 * ring(633, t) + 0.26 * ring(1013, t)),
    ),
    drop: tone(0.65, (t) => 0.082 * (bell(t) + bell((t - 0.08) * 1.5))),
    horn: tone(
      1.2,
      (t) =>
        0.085 *
        Math.min(1, t * 10) *
        Math.exp(-2 * t) *
        (ring(147, t) + 0.55 * ring(294, t) + 0.34 * ring(441, t) + 0.5 * ring(220, t)),
    ),
  };
  reportTick = -1;
}
function playCue(name, interval) {
  const now = basinAudio.currentTime;
  if (now - lastCue.get(name) < interval) return;
  lastCue.set(name, now);
  const source = basinAudio.createBufferSource();
  source.buffer = sounds[name];
  source.connect(basinAudio.destination);
  source.start();
}
function musketReport(at) {
  if (basinAudio?.state !== "running" || document.hidden || at === reportTick) return;
  reportTick = at;
  playCue("musket", 0.45);
}
function voyageSound(world) {
  if (!basinAudio) return;
  const field = !!world.siege,
    tick = world.tick;
  const prev = soundTick;
  if (field === soundField && tick === prev) return;
  const reset = field !== soundField || prev === undefined || tick < prev || tick - prev > 5;
  soundField = field;
  soundTick = tick;
  if (reset) reportTick = -1;
  if (reset || document.hidden || basinAudio.state !== "running") return;
  if (field && prev < wardStart && tick >= wardStart) playCue("horn", 1.2);
  let hit = false,
    drop = false;
  function collect(target) {
    if (!target?.contacts) return;
    for (const event of target.contacts) {
      if (event.at <= prev || event.at > tick) continue;
      if (event.serial !== undefined) drop = true;
      else if (event.damage > 0) hit = true;
    }
  }
  for (const target of field ? world.sites : world.packs) collect(target);
  if (!field) collect(world.boar);
  if (drop) playCue("drop", 0.5);
  else if (hit) playCue("hit", 0.35);
}

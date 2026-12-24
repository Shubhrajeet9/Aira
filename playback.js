// Sound for songs ARIA plays itself (your files): equalizer, even loudness,
// crossfade and the choice of output. YouTube's player keeps its sound to
// itself, so its songs can only fade, through the player's volume.
import { get, set } from "idb-keyval";

const BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const canPickOutput = typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype;
export let ctx, analyser, filters = [];
let player, level, fade, tail, output = "", gains = [];

/** Must follow a click: browsers keep sound off until then. */
export function sound(engine) {
  if (!ctx) {
    player = engine;
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    // Song → its loudness → its fade → equalizer → speakers. The song that is
    // ending has a loudness and fade of its own and joins at the equalizer.
    [level, fade] = [ctx.createGain(), ctx.createGain()];
    ctx.createMediaElementSource(player.audio).connect(level).connect(fade);
    let node = fade;
    filters = BANDS.map((hz, i) => {
      const eq = ctx.createBiquadFilter();
      eq.type = "peaking";
      eq.frequency.value = hz;
      eq.gain.value = gains[i] || 0;
      node.connect(eq);
      return (node = eq);
    });
    node.connect(analyser);
    analyser.connect(ctx.destination);
    if (output) pickOutput(output).catch(() => {});
  }
  ctx.resume();
}
export function equalize(values) {
  gains = values;
  filters.forEach((f, i) => (f.gain.value = values[i] || 0));
}

// ---- output ----

export async function outputs(ask) {
  if (ask) { // browsers name the speakers only once the microphone is allowed
    const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    mic.getTracks().forEach((t) => t.stop());
  }
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === "audiooutput" && d.label && !["default", "communications", ""].includes(d.deviceId)).map((d) => ({ id: d.deviceId, name: d.label }));
}
export async function pickOutput(id) {
  output = id;
  if (ctx && ctx.sinkId !== id) await ctx.setSinkId(id);
}

// ---- even loudness ----

const TARGET = -14; // LUFS, about where streaming services play
let known, measuring = Promise.resolve();
const measured = async () => (known ??= (await get("loudness").catch(() => null)) || {});

/** How far to turn this file up or down, in dB. Worked out once, then remembered. */
export async function gainFor(song) {
  if (!song?.file || song.duration > 1200) return 0;
  const saved = await measured(), key = song.id + ":" + song.file.size;
  if (key in saved) return saved[key];
  // One at a time: a whole song is decoded in memory.
  return (measuring = measuring.catch(() => {}).then(async () => {
    if (key in saved) return saved[key];
    let gain = 0;
    try { gain = gainOf(await decode(song.file)); } catch { /* this file can't be measured: leave it as it is */ }
    saved[key] = gain;
    set("loudness", saved).catch(() => {});
    return gain;
  }));
}
async function decode(file) {
  const rate = 16000, data = await file.arrayBuffer();
  const heard = await new OfflineAudioContext(1, 1, rate).decodeAudioData(data);
  // Weighted like the ear hears it: less rumble, more treble (after ITU BS.1770).
  const room = new OfflineAudioContext(heard.numberOfChannels, heard.length, rate);
  const from = room.createBufferSource(), low = room.createBiquadFilter(), high = room.createBiquadFilter();
  low.type = "highpass"; low.frequency.value = 38; low.Q.value = -6;
  high.type = "highshelf"; high.frequency.value = 1500; high.gain.value = 4;
  from.buffer = heard;
  from.connect(low).connect(high).connect(room.destination);
  from.start();
  const channels = (b) => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
  let peak = 0;
  for (const c of channels(heard)) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > peak) peak = v; }
  return { rate, peak, channels: channels(await room.startRendering()) };
}
export function gainOf({ rate, peak, channels }) {
  const size = Math.round(rate * 0.4), loud = (power) => -0.691 + 10 * Math.log10(power), blocks = [];
  for (let at = 0; at + size <= channels[0].length; at += size) {
    let power = 0;
    for (const c of channels) { let sum = 0; for (let i = at; i < at + size; i++) sum += c[i] * c[i]; power += sum / size; }
    if (loud(power) > -70) blocks.push(power);
  }
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  if (!blocks.length || !peak) return 0;
  const gate = loud(mean(blocks)) - 10; // quiet passages don't count
  const loudness = loud(mean(blocks.filter((p) => loud(p) > gate)));
  // Never so far up that the loudest moment would distort.
  const up = Math.min(6, Math.max(0, -1 - 20 * Math.log10(peak)));
  return Math.round(Math.max(-12, Math.min(up, TARGET - loudness)) * 10) / 10;
}
export function setLevel(db) {
  if (level) level.gain.setTargetAtTime(10 ** (db / 20), ctx.currentTime, 0.15);
}

// ---- crossfade ----

const curve = (rising) => Float32Array.from({ length: 33 }, (_, i) => Math[rising ? "sin" : "cos"]((i / 32) * Math.PI / 2));
function ramp(node, rising, seconds) {
  node.gain.cancelScheduledValues(0);
  node.gain.setValueCurveAtTime(curve(rising), ctx.currentTime, seconds);
}
/** Get a second player ready with the song that is about to end. */
export function prepareTail() {
  if (!ctx || player.video || tail?.src === player.audio.src) return;
  if (!tail) {
    const audio = new Audio(), own = ctx.createGain(), fading = ctx.createGain();
    audio.crossOrigin = "anonymous";
    audio.preload = "auto";
    ctx.createMediaElementSource(audio).connect(own).connect(fading).connect(filters[0]);
    tail = { audio, own, fading };
    player.onstop = stopTail; // Pause means silence
  }
  tail.src = tail.audio.src = player.audio.src;
}
/** The ending song carries on in the second player, fading, so the main one is free. */
export async function handOver(seconds) {
  const { audio, own, fading } = tail, from = player.audio;
  audio.volume = from.volume;
  own.gain.value = level.gain.value;
  fading.gain.cancelScheduledValues(0);
  fading.gain.value = 0;
  audio.currentTime = from.currentTime + 0.06; // about how long starting takes
  await audio.play();
  ramp(fading, true, 0.04);
  ramp(fade, false, 0.04);
  await new Promise((done) => setTimeout(done, 45));
  ramp(fading, false, seconds);
  tail.timer = setTimeout(stopTail, seconds * 1000 + 50);
}
export function fadeIn(seconds) {
  if (fade) ramp(fade, true, seconds);
}
export function stopTail() {
  if (tail) { clearTimeout(tail.timer); tail.audio.pause(); }
  if (fade) { fade.gain.cancelScheduledValues(0); fade.gain.value = 1; }
}
export function tailVolume(value) {
  if (tail) tail.audio.volume = value;
}

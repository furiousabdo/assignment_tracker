// All sound in STUDIÉ is synthesised locally with Web Audio: no audio files,
// no network. If audio is unavailable the callers show that instead of
// pretending something is playing.

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** A soft two-note bell. */
export function playChime() {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + 0.02;
  [523.25, 783.99].forEach((freq, i) => {
    const t = t0 + i * 0.22;
    for (const [mult, level] of [[1, 0.16], [2.01, 0.05], [3.02, 0.02]]) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.frequency.value = freq * mult;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2 / mult);
      osc.connect(g).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 2.4);
    }
  });
}

export type Ambient = "rain" | "waves" | "brown" | "pink";
export const AMBIENTS: { value: Ambient; label: string }[] = [
  { value: "rain", label: "Soft rain" },
  { value: "waves", label: "Slow waves" },
  { value: "brown", label: "Brown noise" },
  { value: "pink", label: "Pink noise" },
];

function noise(ac: AudioContext, kind: "pink" | "brown") {
  const len = ac.sampleRate * 8;
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      } else {
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
      }
    }
    // Cross-fade the tail into the head so the loop has no audible seam.
    const fade = ac.sampleRate / 4;
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k;
    }
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.loopStart = 0.25;
  return src;
}

let playing: { out: GainNode; stop: () => void } | null = null;

export function stopAmbient() {
  if (!playing || !ctx) return;
  const p = playing;
  playing = null;
  p.out.gain.cancelScheduledValues(ctx.currentTime);
  p.out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  setTimeout(p.stop, 1200);
}

export function setAmbientVolume(v: number) {
  if (playing && ctx) playing.out.gain.setTargetAtTime(v, ctx.currentTime, 0.08);
}

/** Starts an ambient loop. Returns false if audio isn't available. */
export function startAmbient(kind: Ambient, volume: number): boolean {
  stopAmbient();
  const ac = audio();
  if (!ac) return false;
  const src = noise(ac, kind === "pink" || kind === "rain" ? "pink" : "brown");
  const out = ac.createGain();
  out.gain.value = 0;
  out.gain.setTargetAtTime(volume, ac.currentTime, 0.6);
  const nodes: AudioScheduledSourceNode[] = [src];
  let tail: AudioNode = src;
  if (kind === "rain") {
    const hp = ac.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 900;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 7500;
    tail = src.connect(hp).connect(lp);
  } else if (kind === "waves") {
    const swell = ac.createGain();
    swell.gain.value = 0.55;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.09;
    const depth = ac.createGain();
    depth.gain.value = 0.42;
    lfo.connect(depth).connect(swell.gain);
    lfo.start();
    nodes.push(lfo);
    tail = src.connect(swell);
  }
  tail.connect(out).connect(ac.destination);
  src.start();
  playing = {
    out,
    stop: () => {
      nodes.forEach((n) => n.stop());
      out.disconnect();
    },
  };
  return true;
}

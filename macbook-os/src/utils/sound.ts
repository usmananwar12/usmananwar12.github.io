/**
 * System sounds, synthesised with Web Audio. Nothing is sampled: every sound is
 * a few oscillators and filtered noise, shaped by envelopes that always start
 * and end at zero so nothing clicks.
 *
 *   voices ─▶ master gain (output volume) ─▶ limiter ─▶ speakers
 */

export type SoundName =
  | 'unlock'
  | 'lock'
  | 'click'
  | 'open'
  | 'close'
  | 'minimize'
  | 'restore'
  | 'boot'
  | 'notification'
  | 'trash'
  | 'error'
  /** The tick that answers a change of the output volume. */
  | 'volume';

/** Where a sound is being written: a context, the node to play into and the start time. */
interface Voice {
  ctx: BaseAudioContext;
  out: AudioNode;
  t: number;
}

interface Envelope {
  /** Seconds after the sound starts. */
  at?: number;
  /** Linear gain at the top of the attack. */
  peak: number;
  attack?: number;
  hold?: number;
  /** Seconds to fall 60 dB. */
  decay: number;
}

interface ToneSpec extends Envelope {
  type?: OscillatorType;
  freq: number;
  /** Glide to this frequency over `glide` seconds (default: the whole note). */
  to?: number;
  glide?: number;
  /** Cents. */
  detune?: number;
}

interface NoiseSpec extends Envelope {
  filter: BiquadFilterType;
  freq: number;
  to?: number;
  glide?: number;
  q?: number;
}

const SILENCE = 0.001;
/** A last linear ramp from -60 dB to true zero, so a voice never stops mid-wave. */
const TAIL = 0.016;

function length(e: Envelope) {
  return (e.attack ?? 0.004) + (e.hold ?? 0) + e.decay + TAIL;
}

function shape(gain: AudioParam, t: number, e: Envelope) {
  const attack = e.attack ?? 0.004;
  const hold = e.hold ?? 0;
  // Closed from the very first sample. A source starts on the frame its start time rounds to, while an
  // automation event lands on the frame after it: without this, one sample of full-scale noise slips through.
  gain.value = 0;
  gain.setValueAtTime(0, t);
  gain.linearRampToValueAtTime(e.peak, t + attack);
  if (hold > 0) gain.setValueAtTime(e.peak, t + attack + hold);
  gain.exponentialRampToValueAtTime(e.peak * SILENCE, t + attack + hold + e.decay);
  gain.linearRampToValueAtTime(0, t + attack + hold + e.decay + TAIL);
}

function tone(v: Voice, spec: ToneSpec) {
  const t = v.t + (spec.at ?? 0);
  const end = t + length(spec);
  const osc = v.ctx.createOscillator();
  const gain = v.ctx.createGain();
  osc.type = spec.type ?? 'sine';
  osc.frequency.setValueAtTime(spec.freq, t);
  if (spec.to) osc.frequency.exponentialRampToValueAtTime(spec.to, t + (spec.glide ?? length(spec)));
  if (spec.detune) osc.detune.setValueAtTime(spec.detune, t);
  shape(gain.gain, t, spec);
  osc.connect(gain).connect(v.out);
  osc.start(t);
  osc.stop(end + 0.01);
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext) {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

function noise(v: Voice, spec: NoiseSpec) {
  const t = v.t + (spec.at ?? 0);
  const end = t + length(spec);
  const source = v.ctx.createBufferSource();
  const filter = v.ctx.createBiquadFilter();
  const gain = v.ctx.createGain();
  source.buffer = noiseBuffer(v.ctx);
  source.loop = true;
  filter.type = spec.filter;
  filter.Q.setValueAtTime(spec.q ?? 0.9, t);
  filter.frequency.setValueAtTime(spec.freq, t);
  if (spec.to) filter.frequency.exponentialRampToValueAtTime(spec.to, t + (spec.glide ?? length(spec)));
  shape(gain.gain, t, spec);
  source.connect(filter).connect(gain).connect(v.out);
  // A random start point, so two sounds in a row never share the same grain.
  source.start(t, Math.random() * 0.9);
  source.stop(end + 0.01);
}

/** A small glass bell: a fundamental with two quieter, faster-dying partials. */
function bell(v: Voice, freq: number, at: number, peak: number, decay: number) {
  tone(v, { freq, at, peak, attack: 0.006, decay });
  tone(v, { freq: freq * 2.002, at, peak: peak * 0.2, attack: 0.004, decay: decay * 0.55 });
  tone(v, { freq: freq * 3.01, at, peak: peak * 0.06, attack: 0.003, decay: decay * 0.3 });
}

/** A damped wooden tick: the latch of a lock. */
function tick(v: Voice, freq: number, at: number, peak: number) {
  tone(v, { type: 'triangle', freq, to: freq * 0.68, glide: 0.035, at, peak, attack: 0.002, decay: 0.075 });
  noise(v, { filter: 'bandpass', freq: freq * 3.4, q: 2.2, at, peak: peak * 0.6, attack: 0.001, decay: 0.028 });
}

const RECIPES: Record<SoundName, (v: Voice) => void> = {
  click(v) {
    tone(v, { freq: 1500, to: 720, glide: 0.022, peak: 0.13, attack: 0.002, decay: 0.03 });
    noise(v, { filter: 'highpass', freq: 3200, peak: 0.046, attack: 0.001, decay: 0.012 });
  },

  // A window arriving: a soft rising bloom with a breath of air behind it.
  open(v) {
    tone(v, { freq: 330, to: 495, glide: 0.09, peak: 0.15, attack: 0.008, decay: 0.17 });
    tone(v, { freq: 660, to: 990, glide: 0.09, peak: 0.045, attack: 0.01, decay: 0.12 });
    noise(v, { filter: 'bandpass', freq: 1200, to: 3000, q: 0.8, peak: 0.036, attack: 0.02, decay: 0.12 });
  },

  // The same gesture falling away, quieter.
  close(v) {
    tone(v, { freq: 440, to: 294, glide: 0.08, peak: 0.14, attack: 0.006, decay: 0.13 });
    noise(v, { filter: 'bandpass', freq: 2400, to: 900, q: 0.8, peak: 0.032, attack: 0.012, decay: 0.1 });
  },

  // Air being drawn down into the Dock.
  minimize(v) {
    noise(v, { filter: 'bandpass', freq: 2600, to: 420, glide: 0.34, q: 1.4, peak: 0.17, attack: 0.05, hold: 0.04, decay: 0.26 });
    tone(v, { freq: 620, to: 190, glide: 0.32, peak: 0.045, attack: 0.04, decay: 0.28 });
  },

  restore(v) {
    noise(v, { filter: 'bandpass', freq: 480, to: 2400, glide: 0.26, q: 1.4, peak: 0.34, attack: 0.04, hold: 0.03, decay: 0.22 });
    tone(v, { freq: 220, to: 560, glide: 0.24, peak: 0.06, attack: 0.03, decay: 0.22 });
  },

  lock(v) {
    tick(v, 520, 0, 0.17);
    tick(v, 390, 0.085, 0.21);
  },

  // The latch releasing, then a quiet glass note as the desktop arrives.
  unlock(v) {
    tick(v, 440, 0, 0.12);
    tick(v, 620, 0.07, 0.13);
    bell(v, 880, 0.075, 0.06, 0.42);
  },

  // Two gentle notes, a fourth apart.
  notification(v) {
    bell(v, 783.99, 0, 0.1, 0.5);
    bell(v, 1046.5, 0.13, 0.094, 0.85);
  },

  // Paper being crumpled: a handful of bright grains over a dull body, and the thud of it landing.
  trash(v) {
    noise(v, { filter: 'lowpass', freq: 1400, peak: 0.2, attack: 0.012, decay: 0.3 });
    tone(v, { freq: 190, to: 95, glide: 0.08, peak: 0.07, attack: 0.004, decay: 0.09 });
    let at = 0.004;
    for (let i = 0; i < 11; i++) {
      noise(v, {
        filter: 'bandpass',
        freq: 900 + Math.random() * 2100,
        q: 1.5 + Math.random() * 2.5,
        at,
        peak: 0.2 + Math.random() * 0.18,
        attack: 0.002,
        decay: 0.02 + Math.random() * 0.04,
      });
      at += 0.012 + Math.random() * 0.044;
    }
  },

  // A soft knuckle on wood.
  error(v) {
    tone(v, { freq: 196, to: 147, glide: 0.08, peak: 0.085, attack: 0.004, decay: 0.17 });
    tone(v, { freq: 392, to: 294, glide: 0.07, peak: 0.12, attack: 0.003, decay: 0.15 });
    tone(v, { freq: 588, to: 441, glide: 0.06, peak: 0.065, attack: 0.003, decay: 0.1 });
    noise(v, { filter: 'lowpass', freq: 1100, peak: 0.07, attack: 0.002, decay: 0.05 });
  },

  // Start-up: an open A-flat chord with an added ninth, warm at first and darkening as it rings.
  boot(v) {
    const filter = v.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(0.5, v.t);
    filter.frequency.setValueAtTime(2600, v.t);
    filter.frequency.exponentialRampToValueAtTime(640, v.t + 1.8);
    filter.connect(v.out);
    const warm: Voice = { ...v, out: filter };
    const chord: [freq: number, peak: number][] = [
      [103.83, 0.078],
      [155.56, 0.058],
      [207.65, 0.064],
      [261.63, 0.06],
      [311.13, 0.056],
      [415.3, 0.044],
      [466.16, 0.036],
      [622.25, 0.024],
    ];
    chord.forEach(([freq, peak], i) => {
      const at = i * 0.006;
      tone(warm, { type: 'triangle', freq, detune: -4, at, peak, attack: 0.03, hold: 0.3, decay: 1.5 });
      tone(warm, { freq, detune: 5, at, peak: peak * 0.8, attack: 0.045, hold: 0.3, decay: 1.7 });
    });
    noise(warm, { filter: 'bandpass', freq: 1800, q: 0.6, peak: 0.012, attack: 0.02, decay: 0.5 });
  },

  volume(v) {
    tone(v, { freq: 880, to: 660, glide: 0.04, peak: 0.13, attack: 0.003, decay: 0.06 });
  },
};

/**
 * Write one sound into any audio graph, starting at `at` (context time).
 * `playSound` uses it for the speakers; it also works with an OfflineAudioContext.
 */
export function scheduleSound(ctx: BaseAudioContext, out: AudioNode, type: SoundName, at: number) {
  RECIPES[type]({ ctx, out, t: at });
}

// ── Output ──────────────────────────────────────────────────────────────────

let audio: { ctx: AudioContext; master: GainNode } | null = null;
let gestureSeen = false;
/** Context time before which an earlier sound may still be audible. */
let ringingUntil = 0;
const LONGEST_SOUND = 2.2;
const lastPlayed: Partial<Record<SoundName, number>> = {};

/** Browsers keep audio locked until the visitor has interacted with the page. */
function audioUnlocked() {
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : gestureSeen;
}

/**
 * A DynamicsCompressorNode adds a fixed make-up gain that depends only on its settings:
 * +2.8 dB for the limiter below. The master gain takes it back out, so a recipe's
 * `peak` is the level that reaches the speakers at full volume.
 */
const LIMITER_MAKEUP_TRIM = 10 ** (-2.81 / 20);

/** Loudness is roughly logarithmic, so the slider is squared: half way sounds half as loud. */
function masterGain(volume: number) {
  const v = Math.max(0, Math.min(100, volume)) / 100;
  return v * v * LIMITER_MAKEUP_TRIM;
}

/**
 * Build the output chain on any context and return the node to play into:
 *   master gain (output volume) ─▶ limiter ─▶ destination
 * The limiter only works when many sounds pile up; a single sound passes under it.
 */
export function createOutput(ctx: BaseAudioContext, volume = 0): GainNode {
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 9;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.14;
  master.gain.value = masterGain(volume);
  master.connect(limiter).connect(ctx.destination);
  return master;
}

function output() {
  if (audio) return audio;
  // Creating a context before a gesture only earns a console warning and a context stuck in "suspended".
  if (typeof window === 'undefined' || !audioUnlocked()) return null;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  const ctx = new Ctor({ latencyHint: 'interactive' });
  audio = { ctx, master: createOutput(ctx) };
  return audio;
}

if (typeof window !== 'undefined') {
  // Open the audio device on the first gesture, so the first sound does not arrive late.
  const warmUp = () => {
    gestureSeen = true;
    window.removeEventListener('pointerdown', warmUp, true);
    window.removeEventListener('keydown', warmUp, true);
    const open = () => {
      try {
        output()?.ctx.resume().catch(() => undefined);
      } catch {
        /* no audio device: stay silent */
      }
    };
    // Opening the device blocks the main thread for tens of milliseconds. Let the frame that
    // answers this gesture (usually the unlock) reach the screen first, then pay for it.
    requestAnimationFrame(() => window.setTimeout(open, 0));
  };
  window.addEventListener('pointerdown', warmUp, true);
  window.addEventListener('keydown', warmUp, true);
}

export function playSound(type: SoundName, enabled: boolean, volume = 60) {
  if (!enabled || volume <= 0) return;
  try {
    const out = output();
    if (!out) return;
    const { ctx, master } = out;

    // The same sound twice in one breath (closing every window at once) is one sound.
    const asked = performance.now();
    if (asked - (lastPlayed[type] ?? -Infinity) < 40) return;
    lastPlayed[type] = asked;

    const start = () => {
      const now = ctx.currentTime;
      // Into silence the volume can jump; under a sound that is still ringing it has to glide.
      if (now >= ringingUntil) master.gain.setValueAtTime(masterGain(volume), now);
      else master.gain.setTargetAtTime(masterGain(volume), now, 0.012);
      ringingUntil = now + LONGEST_SOUND;
      scheduleSound(ctx, master, type, now + 0.004);
    };

    if (ctx.state === 'running') start();
    else {
      // A sound that could not start within a moment is dropped, never played late.
      ctx.resume().then(
        () => {
          if (ctx.state === 'running' && performance.now() - asked < 250) start();
        },
        () => undefined,
      );
    }
  } catch {
    /* audio is decoration: never let it break the OS */
  }
}

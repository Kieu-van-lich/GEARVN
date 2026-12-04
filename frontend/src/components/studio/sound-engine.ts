export type SwitchSoundProfile = "thock" | "clack" | "creamy" | "silent";

interface SoundPreset {
  bodyFreq: number;
  clickFreq: number;
  clickGain: number;
  bodyGain: number;
  decay: number;
}

const SOUND_PRESETS: Record<SwitchSoundProfile, SoundPreset> = {
  thock: { bodyFreq: 135, clickFreq: 950, clickGain: 0.16, bodyGain: 0.42, decay: 0.085 },
  clack: { bodyFreq: 310, clickFreq: 2400, clickGain: 0.28, bodyGain: 0.24, decay: 0.055 },
  creamy: { bodyFreq: 210, clickFreq: 1450, clickGain: 0.2, bodyGain: 0.34, decay: 0.072 },
  silent: { bodyFreq: 115, clickFreq: 520, clickGain: 0.05, bodyGain: 0.14, decay: 0.045 },
};

let sharedAudioCtx: AudioContext | null = null;
const pendingTimeouts = new Set<ReturnType<typeof setTimeout>>();

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Resolves switch + plate sound cues into one of the four synthesizer profiles.
 */
export function normalizeSoundProfile(raw?: string | null, plateProfile?: string | null): SwitchSoundProfile {
  const value = (raw || "").trim().toLowerCase();
  if (value === "thock" || value === "clack" || value === "creamy" || value === "silent") {
    return value;
  }
  if (plateProfile === "clack") return "clack";
  if (plateProfile === "thock") return "thock";
  return "thock";
}

/**
 * Synthesizes a mechanical switch keystroke via Web Audio API with subtle per-hit pitch variance.
 */
export function playSwitchSound(profile: string = "thock"): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const key = normalizeSoundProfile(profile);
    const cfg = SOUND_PRESETS[key];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(cfg.bodyFreq * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(52, now + cfg.decay);

    oscGain.gain.setValueAtTime(cfg.bodyGain, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + cfg.decay);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + cfg.decay + 0.01);

    const bufSize = Math.max(1, Math.floor(ctx.sampleRate * 0.032));
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = cfg.clickFreq * (0.96 + Math.random() * 0.08);
    filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(cfg.clickGain, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
  } catch {
    // Ignore autoplay/browser audio policy restrictions gracefully
  }
}

/**
 * Plays a short 4-key cadence to preview switch & plate acoustics.
 */
export function playSwitchCadence(profile: string = "thock"): void {
  const offsetsMs = [0, 95, 185, 290];
  offsetsMs.forEach((delay) => {
    if (delay === 0) {
      playSwitchSound(profile);
      return;
    }
    const id = setTimeout(() => {
      pendingTimeouts.delete(id);
      playSwitchSound(profile);
    }, delay);
    pendingTimeouts.add(id);
  });
}

export function disposeSoundEngine(): void {
  pendingTimeouts.forEach((id) => clearTimeout(id));
  pendingTimeouts.clear();
  if (sharedAudioCtx && sharedAudioCtx.state !== "closed") {
    void sharedAudioCtx.close().catch(() => {});
  }
  sharedAudioCtx = null;
}

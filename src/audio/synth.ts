/** Every sound in the game is synthesised here with the Web Audio API. No audio files exist. */
export type Sfx =
  | 'card_hover' | 'card_draw' | 'hit_physical' | 'hit_fire' | 'hit_cold' | 'freeze' | 'hit_lightning' | 'hit_chaos' | 'block'
  | 'socket_click' | 'orb_craft' | 'vaal_corrupt' | 'victory_fanfare' | 'defeat_toll' | 'ui_click' | 'gold';
export interface AudioSettings { masterVolume: number; sfxVolume: number; ambientVolume: number; muted: boolean }
export const AUDIO_KEY = 'wraeclast_spire_audio_v1';
const DEFAULTS: AudioSettings = { masterVolume: 0.7, sfxVolume: 0.8, ambientVolume: 0.35, muted: false };

function loadSettings(): AudioSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(AUDIO_KEY) ?? '{}') as Partial<AudioSettings>;
    const vol = (v: unknown, d: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
    return { masterVolume: vol(raw.masterVolume, DEFAULTS.masterVolume), sfxVolume: vol(raw.sfxVolume, DEFAULTS.sfxVolume), ambientVolume: vol(raw.ambientVolume, DEFAULTS.ambientVolume), muted: raw.muted === true };
  } catch {
    return { ...DEFAULTS };
  }
}

interface Env { attack?: number; peak: number; decay: number; at?: number }
/** Act roots: D minor cavern, C Phrygian forge, A minor sanctum. [root Hz, colour Hz, filter Hz, wind] */
const DRONES: Record<1 | 2 | 3, readonly [number, number, number, number]> = { 1: [73.42, 87.31, 420, 0.05], 2: [65.41, 69.3, 300, 0.09], 3: [55, 82.41, 620, 0.035] };

class Synth {
  settings: AudioSettings = loadSettings();
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private ambient!: GainNode;
  private noise!: AudioBuffer;
  private drone: { act: 1 | 2 | 3; stop: () => void } | null = null;
  private wantedAct: 1 | 2 | 3 | null = null;
  private lastPlayed = new Map<Sfx, number>();

  /** Browsers only allow sound after a user gesture, so nothing is created before one. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    this.master.connect(limiter).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.ambient = ctx.createGain();
    this.sfx.connect(this.master);
    this.ambient.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    if (this.wantedAct) this.setAmbient(this.wantedAct);
  }
  get unlocked(): boolean { return this.ctx !== null; }

  update(patch: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem(AUDIO_KEY, JSON.stringify(this.settings));
    } catch { /* storage can be full or blocked; the sliders still work for this visit */ }
    this.applyVolumes();
  }
  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.masterVolume, t, 0.03);
    this.sfx.gain.setTargetAtTime(this.settings.sfxVolume, t, 0.03);
    this.ambient.gain.setTargetAtTime(this.settings.ambientVolume, t, 0.1);
  }

  /* ---- building blocks ---- */
  private env(ctx: AudioContext, e: Env): { node: GainNode; start: number; end: number } {
    const start = ctx.currentTime + (e.at ?? 0);
    const attack = e.attack ?? 0.003;
    const node = ctx.createGain();
    node.gain.setValueAtTime(0.0001, start);
    node.gain.exponentialRampToValueAtTime(e.peak, start + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, start + attack + e.decay);
    node.connect(this.sfx);
    return { node, start, end: start + attack + e.decay + 0.02 };
  }
  private tone(type: OscillatorType, from: number, to: number, e: Env, filter?: BiquadFilterNode, detune = 0): void {
    const ctx = this.ctx!;
    const { node, start, end } = this.env(ctx, e);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), end - 0.02);
    if (filter) osc.connect(filter).connect(node);
    else osc.connect(node);
    osc.start(start);
    osc.stop(end);
  }
  private filter(type: BiquadFilterType, points: readonly (readonly [number, number])[], q = 1, at = 0): BiquadFilterNode {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(points[0][1], ctx.currentTime + at);
    for (const [t, hz] of points.slice(1)) f.frequency.exponentialRampToValueAtTime(hz, ctx.currentTime + at + t);
    return f;
  }
  private hiss(e: Env, filter: BiquadFilterNode, reverse = false): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    if (reverse) { // swells up, then cuts
      const start = ctx.currentTime + (e.at ?? 0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(e.peak, start + e.decay);
      g.gain.linearRampToValueAtTime(0, start + e.decay + 0.04);
      src.connect(filter).connect(g).connect(this.sfx);
      src.start(start);
      src.stop(start + e.decay + 0.06);
      return;
    }
    const { node, start, end } = this.env(ctx, e);
    src.connect(filter).connect(node);
    src.start(start, Math.random());
    src.stop(end);
  }
  private brass(freqs: readonly number[], at: number, decay: number, peak: number): void {
    for (const f of freqs) for (const d of [-7, 7]) this.tone('sawtooth', f, f, { at, attack: 0.05, peak: peak / freqs.length, decay }, this.filter('lowpass', [[0, 260], [0.12, 1500], [decay, 340]], 1.2, at), d);
  }

  /* ---- recipes ---- */
  play(name: Sfx): void {
    if (!this.ctx || this.settings.muted) return;
    // The same sound within 25ms only adds loudness, so it is skipped.
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -1) < 0.025) return;
    this.lastPlayed.set(name, now);
    switch (name) {
      case 'card_hover': this.hiss({ peak: 0.1, decay: 0.035 }, this.filter('bandpass', [[0, 1800], [0.035, 600]], 1.6)); break;
      case 'card_draw': this.hiss({ peak: 0.22, decay: 0.05 }, this.filter('bandpass', [[0, 1800], [0.05, 600]], 1.2)); break;
      case 'hit_physical':
        this.tone('sine', 130, 36, { peak: 0.8, decay: 0.18 });
        this.hiss({ peak: 0.45, decay: 0.04 }, this.filter('lowpass', [[0, 1400], [0.04, 500]]));
        break;
      case 'hit_fire':
        this.hiss({ attack: 0.05, peak: 0.55, decay: 0.21 }, this.filter('lowpass', [[0, 400], [0.09, 1200], [0.26, 200]], 1.5));
        this.tone('sine', 82, 34, { peak: 0.55, decay: 0.2 });
        break;
      case 'hit_cold': case 'freeze':
        [2600, 3400, 4500].forEach((f, i) => this.tone('triangle', f, f * 0.985, { at: i * 0.028, peak: name === 'freeze' ? 0.24 : 0.15, decay: 0.14 }, this.filter('bandpass', [[0, f]], 14, i * 0.028)));
        if (name === 'freeze') this.hiss({ peak: 0.2, decay: 0.2 }, this.filter('highpass', [[0, 5200]]));
        break;
      case 'hit_lightning': {
        const ctx = this.ctx;
        const { node, start, end } = this.env(ctx, { peak: 0.32, decay: 0.16 });
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 210;
        const gate = ctx.createGain();
        gate.gain.value = 0.5;
        const lfo = ctx.createOscillator();
        lfo.type = 'square';
        lfo.frequency.value = 60;
        const depth = ctx.createGain();
        depth.gain.value = 0.5;
        lfo.connect(depth).connect(gate.gain);
        osc.connect(gate).connect(node);
        for (const o of [osc, lfo]) { o.start(start); o.stop(end); }
        this.hiss({ peak: 0.3, decay: 0.16 }, this.filter('highpass', [[0, 3200]]));
        break;
      }
      case 'hit_chaos':
        this.tone('sine', 185, 92, { peak: 0.45, decay: 0.24 });
        this.tone('triangle', 191, 88, { peak: 0.35, decay: 0.24 });
        break;
      case 'block':
        this.tone('triangle', 420, 300, { peak: 0.24, decay: 0.09 });
        this.hiss({ peak: 0.16, decay: 0.05 }, this.filter('bandpass', [[0, 2400], [0.05, 1500]], 3));
        break;
      case 'socket_click': for (const f of [880, 1320]) this.tone('sine', f, f, { peak: 0.24, decay: 0.065 }); break;
      case 'orb_craft': [523, 659, 784].forEach((f, i) => { this.tone('sine', f, f, { at: i * 0.09, peak: 0.28, decay: 0.42 }); this.tone('sine', f * 2.76, f * 2.76, { at: i * 0.09, peak: 0.06, decay: 0.2 }); }); break;
      case 'vaal_corrupt':
        for (const f of [65, 92]) this.tone('sawtooth', f, f * 0.96, { attack: 0.25, peak: 0.42, decay: 0.95 }, this.filter('lowpass', [[0, 200], [0.4, 720], [1.2, 120]], 4));
        this.hiss({ peak: 0.4, decay: 0.5 }, this.filter('bandpass', [[0, 300], [0.5, 2600]], 2), true);
        break;
      case 'victory_fanfare':
        this.brass([146.8, 220, 293.7], 0, 0.5, 0.6);
        this.brass([174.6, 261.6, 349.2], 0.42, 0.5, 0.6);
        this.brass([196, 293.7, 392], 0.84, 0.5, 0.65);
        this.brass([146.8, 293.7, 440, 587.3], 1.26, 1.9, 0.85);
        break;
      case 'defeat_toll':
        this.brass([110, 130.8, 164.8], 0, 1.3, 0.55);
        this.brass([82.4, 98, 123.5], 1.1, 2.2, 0.6);
        for (const at of [0, 1.1]) this.tone('sine', 98, 96, { at, peak: 0.5, decay: 1.8 });
        break;
      case 'ui_click': this.tone('triangle', 520, 380, { peak: 0.12, decay: 0.045 }); break;
      case 'gold': [1560, 2090].forEach((f, i) => this.tone('sine', f, f, { at: i * 0.05, peak: 0.13, decay: 0.12 })); break;
    }
  }

  /** Two detuned oscillators through a slowly breathing filter, plus wind. */
  setAmbient(act: 1 | 2 | 3 | null): void {
    this.wantedAct = act;
    if (!this.ctx || this.drone?.act === act) return;
    this.drone?.stop();
    this.drone = null;
    if (act === null) return;
    const ctx = this.ctx;
    const [root, colour, cutoff, wind] = DRONES[act];
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 3);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 3;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const depth = ctx.createGain();
    depth.gain.value = cutoff * 0.45;
    lfo.connect(depth).connect(filter.frequency);
    const oscs = [[root, -6], [colour, 6]].map(([hz, detune]) => {
      const o = ctx.createOscillator();
      o.type = act === 2 ? 'sawtooth' : 'triangle';
      o.frequency.value = hz;
      o.detune.value = detune;
      o.connect(filter);
      return o;
    });
    const air = ctx.createBufferSource();
    air.buffer = this.noise;
    air.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 520;
    const airGain = ctx.createGain();
    airGain.gain.value = wind;
    air.connect(airFilter).connect(airGain).connect(out);
    filter.connect(out).connect(this.ambient);
    const sources = [...oscs, lfo, air];
    for (const s of sources) s.start();
    this.drone = {
      act,
      stop: () => {
        out.gain.cancelScheduledValues(ctx.currentTime);
        out.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
        for (const s of sources) s.stop(ctx.currentTime + 2.5);
      },
    };
  }
}
export const synth = new Synth();

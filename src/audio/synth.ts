export interface ToneOptions {
  type?: OscillatorType;
  from: number;
  /** Pitch to slide to; defaults to `from`. */
  to?: number;
  duration: number;
  gain?: number;
  /** Delay before the note starts, in seconds. */
  delay?: number;
  /** Absolute start time (used by the music scheduler). */
  at?: number;
}

export interface NoiseOptions {
  duration: number;
  gain?: number;
  /** Low-pass sweep start and end frequencies. */
  from: number;
  to: number;
  filter?: BiquadFilterType;
  delay?: number;
  at?: number;
}

/** Minimal WebAudio synthesizer. Every sound in the game is generated here. */
export class Synth {
  context: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private levels = { volume: 0.7, sound: true, music: true };

  /** Creates or resumes the audio context. Must be called from a user gesture. */
  unlock(): void {
    if (!this.context) {
      if (typeof AudioContext === 'undefined') return;
      const context = new AudioContext();
      const master = context.createGain();
      const compressor = context.createDynamicsCompressor();
      master.connect(compressor).connect(context.destination);
      this.context = context;
      this.master = master;
      this.sfxBus = context.createGain();
      this.musicBus = context.createGain();
      this.sfxBus.connect(master);
      this.musicBus.connect(master);
      this.noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.applyLevels();
    }
    // iOS also reports "interrupted" after calls or app switches.
    const { state } = this.context;
    if (state !== 'running' && state !== 'closed' && !document.hidden) void this.context.resume();
  }

  suspend(): void {
    if (this.context?.state === 'running') void this.context.suspend();
  }

  configure(levels: { volume: number; sound: boolean; music: boolean }): void {
    this.levels = { ...levels };
    this.applyLevels();
  }

  tone(options: ToneOptions, music = false): void {
    const { context } = this;
    const bus = music ? this.musicBus : this.sfxBus;
    if (!context || !bus || context.state !== 'running') return;
    const { type = 'square', from, to = from, duration, gain = 0.2, delay = 0 } = options;
    const start = options.at ?? context.currentTime + delay;

    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    const envelope = this.envelope(context, gain, start, duration);
    oscillator.connect(envelope).connect(bus);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  noise(options: NoiseOptions, music = false): void {
    const { context, noiseBuffer } = this;
    const bus = music ? this.musicBus : this.sfxBus;
    if (!context || !bus || !noiseBuffer || context.state !== 'running') return;
    const { duration, gain = 0.3, from, to, filter = 'lowpass', delay = 0 } = options;
    const start = options.at ?? context.currentTime + delay;

    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const biquad = context.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.setValueAtTime(from, start);
    biquad.frequency.exponentialRampToValueAtTime(to, start + duration);
    const envelope = this.envelope(context, gain, start, duration);
    source.connect(biquad).connect(envelope).connect(bus);
    source.start(start, Math.random() * 0.5);
    source.stop(start + duration + 0.02);
  }

  private envelope(context: AudioContext, gain: number, start: number, duration: number): GainNode {
    const node = context.createGain();
    node.gain.setValueAtTime(0.0001, start);
    node.gain.exponentialRampToValueAtTime(gain, start + 0.005);
    node.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    return node;
  }

  private applyLevels(): void {
    const { context, master, sfxBus, musicBus } = this;
    if (!context || !master || !sfxBus || !musicBus) return;
    master.gain.value = this.levels.volume;
    sfxBus.gain.value = this.levels.sound ? 1 : 0;
    musicBus.gain.value = this.levels.music ? 0.55 : 0;
  }
}

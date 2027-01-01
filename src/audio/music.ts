import type { Synth } from './synth';

export type Track = 'title' | 'game' | 'warp' | 'boss';

interface Song {
  readonly bpm: number;
  /** Root note of each bar, as MIDI numbers. */
  readonly chords: readonly (readonly [number, number, number])[];
  /** Semitone pattern of the lead, -1 is a rest; one entry per 16th note. */
  readonly lead: readonly number[];
  readonly drums: boolean;
}

const AM: [number, number, number] = [45, 48, 52];
const F: [number, number, number] = [41, 45, 48];
const C: [number, number, number] = [48, 52, 55];
const G: [number, number, number] = [43, 47, 50];
const E: [number, number, number] = [40, 44, 47];
const DM: [number, number, number] = [38, 41, 45];

// Original compositions. Lead values index chord tones across octaves.
const SONGS: Record<Track, Song> = {
  title: {
    bpm: 112,
    chords: [AM, F, C, G],
    lead: [0, -1, 2, -1, 3, -1, 2, 4, -1, 3, -1, 2, 1, -1, 2, -1],
    drums: true,
  },
  game: {
    bpm: 132,
    chords: [AM, AM, F, G, AM, C, DM, E],
    lead: [-1, -1, -1, -1, 3, -1, -1, 4, -1, -1, 3, -1, -1, -1, 2, -1],
    drums: true,
  },
  warp: {
    bpm: 150,
    chords: [AM, C, DM, E],
    lead: [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 2, 4],
    drums: true,
  },
  boss: {
    bpm: 144,
    chords: [E, F, E, DM],
    lead: [3, -1, 3, -1, -1, 3, -1, -1, 4, -1, 3, -1, 2, -1, 1, -1],
    drums: true,
  },
};

const frequency = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
const LOOKAHEAD = 0.15;

/** Step sequencer that schedules notes slightly ahead of the audio clock. */
export class Music {
  private track: Track | null = null;
  private step = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly synth: Synth) {}

  play(track: Track): void {
    if (this.track === track) return;
    this.track = track;
    this.step = 0;
    this.nextTime = 0;
    this.timer ??= setInterval(() => {
      this.schedule();
    }, 40);
  }

  stop(): void {
    this.track = null;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const { context } = this.synth;
    if (!this.track || context?.state !== 'running') return;
    const song = SONGS[this.track];
    const length = 60 / song.bpm / 4;
    if (this.nextTime < context.currentTime) this.nextTime = context.currentTime + 0.05;
    while (this.nextTime < context.currentTime + LOOKAHEAD) {
      this.playStep(song, this.step, this.nextTime, length);
      this.step++;
      this.nextTime += length;
    }
  }

  private playStep(song: Song, step: number, at: number, length: number): void {
    const inBar = step % 16;
    const chord = song.chords[Math.floor(step / 16) % song.chords.length]!;
    const [root] = chord;

    if (inBar % 2 === 0) {
      const bass = root - 12 + (inBar % 4 === 2 ? 12 : 0);
      this.synth.tone(
        { type: 'triangle', from: frequency(bass), duration: length * 1.8, gain: 0.22, at },
        true,
      );
    }
    const arp = chord[step % 3]! + 12;
    this.synth.tone({ from: frequency(arp), duration: length * 0.7, gain: 0.025, at }, true);

    const note = song.lead[inBar]!;
    if (note >= 0) {
      const pitch = chord[note % 3]! + 24 + Math.floor(note / 3) * 12;
      this.synth.tone({ from: frequency(pitch), duration: length * 1.6, gain: 0.05, at }, true);
    }

    if (!song.drums) return;
    if (inBar % 8 === 0) {
      this.synth.tone({ type: 'sine', from: 140, to: 40, duration: 0.14, gain: 0.35, at }, true);
    }
    if (inBar % 8 === 4) {
      this.synth.noise({ from: 2600, to: 900, duration: 0.12, gain: 0.14, at }, true);
    }
    if (inBar % 2 === 1) {
      this.synth.noise(
        { from: 9000, to: 7000, duration: 0.03, gain: 0.05, filter: 'highpass', at },
        true,
      );
    }
  }
}

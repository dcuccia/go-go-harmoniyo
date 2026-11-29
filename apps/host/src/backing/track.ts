// One backing track for one play-through: generated events + count-in, wrapped as Session
// `extraEvents` so they are scheduled on the AudioContext clock with the chart (one timeline:
// no drift between backing, bells, highways and judging).
import type { BellNote } from '@gogoharmoniyo/core/team-chart';
import { exclusionsFrom, generateBacking, resolveStyle, scaleEvents, type BackingEvent, type StylePreset } from './patterns';
import { phrases, type Phrase } from './phrases';
import type { PreviewEvent } from './preview-score';
import { BackingSynth } from './synth';
import { backingTimeline, countIn, type Click, type HarmonyChart, type Timeline } from './timeline';

/** What the track needs from the audio engine (S4 AudioEngine, or a stub over an OfflineAudioContext). */
export interface Mixer {
  readonly ctx: BaseAudioContext;
  connect(node: AudioNode, reverb?: number): () => void;
}

export interface BackingSettings {
  /** Backing groove on/off. */
  enabled: boolean;
  /** 0..1 (lobby slider / 100). */
  volume: number;
  /** Count-in clicks before the song. */
  countIn: boolean;
}

export const DEFAULT_BACKING: BackingSettings = { enabled: true, volume: 0.5, countIn: true };
export const MIN_LEAD_IN = 3;
const CLICK_LEVEL = 0.55;
const REVERB = 0.10;

export interface TrackOptions {
  /**
   * Practice speed (1 = as written, 0.75 = slower). Use it when the song timeline handed to the
   * Session is the chart's timeline stretched by 1/speed: backing events, their lengths and the
   * count-in are stretched the same way. Leave it at 1 if the chart passed in is already scaled.
   */
  speed?: number;
  preview?: TrackPreview;
}

export interface TrackPreview {
  events: PreviewEvent[];
  playHarp(event: PreviewEvent, when: number, output: AudioNode): void;
}

export interface ScheduledEvent {
  time: number;
  play: (when: number) => void;
}

export class BackingTrack {
  readonly timeline: Timeline | null;
  readonly style: StylePreset | null;
  readonly events: BackingEvent[];
  readonly clicks: Click[];
  /** Seconds from start() to song time 0: room for the count-in. */
  readonly leadIn: number;
  /** 4-bar phrases in song seconds (after speed scaling): fills here, perfect-phrase SFX in main.ts. */
  readonly phrases: Phrase[];
  readonly speed: number;
  readonly preview: TrackPreview | undefined;
  private synth: BackingSynth | null = null;
  private disconnect: (() => void) | null = null;

  constructor(
    private readonly mixer: Mixer,
    chart: HarmonyChart,
    bellNotes: BellNote[],
    readonly settings: BackingSettings,
    opts: TrackOptions = {},
  ) {
    const speed = opts.speed && opts.speed > 0 ? opts.speed : 1;
    this.speed = speed;
    this.timeline = backingTimeline(chart);
    this.style = this.timeline ? resolveStyle(this.timeline) : null;
    this.preview = opts.preview && (speed === 1 ? opts.preview : {
      ...opts.preview,
      events: opts.preview.events.map((e) => ({ ...e, time: e.time / speed, dur: e.dur / speed })),
    });
    // Bell notes are on the written timeline: generate there, then scale.
    this.events = !this.preview && this.timeline && settings.enabled && settings.volume > 0
      ? scaleEvents(generateBacking(this.timeline, { exclusions: exclusionsFrom(bellNotes), seed: chart.song?.id }), speed)
      : [];
    this.phrases = this.timeline ? phrases(this.timeline).map((p) => ({ ...p, start: p.start / speed, end: p.end / speed })) : [];
    this.clicks = settings.countIn ? countIn(chart).map((k) => ({ ...k, time: k.time / speed })) : [];
    const first = this.clicks[0]?.time ?? 0;
    this.leadIn = Math.max(MIN_LEAD_IN, -first + 1);
  }

  /** Session extraEvents (song time → play at an exact context time). */
  scheduled(): ScheduledEvent[] {
    const preview = this.settings.enabled && this.settings.volume > 0 ? this.preview : undefined;
    if (!this.events.length && !this.clicks.length && !preview?.events.length) return [];
    const synth = this.ensureSynth();
    return [
      ...this.clicks.map((c) => ({ time: c.time, play: (w: number) => synth.click(w, c.accent) })),
      ...this.events.map((e) => ({ time: e.time, play: (w: number) => synth.play(e, w) })),
      ...(preview?.events.map((e) => ({
        time: e.time,
        play: (w: number) => e.voice === 'harp' ? preview.playHarp(e, w, synth.output)
          : synth.play({ ...e, inst: e.voice, midis: [e.midi] }, w),
      })) ?? []),
    ];
  }

  /** Fades out and disconnects (Esc to lobby / restart mid-song). */
  stop(): void {
    const s = this.synth;
    if (!s) return;
    const t = this.mixer.ctx.currentTime;
    for (const g of [s.output.gain, s.clickOutput.gain]) {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0, t + 0.08);
    }
    const off = this.disconnect;
    this.synth = null;
    this.disconnect = null;
    setTimeout(() => off?.(), 150);
  }

  private ensureSynth(): BackingSynth {
    if (this.synth) return this.synth;
    const s = new BackingSynth(this.mixer.ctx);
    s.setVolume(this.settings.volume);
    s.setClickVolume(CLICK_LEVEL);
    const a = this.mixer.connect(s.output, REVERB);
    const b = this.mixer.connect(s.clickOutput, 0);
    this.disconnect = () => {
      a();
      b();
    };
    this.synth = s;
    return s;
  }
}

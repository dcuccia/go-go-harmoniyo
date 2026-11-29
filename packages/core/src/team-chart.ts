// S5 chart part → one S4 `Chart` with every active ringer's lanes side by side (global lanes),
// plus the per-ringer layout used by the multi-highway renderer, the phones and the HUD.
// Pure logic: no DOM, audio or network.
import type { BackingNote, Chart, ChartNote, Lane } from './chart';
import { isAccidental, pitchColor } from './pitch-palette';

export interface BellNote {
  time: number;
  dur: number;
  midi: number;
  role?: 'melody' | 'bass' | 'inner';
}

/** Chord symbol as written by the S5 pipeline (pitch classes, 0 = C). */
export interface S5Chord {
  tick: number;
  time: number;
  dur: number;
  durSec?: number;
  symbol: string;
  root: number;
  bass?: number;
  tones: number[];
}
export interface S5Beat {
  tick: number;
  time: number;
  bar: number;
  beat: number;
  div?: number;
  strong?: boolean;
  chord: number | null;
  /** Format 0.3+: index into the chart's form sections. */
  section?: number;
}
export interface S5Harmony {
  source: 'lead-sheet' | 'inferred';
  style?: string;
  chords: S5Chord[];
  beats: S5Beat[];
}

// ── S5 chart format (subset we read; see spikes/s5-chart-pipeline/schema/chart.schema.json) ──
export type Difficulty = 'super-easy' | 'easy' | 'medium' | 'hard' | 'expert';
/** Format 0.3+: how a part spreads the music over the ringers (absent = by-range). */
export type Arrangement = 'balanced' | 'chord-split' | 'by-range';
export const ARRANGEMENTS: readonly Arrangement[] = ['balanced', 'chord-split', 'by-range'];
export type NoteRole = 'melody' | 'bass' | 'inner' | 'descant';
export interface S5Note {
  tick: number;
  time: number;
  durSec?: number;
  bell: string;
  ringer: number;
  role?: NoteRole;
}
export interface S5Ringer {
  index: number;
  label?: string;
  /** Format 0.3+: bass | harmony | chord | melody | descant. */
  role?: string;
  /** Format 0.3+: display name ("Bass", "Low melody", "Chord middle", …). */
  name?: string;
  bells: string[];
}
export interface S5Part {
  difficulty: Difficulty;
  ringerCount: number;
  profile?: string;
  arrangement?: Arrangement;
  ringers: S5Ringer[];
  notes: S5Note[];
  /** Format 0.3+: tune and descant notes the host plays softly when no seat cues them. */
  guide?: { tick: number; time: number; durSec?: number; bell: string; role?: NoteRole }[];
}
/** Format 0.3+: song sections (intro, verses, interlude, coda). */
export interface S5Section {
  index: number;
  kind: 'intro' | 'verse' | 'interlude' | 'coda';
  label?: string;
  tick: number;
  time: number;
  durSec?: number;
  transpose?: number;
  key?: number;
  development?: string;
  energy?: number;
}
/** Chart format id written by the S5 pipeline. */
export const CHART_FORMAT = 'go-go-harmoniyo.chart';
/** Format id used before the rename to Go Go HarmoniYo (ADR-0009); still accepted on read. */
export const LEGACY_CHART_FORMATS = ['handbell-hero.chart'] as const;
export type ChartFormat = typeof CHART_FORMAT | (typeof LEGACY_CHART_FORMATS)[number];
export const isChartFormat = (format: unknown): format is ChartFormat =>
  format === CHART_FORMAT || (LEGACY_CHART_FORMATS as readonly unknown[]).includes(format);

export interface S5Chart {
  format: ChartFormat;
  formatVersion: string;
  song: { id: string; title: string; composer?: string; license: { id: string } };
  timing: { tempos: { tick: number; time: number; bpm: number }[]; timeSignatures: { tick: number; numerator: number; denominator: number }[]; durationSec: number };
  bells: { id: string; midi: number }[];
  /** Format 0.2+: chord timeline + beat grid for the procedural backing (absent in older charts). */
  harmony?: S5Harmony;
  /** Format 0.3+: song form (absent: the song played once). */
  form?: { id: string; sections: S5Section[] };
  parts: S5Part[];
}

/**
 * The part for a tier and ringer count in the wanted arrangement; falls back to balanced, then to
 * any arrangement (charts before 0.3 have one part per tier and count, without rrangement).
 */
export function findPart(c: S5Chart, difficulty: Difficulty, ringerCount: number, arrangement: Arrangement = 'balanced'): S5Part | undefined {
  const all = c.parts.filter((p) => p.difficulty === difficulty && p.ringerCount === ringerCount);
  return all.find((p) => (p.arrangement ?? 'by-range') === arrangement) ?? all.find((p) => p.arrangement === 'balanced') ?? all[0];
}

/** Every bell strike of a part (held by players or rung by the host), for backing exclusions. */
export function partBellNotes(c: S5Chart, p: S5Part): BellNote[] {
  const midiOf = new Map(c.bells.map((b) => [b.id, b.midi] as const));
  return p.notes.map((n) => ({ time: n.time, dur: n.durSec ?? 0.5, midi: midiOf.get(n.bell) ?? 60, role: n.role === 'descant' ? 'melody' : n.role }));
}

// ── team chart ───────────────────────────────────────────────────────────────
export interface TeamBell {
  /** Written pitch id from the chart, e.g. "F#4" (what the phone reports back). */
  id: string;
  /** Display name, e.g. "F♯4". */
  name: string;
  /** Letter (+ accidental) only, e.g. "F♯" — big label on the phone. */
  letter: string;
  /** Written MIDI pitch. */
  midi: number;
  /** Sounding MIDI pitch (handbells sound an octave above written by default). */
  pitch: number;
  /** Pitch-class palette colour (follows the pitch, never the lane). */
  color: string;
  /** Sharp/flat: drawn with a ring outline as well as the deeper colour. */
  accidental: boolean;
  /** Global lane index in the team chart. */
  lane: number;
  strikes: number;
}

export interface TeamRinger {
  index: number;
  /** Bells this ringer plays (≤ maxBellsPerPhone), low → high = lane order. */
  bells: TeamBell[];
  /** Bells of this ringer's part that the host plays because they do not fit on one phone. */
  autoBells: string[];
  laneStart: number;
  /** Notes (global ids) on this ringer's highway, in time order. */
  noteIds: number[];
}

export interface TeamChart {
  chart: Chart;
  /** Active ringers only (ringers without a player are played by the host). */
  ringers: TeamRinger[];
  /** Part ringer indices played entirely by the host. */
  autoRingers: number[];
  /** Global lane → index into `ringers`. */
  laneRinger: number[];
  /** Global note id → index of the note on its ringer's highway. */
  localIndex: number[];
  /** Per active ringer: the sub-chart its highway renders (local lanes / ids). */
  subCharts: Chart[];
}

export interface TeamOptions {
  /** Which part ringers have a player (phone or keyboard). Default: all. */
  active?: boolean[];
  maxBellsPerPhone?: number;
  /** Written → sounding transposition, semitones (handbells: +12). */
  transpose?: number;
  title?: string;
  /** Play the part's guide notes softly on the host. Default true. */
  guide?: boolean;
}

const SHARP = '♯';
/** Host-played guide notes sit under the players' bells. */
export const GUIDE_VELOCITY = 60;
export const bellName = (id: string): string => id.replace('#', SHARP);
export const bellLetter = (id: string): string => bellName(id).replace(/-?\d+$/, '');

export function buildTeamChart(src: S5Chart, part: S5Part, opts: TeamOptions = {}): TeamChart {
  const maxBells = opts.maxBellsPerPhone ?? 4;
  const transpose = opts.transpose ?? 12;
  const midiOf = new Map(src.bells.map((b) => [b.id, b.midi] as const));
  const active = part.ringers.map((_, i) => opts.active?.[i] ?? true);

  const strikes = new Map<string, number>();
  for (const n of part.notes) strikes.set(n.bell, (strikes.get(n.bell) ?? 0) + 1);

  const ringers: TeamRinger[] = [];
  const autoRingers: number[] = [];
  const laneOfBell = new Map<string, number>();
  const lanes: Lane[] = [];
  const laneRinger: number[] = [];
  for (const r of part.ringers) {
    if (!active[r.index]) {
      autoRingers.push(r.index);
      continue;
    }
    // Generated phone-4zone parts already fit. Keep overflow fallback for legacy/other profiles.
    const ranked = [...r.bells].sort((a, b) => (strikes.get(b) ?? 0) - (strikes.get(a) ?? 0) || (midiOf.get(a) ?? 0) - (midiOf.get(b) ?? 0));
    const keep = new Set(ranked.slice(0, maxBells));
    const kept = r.bells.filter((b) => keep.has(b)).sort((a, b) => (midiOf.get(a) ?? 0) - (midiOf.get(b) ?? 0));
    const ringer: TeamRinger = { index: r.index, bells: [], autoBells: r.bells.filter((b) => !keep.has(b)), laneStart: lanes.length, noteIds: [] };
    kept.forEach((id) => {
      const midi = midiOf.get(id) ?? 60;
      const lane = lanes.length;
      lanes.push({ index: lane, pitch: midi + transpose, name: bellName(id) });
      laneRinger.push(ringers.length);
      laneOfBell.set(id, lane);
      ringer.bells.push({ id, name: bellName(id), letter: bellLetter(id), midi, pitch: midi + transpose, color: pitchColor(midi), accidental: isAccidental(midi), lane, strikes: strikes.get(id) ?? 0 });
    });
    ringers.push(ringer);
  }

  const notes: ChartNote[] = [];
  const backing: BackingNote[] = [];
  let end = 0;
  for (const n of part.notes) {
    const midi = midiOf.get(n.bell) ?? 60;
    const dur = n.durSec ?? 0.5;
    end = Math.max(end, n.time + dur);
    const lane = laneOfBell.get(n.bell);
    if (lane !== undefined && active[n.ringer]) notes.push({ id: 0, time: n.time, lane, pitch: midi + transpose, velocity: 100 });
    else backing.push({ time: n.time, pitch: midi + transpose, velocity: n.role === 'melody' ? 110 : 80, duration: dur });
  }
  if (opts.guide ?? true) {
    for (const g of part.guide ?? []) {
      const dur = g.durSec ?? 0.5;
      end = Math.max(end, g.time + dur);
      backing.push({ time: g.time, pitch: (midiOf.get(g.bell) ?? 60) + transpose, velocity: GUIDE_VELOCITY, duration: dur });
    }
  }
  notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
  notes.forEach((n, i) => (n.id = i));
  backing.sort((a, b) => a.time - b.time);

  const bpm = src.timing.tempos[0]?.bpm ?? 100;
  const duration = Math.max(src.timing.durationSec, end);
  const beatTimes = beatGrid(src, duration + 4);
  const title = opts.title ?? `${src.song.title} · ${part.difficulty} · ${part.ringerCount} ringer${part.ringerCount === 1 ? '' : 's'}`;
  const chart: Chart = {
    title,
    lanes,
    notes,
    backing,
    beatTimes,
    beatsPerBar: src.timing.timeSignatures[0]?.numerator ?? 4,
    bpm,
    duration,
    droppedPitches: [],
  };

  const localIndex = new Array<number>(notes.length).fill(-1);
  const subCharts = ringers.map((r, ri) => {
    const mine = notes.filter((n) => laneRinger[n.lane] === ri);
    mine.forEach((n, k) => {
      localIndex[n.id] = k;
      r.noteIds.push(n.id);
    });
    const sub: Chart = {
      ...chart,
      title: `${title} — ringer ${r.index + 1}`,
      lanes: r.bells.map((b, k) => ({ index: k, pitch: b.pitch, name: b.name })),
      notes: mine.map((n, k) => ({ ...n, id: k, lane: n.lane - r.laneStart })),
      backing: [],
    };
    return sub;
  });

  return { chart, ringers, autoRingers, laneRinger, localIndex, subCharts };
}

/** Quarter-note beat times from the tempo map (constant tempo between changes). */
function beatGrid(src: S5Chart, until: number): number[] {
  const tempos = [...src.timing.tempos].sort((a, b) => a.time - b.time);
  const out: number[] = [];
  let k = 0;
  let t = 0;
  while (t <= until && out.length < 100_000) {
    while (k + 1 < tempos.length && tempos[k + 1].time <= t + 1e-9) k++;
    out.push(t);
    t += 60 / (tempos[k]?.bpm ?? 100);
  }
  return out;
}

/** Ringer slot label for menus, e.g. "C4 D4 E4 G4 (+F4 host)". */
export function ringerSummary(r: TeamRinger): string {
  const auto = r.autoBells.length ? ` (+${r.autoBells.map(bellName).join(' ')} by host)` : '';
  return r.bells.map((b) => b.name).join(' ') + auto;
}

/**
 * Shortest inter-onset interval (ms) between this ringer's strokes: notes closer than `chordMs`
 * (a chord / merged lanes) count as one stroke. Null with fewer than two strokes. Sent to the phone
 * as the song-wide fast-passage hint (HGP `assign.ring.ioi`).
 */
export function shortestIoiMs(times: readonly number[], chordMs = 40): number | null {
  const ts = [...times].sort((a, b) => a - b).map((t) => t * 1000);
  let best: number | null = null;
  let prev = NaN;
  for (const t of ts) {
    if (Number.isFinite(prev)) {
      const gap = t - prev;
      if (gap < chordMs) continue;
      if (best === null || gap < best) best = gap;
    }
    prev = t;
  }
  return best === null ? null : Math.round(best);
}
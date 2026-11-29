import { describe, expect, it } from 'vitest';
import { buildTeamChart, CHART_FORMAT, findPart, GUIDE_VELOCITY, isChartFormat, shortestIoiMs, type S5Chart, type S5Part } from '@gogoharmoniyo/core/team-chart';
import { scaleChart } from '../../../apps/host/src/speed';
import { pitchColor } from '@gogoharmoniyo/core/pitch-palette';

function fixture(): S5Chart {
  const bells = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'].map((id, i) => ({ id, midi: [60, 62, 64, 65, 67, 69, 71, 72][i] }));
  // Ringer 0 has 5 bells; F4 is struck once (least) and must go to the host.
  const r0 = ['C4', 'D4', 'E4', 'F4', 'G4'];
  const r1 = ['A4', 'B4', 'C5'];
  const seq = ['C4', 'A4', 'D4', 'B4', 'E4', 'C5', 'G4', 'C4', 'F4', 'D4', 'E4', 'G4', 'A4'];
  const notes = seq.map((bell, i) => ({ tick: i * 480, time: i * 0.5, durSec: 0.5, bell, ringer: r0.includes(bell) ? 0 : 1, role: 'melody' as const }));
  const part: S5Part = { difficulty: 'easy', ringerCount: 2, ringers: [{ index: 0, bells: r0 }, { index: 1, bells: r1 }], notes };
  return {
    format: 'go-go-harmoniyo.chart',
    formatVersion: '0.1.0',
    song: { id: 'fixture', title: 'Fixture', license: { id: 'CC0-1.0' } },
    timing: { tempos: [{ tick: 0, time: 0, bpm: 120 }], timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }], durationSec: 7 },
    bells,
    parts: [part],
  };
}

describe('buildTeamChart', () => {
  it('splits a part into per-ringer lanes, ≤4 bells per phone, overflow to the host', () => {
    const c = fixture();
    const t = buildTeamChart(c, findPart(c, 'easy', 2)!);
    expect(t.ringers.map((r) => r.bells.map((b) => b.id))).toEqual([
      ['C4', 'D4', 'E4', 'G4'],
      ['A4', 'B4', 'C5'],
    ]);
    expect(t.ringers[0].autoBells).toEqual(['F4']);
    expect(t.chart.lanes.map((l) => l.name)).toEqual(['C4', 'D4', 'E4', 'G4', 'A4', 'B4', 'C5']);
    expect(t.ringers[1].laneStart).toBe(4);
    expect(t.chart.notes.length).toBe(12);
    expect(t.chart.backing.map((b) => b.pitch)).toEqual([65 + 12]);
    // Sounding pitch = written + 12 by default.
    expect(t.chart.lanes[0].pitch).toBe(72);
    // Note ids are sequential and map to each highway's local notes.
    t.chart.notes.forEach((n, i) => expect(n.id).toBe(i));
    t.ringers.forEach((r, ri) => {
      const sub = t.subCharts[ri];
      expect(sub.notes.length).toBe(r.noteIds.length);
      r.noteIds.forEach((id, k) => {
        expect(t.localIndex[id]).toBe(k);
        expect(sub.notes[k].lane).toBe(t.chart.notes[id].lane - r.laneStart);
        expect(sub.notes[k].time).toBe(t.chart.notes[id].time);
      });
    });
    expect(t.laneRinger).toEqual([0, 0, 0, 0, 1, 1, 1]);
  });

  it('colours each bell by its pitch class, never its lane', () => {
    const c = fixture();
    const t = buildTeamChart(c, findPart(c, 'easy', 2)!);
    const bells = t.ringers.flatMap((r) => r.bells);
    const byId = new Map(bells.map((b) => [b.id, b]));
    // C4 (ringer 1, lane 0) and C5 (ringer 2, lane 2) share a colour; lane 0 of each ringer does not.
    expect(byId.get('C4')!.color).toBe(pitchColor(60));
    expect(byId.get('C5')!.color).toBe(byId.get('C4')!.color);
    expect(t.ringers[1].bells[0].color).not.toBe(t.ringers[0].bells[0].color);
    expect(new Set(bells.filter((b) => b.id[0] !== 'C').map((b) => b.color)).size).toBe(bells.length - 2);
    expect(bells.every((b) => !b.accidental)).toBe(true);
  });

  it('plays inactive ringers on the host and gives them no highway', () => {
    const c = fixture();
    const t = buildTeamChart(c, findPart(c, 'easy', 2)!, { active: [false, true] });
    expect(t.ringers.length).toBe(1);
    expect(t.autoRingers).toEqual([0]);
    expect(t.ringers[0].laneStart).toBe(0);
    expect(t.chart.notes.length).toBe(4);
    expect(t.chart.backing.length).toBe(9);
  });

  it('finds the part for an arrangement, falling back to balanced, then to charts without arrangements', () => {
    const c = fixture();
    const base = c.parts[0];
    expect(findPart(c, 'easy', 2, 'chord-split')).toBe(base); // pre-0.3: one part per tier and count
    const balanced: S5Part = { ...base, arrangement: 'balanced' };
    const chord: S5Part = { ...base, arrangement: 'chord-split' };
    c.parts = [balanced, chord];
    expect(findPart(c, 'easy', 2)).toBe(balanced);
    expect(findPart(c, 'easy', 2, 'chord-split')).toBe(chord);
    expect(findPart(c, 'easy', 2, 'by-range')).toBe(balanced);
    expect(findPart(c, 'hard', 2)).toBeUndefined();
  });

  it('plays the part guide (super easy: the rest of the tune) softly on the host', () => {
    const c = fixture();
    const part = { ...c.parts[0], difficulty: 'super-easy' as const, guide: [{ tick: 240, time: 0.25, durSec: 0.25, bell: 'D4', role: 'melody' as const }] };
    const t = buildTeamChart(c, part);
    const g = t.chart.backing.find((b) => b.time === 0.25)!;
    expect(g.pitch).toBe(62 + 12);
    expect(g.velocity).toBe(GUIDE_VELOCITY);
    expect(buildTeamChart(c, part, { guide: false }).chart.backing.some((b) => b.time === 0.25)).toBe(false);
  });
  it('accepts the current chart format id and the pre-rename one', () => {
    expect(isChartFormat(CHART_FORMAT)).toBe(true);
    expect(isChartFormat('go-go-harmoniyo.chart')).toBe(true);
    expect(isChartFormat('handbell-hero.chart')).toBe(true);
    expect(isChartFormat('other.chart')).toBe(false);
  });

  const charts = import.meta.glob(['../../../apps/host/public/charts/*.json', '../../../apps/host/public/charts/short/*.json'], { eager: true, import: 'default' }) as Record<string, S5Chart | { songs: unknown[] }>;
  const songs = Object.entries(charts).filter(([k]) => !k.endsWith('index.json')) as [string, S5Chart][];
  it.skipIf(songs.length === 0)('maps every generated part without overflow, low to high on both phone and highway', () => {
    for (const [, c] of songs) {
      for (const p of c.parts) {
        const t = buildTeamChart(c, p);
        expect(t.chart.notes.length).toBe(p.notes.length);
        expect(t.chart.backing.length).toBe(p.guide?.length ?? 0);
        for (const [i, r] of t.ringers.entries()) {
          expect(r.autoBells).toEqual([]);
          expect(r.bells.map((b) => b.id)).toEqual(p.ringers[i].bells);
          expect(t.subCharts[i].lanes.map((l) => l.pitch)).toEqual(r.bells.map((b) => b.pitch));
        }
        const all = [...t.chart.notes, ...t.chart.backing].map((n) => `${n.time}:${n.pitch}`);
        expect(new Set(all).size).toBe(all.length);
        expect(t.ringers.length).toBe(p.ringerCount);
        for (let i = 1; i < t.chart.notes.length; i++) expect(t.chart.notes[i].time).toBeGreaterThanOrEqual(t.chart.notes[i - 1].time);
      }
    }
  });

  const firstRingCharts = import.meta.glob('../../../apps/host/public/charts/first-ring/*.json', { eager: true, import: 'default' }) as Record<string, S5Chart>;
  it.skipIf(songs.length === 0)('loads only the advertised First Ring charts and plays each guide note once, including on replay', () => {
    const index = charts['../../../apps/host/public/charts/index.json'] as { songs: { id: string; firstRing?: { durationSec: number; ringerCounts: number[] } }[] };
    const offered = index.songs.filter((song) => song.firstRing);
    expect(offered.map((song) => song.id).sort()).toEqual(['deck-the-halls', 'jingle-bells']);
    expect(Object.keys(firstRingCharts).sort()).toEqual(offered.map((song) => `../../../apps/host/public/charts/first-ring/${song.id}.json`).sort());
    for (const song of offered) {
      const raw = firstRingCharts[`../../../apps/host/public/charts/first-ring/${song.id}.json`];
      expect(song.firstRing).toEqual({ durationSec: raw.timing.durationSec, ringerCounts: [1, 2, 3, 4] });
      // Practice speed must stretch the guide as well as the scored lanes.
      const c = scaleChart(raw, 0.5);
      const pitch = (bell: string) => c.bells.find((b) => b.id === bell)!.midi + 12;
      for (const count of song.firstRing!.ringerCounts) {
        const part = findPart(c, 'super-easy', count, 'balanced')!;
        const original = findPart(raw, 'super-easy', count, 'balanced')!;
        const team = buildTeamChart(c, part);
        expect(team.ringers.map((r) => r.bells.length)).toEqual(Array(count).fill(1));
        expect(team.chart.notes.map((n) => [n.time, n.pitch])).toEqual(original.notes.map((n) => [n.time * 2, pitch(n.bell)]));
        expect(team.chart.backing).toEqual(original.guide!.map((n) => ({
          time: n.time * 2, pitch: pitch(n.bell), velocity: GUIDE_VELOCITY, duration: n.durSec! * 2,
        })));
        const keys = [...team.chart.notes, ...team.chart.backing].map((n) => `${n.time}:${n.pitch}`);
        expect(new Set(keys).size).toBe(keys.length);
        const withTv = buildTeamChart(c, part, { active: [false] });
        expect(withTv.autoRingers).toEqual([0]);
        expect([...withTv.chart.notes, ...withTv.chart.backing].map((n) => `${n.time}:${n.pitch}`).sort()).toEqual(keys.sort());
        expect(buildTeamChart(c, part)).toEqual(team);
      }
    }
  });
});

describe('shortestIoiMs', () => {
  it('finds the shortest gap between strokes, a chord counting once', () => {
    expect(shortestIoiMs([0, 0.5, 1, 1.25, 1.5])).toBe(250);
    expect(shortestIoiMs([0, 0.01, 0.3])).toBe(300);
    expect(shortestIoiMs([1])).toBeNull();
  });
});
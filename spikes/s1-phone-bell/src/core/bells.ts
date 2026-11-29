import type { Bell } from '@gogoharmoniyo/hgp';
import { pitchColor } from '@gogoharmoniyo/core/pitch-palette';

const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const STEPS = [0, 2, 4, 5, 7, 9, 11];

/**
 * Default bell palette: the diatonic naturals G4–A6 (16 bells), the range most carol charts
 * need (S5). Colours follow the pitch class (docs/design/visual-identity.md), never the slot.
 */
export const DEFAULT_BELLS: Bell[] = Array.from({ length: 16 }, (_, i) => {
  const k = i + 4; // start at G4
  const octave = 4 + Math.floor(k / 7);
  const step = k % 7;
  const midi = 12 * (octave + 1) + STEPS[step];
  return { id: `${NAMES[step]}${octave}`, label: NAMES[step], midi, color: pitchColor(midi) };
});

/** `n` consecutive bells starting at palette index `start` (wraps). */
export function bellBlock(start: number, n: number): Bell[] {
  return Array.from({ length: n }, (_, i) => DEFAULT_BELLS[(start + i) % DEFAULT_BELLS.length]);
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

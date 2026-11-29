import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAccidental, pitchColor } from '@gogoharmoniyo/core/pitch-palette';
import { DEFAULT_BELLS } from '../src/bells.ts';

test('default bells are coloured by pitch class (same letter, same colour, any octave)', () => {
  for (const b of DEFAULT_BELLS) assert.equal(b.color, pitchColor(b.midi));
  const byLabel = new Map<string, Set<string>>();
  for (const b of DEFAULT_BELLS) byLabel.set(b.label, (byLabel.get(b.label) ?? new Set()).add(b.color));
  assert.equal(byLabel.size, 7);
  for (const colors of byLabel.values()) assert.equal(colors.size, 1);
  assert.equal(new Set(DEFAULT_BELLS.map((b) => b.color)).size, 7);
  assert.equal(isAccidental(61), true);
  assert.equal(isAccidental(60), false);
});

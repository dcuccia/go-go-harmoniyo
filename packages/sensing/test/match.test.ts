import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchNearest } from '../src/match.ts';
import { summarize } from '../src/stats.ts';

test('summarize excludes non-finite observations', () => {
  const s = summarize([3, 1, 2, NaN]);
  assert.equal(s.n, 3);
  assert.equal(s.p50, 2);
});

test('matchNearest pairs closest first, reports misses and extras', () => {
  const m = matchNearest([1000, 2000, 3000], [1010, 1990, 2005, 5000], 50);
  assert.deepEqual(
    m.pairs.map((p) => [p.refIndex, p.evIndex]),
    [
      [0, 0],
      [1, 2],
    ],
  );
  assert.deepEqual(m.missed, [2]);
  assert.deepEqual(m.extra, [1, 3]);
});

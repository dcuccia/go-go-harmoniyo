import { expect, test } from 'vitest';
import { Judge } from '@gogoharmoniyo/core/judge';
import vector from '../../../contracts/judge/team-play.json';

test('replays the I2 team judge contract', () => {
  const { chart, steps, expected } = vector;
  const judge = new Judge(chart.notes, chart.lanes.length);
  const verdicts = steps.flatMap(({ ring, sweep }) => {
    if (ring) return [judge.ring(ring.lane, ring.time)];
    if (sweep !== undefined) return judge.sweep(sweep);
    throw new Error('Expected a ring or sweep in the judge vector');
  });

  expect(verdicts).toEqual(expected.verdicts.map(({ offset, ...verdict }) =>
    offset === undefined ? verdict : { ...verdict, offset: expect.closeTo(offset, 9) }));
  expect(judge.state).toEqual(expected.team);
  expect(Math.abs(judge.accuracy() - expected.accuracy)).toBeLessThan(1e-9);
});

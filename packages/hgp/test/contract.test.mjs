import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ClockSync, parseMessage } from '@gogoharmoniyo/hgp';

const fixtures = new URL('../../../contracts/hgp/', import.meta.url);
const readVectors = (file) => JSON.parse(readFileSync(new URL(file, fixtures), 'utf8'));

for (const { name, frame, expected } of readVectors('messages.json')) {
  test(`HGP frame: ${name}`, () => assert.deepEqual(parseMessage(frame), expected));
}

for (const { name, toleranceMs, steps } of readVectors('clock-sync.json')) {
  test(`HGP clock: ${name}`, () => {
    const sync = new ClockSync();
    const near = (actual, expected, label) => {
      assert.ok(Math.abs(actual - expected) <= toleranceMs, `${label}: got ${actual}, expected ${expected} ± ${toleranceMs} ms`);
    };
    for (const step of steps) {
      if ('sample' in step) {
        const point = sync.add(step.sample);
        if ('point' in step) assert.deepEqual(point, step.point);
        else assert.notEqual(point, null);
      } else {
        const { t, seq } = step.ring;
        near(sync.toHost(t), step.hostTimeMs, `ring ${seq} host time`);
        near(sync.toLocal(step.hostTimeMs), t, `ring ${seq} device time`);
        if ('rttP50Ms' in step) assert.equal(sync.estimate?.rttP50, step.rttP50Ms);
        if ('resets' in step) assert.equal(sync.resets, step.resets);
      }
    }
  });
}

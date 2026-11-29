import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validate } from '../src/validate.mjs';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const schema = readJson('../schema/chart.schema.json');
const { chart, cases } = readJson('../../../contracts/chart/schema-validation.json');

for (const { id, patch, valid } of cases) {
  test(`chart schema contract: ${id}`, () => {
    const example = structuredClone(chart);
    for (const { op, path, value } of patch) {
      const keys = path.slice(1).split('/');
      const key = keys.pop();
      const parent = keys.reduce((obj, segment) => obj[segment], example);
      assert.ok(Object.hasOwn(parent, key), path);
      if (op === 'replace') parent[key] = value;
      else if (op === 'remove') delete parent[key];
      else assert.fail(`Unsupported chart vector operation: ${op}`);
    }
    const errors = validate(schema, example);
    assert.equal(errors.length === 0, valid, errors.join('\n'));
  });
}

// Read-only QA07 check against 15 real catalog dishes. Run from backend/.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import request from 'supertest';
const oraclePath = process.env.SPRINT3_QA07_ORACLE_PATH
  || new URL('./fixtures/sprint3-qa07-minimal.json', import.meta.url);
const oracle = JSON.parse(await readFile(oraclePath, 'utf8'));
assert.equal(oracle.project_ref, 'zccymzcmljwqurdgfvul');
const { env } = await import('../src/config/env.js');
assert.equal(new URL(env.SUPABASE_URL).hostname, `${oracle.project_ref}.supabase.co`);
const { default: app } = await import('../src/app.js');
const result = await request(app).get('/api/dishes/match')
  .query({ ingredients: oracle.selected_ingredient_ids.join(','), pantry: 'false' });
assert.equal(result.status, 200, JSON.stringify(result.body));
for (const expected of oracle.oracle) {
  const actual = result.body.data.find(row => row.id === expected.ma_mon);
  assert.ok(actual, `missing dish ${expected.ma_mon}`);
  assert.equal(actual.recipe_id, expected.ma_ct);
  assert.equal(Math.round(actual.match_ratio * 10000) / 100, expected.match_percent);
  assert.deepEqual(actual.missing.map(row => row.id).sort((a,b) => a-b), expected.missing_ids);
}
console.log(`PASS QA07 read-only API: ${oracle.oracle.length} real dishes vs independent weighted oracle`);

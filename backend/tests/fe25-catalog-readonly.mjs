// Explicit opt-in integration check using the team's public demo dataset.
// From backend: node --env-file=.env tests/fe25-catalog-readonly.mjs
import assert from 'node:assert/strict'
import request from 'supertest'
import { createApp } from '../src/app.js'

const api = request(createApp())
async function read(path, query = {}) {
  const { body } = await api.get('/api/dishes' + path).query(query)
    .timeout({ deadline: 30000 }).expect(200)
  assert.ok(Array.isArray(body.data), 'Expected a public list')
  return body
}

const sample = { search: 'pho', category: 'MON_NUOC', flavor: 'THANH', max_cook_time: 120 }
const id = 42
const categories = await read('/categories')
assert.equal(Object.hasOwn(categories, 'meta'), false, 'Categories are not paginated')
const codes = new Set()
const names = []
for (const { code, name } of categories.data) {
  assert.match(code, /^[A-Z0-9_]{1,100}$/)
  assert.ok(typeof name === 'string' && name.trim())
  const expected = name.trim().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[đĐ]/gu, 'D').replace(/\s+/gu, '_').toUpperCase()
  assert.equal(code, expected)
  assert.ok(!codes.has(code), 'Duplicate category: ' + code)
  codes.add(code)
  names.push(name)
}
assert.deepEqual(names, [...names].sort(new Intl.Collator('vi').compare))
assert.ok(categories.data.some(c => c.code === sample.category))
// The length rule checks syntax. Unknown but well-formed codes may return an empty list.
for (const length of [1, 100]) {
  await read('', { category: 'Z'.repeat(length), limit: 1 })
}
const invalid = [
  ['category', ''], ['category', 'Z'.repeat(101)], ['category', 'mon_nuoc'],
  ['category', 'MON-NUOC'], ['flavor', 'LA'], ['max_cook_time', 0], ['max_cook_time', 1441],
]
for (const [field, value] of invalid) {
  const { body } = await api.get('/api/dishes').query({ [field]: value })
    .timeout({ deadline: 30000 }).expect(400)
  assert.equal(body.error?.code, 'VALIDATION_ERROR')
  assert.ok(body.error.details.some(d => d.field === field), 'Wrong validation field: ' + field)
}
const counts = {}
for (const flavor of ['MAN', 'CAY', 'NGOT', 'CHUA', 'THANH']) {
  const { meta } = await read('', { flavor, limit: 1 })
  counts[flavor] = meta.total
  assert.ok(meta.total > 0, 'No sample for ' + flavor)
}
const recipes = await read('/' + id + '/recipes', { limit: 50 })
assert.equal(recipes.data.length, recipes.meta.total, 'Need all sample recipes to calculate the minimum')
const minutes = Math.min(...recipes.data.map(r => r.prep_time_minutes).filter(Number.isInteger))
assert.ok(minutes > 1 && minutes <= 120, 'Check the reference recipe time')
const results = []
for (const [label, filters, expected] of [
  ['all', {}, true],
  ['boundary', { max_cook_time: minutes }, true],
  ['below', { max_cook_time: minutes - 1 }, false],
  ['different name', { search: 'zzzz-qa-no-match' }, false],
  ['different category', { category: 'MON_AN_VAT' }, false],
  ['different flavor', { flavor: 'MAN' }, false],
]) {
  const { data, meta } = await read('', { ...sample, ...filters, limit: 50 })
  assert.equal(data.length, meta.total, 'Sample exceeds one page')
  assert.equal(data.some(row => row.id === id), expected, label)
  results.push({ label, count: data.length })
}
console.log(JSON.stringify({ categories: codes.size, validLengths: [1, 100],
  invalidInputs: invalid.length, id, minutes, counts, results }))

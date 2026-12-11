// GET-only regression probe; records error codes, never request credentials or rows.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const require = createRequire(new URL('../backend/package.json', import.meta.url))
const [output] = process.argv.slice(2)
if (!output || !process.env.QA_ENV_FILE) throw Error('QA_ENV_FILE and output required')
require('dotenv').config({ path: process.env.QA_ENV_FILE, quiet: true })
const codes = new Set(), previous = console.error
console.error = (...args) => { for (const x of args) if (x && typeof x === 'object' && /^[A-Z0-9]{5,12}$/.test(x.code || '')) codes.add(x.code) }
let report
try {
  const { createApp } = await import('../backend/src/app.js')
  const response = await require('supertest')(createApp()).get('/api/dishes/categories').timeout({ deadline: 30000 })
  report = { checkedAt: new Date().toISOString(), fixedSource: '09928d5743652f72e5b5cc3cf164ba9e07357d0c', method: 'GET', path: '/api/dishes/categories', expected: 200, httpStatus: response.status, errorCode: response.body.error?.code, diagnosticCodes: [...codes], scope: 'Read-only hosted category lookup; no DDL/grants applied' }
} finally { console.error = previous }
writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report))
if (report.httpStatus !== 200) process.exitCode = 1

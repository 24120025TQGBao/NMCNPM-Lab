// GET-only audit. Nonempty provenance is necessary, but does not certify DA07/DB19.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const require = createRequire(new URL('../backend/package.json', import.meta.url))
const [output] = process.argv.slice(2)
if (!output || !process.env.QA_ENV_FILE) throw Error('Usage: QA_ENV_FILE=<backend .env> node scripts/qa07-audit-provenance.mjs output.json')
require('dotenv').config({ path: process.env.QA_ENV_FILE, quiet: true })
const base = new URL(process.env.SUPABASE_URL)
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || !key) throw Error('Configured Supabase URL and key required')
const url = new URL('/rest/v1/mon_an', base)
url.searchParams.set('select', 'ma_mon,nguon,url_nguon,giay_phep,ngay_thu_thap,trang_thai_du_lieu')
url.searchParams.set('trang_thai', 'eq.ACTIVE')
url.searchParams.set('order', 'ma_mon.asc')
url.searchParams.set('limit', '1000')
const report = { checkedAt: new Date().toISOString(), scope: 'GET-only ACTIVE dish provenance audit; not matching or dataset acceptance', datasetRef: process.env.QA_DATASET_REF || null, dbImportRef: process.env.QA_DB_IMPORT_REF || null }
try {
  const response = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact' }, signal: AbortSignal.timeout(30000) })
  report.httpStatus = response.status
  if (!response.ok) {
    report.status = 'BLOCKED'
    report.reason = 'Could not read provenance columns; response body and credentials omitted'
  } else {
    const rows = await response.json()
    const required = ['nguon', 'url_nguon', 'giay_phep', 'ngay_thu_thap']
    report.contentRange = response.headers.get('content-range')
    report.totalActiveDishes = Number(report.contentRange?.split('/')[1])
    report.activeDishesRead = rows.length
    report.completeRead = Number.isFinite(report.totalActiveDishes) && report.totalActiveDishes === rows.length
    report.audit = rows.map(row => ({ dishId: row.ma_mon, dataStatus: row.trang_thai_du_lieu, missingFields: required.filter(field => typeof row[field] !== 'string' || !row[field].trim()) }))
    report.completeProvenanceCount = report.audit.filter(row => !row.missingFields.length).length
    report.incompleteProvenanceCount = report.audit.filter(row => row.missingFields.length).length
    report.status = 'READ'
    report.note = 'Does not validate licensing approval, labels, DA07 revision, DB19 import or 10–15 matching cases.'
  }
} catch {
  report.status = 'BLOCKED'
  report.reason = 'Read failed; sensitive request details omitted'
}
writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ ...report, audit: undefined }))
if (report.status !== 'READ' || !report.completeRead) process.exitCode = 1

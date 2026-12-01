import {readFileSync,writeFileSync} from 'node:fs'
const [backendFile,frontendFile,databaseFile,output]=process.argv.slice(2)
if(!output)throw Error('Usage: node scripts/qa08-summarize.mjs BE.json FE.json DB.json summary.json')
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const summarize=(raw,source,mode)=>({source,mode,success:raw.success,passed:raw.numPassedTests,failed:raw.numFailedTests,total:raw.numTotalTests,files:raw.testResults.map(f=>({file:f.name.replaceAll('\\','/').split('/qa08-').pop().replace(/^(member|db)-candidate\//,''),status:f.status,checks:f.assertionResults.map(t=>({name:t.fullName,status:t.status}))}))})
const report={checkedAt:new Date().toISOString(),scope:'Partial branch validation, not Sprint3 integration acceptance; no live Supabase mutations',backend:summarize(read(backendFile),'4389256','HTTP mocks + isolated PostgreSQL tests'),frontend:summarize(read(frontendFile),'4389256','RTL/jsdom; member branch only, not QA09 branch'),database:summarize(read(databaseFile),'3b8fbf6','2 Vitest wrappers execute schema-v2/DB17 SQL suites in isolated PGlite'),nodeTests:{source:'4389256',file:'backend/src/dishes.test.js',passed:10,failed:0,note:'Separate node --test execution; count recorded from TAP output, not inside Vitest JSON'}}
writeFileSync(output,JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(Object.fromEntries(['backend','frontend','database'].map(k=>[k,{passed:report[k].passed,failed:report[k].failed}]))))
if(['backend','frontend','database'].some(k=>!report[k].success))process.exitCode=1

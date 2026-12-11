import {readFileSync,writeFileSync} from 'node:fs'
import {calculateExpected,compareActual} from './qa07-oracle.mjs'
const [file,output,...flags]=process.argv.slice(2)
if(!file||!output)throw Error('Usage: node scripts/qa07-check.mjs reviewed-fixtures.json report.json [--live]')
const fixture=JSON.parse(readFileSync(file,'utf8')),live=flags.includes('--live')
if(!fixture.datasetRef||!fixture.dbImportRef||!fixture.sourceSha)throw Error('DA07 dataset, DB19 import and source SHA references required')
if(!Array.isArray(fixture.cases)||new Set(fixture.cases.map(c=>c.dishId)).size<10||new Set(fixture.cases.map(c=>c.dishId)).size>15)throw Error('Choose 10–15 distinct reviewed real dishes')
const results=[]
for(const c of fixture.cases){
 if(!c.id||!Number.isSafeInteger(c.dishId)||!c.bestRecipeVerified||!c.reviewedBy)throw Error('Each case needs ID, dish ID, reviewer and independently verified best recipe')
 const expected=calculateExpected(c)
 if(!live){results.push({id:c.id,dishId:c.dishId,expected,status:'NOT RUN'});continue}
 if(!process.env.QA_API_BASE)throw Error('Set QA_API_BASE to an approved QA backend origin')
 const base=new URL(process.env.QA_API_BASE);if(!['http:','https:'].includes(base.protocol)||base.username||base.password)throw Error('Invalid backend URL')
 const route=new URL('/api/dishes/match',base);route.searchParams.set('ingredients',[...new Set(c.selectedIds)].join(','));route.searchParams.set('pantry',String(c.pantry===true));route.searchParams.set('limit','500')
 const response=await fetch(route,{signal:AbortSignal.timeout(30000)})
 if(!response.ok){results.push({id:c.id,status:'BLOCKED',httpStatus:response.status});continue}
 const body=await response.json(),actual=body.data?.find(x=>x.id===c.dishId),errors=compareActual(expected,actual)
 results.push({id:c.id,dishId:c.dishId,expected,actual,errors,status:errors.length?'FAIL':'PASS'})
}
const summary=Object.fromEntries(['PASS','FAIL','BLOCKED','NOT RUN'].map(s=>[s,results.filter(r=>r.status===s).length]))
writeFileSync(output,JSON.stringify({checkedAt:new Date().toISOString(),sourceSha:fixture.sourceSha,datasetRef:fixture.datasetRef,dbImportRef:fixture.dbImportRef,live,summary,results},null,2)+'\n')
console.log(JSON.stringify(summary));if(summary.FAIL||summary.BLOCKED)process.exitCode=1

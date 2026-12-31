// Authenticated UI with real local GoTrue session, HTTP API and persisted replies.
const { chromium, firefox } = require(process.env.QA_PLAYWRIGHT)
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { createRequire } = require('node:module')
const path = require('node:path')
const assert = require('node:assert/strict')
const source = path.resolve(__dirname,'..'), runtime = path.resolve(source,'../_qa08-b01-runtime')
const owner=JSON.parse(readFileSync(path.join(runtime,'owner.json'),'utf8'))
assert.equal(owner.owner,'QA08-B01');assert.equal(owner.hostedAccess,false)
const fixture=JSON.parse(readFileSync(path.join(runtime,'browser-fixture.json'),'utf8'))
const output=process.env.QA_UI_OUTPUT
if(!output)throw Error('QA_UI_OUTPUT required')
mkdirSync(output,{recursive:true})
const { createClient }=createRequire(path.join(source,'backend/package.json'))('@supabase/supabase-js')
const storageKey=createClient('http://127.0.0.1:55991','local-test-storage-key',{auth:{persistSession:false}}).auth.storageKey
assert.ok(storageKey)
const base='http://127.0.0.1:55995',results=[],errors=[]
;(async()=>{
  for(const [engine,type] of [['chromium',chromium],['firefox',firefox]]) {
    const browser=await type.launch({headless:true})
    try {
      for(const width of [1440,390]) {
        const context=await browser.newContext({viewport:{width,height:900}})
        await context.addInitScript(({key,session})=>{if(location.origin==='http://127.0.0.1:55995')localStorage.setItem(key,JSON.stringify(session))},{key:storageKey,session:fixture.session})
        const page=await context.newPage();page.setDefaultTimeout(15000)
        page.on('pageerror',e=>errors.push({engine,width,message:e.message.slice(0,400)}))
        try {
          await page.goto(base+'/posts/'+fixture.postId,{waitUntil:'networkidle'})
          await page.getByText(fixture.rootContent,{exact:true}).waitFor()
          const article=page.locator('article').filter({has:page.getByText(fixture.rootContent,{exact:true})}).last()
          await article.getByRole('button',{name:/^Trả lời/}).click()
          const reply=`QA08 reply ${engine} ${width}`
          await article.getByRole('textbox',{name:'Trả lời QA08 A',exact:true}).fill(reply)
          const [response]=await Promise.all([
            page.waitForResponse(r=>r.url().includes(`/api/posts/${fixture.postId}/comments`)&&r.request().method()==='POST'),
            article.getByRole('button',{name:'Gửi trả lời',exact:true}).click(),
          ])
          assert.equal(response.status(),201)
          const sent=await response.json();assert.equal(sent.data.parent_id,fixture.rootId)
          await page.getByText(reply,{exact:true}).waitFor()
          const [reloaded]=await Promise.all([
            page.waitForResponse(r=>r.url().includes(`/api/posts/${fixture.postId}/comments`)&&r.request().method()==='GET'&&r.status()===200),
            page.reload({waitUntil:'networkidle'}),
          ])
          const persisted=await reloaded.json()
          assert.ok(persisted.data.some(c=>c.id===sent.data.id&&c.parent_id===fixture.rootId&&c.content===reply))
          await page.getByText(reply,{exact:true}).waitFor()
          const rootAfter=page.locator('article').filter({has:page.getByText(fixture.rootContent,{exact:true})}).last()
          assert.equal(await rootAfter.locator('xpath=..').locator('ul').getByText(reply,{exact:true}).count(),1)
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow')
          await page.screenshot({path:path.join(output,`${engine}-${width}-reply-persisted.png`),fullPage:true})
          results.push({case:'C57',engine,width,status:'PASS',postStatus:201,parentPersisted:true,reloadedThroughActualAPI:true})
        } catch(e) {results.push({case:'C57',engine,width,status:'FAIL',reason:String(e.message).slice(0,700)})}
        await context.close()
      }
    } finally {await browser.close()}
  }
})().catch(e=>results.push({case:'C57',status:'BLOCKED_ENVIRONMENT',reason:String(e.message).slice(0,500)})).finally(()=>{
  const report={checkedAt:new Date().toISOString(),scope:'Real authenticated local product UI/API/PostgREST; production build with explicit VITE_COMMENT_REPLIES=true; mock flags false; no hosted access',results,errors}
  report.summary=Object.fromEntries([...new Set(results.map(r=>r.status))].map(s=>[s,results.filter(r=>r.status===s).length]))
  writeFileSync(path.join(output,'results.json'),JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify({summary:report.summary,runtimeErrors:errors.length}))
  if(results.length!==4||results.some(r=>r.status!=='PASS')||errors.length)process.exitCode=1
})

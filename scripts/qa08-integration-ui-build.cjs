// Local test bundle only: private runtime keys stay outside the Git worktree.
const { createHmac } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { spawnSync } = require('node:child_process')
const path = require('node:path')
const work = path.resolve(__dirname,'..'), runtime = path.resolve(work,'../_qa08-b01-runtime')
const owner=JSON.parse(readFileSync(path.join(runtime,'owner.json'),'utf8'))
if(owner.owner!=='QA08-B01'||owner.hostedAccess!==false)throw Error('Local QA08 runtime required')
const config=Object.fromEntries(readFileSync(path.join(runtime,'.env'),'utf8').trim().split('\n').map(line=>{const i=line.indexOf('=');return[line.slice(0,i),line.slice(i+1)]}))
const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
const content=b64({alg:'HS256',typ:'JWT'})+'.'+b64({role:'anon',iss:'qa08-local',exp:Math.floor(Date.now()/1000)+7200})
const anon=content+'.'+createHmac('sha256',config.QA_JWT_SECRET).update(content).digest('base64url')
const env={...process.env,VITE_SUPABASE_URL:'http://127.0.0.1:55991',VITE_SUPABASE_PUBLISHABLE_KEY:anon,VITE_API_URL:'http://127.0.0.1:55994',VITE_USE_MOCK:'false',VITE_USE_MOCK_API:'false',VITE_COMMENT_REPLIES:'true'}
const command=process.platform==='win32'?'cmd.exe':'npm'
const args=process.platform==='win32'?['/d','/s','/c','npm.cmd run build --prefix frontend']:['run','build','--prefix','frontend']
const result=spawnSync(command,args,{cwd:work,env,stdio:'inherit'})
process.exitCode=result.status??1

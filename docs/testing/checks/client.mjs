import fs from 'node:fs'
import assert from 'node:assert/strict'
import ts from './package/lib/typescript.js'
const src='../CampusHub frontend/src/'
const checks=[]
for(const file of fs.readdirSync(src).filter(x=>/\.tsx?$/.test(x)&&!x.endsWith('.d.ts'))){
 const r=ts.transpileModule(fs.readFileSync(src+file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}})
 assert.equal(r.diagnostics.length,0,file)
 if(file==='api.ts') fs.writeFileSync('client-build.mjs',r.outputText.replace('import.meta.env.VITE_API_BASE_URL','undefined'))
 console.log('Transpiled',file)
}
let last,events=0,status=200,store=new Map()
globalThis.window={setTimeout,clearTimeout,localStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)??null,removeItem:k=>store.delete(k)},dispatchEvent:()=>events++}
globalThis.fetch=async (url,o)=>{
 last=[url,o.method,o.body&&JSON.parse(o.body),o.headers['Idempotency-Key'],o.headers.Authorization]
 return Response.json(status===200?{data:{id:25}}:{code:'AUTH_UNAUTHORIZED'},{status})
}
const a=await import('./client-build.mjs')
a.setToken('fixture')
for(const [name,fn,path,body] of [
 ['Cart',()=>a.cart.add(12,'K'),'/cart/items',{itemId:12}],
 ['Submit',()=>a.orders.submit({cartItemIds:[42],tradeZoneId:1},'K'),'/orders',{cartItemIds:[42],tradeZoneId:1}],
 ['Pay',()=>a.orders.pay(25,'K'),'/orders/25/mock-pay',{confirm:true}],
 ['Receipt',()=>a.orders.confirmReceipt(25,'K'),'/orders/25/confirm-receipt',undefined],
 ['Review',()=>a.reviews.createOrder(25,{rating:4},'K'),'/orders/25/reviews',{rating:4}],
 ['Verify',()=>a.swap.verifySwapCode(7,'012345','K'),'/swap-proposals/7/swap-code/verify',{code:'012345'}],
 ['Confirm',()=>a.swap.confirm(7,'K'),'/swap-proposals/7/confirm',{confirm:true}],
 ['Resolve',()=>a.admin.resolveAppeal(8,'APPROVED','ok','K'),'/admin/appeals/8/resolve',{decision:'APPROVED',note:'ok'}]
]){
 const expected=['/api/v1'+path,'POST',body,'K','Bearer fixture']
 const response=await fn()
 assert.deepEqual(last,expected)
 assert.equal(response.id,25)
 checks.push([name,expected,last])
}
status=401
await assert.rejects(a.auth.login('test','sample'),{status:401})
assert.equal(a.getToken(),'fixture')
assert.equal(events,0)
checks.push(['Login 401','preserve existing session','preserve existing session'])
await assert.rejects(a.auth.me(),{status:401})
assert.equal(a.getToken(),null)
assert.equal(events,1)
checks.push(['Session 401','clear and dispatch once','clear and dispatch once'])
fs.writeFileSync('client-results.json',JSON.stringify(checks,null,2))
console.log(checks.length,'mock client checks passed')

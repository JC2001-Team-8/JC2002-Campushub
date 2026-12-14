const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const web = path.resolve(process.argv[2] || 'frontend');
const ts = require(process.argv[3] ? path.resolve(process.argv[3]) : path.join(web,'node_modules/typescript'));
const source = fs.readFileSync(path.join(web,'src/App.tsx'),'utf8');
const file = ts.createSourceFile('App.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const vars = new Map();
function collect(n) {
  if (ts.isVariableDeclaration(n) && n.initializer) {
    const name = n.name.getText(file);
    if (!vars.has(name)) vars.set(name,[]);
    vars.get(name).push(n.initializer.getText(file));
  }
  ts.forEachChild(n,collect);
}
collect(file);
function load(names, env={}) {
  const statements = names.split(' ').map(name=>{
    const values = vars.get(name) || [];
    assert.equal(values.length,1,'Expected one declaration of '+name);
    return 'var '+name+' = '+values[0]+';';
  });
  const js = ts.transpileModule(statements.join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js,env,{timeout:1500});
  return env;
}
const ui = load('apiProposalStatusToUi apiProposalToUi apiItemStatusToUi apiOrderStatusToUi',
  {API_PLACEHOLDER_IMAGE:'fixture',API_CONDITION_LABELS:{}});
const user={id:2,username:'A',tradeZoneIds:[1]};
function proposal(status, extra={}) {
  return ui.apiProposalToUi({id:41,proposer:{id:2},target:{id:3},status,...extra},user,()=> 'Campus A');
}
let failures=0;
async function test(name,fn) {
  try {await fn(); console.log('PASS '+name);}
  catch(e){ failures++;console.log('FAIL '+name+' | '+e.message);}
}
async function checkout(previous, failCart=false, split=true) {
  const trace=[];
  const state=load('refreshOrders submitOrder',{
    apiReady:true,user,selectedOrderId:previous,orderLock:{current:false},orderKeys:{current:{}},
    cart:[{productId:1,cartItemId:18,quantity:1},{productId:2,cartItemId:15,quantity:1}],
    cartLines:[{product:{tradeZoneId:1}}],activeBanFor:()=>false,getAvailableStock:()=>1,
    setOrderSubmitting:()=>{},window:{scrollTo:()=>{}},refreshCart:async()=>{if(failCart) throw Error("cart unavailable")},
    api:{newIdempotencyKey:()=> 'fixture',orders:{
      submit:async()=>{trace.push('created 2');return {orders:[{id:10},{id:11}],split,orderCount:2};},
      detail:async id=>{trace.push('refresh '+id);if (id === 6) throw Error('AUTH_NOT_RESOURCE_OWNER'); return {id};;}
    }},
    setSelectedOrderId:id=>trace.push('selected '+id), setView:v=>trace.push('view '+v),showNotice:m=>trace.push(m),
    handleApiError:(e,label)=>trace.push(label+' '+e.message)
  });
  await state.submitOrder();
  return trace.join(' -> ');
}
(async()=>{
  await test('PUR-07 sold listing must not be active',()=>assert.equal(ui.apiItemStatusToUi('SOLD'),'Sold'));
  for(const previous of ['6','8']) await test('PUR-10 split order with previous='+previous,async()=>{
    const trace=await checkout(previous);
    assert.ok(trace.includes('view orders')&&trace.includes('selected null')&&!trace.includes('refresh ')&&!trace.includes('AUTH_NOT_RESOURCE_OWNER'),trace);
  });
  await test('PUR-10 cart failure after commit',async()=>{
    const trace=await checkout('8',true,false);
    assert.ok(trace.includes('selected 10') && trace.includes('Order created.') && !trace.includes('提交订单失败'),trace);
  });
  await test('PUR-07 only IN_SALE is active',()=>{
    for(const s of ['DRAFT','IN_SALE','RESERVED','SWAPPING','SOLD','OFF_SHELF','BANNED'])
      assert.equal(ui.apiItemStatusToUi(s)==='Active',s==='IN_SALE');
  });
  await test('SWP-11 expiry copy matches stock release',()=>{
    assert.ok(source.includes('This proposal has expired. The reserved items have been released.'));
    assert.ok(!source.includes('Items were never reserved.'));
  });
  const completed=proposal('COMPLETED',{myReviewed:true});
  await test('SWP-08 duplicate guard after local state reset',()=>{
    const reloaded=load('exchangeReviewTarget',{user,apiReady:true,submittedExchangeReviews:{}});
    assert.equal(reloaded.exchangeReviewTarget(proposal('COMPLETED',{myReviewed:false})).reviewed,false);
    assert.equal(reloaded.exchangeReviewTarget(completed).reviewed,true,'review flag lost when local state resets');
  });
  process.exitCode=failures?1:0;
})().catch(e=>{console.error(e);process.exitCode=2;});



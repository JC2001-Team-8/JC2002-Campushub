// Run from repo root after installing the frontend's locked dependencies.
// node docs/testing/checks/workflow-boundaries.cjs "CampusHub frontend"
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const web = path.resolve(process.argv[2] || 'CampusHub frontend');
const ts = require(path.join(web,'node_modules/typescript'));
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
function verify(p) {
  return load('codeVerified codeExpired canVerify',{proposal:p,now:1000}).canVerify;
}
let failures=0;
async function test(name,fn) {
  try {await fn(); console.log('PASS '+name);}
  catch(e){ failures++;console.log('FAIL '+name+' | '+e.message);}
}
async function checkout(previous) {
  const trace=[];
  const state=load('refreshOrders submitOrder',{
    apiReady:true,user,selectedOrderId:previous,orderLock:{current:false},orderKeys:{current:{}},
    cart:[{productId:1,cartItemId:18,quantity:1},{productId:2,cartItemId:15,quantity:1}],
    cartLines:[{product:{tradeZoneId:1}}],activeBanFor:()=>false,getAvailableStock:()=>1,
    setOrderSubmitting:()=>{},window:{scrollTo:()=>{}},refreshCart:async()=>{},
    api:{newIdempotencyKey:()=> 'fixture',orders:{
      submit:async()=>{trace.push('created 2');return {orders:[{id:10},{id:11}],split:true,orderCount:2};},
      detail:async id=>{trace.push('refresh '+id);throw Error('AUTH_NOT_RESOURCE_OWNER');}
    }},
    setSelectedOrderId:id=>trace.push('selected '+id), setView:()=>{},showNotice:()=>trace.push('notice'),
    handleApiError:(e,label)=>trace.push(label+' '+e.message)
  });
  await state.submitOrder();
  return trace.join(' -> ');
}
(async()=>{
  await test('SWP-10 original and single-item counter',()=>{
    assert.equal(proposal('COUNTERED').status,'Countered');
    const p=proposal('PENDING',{id:42,parentProposalId:41,counterDepth:1,canCounter:false,
      wantItems:[{itemId:11,titleSnapshot:'A1',priceSnapshot:'30.00'}]});
    assert.equal(p.rootId,'41');assert.equal(p.version,2);assert.equal(p.canCounter,false);
    assert.equal(p.requested.length,1);assert.equal(p.requested[0].productId,11);
  });
  await test('SWP-11 expired proposal',()=>{
    const p=proposal('EXPIRED',{expiresAt:'2026-12-13T00:00:00Z'});
    assert.equal(p.status,'Expired');assert.equal(p.expiresAt,Date.UTC(2026,11,13));assert.equal(verify(p),false);
  });
  await test('GOV-05 cancelled proposal with expired code',()=>{
    const p=proposal('CANCELLED',{swapCode:{status:'EXPIRED',code:'fixture'}});
    assert.equal(p.status,'Cancelled');assert.equal(verify(p),false);
  });
  for (const [status,expiry,expected] of [['ISSUED',1001,true],['ISSUED',1000,false],['VERIFIED',1001,false],['EXPIRED',1001,false]]) {
    await test('SWP-05/06 '+status+' expiry='+expiry+' now=1000',()=>{
      const p=proposal('ACCEPTED',{swapCode:{status,code:'fixture',expiresAt:new Date(expiry).toISOString()}});
      assert.equal(verify(p),expected);
    });
  }
  await test('PUR-09 order timeout',()=>assert.equal(ui.apiOrderStatusToUi('TIMEOUT_CANCELLED'),'Expired'));
  await test('GOV-10 off shelf',()=>assert.equal(ui.apiItemStatusToUi('OFF_SHELF'),'Delisted'));
  await test('PUR-07 sold listing must not be active',()=>assert.notEqual(ui.apiItemStatusToUi('SOLD'),'Active'));
  for(const previous of [null,'8']) await test('PUR-10 split order with previous='+previous,async()=>{
    const trace=await checkout(previous);
    assert.ok(trace.includes('selected 10')&&!trace.includes('AUTH_NOT_RESOURCE_OWNER'),trace);
  });
  const reviewState=load('exchangeReviewTarget submitReview',{
    apiReady:true,user,reviews:[],submittedExchangeReviews:{},
    reviewTarget:{transactionType:'exchange',transactionId:'41',counterpartyId:'seller-3'},
    api:{newIdempotencyKey:()=> 'fixture',swap:{createReview:async(id,payload)=>{
      assert.equal(id,41);assert.equal(payload.rating,5);assert.equal(payload.content,'Book received');
    }}},refreshProposals:async()=>{},setReviewTarget:()=>{},setView:()=>{},
    window:{scrollTo:()=>{}},showNotice:()=>{},
    setSubmittedExchangeReviews:update=>{reviewState.submittedExchangeReviews=update(reviewState.submittedExchangeReviews);}
  });
  const completed=proposal('COMPLETED');
  await test('SWP-08 before completion',()=>assert.equal(reviewState.exchangeReviewTarget(proposal('ACCEPTED')),null));
  await test('SWP-08 unrelated account cannot review',()=>{
    const other=load('exchangeReviewTarget',{user:{username:'outsider'},apiReady:true,submittedExchangeReviews:{}});
    assert.equal(other.exchangeReviewTarget(completed),null);
  });
  await test('SWP-08 successful response in same session',async()=>{
    assert.equal(await reviewState.submitReview(5,[],'Book received'),'');
    assert.equal(reviewState.exchangeReviewTarget(completed).reviewed,true);
  });
  await test('SWP-08 duplicate guard after local state reset',()=>{
    const reloaded=load('exchangeReviewTarget',{user,apiReady:true,submittedExchangeReviews:{}});
    assert.equal(reloaded.exchangeReviewTarget(completed).reviewed,true,'review flag lost when local state resets');
  });
  process.exitCode=failures?1:0;
})().catch(e=>{console.error(e);process.exitCode=2;});

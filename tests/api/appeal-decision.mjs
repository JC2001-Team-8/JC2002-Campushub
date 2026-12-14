// Node 22. Run from the repository root. Only the transport and React runtime are simulated.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root = resolve(process.argv[2] || 'frontend');
const ts = (await import('node:url')).pathToFileURL(resolve(process.argv[3] || root+'/node_modules/typescript/lib/typescript.js'));
const T = (await import(ts)).default;
const read = name => readFileSync(root+'/src/'+name,'utf8');
const compile = (source,fileName) => T.transpileModule(source,{fileName,compilerOptions:{
  target:T.ScriptTarget.ES2022,module:T.ModuleKind.ESNext,jsx:T.JsxEmit.React,jsxFactory:'element'
}}).outputText;
const client = compile(read('api.ts'),'api.ts').replace('import.meta.env.VITE_API_BASE_URL','undefined');
const api = await import('data:text/javascript;base64,'+Buffer.from(client).toString('base64'));
const calls=[];
globalThis.window={setTimeout,clearTimeout,localStorage:{getItem:()=> 'fixture'}};
globalThis.fetch=async (url,options)=>{
  calls.push([url,options.method,JSON.parse(options.body),options.headers['Idempotency-Key']]);
  return Response.json({data:{id:3,status:'REJECTED'}});
};
const functions=[];
for (const name of ['AdminBackend.tsx','backendViews.tsx']) {
  const file=T.createSourceFile(name,read(name),T.ScriptTarget.Latest,true);
  for (const n of file.statements) if (T.isFunctionDeclaration(n) &&
    ['Appeals','DecisionForm','ReasonForm'].includes(n.name?.text))
    functions.push(n.getText(file).replace(/^export /,''));
}
const element=(type,props,...children)=>({type,props,children});
function find(node,type){
  if(node?.type===type) return node;
  return node?.children?.map(c=>find(c,type)).find(Boolean);
}
const state=[];
let index;
function useState(value){
  const slot=index++;
  if(!(slot in state)) state[slot]=value;
  return [state[slot],v=>state[slot]=typeof v==='function'?v(state[slot]):v];
}
const key={current:null};
const env={api,element,useState,useRef:()=>key,card:'',field:'',action:'',
  RequestState:'state',AppealDetails:'details',PagedResults:'page',errorMessage:String};
const {Appeals,DecisionForm,ReasonForm}=Function(...Object.keys(env),
  compile(functions.join('\n'),'forms.tsx')+'\nreturn {Appeals,DecisionForm,ReasonForm}')( ...Object.values(env));
function render(status='SUBMITTED'){
  index=0;
  const row=Appeals().props.render({id:3,status});
  const form=find(row,DecisionForm);
  if(!form) return null;
  const decision=DecisionForm(form.props);
  return [find(decision,'select'),ReasonForm(find(decision,ReasonForm).props)];
}
const change=(node,value)=>node.props.onChange({target:{value}});
const submit=form=>form.props.onSubmit({preventDefault(){}});
assert.equal(render('REJECTED'),null);
console.log('PASS no decision form for resolved appeal');
change(render()[0],'negative');
change(find(render()[1],'textarea'),'   ');
submit(render()[1]);
assert.equal(calls.length,0);
console.log('PASS whitespace reason sends no request');
change(find(render()[1],'textarea'),'  evidence reviewed  ');
submit(render()[1]);
await new Promise(r=>setImmediate(r));
assert.equal(calls.length,1);
assert.deepEqual(calls[0].slice(0,3),['/api/v1/admin/appeals/3/resolve','POST',
  {decision:'REJECTED',note:'evidence reviewed'}]);
assert.ok(calls[0][3]?.length>=8);
console.log('PASS reject sends trimmed note, decision and idempotency key');
assert.equal(state[0],1);
assert.equal(find(render()[1],'textarea').props.value,'');
console.log('PASS successful response clears note and increments revision once');

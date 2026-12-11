// Dependency-free controller checks. DOM and API mocks; not browser/real-backend tests.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('..', import.meta.url));
const python=process.env.CORESENSE_PYTHON || (process.platform==='win32' ? 'python' : 'python3');
const render=spawnSync(python, ['-c', `
import json
from app import app
client=app.test_client()
paths=[p+q for p in ('/','/overview','/scenario','/feedback','/completion') for q in ('','?mode=demo')]
print(json.dumps({p:client.get(p).get_data(as_text=True) for p in paths}))
`], {cwd:root,encoding:'utf8'});
if(render.status!==0) throw new Error(render.stderr || 'Python with Flask is required to render test fixtures.');
const rendered=JSON.parse(render.stdout);
const key='coresense.frontend.v1';
const scenario=JSON.parse(await readFile(root+'/static/demo/scenario.json','utf8'));
const examples=JSON.parse(await readFile(root+'/static/demo/feedback.json','utf8'));
const sources={};
for(const file of ['shared.js','game.js','overview.js','feedback.js','completion.js']) {
  sources[file]=await readFile(root+'/static/js/'+file,'utf8');
  new vm.Script(sources[file],{filename:file});
  assert(!sources[file].includes('innerHTML'));
}
class Element {
  constructor(tag,attrs,doc){
    this.tag=tag; this.attrs=attrs; this.doc=doc; this.id=attrs.id;
    this.hidden='hidden' in attrs; this.disabled='disabled' in attrs;
    this.checked='checked' in attrs; this.value=attrs.value||'';
    this.type=attrs.type||''; this.name=attrs.name||'';
    this.className=attrs.class||''; this.textContent=''; this.children=[]; this.events={};
    this.dataset={}; this.returnValue='';
    for(const [k,v] of Object.entries(attrs)) if(k.startsWith('data-'))
      this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;
    this.classList={
      add:(...items)=>{this.className=[...new Set([...this.className.split(' ').filter(Boolean),...items])].join(' ');},
      remove:(item)=>{this.className=this.className.split(' ').filter(x=>x!==item).join(' ');},
      contains:(item)=>this.className.split(' ').includes(item)
    };
  }
  addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
  async emit(type,extras={}){for(const fn of this.events[type]||[]) await fn({currentTarget:this,preventDefault(){},...extras});}
  focus(){this.doc.activeElement=this;}
  setAttribute(k,v){this.attrs[k]=v;}
  append(...children){this.children.push(...children);}
  querySelector(selector){return this.doc.querySelector(selector);}
  reset(){for(const e of this.doc.elements)if(e.type==='radio')e.checked=false;}
  showModal(){this.open=true;}
}
async function load(path,store=new Map(),api=null){
  const html=rendered[path]; assert(html, 'Missing rendered fixture '+path);
  const doc={elements:[],activeElement:null};
  doc.createElement=(tag)=>{const e=new Element(tag,{},doc);doc.elements.push(e);return e;};
  for(const match of html.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)){
    const attrs={};
    for(const a of match[2].matchAll(/([\w:-]+)(?:="([^"]*)")?/g))attrs[a[1]]=a[2]??'';
    doc.elements.push(new Element(match[1],attrs,doc));
  }
  doc.body=doc.elements.find(e=>e.tag==='body');
  doc.getElementById=(id)=>doc.elements.find(e=>e.id===id)||null;
  function match(e,s){
    if(s.startsWith('#'))return e.id===s.slice(1);
    if(s.startsWith('.'))return e.className.split(' ').includes(s.slice(1));
    if(s==='input[name="option_id"]:checked')return e.name==='option_id'&&e.checked;
    if(s.startsWith('['))return s.slice(1,-1) in e.attrs;
    return false;
  }
  doc.querySelectorAll=(s)=>doc.elements.filter(e=>s.split(',').some(x=>match(e,x.trim())));
  doc.querySelector=(s)=>doc.querySelectorAll(s)[0]||null;
  const nav=[],requests=[];
  const win={getComputedStyle:()=>({gridTemplateColumns:"210px"}),location:{assign:(url)=>nav.push(url),reload:()=>nav.push('reload')},setTimeout,clearTimeout,addEventListener(){}};
  const context=vm.createContext({window:win,document:doc,sessionStorage:{
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)
  },crypto:webcrypto,AbortController,fetch:async(url,options)=>{
    requests.push({url,options});
    if(api&&url.includes('/api/'))return api(url,options);
    if(url.endsWith('/demo/scenario.json'))return Response.json(scenario);
    if(url.endsWith('/demo/feedback.json'))return Response.json(examples);
    return Response.json({error:'API not implemented'},{status:404});
  }});
  for(const e of doc.elements.filter(e=>e.tag==='script')){
    const file=e.attrs.src.split('/').at(-1);
    if(sources[file])await new vm.Script(sources[file],{filename:file}).runInContext(context);
  }
  return {doc,store,nav,requests,game:win.CoreSense,get:id=>doc.getElementById(id)};
}
async function start(env){
  const c=env.get('simulation-acknowledgement');
  assert.equal(c.checked,false);assert.equal(env.get('start-game-button').disabled,true);
  c.checked=true;await c.emit('change');await env.get('start-game-button').emit('click');
}
async function choose(env,id){
  const radios=env.doc.elements.filter(e=>e.type==='radio');
  for(const r of radios)r.checked=r.value===id;
  await env.get('scenario-choices').emit('change');
}
export async function runChecks(){
 const report=[];
 for(const [id,result] of Object.entries(examples)){
  const store=new Map(); let env=await load('/?mode=demo',store);await start(env);
  assert.equal(env.nav.at(-1),'/overview?mode=demo');
  const firstRun=JSON.parse(store.get(key)).run.run_id;
  assert.equal((await env.game.loadRun())?.result ?? null,null);
  assert(!JSON.stringify(JSON.parse(store.get(key)).run.scenario).includes('"score"'));
  env=await load('/scenario?mode=demo',store);
  assert.equal(env.doc.activeElement.id,'scenario-title');
  assert(env.doc.elements.filter(e=>e.type==='radio').every(e=>!e.checked));
  assert.equal(env.get('confirm-choice-button').disabled,true);
  const displayed=env.get('choice-options').children;
  const savedChoices=JSON.parse(store.get(key)).run.scenario.choices;
  assert.deepEqual(displayed.map(label=>label.children[0].value),savedChoices.map(choice=>choice.id));
  displayed.forEach((label,index)=>assert.equal(label.children[1].textContent,
    String.fromCharCode(65+index)+'. '+savedChoices[index].text));
  await choose(env,id);assert.equal(env.get('confirm-choice-button').disabled,false);
  await env.get('scenario-choice-form').emit('submit');
  assert.equal(env.nav.at(-1),'/feedback?mode=demo');
  const count=env.requests.length;
  await env.get('scenario-choice-form').emit('submit');assert.equal(env.requests.length,count);
  assert.equal((await env.game.loadRun())?.result?.score,result.score);
  for(let refresh=0;refresh<2;refresh++){
   env=await load('/feedback?mode=demo',store);
   assert.equal(env.get('feedback-screen').hidden,false);
   assert.equal(env.get('outcome-label').textContent,id==='A'?'Safe':id==='B'?'Risky':'Harmful');
   assert.equal(env.get('feedback-consequence').textContent,result.consequence);
   assert.equal(env.get('consequence-title').textContent,result.outcome==='safe'?'What happened next':'What this choice could lead to');
   assert.equal(env.get('feedback-warning-signs').children.length,3);
   assert.equal(env.get('feedback-score').textContent,String(result.score));
   assert.equal(env.get('feedback-next-time').textContent,result.next_time);
   env=await load('/completion?mode=demo',store);
   assert.equal(env.get('final-score').textContent,String(result.score));
   assert.equal(env.get('completion-screen').hidden,false);
  }
  await env.get('completion-return-to-start').emit('click');
  assert(!store.has(key));
  env=await load('/?mode=demo',store);await start(env);
  assert.notEqual(JSON.parse(store.get(key)).run.run_id,firstRun);
  assert.equal((await env.game.loadRun())?.result ?? null,null);
  const missing=await load('/feedback?mode=demo',store);
  assert.equal(missing.get('missing-result').hidden,false);
  report.push('DEMO '+id+': navigation, '+result.outcome+', '+result.score+'/10, refresh, duplicate guard and fresh-run clearing passed');
 }
 for(const path of ['/scenario?mode=demo','/feedback?mode=demo','/completion?mode=demo']){
  const env=await load(path);assert.equal(env.get('missing-result').hidden,false);
 }
 let damaged=new Map([[key,'not json']]);
 let env=await load('/completion?mode=demo',damaged);
 assert.equal(env.get('missing-result').hidden,false);assert.equal(env.get('final-score').textContent,'');
 report.push('Missing and malformed session data: return-to-start state, no invented score');
 let runNumber=0;
 const runs=new Map();
 const api=async(url,options)=>{
  if(url.endsWith('/api/start')){
   const run_id='server-run-'+(++runNumber);
   runs.set(run_id,null);
   return Response.json({run_id,scenario});
  }
  const body=JSON.parse(options.body);
  if(url.endsWith('/api/leave')){
   runs.delete(body.run_id);
   return new Response(null,{status:204});
  }
  if(url.endsWith('/api/run')){
   if(!runs.has(body.run_id)) return Response.json({error:'Unknown run'},{status:404});
   const result=runs.get(body.run_id);
   return Response.json({run_id:body.run_id,scenario,result,position:1,total:1,complete:Boolean(result),
    progress:{earned:result?.score??0,possible:10,completed:result?1:0},
    overview:[{id:scenario.id,title:scenario.title,channel:'email',result}],
    summary:result?{score:result.score,maximum:10,results:[{...result,title:scenario.title}]}:null});
  }
  assert(url.endsWith('/api/answer'));
  assert.deepEqual(Object.keys(body).sort(),['option_id','run_id','scenario_id']);
  const result=examples[body.option_id];
  runs.set(body.run_id,result);
  return Response.json(result);
 };
 const liveStore=new Map();
 env=await load('/',liveStore,api);await start(env);
 assert.equal(env.nav.at(-1),'/overview');
 env=await load('/overview',liveStore,api);
 assert.equal(env.get('overview-progress-label').textContent,'0 of 1 completed');
 env=await load('/scenario',liveStore,api);await choose(env,'B');
 await env.get('scenario-choice-form').emit('submit');assert.equal(env.nav.at(-1),'/feedback');
 env=await load('/completion',liveStore,api);assert.equal(env.get('final-score').textContent,'4');
 assert(!liveStore.get(key).includes('"score"'));
 await env.get('completion-return-to-start').emit('click');
 assert(!liveStore.has(key));
 env=await load('/',liveStore,api);await start(env);
 assert.equal(runNumber,2);assert.equal((await env.game.loadRun()).result,null);
 report.push('MOCK API: overview, identifier-only answer, score read from server and fresh replay');

 const stale=JSON.stringify({mode:'api',run:{run_id:'stale'}});
 const failStore=new Map([[key,stale]]);
 env=await load('/',failStore,()=>Response.json({error:'API unavailable'},{status:503}));await start(env);
 assert.equal(env.nav.length,0);assert(!failStore.has(key));assert(env.get('start-status').textContent.includes('503'));
 assert(!env.requests.some(x=>x.url.includes('/demo/')));
 report.push('MOCK failed start clears stale run and never falls back to demo');

 env=await load('/scenario',liveStore,(url,options)=>url.endsWith('/api/answer')
  ?Response.json({error:'Try later'},{status:503}):api(url,options));
 await choose(env,'C');await env.get('scenario-choice-form').emit('submit');
 assert.equal(env.nav.length,0);assert.equal(env.get('confirm-choice-button').disabled,false);
 assert(!env.requests.some(x=>x.url.includes('/demo/')));
 report.push('MOCK failed answer stays on scenario and allows retry');

 let release;const wait=new Promise(r=>release=r);let answerCalls=0;
 env=await load('/scenario',liveStore,async(url,options)=>{
  if(url.endsWith('/api/answer')){answerCalls++;await wait;}
  return api(url,options);
 });
 await choose(env,'C');
 const first=env.get('scenario-choice-form').emit('submit');await env.get('scenario-choice-form').emit('submit');
 assert.equal(answerCalls,1);assert.equal(env.get('confirm-choice-button').disabled,true);assert.equal(env.nav.length,0);
 release();await first;assert.equal(env.nav.at(-1),'/feedback');
 report.push('MOCK pending answer blocks duplicate clicks until accepted');

 const conflictStore=new Map();
 env=await load('/',conflictStore,api);await start(env);
 let conflicts=0;
 let reviewedScenario;
 env=await load('/scenario',conflictStore,(url,options)=>{
  const body=JSON.parse(options.body);
  if(url.endsWith('/api/answer')){
   conflicts++;
   runs.set(body.run_id,examples.A);
   return Response.json({error:'This scenario has already been answered.'},{status:409});
  }
  if(url.endsWith('/api/select')){
   reviewedScenario=body.scenario_id;
   return Response.json({result:runs.get(body.run_id)});
  }
  return api(url,options);
 });
 await choose(env,'C');
 await env.get('scenario-choice-form').emit('submit');
 assert.equal(env.get('scenario-screen').hidden,true);
 assert.equal(env.get('already-answered').hidden,false);
 assert.equal(env.doc.activeElement.id,'already-answered-title');
 assert.equal(env.get('confirm-choice-button').disabled,true);
 assert.equal(env.get('confirm-choice-button').textContent.includes('Retry'),false);
 await env.get('scenario-choice-form').emit('submit');assert.equal(conflicts,1);
 await env.get('review-recorded-choice').emit('click');
 assert.equal(reviewedScenario,scenario.id);
 assert.equal(env.nav.at(-1),'/feedback');
 const originalFeedback=await load('/feedback',conflictStore,api);
 assert.equal(originalFeedback.get('feedback-score').textContent,'10');
 report.push('UI-10/D02: duplicate 409 locks the form and opens the original feedback');

 env=await load('/completion',liveStore,api);
 await env.get('completion-return-to-start').emit('click');
 assert(!liveStore.has(key));
 const refreshed=await load('/completion',liveStore,api);assert.equal(refreshed.get('missing-result').hidden,false);
 report.push('MOCK Return to start clears old results');

 const leaveStore=new Map();
 env=await load('/',leaveStore,api);await start(env);
 const leaveId=JSON.parse(leaveStore.get(key)).run.run_id;
 env=await load('/overview',leaveStore,api);
 await env.get('header-leave-button').emit('click');
 assert.equal(env.get('dialog-leave-button').hidden,false);
 env.get('information-dialog').returnValue='leave';
 await env.get('information-dialog').emit('close');
 assert.equal(env.nav.at(-1),'/');
 assert(!leaveStore.has(key));assert(!runs.has(leaveId));
 assert.equal(env.get('left-session-screen'),null);
 report.push('Leave confirmation: direct return to start, cleared run');
 return report;
}

console.log((await runChecks()).join('\n'));

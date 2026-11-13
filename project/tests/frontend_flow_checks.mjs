// Dependency-free controller checks. DOM and API mocks; not browser/real-backend tests.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('..', import.meta.url));
const render=spawnSync('python3', ['-c', `
import json
from app import app
client=app.test_client()
paths=[p+q for p in ('/','/scenario','/feedback','/completion') for q in ('','?mode=demo')]
print(json.dumps({p:client.get(p).get_data(as_text=True) for p in paths}))
`], {cwd:root,encoding:'utf8'});
if(render.status!==0) throw new Error(render.stderr || 'Python with Flask is required to render test fixtures.');
const rendered=JSON.parse(render.stdout);
const key='coresense.frontend.v1';
const scenario=JSON.parse(await readFile(root+'/static/demo/scenario.json','utf8'));
const examples=JSON.parse(await readFile(root+'/static/demo/feedback.json','utf8'));
const sources={};
for(const file of ['shared.js','game.js','feedback.js','completion.js']) {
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
  const win={location:{assign:(url)=>nav.push(url),reload:()=>nav.push('reload')},setTimeout,clearTimeout,addEventListener(){}};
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
    if(sources[file])new vm.Script(sources[file],{filename:file}).runInContext(context);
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
  assert.equal(env.nav.at(-1),'/scenario?mode=demo');
  const firstRun=env.game.readState().run.run_id;
  assert.equal(env.game.getResult(),null);
  assert(!JSON.stringify(env.game.readState().run.scenario).includes('"score"'));
  env=await load('/scenario?mode=demo',store);
  assert.equal(env.doc.activeElement.id,'scenario-title');
  assert(env.doc.elements.filter(e=>e.type==='radio').every(e=>!e.checked));
  assert.equal(env.get('confirm-choice-button').disabled,true);
  await choose(env,id);assert.equal(env.get('confirm-choice-button').disabled,false);
  await env.get('scenario-choice-form').emit('submit');
  assert.equal(env.nav.at(-1),'/feedback?mode=demo');
  const count=env.requests.length;
  await env.get('scenario-choice-form').emit('submit');assert.equal(env.requests.length,count);
  assert.equal(env.game.getResult().score,result.score);
  for(let refresh=0;refresh<2;refresh++){
   env=await load('/feedback?mode=demo',store);
   assert.equal(env.get('feedback-screen').hidden,false);
   assert.equal(env.get('outcome-label').textContent,id==='A'?'Safe':id==='B'?'Risky':'Harmful');
   assert.equal(env.get('feedback-consequence').textContent,result.consequence);
   assert.equal(env.get('feedback-warning-signs').children.length,3);
   assert.equal(env.get('feedback-score').textContent,String(result.score));
   assert.equal(env.get('feedback-next-time').textContent,result.next_time);
   env=await load('/completion?mode=demo',store);
   assert.equal(env.get('final-score').textContent,String(result.score));
   assert.equal(env.get('completion-screen').hidden,false);
  }
  await env.get('practise-again-button').emit('click');
  assert.notEqual(env.game.readState().run.run_id,firstRun);
  assert.equal(env.game.getResult(),null);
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
 let runNumber=0;const apiCalls=[];
 const api=async(url,options)=>{
  apiCalls.push({url,options});
  if(url.endsWith('/api/start'))return Response.json({run_id:'server-run-'+(++runNumber),scenario});
  const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body).sort(),['option_id','run_id','scenario_id']);
  return Response.json(examples[body.option_id]);
 };
 const store=new Map();env=await load('/',store,api);await start(env);
 assert.equal(env.game.readState().run.run_id,'server-run-1');
 env=await load('/scenario',store,api);await choose(env,'B');
 await env.get('scenario-choice-form').emit('submit');assert.equal(env.nav.at(-1),'/feedback');
 env=await load('/completion',store,api);assert.equal(env.get('final-score').textContent,'4');
 await env.get('practise-again-button').emit('click');
 assert.equal(runNumber,2);assert.equal(env.game.readState().run.run_id,'server-run-2');assert.equal(env.game.getResult(),null);
 report.push('MOCK API contract: accepted response display; exact answer fields without a score; Practise again calls start again');
 const stale=JSON.stringify({mode:'api',run:{run_id:'stale',scenario},result:{run_id:'stale',scenario_id:scenario.id,option_id:'A',feedback:examples.A}});
 const failStore=new Map([[key,stale]]);
 env=await load('/',failStore,()=>Response.json({error:'API unavailable'},{status:503}));await start(env);
 assert.equal(env.nav.length,0);assert.equal(env.game.readState(),null);assert(env.get('start-status').textContent.includes('503'));
 assert(!env.requests.some(x=>x.url.includes('/demo/')));
 report.push('MOCK failed start: clears stale result, reports error and does not fall back to demo');
 const answerStore=new Map([[key,JSON.stringify({mode:'api',run:{run_id:'test-run',scenario},result:null})]]);
 env=await load('/scenario',answerStore,()=>Response.json({error:'Try later'},{status:503}));await choose(env,'C');
 await env.get('scenario-choice-form').emit('submit');
 assert.equal(env.nav.length,0);assert.equal(env.game.getResult(),null);assert.equal(env.get('confirm-choice-button').disabled,false);
 assert(!env.requests.some(x=>x.url.includes('/demo/')));
 report.push('MOCK failed answer: remains on scenario, reports error, allows explicit retry, never opens demo feedback');
 let release;const wait=new Promise(r=>release=r);let answerCalls=0;
 env=await load('/scenario',answerStore,async()=>{answerCalls++;await wait;return Response.json(examples.C);});await choose(env,'C');
 const first=env.get('scenario-choice-form').emit('submit');await env.get('scenario-choice-form').emit('submit');
 assert.equal(answerCalls,1);assert.equal(env.get('confirm-choice-button').disabled,true);assert.equal(env.nav.length,0);
 release();await first;assert.equal(env.nav.at(-1),'/feedback');
 report.push('MOCK pending answer: duplicate clicks blocked; navigation waits for successful response');
 env=await load('/completion',answerStore,()=>Response.json({error:'Cannot start'},{status:503}));
 await env.get('practise-again-button').emit('click');
 assert.equal(env.game.getResult(),null);assert.equal(env.doc.querySelector('.final-score').hidden,true);
 const refreshed=await load('/completion',answerStore,api);assert.equal(refreshed.get('missing-result').hidden,false);
 report.push('MOCK failed restart: old score hidden, old result removed, refresh cannot resurrect it');
 return report;
}

console.log((await runChecks()).join('\n'));

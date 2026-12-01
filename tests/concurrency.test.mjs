import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PlanStore} from '../dist/store.js';
test('simultaneous writers: one commit and one revision conflict',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'plan-concurrency-')),file=join(dir,'plans.db'),s=new PlanStore(file);
 t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true})});
 const p=s.create('w',{project:'p',path:'/p',goal:'g',updated_agent:'initial'});
 const gate=new SharedArrayBuffer(4),view=new Int32Array(gate);
 const code=`const {parentPort,workerData}=require('node:worker_threads');(async()=>{const {PlanStore}=await import(workerData.module);const s=new PlanStore(workerData.file);parentPort.postMessage({ready:true});Atomics.wait(new Int32Array(workerData.gate),0,0);try{const p=s.update('w',{plan_id:workerData.id,expected_revision:1,updated_agent:workerData.agent,summary:workerData.agent});parentPort.postMessage({revision:p.revision})}catch(e){parentPort.postMessage({code:e.code})}finally{s.close()}})().catch(e=>{throw e})`;
 function worker(agent){const w=new Worker(code,{eval:true,workerData:{module:new URL('../dist/store.js',import.meta.url).href,file,id:p.plan_id,gate,agent}});let ready;const initialized=new Promise(r=>ready=r);let done;const result=new Promise((r,j)=>{done=r;w.on('error',j);w.on('exit',c=>{if(c!==0)j(new Error('worker exit '+c))});w.on('message',m=>m.ready?ready():done(m))});const exited=new Promise(r=>w.on('exit',r));return {initialized,result,exited,w}}
 const a=worker('a'),b=worker('b');try{await Promise.all([a.initialized,b.initialized]);Atomics.store(view,0,1);Atomics.notify(view,0,2);const results=await Promise.all([a.result,b.result]);assert.equal(results.filter(x=>x.revision===2).length,1);assert.equal(results.filter(x=>x.code==='REVISION_CONFLICT').length,1);assert.equal(s.get('w',p.plan_id).revision,2);await Promise.all([a.exited,b.exited])}finally{await Promise.all([a.w.terminate(),b.w.terminate()])}
});

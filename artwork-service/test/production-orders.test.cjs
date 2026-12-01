'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {makeApp,environment}=require('../src/server.cjs');
const {available}=require('../src/production-orders.cjs');
const baseConfig=root=>({dataDir:root,bindSecret:'b'.repeat(40),staffSecret:'s'.repeat(40),origins:['https://crosstalkrecords.github.io'],
 publicOrigin:'https://candidate.example',mode:'dropbox',dropboxRoot:'/Crosstalk Customs/Orders',refreshToken:'dummy',clientId:'dummy',clientSecret:'dummy',
 productionIntakeEnabled:true,productionWebhookUrl:'https://hook.eu1.make.com/candidateonly',productionMakeApiKey:'candidateonly'});
const fields={'Customer Name':'Ada Example',Email:'ada@example.org','Custom Field 1':'0400000000','Artist Order':'No',Rush:'off','Shipping Required':'off','Vinyl Colour':'Clear',Sides:'Double','Side A Length':'','Estimated Price Given':'85.00',Packaging:'Standard',Quantity:'1','Record Size':'7',Speed:'45 RPM',Tracklist:'FORMAT: 1 disc | 1 disc | 2 sides (A-B) | 7in | 45 RPM'};
const id='11111111-1111-4111-8111-111111111111',key=crypto.randomBytes(32).toString('base64url');
async function setup(fetchImpl,overrides={}){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'production-order-'));
 const service=makeApp({...baseConfig(root),...overrides},{worker:{interval:999999},productionOrders:{fetchImpl,interval:30}});
 const server=service.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 return {service,url,async request(route,{method='GET',body,staff=false,bind=false,orderKey}={}){
  const res=await fetch(url+route,{method,headers:{Origin:'https://crosstalkrecords.github.io',...(body?{'Content-Type':'application/json'}:{}),
   ...(staff?{Authorization:'Bearer '+'s'.repeat(40)}:{}),...(bind?{Authorization:'Bearer '+'b'.repeat(40)}:{}),...(orderKey?{'X-Order-Key':orderKey}:{})},
   body:body?JSON.stringify(body):undefined});return {status:res.status,data:await res.json()};
 },async close(){await new Promise(resolve=>server.close(resolve));await service.close();await fs.rm(root,{recursive:true,force:true})}};
}
async function until(fn){for(let i=0;i<80;i++){const v=await fn();if(v)return v;await new Promise(r=>setTimeout(r,20));}throw Error('Timed out waiting for isolated dispatch');}
test('intake stays closed without the trusted outcome binding secret',()=>{
 const config=baseConfig('/unused');assert.equal(available(config),true);
 delete config.bindSecret;assert.equal(available(config),false);
});
test('environment selects a distinct fail-closed rehearsal mode',()=>{
 const names=['ARTWORK_PRODUCTION_INTAKE','ARTWORK_REHEARSAL_SUBMISSION_ID','ARTWORK_REHEARSAL_EMAIL_SHA256'];
 const saved=names.map(name=>process.env[name]);
 try{
  process.env.ARTWORK_PRODUCTION_INTAKE='disabled';
  assert.equal(environment().productionIntakeEnabled,false);
  process.env.ARTWORK_PRODUCTION_INTAKE='rehearsal';
  process.env.ARTWORK_REHEARSAL_SUBMISSION_ID=id;
  process.env.ARTWORK_REHEARSAL_EMAIL_SHA256=crypto.createHash('sha256').update(fields.Email).digest('hex');
  assert.equal(environment().rehearsalOnly,true);
  assert.equal(environment().productionIntakeEnabled,true);
  process.env.ARTWORK_PRODUCTION_INTAKE='enabled';
  assert.equal(environment().rehearsalOnly,false);
 }finally{names.forEach((name,i)=>saved[i]===undefined?delete process.env[name]:process.env[name]=saved[i]);}
});
test('rehearsal accepts only the operator-selected UUID and email, without dispatching other requests',async()=>{
 const sent=[];
 const rehearsal={rehearsalOnly:true,rehearsalSubmissionId:id,rehearsalEmailSha256:crypto.createHash('sha256').update(fields.Email).digest('hex')};
 assert.equal(available({...baseConfig('/unused'),rehearsalOnly:true}),false,'incomplete rehearsal gate fails closed');
 const f=await setup(async(_url,options)=>{sent.push(JSON.parse(options.body));return {ok:true,text:async()=> 'Accepted'};},rehearsal);
 try{
  // A queued row left by an earlier configuration must not slip through the
  // rehearsal dispatch loop merely because the gateway was restarted.
  const other=crypto.randomUUID(),now=Date.now()-1000;
  f.service.store.db.prepare("INSERT INTO production_submissions(id,client_hash,request_hash,created,updated,state,payload) VALUES(?,?,?,?,?,'queued',?)")
   .run(other,'0'.repeat(64),'0'.repeat(64),now,now,JSON.stringify(fields));
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(sent.length,0);
  const wrongId=await f.request('/v1/production-orders',{method:'POST',body:{submissionId:crypto.randomUUID(),clientKey:key,fields}});
  assert.equal(wrongId.status,503);
  const wrongEmail=await f.request('/v1/production-orders',{method:'POST',body:{submissionId:id,clientKey:key,fields:{...fields,Email:'other@example.org'}}});
  assert.equal(wrongEmail.status,503);
  assert.equal((await f.request('/internal/production-ledger',{staff:true})).data.items.length,1);
  assert.equal(sent.length,0);
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{submissionId:id,clientKey:key,fields}})).status,202);
  await until(()=>sent.length===1);
  assert.equal(sent[0]['Submission ID'],id);
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{submissionId:crypto.randomUUID(),clientKey:key,fields}})).status,503);
  assert.equal((await f.request('/internal/production-ledger',{staff:true})).data.items.length,2);
  assert.equal(sent.length,1);
 }finally{await f.close();}
});
test('rehearsal will not dispatch a stale queued row with the allowed ID but a different email',async()=>{
 let calls=0;
 const f=await setup(async()=>{calls++;return {ok:true,text:async()=> 'Accepted'};},{
  rehearsalOnly:true,rehearsalSubmissionId:id,rehearsalEmailSha256:crypto.createHash('sha256').update(fields.Email).digest('hex')
 });
 try{
  const now=Date.now()-1000;
  f.service.store.db.prepare("INSERT INTO production_submissions(id,client_hash,request_hash,created,updated,state,payload) VALUES(?,?,?,?,?,'queued',?)")
   .run(id,'0'.repeat(64),'0'.repeat(64),now,now,JSON.stringify({...fields,Email:'other@example.org'}));
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(calls,0);
  assert.equal((await f.request('/internal/production-ledger',{staff:true})).data.items[0].state,'queued');
 }finally{await f.close();}
});
test('staff can read the candidate ledger while intake and delivery are disabled',async()=>{
 const f=await setup(async()=>{throw Error('No dispatch expected');},{productionIntakeEnabled:false,mode:'disabled'});
 try{
  assert.equal((await f.request('/internal/production-ledger')).status,401);
  const ledger=await f.request('/internal/production-ledger',{staff:true});
  assert.equal(ledger.status,200);assert.deepEqual(ledger.data.items,[]);
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{submissionId:id,clientKey:key,fields}})).status,503);
 }finally{await f.close();}
 const noStaff=await setup(async()=>{throw Error('No dispatch expected');},{productionIntakeEnabled:false,mode:'disabled',staffSecret:undefined});
 try{
  const res=await fetch(noStaff.url+'/internal/production-ledger',{headers:{Authorization:'Bearer undefined'}});
  assert.equal(res.status,401,'a missing staff secret must never authenticate');
 }finally{await noStaff.close();}
});
test('independent watch reports uncertain and stale stages without exposing order details',async()=>{
 const f=await setup(async()=>{throw Error('No dispatch expected');},{productionIntakeEnabled:false,mode:'disabled'});
 try{
  const now=Date.now(),db=f.service.store.db;
  for(const [suffix,state,age] of [['1','queued',6*60*1000],['2','dispatching',11*60*1000],
   ['3','manual_review',1000],['4','complete',20*60*1000],['5','queued',1000]]){
   db.prepare('INSERT INTO production_submissions(id,client_hash,request_hash,created,updated,state,payload,review_stage) VALUES(?,?,?,?,?,?,?,?)')
    .run(`11111111-1111-4111-8111-11111111111${suffix}`,'0'.repeat(64),'0'.repeat(64),now-age,now-age,state,
     JSON.stringify({...fields,Email:'private@example.org'}),state==='manual_review'?'dropbox_unavailable':null);
  }
  assert.equal((await f.request('/internal/production-watch')).status,401);
  assert.equal((await f.request('/internal/production-watch',{staff:true})).status,401);
  const watch=await f.request('/internal/production-watch',{bind:true});
  assert.equal(watch.status,200);assert.equal(watch.data.paused,false);
  assert.deepEqual(watch.data.attention.map(x=>x.state),['dispatching','queued','manual_review']);
  assert.equal(watch.data.attention[2].reviewStage,'dropbox_unavailable');
  assert.match(watch.data.fingerprint,/^[a-f0-9]{64}$/);
  assert.equal((await f.request('/internal/production-watch',{bind:true})).data.fingerprint,watch.data.fingerprint);
  assert.equal(JSON.stringify(watch.data).includes('private@example.org'),false);
  assert.equal(JSON.stringify(watch.data).includes('client_hash'),false);
 }finally{await f.close();}
});
test('production gateway deduplicates an ordinary order, requires trusted outcome, and pauses new intake',async()=>{
 const sent=[];const f=await setup(async(_url,options)=>{sent.push(JSON.parse(options.body));return {ok:true,text:async()=> 'Accepted'};});
 try{
  const body={submissionId:id,clientKey:key,fields};
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body})).status,202);
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body})).status,202);
  await until(()=>sent.length===1);
  assert.equal(sent[0]['Artwork Cover'],'None');assert.equal(sent[0]['Artwork Labels'],'None');
  assert.equal(sent[0]['Artwork Surfaces'],'None');
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{...body,fields:{...fields,Quantity:'2','Estimated Price Given':'170.00'}}})).status,409);
  assert.equal((await f.request('/v1/production-orders/'+id,{orderKey:'wrong'})).status,422);
  const ledger=await f.request('/internal/production-ledger',{staff:true});assert.equal(ledger.data.items.length,1);
  const outcome={submissionId:id,requestFingerprint:sent[0]['Request Fingerprint'],airtableRecordId:'rec12345678901234',
   jobNumber:'JOB9',folder:'/Crosstalk Customs/Orders/JOB9/Uploads',uploadLink:'https://www.dropbox.com/request/abc123',state:'complete'};
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',body:outcome})).status,401);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',body:outcome,bind:true})).status,200);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',body:outcome,bind:true})).status,200);
  const saved=await f.request('/v1/production-orders/'+id,{orderKey:key});
  assert.equal(saved.data.uploadLink,outcome.uploadLink);assert.equal(saved.data.state,'complete');
  assert.equal((await f.request('/internal/production-pause',{method:'POST',staff:true,body:{paused:true}})).data.paused,true);
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{...body,submissionId:crypto.randomUUID()}})).status,503);
  assert.equal((await f.request('/internal/production-ledger',{staff:true})).data.items.length,1);
 }finally{await f.close();}
});
test('ambiguous Make response is held for reconciliation and never automatically replayed',async()=>{
 let calls=0;const f=await setup(async()=>{calls++;throw Error('Simulated timeout after downstream side effects');});
 try{
  const body={submissionId:id,clientKey:key,fields};
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body})).status,202);
  await until(async()=>{const r=await f.request('/v1/production-orders/'+id,{orderKey:key});return r.data.state==='unknown';});
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body})).status,409);
  await new Promise(r=>setTimeout(r,120));assert.equal(calls,1);
 }finally{await f.close();}
});
test('trusted completion arriving before Make acknowledgement remains complete',async()=>{
 let captured,ack;const pending=new Promise(resolve=>{ack=resolve});
 const f=await setup(async(_url,options)=>{captured=JSON.parse(options.body);await pending;return {ok:true,text:async()=> 'Accepted'};});
 try{
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{submissionId:id,clientKey:key,fields}})).status,202);
  await until(()=>captured);
  const outcome={submissionId:id,requestFingerprint:captured['Request Fingerprint'],airtableRecordId:'rec12345678901234',
   jobNumber:'JOB9',folder:'/Crosstalk Customs/Orders/JOB9/Uploads',uploadLink:'https://www.dropbox.com/request/abc123',state:'complete'};
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',body:outcome,bind:true})).status,200);
  ack();
  await until(async()=>{const r=await f.request('/v1/production-orders/'+id,{orderKey:key});return r.data.state==='complete'&&r.data.uploadLink===outcome.uploadLink;});
  assert.equal((await f.request('/internal/production-ledger',{staff:true})).data.items[0].state,'complete');
 }finally{ack();await f.close();}
});
test('trusted completion after an ambiguous Make response resolves the same order',async()=>{
 let captured,calls=0;const f=await setup(async(_url,options)=>{calls++;captured=JSON.parse(options.body);throw Error('Simulated lost acknowledgement');});
 try{
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{submissionId:id,clientKey:key,fields}})).status,202);
  await until(async()=>{const r=await f.request('/v1/production-orders/'+id,{orderKey:key});return r.data.state==='unknown';});
  const outcome={submissionId:id,requestFingerprint:captured['Request Fingerprint'],airtableRecordId:'rec12345678901234',
   jobNumber:'JOB9',folder:'/Crosstalk Customs/Orders/JOB9/Uploads',uploadLink:'https://www.dropbox.com/request/abc123',state:'complete'};
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',body:outcome,bind:true})).status,200);
  const r=await f.request('/v1/production-orders/'+id,{orderKey:key});
  assert.equal(r.status,200);assert.equal(r.data.state,'complete');assert.equal(r.data.uploadLink,outcome.uploadLink);
  assert.equal(calls,1);
 }finally{await f.close();}
});
test('one artwork capability binds only to the exact returned order folder',async()=>{
 const sent=[];const f=await setup(async(_url,options)=>{sent.push(JSON.parse(options.body));return {ok:true,text:async()=> 'Accepted'};});
 try{
  const draft=f.service.store.create(),reference=draft.id+'.'+draft.token;
  f.service.store.db.prepare("UPDATE jobs SET state='ready',project=? WHERE id=?")
   .run(JSON.stringify({surfaces:{front:[{type:'text'}],back:[],labelA:[],labelB:[]},backgrounds:{labelA:{type:'solid',color:'#000000'}}}),draft.id);
  const body={submissionId:id,clientKey:key,artworkReference:reference,fields:{...fields,Packaging:'Printed Jacket + Labels','Estimated Price Given':'125.00'}};
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body})).status,202);
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{...body,submissionId:crypto.randomUUID(),clientKey:crypto.randomBytes(32).toString('base64url')}})).status,409);
  await until(()=>sent.length===1);
  assert.equal(sent[0]['Artwork Attached'],'Yes');
  assert.equal(sent[0]['Artwork Cover'],'Front only');
  assert.equal(sent[0]['Artwork Labels'],'A only');
  assert.equal(sent[0]['Artwork Surfaces'],'Front cover, Label A');
  assert.equal(JSON.stringify(sent[0]).includes(draft.token),false);
  const outcome={submissionId:id,requestFingerprint:sent[0]['Request Fingerprint'],airtableRecordId:'rec12345678901234',
   jobNumber:'JOB9',folder:'/Crosstalk Customs/Orders/JOB9/Uploads',uploadLink:'https://www.dropbox.com/request/abc123',state:'complete'};
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:{...outcome,jobNumber:undefined}})).status,422);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:{...outcome,uploadLink:'https://www.dropbox.com/scl/fo/edit'}})).status,422);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:{...outcome,folder:'/Crosstalk Customs/JOSH TEST/other/Uploads'}})).status,422);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:outcome})).status,200);
  const binding=JSON.parse(f.service.store.get(draft.id).binding);
  assert.equal(binding.orderId,outcome.airtableRecordId);assert.equal(binding.folder,outcome.folder);assert.equal(binding.jobNumber,'JOB9');
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:{...outcome,folder:'/Crosstalk Customs/Orders/JOB10/Uploads'}})).status,409);
 }finally{await f.close();}
});
test('pause stops new acceptance while an already accepted order drains',async()=>{
 const sent=[];const f=await setup(async(_url,options)=>{sent.push(JSON.parse(options.body));return {ok:true,text:async()=> 'Accepted'};});
 try{
  const body={submissionId:id,clientKey:key,fields};
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body})).status,202);
  assert.equal((await f.request('/internal/production-pause',{method:'POST',staff:true,body:{paused:true}})).status,200);
  await until(()=>sent.length===1);
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{...body,submissionId:crypto.randomUUID()}})).status,503);
  const status=await f.request('/v1/production-orders/'+id,{orderKey:key});assert.equal(status.data.state,'processing');
 }finally{await f.close();}
});
test('a queued Make acknowledgment without final callback becomes uncertain, not replayed',async()=>{
 let calls=0;const f=await setup(async()=>{calls++;return {ok:true,text:async()=> 'Accepted'};});
 try{
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{submissionId:id,clientKey:key,fields}})).status,202);
  await until(async()=>{const r=await f.request('/v1/production-orders/'+id,{orderKey:key});return r.data.state==='processing';});
  f.service.store.db.prepare("UPDATE production_submissions SET updated=? WHERE id=?").run(Date.now()-11*60*1000,id);
  await until(async()=>{const r=await f.request('/v1/production-orders/'+id,{orderKey:key});return r.data.state==='unknown';});
  assert.equal(calls,1);
 }finally{await f.close();}
});
test('trusted review can report an intake failure before Airtable or Dropbox exists',async()=>{
 const sent=[];const f=await setup(async(_url,options)=>{sent.push(JSON.parse(options.body));return {ok:true,text:async()=> 'Accepted'};});
 try{
  assert.equal((await f.request('/v1/production-orders',{method:'POST',body:{submissionId:id,clientKey:key,fields}})).status,202);
  await until(()=>sent.length===1);
  const review={submissionId:id,requestFingerprint:sent[0]['Request Fingerprint'],state:'manual_review',reviewStage:'airtable_unavailable'};
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',body:review})).status,401);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:review})).status,200);
  assert.equal((await f.request('/v1/production-orders/'+id,{orderKey:key})).data.state,'manual_review');
  assert.equal((await f.request('/internal/production-ledger',{staff:true})).data.items[0].reviewStage,'airtable_unavailable');
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:{...review,requestFingerprint:'0'.repeat(64)}})).status,409);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:{...review,folder:'/Crosstalk Customs/Orders/JOB9/Uploads'}})).status,422);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:{...review,airtableRecordId:'rec12345678901234',reviewStage:'dropbox_unavailable'}})).status,200);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:review})).status,200);
  assert.equal((await f.request('/internal/production-ledger',{staff:true})).data.items[0].airtableRecordId,'rec12345678901234');
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:{...review,airtableRecordId:'rec99999999999999'}})).status,409);
  const outcome={...review,state:'complete',reviewStage:undefined,airtableRecordId:'rec12345678901234',jobNumber:'JOB9',
   folder:'/Crosstalk Customs/Orders/JOB9/Uploads',uploadLink:'https://www.dropbox.com/request/abc123'};
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:outcome})).status,200);
  assert.equal((await f.request('/internal/production-outcome',{method:'POST',bind:true,body:review})).status,409);
 }finally{await f.close();}
});

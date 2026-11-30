'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../public/production-orders.js'),'utf8');

async function submit(response){
 const data=new Map(),alerts=[],button={disabled:false,textContent:'Place My Order'},
  form={onsubmit:null,querySelector:()=>button,reportValidity:()=>true,elements:{namedItem:()=>null}},
  success={append(){},querySelector:()=>({textContent:''}),style:{}},wrap={style:{}},
  storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)},
  context={document:{getElementById:id=>({orderForm:form,success,wrap})[id],createElement:()=>({setAttribute(){},style:{}}),currentScript:{src:'https://gateway.example/production-orders.js'}},
   sessionStorage:storage,URL,crypto:{getRandomValues:a=>a.fill(7),randomUUID:()=> '11111111-1111-4111-8111-111111111111'},
   btoa:x=>Buffer.from(x,'binary').toString('base64'),FormData:class { *[Symbol.iterator](){yield ['Customer Name','Test'];}},
   sync(){},fetch:async()=>response,alert:x=>alerts.push(x),setTimeout:()=>{},clearTimeout(){},
   location:{reload(){}},dispatchEvent(){},Event:class Event{}};
 vm.runInNewContext(script,context);
 await form.onsubmit({preventDefault(){}});
 return {data,alerts,button};
}

test('a definitive gateway-disabled response releases the local order lock',async()=>{
 const result=await submit({status:503,ok:false,json:async()=>({error:'Order intake is temporarily unavailable'})});
 assert.equal(result.data.size,0);assert.equal(result.button.disabled,false);
 assert.match(result.alerts[0],/temporarily unavailable/);
});
test('an unrecognized 503 keeps the order locked for reconciliation',async()=>{
 const result=await submit({status:503,ok:false,json:async()=>({error:'upstream unavailable'})});
 assert.equal(result.data.size,1);assert.equal(result.button.disabled,true);
 assert.equal(result.alerts.length,0);
});

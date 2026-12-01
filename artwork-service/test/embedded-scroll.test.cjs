'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const packaged=require('@sparticuz/chromium');

const root=path.resolve(__dirname,'../..');
const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const close=server=>new Promise(resolve=>server.close(resolve));

for(const width of [1440,390])test(`embedded candidate uses one page scrollbar across steps at ${width}px`,async()=>{
 execFileSync(process.execPath,['ops/build-release-form.mjs','https://customs-artwork-gateway-production.up.railway.app'],{cwd:root});
 const candidate=fs.readFileSync(path.join(root,'calculator-production.html'));
 const layout=fs.readFileSync(path.join(root,'calculator-embed-layout-v1.js'));
 const embed=fs.readFileSync(path.join(root,'ops/common-ground-staging-embed.html'),'utf8');
 const child=http.createServer((req,res)=>{
  res.setHeader('Content-Type',req.url==='/calculator-embed-layout-v1.js'?'application/javascript':'text/html');
  res.end(req.url==='/calculator-embed-layout-v1.js'?layout:candidate);
 });
 let parent,browser;
 try{
  await listen(child);
  const childOrigin='http://127.0.0.1:'+child.address().port;
  const markup=embed.replace('https://crosstalkrecords.github.io/crosstalk-customs-calculator',childOrigin)
   .replace("'https://crosstalkrecords.github.io'",JSON.stringify(childOrigin));
  parent=http.createServer((_req,res)=>{
   res.writeHead(200,{'Content-Type':'text/html'});
   res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    body{margin:0}header{height:140px;position:sticky;top:0;background:white;z-index:1}
    .lead{height:620px}.row{display:grid;grid-template-columns:1fr 1fr;gap:20px}
    .after{height:600px}@media(max-width:600px){.row{display:block}}
    </style><header>Crosstalk</header><div class="lead">Page introduction</div>
    <div class="row"><aside>How It Works</aside>${markup}</div><div class="after">Footer</div>`);
  });
  await listen(parent);
  browser=await chromium.launch({headless:true,executablePath:await packaged.executablePath(),args:packaged.args.filter(x=>x!=='--single-process')});
  const page=await browser.newPage({viewport:{width,height:800}});
  page.setDefaultTimeout(10000);
  await page.route('https://customs-artwork-gateway-production.up.railway.app/**',route=>route.fulfill({status:200,contentType:'application/javascript',body:''}));
  await page.goto('http://127.0.0.1:'+parent.address().port);
  const iframe=page.locator('#crosstalk-customs-staging');
  const form=page.frameLocator('#crosstalk-customs-staging');
  await page.waitForFunction(()=>document.getElementById('crosstalk-customs-staging').offsetHeight<900);
  await form.locator('#regularStart').click();
  await form.locator('#sizes [data-size="12"]').click();
  await form.locator('[data-step="1"] [data-next="2"]').click();
  await form.locator('#tracksA .tn').fill('Scroll test');
  for(let i=0;i<34;i++)await form.locator('#sideB .add').click();
  await page.waitForFunction(()=>document.getElementById('crosstalk-customs-staging').offsetHeight>2000);
  const tall=await iframe.evaluate(el=>el.offsetHeight);
  const innerTall=await form.locator('body').evaluate(()=>({client:document.scrollingElement.clientHeight,scroll:document.scrollingElement.scrollHeight}));
  assert(innerTall.scroll<=innerTall.client+1,`inner scrollbar on tall step: ${JSON.stringify(innerTall)}`);
  await form.locator('[data-step="2"] [data-next="3"]').click();
  await page.waitForFunction(()=>document.getElementById('crosstalk-customs-staging').offsetHeight<1600);
  await page.waitForFunction(()=>Math.abs(document.getElementById('crosstalk-customs-staging').getBoundingClientRect().top-155)<8);
  const short=await iframe.evaluate(el=>el.offsetHeight);
  assert(short<tall/2,`iframe failed to shrink: ${tall} to ${short}`);
  assert.equal(await form.locator('[data-step="3"] h2').isVisible(),true);
  const innerShort=await form.locator('body').evaluate(()=>({client:document.scrollingElement.clientHeight,scroll:document.scrollingElement.scrollHeight,y:window.scrollY}));
  assert(innerShort.scroll<=innerShort.client+1&&innerShort.y===0,`inner scrollbar on short step: ${JSON.stringify(innerShort)}`);
  await form.locator('[data-step="3"] [data-back="2"]').click();
  await page.waitForFunction(()=>document.getElementById('crosstalk-customs-staging').offsetHeight>2000);
  await page.waitForFunction(()=>Math.abs(document.getElementById('crosstalk-customs-staging').getBoundingClientRect().top-155)<8);
 }finally{
  await browser?.close();
  if(parent)await close(parent);
  await close(child);
 }
});

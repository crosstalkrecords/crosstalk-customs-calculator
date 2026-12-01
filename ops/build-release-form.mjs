#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const host=process.argv[2];
if(!/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(host||''))throw Error('Usage: build-release-form.mjs https://approved-service.up.railway.app');
const live=await fs.readFile(path.join(root,'calculator.html'),'utf8');
const handler=/^\$\('orderForm'\)\.onsubmit=async e=>\{.*\};$/m;
if((live.match(handler)||[]).length!==1||!live.includes('</script></body></html>'))throw Error('Live form structure changed; inspect it before building');
let candidate=live.replace(handler,"$('orderForm').onsubmit=e=>{e.preventDefault();alert('Orders are temporarily unavailable. Please contact Crosstalk.');};");
// The current live form still carries an expired Father's Day offer. The
// approved release form removes its entry point and pricing without editing
// calculator.html, which remains the instant iframe rollback target.
function once(oldValue,newValue){
 const matches=candidate.split(oldValue).length-1;
 if(matches!==1)throw Error(`Expected one release-form match, found ${matches}: ${oldValue.slice(0,50)}`);
 candidate=candidate.replace(oldValue,newValue);
}
function removeUntil(start,end){
 const first=candidate.indexOf(start),last=candidate.indexOf(end,first+start.length);
 if(first<0||last<0||candidate.indexOf(start,first+1)>=0)throw Error('Promotion section changed; inspect before building');
 candidate=candidate.slice(0,first)+candidate.slice(last);
}
function removeSummary(id){
 const start=`<div id="${id}"`,first=candidate.indexOf(start),end=candidate.indexOf('</div>',first);
 if(first<0||end<0||candidate.indexOf(start,first+1)>=0)throw Error(`Promotion summary ${id} changed`);
 candidate=candidate.slice(0,first)+candidate.slice(end+6);
}
removeUntil('<div class="promo hidden">','<div class="artist">');
removeSummary('promoRecordSummary');removeSummary('promoLookSummary');
once('promo:{enabled:true,price:120,size:"12",qty:1,colour:"Clear",pack:"Printed Jacket + Labels"},','');
once('if(state.promo)return CONFIG.promo.price;','');
once('if(state.promo)h+=\'<span class="badge promobadge">★ Father\\\'s Day Special · $120</span>\';','');
once("$('sideALength').value=state.promo?'FATHERS DAY SPECIAL - 1x CLEAR 12IN + PRINTED JACKET + LABELS':'';","$('sideALength').value='';");
const oldMode=candidate.match(/^function updateModeScreens\(\)\{.*\}$/m);
if(!oldMode)throw Error('Promotion mode controls changed');
once(oldMode[0],"function updateModeScreens(){$('regularRecordControls').classList.remove('hidden');$('regularLookControls').classList.remove('hidden');$('packagingHelp').classList.toggle('hidden',state.pack==='Standard');$('artHelp').classList.toggle('hidden',state.pack==='Standard')}");
removeUntil("$('promoInfo').onclick=", "$('regularStart').onclick=");
once("const promoNote=state.promo?' This switches you out of the single-LP Father\\'s Day Special.':'';","const promoNote='';");
// Escape playlist API error text in the release form without editing the fallback.
once('String(err.message||err)}', 'esc(err.message||err)}');
if(/Father's Day|FATHER'S DAY|FATHERS DAY|promoStart|promoInfo|CONFIG\.promo/.test(candidate))throw Error('Candidate still contains the old promotion');
candidate=candidate.replace('</script></body></html>',`</script><script src="${host}/calculator-artwork.js"></script><script src="${host}/production-orders.js"></script><script src="./calculator-embed-layout-v1.js"></script></body></html>`);
if(candidate.includes('hook.eu1.make.com')||candidate===live)throw Error('Candidate still contains the old direct Make submission');
await fs.writeFile(path.join(root,'calculator-production.html'),candidate);
console.log('Built candidate form. Live calculator.html was not changed.');


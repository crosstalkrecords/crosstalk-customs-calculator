'use strict';

// Keep these amounts aligned with calculator.html's CONFIG and productPrice().
const PRICES={regular:{base:{'7':85,'10':100,'12':125},colour:15,printed:40,custom:55},artist:{base:{'7':37,'10':42.5,'12':58.1},colour:10,printed:25,custom:35}};
const PROMO='FATHERS DAY SPECIAL - 1x CLEAR 12IN + PRINTED JACKET + LABELS';

function validateEstimate(fields){
 const artist=fields['Artist Order'],rush=fields.Rush,shipping=fields['Shipping Required'];
 const colour=fields['Vinyl Colour'],pack=fields.Packaging,qty=Number(fields.Quantity),size=fields['Record Size'];
 if(!['Yes','No'].includes(artist)||!['on','off'].includes(rush)||!['on','off'].includes(shipping)||
  !['Clear','Black','Red'].includes(colour)||fields.Sides!=='Double')throw Error('Invalid price choices');
 const match=/^FORMAT: (?:(\d)xLP|(1) disc) \| (\d) discs? \| (\d) sides \(A-([BDFH])\) \| (7|10|12)in \| (33 RPM|45 RPM)(?:\n|$)/.exec(fields.Tracklist);
 if(!match)throw Error('Invalid format summary');
 const count=Number(match[1]||match[2]);
 if(count!==Number(match[3])||count*2!==Number(match[4])||'BDFH'[count-1]!==match[5]||size!==match[6]||fields.Speed!==match[7]||
  (count>1&&(size!=='12'||qty!==1||fields.Speed!=='33 RPM'))||count<1||count>4)throw Error('Invalid format summary');
 const promo=fields['Side A Length']===PROMO;
 if(fields['Side A Length']&&!promo)throw Error('Invalid promotion');
 if(promo&&(count!==1||size!=='12'||qty!==1||artist!=='No'||colour!=='Clear'||pack!=='Printed Jacket + Labels'||fields.Speed!=='33 RPM'))throw Error('Invalid promotion');
 if(pack==='Custom Finish Pack'&&colour==='Clear')throw Error('Invalid price choices');
 let expected;
 if(count>=3)expected=null;
 else if(promo)expected=120;
 else{
  const p=PRICES[artist==='Yes'?'artist':'regular'];
  expected=count===2&&artist==='No'?225:p.base[size]*qty;
  if(pack==='Custom Finish Pack')expected+=p.custom;
  else {if(colour!=='Clear')expected+=p.colour;if(pack==='Printed Jacket + Labels')expected+=count===2&&artist==='No'?60:p.printed;}
 }
 if(expected!==null)expected+=(rush==='on'?80:0)+(shipping==='on'?20:0);
 const supplied=fields['Estimated Price Given'];
 if(expected===null){if(supplied!=='')throw Error('Quote requires staff pricing');}
 else if(!/^\d+\.\d{2}$/.test(supplied)||Number(supplied)!==Number(expected.toFixed(2)))throw Error('Estimate does not match selections');
 return fields;
}
module.exports={validateEstimate,PRICES};

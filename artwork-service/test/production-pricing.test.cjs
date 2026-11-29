'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateEstimate}=require('../src/production-pricing.cjs');
const base={'Artist Order':'No','Rush':'off','Shipping Required':'off','Vinyl Colour':'Clear',Packaging:'Standard',Quantity:'1','Record Size':'7',Speed:'45 RPM',Sides:'Double','Side A Length':'',Tracklist:'FORMAT: 1 disc | 1 disc | 2 sides (A-B) | 7in | 45 RPM\n\nA1 - Song','Estimated Price Given':'85.00'};
const accepts=changes=>assert.doesNotThrow(()=>validateEstimate({...base,...changes}));
const rejects=changes=>assert.throws(()=>validateEstimate({...base,...changes}));
test('ordinary, artist, extras, promotion and multi-LP pricing follow the current form',()=>{
 accepts({});accepts({Quantity:'2','Estimated Price Given':'170.00'});
 accepts({'Artist Order':'Yes','Estimated Price Given':'37.00'});
 accepts({'Vinyl Colour':'Black',Packaging:'Printed Jacket + Labels',Rush:'on','Shipping Required':'on','Estimated Price Given':'240.00'});
 accepts({'Record Size':'12',Speed:'33 RPM',Packaging:'Printed Jacket + Labels','Side A Length':'FATHERS DAY SPECIAL - 1x CLEAR 12IN + PRINTED JACKET + LABELS',Tracklist:'FORMAT: 1xLP | 1 disc | 2 sides (A-B) | 12in | 33 RPM','Estimated Price Given':'120.00'});
 accepts({'Record Size':'12',Speed:'33 RPM',Tracklist:'FORMAT: 2xLP | 2 discs | 4 sides (A-D) | 12in | 33 RPM',Packaging:'Printed Jacket + Labels','Estimated Price Given':'285.00'});
 accepts({'Record Size':'12',Speed:'33 RPM',Tracklist:'FORMAT: 3xLP | 3 discs | 6 sides (A-F) | 12in | 33 RPM','Estimated Price Given':''});
});
test('mismatched, missing and forged estimates fail before the Make dispatch',()=>{
 rejects({'Estimated Price Given':'1.00'});rejects({'Estimated Price Given':'NaN'});rejects({'Estimated Price Given':''});
 rejects({Quantity:'2'});rejects({'Artist Order':'Yes'});rejects({Rush:'on'});
 rejects({'Record Size':'12',Speed:'33 RPM',Tracklist:'FORMAT: 3xLP | 3 discs | 6 sides (A-F) | 12in | 33 RPM','Estimated Price Given':'125.00'});
 rejects({'Side A Length':'FATHERS DAY SPECIAL - 1x CLEAR 12IN + PRINTED JACKET + LABELS'});
});

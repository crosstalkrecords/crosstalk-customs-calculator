'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {rgb,nativeText}=require('../src/psd.cjs');

test('PSD native text accepts a legacy layer without colour and preserves explicit colours',()=>{
 const layer={type:'text',font:'Crosstalk Sans',x:.1,y:.1,w:.8,h:.2,align:'center'};
 const metrics={lines:['TEST'],fontSize:50,lineHeight:54,baselineOffset:0};
 assert.deepEqual(nativeText(layer,metrics,3000).style.fillColor,{r:0,g:0,b:0});
 assert.deepEqual(nativeText({...layer,color:'#A1b2C3'},metrics,3000).style.fillColor,{r:161,g:178,b:195});
 assert.deepEqual(rgb('#f0a'),{r:255,g:0,b:170});
 assert.deepEqual(rgb(undefined,'#202020'),{r:32,g:32,b:32});
});

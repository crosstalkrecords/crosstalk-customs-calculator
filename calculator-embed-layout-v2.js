'use strict';
// The candidate sends layout measurements to its Common Ground host.
// No order, artwork or customer data is included in these messages.
(()=>{
 if(window.parent===window)return;
 const shell=document.querySelector('.shell');
 if(!shell||typeof window.go!=='function')return;
 const type='crosstalk-customs-layout-v1';
 let queued=false;
 function report(scroll=false){
  window.parent.postMessage({type,height:Math.ceil(shell.getBoundingClientRect().height)+8,scroll},'*');
 }
 function queueReport(){
  if(queued)return;
  queued=true;
  requestAnimationFrame(()=>{queued=false;report();});
 }
 new ResizeObserver(queueReport).observe(shell);
 addEventListener('resize',queueReport);
 addEventListener('load',queueReport);
 document.fonts?.ready.then(queueReport);
 addEventListener('message',event=>{
  if(event.source===window.parent&&event.data?.type==='crosstalk-customs-layout-request-v1')queueReport();
 });
 const originalGo=window.go;
 window.go=function(...args){
  const result=originalGo.apply(this,args);
  requestAnimationFrame(()=>report(true));
  return result;
 };
 queueReport();
})();

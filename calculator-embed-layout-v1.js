'use strict';
// The candidate form is embedded in Common Ground on a different origin.
// Only layout measurements and step changes cross the frame boundary.
(()=>{
 if(window.parent===window)return;
 const shell=document.querySelector('.shell');
 if(!shell||typeof window.go!=='function')return;
 const type='crosstalk-customs-layout-v1';
 let queued=false;
 function report(scroll=false){
  const height=Math.ceil(shell.getBoundingClientRect().height)+8;
  window.parent.postMessage({type,height,scroll},'*');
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
 const originalGo=window.go;
 window.go=function(...args){
  const result=originalGo.apply(this,args);
  requestAnimationFrame(()=>report(true));
  return result;
 };
 queueReport();
})();

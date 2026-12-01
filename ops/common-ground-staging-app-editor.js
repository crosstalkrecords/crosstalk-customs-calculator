// Paste as JavaScript (without <script> tags) into Common Ground's JavaScript editor.
// It does nothing on the live Customs page. Remove it after staging is retired.
(()=>{
 if(location.pathname!=='/staging-ground-customs-calculator-december')return;
 const origin='https://crosstalkrecords.github.io';
 const id='crosstalk-customs-staging';
 let bound=null;
 function request(){
  const frame=document.getElementById(id);
  frame?.contentWindow?.postMessage({type:'crosstalk-customs-layout-request-v1'},origin);
 }
 function bind(){
  const frame=document.getElementById(id);
  if(!frame||frame===bound)return;
  bound=frame;
  frame.addEventListener('load',request);
  // The old candidate can remain cached inside an iframe after GitHub Pages
  // publishes the new file. Give this staging iframe a stable fresh URL.
  const url=new URL(frame.src);
  if(url.origin===origin&&url.pathname.endsWith('/calculator-production.html')&&url.searchParams.get('embed')!=='20261201-v2'){
   url.searchParams.set('embed','20261201-v2');
   frame.src=url.toString();
  }
  request();
 }
 window.addEventListener('message',event=>{
  const frame=document.getElementById(id);
  if(!frame||event.origin!==origin||event.source!==frame.contentWindow||event.data?.type!=='crosstalk-customs-layout-v1')return;
  const height=Number(event.data.height);
  if(!Number.isFinite(height)||height<250||height>100000)return;
  const pixels=Math.ceil(height)+'px';
  frame.style.height=pixels;
  // Common Ground wraps the HTML block in its own fixed-height scroll box.
  // Expand that box as well to leave only the main page scrollbar.
  const wrapper=frame.parentElement;
  if(wrapper){wrapper.style.height=pixels;wrapper.style.overflow='visible';}
  if(event.data.scroll===true){
   const top=window.scrollY+frame.getBoundingClientRect().top-155;
   // A smooth scroll can still be moving when someone immediately clicks Back
   // or Continue again. Align each step at once so the next click cannot
   // interrupt an earlier animation and leave the heading off-screen.
   window.scrollTo({top:Math.max(0,top),behavior:'instant'});
  }
 });
 if(document.readyState==='loading')addEventListener('DOMContentLoaded',bind,{once:true});
 else bind();
 new MutationObserver(bind).observe(document.documentElement,{childList:true,subtree:true});
})();

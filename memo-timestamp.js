/* Panel-scoped timestamp input. Reuses each editor's history and input handlers. */
(function(root){
  'use strict';
  const formatTime=(date=new Date())=>'['+String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0')+']';
  const matches=e=>e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229&&!e.getModifierState?.('AltGraph')&&(e.code==='Semicolon'||e.key===';'||e.key==='；');
  function attach(input,{before,after,allowed=()=>true,now=()=>new Date()}={}){
    let composing=false;
    input.addEventListener('compositionstart',()=>{composing=true;});
    input.addEventListener('compositionend',()=>{composing=false;});
    input.addEventListener('keydown',e=>{
      if(e.defaultPrevented||composing||!matches(e)||input.disabled||input.readOnly||!allowed())return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      const text=formatTime(now()),start=input.selectionStart,end=input.selectionEnd;
      before?.();
      input.setRangeText(text,start,end,'end');
      input.dispatchEvent(new Event('input',{bubbles:true}));
      after?.();
    },true);
  }
  const api={formatTime,matches,attach};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.MemoTimestamp=api;
})(globalThis);

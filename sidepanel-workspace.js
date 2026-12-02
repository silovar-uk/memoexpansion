(() => {
  'use strict';
  const PREFIX = 'memoWorkspaceV1:';
  const BIND = 'memoWorkspaceBindingV1:';
  const VIEW = 'memoWorkspaceViewV1';
  const uid = () => crypto.randomUUID();
  const clone = x => JSON.parse(JSON.stringify(x));
  const valid = x => x && typeof x.id === 'string' && ['text','outliner'].includes(x.mode) &&
    Array.isArray(x.rows) && x.rows.every(r => r && typeof r.id === 'string' && typeof r.text === 'string' &&
      Number.isInteger(r.depth) && r.depth >= 0 && Array.isArray(r.sources) && r.sources.every(s => s && typeof s.url === 'string'));
  const makeRow = (text='', depth=0, sources=[]) => ({id:uid(),text,depth,sources,collapsed:false});
  const hasContent = note => note.rows.some(r => r.text.trim());
  const boundary = (rows,i) => { let end=i+1; while(end<rows.length && rows[end].depth>rows[i].depth) end++; return end; };
  const safeSource = tab => {
    try { const u = new URL(tab.url); return ['http:','https:'].includes(u.protocol) ? {url:u.href,title:tab.title||u.hostname} : null; }
    catch { return null; }
  };
  const addSource = (row, tab) => {
    const s=safeSource(tab);
    if(s && !row.sources.some(x=>x.url===s.url)) row.sources.push(s);
  };
  // Plain text is a reversible view of the same rows; tab prefixes encode depth.
  const toText = rows => rows.map(r=>'\t'.repeat(Math.min(r.depth,100))+r.text).join('\n');
  function fromText(text, old, tab) {
    const lines=text.split('\n'), prev=toText(old).split('\n');
    let a=0,b=0;
    while(a<lines.length && a<prev.length && lines[a]===prev[a]) a++;
    while(b<lines.length-a && b<prev.length-a && lines[lines.length-1-b]===prev[prev.length-1-b]) b++;
    return lines.map((line,i)=>{
      if(i<a && old[i]) return old[i];
      if(i>=lines.length-b) return old[old.length-(lines.length-i)];
      const indent=(line.match(/^\t*/)||[''])[0].length;
      const prior=old[i] && i<old.length-b && lines.length===prev.length ? old[i] : null;
      const r=makeRow(line.slice(indent),Math.min(indent,100),prior?clone(prior.sources):[]);
      if(r.text.trim()) addSource(r,tab);
      return r;
    });
  }
  const core={valid,makeRow,hasContent,boundary,safeSource,addSource,toText,fromText};
  if(typeof module!=='undefined' && module.exports) { module.exports=core; return; }
  const $=id=>document.getElementById(id);
  let current=null, page=null, windowId=null, epoch=0, composing=false, deferred=false, resize=null;
  const failed=new Set();
  let areaRequest=null, lastAreaRequestId=null, lastAreaRequestTime=0, focusGeneration=0, workspaceReady=false;
  let commonReady=!!window.MemoCommonReady;
  window.addEventListener('memo-common-ready',()=>{commonReady=true;applyAreaRequest();});
  const caretById=new Map(), scrollById=new Map();
  let editGroup=null, statusTimer=null;
  const paths={
    down:'<path d="m6 9 6 6 6-6"/>', right:'<path d="m9 18 6-6-6-6"/>',
    dot:'<circle cx="12" cy="12" r="2"/>',
    book:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v18M12 8h4M12 12h4"/>',
    tab:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/>',
    undo:'<path d="M9 7 4 12l5 5M20 17a7 7 0 0 0-7-7H4"/>',
    redo:'<path d="m15 7 5 5-5 5M4 17a7 7 0 0 1 7-7h9"/>',
    outline:'<path d="M8 6h12M8 12h12M8 18h10"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    text:'<path d="M4 6h16M4 12h16M4 18h10"/>',
    up:'<path d="M12 19V5m-5 5 5-5 5 5"/>',
    all:'<path d="M12 14V3m-5 5 5-5 5 5M5 16v4h14v-4"/>',
    archive:'<rect x="4" y="8" width="16" height="12" rx="1"/><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M10 12h4"/>',
    link:'<path d="M10 13a5 5 0 0 0 7 1l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-1l-3 3a5 5 0 0 0 7 7l2-2"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    plus:'<path d="M12 5v14M5 12h14"/>'
  };
  const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[name]+'</svg>';
  function paintToggle(id,open,name,label) {
    const el=$(id);el.replaceChildren();
    el.insertAdjacentHTML('beforeend',icon(open?'down':'right')+icon(name));
    el.append(document.createTextNode(label));
  }
  let selected=null, view={top:true,bottom:false,ratio:60}, statusError=false, loading=false;
  const cache=new Map(), pending=new Map(), histories=new Map();
  let writeChain=Promise.resolve();
  const showStatus=(msg='')=>{
    if(statusTimer)clearTimeout(statusTimer);
    $('ws-status').textContent=statusError?'保存エラー':msg==='保存中…'?'':msg;
    $('ws-retry').hidden=!statusError;
    if(msg&&!statusError&&!msg.includes('エラー')&&msg!=='保存中…')statusTimer=setTimeout(()=>{$('ws-status').textContent='';},2300);
  };
  async function archiveStore(action,payload){
    const response=await chrome.runtime.sendMessage({type:'MEMO_WORKSPACE_STORE',action,payload});
    if(!response?.ok)throw Error(response?.error||'保存サービスに接続できません');
    return response.data;
  }
  function save(note) {
    if(!note || (!note.persisted && !hasContent(note))) return;
    note.persisted=true; note.updatedAt=Date.now();
    if(current===note&&page){const source=safeSource(page);note.lastPageTitle=page.title||note.title||'';if(source)note.lastPageUrl=source.url;}
    const snap=clone(note);
    pending.set(note.id,snap);
    showStatus('保存中…');
    writeChain=writeChain.catch(()=>{}).then(async()=>{
      if(pending.get(note.id)!==snap) return;
      try {
        await archiveStore('save',snap);
        if(pending.get(note.id)===snap) pending.delete(note.id);
        failed.delete(note.id); statusError=failed.size>0; showStatus(statusError?'保存エラー':pending.size?'保存中…':'');
      } catch(e) { failed.add(note.id); statusError=true; showStatus('保存エラー'); console.error(e); }
    });
    return writeChain;
  }
  function retry() { statusError=false; for(const id of pending.keys()) if(cache.has(id)) save(cache.get(id)); }
  function snapshot(note){return clone({rows:note.rows,mode:note.mode});}
  function history(note){if(!histories.has(note.id))histories.set(note.id,{undo:[],redo:[]});return histories.get(note.id);}
  function updateTools(){
    const ready=!!current&&!loading,h=ready?history(current):null;
    $('ws-undo').disabled=!h?.undo.length;
    $('ws-redo').disabled=!h?.redo.length;
    $('ws-mode').disabled=!ready;
    $('ws-all').disabled=!ready||!hasContent(current);
    $('ws-transfer').hidden=!ready||current.mode!=='outliner'||!current.rows.some(r=>r.id===selected);
    $('ws-transfer').disabled=$('ws-transfer').hidden;
  }
  function remember(note) {
    const h=history(note);h.undo.push(snapshot(note));if(h.undo.length>50)h.undo.shift();h.redo=[];editGroup=null;updateTools();
  }
  function rememberTyping(note,key){
    const now=Date.now();
    if(!editGroup||editGroup.note!==note.id||editGroup.key!==key||now-editGroup.time>900)remember(note);
    editGroup={note:note.id,key,time:now};
  }
  function stepHistory(redo=false) {
    if(!current||loading)return;
    captureCaret();
    const h=history(current),from=redo?h.redo:h.undo,to=redo?h.undo:h.redo;
    if(!from.length)return;
    to.push(snapshot(current));Object.assign(current,from.pop());editGroup=null;save(current);render();
  }
  function layout(persist=true) {
    document.body.classList.toggle('ws-top-closed',!view.top);
    document.body.classList.toggle('ws-bottom-closed',!view.bottom);
    $('ws-divider').setAttribute('aria-valuenow',String(view.ratio));
    document.body.style.setProperty('--ws-top-flex',String(view.ratio));
    document.body.style.setProperty('--ws-bottom-flex',String(100-view.ratio));
    $('ws-top-toggle').setAttribute('aria-expanded',String(view.top));
    $('ws-bottom-toggle').setAttribute('aria-expanded',String(view.bottom));
    paintToggle('ws-top-toggle',view.top,'book','共通メモ');
    paintToggle('ws-bottom-toggle',view.bottom,'tab','タブメモ');
    $('ws-divider').hidden=!(view.top&&view.bottom);
    $('ws-body').hidden=!view.bottom;
    if(persist) chrome.storage.local.set({[VIEW]:view}).catch(console.error);
  }
  function setHeader() {
    $('ws-page').textContent=page?.title||'ブラウザタブ';
    $('ws-page').title=page?.url||'';
    $('ws-preview').textContent=current?.rows.find(r=>r.text.trim())?.text||'';
  }
  function rowInputs(){return [...$('ws-editor').querySelectorAll('.ws-input')];}
  function activeInput(){const el=document.activeElement;return $('ws-editor').contains(el)&&el.matches('textarea')?el:null;}
  function captureCaret(){
    if(!current)return;
    const el=activeInput();
    if(el)caretById.set(current.id,{id:el.dataset.rowId||'text',start:el.selectionStart,end:el.selectionEnd});
    const host=$('ws-editor'),text=host.querySelector('.ws-text');
    scrollById.set(current.id,text?text.scrollTop:host.scrollTop);
  }
  function restoreCaret(note){
    const saved=caretById.get(note.id);
    const el=saved?.id==='text'?$('ws-editor').querySelector('.ws-text'):rowInputs().find(x=>x.dataset.rowId===saved?.id);
    if(el&&saved)el.setSelectionRange(Math.min(saved.start,el.value.length),Math.min(saved.end,el.value.length));
    const host=$('ws-editor'),text=host.querySelector('.ws-text');
    (text||host).scrollTop=scrollById.get(note.id)||0;
  }
  function focusRow(id) {const owner=current?.id;requestAnimationFrame(()=>{if(current?.id!==owner||loading)return;const el=rowInputs().find(x=>x.dataset.rowId===id);el?.focus();});}
  function fitRows(){
    const wrap=document.documentElement.dataset.memoLayout==='wrap';
    rowInputs().forEach(el=>{
      el.style.height='';
      if(wrap){el.style.height=el.scrollHeight+'px';}
    });
  }
  function syncNumbers(){
    const numbered=typeof showLineNumbers==='undefined'||showLineNumbers;
    $('ws-editor').classList.toggle('ws-numbered',!!current&&current.mode==='outliner'&&numbered);
    $('ws-editor').querySelectorAll('.ws-line-number').forEach(el=>el.hidden=!numbered);
  }
  function changeStructure(note, fn, id) { captureCaret();remember(note);fn();save(note);render();if(id)focusRow(id); }
  function trackCaret(el,note,key){
    const track=()=>caretById.set(note.id,{id:key,start:el.selectionStart,end:el.selectionEnd});
    ['select','keyup','click','blur'].forEach(event=>el.addEventListener(event,track));
    el.addEventListener('blur',()=>{editGroup=null;});
  }
  function render() {
    setHeader();
    const host=$('ws-editor');host.replaceChildren();
    updateTools();syncNumbers();
    if(!current||loading){host.textContent=loading?'読込中…':'タブメモを利用できません';return;}
    const note=current;
    $('ws-mode').innerHTML=icon(note.mode==='outliner'?'outline':'text');
    const modeTitle=note.mode==='outliner'?'アウトライナー（クリックでテキストへ）':'テキスト（クリックでアウトライナーへ）';
    $('ws-mode').title=modeTitle;$('ws-mode').setAttribute('aria-label',modeTitle);
    if(note.mode==='text'){
      const el=document.createElement('textarea');el.className='ws-text';el.placeholder='このタブで考えたこと…';el.value=toText(note.rows);el.spellcheck=false;
      el.setAttribute('aria-label','タブメモ本文');trackCaret(el,note,'text');
      el.addEventListener('beforeinput',()=>rememberTyping(note,'text'));
      el.addEventListener('input',()=>{note.rows=fromText(el.value,note.rows,page);save(note);setHeader();updateTools();});
      window.MemoTimestamp.attach(el,{before:()=>remember(note),allowed:()=>current===note&&!loading&&!composing});
      host.append(el);restoreCaret(note);return;
    }
    if(!note.rows.length)note.rows.push(makeRow());
    let visible=0;
    for(let i=0;i<note.rows.length;i++){
      const r=note.rows[i],end=boundary(note.rows,i),indent=Math.min(r.depth*20,100);
      const row=document.createElement('div');row.className='ws-line';row.style.paddingLeft=indent+'px';
      row.classList.toggle('ws-current',selected===r.id);
      const number=document.createElement('span');number.className='ws-line-number';number.textContent=String(++visible);number.setAttribute('aria-hidden','true');
      const guide=document.createElement('span');guide.className='ws-guide';guide.style.left=indent+'px';
      const fold=document.createElement('button');fold.className='ws-fold';fold.type='button';fold.innerHTML=icon(end>i+1?(r.collapsed?'right':'down'):'dot');fold.disabled=end===i+1;
      fold.title=r.collapsed?'展開':'子項目を折りたたむ';fold.setAttribute('aria-label',fold.title);
      if(end>i+1)fold.setAttribute('aria-expanded',String(!r.collapsed));
      fold.onclick=()=>changeStructure(note,()=>{r.collapsed=!r.collapsed;},r.id);
      const input=document.createElement('textarea');input.className='ws-input';input.rows=1;input.value=r.text;input.dataset.rowId=r.id;input.spellcheck=false;input.placeholder=i===0?'このタブで考えたこと…':'';input.setAttribute('aria-label','タブメモ項目 '+visible);
      trackCaret(input,note,r.id);
      input.onfocus=()=>{selected=r.id;host.querySelectorAll('.ws-current').forEach(x=>x.classList.remove('ws-current'));row.classList.add('ws-current');updateTools();};
      input.addEventListener('beforeinput',()=>rememberTyping(note,r.id));
      const src=document.createElement('span');src.className='ws-source';
      function paintSource(){src.innerHTML=r.sources.length?icon('link'):'';src.title=r.sources.map(s=>s.url).join('\n');}
      paintSource();
      input.oninput=()=>{r.text=input.value;if(r.text.trim())addSource(r,page);paintSource();save(note);setHeader();updateTools();fitRows();};
      window.MemoTimestamp.attach(input,{before:()=>remember(note),allowed:()=>current===note&&!loading&&!composing});
      input.onkeydown=e=>{
        if(e.isComposing||composing||e.keyCode===229)return;
        if(e.ctrlKey||e.metaKey||e.altKey)return;
        if(e.key==='Enter'){e.preventDefault();const n=makeRow('',r.depth);changeStructure(note,()=>note.rows.splice(end,0,n),n.id);}
        else if(e.key==='Tab'&&(e.shiftKey?r.depth>0:i>0)){
          e.preventDefault();const next=e.shiftKey?r.depth-1:Math.min(r.depth+1,note.rows[i-1].depth+1);
          const delta=next-r.depth;changeStructure(note,()=>note.rows.slice(i,end).forEach(x=>x.depth=Math.max(0,x.depth+delta)),r.id);
        }else if(e.key==='Backspace'&&!r.text&&note.rows.length>1&&end===i+1){
          e.preventDefault();const target=note.rows[Math.max(0,i-1)]?.id;changeStructure(note,()=>note.rows.splice(i,1),target===r.id?null:target);
        }else if((e.key==='ArrowUp'||e.key==='ArrowDown')&&!e.shiftKey&&document.documentElement.dataset.memoLayout!=='wrap'){
          const inputs=rowInputs(),at=inputs.indexOf(input),next=inputs[at+(e.key==='ArrowUp'?-1:1)];if(next){e.preventDefault();next.focus();}
        }
      };
      input.addEventListener('paste',e=>{
        const text=e.clipboardData?.getData('text/plain');if(!text||!/\r|\n/.test(text))return;
        e.preventDefault();const lines=text.replace(/\r\n?/g,'\n').split('\n'),start=input.selectionStart,endSel=input.selectionEnd;
        const before=r.text.slice(0,start),after=r.text.slice(endSel);const extras=lines.slice(1).map((line,j)=>{const n=makeRow(line+(j===lines.length-2?after:''),r.depth,j===lines.length-2&&after?clone(r.sources):[]);if(n.text.trim())addSource(n,page);return n;});
        changeStructure(note,()=>{r.text=before+lines[0];if(r.text.trim())addSource(r,page);note.rows.splice(end,0,...extras);},extras.at(-1)?.id);
      });
      const del=document.createElement('button');del.type='button';del.innerHTML=icon('close');del.title='項目を削除';del.setAttribute('aria-label',del.title);
      del.onclick=()=>{if(end>i+1&&!confirm('子項目も削除しますか？'))return;changeStructure(note,()=>note.rows.splice(i,end-i));};
      const actions=document.createElement('div');actions.className='ws-actions';actions.append(src,del);
      row.append(number,guide,fold,input,actions);host.append(row);
      if(r.collapsed)i=end-1;
    }
    const add=document.createElement('button');add.type='button';add.className='ws-add';add.innerHTML=icon('plus');add.append(document.createTextNode('項目'));add.onclick=()=>{const r=makeRow();changeStructure(note,()=>note.rows.push(r),r.id);};host.append(add);
    syncNumbers();fitRows();restoreCaret(note);updateTools();
  }
  async function applyAreaRequest(){
    if(!workspaceReady||!areaRequest||composing)return;
    const request=areaRequest;
    if(request.area==='common'&&!commonReady)return;
    if(request.area==='tab'&&loading)return;
    areaRequest=null;
    const generation=focusGeneration;
    const stillCurrent=()=>generation===focusGeneration;
    window.MemoArchive?.close(false);
    captureCaret();
    if(request.area==='common'){
      view.top=true;layout();
      if(!stillCurrent())return;
      const focused=await window.MemoFocus?.focusCurrentMemo(stillCurrent);
      if(!focused&&stillCurrent())$('ws-top-toggle').focus();
      return;
    }
    // Do not focus a previous browser tab if activation changed during async loading.
    if(!current||!page||(Number.isInteger(request.tabId)&&request.tabId!==page.id))return;
    view.bottom=true;layout();
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(!stillCurrent()||loading||!current||(Number.isInteger(request.tabId)&&page?.id!==request.tabId))return;
    const saved=caretById.get(current.id);
    const target=current.mode==='text'
      ? $('ws-editor').querySelector('.ws-text')
      : rowInputs().find(el=>el.dataset.rowId===saved?.id)||rowInputs().at(-1);
    if(!target){$('ws-bottom-toggle').focus();return;}
    target.focus({preventScroll:true});
    if(saved&&(saved.id==='text'&&current.mode==='text'||saved.id===target.dataset.rowId)){
      restoreCaret(current);
    }else{
      const end=target.value.length;target.setSelectionRange(end,end);
      target.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }
  function acceptAreaRequest(request){
    if(!request||request.windowId!==windowId||!['tab','common'].includes(request.area)||
      typeof request.id!=='string'||!Number.isFinite(request.requestedAt)||
      Date.now()-request.requestedAt>5000||request.requestedAt<lastAreaRequestTime||request.id===lastAreaRequestId)return;
    lastAreaRequestId=request.id;lastAreaRequestTime=request.requestedAt;focusGeneration++;areaRequest=request;
    chrome.storage.session.set({['memoAreaFocusAck:'+windowId]:request.id}).catch(console.error);
    if(request.area==='tab'&&(!current||loading||(Number.isInteger(request.tabId)&&page?.id!==request.tabId))){refresh();return;}
    applyAreaRequest().catch(console.error);
  }
  async function refresh() {
    if(composing){deferred=true;return;}
    captureCaret();editGroup=null;
    const token=++epoch;loading=true;render();
    try {
      const [tab]=await chrome.tabs.query({active:true,windowId});
      if(token!==epoch)return;
      if(!tab||tab.id<0){current=null;page=null;return;}
      const id=await archiveStore('bind',tab.id);
      if(token!==epoch)return;
      let note=cache.get(id);
      if(!note){
        const stored=(await chrome.storage.local.get(PREFIX+id))[PREFIX+id];
        if(stored!==undefined&&!valid(stored))throw new Error('Invalid workspace data');
        note=stored||{id,mode:'text',rows:[makeRow()],createdAt:Date.now(),title:tab.title||'',persisted:false};
        cache.set(id,note);
      }
      if(token!==epoch)return;
      if(current?.id!==note.id){const saved=caretById.get(note.id);selected=note.rows.some(r=>r.id===saved?.id)?saved.id:null;}
      current=note;page=tab;
    } catch(e){if(token===epoch){current=null;page=null;showStatus('読込エラー');}console.error(e);}
    finally{if(token===epoch){loading=false;render();applyAreaRequest().catch(console.error);}}
  }
  function sourceNote(r){return [...new Set(r.sources.map(s=>s.url))].join('\n');}
  async function transfer(all) {
    if(!current||loading)return;
    const i=current.rows.findIndex(r=>r.id===selected);
    if(!all&&i<0){showStatus('転記する行を選択してください');return;}
    const chosen=(all?current.rows:current.rows.slice(i,boundary(current.rows,i))).filter(r=>r.text.trim());
    if(!chosen.length)return;
    try{await transferRows(chosen);showStatus('共通メモへ転記しました');}catch(e){showStatus('共通メモの保存エラー');console.error(e);}
  }
  async function transferRows(chosen){
    if(!commonReady||window.MemoMaintenance?.isStorageRecoveryBlocked?.())throw Error('共通メモを保存できません');
    const target=tabs.find(t=>t.id===activeTabId);
    if(!target)throw Error('共通メモを選択してください');
    if(!chosen.length)throw Error('転記する内容がありません');
    const base=Math.min(...chosen.map(r=>r.depth));
    pushHistory();
    if(target.mode==='text'){
      target.content=(target.content?target.content+'\n\n':'')+chosen.map(r=>'\t'.repeat(Math.max(0,r.depth-base))+r.text+(sourceNote(r)?'\n'+sourceNote(r):'')).join('\n');
    }else{
      const rows=chosen.map(r=>createOutlinerItem({text:r.text,note:sourceNote(r),depth:Math.max(0,r.depth-base),createdAt:Date.now()}));
      const at=target.items.findIndex(r=>r.completed);
      target.items.splice(at<0?target.items.length:at,0,...rows);
    }
    markAsDirty();renderEditor();
    await saveData();
    if(isDirty)throw Error('共通メモの保存を確認できません');
  }
  async function restoreArchived(source){
    if(!current||loading||!valid(source))throw Error('復元先のタブメモがありません');
    const target=current;
    if(hasContent(target)&&!confirm('現在のタブメモに追記しますか？'))return false;
    remember(target);
    const copied=clone(source.rows).map(r=>({...r,id:uid()}));
    if(!hasContent(target)){target.rows=copied;target.mode=source.mode;}
    else target.rows.push(...copied);
    await save(target);
    if(pending.has(target.id))throw Error('復元内容の保存に失敗しました。現在のメモから再試行してください');
    if(current===target){view.bottom=true;layout();render();requestAnimationFrame(()=>focusPrevious());}
    return true;
  }
  function focusPrevious(){
    if(!current||loading||!view.bottom){$('ws-bottom-toggle').focus();return;}
    const saved=caretById.get(current.id);
    const target=current.mode==='text'?$('ws-editor').querySelector('.ws-text'):rowInputs().find(x=>x.dataset.rowId===saved?.id)||rowInputs().at(-1);
    if(target){target.focus({preventScroll:true});restoreCaret(current);}else $('ws-bottom-toggle').focus();
  }
  async function init(){
    try{
      windowId=(await chrome.windows.getCurrent()).id;
      const stored=(await chrome.storage.local.get(VIEW))[VIEW];
      if(stored&&typeof stored.top==='boolean'&&typeof stored.bottom==='boolean')view={top:stored.top||!stored.bottom,bottom:stored.bottom,ratio:Math.max(20,Math.min(80,Number(stored.ratio)||60))};
      layout(false);
      $('ws-top-toggle').title='共通メモ（Alt+Cでフォーカス）';
      $('ws-bottom-toggle').title='タブメモ（Alt+Tでフォーカス）';
      $('ws-top-toggle').onclick=()=>{view.top=!view.top;if(!view.top)view.bottom=true;layout();};
      $('ws-bottom-toggle').onclick=()=>{view.bottom=!view.bottom;if(!view.bottom)view.top=true;layout();};
      const divider=$('ws-divider');
      function changeRatio(delta){view.ratio=Math.max(20,Math.min(80,view.ratio+delta));divider.setAttribute('aria-valuenow',String(view.ratio));layout();}
      divider.onpointerdown=e=>{if(e.button!==0)return;resize={y:e.clientY,ratio:view.ratio};divider.setPointerCapture(e.pointerId);};
      divider.onpointermove=e=>{if(!resize)return;view.ratio=Math.max(20,Math.min(80,resize.ratio+(e.clientY-resize.y)*100/Math.max(100,window.innerHeight)));layout(false);};
      divider.onpointerup=divider.onpointercancel=()=>{resize=null;layout();};
      divider.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();changeRatio(e.key==='ArrowUp'?-5:5);}};
      for(const [id,name] of Object.entries({'ws-undo':'undo','ws-redo':'redo','ws-mode':'outline','ws-transfer':'up','ws-all':'all'}))$(id).innerHTML=icon(name);
      $('ws-mode').onclick=()=>{if(current&&!loading){captureCaret();remember(current);current.mode=current.mode==='outliner'?'text':'outliner';save(current);render();}};
      $('ws-undo').onclick=()=>stepHistory();
      $('ws-redo').onclick=()=>stepHistory(true);
      for(const id of ['ws-undo','ws-redo','ws-transfer','ws-all'])$(id).addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')e.preventDefault();});
      $('ws-editor').addEventListener('keydown',e=>{
        if(e.isComposing||composing||e.keyCode===229)return;
        if((e.ctrlKey||e.metaKey)&&!e.altKey&&['z','y'].includes(e.key.toLowerCase())){
          e.preventDefault();e.stopPropagation();const el=activeInput(),rowId=el?.dataset.rowId,wasText=el?.classList.contains('ws-text');
          captureCaret();stepHistory(e.shiftKey||e.key.toLowerCase()==='y');
          if(rowId)focusRow(rowId);else if(wasText)$('ws-editor').querySelector('.ws-text')?.focus();
        }
      });
      new ResizeObserver(fitRows).observe($('ws-editor'));
      new MutationObserver(fitRows).observe(document.documentElement,{attributes:true,attributeFilter:['style','data-memo-layout']});
      const commonNumbers=$('btn-line-numbers');
      if(commonNumbers)new MutationObserver(syncNumbers).observe(commonNumbers,{attributes:true,attributeFilter:['aria-pressed','title']});
      $('ws-transfer').onclick=()=>transfer(false);
      $('ws-all').onclick=()=>transfer(true);
      $('ws-retry').onclick=retry;
      $('ws-archive').addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')e.preventDefault();});
      window.MemoArchive.init({
        capture:captureCaret,
        focusPrevious,
        flush:async()=>{await writeChain;if(pending.size)throw Error('未保存のタブメモがあります');},
        transfer:n=>transferRows(n.rows.filter(r=>r.text.trim())),
        restore:restoreArchived
      });
      $('ws-editor').addEventListener('scroll',e=>{if(current&&!loading)scrollById.set(current.id,e.target.scrollTop);},true);
      $('ws-editor').addEventListener('compositionstart',()=>{composing=true;});
      $('ws-editor').addEventListener('compositionend',()=>{composing=false;if(deferred){deferred=false;setTimeout(refresh,0);}else{setTimeout(()=>applyAreaRequest().catch(console.error),0);}});
      chrome.tabs.onActivated.addListener(info=>{if(info.windowId===windowId)refresh();});
      chrome.tabs.onUpdated.addListener((id,change,tab)=>{if(page?.id===id&&tab.windowId===windowId){page=tab;setHeader();}});
      chrome.tabs.onAttached.addListener((id,info)=>{if(info.newWindowId===windowId)refresh();});
      chrome.tabs.onDetached.addListener((id,info)=>{if(info.oldWindowId===windowId&&page?.id===id)refresh();});
      chrome.storage.onChanged.addListener((changes,area)=>{
        if(area==='session'){
          const key='memoAreaFocusRequest:'+windowId;
          if(changes[key]?.newValue)acceptAreaRequest(changes[key].newValue);
          return;
        }
        if(area!=='local')return;
        if(changes.showLineNumbers)syncNumbers();
        for(const [key,change] of Object.entries(changes)){
          if(!key.startsWith(PREFIX))continue;
          if(!valid(change.newValue)){const id=key.slice(PREFIX.length);if(current?.id!==id){cache.delete(id);histories.delete(id);caretById.delete(id);scrollById.delete(id);}continue;}
          const id=change.newValue.id;
          if(pending.has(id))continue;
          if(cache.has(id)&&JSON.stringify(cache.get(id))!==JSON.stringify(change.newValue)){
            cache.set(id,change.newValue);
            if(current?.id===id&&!$('ws-editor').contains(document.activeElement)){current=change.newValue;render();}
          }
        }
      });
      chrome.tabs.onRemoved.addListener(id=>{if(page?.id===id)refresh();});
      window.addEventListener('pagehide',()=>{if(pending.size)retry();});
      await refresh();
      workspaceReady=true;
      const requestKey='memoAreaFocusRequest:'+windowId;
      const ackKey='memoAreaFocusAck:'+windowId;
      const requests=await chrome.storage.session.get([requestKey,ackKey]);
      const request=requests[requestKey];
      if(request?.id!==requests[ackKey])acceptAreaRequest(request);
      await applyAreaRequest();
    }catch(e){showStatus('初期化エラー');console.error(e);}
  }
  document.addEventListener('DOMContentLoaded',init);
})();
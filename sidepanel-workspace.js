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
  let selected=null, view={top:true,bottom:false,ratio:60}, statusError=false, loading=false;
  const cache=new Map(), pending=new Map(), histories=new Map();
  let writeChain=Promise.resolve();
  const showStatus=(msg='')=>{$('ws-status').textContent=msg; $('ws-retry').hidden=!statusError;};
  function save(note) {
    if(!note || (!note.persisted && !hasContent(note))) return;
    note.persisted=true; note.updatedAt=Date.now();
    const snap=clone(note);
    pending.set(note.id,snap);
    showStatus('保存中…');
    writeChain=writeChain.catch(()=>{}).then(async()=>{
      if(pending.get(note.id)!==snap) return;
      try {
        await chrome.storage.local.set({[PREFIX+snap.id]:snap});
        if(pending.get(note.id)===snap) pending.delete(note.id);
        failed.delete(note.id); statusError=failed.size>0; showStatus(statusError?'保存エラー':pending.size?'保存中…':'');
      } catch(e) { failed.add(note.id); statusError=true; showStatus('保存エラー'); console.error(e); }
    });
    return writeChain;
  }
  function retry() { statusError=false; for(const id of pending.keys()) if(cache.has(id)) save(cache.get(id)); }
  function remember(note) {
    const h=histories.get(note.id)||[]; h.push(clone({rows:note.rows,mode:note.mode})); if(h.length>50)h.shift(); histories.set(note.id,h);
  }
  function undoLocal() {
    const h=current&&histories.get(current.id); if(!h?.length)return;
    Object.assign(current,h.pop()); save(current); render();
  }
  function layout(persist=true) {
    document.body.classList.toggle('ws-top-closed',!view.top);
    document.body.classList.toggle('ws-bottom-closed',!view.bottom);
    $('ws-divider').setAttribute('aria-valuenow',String(view.ratio));
    document.body.style.setProperty('--ws-top-flex',String(view.ratio));
    document.body.style.setProperty('--ws-bottom-flex',String(100-view.ratio));
    $('ws-top-toggle').setAttribute('aria-expanded',String(view.top));
    $('ws-bottom-toggle').setAttribute('aria-expanded',String(view.bottom));
    $('ws-top-toggle').textContent=(view.top?'⌄':'›')+' 共通メモ';
    $('ws-bottom-toggle').textContent=(view.bottom?'⌄':'›')+' タブメモ';
    $('ws-divider').hidden=!(view.top&&view.bottom);
    $('ws-body').hidden=!view.bottom;
    if(persist) chrome.storage.local.set({[VIEW]:view}).catch(console.error);
  }
  function setHeader() {
    $('ws-page').textContent=page?.title||'ブラウザタブ';
    $('ws-page').title=page?.url||'';
    $('ws-preview').textContent=current?.rows.find(r=>r.text.trim())?.text||'';
  }
  function focusRow(id) { requestAnimationFrame(()=>{ const el=[...$('ws-editor').querySelectorAll('input')].find(x=>x.dataset.rowId===id); el?.focus(); }); }
  function changeStructure(note, fn, id) { remember(note); fn(); save(note); render(); if(id)focusRow(id); }
  function render() {
    setHeader();
    const host=$('ws-editor'); host.replaceChildren();
    $('ws-mode').disabled=!current||loading; $('ws-transfer').disabled=!current||loading;
    $('ws-all').disabled=!current||loading; $('ws-undo').disabled=!current||loading;
    if(!current || loading) { host.textContent=loading?'読込中…':'タブメモを利用できません'; return; }
    const note=current;
    $('ws-mode').value=note.mode;
    if(note.mode==='text') {
      const el=document.createElement('textarea'); el.className='ws-text'; el.placeholder='このタブで考えたこと…'; el.value=toText(note.rows); el.spellcheck=false;
      el.addEventListener('input',()=>{ note.rows=fromText(el.value,note.rows,page); save(note); setHeader(); });
      host.append(el); return;
    }
    if(!note.rows.length)note.rows.push(makeRow());
    for(let i=0;i<note.rows.length;i++) {
      const r=note.rows[i], end=boundary(note.rows,i);
      const row=document.createElement('div'); row.className='ws-line'; row.style.paddingLeft=Math.min(r.depth*14,84)+'px';
      const fold=document.createElement('button'); fold.type='button'; fold.textContent=end>i+1?(r.collapsed?'▸':'▾'):'·'; fold.disabled=end===i+1; fold.title='子項目の折りたたみ';
      fold.setAttribute('aria-expanded',String(!r.collapsed)); fold.onclick=()=>changeStructure(note,()=>{r.collapsed=!r.collapsed;},r.id);
      const input=document.createElement('input'); input.value=r.text; input.dataset.rowId=r.id; input.spellcheck=false; input.placeholder=i===0?'このタブで考えたこと…':''; input.setAttribute('aria-label','タブメモ項目');
      input.onfocus=()=>{selected=r.id;};
      input.oninput=()=>{r.text=input.value;if(r.text.trim())addSource(r,page);save(note);setHeader();};
      input.onkeydown=e=>{
        if(e.isComposing||composing||e.keyCode===229)return;
        if(e.key==='Enter') {e.preventDefault();const n=makeRow('',r.depth);changeStructure(note,()=>note.rows.splice(end,0,n),n.id);}
        else if(e.key==='Tab' && (e.shiftKey?r.depth>0:i>0)) {
          e.preventDefault();const next=e.shiftKey?r.depth-1:Math.min(r.depth+1,note.rows[i-1].depth+1);
          const delta=next-r.depth;changeStructure(note,()=>note.rows.slice(i,end).forEach(x=>x.depth=Math.max(0,x.depth+delta)),r.id);
        } else if(e.key==='Backspace'&&!r.text&&note.rows.length>1&&end===i+1){
          e.preventDefault();const target=note.rows[Math.max(0,i-1)]?.id;changeStructure(note,()=>note.rows.splice(i,1),target===r.id?null:target);
        } else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          const inputs=[...host.querySelectorAll('input')], at=inputs.indexOf(input), next=inputs[at+(e.key==='ArrowUp'?-1:1)];
          if(next){e.preventDefault();next.focus();}
        }
      };
      const src=document.createElement('span');src.className='ws-source';src.textContent=r.sources.length?'↗':'';src.title=r.sources.map(s=>s.url).join('\n');
      const del=document.createElement('button');del.type='button';del.textContent='×';del.title='項目を削除';del.onclick=()=>{if(end>i+1&&!confirm('子項目も削除しますか？'))return;changeStructure(note,()=>note.rows.splice(i,end-i));};
      row.append(fold,input,src,del);host.append(row);
      if(r.collapsed)i=end-1;
    }
    const add=document.createElement('button');add.type='button';add.className='ws-add';add.textContent='＋ 項目';add.onclick=()=>{const r=makeRow();changeStructure(note,()=>note.rows.push(r),r.id);};host.append(add);
  }
  async function refresh() {
    if(composing){deferred=true;return;}
    const token=++epoch;loading=true;render();
    try {
      const [tab]=await chrome.tabs.query({active:true,windowId});
      if(token!==epoch)return;
      if(!tab||tab.id<0){current=null;page=null;return;}
      const key=BIND+tab.id;
      let id=(await chrome.storage.session.get(key))[key];
      if(token!==epoch)return;
      if(!id){id=uid();await chrome.storage.session.set({[key]:id});}
      if(token!==epoch)return;
      let note=cache.get(id);
      if(!note){
        const stored=(await chrome.storage.local.get(PREFIX+id))[PREFIX+id];
        if(stored!==undefined&&!valid(stored))throw new Error('Invalid workspace data');
        note=stored||{id,mode:'outliner',rows:[makeRow()],createdAt:Date.now(),title:tab.title||'',persisted:false};
        cache.set(id,note);
      }
      if(token!==epoch)return;
      if(current?.id!==note.id)selected=null;
      current=note;page=tab;
    } catch(e){if(token===epoch){current=null;page=null;showStatus('読込エラー');}console.error(e);}
    finally{if(token===epoch){loading=false;render();}}
  }
  function sourceNote(r){return [...new Set(r.sources.map(s=>s.url))].join('\n');}
  async function transfer(all) {
    if(!current||loading||window.MemoMaintenance?.isStorageRecoveryBlocked?.())return;
    const target=tabs.find(t=>t.id===activeTabId);
    if(!target){showStatus('共通メモを選択してください');return;}
    const i=current.rows.findIndex(r=>r.id===selected);
    if(!all&&i<0){showStatus('転記する行を選択してください');return;}
    const chosen=(all?current.rows:current.rows.slice(i,boundary(current.rows,i))).filter(r=>r.text.trim());
    if(!chosen.length)return;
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
    try{await saveData();showStatus('共通メモへ転記しました');}catch(e){showStatus('共通メモの保存エラー');console.error(e);}
  }
  async function archives() {
    const select=$('ws-archive-list');select.replaceChildren();
    const first=new Option('保管メモを選択','');select.add(first);
    const [stored,bindings,live]=await Promise.all([chrome.storage.local.get(null),chrome.storage.session.get(null),chrome.tabs.query({})]);
    const liveIds=new Set(live.map(t=>bindings[BIND+t.id]).filter(Boolean));
    Object.entries(stored).filter(([k,v])=>k.startsWith(PREFIX)&&valid(v)&&hasContent(v)&&!liveIds.has(v.id))
      .sort((a,b)=>(b[1].updatedAt||0)-(a[1].updatedAt||0)).forEach(([k,v])=>select.add(new Option((v.rows.find(r=>r.text.trim())?.text||v.title).slice(0,55),k)));
    select.hidden=false;
    if(select.options.length===1)showStatus('保管メモはありません');
  }
  async function restore() {
    const key=$('ws-archive-list').value; if(!key||!current||loading)return;
    const target=current;const token=epoch;
    const source=(await chrome.storage.local.get(key))[key];
    if(token!==epoch||current!==target||!valid(source))return;
    if(hasContent(target)&&!confirm('現在のタブメモに追記しますか？'))return;
    remember(target);
    if(!hasContent(target)){target.rows=clone(source.rows);target.mode=source.mode;}
    else target.rows.push(...clone(source.rows).map(r=>({...r,id:uid()})));
    save(target);$('ws-archive-list').hidden=true;render();
  }
  async function init(){
    try{
      windowId=(await chrome.windows.getCurrent()).id;
      const stored=(await chrome.storage.local.get(VIEW))[VIEW];
      if(stored&&typeof stored.top==='boolean'&&typeof stored.bottom==='boolean')view={top:stored.top||!stored.bottom,bottom:stored.bottom,ratio:Math.max(20,Math.min(80,Number(stored.ratio)||60))};
      layout(false);
      $('ws-top-toggle').onclick=()=>{view.top=!view.top;if(!view.top)view.bottom=true;layout();};
      $('ws-bottom-toggle').onclick=()=>{view.bottom=!view.bottom;if(!view.bottom)view.top=true;layout();};
      const divider=$('ws-divider');
      function changeRatio(delta){view.ratio=Math.max(20,Math.min(80,view.ratio+delta));divider.setAttribute('aria-valuenow',String(view.ratio));layout();}
      divider.onpointerdown=e=>{if(e.button!==0)return;resize={y:e.clientY,ratio:view.ratio};divider.setPointerCapture(e.pointerId);};
      divider.onpointermove=e=>{if(!resize)return;view.ratio=Math.max(20,Math.min(80,resize.ratio+(e.clientY-resize.y)*100/Math.max(100,window.innerHeight)));layout(false);};
      divider.onpointerup=divider.onpointercancel=()=>{resize=null;layout();};
      divider.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();changeRatio(e.key==='ArrowUp'?-5:5);}};
      $('ws-mode').onchange=e=>{if(current){remember(current);current.mode=e.target.value;save(current);render();}};
      $('ws-undo').onclick=undoLocal;
      $('ws-transfer').onclick=()=>transfer(false);
      $('ws-all').onclick=()=>transfer(true);
      $('ws-retry').onclick=retry;
      $('ws-archive').onclick=()=>archives().catch(e=>{showStatus('保管メモ読込エラー');console.error(e);});
      $('ws-archive-list').onchange=()=>restore().catch(console.error);
      $('ws-editor').addEventListener('compositionstart',()=>{composing=true;});
      $('ws-editor').addEventListener('compositionend',()=>{composing=false;if(deferred){deferred=false;setTimeout(refresh,0);}});
      chrome.tabs.onActivated.addListener(info=>{if(info.windowId===windowId)refresh();});
      chrome.tabs.onUpdated.addListener((id,change,tab)=>{if(page?.id===id&&tab.windowId===windowId){page=tab;setHeader();}});
      chrome.tabs.onAttached.addListener((id,info)=>{if(info.newWindowId===windowId)refresh();});
      chrome.tabs.onDetached.addListener((id,info)=>{if(info.oldWindowId===windowId&&page?.id===id)refresh();});
      chrome.storage.onChanged.addListener((changes,area)=>{
        if(area!=='local')return;
        for(const [key,change] of Object.entries(changes)){
          if(!key.startsWith(PREFIX)||!valid(change.newValue))continue;
          const id=change.newValue.id;
          if(pending.has(id))continue;
          if(cache.has(id)&&JSON.stringify(cache.get(id))!==JSON.stringify(change.newValue)){
            cache.set(id,change.newValue);
            if(current?.id===id&&!$('ws-editor').contains(document.activeElement)){current=change.newValue;render();}
          }
        }
      });
      chrome.tabs.onRemoved.addListener(id=>{chrome.storage.session.remove(BIND+id).catch(console.error);if(page?.id===id)refresh();});
      window.addEventListener('pagehide',()=>{if(pending.size)retry();});
      await refresh();
    }catch(e){showStatus('初期化エラー');console.error(e);}
  }
  document.addEventListener('DOMContentLoaded',init);
})();
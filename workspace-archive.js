(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const body=n=>n.rows.map(r=>'\t'.repeat(Math.min(r.depth,100))+r.text).join('\n');
  const urls=n=>[...new Set(n.rows.flatMap(r=>r.sources.map(s=>s.url)))];
  const title=n=>n.lastPageTitle||n.title||n.rows.flatMap(r=>r.sources).at(-1)?.title||'無題のタブ';
  const matches=(n,q)=>[title(n),body(n),n.lastPageUrl||'',...urls(n)].join('\n').toLocaleLowerCase().includes(q.trim().toLocaleLowerCase());
  const RETENTION_MS=72*60*60*1000;
  const remaining=(n,now)=>Number.isFinite(n.expiresAt)?Math.max(0,n.expiresAt-now):null;
  function expiryLabel(ms){if(ms===null)return '期限確認中';if(ms<=0)return '期限切れ';if(ms>=86400000)return '残り'+Math.floor(ms/86400000)+'日'+Math.floor(ms%86400000/3600000)+'時間';if(ms>=3600000)return '残り'+Math.ceil(ms/3600000)+'時間';return '残り'+Math.max(1,Math.ceil(ms/60000))+'分';}
  const date=n=>new Date(n.archivedAt||n.updatedAt||n.createdAt||0);
  const day=n=>date(n).toLocaleDateString('ja-JP');
  if(typeof module!=='undefined'&&module.exports){module.exports={body,urls,title,matches,day,remaining,expiryLabel};return;}
  const api=(action,payload)=>chrome.runtime.sendMessage({type:'MEMO_WORKSPACE_STORE',action,payload}).then(r=>{if(!r?.ok)throw Error(r?.error||'保存サービスに接続できません');return r.data;});
  let notes=[],expanded=new Set(),batches=[],busy=false,previous=null,loadId=0,undoTimer=null,refreshTimer=null,expiryTimer=null;
  let bridge=null;
  function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
  function button(label,fn,cls=''){const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;}
  function status(text){$('wa-status').textContent=text;}
  function showError(e){console.error(e);status('操作できませんでした。再読み込みしてお試しください。');}
  async function refresh(){
    const id=++loadId;
    const data=await api('list');
    if(id!==loadId||!$('wa-dialog').open)return;
    notes=data;render();
  }
  function setBusy(on){busy=on;$('wa-dialog').setAttribute('aria-busy',String(on));$('wa-clear').disabled=on||!notes.length;}
  async function act(fn){if(busy)return;setBusy(true);try{await fn();}catch(e){showError(e);}finally{setBusy(false);}}
  function updateUndo(){
    clearTimeout(undoTimer);
    batches=batches.filter(b=>Date.now()<b.undoUntil);
    const host=$('wa-undo');host.replaceChildren();host.hidden=!batches.length;
    for(const b of batches){
      const row=el('div','wa-undo-row');row.append(el('span','',b.notes.length+'件を削除しました'),button('取り消す',()=>act(async()=>{
        await api('undo',b);batches=batches.filter(x=>x!==b);updateUndo();await refresh();status('取り消しました');
      })));host.append(row);
    }
    if(batches.length)undoTimer=setTimeout(updateUndo,Math.max(10,Math.min(...batches.map(b=>b.undoUntil))-Date.now()+10));
  }
  async function remove(ids){
    const b=await api('delete',ids);batches.push(b);updateUndo();
    notes=notes.filter(n=>!ids.includes(n.id));render();await refresh();
  }
  function visibleNotes(){
    const now=Date.now(),q=$('wa-search').value,soon=$('wa-filter').value==='soon';
    return notes.filter(n=>{const ms=remaining(n,now);return (ms===null||ms>0)&&(!soon||(ms!==null&&ms<=86400000))&&matches(n,q);}).sort((a,b)=>$('wa-sort').value==='expiry'?(a.expiresAt??Infinity)-(b.expiresAt??Infinity):(b.archivedAt||b.updatedAt||0)-(a.archivedAt||a.updatedAt||0));
  }
  function paintExpiry(el,n,now=Date.now()){
    const ms=remaining(n,now),label=el.querySelector('.wa-expiry-label'),bar=el.querySelector('.wa-expiry-fill');
    label.textContent=expiryLabel(ms);
    label.title=Number.isFinite(n.expiresAt)?'削除期限：'+new Date(n.expiresAt).toLocaleString('ja-JP'):'';
    bar.style.width=(ms===null?0:Math.min(100,ms/RETENTION_MS*100))+'%';
    el.classList.toggle('wa-soon',ms!==null&&ms<=86400000);
  }
  function scheduleExpiry(){
    clearTimeout(expiryTimer);if(!$('wa-dialog').open)return;
    const now=Date.now(),future=notes.map(n=>remaining(n,now)).filter(ms=>ms!==null&&ms>0);
    expiryTimer=setTimeout(()=>{
      if(!$('wa-dialog').open)return;
      const before=notes.length;notes=notes.filter(n=>remaining(n,Date.now())!==0);
      if(notes.length!==before){render();refresh().catch(showError);return;}
      if($('wa-filter').value==='soon'){render();return;}
      $('wa-list').querySelectorAll('.wa-expiry').forEach(el=>{const n=notes.find(x=>x.id===el.dataset.id);if(n)paintExpiry(el,n);});
      scheduleExpiry();
    },Math.max(20,Math.min(60000,...future)+5));
  }
  async function readCurrent(n){
    if(remaining(n,Date.now())===0){render();throw Error('期限切れ');}
    return api('read',n.id);
  }
  function render(){
    const host=$('wa-list'),y=host.scrollTop;host.replaceChildren();
    const q=$('wa-search').value,visible=visibleNotes();
    scheduleExpiry();
    $('wa-count').textContent=visible.length===notes.length?notes.length+'件':visible.length+' / '+notes.length+'件';
    $('wa-clear').disabled=busy||!notes.length;
    $('wa-expand').disabled=!visible.length;
    $('wa-expand').textContent=visible.length&&visible.every(n=>expanded.has(n.id))?'すべて折りたたむ':'すべて展開';
    if(!visible.length){host.append(el('p','wa-empty',q?'一致するメモはありません':'閉じたタブのメモはありません'));return;}
    let prev='';
    for(const n of visible){
      const d=day(n);
      if(d!==prev){host.append(el('h3','wa-day',d));prev=d;}
      const card=el('article','wa-card'),head=el('div','wa-card-head');
      head.append(el('strong','wa-title',title(n)),el('time','wa-time',date(n).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})));
      const expiry=el('div','wa-expiry');expiry.dataset.id=n.id;
      const expiryLabelEl=el('span','wa-expiry-label'),track=el('span','wa-expiry-track'),fill=el('span','wa-expiry-fill');track.append(fill);expiry.append(expiryLabelEl,track);paintExpiry(expiry,n);
      const text=el('div','wa-body',body(n));text.classList.toggle('wa-expanded',expanded.has(n.id));
      const toggle=button(expanded.has(n.id)?'折りたたむ':'全文を表示',()=>{
        if(expanded.has(n.id))expanded.delete(n.id);else expanded.add(n.id);
        text.classList.toggle('wa-expanded',expanded.has(n.id));toggle.textContent=expanded.has(n.id)?'折りたたむ':'全文を表示';toggle.setAttribute('aria-expanded',String(expanded.has(n.id)));
      },'wa-expand-one');
      toggle.setAttribute('aria-expanded',String(expanded.has(n.id)));
      const sources=urls(n);if(n.lastPageUrl&&!sources.includes(n.lastPageUrl))sources.push(n.lastPageUrl);
      const source=el('details','wa-sources');source.append(el('summary','',sources.length?'出典 '+sources.length+'件':'出典なし'));
      for(const u of sources){const line=el('div','wa-url',u);source.append(line);}
      const actions=el('div','wa-actions');
      const transfer=button('共通メモへ',()=>act(async()=>{await bridge.transfer(await readCurrent(n));status('共通メモへの転記を保存しました');}));
      const copy=button('コピー',()=>act(async()=>{await navigator.clipboard.writeText(body(await readCurrent(n)));status('コピーしました');}));
      const restore=button('復元',()=>act(async()=>{if(await bridge.restore(await readCurrent(n))){close(false);}}));
      const del=button('削除',()=>act(()=>remove([n.id])),'wa-delete');del.setAttribute('aria-label',title(n)+' を削除');
      actions.append(transfer,copy,restore,del);
      card.append(head,expiry,text,toggle,source,actions);host.append(card);
      toggle.hidden=!expanded.has(n.id)&&text.scrollHeight<=text.clientHeight+1;
    }
    host.scrollTop=y;
  }
  function close(restoreFocus=true){
    const dialog=$('wa-dialog');if(!dialog.open)return;
    dialog.close();++loadId;clearTimeout(expiryTimer);
    if(restoreFocus){if(previous?.isConnected&&previous!==document.body)previous.focus({preventScroll:true});else bridge?.focusPrevious?.();}
  }
  async function open(){
    const dialog=$('wa-dialog');if(dialog.open)return;
    previous=document.activeElement;bridge?.capture?.();dialog.showModal();$('wa-search').value='';expanded.clear();notes=[];render();status('読み込み中…');
    $('wa-search').focus();try{await bridge.flush();await refresh();status('');}catch(e){showError(e);}updateUndo();
  }
  function init(adapter){
    bridge=adapter;
    $('ws-archive').onclick=()=>open();
    $('wa-back').onclick=()=>close();
    $('wa-dialog').addEventListener('cancel',e=>{e.preventDefault();close();});
    $('wa-search').oninput=render;
    $('wa-filter').onchange=render;$('wa-sort').onchange=render;
    $('wa-expand').onclick=()=>{const visible=visibleNotes();const collapse=visible.every(n=>expanded.has(n.id));for(const n of visible){if(collapse)expanded.delete(n.id);else expanded.add(n.id);}render();};
    $('wa-clear').onclick=()=>act(async()=>{if(notes.length&&confirm('保管メモ '+notes.length+' 件をすべて削除しますか？'))await remove(notes.map(n=>n.id));});
    $('wa-reload').onclick=()=>act(refresh);
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(!$('wa-dialog').open||!['local','session'].includes(area))return;
      if(!Object.keys(changes).some(k=>k.startsWith('memoWorkspaceV1:')||k.startsWith('memoWorkspaceBindingV1:')))return;
      clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if($('wa-dialog').open)refresh().catch(showError);},150);
    });
  }
  window.MemoArchive={init,close,open};
})();
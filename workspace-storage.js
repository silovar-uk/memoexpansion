/* Single writer for tab-workspace data. No common memo keys are written here. */
(function(root){
  'use strict';
  const PREFIX='memoWorkspaceV1:', BIND='memoWorkspaceBindingV1:', UNDO_MS=10000;
  const valid=n=>n&&typeof n.id==='string'&&n.id.length>0&&n.id.length<=128&&['text','outliner'].includes(n.mode)&&Array.isArray(n.rows)&&n.rows.every(r=>r&&typeof r.id==='string'&&typeof r.text==='string'&&Number.isInteger(r.depth)&&r.depth>=0&&Array.isArray(r.sources)&&r.sources.every(s=>s&&typeof s.url==='string'));
  const nonempty=n=>valid(n)&&n.rows.some(r=>r.text.trim());
  const archiveList=(stored,bindings,tabs)=>{
    const live=new Set(tabs.map(t=>bindings[BIND+t.id]).filter(Boolean));
    return Object.entries(stored).filter(([k,n])=>nonempty(n)&&k===PREFIX+n.id&&!live.has(n.id)).map(([,n])=>n).sort((a,b)=>(b.updatedAt||b.createdAt||0)-(a.updatedAt||a.createdAt||0));
  };
  function createStore(chrome,clock=Date.now,uid=()=>crypto.randomUUID()){
    const local=chrome.storage.local;let chain=Promise.resolve();
    const serial=fn=>{const task=chain.then(fn);chain=task.catch(()=>{});return task;};
    const get=async id=>(await local.get(PREFIX+id))[PREFIX+id];
    const list=async()=>archiveList(...await Promise.all([local.get(null),chrome.storage.session.get(null),chrome.tabs.query({})]));
    const save=async n=>{
      if(!valid(n))throw Error('Invalid workspace');
      const old=await get(n.id);
      if(old&&(old.deleted||old.archiveWriteBlocked))throw Error('Archived/deleted workspace cannot be written');
      if(old&&!valid(old))throw Error('Invalid existing workspace');
      if(old&&Number(old.updatedAt)>Number(n.updatedAt))throw Error('Stale workspace write');
      await local.set({[PREFIX+n.id]:n});return true;
    };
    const remove=async ids=>{
      if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=='string'))throw Error('Invalid selection');
      const allowed=new Map((await list()).map(n=>[n.id,n]));
      const notes=[...new Set(ids)].map(id=>allowed.get(id));
      if(notes.some(n=>!n))throw Error('Selection changed; reload the archive');
      const token=uid(),undoUntil=clock()+UNDO_MS,records={};
      for(const n of notes)records[PREFIX+n.id]={id:n.id,deleted:true,token,undoUntil};
      // Replaces the actual record atomically, leaving no body in storage.
      await local.set(records);
      return {notes,token,undoUntil};
    };
    const undo=async batch=>{
      if(!batch||!Array.isArray(batch.notes)||!batch.notes.length||batch.notes.some(n=>!valid(n)))throw Error('Invalid undo');
      const records={};
      for(const n of batch.notes){
        const old=await get(n.id);
        if(!old?.deleted||old.token!==batch.token||clock()>=old.undoUntil)throw Error('Undo expired or already used');
        // Restored archive is read-only; a delayed writer must never overwrite it.
        records[PREFIX+n.id]={...n,archiveWriteBlocked:true};
      }
      await local.set(records);return true;
    };
    return {dispatch(action,payload){return serial(()=>{
      switch(action){case 'save':return save(payload);case 'list':return list();case 'delete':return remove(payload);case 'undo':return undo(payload);default:throw Error('Unknown workspace action');}
    });}};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={createStore,archiveList,valid,PREFIX,BIND,UNDO_MS};return;}
  const store=createStore(root.chrome);
  root.chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg?.type!=='MEMO_WORKSPACE_STORE'||sender.id!==root.chrome.runtime.id)return;
    store.dispatch(msg.action,msg.payload).then(data=>reply({ok:true,data}),err=>{console.error(err);reply({ok:false,error:String(err.message||err)});});
    return true;
  });
})(globalThis);

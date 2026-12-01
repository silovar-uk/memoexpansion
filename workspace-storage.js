/* Single writer for tab-workspace records; common memo keys are never modified. */
(function(root){
  'use strict';
  const PREFIX='memoWorkspaceV1:', BIND='memoWorkspaceBindingV1:', UNDO_MS=10000, RETENTION_MS=72*60*60*1000, ALARM='memoWorkspaceExpiry';
  const valid=n=>n&&typeof n.id==='string'&&n.id.length>0&&n.id.length<=128&&['text','outliner'].includes(n.mode)&&Array.isArray(n.rows)&&n.rows.every(r=>r&&typeof r.id==='string'&&typeof r.text==='string'&&Number.isInteger(r.depth)&&r.depth>=0&&Array.isArray(r.sources)&&r.sources.every(s=>s&&typeof s.url==='string'));
  const nonempty=n=>valid(n)&&n.rows.some(r=>r.text.trim());
  const hasDeadline=n=>Number.isFinite(n?.archivedAt)&&Number.isFinite(n?.expiresAt)&&n.expiresAt===n.archivedAt+RETENTION_MS;
  const expired=(n,now)=>hasDeadline(n)&&now>=n.expiresAt;
  const activeIds=(bindings,tabs)=>new Set(tabs.map(t=>bindings[BIND+t.id]).filter(Boolean));
  const archiveList=(stored,bindings,tabs,now=Date.now())=>{
    const live=activeIds(bindings,tabs);
    return Object.entries(stored).filter(([k,n])=>nonempty(n)&&k===PREFIX+n.id&&!live.has(n.id)&&!expired(n,now)).map(([,n])=>n).sort((a,b)=>(b.archivedAt||b.updatedAt||b.createdAt||0)-(a.archivedAt||a.updatedAt||a.createdAt||0));
  };
  const deadline=(n,at)=>({...n,archivedAt:at,expiresAt:at+RETENTION_MS});
  const tombstone=(id,now)=>({id,deleted:true,deletedAt:now,reason:'expired'});
  function createStore(chrome,clock=Date.now,uid=()=>crypto.randomUUID()){
    const local=chrome.storage.local,session=chrome.storage.session;let chain=Promise.resolve();
    const serial=fn=>{const task=chain.then(fn);chain=task.catch(()=>{});return task;};
    const get=async id=>(await local.get(PREFIX+id))[PREFIX+id];
    const state=async()=>Promise.all([local.get(null),session.get(null),chrome.tabs.query({})]);
    async function reconcile(){
      const [stored,bindings,tabs]=await state(),live=activeIds(bindings,tabs),now=clock(),changes={};
      for(const [k,n] of Object.entries(stored)){
        if(!n||k!==PREFIX+n.id||!k.startsWith(PREFIX)||live.has(n.id)||n.deleted)continue;
        if(!valid(n)&&!(n.closedStub&&hasDeadline(n)))continue; // preserve malformed records
        if(!hasDeadline(n)){
          // Exact closure unknown (legacy, restart or upgrade): grant a fresh 72h.
          if(valid(n))changes[k]=deadline(n,now);
        }else if(expired(n,now)){changes[k]=tombstone(n.id,now);}
      }
      // Recheck live bindings immediately before destructive writes.
      if(Object.keys(changes).length){
        const [freshBindings,freshTabs]=await Promise.all([session.get(null),chrome.tabs.query({})]);
        const freshLive=activeIds(freshBindings,freshTabs);
        for(const [k,n] of Object.entries(changes))if(freshLive.has(n.id))delete changes[k];
        if(Object.keys(changes).length)await local.set(changes);
      }
      return Object.keys(changes).length;
    }
    const list=async()=>{await reconcile();return archiveList(...await state(),clock());};
    async function bind(tabId){
      if(!Number.isInteger(tabId)||tabId<0)throw Error('Invalid tab');
      const tabs=await chrome.tabs.query({});
      if(!tabs.some(t=>t.id===tabId))throw Error('Tab no longer open');
      const key=BIND+tabId;
      let id=(await session.get(key))[key];
      if(id){
        const n=await get(id);
        if(!n||(!n.deleted&&!n.closedStub&&!hasDeadline(n)))return id;
        // Never resurrect an archived/expired record into an active tab.
        if(n&&!valid(n)&&!n.deleted&&!n.closedStub)throw Error('Invalid existing workspace');
      }
      id=uid();await session.set({[key]:id});return id;
    }
    async function closeTab({tabId,at}){
      if(!Number.isInteger(tabId))return;
      const key=BIND+tabId,id=(await session.get(key))[key];if(!id)return;
      const [bindings,tabs]=await Promise.all([session.get(null),chrome.tabs.query({})]);
      if(activeIds(bindings,tabs.filter(t=>t.id!==tabId)).has(id))return; // another live binding protects this note
      const old=await get(id);
      const now=clock(),closedAt=Number.isFinite(at)?Math.min(at,now):now;
      if(old===undefined)await local.set({[PREFIX+id]:deadline({id,closedStub:true},closedAt)});
      else if(valid(old)&&!hasDeadline(old))await local.set({[PREFIX+id]:deadline(old,closedAt)});
      // A malformed record is preserved; an existing deadline is never extended.
      await session.remove(key);
    }
    const save=async n=>{
      if(!valid(n))throw Error('Invalid workspace');
      const old=await get(n.id);
      if(old&&(old.deleted||old.archiveWriteBlocked))throw Error('Archived/deleted workspace cannot be written');
      if(old&&!valid(old)&&!(old.closedStub&&hasDeadline(old)))throw Error('Invalid existing workspace');
      if(old&&Number(old.updatedAt)>Number(n.updatedAt))throw Error('Stale workspace write');
      const [bindings,tabs]=await Promise.all([session.get(null),chrome.tabs.query({})]);
      const live=activeIds(bindings,tabs).has(n.id);
      const now=clock();
      if(!live&&!old&&!Object.values(bindings).includes(n.id))throw Error('Workspace binding no longer valid');
      if(!live&&old&&expired(old,now)){await local.set({[PREFIX+n.id]:tombstone(n.id,now)});throw Error('Workspace expired');}
      // Only the worker defines lifecycle metadata. Late saves preserve the closure deadline.
      const {archivedAt,expiresAt,deleted,archiveWriteBlocked,closedStub,...clean}=n;
      let record=clean;
      if(hasDeadline(old))record=deadline(clean,old.archivedAt);
      else if(!live)record=deadline(clean,now);
      await local.set({[PREFIX+n.id]:record});return true;
    };
    const remove=async ids=>{
      if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=='string'))throw Error('Invalid selection');
      const allowed=new Map((await list()).map(n=>[n.id,n]));
      const notes=[...new Set(ids)].map(id=>allowed.get(id));
      if(notes.some(n=>!n))throw Error('Selection changed; reload the archive');
      const [bindings,tabs]=await Promise.all([session.get(null),chrome.tabs.query({})]),live=activeIds(bindings,tabs);
      if(notes.some(n=>live.has(n.id)||expired(n,clock())))throw Error('Selection changed; reload the archive');
      const token=uid(),undoUntil=clock()+UNDO_MS,records={};
      for(const n of notes)records[PREFIX+n.id]={id:n.id,deleted:true,token,undoUntil};
      await local.set(records);return {notes,token,undoUntil};
    };
    const undo=async batch=>{
      if(!batch||!Array.isArray(batch.notes)||!batch.notes.length||batch.notes.some(n=>!valid(n)))throw Error('Invalid undo');
      const records={};
      for(const n of batch.notes){
        const old=await get(n.id);
        if(!old?.deleted||old.token!==batch.token||clock()>=old.undoUntil||expired(n,clock()))throw Error('Undo expired or already used');
        records[PREFIX+n.id]={...n,archiveWriteBlocked:true};
      }
      await local.set(records);return true;
    };
    return {dispatch(action,payload){return serial(()=>{
      switch(action){case 'save':return save(payload);case 'bind':return bind(payload);case 'close':return closeTab(payload);case 'sweep':return reconcile();case 'list':return list();case 'read':return list().then(notes=>{const n=notes.find(x=>x.id===payload);if(!n)throw Error('Archive unavailable');return n;});case 'delete':return remove(payload);case 'undo':return undo(payload);default:throw Error('Unknown workspace action');}
    });}};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={createStore,archiveList,valid,PREFIX,BIND,UNDO_MS,RETENTION_MS,expired,hasDeadline};return;}
  const c=root.chrome,store=createStore(c);
  c.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg?.type!=='MEMO_WORKSPACE_STORE'||sender.id!==c.runtime.id)return;
    if(!['save','bind','list','read','delete','undo'].includes(msg.action)){reply({ok:false,error:'Unknown action'});return;}
    store.dispatch(msg.action,msg.payload).then(data=>reply({ok:true,data}),err=>{console.error(err);reply({ok:false,error:String(err.message||err)});});
    return true;
  });
  const sweep=()=>store.dispatch('sweep').catch(console.error);
  async function ensureAlarm(){
    try{if(!await c.alarms.get(ALARM))await c.alarms.create(ALARM,{periodInMinutes:15});}catch(e){console.error(e);}
  }
  c.tabs.onRemoved.addListener(tabId=>store.dispatch('close',{tabId,at:Date.now()}).catch(console.error));
  c.alarms.onAlarm.addListener(alarm=>{if(alarm.name===ALARM)sweep();});
  c.runtime.onStartup.addListener(()=>{ensureAlarm();sweep();});
  c.runtime.onInstalled.addListener(()=>{ensureAlarm();sweep();});
  ensureAlarm();sweep();
})(globalThis);

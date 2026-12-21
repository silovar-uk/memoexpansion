const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const manifest=JSON.parse(read('manifest.json')),workspace=read('sidepanel-workspace.js'),background=read('background.js'),common=read('sidepanel-focus.js');
for (const platform of ['default','windows','linux','mac']) {
  assert.equal(manifest.commands['focus-tab-memo'].suggested_key[platform],'Alt+A');
  assert.equal(manifest.commands['focus-common-memo'].suggested_key[platform],'Alt+C');
  assert.equal(manifest.commands['open-memo-panel'].suggested_key[platform],'Alt+T');
}
assert.ok(workspace.includes('タブメモ（Alt+Aでフォーカス）'));
assert.ok(workspace.includes("note=stored||{id,mode:'text',"));
assert.ok(workspace.includes("view.top=true;layout()")&&workspace.includes("view.bottom=true;layout()"));
assert.ok(workspace.includes("request.windowId!==windowId")&&workspace.includes("request.tabId!==page.id"));
assert.ok(workspace.includes("memoAreaFocusAck:")&&workspace.includes("lastAreaRequestTime"));
assert.ok(common.includes('if (!isCurrent()) return false;'));
const events=[],calls=[];
const event=()=>({addListener(fn){events.push(fn)}});
let listener;
const promise=()=>Promise.resolve();
const chrome={
 sidePanel:{setPanelBehavior:promise,open(o){calls.push(['open',o]);return promise()},close(o){calls.push(['close',o]);return promise()},onOpened:event(),onClosed:event()},
 runtime:{onInstalled:event(),onStartup:event(),onConnect:event(),getContexts:()=>Promise.resolve([])},
 contextMenus:{onClicked:event()},action:{setBadgeText:promise,setBadgeBackgroundColor:promise},
 storage:{session:{set(o){if(Object.keys(o).some(k=>k.startsWith('memoAreaFocusRequest:')))calls.push(['request',o]);return promise()},remove:promise}},
 commands:{onCommand:{addListener(fn){listener=fn}},getAll:()=>Promise.resolve([])}
};
vm.runInNewContext(background,{chrome,console,Date,Math,Set,Promise});
listener('focus-tab-memo',{id:42,windowId:7});
listener('focus-common-memo',{id:42,windowId:7});
listener('focus-tab-memo',{id:88,windowId:9});
listener('focus-tab-memo',{id:42,windowId:-1});
assert.deepEqual(calls.map(x=>x[0]),['open','request','open','request','open','request']);
assert.equal(calls[1][1]['memoAreaFocusRequest:7'].area,'tab');
assert.equal(calls[3][1]['memoAreaFocusRequest:7'].area,'common');
assert.equal(calls[5][1]['memoAreaFocusRequest:9'].tabId,88);
assert.equal(calls[5][1]['memoAreaFocusRequest:9'].windowId,9);
console.log('Memo area focus: shortcut routing, default mode and isolation checks passed');
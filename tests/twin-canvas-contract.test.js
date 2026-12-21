const fs=require('node:fs'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const js=read('sidepanel-workspace.js'),css=read('sidepanel-workspace.css'),html=read('sidepanel.html');
const checks=[
['sage palette',css.includes('--ws-surface:#fafcf8')&&css.includes('--ws-chrome:#eaf2eb')&&css.includes('--ws-footer:#e3ede5')],
['scope remains independent',!js.includes("className='item-input'")&&!js.includes("className='text-editor-area'")&&!js.includes("className='row'")],
['textarea row',js.includes("input.className='ws-input'")&&js.includes("document.createElement('textarea')")],
['common typography',css.includes('var(--memo-font-size,14px)')&&css.includes('var(--memo-outliner-line-height,24px)')&&css.includes('data-memo-layout="wrap"')],
['aligned geometry',css.includes('padding:13px 14px 18px')&&js.includes('Math.min(r.depth*20,100)')],
['footer after editor',html.indexOf('id="ws-editor"')<html.indexOf('id="ws-tools"')],
['history and redo',js.includes('rememberTyping')&&js.includes("stepHistory(true)")&&html.includes('id="ws-redo"')],
['selected row transfer',js.includes("('ws-transfer').hidden=")&&html.includes('id="ws-transfer"')],
['caret and scroll memory',js.includes('caretById')&&js.includes('scrollById')&&js.includes('restoreCaret(note)')],
['existing storage keys',js.includes("memoWorkspaceV1:")&&js.includes("memoWorkspaceBindingV1:")&&js.includes("memoWorkspaceViewV1")],
['accessible collapse and controls',html.includes('aria-controls="ws-body"')&&html.includes('aria-label="タブメモ操作"')&&js.includes("aria-expanded")],
['non-color context cues',js.includes("paintToggle('ws-bottom-toggle',view.bottom,'tab','タブメモ')")&&html.includes('id="ws-page"')],
['line number preference',js.includes('showLineNumbers')&&js.includes('syncNumbers()')],
['common header follows actual editor focus',css.includes('body:has(#editor :is(.text-editor-area, .item-input, .item-note):focus) #ws-top-toggle')],
['workspace header follows actual editor focus',css.includes('#ws-section:has(#ws-editor :is(.ws-text, .ws-input):focus) #ws-head')],
['workspace canvas turns white on focus',css.includes('#ws-editor:has(:is(.ws-text, .ws-input):focus) {background:var(--surface)}')],
['workspace textarea focus frame removed',css.includes('.ws-text:focus-visible {outline:none;border-color:transparent;box-shadow:none;background:transparent}')],
['window high contrast retains focus header cues',css.includes('@media (forced-colors:active)')&&css.includes('outline:2px solid Highlight')]
];
for(const [name,pass] of checks)assert.ok(pass,name);
console.log('Twin Canvas contracts: '+checks.length+'/'+checks.length+' passed');
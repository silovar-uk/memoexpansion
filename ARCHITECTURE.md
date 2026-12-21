# MemoTool — Architecture Baseline

Baseline: **v2.9.4.3**  
Updated: **2026-12-22**

## Runtime composition

- `background.js`: Side Panel/action/context-menu integration, instance coordination and `Alt+T` open/close/focus handshake.
- `sidepanel.html`: explicit script/style composition; no wrapper/bootstrap layer. The persistent top surface is the tab-first Quiet Shell.
- `sidepanel.js`: app state, load/save lifecycle, history, completed-archive adapter and initialization.
- `outliner-structure.js`: DOM-free structural invariants for active/completed ordering, active-row fallback, subtree boundaries and child detection.
- `recovery-state.js`: DOM-free storage-load classification and active-tab recovery decisions.
- `save-state.js`: DOM-free save snapshot identity (`tabs + activeTabId`) and stale-write detection.
- `tab-navigation-core.js`: DOM-free tab-title normalization, filtering, result-index movement and absolute tab relocation with destination labels.
- `sidepanel-tab-move.js`: on-demand context-menu relocation picker, non-mutating insertion preview and short-lived order-only undo. It never switches tabs or renders the editor.
- `sidepanel-tab-peek.js`: delayed, read-only hover preview derived from existing memo content, without persisting state.
- `sidepanel-tabs.js`: tab lifecycle and tab UI mechanics. Switching active tabs is a persisted state change; newly created tabs own the inline title-first handoff before editor focus.
- `sidepanel-render.js`: editor rendering.
- `sidepanel-input.js`: editing and keyboard structure operations.
- `sidepanel-meta.js`: completion, star sorting and item metadata operations.
- `sidepanel-selection.js`: multi-selection state/commands.
- `sidepanel-ui.js`: menus, fold action and storage-listener UI coordination; new-tab menu keyboard/open-close continuity remains here.
- `sidepanel-model.js`: model normalization/factories.
- `sidepanel-recovery.js`: failure-only storage recovery adaptation. It preflights persisted tabs before normal load, blocks default-tab creation / legacy migration when stored tabs are invalid, preserves the existing storage value, and exposes a retry path.
- `sidepanel-runtime.js`: serialized 180ms-debounced persistence coordinator, visibility/pagehide flush and save-state transitions.
- `sidepanel-focus.js`: session-only caret/focus/vertical-scroll continuity, shortcut restoration and thin wrappers around existing tab/new-tab transitions so focus logic is not duplicated by callers.
- `sidepanel-accessibility.js`: accessibility-specific behavior.
- `sidepanel-shell.css`: final persistent top-chrome presentation: tab-first layout, contextual utilities and width-aware density.
- `sidepanel-shell.js`: thin shell adaptation layer. It may re-present instance warning and outliner-only utility visibility, but does not own storage, memo content, tab CRUD or outliner structure.
- `sidepanel-navigation.js`: temporary Quick Switch DOM/event layer. It reads existing tabs and delegates changed-tab activation to `switchTab()`; it owns no persistence or duplicate focus-restoration path.
- `sidepanel-navigation.css`: Quick Switch surface presentation only.
- `sidepanel-recovery.css`: failure-only retry control presentation. Healthy state remains invisible.

## Data model

The canonical outliner representation remains `items[] + depth`, not nested objects. Completed items are a trailing archive within the same array. This keeps persistence/migration simple while `outliner-structure.js` centralizes structural interpretation.

Navigation Confidence adds **no persisted model**. It derives results from the current in-memory `tabs` array and keeps only temporary query/selection state while the switcher is open.

Interaction Precision adds **no local persisted model**. It extends the existing `memoCaretByTabId` session state with vertical `scrollTop` when available. That state is disposable across browser sessions and never becomes memo content.

Intent & Reliability Coherence also adds **no new persisted schema**. Recovery state is runtime-only; invalid persisted `tabs` is treated as a blocked-load condition rather than as an empty memo collection.

## Navigation boundary

Navigation Confidence is deliberately small:

- `tab-navigation-core.js` owns pure normalization/filter/result-index rules;
- `sidepanel-navigation.js` owns open/close, keyboard interaction and result rendering;
- existing `sidepanel-tabs.js` remains the owner of actual tab activation and persistence declaration;
- `sidepanel-focus.js` owns cross-transition focus/scroll continuity after an activation is delegated;
- no recent-tab history, ranking state or new local-storage key is introduced.

This keeps Quick Switch reversible and prevents a convenience feature from becoming a second tab-management system.

## Interaction continuity boundary

Interaction Precision is organized around one rule: feature owners perform the action; `sidepanel-focus.js` preserves editing context around actions that replace the editor DOM.

- Before `switchTab()` or `createNewTab()` replaces the editor DOM, MemoFocus snapshots the outgoing memo's caret state and vertical scroll position when available.
- After a normal tab switch, MemoFocus restores the incoming memo's remembered target and scroll position or uses the existing fallback editing target.
- After new-memo creation, `sidepanel-tabs.js` focuses the inline title editor first; keyboard confirmation then delegates the handoff into the memo through MemoFocus. Pointer blur never forces that handoff.
- Text Mode scroll continuity belongs to the textarea; Outliner scroll continuity belongs to `#editor`.
- `sidepanel-navigation.js` must not add its own changed-tab focus sequence; it delegates changed tabs to `switchTab()` and only directly focuses when the chosen result is already active.
- `sidepanel-ui.js` owns the new-tab mode menu's menu semantics, keyboard traversal and Escape focus return because those are menu interaction concerns, not tab CRUD.
- Mouse outside-click dismissal must not forcibly return focus to the trigger because the clicked destination becomes the new user context.

## Save boundary

Save Confidence is intentionally split by responsibility:

- `sidepanel.js` owns global mutable state and the dirty flag.
- `sidepanel-tabs.js` declares tab activation as a mutation that must be persisted.
- `save-state.js` owns pure snapshot creation/comparison and has no DOM or Chrome API dependency.
- `sidepanel-runtime.js` owns debounce, serialized writes, stale-write detection, retryable error state and best-effort lifecycle flushes.
- `sidepanel-components.css` owns the save-status component presentation.

A completed write only clears dirty when the current `tabs + activeTabId` still match the snapshot that was written. This prevents an older in-flight write from erasing knowledge of newer input or navigation.

## Recovery boundary

Recovery Confidence follows **Detect → Contain → Explain → Recover → Test**.

- `recovery-state.js` classifies stored tabs as `missing`, `ok`, or `invalid` without DOM or Chrome dependencies.
- `sidepanel-recovery.js` preflights `chrome.storage.local.tabs` before the normal loader runs.
- `missing` is a normal empty state and may proceed to default-tab creation.
- `invalid` is **not** interpreted as empty. Runtime enters a write-blocked recovery state, clears only in-memory presentation state, skips default-tab creation and legacy migration, and leaves the persisted value untouched.
- The footer exposes a retry control only while load/save recovery is actionable. Healthy state remains visually quiet.
- A retry re-reads storage before unblocking. It does not overwrite the invalid stored value just to make the application boot.
- No schema version, backup history, migration framework or second persistence store is introduced by v2.5.0.

## Shell boundary

The Shell is intentionally smaller than the application:

- **owns:** persistent top chrome, contextual visibility of shell controls, top-shell responsive behavior;
- **does not own:** memo data, persistence, editing, tab mutation, structural movement, completion, history or interaction-continuity state.

`sidepanel-shell.js` is an adaptation boundary for the mature global-script codebase, not a new framework or state owner. If future feature modules expose explicit APIs, shell adaptations can move to those APIs without changing the product contract.

## Change rule

- Pure structure rules: `outliner-structure.js` + Node tests.
- Pure recovery decisions: `recovery-state.js` + Node tests.
- Pure save snapshot rules: `save-state.js` + Node tests.
- Pure tab navigation rules: `tab-navigation-core.js` + Node tests.
- Persistent shell presentation: `sidepanel-shell.css/js` + static shell contract test.
- Quick Switch presentation: `sidepanel-navigation.css/js` + navigation contract test.
- Failure-only storage recovery: `sidepanel-recovery.js/css` + recovery contract test.
- Cross-tab focus, outgoing new-tab context capture and vertical-scroll continuity: `sidepanel-focus.js` + Interaction Precision contract test.
- New-tab title-first focus and keyboard handoff: `sidepanel-tabs.js` + Interaction Precision contract test.
- New-tab menu open/close/keyboard continuity: `sidepanel-ui.js` + Interaction Precision contract test.
- DOM rendering: renderer/UI modules.
- Save/state ownership: global dirty state in `sidepanel.js`, mutation declaration at the owning feature, serialized persistence in `sidepanel-runtime.js`.
- Browser user-gesture lifecycle: `background.js`.
- Do not centralize browser-context behavior merely for DRYness.
- Do not place feature logic in the Shell merely because its control is visible there.
- Do not add persisted navigation history until a real repeated-navigation problem justifies it.
- Do not add recovery storage layers until a concrete data-loss scenario requires them.

## Typography v2.6.0

- `typography-core.js`: pure 12–28px size preferences and compact/wrapped layout normalization.
- `sidepanel-typography.js/css`: an on-demand footer Aa dialog. The independent `chrome.storage.local.memoViewPreferences` key stores presentation without writing memo `tabs` or marking content dirty.
- `sidepanel-input.js`: Outliner compact width-fit remains the default; optional wrapping respects the requested font size and grows row height.
- `sidepanel-editor.css` and `sidepanel-metadata.css` own variable-driven body/detail font presentation.
- Preference changes resize existing textarea nodes without re-rendering them, preserving caret and IME composition. Open panels synchronize through `storage.onChanged`.
- `tests/typography-core.test.js` and `tests/typography-contract.test.js` cover numeric, layout and persistence boundaries.

## Shortcut coexistence v2.6.1

- Quick Switch stays available through its header search button, but the document-level Alt+Q handler is removed to avoid the user's other Quick Links extension.
- Alt+digits are reserved for the other extension. No new MemoTool tab-navigation shortcut is introduced by this patch.
- Future tab navigation should use focus-scoped tablist keyboard behavior and must not overwrite browser or other extension shortcuts.

## Focus-scoped tab navigation v2.7.0

- `tab-navigation-core.js` owns pure digit lookup, roving focus navigation and immutable tab-order movement.
- `sidepanel-tab-keyboard.js` delegates keyboard events from the tablist, with explicit IME and modifier guards. No document-wide shortcuts and no new Chrome commands are registered.
- `sidepanel-tab-keyboard.css` owns only ordinal badges, keyboard focus cue and Quick Switch ordinal labels; tab shell still owns top chrome.
- `sidepanel-tabs.js` renders numbers from positions without altering stored tab IDs/titles. The existing `switchTab` and `MemoFocus` perform activation/focus restoration.
- Keyboard tab reordering persists via the established dirty/save path and renders only the tab strip, leaving memo editors mounted.
- `tests/tab-keyboard.test.js` covers pure navigation boundaries and `tests/tab-keyboard-contract.test.js` guards keyboard scope, compatibility and packaging.

- Quick Switch may show a session-only previous-tab return action. The tracked previous ID lives in sidepanel-navigation.js and is updated by the owning tab switch/new-tab code; there is no new persisted history or global shortcut.

## Adjacent navigation v2.7.1

- `sidepanel-adjacent-navigation.js` exclusively owns the `Alt+Shift+ArrowLeft/ArrowRight` panel-scoped hotkey; no new `manifest.commands` entries are needed.
- It uses the existing pure `tabIndexForNavigationKey()` helper with wraparound and delegates activation to the existing `switchTab()` + `MemoFocus` path.
- Guard open interactions, tab-title edits, IME composition, repeat, and modifier specificity. Plain Alt+arrows and other extensions' Alt+Q / Alt+digits are never intercepted.
- `tests/adjacent-tab-shortcut.test.js` exercises keyboard dispatch and no-op/guard cases without real Chrome access.

## Browser Tab Workspace v2.9.0 (preview)
- `sidepanel-workspace.js/css` own independent lower editor, split layout and browser-tab lifecycle. Upper editor keeps existing globals and storage contracts.
- `storage.session` binds browser tab IDs to random workspace IDs. Each nonempty workspace is written separately to `storage.local` with serialized snapshots. No URL-based automatic reassignment after restart; archived notes can be explicitly copied into a live workspace.
- URL/title are captured on edited rows only; multiple sources are retained on edits. No remote service is used. The tabs permission is required for browser-tab context. Text and basic outline share rows, with tab indentation encoding depth.
- Transfer copies a selected subtree or all rows to the active common memo with recorded URLs, via the existing history/save path. Existing rich outliner is not duplicated; lower outline is intentionally a small independent editor.
- Chrome runtime, multi-window/IME and failure scenarios require manual regression validation before release.

## Twin Canvas v2.9.1
- Lower editor adopts the common editor's typography variables, 20px depth step, row spacing, line-number preference and SVG icon language, with a scoped sage palette and footer controls.
- Workspace inputs deliberately use ws-input/ws-text (not item-input/text-editor-area) to avoid global common-memo DOM queries. Upper renderer, keyboard paths, storage keys and data schema stay unchanged.
- Workspace history is per workspace, with typing groups and independent undo/redo. Caret selection and vertical scroll are remembered in panel memory, not persisted; browser-tab changes never steal page focus.
- Native Chrome runtime, Japanese IME, multi-window interactions and visual regression still require hands-on validation.

## Memo focus shortcuts v2.9.2
New browser-tab workspaces default to text mode; stored modes and common notes are not migrated. Alt+T opens/focuses tab memo and Alt+C opens/focuses common memo. The target region expands without closing the other. Both are Chrome commands; background calls sidePanel.open synchronously during the user gesture, then publishes a short-lived per-window session request. The panel deduplicates requests, checks tab identity, waits for initialization and restores the remembered cursor. Alt+A toggle remains independent. Chrome shortcut conflicts may require manual assignment.

## Archive View v2.9.3
- workspace-archive.js/css own a full-panel native modal, date-grouped body previews, search, expansion, copy, transfer, restore and delete. The editor bridge preserves the existing layout and storage model.
- workspace-storage.js is the service-worker single writer for workspace records (save/list/delete/undo); never writes common memo keys. It checks live tab bindings across all windows before delete and atomically replaces deleted records with body-free tombstones. Undo holds the original snapshot in panel memory for 10 seconds; restored archives reject stale writes. The tombstone remains until a later cleanup release.
- Existing workspace records remain readable without migration; no automatic expiry in this release. Date grouping uses last edited time, not closure time. 72-hour lifecycle and cross-session undo are not enabled.

## 72h Lifecycle v2.9.4
- Service worker owns workspace bindings, tab closure and serialized save/list/delete/expiry. Archive deadlines are 72 hours from the tab removal event; unknown closure times (session reset, legacy records) receive 72 hours from first reconciliation. Live tab IDs across all windows are protected; no URL reassignment. Pending writes preserve existing deadline and cannot resurrect tombstones. Blank closed stubs support late saves.
- Alarms (15-minute cadence), startup, install, worker wake and archive reads reconcile expiry. Expired records are replaced with body-free tombstones, not recoverable. Undo of a manual deletion cannot extend an existing deadline. Malformed records remain untouched. No common memo key is read as a workspace or written by expiry.
- Archive UI displays remaining time and a quiet progress line, filters 24h and sorts by deadline. Reads check expiry again before transfer/copy/restore. Physical cleanup may be delayed while Chrome is closed or suspended; records are excluded on the next read. Existing local IDs and content remain compatible.

## Timestamp shortcut v2.9.4.1
Alt+semicolon inserts local device time as [HH:mm] at the caret or replaces selected text. memo-timestamp.js attaches only to memo textareas (common text, outliner row/note, workspace text/row), not search or title fields. Uses existing per-editor history and input pipelines; skips IME composition, additional modifiers, repeats and read-only fields. No new Chrome command/permissions. Four-component patch version preserves the planned v2.9.5 Tab Radar.

## Tab-memo shortcut defaults v2.9.4.2
Alt+A and Alt+T suggested keys are swapped; command identities and behavior are unchanged. Alt+A now opens/focuses the tab memo; Alt+T toggles the panel; Alt+C focuses the common memo. Installed custom shortcuts may need manual reassignment.

## Quiet focus canvas v2.9.4.3
Full text editor focus frames are removed. CSS `:has()` on focused editable inputs determines each canvas's white surface and corresponding header underline without layout shifts. Unfocused canvases retain their respective muted blue-gray/sage backgrounds; row-level cues and control keyboard outlines are unchanged. No stored focus state or event-handling change.

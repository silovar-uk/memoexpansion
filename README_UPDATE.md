# MemoTool v2.9.4.3 — Quiet Focus Canvas

- 共通メモ・タブメモの入力欄を囲うフォーカス枠を廃止。編集中のヘッダー下線と、白い紙面で入力先を表示。
- 非フォーカス側の本文は従来の色系統（共通メモは淡い青灰、タブメモは淡いセージ）で静かに表示。
- テキスト・アウトライナーの本文入力に連動。行選択、ボタンのキーボードフォーカス、文字位置、保存、Alt+A/T/C の割当は維持。

# MemoTool v2.9.4.2 — Tab Memo Focus Default

- Alt+A：タブメモを開いてフォーカス。すでに開いている場合も閉じずに入力位置へ移動。
- Alt+T：従来のパネル開閉。Alt+C：共通メモへのフォーカス（変更なし）。
- 既存インストールでは Chrome の拡張機能ショートカット設定（chrome://extensions/shortcuts）で割当を確認し、必要に応じて Alt+A と Alt+T を入れ替えてください。
- 保存形式とフォーカス表示のデザインは変更なし。

# MemoTool v2.9.4.1 — Timestamp Shortcut

- メモ入力中に Alt+;（セミコロン）で現在の端末時刻を [HH:mm] 形式で挿入。共通メモ・タブメモのテキスト／アウトライナー／共通メモ詳細欄に対応。
- カーソル位置に挿入、選択範囲があれば置換。既存のUndoと保存処理を使用。
- IME変換中、検索・タイトル欄では発動しない。追加権限なし。

# MemoTool v2.9.4 — 72h Lifecycle

- 閉じたタブのメモは72時間後に自動削除。作業中のタブと共通メモは対象外。
- 既存保管メモや再起動で閉鎖時刻不明のメモには、初回検出から72時間の猶予。
- 履歴に残り時間、期限バー、24時間以内フィルター、期限順を追加。
- Chrome停止中は処理されず、再起動・次回確認で削除。本文なしの削除マーカーは再書き込み防止用に保持。
- alarms権限追加。実機でのタブ移動・再起動・期限表示は要確認。

# MemoTool v2.9.3 — Archive View

- タブメモヘッダーの履歴ボタンから全画面の本文付き一覧を開く。日付は最終更新日時。
- 本文・タイトル・URL検索、全文展開、コピー、現在のタブへの復元、共通メモへの直接転記。
- 個別削除・全件削除、パネルを開いたままなら10秒以内に取り消し。保存・削除をService Workerで直列管理。削除済みの本文はストレージに残さない。
- 72時間の自動削除は次のリリースで有効化予定。本リリースでは自動削除なし。

# MemoTool v2.9.2 — Memo Focus

- 新規タブメモはテキスト形式が初期値。既存メモの形式と内容は維持。
- Alt+T：タブメモにフォーカス。Alt+C：共通メモにフォーカス。必要ならパネルと対象領域を開く。もう一方の領域は閉じない。
- Alt+Aの開閉は維持。Chromeの拡張機能ショートカット設定で競合・割当を確認可能。
- 実機でのIME、複数ウィンドウ、ブラウザからパネルへのキーボードフォーカスは要確認。

# MemoTool v2.9.1 — Twin Canvas

- タブメモを淡いセージグリーンに。共通メモの行間、文字サイズ、インデント、行番号、SVGアイコンに合わせたUI。
- 操作をフッターへ移し、選択行の転記は必要時に表示。本文を主役にする。
- textarea方式のアウトライナー、文字サイズ・折り返し設定の連動、複数行ペースト、タブ別Undo/Redo、パネル内のカーソル・スクロール記憶を追加。
- 共通メモの保存構造、ワークスペースの保存キーと既存メモを変更しない。上下の編集イベントは分離。
- Chrome実機、IME、複数ウィンドウでの確認は別途必要。既存の高度なアウトライナー機能を下段へ完全移植したものではない。

# MemoTool v2.9.0 — Tab Workspace (preview)

- 上段は既存の共通メモ、下段は現在のChromeタブ専用メモ。各領域の開閉・高さ調整に対応。
- 同じタブ内でページを移動しても維持。別タブは独立。閉じたタブとブラウザ再起動前のメモは「保管」から手動復元（自動再割当なし）。
- 下段は簡易アウトライナー／テキスト。Enterで行追加、Tab/Shift+Tabで階層変更、子項目の開閉、構造Undo、行・全体転記。既存の高度な行操作は上段のみ。
- 記入時のURLを保持し、共通メモへコピー。URL取得に必要なtabs権限を追加。メモは端末内に保存。
- 実機確認項目：高速切替、複数ウィンドウ、IME、保存エラー、閉鎖・復元、既存メモ回帰。

# MemoTool v2.8.0 — タブ移動先を指定・タブのチラ見

## 2026/11/02

- タブの右クリックに「移動先を指定」を追加。先頭/末尾/他のタブの後へ、表示番号で直接移動できます。
- 移動先をホバー/キーボード選択すると、保存前にタブ列の挿入位置を表示します。タブ10件以上では候補の絞り込みが可能です。
- 移動後は「元に戻す」を一時表示。移動はタブ順のみを変更し、表示中メモと本文のカーソル位置は保持します。
- タブにポインタを650ms置くと、テキスト冒頭またはアウトライナーの先頭主要項目を最大3行だけチラ見できます。
- 新規保存キーやショートカットは不要。Chrome Side Panel内の既存タブ右クリックに追加しました。
- 並べ替えの境界、順序保持、50タブ、完了済みのプレビュー除外などの自動テストを追加しました。

# MemoTool v2.7.1 — 隣接メモへの一発移動

## 2026/10/10

- サイドパネルにフォーカスしている間、`Alt+Shift+← / →` で前後のメモへ即座に移動
- 先頭・末尾は循環。メモ本文の編集中でも利用できる
- 日本語IME変換中・検索/設定/詳細などのポップアップ表示中・タブ名編集中は誤発火を防止
- キーを押しっぱなしにしても連続切替は行わない
- 既存の `switchTab()` とカーソル/スクロール復帰・保存処理を再利用
- `Alt+Q` / `Alt+数字` は使用しない。通常の `Alt+←/→` も奪わない
- キーイベントを模した動作テストを追加し、従来の全回帰テストと共に検証

# MemoTool v2.7.0 — Focus-scoped Navigation

## 2026/10/09

- タブに表示順の番号（1〜）を付与。タブ名やデータスキーマには追加しない。
- **タブ自身にキーボードフォーカスがある場合だけ**数字1〜9で対応するメモへ移動。
- タブにフォーカス中は←/→でタブ選択、Home/Endで端へ、Enter/Spaceでメモを開く。
- タブにフォーカス中はCtrl+Shift+←/→で位置を1つ入れ替える。並び順を保存し、本文の再描画を避ける。
- タブ名検索（検索アイコン）にも元のタブ順番号を表示。
- 検索画面に「↩ 直前のメモ」を追加。新しいショートカットは使わず、表示中のセッションのみで履歴を保持。
- **Alt+Q・Alt+1〜9は割り当てない**。Alt+Aは従来どおり。
- 日本語IME変換中・本文入力中・タブ名編集中は数字移動を発火させない。
- Pure testと契約テストを追加。既存のフォーカス復帰と保存処理を再利用。

# MemoTool v2.6.1 — Shortcut Coexistence

## 2026/10/09

- 他のQuick Links拡張との競合を避けるため、MemoToolの `Alt+Q` タブ検索ショートカットを解除
- 上部の検索ボタンからは従来どおりQuick Switchを使用可能
- `Alt+1〜9` はMemoToolへ追加しない（他のQuick Links向けに予約）
- ナビゲーション契約テストで `Alt+Q` の再導入を防止

# MemoTool v2.6.0 — Readable Typography

## 2026/10/09

- フッター「Aa」でメモ本文の文字サイズを12〜28px・2px刻みで変更
- アウトライナーに「1行表示（従来の自動縮小）」と「折り返して読む（指定サイズ優先）」を追加
- 通常テキスト・アウトライナー本文・詳細メモの文字サイズを変更
- 設定はメモ本体とは別キーで保存し、複数パネルで同期
- エディタを再描画せず、カーソルとIME入力を保護
- 狭い画面での設定パネル、Esc・外側クリックで閉じる操作、初期設定へ戻す操作を追加
- Pure test・UI contract testとPR時のGitHub Actionsを追加

# MemoTool v2.4.4 — Interaction Precision

## 2026/08/25

- タブ切替前に現在メモのcaretと縦scroll位置をsession-onlyで退避し、切替後に復帰するInteraction Continuityを追加
- Text Modeはtextarea、Outlinerは`#editor`をscroll ownerとして扱い、新しいlocal storage keyは追加しない
- 新規メモ作成後はそのまま本文へfocusし、次の操作を即入力につなげる
- Quick Switchの変更タブfocus処理を共通`MemoFocus`経路へ集約し、already-active時だけ直接focus
- 新規メモ種別メニューにmenu/menuitem semantics、↑↓・Enter/Space・Esc focus returnを追加
- 外側クリックでメニューを閉じる場合は、クリック先の文脈を優先してtriggerへfocusを戻さない
- `tests/interaction-precision-contract.test.js` を追加し、session-only / scroll / focus / menu continuityをGitHub Actionsで固定

# MemoTool v2.4.3 — UI Architecture Cleanup

## 2026/08/25

- 見た目・保存・Outliner・Navigationの挙動は変えず、CSSの最終ownerを整理
- Editor viewport / line-number padding / Text Mode focusを `sidepanel-editor.css` へ集約
- FooterのCool Precision presentationを `sidepanel-components.css` へ集約
- persistent tab presentationは `sidepanel-shell.css` に一本化し、components / maintenanceの重複ruleを削除
- `sidepanel-maintenance.css` から `#editor` / footer / Text focus / generic tab chromeの上書きを除去
- `tests/ui-architecture-contract.test.js` を追加し、ownershipの逆戻りをGitHub Actionsで防止

# MemoTool v2.4.2 — Cool Precision

## 2026/08/25

- legacyな大きいEditor下余白を18pxのbreathing roomへ縮小し、利用可能な高さを編集面へ返却
- ShellとFooterを薄いCool Neutralで統一し、Text Canvas本文面は白のまま維持
- active tabを低彩度blue-gray indicatorへ変更し、装飾量ではなく線と面差で精密感を付与
- `tests/cool-precision-contract.test.js` を追加し、高さ・色温度・Text Canvas非回帰を固定

# MemoTool v2.4.1 — Quiet Text Canvas

## 2026/08/25

- テキストモードをフォーム風textareaではなく、文章そのものを直接編集するText Canvasとして再調整
- `box-sizing: border-box` と `pre-wrap` + `overflow-wrap:anywhere` を明示し、通常文章・長いURL・連続英数字がSide Panel幅内で自然に折り返すよう変更
- Text Modeではtextarea自身を単一の縦スクロール面にし、外側editorとの二重スクロールを回避
- 横スクロールは通常のText Mode操作から外し、縦スクロールバーだけを細く・透明track・低彩度thumbで維持
- クリック／focus時に出ていた濃い2px枠を、非常に薄いneutral focus cueへ変更
- selection・caret・placeholderもQuiet UIの色階層へ統一
- `.text-editor-area` にscopeし、Outlinerの `.item-input` / `.item-note` のfocus・overflow挙動には変更を加えない
- `tests/text-canvas-contract.test.js` を追加し、wrap・overflow・scrollbar・focusの契約をGitHub Actionsで固定

# MemoTool v2.4.0 — Navigation Confidence

## 2026/08/25

- タブ右端に小さな検索ボタンを追加し、`Alt+Q` でもQuick Switchを開けるように変更
- タブ名をNFKC正規化＋部分一致で検索。AI検索・曖昧ランキング・最近使った順は導入しない
- 空検索では既存タブ順を維持し、現在タブを初期選択
- ↑↓で候補移動、Enterで切替、Escで閉じるキーボード操作を追加
- 実際のタブ切替は既存 `switchTab()` を再利用し、保存・activeTabId契約を二重実装しない
- Quick Switchは新しいstorage keyや履歴stateを作らず、一時的な検索query/selectionだけを保持
- `tab-navigation-core.js` にpure検索ロジックを分離し、8件のcore testを追加
- `sidepanel-navigation.js/css` と10件の静的Navigation contract testを追加

# MemoTool v2.3.0 — Save Confidence

## 2026/08/25

- タブ切替だけでも `activeTabId` をdirty扱いにし、再起動後の復帰先が古いままになる経路を修正
- 保存snapshotを `tabs + activeTabId` の組として `save-state.js` で契約化
- 保存中の追加入力／タブ切替で新しい状態がdirtyのまま再保存されることをpure testで固定
- `sidepanel-runtime.js` の保存を180ms debounce＋直列化のまま整理し、dirtyでない空状態の無駄な定期保存を停止
- footerに保存状態DOMを復活。通常の「保存済み」は非表示、`未保存 / 保存中 / 保存エラー` のときだけ表示
- `visibilitychange` / `pagehide` のbest-effort flushを維持
- Save Confidence用のpure testと静的contract testをGitHub Actionsへ追加

# MemoTool v2.2.0 — Quiet Shell

## 2026/08/25

- 専用の `memo tool / 起動中` ヘッダー段を廃止し、タブを最上段へ移動
- 行番号・★ソート・新規メモをタブ右端のContextual Utilityへ統合
- 行番号と★ソートはアウトライナー時だけ表示し、テキストメモでは自動的に退避
- 複数Side Panelの警告は通常時には表示せず、2つ以上起動した時だけ小さな警告として表示
- `sidepanel-shell.css/js` をShellの正式ownerとして追加し、編集・保存・タブCRUD・アウトライナー構造とは責務を分離
- 既存のAlt+A、タブ操作、アウトライナー、Undo/Redo、全体コピー、保存構造は変更しない
- Quiet Shellの静的契約テストを追加

# v2.1.7 Baseline & Contract

- v2.1.6 を canonical baseline として正本化
- 完了アーカイブ・サブツリー境界・子判定を `outliner-structure.js` の pure helper へ集約
- `CURRENT_BEHAVIOR.md` で壊してはいけない挙動を契約化
- `CSS_OWNERSHIP.md` でCSSの正式責務と `sidepanel-maintenance.css` の扱いを明文化
- `tests/outliner-structure.test.js` を追加し、GitHub Actionsで構造契約を検証
- UIの見た目・ALT+A・保存方式はv2.1.6から変更しない

# v2.1.6 UI refinement

- 選択行の青い面表現をやめ、ニュートラル背景＋細い左マーカーへ変更
- キーボードフォーカスを青リングからニュートラルな高コントラスト表示へ変更
- 日時ラベルを行内レイアウトから外し、本文と操作の重なりを解消（日時は行ツールチップで確認）
- タブの高さ変化・シャドウを撤去し、固定高さ＋細い下線でactiveを表現
- ヘッダー／選択バー／メニュー／行ジャンプの青依存を減らし、アクセント用途を限定
- 狭幅Side Panel向けに余白・タブ幅・操作列を微調整
- 非編集中の長文を極端に縮小せず、10pxを可読下限として必要時はツールチップで全文確認
- 選択バー文言を「◯件選択／解除／移動」に統一

# v2.1.5 更新内容

- 完了項目をアクティブなアウトライナー構造から末尾へ退避し、表示上の行と内部構造を一致させました。
- 親子判定は `depth` 基準のまま、完了項目を折りたたみ判定から完全に除外しました。
- 親項目の上下移動は子孫を含むサブツリー単位で動き、完了済み項目を「見えない隣接行」として数えないよう修正しました。
- 旧データに途中挿入された完了項目があっても、読み込み・保存時に自動で末尾アーカイブへ正規化します。

# v2.1.4 update

- ALT+AをSide Panelのトグル操作に変更（閉→開、開→閉）
- 開くときは現在のメモと前回カーソル位置へ復帰
- Chrome 142+ の `sidePanel.onClosed` / `close()` を使用

# MemoTool 2.1.0 更新内容

## 主な変更

- 赤太字行で Enter を押した際、新しい行にも赤太字状態を継承する処理をコアへ統合
- 行右端の三点リーダーを完全撤去
  - 文字／背景色パレット
  - 先頭へ移動／末尾へ移動
  - 単一項目コピー
  - 別タブへ移動
  - 右クリックからの同メニュー呼び出し
  - 上記専用のDOM生成・イベント・関数も削除
- フッターの三点リーダーを完全撤去
  - 最新データ再読み込み
  - クリップボードへコピー
  - TXT保存して閉じる
  - Markdown保存して閉じる
  - 上記専用のDOM・イベント・関数も削除
- 複数選択バーなど、三点メニュー外から使う既存機能は維持

## 内部改善

- Side Panelを `sidepanel.html` から直接起動する構成に変更し、bootstrapによるHTML書き換えを廃止
- `sidepanel.js` の責務を分割
  - `sidepanel.js` — 状態・データ・Undo/Redo
  - `sidepanel-tabs.js` — タブ・タブメニュー・行ジャンプ
  - `sidepanel-render.js` — アウトライナー描画
  - `sidepanel-selection.js` — 複数選択・ドラッグ移動
  - `sidepanel-input.js` — 入力・キーボード操作
  - `sidepanel-meta.js` — 完了・並び替え・日時・Item factory
  - `sidepanel-ui.js` — イベント初期化・同期・履歴UI
  - `sidepanel-model.js` — ID・データ正規化
  - `sidepanel-runtime.js` — 保存制御
  - `sidepanel-accessibility.js` — 動的UIのキーボード操作補強
- CSSを役割別ファイルに分割し、デザイントークンを一か所へ集約
- ID生成を `crypto.randomUUID()` 優先に統一
- Outliner Item生成を共通factory化し、欠落プロパティを正規化
- 保存を180ms debounce＋直列化＋スナップショット比較に変更し、保存中の追加入力でdirty状態が消える競合を防止
- `background.js` のサイドパネル接続管理を `Set` 化
- ユーザー入力を移動先メニューへ表示する際は `textContent` を使用
- `renderEditor()` の行追加を `DocumentFragment` でまとめ、DOM挿入後にサイズ計算
- `transition: all` を廃止
- `:focus-visible`、キーボード操作、タップ領域、`prefers-reduced-motion` を改善
- タブ／閉じるボタン／折り畳み／完了操作にARIAとキーボード操作を追加

## 更新方法

1. Chromeの `chrome://extensions/` を開く
2. デベロッパーモードをオン
3. 既存拡張機能のフォルダーを、このフォルダーの内容で置き換える
4. 拡張機能カードの「更新」ボタンを押す
5. サイドパネルを閉じて開き直す

## 検証

- `manifest.json` JSON検証
- 全JavaScriptの `node --check`
- 削除済み三点メニューのDOM ID・専用関数・CSS参照が残っていないことを確認
- `transition: all` が残っていないことを確認
- ユーザー由来のタブ名を `innerHTML` へ挿入するコードがないことを確認
- GitHub Actionsで完成版ZIPを自動生成
- Manifestバージョン: `2.1.0`

## v2.1.3 (2026-08-17)

- ALT+A を `_execute_action` ではなく専用 `open-memo-panel` コマンドへ変更。
- `chrome.commands.onCommand` のユーザージェスチャー内で `chrome.sidePanel.open()` を最初に直接呼ぶよう修正。
- パネルが開いている場合は現在のメモへフォーカスし、閉じている場合も起動後にフォーカス要求を引き継ぐ。
- ZIPファイル名にバージョンを含める運用へ変更。

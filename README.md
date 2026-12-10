# Claude Voice Hotkey

## インストール
1. chrome://extensions を開く
2. 右上の「デベロッパー モード」をオン
3. 「パッケージ化されていない拡張機能を読み込む」でこのフォルダを選択

## ショートカット設定（重要）
chrome://extensions/shortcuts で「Claude Voice Hotkey」のキーを設定し、
スコープを「グローバル」にすると、Chrome以外のアプリ使用中でも動作します。
（デフォルトは Ctrl+Shift+Space / Mac: Command+Shift+Space、スコープは「Chrome」）

## マイクボタンが反応しないとき
拡張機能ページの「Service Worker」からコンソールを開くと、
入力欄の周辺にあるボタンのラベル一覧が出ます。background.js 内の LABEL_RE に、
実際のラベル名を追加してください。

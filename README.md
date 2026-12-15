# agentpia-viewer

**agentpia**（Agentopia 公式準拠の長期社会シミュレーション）の世界観測用スタンドアロン Viewer リポジトリです。  
静的 HTML / CSS / JavaScript と、週次分割された公開用 JSON データ（`data/`）のみで構成されており、**GitHub Pages でそのまま公開**して PC・スマートフォンから閲覧できます。

## 構成

- `index.html`: 箱庭 World View / Graph View / 住民 / 場所・役職・年レイヤー・歴史記憶 / Life Reward / God Mode
- `js/`: 描画モジュール群（`web_loader.js` により `meta.json` と選択週の `weeks/Yxxxx-Wxx.json` を遅延読み込み）
- `styles/`: 画面スタイルシート
- `data/`: 公開ワールドデータ（`worlds_index.json` + `<world_id>/meta.json` + `<world_id>/weeks/Yxxxx-Wxx.json`）

## GitHub Pages での公開手順

1. GitHub 上で空リポジトリ `DataHorizonLab/pandoras_box` を作成する。
2. このリポジトリを `main` ブランチへ Push する。
3. GitHub リポジトリの **Settings → Pages → Build and deployment** で **Source: Deploy from a branch / Branch: `main` / Folder: `/ (root)`** を選択して保存する。
4. 数分後に `https://datahorizonlab.github.io/pandoras_box/` で公開されます。

## データの更新方法（`agentpia` 本体から書き出し）

シミュレーション本体（`../agentpia`）側で最新チェックポイントまで実行した後、以下のコマンドで公開用分割 JSON を更新できます。

```bash
python3 env/run.py publish-viewer --world-id frontier_valley_demo --viewer-repo ../agentpia-viewer
```

## World View の切替

空間記録がある日は WebGL 2 対応環境で HD-2D を優先し、表示欄から SVG に切り替えられます。
Three.js r164（ESM、MIT、`vendor/THREE_LICENSE`）を同梱し、立体表示時にだけ読み込みます。
直接起動時のモジュール読込制限や WebGL コンテキスト消失時は SVG に戻ります。空間記録のない日は模式図です。
HD-2D は目線・集落・全体を切り替えられます。全体表示は記録された世界の広さに合わせます。
目線では選択住民を追従します。ドラッグで追従を一時停止し、追従ボタンで戻ります。
右ドラッグで回転、ピンチで拡縮できます。操作パッドは長押しに対応し、🎮 で開閉します。
装備は日別記録または空間記録、吹き出しは当日の発話から表示します。施設内の住民は通常は建物前に表示し、🏠 室内で屋根と壁を外すと室内の空き位置に表示します。
演出の切替は表示専用です。描画負荷が高い場合は後処理を自動停止します。

回帰確認は HD-2D 表示中に開発者コンソールで `await import("./tests/wave1.js")` と `await import("./tests/wave2.js")` を実行します。

Wave 2 の例外処理テストでは、意図的なシェーダー失敗の警告が 1 件出ます。
HTTP 配信時は `await import("./tests/wave2_audit.js")` で行数・メソッド数・宣言・比較演算子を確認できます。

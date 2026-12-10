# agentpia-viewer

**agentpia**（Agentopia 公式準拠の長期社会シミュレーション）の世界観測用スタンドアロン Viewer リポジトリです。  
静的 HTML / CSS / JavaScript と、週次分割された公開用 JSON データ（`data/`）のみで構成されており、**GitHub Pages でそのまま公開**して PC・スマートフォンから閲覧できます。

## 構成

- `index.html`: 箱庭 World View / Graph View / 住民 / 場所・役職・年レイヤー・歴史記憶 / Life Reward / God Mode
- `js/`: 描画モジュール群（`web_loader.js` により `meta.json` と選択週の `weeks/Yxxxx-Wxx.json` を遅延読み込み）
- `styles/`: 画面スタイルシート
- `data/`: 公開ワールドデータ（`worlds_index.json` + `<world_id>/meta.json` + `<world_id>/weeks/Yxxxx-Wxx.json`）

## GitHub Pages での公開手順

1. GitHub 上で空リポジトリ `DataHorizonLab/agentpia-viewer` を作成する。
2. このリポジトリを `main` ブランチへ Push する。
3. GitHub リポジトリの **Settings → Pages → Build and deployment** で **Source: Deploy from a branch / Branch: `main` / Folder: `/ (root)`** を選択して保存する。
4. 数分後に `https://datahorizonlab.github.io/agentpia-viewer/` で公開されます。

## データの更新方法（`agentpia` 本体から書き出し）

シミュレーション本体（`../agentpia`）側で最新チェックポイントまで実行した後、以下のコマンドで公開用分割 JSON を更新できます。

```bash
python3 env/run.py publish-viewer --world-id frontier_valley_demo --viewer-repo ../agentpia-viewer
```

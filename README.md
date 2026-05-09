# VocaRoute MVP

PCゲーム中に音声で攻略ページ表示を切り替える、フロントエンドのみのMVPです。

## 機能
- Web Speech APIで音声認識（Chrome / Edge）
- タイトル付き複数JSONセット登録
- ゲーム/シーンごとのワンクリック切替
- 近似一致で最も近いキーワードを選択
- IndexedDBにJSONセット/アクティブセット/ログを保存

## 実行方法（Vite）
1. 依存関係をインストール

```powershell
cd c:\GitHubRepos\VocaRoute
npm install
```

2. 開発サーバーを起動

```powershell
npm run dev
```

3. ChromeまたはEdgeで表示されたローカルURLへアクセス

```text
通常: http://localhost:5173
```

## ビルド

```powershell
npm run build
```

## ビルド結果のプレビュー

```powershell
npm run preview
```

## 使い方
1. 画面上部の「JSON登録/更新」を開く
2. `sample-sets.json` を読み込むか、JSONを貼り付ける
3. 保存後、ゲームとシーンを1クリックで選択
4. 「認識開始」を押して発話
5. 近似一致でページが開く（同点候補があれば手動選択）

## JSONフォーマット

```json
[
  {
    "setId": "sample",
    "title": "ゲーム名 - シーン",
    "gameTitle": "ゲーム名",
    "scene": "シーン名",
    "routes": [
      {
        "id": "route_1",
        "keywords": ["攻略", "ボス"],
        "url": "https://example.com",
        "enabled": true,
        "riskLevel": "low"
      }
    ]
  }
]
```

## 補足
- `iframe` は対象サイトの設定により表示できない場合があります。その場合は新規タブ表示を利用してください。
- 音声認識はブラウザ実装に依存するため、発話品質は環境により変動します。

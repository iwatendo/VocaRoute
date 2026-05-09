# VocaRoute IndexedDBスキーマ案

- 作成日: 2026-05-09
- 対象: フロントエンドのみ（Chrome / Edge）
- 目的: JSONセットと実行状態をローカル保存する

## 1. DB定義
- DB名: `VocaRouteDB`
- バージョン: `1`

## 2. オブジェクトストア
### 2.1 json_sets
- 目的: JSONセット本体の保存
- keyPath: `setId`
- 主なフィールド:
  - `setId` (string)
  - `title` (string)
  - `gameTitle` (string)
  - `scene` (string)
  - `routes` (array)
  - `updatedAt` (string: ISO8601)
- インデックス:
  - `by_gameTitle` -> `gameTitle` (non-unique)
  - `by_scene` -> `scene` (non-unique)
  - `by_updatedAt` -> `updatedAt` (non-unique)

### 2.2 app_state
- 目的: アプリ単位の状態保持
- keyPath: `key`
- 主なフィールド:
  - `key` (string)
  - `value` (any)
  - `updatedAt` (string: ISO8601)
- 使用キー例:
  - `activeSetId`
  - `lastUsedAt`
  - `schemaVersion`

### 2.3 exec_logs
- 目的: 音声認識と遷移結果のログ
- keyPath: `logId`
- autoIncrement: `true`
- 主なフィールド:
  - `logId` (number)
  - `timestamp` (string: ISO8601)
  - `activeSetId` (string)
  - `activeSetTitle` (string)
  - `recognizedText` (string)
  - `confidence` (number)
  - `matchedCommandId` (string | null)
  - `matchedKeyword` (string | null)
  - `similarityScore` (number | null)
  - `navigationResult` ("success" | "unrecognized" | "error")
  - `errorMessage` (string | null)
- インデックス:
  - `by_timestamp` -> `timestamp` (non-unique)
  - `by_activeSetId` -> `activeSetId` (non-unique)
  - `by_result` -> `navigationResult` (non-unique)

## 3. JSONセット構造（保存時）
```json
{
  "setId": "eldenring_main",
  "title": "ELDEN RING - 通常探索",
  "gameTitle": "ELDEN RING",
  "scene": "探索",
  "routes": [
    {
      "id": "boss_guide",
      "keywords": ["ボス攻略", "ボス 倒し方", "boss guide"],
      "url": "https://example.com/eldenring/boss",
      "enabled": true,
      "riskLevel": "low"
    }
  ],
  "updatedAt": "2026-05-09T10:00:00.000Z"
}
```

## 4. 起動時ロード順
1. `app_state` から `activeSetId` を取得
2. `json_sets` から該当セットを取得
3. 見つからない場合は `by_updatedAt` の最新を採用
4. UIへ反映

## 5. 更新時ルール
1. JSONをパース
2. スキーマ検証
3. `json_sets` を更新（add / put）
4. 必要時 `app_state.activeSetId` を更新
5. 実行結果を通知

## 6. トランザクション方針
- JSON登録時:
  - 対象ストア: `json_sets`, `app_state`
  - mode: `readwrite`
  - 片方失敗時は全体ロールバック

- ログ書き込み時:
  - 対象ストア: `exec_logs`
  - mode: `readwrite`

## 7. ログ保持ポリシー（推奨）
- 最大件数: `5000`
- 超過時: 古い順に削除
- 削除タイミング: 新規ログ追加後

## 8. バージョンアップ指針
- スキーマ変更時はDBバージョンを増分
- `onupgradeneeded` でストア/インデックスを作成・移行
- 後方互換が難しい場合は移行手順を明記

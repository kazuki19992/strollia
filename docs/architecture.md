# アーキテクチャ方針

## 1. 基本方針

Strollia は Expo + React Native + TypeScript で実装する。

初期実装では、複雑な状態管理ライブラリやサーバー連携を導入せず、ローカル完結のシンプルな構成にする。

## 2. 技術スタック

| 領域                   | 候補                          | 用途                                                                            |
| ---------------------- | ----------------------------- | ------------------------------------------------------------------------------- |
| アプリ基盤             | Expo                          | React Nativeアプリの開発・ビルド                                                |
| 言語                   | TypeScript                    | 型安全な実装                                                                    |
| 位置情報               | `expo-location`               | GPS取得、フォアグラウンド/バックグラウンド権限リクエスト                        |
| ローカルDB             | `expo-sqlite`                 | GPSログ保存                                                                     |
| マップ                 | `react-native-maps`           | GPSログの地図表示                                                               |
| ファイル               | `expo-file-system`            | GPXファイル作成                                                                 |
| 共有                   | `expo-sharing`                | GPXファイル共有                                                                 |
| バックグラウンドタスク | `expo-task-manager`           | バックグラウンドGPS記録                                                         |
| 画面ON維持             | `expo-keep-awake`             | フォアグラウンド時の画面ロック抑止                                              |
| 写真                   | `expo-media-library`          | 将来の写真ジオタグ表示                                                          |
| ナビゲーション         | `expo-router`                 | ファイルベースルーティング。子スタックで横スライド遷移とiOSスワイプバックを使う |
| OSSライセンス生成      | `license-checker-rseidelsohn` | npm依存のライセンス一覧生成                                                     |

## 3. ディレクトリ構成案

```text
src/
  app/
    App.tsx
  components/
    RecordControls.tsx
    DailyLogList.tsx
    RouteMap.tsx
  features/
    location/
      backgroundLocationTask.ts
      locationService.ts
      locationTrackingConfig.ts
      recordingService.ts
    logs/
      logRepository.ts
      logQueries.ts
    export/
      gpxExporter.ts
    map/
      routeMapper.ts
  db/
    database.ts
    migrations.ts
    schema.ts
  types/
    gps.ts
    logs.ts
  utils/
    date.ts
    distance.ts
```

実際のExpoテンプレートに合わせて調整してよい。

## 4. レイヤー方針

### 4.1 UI層

画面表示とユーザー操作を担当する。

GPS取得、DB操作、GPX生成などの処理は直接書かず、サービスやリポジトリを呼び出す。

### 4.2 サービス層

端末機能やアプリ固有の処理を担当する。

例:

- 位置情報権限の要求
- 現在地取得
- 権限許可後の自動記録開始
- GPX生成

### 4.3 リポジトリ層

SQLiteへの読み書きを担当する。

UI層からSQLを直接実行しない。

### 4.4 DB層

DB接続、マイグレーション、スキーマ定義を担当する。

## 5. GPS記録フロー

```mermaid
flowchart TD
  A["アプリ起動またはフォアグラウンド復帰"] --> B["位置情報権限と記録状態を確認"]
  B --> C{"フォアグラウンド権限あり?"}
  C -->|いいえ| D["背景タスクを停止し権限導線を表示"]
  D --> A
  C -->|はい| E{"バックグラウンド権限あり?"}
  E -->|はい| F["固定名の背景タスクを更新または自動開始"]
  E -->|いいえ| G["登録済み背景タスクを停止"]
  G --> H{"AppStateがactive?"}
  H -->|はい| I["前景位置監視を開始"]
  H -->|いいえ| A
  F --> J["背景タスクからGPS観測を取得"]
  I --> K["前景監視からGPS観測を取得"]
  J --> L["共通記録セッション"]
  K --> L
  L --> M["配信バッチごとに有効な滞在場所を取得し、観測を時系列順に処理"]
  M --> N["SQLite排他トランザクション"]
  N --> O["永続吸着状態・Grid補間起点・最新保存点を読み、古い観測を除外"]
  O --> P["有効座標・保存判定・Visited Gridを計算"]
  P --> Q["GPS点・日別距離・Visited Grid・吸着状態を原子的に確定"]
  Q --> R["保存済みGPS点だけ実績処理"]
  R --> A
```

## 6. データ取得フロー

### 6.1 メインマップ初期表示範囲

アプリ起動時、`AppStateProvider` は `useLocationRecordingSync` フックを通じて `pointsBounds`(緯度経度の最小値・最大値・ポイント総数)を取得する。この `pointsBounds` は SQLiteの集計クエリ(`getLocationPointsBounds()`)で全ポイントをメモリにロードせず算出される。

その後、`createRegionFromBounds(bounds)` 関数(`src/features/map/routeMapper.ts`)が境界値から初期表示範囲(`initialRegion`)を計算する。この処理は全期間の全ポイント配列に依存しないため、記録年数に関わらず安定して動作する。

### 6.2 日別マップ表示

日別マップ表示では、選択日の `local_date` をもとにSQLiteからGPSポイントを取得する。

```mermaid
flowchart TD
  A[日付選択] --> B[location_pointsをlocal_dateで検索]
  B --> C[recorded_at順に並べる]
  C --> D[マップ用座標配列に変換]
  D --> E[Polylineとして描画]
```

### 6.3 全履歴マップ表示

メインマップの全履歴表示では、GPSポイントを直接Polylineへつなぐのではなく、`visited_cells` を表示範囲で取得してGrid Overlayとして描画する。

```mermaid
flowchart TD
  A[MapView表示範囲] --> B[表示範囲を100mセルboundsへ変換]
  B --> C[visited_cellsをx/y範囲検索、表示セルサイズが100mより大きい場合はSQL側GROUP BYでブロック集約]
  C --> D[整列ブロックが完全に埋まっていれば1つの大きいPolygonへ結合。100m表示ではfresh cellを結合対象から外す]
  D --> E[Fog opacityをlatitudeDeltaから計算]
  E --> F[Grid Overlayとして描画]
```

## 7. 初期実装の判断

初期実装では以下を採用する。

- 起動時とフォアグラウンド復帰時に権限を再取得し、常時許可ならバックグラウンド記録、フォアグラウンド権限のみならactive中の前景記録へ自動で同期する
- 設定画面では通常の開始・停止操作を表示せず、自動開始失敗時だけ復旧用の開始操作を表示する
- データはSQLiteにローカル保存
- メイン画面は全履歴マップを全面表示する
- 日別ログ表示は別画面として扱う
- マップは `react-native-maps`
- エクスポートはまずGPXのみ
- 画面設計はシンプルにし、動く縦切りを優先する

## 8. OSSライセンス表示

設定画面からOSSライセンス画面を開き、アプリで利用しているOSSのライセンスを確認できるようにする。
ライセンス画面は設定画面と同じ戻るボタンのテイストを使い、設定画面へ戻る導線は「設定」と表示する。
一覧はカード型ではなくライブラリ名だけを並べるリスト型UIにし、項目をタップすると通常の画面遷移でライセンス詳細を表示する。
詳細画面は通常の画面遷移として扱い、戻るボタンのラベルを「ライセンス」にしてライブラリ一覧へ戻る。

ライセンス一覧は実行時に `node_modules` やnative projectを探索せず、`npm run generate:licenses` で `src/app/generated/ossLicenses.ts` へ静的生成する。npm依存の収集には `license-checker-rseidelsohn` を使い、ライセンス名、リポジトリ、ライセンス本文、NOTICE本文を保存する。依存関係を追加・更新した場合は、ライセンス一覧も再生成する。

滞在場所の固定アイコンには同梱したTwemoji PNGを使う。Twemoji graphicsのCC-BY 4.0帰属表記は、この同じOSSライセンス画面の静的一覧へ含める。実行時に絵文字CDNへアクセスしない。

Expo managed checkoutでは `ios/` や `android/` が存在しない場合がある。その場合はnpm依存のみを生成対象にする。`ios/Pods/Target Support Files/**/**-acknowledgements.plist` が存在するprebuild/build環境では、CocoaPodsが生成するAcknowledgements plistも読み込み、iOS native依存のライセンスも同じ画面に統合する。

## 9. 子ページ遷移

地図画面と各トップ画面の行き来を除き、アプリ内の子ページ遷移は共通の横スライドにする。
親ページから子ページへ進む場合は右端から子ページが重なるように表示し、戻る場合は上に乗っている子ページを避けるようにして親ページへ戻る。
子ページではiOS風の左端スワイプ戻りをサポートし、スワイプ中の画面は指の動きに追従する。

この挙動は独自のジェスチャ実装ではなく、React Navigationのnative stackを使って実現する。

## 9.1 年間レポート(ストーリー)

無料・期間限定(公開期間 `12-20`〜翌年 `01-15`)の年間振り返りストーリー。仕様は `docs/superpowers/specs/2026-11-24-annual-report-story-design.md`。

- ルート: `src/app/annual-report.tsx`(`/annual-report`、トップレベル。月次レポートと同様に地図から開く)。レポートが無ければ地図へ戻す
- 機能層: `src/features/annualReport/`。期間判定(`annualReportPeriod.ts`)、集計クエリ・集計(`annualReportQueries.ts` / `annualReportAggregator.ts`。前面で半月ずつステップ集計し、GPSポイントは必要な列だけを `local_date` のインデックス範囲で読む)、JSON保存(`annualReportRepository.ts`、`annual_reports` テーブル)、通知(`annualReportNotificationService.ts`)、ページ構成と文言(`annualReportPages.ts` / `annualReportCopy.ts`)
- 状態: `useAnnualReportState`(集計の起動・途中再開・保存・閉じた後処理)、`useAnnualReportNotificationResponse`(通知タップで画面を開く)を `AppStateProvider` から結線する。評価(期間判定と保存済みレポートの読み込み)は起動初期化の完了時・前面復帰時・前面のまま0時を過ぎたときに行う。設定の「すべてのデータの削除」では、削除トランザクションの開始前に `invalidateForDataDeletion` で実行中の集計を無効化し(削除前のスナップショットで計算した結果が、ロック待ちのあと削除の後に保存されるのを防ぐ)、成功したら `resetAfterDataDeletion` で表示中のレポートと予約済み通知を破棄する。失敗したら `onDataDeletionFailed` で集計を再開する。GPS記録処理(`backgroundLocationTask` など)には触れない
- 「お久しぶりです！」通知: 集計は前面でしか進まず、公開初日までに終わらない人には完成通知が届かないため、`useAnnualReportState` が起動初期化の完了後に1回だけ、12/20 9:00 の「お久しぶりです！ / 今年の移動をふりかえりませんか？」を予約する(`scheduleAnnualReportReminder`)。予約するのは 12/20 9:00 より前・今年の1/1〜12/15(レポートの集計期間と同じ範囲)の記録が7日以上・レポート未完成かつ完成通知が未予約・通知が許可済み(許可は求めない)のときだけで、開発用フラグ時は予約しない。完成通知と同じ識別子 `annual-report-{year}` を使うため、集計が先に終われば完成通知が上書きする(完成通知の予約は、同じ起動中の「お久しぶりです！」の予約処理を待ってから行う)。「すべてのデータを削除」では、集計中の年に加えて今年の枠も取り消す(集計期間外や1月の削除でも、記録のない人に届かないようにするため)。起動時の予約がまだ途中なら、それが終わってから取り消す。集計中に通知をタップしたときは、ふりかえりボタンと同じく「集計中」ダイアログを出す。仕様は `docs/superpowers/specs/2026-11-30-annual-report-reminder-design.md`
- UI: `src/ui/components/annualReport/`(ストーリー画面と各ページ、固定ダーク配色の `annualReportStyles.ts`)。汎用部品として `StoryProgressBar` / `StoryTransitionView`(ズーム+ぼかし)/ `useStoryPlayer`(7秒自動送り・タップ・長押し)/ `useStoryTimeline` と、地図の `BadgeFloatingButton` を `src/ui/components/` に置く
- 開発用フラグ: `EXPO_PUBLIC_ANNUAL_REPORT_ALWAYS_AVAILABLE=true`(`developmentFlags.annualReportAlwaysAvailable`)。期間外でも動作確認でき、記録7日以上の条件を無視し、起動ごとの再集計、レポートを開いたとき・閉じたときの保存データ削除(「保存データなし」から作り直す流れの確認用)、集計完了10秒後の通知予約、ふりかえりボタンの常時表示を行う。production ビルドには設定しない(`scripts/build-and-submit-ios.sh` は `false` を明示する)。設定が紛れ込んでも、`EXPO_PUBLIC_STROLLIA_BUILD_PROFILE=production` のビルドではコード側で常に無効にする

## 9.2 Dynamic Island のイースターエッグ

Dynamic Island のある iPhone の縦向きで、島の真下に「マーク / すとろりあ / Ver x.y.z」を並べた小さな黒い島を描く。実機では本物の島に隠れて見えず、スクリーンショットと App Switcher のサムネイルでだけ見える遊び要素。設計は `docs/superpowers/specs/2026-11-30-dynamic-island-easter-egg-design.md`。

- 表示条件と位置は純粋関数 `resolveDynamicIslandEasterEggFrame`(`src/ui/dynamicIslandEasterEggFrame.ts`)が決める。iOS・`Platform.isPad === false`・上部 Safe Area 55pt 以上・縦向きのときだけ表示する。機種 ID のリストは持たず、上部 Safe Area の高さで島の有無を推定する(ノッチ機種は最大 50pt、島のある機種は 59pt 以上)
- 絵柄は島(約 126×37pt)より小さい 118×33pt に固定する。島より大きいと実機で島のまわりにはみ出して見えるため。縦位置は「絵柄の中心 = 上部 Safe Area − 29.5pt」、左右は画面中央
- 描画は `DynamicIslandEasterEgg`(`src/ui/components/`)。ルートレイアウト(`src/app/_layout.tsx`)の最前面に置き、どの画面でも映るようにする。`pointerEvents="none"` でタップを奪わず、VoiceOver からも隠す。色は島を模すためテーマに関係なく黒地に白文字で固定する
- シミュレータでの確認(2026-11-30): iPhone 17 Pro Max・iPhone Air ではスクリーンショットに写り、本物の島の範囲に収まる(Simulator の画面表示では島に完全に隠れる)。iPhone 16e(ノッチ)、iPad mini、iPhone Duo(閉じた状態・開いた状態とも)では表示されない。新しい形の端末が出たら、ここに確認結果を足す

## 10. 将来の拡張余地

将来的に以下を追加しやすいようにする。

- GPX / KML インポート
- KMLエクスポート
- from-to 範囲指定UI
- 全履歴マップ
- 写真ジオタグ表示
- 独自バックアップ形式

## 11. バックグラウンド記録方針

バックグラウンド記録は `expo-location` の `startLocationUpdatesAsync` と `expo-task-manager` の `defineTask` を使用する。

タスク定義はReactコンポーネント内ではなく、JavaScriptバンドルのトップレベルで読み込まれるモジュールに置く。

自動記録開始時は以下を行う。

- フォアグラウンド位置情報権限を確認する
- バックグラウンド位置情報権限を確認する
- 未開始の場合のみバックグラウンド位置情報タスクを開始する

登録済みタスクへ監視オプションの変更を反映する場合は、現在の登録値と最新値を比較する。差分がある場合だけ同じタスク名で `startLocationUpdatesAsync` を呼び、Expo TaskManagerの既存タスク更新を利用する。記録中タスクを明示的に停止して再登録してはならない。

登録値が最新の場合は `startLocationUpdatesAsync` を呼ばず、位置監視をそのまま継続する。

iOSでは `showsBackgroundLocationIndicator: false` を維持しつつ、Core Locationの継続的なバックグラウンド更新がサスペンドされる組み合わせを避けるため、ネイティブの `distanceInterval` を指定しない。Androidでは5mの距離フィルターを維持する。GPSポイントの保存間隔はプラットフォーム共通の5m保存判定で制御し、iOSで受信回数が増えてもSQLiteへ保存するポイントを無制限に増やさない。

位置情報の保存処理は前景・背景で共通の記録フローを使用する。セッションはGrid補間起点や最新GPS点を保持・取得せず、配信バッファ、時系列ソート、有効滞在場所の取得、Recorderへの委譲、保存後の実績処理だけを担う。吸着の入場・退出状態とVisited Grid補間起点は`location_recording_state`のID=`1`単一行を正とするため、前景・背景・JSプロセス再生成後も共有される。

1観測はSQLite排他トランザクション内で、永続吸着状態とGrid補間起点、保存判定用の最新GPS点を読み、古い観測の除外、吸着判定、有効座標による保存判定、Visited Grid、GPS点挿入、日別距離の差分加算、状態更新までを確定する。GPS点が保存対象外でもVisited Gridと吸着状態を更新し、セルを更新できた有効座標は次のGrid補間起点として保存する。滞在場所取得が一時的に失敗した観測は生座標を使いつつ吸着状態を維持する。トランザクション確定後、保存済みGPS点だけを実績処理へ渡す。バッチ後半の記録に失敗した場合は失敗観測以降だけを再キューし、先に確定した点の実績処理を終えてから元の記録エラーを返す。実績処理の失敗は警告に留め、記録エラーを上書きしない。

排他トランザクション(`src/db/database.ts` の `withExclusiveTransaction`)は、トランザクション開始直後に `busy_timeout` を設定し、続けて行を変更しない書き込み(`UPDATE app_settings SET key = key WHERE 0`)で書き込みロックを確保してから処理本体を実行する。expo-sqlite の `withExclusiveTransactionAsync` は別接続で遅延トランザクション(`BEGIN`)を開始するため、読み込み後の書き込みへの格上げ時に他接続(フォアグラウンドの実績保存など)が先にコミットしていると、WALでは `busy_timeout` を待たずに即 `database is locked` になり、その観測の記録とスポット到達判定が失われる。先にロックを確保すれば、競合時はロック取得側で `busy_timeout` まで待つ。

権限状態ごとの保存元は以下とする。

| 権限状態                                     | AppState                  | 保存元                          |
| -------------------------------------------- | ------------------------- | ------------------------------- |
| フォアグラウンド・バックグラウンドともに許可 | 全状態                    | 固定名のバックグラウンドタスク  |
| フォアグラウンドのみ許可                     | `active`                  | `watchPositionAsync` の前景購読 |
| フォアグラウンドのみ許可                     | `inactive` / `background` | 保存しない                      |
| フォアグラウンド権限なし                     | 全状態                    | 保存しない                      |

フォアグラウンド限定記録は `AppState === 'active'` の場合だけ購読する。`inactive` または `background` へ移行した場合は購読を解除し、`active` 復帰時に権限と背景タスク状態を再同期してから再開する。最後に取得済みの位置は現在地表示にだけ使い、古い観測として保存しない。

バックグラウンド権限がなくなった場合は、以前に登録したバックグラウンドタスクを停止してから前景限定保存を有効にする。この停止は権限モードを切り替えるための処理であり、監視オプション更新のための `stop→start` ではない。停止に失敗した場合は二重保存を避けるため前景保存を開始しない。

常時許可かつカスタム現在地アイコンの場合は、固定名のバックグラウンドタスク1件が保存を担当し、前景の `watchPositionAsync` 購読1件はアイコン表示だけを担当する。前景購読はTaskManagerのタスク登録ではなく、保存セッションも呼ばないため、タスク重複と二重保存は発生しない。

通常のユーザー導線として記録停止は提供しない。記録を止めたい場合はOS側の位置情報権限変更に従う。

iOS / Android ともにバックグラウンド位置情報にはOS側の制約があるため、10秒間隔は目標値であり、OSによって間引かれる可能性がある。

## 10. テーマ方針

アプリのテーマはOSのカラースキームに追従する。

- OSがライトモードの場合はライトテーマを使う
- OSがダークモードの場合はダークテーマを使う
- ユーザー独自のテーマ切り替え設定は初期仕様では持たない

## 11. 画面ON維持方針

設定画面に「常に画面をONにする」を用意する。

この設定が有効で、かつアプリがフォアグラウンドにある場合のみ、画面ロックを抑止する。バックグラウンドでは抑止しない。

設定説明では、記録の精度が上がる可能性がある一方で、消費電力が増えることを明記する。

## 12. 課金・カスタマイズ方針

見た目のカスタマイズは Strollia Plus として RevenueCat で管理する。

課金状態の取得は UI に直接書かず、`src/features/premium/` の境界を通す。現在地アイコンの候補は `src/features/customization/` にまとめる。アプリアイコン変更は初期の課金対象から外す。

無料状態では、現在地アイコンはOS標準表示を使う。Plus有効時にのみ、現在地アイコンはOS標準表示から独自Markerへ切り替えられる設計とする。メインマップはVisited Grid Overlayを主表示とするため、ルート線の見た目設定は持たない。

GPSログや写真メタデータはRevenueCatへ送信しない。

重大な例外やクラッシュの解析にはSentryを利用する。Sentryのproject slugは `strollia` とする。初期運用ではproductionビルドのみアプリクラッシュや未捕捉例外を自動捕捉し、必要に応じて調査対象として明示した例外も送信する。developmentビルドとpreviewビルドでは無料枠を消費しないよう、Sentry SDKの初期化とRoot Componentのwrapを行わず、EAS profileでは `SENTRY_DISABLE_AUTO_UPLOAD=true` も設定する。Sentryへはスタックトレース、アプリ/ビルド情報、OS/端末情報、画面名、RevenueCatのSupport ID、サブスク加入状況などの診断情報を送るが、GPSログ本体や写真ジオタグ、座標値は送信しない。Sentry SDKのPII送信は無効化し、送信直前にも位置情報らしいフィールドをマスクする。

Sentryへ送信する項目は以下に限定する。

- 未捕捉例外やクラッシュのエラー内容、スタックトレース
- Sentry SDKが付与する実行環境情報、SDK情報、リリース/ソースマップ紐づけに必要な情報
- アプリ情報: Application ID、アプリ名、アプリバージョン、Build番号、Runtime Version
- 端末/OS情報: 動作プラットフォーム（`ios` / `android`）、OS名、iOS/Androidバージョン、端末モデル、端末モデルID、UI種別
- Support ID: RevenueCat App User IDをSentryの `user.id` として設定する
- サブスク加入状況: `free` / `plus`、Plus有効状態、RevenueCat entitlement ID
- 画面名: `Map`、`DailyLogs:DailyLogList`、`DailyLogs:DailyLogDetail`、`AchievementList`、`MonthlyReport`、`Settings:SettingsHome`、`Settings:AboutApp`、`Settings:LicenseList`、`Settings:LicenseDetail`、`PremiumPaywall`、`FirstLaunchTutorial`、`FirstLaunchTutorialReplay`、`PhotoPreview`
- 調査対象として明示送信する例外では、調査領域、画面名、呼び出し元が追加したタグ/コンテキスト

Sentryへ送信しない項目は以下とする。

- GPSログ本体、ルート点列、緯度経度、速度、高度、方角、精度
- 写真画像、写真ジオタグ、写真ライブラリのメタデータ本文
- GPX / KMLファイル本文、インポート/エクスポート対象データ本文
- ユーザーのメールアドレス、氏名などの個人情報

送信前のスクラブ処理で位置情報らしいキーはマスクする。対象キーは `accuracy`、`altitude`、`altitudeAccuracy`、`coordinate`、`coordinates`、`coords`、`heading`、`lat`、`latitude`、`latitudeDelta`、`lng`、`location`、`locations`、`lon`、`longitude`、`longitudeDelta`、`speed` とする。

## 13. 実績システム方針

実績システムは `src/features/achievements/` にまとめる。

GPSログ保存、行政区域解決、実績評価、通知・演出は責務を分ける。実績定義はコード側の型付き定数として管理し、解除済み状態はSQLiteへ保存する。

あとから実績定義を追加した場合でも、保存済みの進捗データから再評価し、すでに条件を満たしている実績を付与できるようにする。総移動距離は既存GPSログを含めて再評価し、ログ記録日数は既存daily_logsを含めて再評価し、都道府県・市区町村は行政区域記録機能の追加後に保存された訪問エリアの訪問数を対象にする。

詳細は `docs/achievements.md` を参照する。

## 14. ネイティブプロジェクト生成とローカルconfig plugin

`ios/` と `android/` はgit管理せず、ビルドのたびに `expo prebuild` で生成する(CNG)。生成物を手で編集しても次のビルドで消えるため、ネイティブ設定の変更は `app.json` の `plugins` か、リポジトリ直下 `plugins/` のローカルconfig pluginで行う。

| プラグイン                                | 目的                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plugins/withPodDeploymentTargetFloor.js` | Xcode 27 はiOS 15.0未満のデプロイメントターゲットをエラーにする。`react_native_post_install` はPod本体のターゲットしか引き上げないため、Sentry・RevenueCat・RNSVG・view-shot などのリソースバンドル用ターゲットが古い値のまま残る。Podfileの `post_install` 末尾で全Podターゲットを、Podfileの `platform :ios` と同じ値(下記の対応下限18.0)まで引き上げる |

### iOSの対応下限

iOSの対応下限は 18.0 とし、`app.json` の `expo-build-properties` プラグインで `ios.deploymentTarget` を指定する。Expo SDK 58 のテンプレート既定値(16.4)をそのまま使わないのは、iOS 16〜17 の端末は少なく、古いOSの互換を保つコストに見合わないため。この値は `Podfile.properties.json` を通じて Podfile の `platform :ios` とアプリ本体ターゲットの `IPHONEOS_DEPLOYMENT_TARGET` に反映され、`withPodDeploymentTargetFloor` もこの値を下限に使う。

### UISceneライフサイクル

iOS 27 SDKでビルドしたアプリは UIScene ライフサイクルの採用が必須で、未採用だと起動直後に UIKit が強制終了させる(`UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`)。Expo SDK 57 のテンプレートは未対応だったため、SDK 58 へ移行して対応した。SDK 58 の prebuild は次の構成を生成する。

- `SceneDelegate.swift`(`ExpoAppSceneDelegate` を継承)がwindowを作り、React Nativeを起動する
- `AppDelegate` は `ExpoReactNativeFactoryProvider` に準拠し、React Nativeのfactoryを作って保持するだけにする
- `Info.plist` の `UIApplicationSceneManifest` に単一ウィンドウのSceneDelegateを登録する

この構成は `src/config/__tests__/nativePermissionsPrebuild.test.ts` で回帰を検知する。Scene方式では、OSがアプリをバックグラウンドで再起動したときにSceneが接続されずReact Nativeが起動しない可能性がある。バックグラウンドGPS記録への影響は実機で確認すること。

### 依存パッケージへのパッチ(patch-package)

上流で未修正の不具合は `patch-package` で `node_modules` を書き換えて回避する。パッチは `patches/<パッケージ名>+<バージョン>.patch` に置き、`npm install` / `npm ci` の `postinstall` で自動適用される(EAS Buildも同じ)。パッケージを更新したらパッチを作り直し、上流で直っていれば削除する。

| パッチ               | 理由                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expo-notifications` | 通知権限の取得(`ExpoNotificationsPermissionsRequester.getPermissions()`)は、Expoモジュール共通の非同期関数キュー上で `getNotificationSettings` の完了ハンドラをセマフォで待つ。iOS 27.2では通知設定の取得自体はOS側で完了するのに、待機中のセマフォが解放されず共通キューが塞がる(シミュレータで確認。実機は未確認)。後続の `expo-location` などの呼び出しも返らなくなり、Plusユーザーは起動画面から先へ進めなくなる(無料ユーザーも実績通知のタイミングで止まる)。取得を `Task.detached` で別エグゼキュータへ移し、結果だけをセマフォで受け取る。expo-notifications 58.1.9 時点で上流未修正 |

パッチの適用と内容は `src/config/__tests__/nativeDependencyPatches.test.ts` で検証する。インストール済みバージョンとパッチのバージョンがずれるとテストが失敗するので、更新時の作り直し漏れに気づける。

ローカルconfig pluginはNodeから直接読み込まれるためCommonJSで書く。Podfileなど文字列を書き換える処理は純粋関数として切り出し、`plugins/__tests__/` で単体テストする。prebuild結果への反映は `src/config/__tests__/nativePermissionsPrebuild.test.ts` で実際にprebuildして検証する。

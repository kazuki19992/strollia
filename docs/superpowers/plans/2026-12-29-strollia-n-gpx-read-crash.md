# STROLLIA-N GPX 読み込みクラッシュの実装計画

> 実行には `superpowers:executing-plans` を使い、コード変更を `superpowers:test-driven-development` に沿って検証する。

**目的**　iOS の GPX インポートでネイティブ処理から復帰できない原因を特定し、再発を防ぐ。

**構成**　ファイル選択、ファイル読み込み、解析の順で、クラッシュが起きる境界を確認する。読み込み側で再現した場合は、`pickAndReadGpxFile(): Promise<PickedGpxFile | null>` の契約を保ったまま、読み込み処理を Expo FileSystem のバイト API に置き換える案を検証する。

**使用技術**　Expo SDK 58、Hermes、iOS Release ビルド、TypeScript、Jest。

**承認済みの設計**　[GPX インポート時の iOS クラッシュ](../specs/2026-12-29-strollia-n-gpx-read-crash-design.md)。

## 共通の制約

- Expo のロック済み依存を使い、設定画面から GPX を選ぶ導線と端末内保存を維持する。
- 診断は合成 GPX で行う。ファイル名、URI、内容、位置情報は診断ログへ出さない。
- 容量に応じた拒否や解析方式の全面変更が必要なら、再現結果と利用者への影響を提示して判断する。

## 1. クラッシュの発生箇所を確認する

- [ ] iOS 27.2.1 の検証環境を確認する。アプリの検証用データで、選択キャンセル、小さい正常 GPX、日本語メタデータ、サイズを増やした合成 GPX を試す。端末内と iCloud Drive の選択を確認する。
- [ ] `src/features/import/gpxImportService.ts` のファイル選択完了、読み込み開始・完了と、`src/ui/state/AppStateProvider.tsx` の解析開始を区別できる記録を得る。必要な場合は検証ビルドでローカルに段階を出力する。
- [x] 実機条件を用意できない場合は、ロック済み Hermes と Expo の変換コードで観測されたネイティブ経路を検証し、確認できた範囲を設計書に追記する。ファイル選択側の問題を示す場合は `expo-document-picker` の戻り値と SDK 58 の修正を調べる。

## 2. 読み込み側で再現した場合に修正する

変更候補は `src/features/import/gpxImportService.ts`、テストは `src/features/import/__tests__/gpxImportService.test.ts`。

- [x] `pickAndReadGpxFile` の読み込みで、長いネイティブ文字列の返却を使わずに日本語・絵文字を含む GPX を返す回帰テストを追加する。分割する場合は UTF-8 の途中でバイト列を分ける。同じ入力を既存実装で実行し、想定した理由で失敗することを確認する。
- [x] 選択キャンセル、非 GPX、不正 UTF-8、読み込み途中の失敗をテストする。ファイルハンドルを使う方式では、成功・失敗ともに閉じることを検証する。
- [x] 採用した方式を実装し、既存テストと追加テストを実行する。macOS の Hermes で大容量 GPX の読み込み結果とメモリ使用量を確認する。
- [x] 同じ変更を `npm run typecheck`、`npm run lint`、`npm test -- --runInBand` で確認する。
- [x] Android のインポートとキャンセルをエミュレータで確認する。
- [ ] iOS の Release ビルドで再現手順を再実行する。
- [x] 確認した修正を目的ごとにコミットし、該当する修正コミットに `Fixes STROLLIA-N` を記載する。

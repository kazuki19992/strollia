# Dynamic Island のイースターエッグ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dynamic Island のある iPhone の縦向きで、島の真下に「マーク / すとろりあ / Ver x.y.z」の小さな黒い島を描き、スクリーンショットと App Switcher でだけ見えるようにする。

**Architecture:** 表示の有無と位置は純粋関数 `resolveDynamicIslandEasterEggFrame` が決める(OS・iPad・上部 Safe Area・画面サイズから)。描画は `DynamicIslandEasterEgg` コンポーネントが受け持ち、ルートレイアウト `src/app/_layout.tsx` の最前面(最後の兄弟要素)に置く。

**Tech Stack:** Expo 58 / RN 0.88 / TypeScript / react-native-safe-area-context / jest + RTL v14

**Spec:** `docs/superpowers/specs/2026-11-30-dynamic-island-easter-egg-design.md`(ユーザー承認済み)

## Global Constraints

- 機種 ID のリストは持たない。依存を追加しない(`expo-device` 不可)。
- 島の絵柄は **118×33pt** 固定(島 約126×37pt より小さく)。
- 表示条件: iOS / `Platform.isPad === false` / 上部 Safe Area **55pt 以上** / 縦向き(高さ > 幅)。
- 縦位置: 絵柄の中心 = 上部 Safe Area − **29.5pt**(定数として名前を付ける。シミュレータ確認で調整しうる)。左右は画面中央。
- 色は固定: 背景 `#000000`、文字 `#FFFFFF`。テーマに合わせない。
- `pointerEvents="none"`、`accessibilityElementsHidden`、`importantForAccessibility="no-hide-descendants"`。
- 「開発フラグ有効」バッジ(`src/app/index.tsx`)のコードには触れない。
- テスト名は日本語、`@/` import、`src/ui/components/**` で `StyleSheet.create` 禁止。GPS記録・地図追従のコードには触れない。
- 作業後に `npm run typecheck` / `npx jest --maxWorkers=50%` / `npm run lint`(error 0)。

## Review Focus

- 上部 Safe Area 54pt(境界の下)では非表示、55pt では表示。
- iPad(`isPad: true`)は Safe Area が大きくても非表示。
- 横向き(幅 > 高さ)は非表示。
- Android は非表示。
- `appVersion` が null のときはバージョンの行を出さず、落ちない。

---

### Task 1: 表示条件と位置を決める純粋関数

**Files:**

- Create: `src/ui/dynamicIslandEasterEggFrame.ts`
- Test: `src/ui/__tests__/dynamicIslandEasterEggFrame.test.ts`

**Interfaces:**

- Produces:
  ```ts
  export type DynamicIslandEasterEggInput = { os: string; isPad: boolean; topInset: number; windowWidth: number; windowHeight: number };
  export type DynamicIslandEasterEggFrame = { top: number; left: number; width: number; height: number };
  export const DYNAMIC_ISLAND_EASTER_EGG_SIZE = { width: 118, height: 33 } as const;
  export function resolveDynamicIslandEasterEggFrame(input: DynamicIslandEasterEggInput): DynamicIslandEasterEggFrame | null;
  ```
  `top = topInset - 29.5 - 33 / 2`、`left = (windowWidth - 118) / 2`。各定数・関数に「なぜ」を含む JSDoc(島より小さくする理由、55pt の根拠: ノッチ機種は最大 50pt・島の機種は 59pt 以上、iPad 除外の理由)。

- [ ] テスト(すべて `{ os: 'ios', isPad: false, topInset: 59, windowWidth: 393, windowHeight: 852 }` を基準に1項目ずつ変える):
  - 基準の入力で `{ top: 13, left: 137.5, width: 118, height: 33 }` を返す。
  - `topInset: 62, windowWidth: 440, windowHeight: 956` で `{ top: 16, left: 161, ... }`。
  - `topInset: 55` で表示、`topInset: 54` で `null`(ノッチ機種 47/50 も `null`)。
  - `isPad: true, topInset: 59` で `null`。
  - `windowWidth: 852, windowHeight: 393`(横向き)で `null`。
  - `os: 'android'` で `null`。
- [ ] 失敗確認 → 実装 → 通過 → コミット `feat(easter-egg): Dynamic Islandの有無を推定して島の位置を決める関数を追加`

### Task 2: 島の描画とルートレイアウトへの配置

**Files:**

- Create: `src/ui/components/DynamicIslandEasterEgg.tsx`
- Modify: `src/ui/styles/commonStyles.ts`(固定色のキーを追加。固定色にする理由をコメント)、`src/ui/__tests__/appStylesSplit.test.ts`(キー数を更新)、`src/app/_layout.tsx`(`RootNavigator` の Fragment の最後に `<DynamicIslandEasterEgg styles={s.styles} appVersion={s.appVersion} />`)
- Test: `src/ui/components/__tests__/DynamicIslandEasterEgg.test.tsx`
- Docs: `docs/architecture.md` に短い節(目的・表示条件・島より小さく描く理由・Duo の確認結果は Task 3 で追記)

**Interfaces:**

- Consumes: `resolveDynamicIslandEasterEggFrame`, `DYNAMIC_ISLAND_EASTER_EGG_SIZE`(Task 1)
- Produces: `export type DynamicIslandEasterEggProps = { styles: AppStyles; appVersion: string | null }`、`export function DynamicIslandEasterEgg(props)`
- 中身: `useSafeAreaInsets().top`・`useWindowDimensions()`・`Platform.OS` / `Platform.isPad` を関数へ渡し、`null` なら何も描かない。描くときは絶対配置の View(`testID="dynamic-island-easter-egg"`、frame を style に、`zIndex` は最前面)に、左にマーク画像 `require('../../../assets/app.icon/Assets/icon-Strollia.png')`、右に縦2行「すとろりあ」(太字、ユーザー画像どおり)と `Ver {appVersion}`(appVersion が null なら出さない)。角丸は高さの半分。文字の大きさはユーザー画像の比率に合わせる(目安: 名前 13pt・バージョン 7pt、収まるよう調整)。

- [ ] テスト(`react-native-safe-area-context` の `useSafeAreaInsets` を jest.mock、`Platform.OS` / `Platform.isPad` は `Object.defineProperty` で差し替え、`useWindowDimensions` は `jest.spyOn`):
  - 島の機種相当(top 59、393×852、iOS、isPad false)で `testID` の要素が出て、「すとろりあ」と「Ver 1.3.0」が描かれる。要素の style が `position: 'absolute'`・`top: 13`・`width: 118`。
  - 要素の `pointerEvents` が `none`、`accessibilityElementsHidden` が true。
  - `appVersion: null` で「すとろりあ」は出て「Ver」で始まる文字は出ない。
  - top 47 では何も描かれない。
  - (VoiceOver から隠すため `getByText` が使えない場合は `screen.container.queryAll` / `{ includeHiddenElements: true }` を使い、理由をコメント)
- [ ] 失敗確認 → 実装 → 通過 → `npm run typecheck` / `npx jest --maxWorkers=50%` / `npm run lint` → コミット `feat(easter-egg): Dynamic Islandの下に隠れる島を描く`

### Task 3: シミュレータでの確認(コントローラが実施)

- 島のある機種(iPhone 17 Pro Max など)でスクリーンショットを撮り、島の位置に絵柄が収まっていることを確かめる。必要なら 29.5 の係数を直す(Task 1 のテストも合わせて直す)。
- iPhone Duo(外側・内側の画面)とノッチ機種、iPad で、表示されないことを確かめる。Duo で表示される場合は条件を足し、設計書と `docs/architecture.md` を更新する。

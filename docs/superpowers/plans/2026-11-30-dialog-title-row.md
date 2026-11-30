# 共通ダイアログのタイトル行 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 共通 `Dialog` の×ボタンが長いタイトルに重なる問題を、コンポーネント側に「タイトル行」を設けて解消し、タイトル付きのダイアログをすべてそれに移す。

**Architecture:** `Dialog` に任意の `title?: string` を追加する。渡されたときだけカード上部に横並びの行(左の空き / タイトル / ×ボタン)を描き、×ボタンは絶対配置ではなくその行の中に置く。左の空きは×ボタンと同じ幅にしてタイトルを中央に保ち、長いタイトルは折り返す。`title` を渡さないダイアログ(実績解除・滞在場所など、アイコンが上にあるもの)は従来どおり×を絶対配置する。

**Tech Stack:** Expo 58 / RN 0.88 / TypeScript / jest + RTL v14

**Spec:** ユーザー合意(2026-11-30): 「タイトル付きを全部にして、コンポーネント側で修正」。

## Global Constraints

- テスト名は日本語。`@/` import、`../` 禁止、`src/ui/components/**` で `StyleSheet.create` 禁止(スタイルは `src/ui/styles/achievementStyles.ts` の Dialog 系に追加)。
- 文言・タイトル文字列は変えない(既存の定数をそのまま `title` に渡す)。
- タイトルの見た目は現在の `gifProgressTitle`(18px / `colors.text` / 中央寄せ)を引き継ぐ。太字の太さも現状維持(ここでは見た目の変更をしない)。
- `dismissible={false}` のダイアログは×ボタンが無いので、左右の空きも置かず全幅でタイトルを中央寄せにする。
- GPS記録・地図追従のコードには触れない。
- 作業後に `npm run typecheck` / `npx jest --maxWorkers=50%` / `npm run lint`(error 0)。

## Review Focus

- 長いタイトル(例: 「プライベートな滞在場所を隠しますか？」)が×ボタンの領域に入らない: タイトル行のタイトルは `flex: 1`、×は行内に置く。
- `dismissible={false}` + `title`: ×も空きも出ない。
- `title` 無し: ×の絶対配置・既存のテストが変わらない。
- `title` を途中で切り替えるダイアログ(GIF: 範囲選択 ⇄ 生成中)で正しく切り替わる。
- 閉じる途中(退場アニメーション中)に親が `title` を空にしても、直前のタイトルを保持する(中身と同じ扱い)。

---

### Task 1: Dialog にタイトル行を追加する

**Files:**

- Modify: `src/ui/components/Dialog.tsx`, `src/ui/styles/achievementStyles.ts`
- Test: `src/ui/components/__tests__/Dialog.test.tsx`
- Docs: `DESIGN.md` の `Dialog` 行(主な props に `title?` を追加し、タイトル行の説明を1行)

**Interfaces:**

- Produces: `DialogProps.title?: string`(JSDoc: カード上部のタイトル。渡すと×ボタンと同じ行に並べ、長いときは×に重ならず折り返す)。
- スタイル: `dialogHeader`(row, alignItems center, gap 8, width 100%)、`dialogHeaderSpacer`(×と同じ 32×32)、`dialogTitle`(flex 1, 18px, colors.text, 中央寄せ, fontWeight は `gifProgressTitle` と同じ)、`dialogHeaderCloseButton`(`achievementCloseButton` から `position/top/right/zIndex` を除いたもの)。
- タイトルは `accessibilityRole="header"`。

- [ ] テスト(Dialog.test.tsx):
  - `title` を渡すと `getByRole('header')` がそのタイトルを持ち、「閉じる」ボタンを押すと onClose が呼ばれる。
  - `title` を渡したとき「閉じる」ボタンのスタイルが絶対配置ではない(`screen.getByLabelText('閉じる')` の flatten した style に `position: 'absolute'` が無い)。
  - `title` + `dismissible={false}` では「閉じる」ボタンも空き要素も無い(タイトルは出る)。
  - `title` 無しでは従来どおり「閉じる」ボタンが絶対配置。
  - visible を false にした直後(退場中)に `title` を undefined にしてもタイトルが残る。
- [ ] 失敗確認 → 実装 → 通過 → コミット `feat(dialog): 共通ダイアログにタイトル行を追加し、×ボタンと重ならないようにする`

### Task 2: タイトル付きダイアログをタイトル行へ移す

**Files (各ファイルで、本文先頭の `<Text style={...gifProgressTitle / gifRangeTitle}>` を削除し、同じ文字列を `<Dialog title=...>` に渡す):**

- `src/ui/components/annualReport/AnnualReportScreen.tsx`(プライバシー確認: `ANNUAL_REPORT_PRIVACY_DIALOG_TITLE`)
- `src/ui/components/AnnualReportAggregatingDialog.tsx`
- `src/ui/components/PhotoLibrarySyncDialog.tsx`
- `src/ui/components/PhotoDeletedDialog.tsx`
- `src/ui/components/GpxImportProgressDialog.tsx`(`getProgressTitle(stage)`)
- `src/ui/components/DailyLogDetailScreen.tsx`(GIF: 生成中は「アニメGIF生成中…」、範囲選択中は「GIFにする時間範囲」)
- `src/ui/components/reports/MonthlyReportScreen.tsx`(「レポートを生成しています…」)
- 対象外: `AchievementDialog` / `AchievementUnlockModal` / `MapScreen` の滞在場所 / `FirstLaunchTutorialDialog` / `AppUpdateNoticeDialog`(アイコンやステップ表示が先頭にあるため)。
- 使われなくなった `gifProgressTitle` / `gifRangeTitle` スタイルは参照が無くなれば削除する。

- [ ] テスト: 各ダイアログの既存テストで、タイトルが `getByRole('header')` で取れることを1件ずつ追加(テストが無い画面は既存の画面テストに追加)。既存のタイトル文言の検証が引き続き通ること。
- [ ] 失敗確認 → 実装 → 通過 → コミット `refactor(dialog): タイトル付きのダイアログを共通のタイトル行へ移す`

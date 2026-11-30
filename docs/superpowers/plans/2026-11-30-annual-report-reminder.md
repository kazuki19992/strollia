# 年間レポートの「お久しぶりです！」通知 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 公開初日(12/20 9:00)までに集計が終わらなかった人へ「お久しぶりです！ / 今年の移動をふりかえりませんか？」を届ける。集計が間に合えば完成通知に差し替わる。

**Architecture:** 起動ごとに1回、完成通知と同じ識別子 `annual-report-{year}` の枠へ 12/20 9:00 の「お久しぶりです！」を予約する。完成時の既存の予約が同じ枠を上書きする。完成通知の予約は、同じ起動中の「お久しぶりです！」の予約処理を待ってから行う。

**Tech Stack:** Expo 58 / expo-notifications / TypeScript / jest + RTL v14

**Spec:** `docs/superpowers/specs/2026-11-30-annual-report-reminder-design.md`

## Global Constraints

- 文言は固定: タイトル `お久しぶりです！`、本文 `今年の移動をふりかえりませんか？`(全角の「！」「？」)。
- 予約時刻は対象年の 12月20日 9:00(ローカル時刻)。それ以降は予約しない。
- 記録日数の下限は既存の `MIN_ACTIVE_DAYS`(7)。
- 開発用フラグ(`alwaysAvailable`)が有効なときは予約しない。
- 通知の許可は求めない(`getPermissionsAsync` の結果だけを見る)。
- GPS記録処理には触れない。テスト名は日本語、`@/` import。
- 作業後に `npm run typecheck` / `npx jest --maxWorkers=50%` / `npm run lint`(error 0)。

## Review Focus

- 12/20 8:59 は予約し、9:00 ちょうど以降は予約しない。
- レポートが完成済み、または `notificationScheduledAt` が記録済みなら予約しない(完成通知を上書きしない)。
- 記録日数 6日では予約しない、7日で予約する。
- 「お久しぶりです！」の予約が終わる前に集計が完了しても、最終的に残る予約は完成通知になる。
- 開発用フラグ時は予約しない。

---

### Task 1: 予約日時の判定と予約関数

**Files:**

- Modify: `src/features/annualReport/annualReportPeriod.ts`、`src/features/annualReport/annualReportNotificationService.ts`
- Test: 同ディレクトリの `__tests__/annualReportPeriod.test.ts`、`__tests__/annualReportNotificationService.test.ts`(既存に追加。ファイル名は既存に合わせる)

**Interfaces:**

- Produces:

  ```ts
  // annualReportPeriod.ts
  export function resolveReminderSchedule(now: Date): { year: number; at: Date } | null;
  // annualReportNotificationService.ts
  export async function scheduleAnnualReportReminder(year: number, at: Date): Promise<boolean>;
  ```
  - `resolveReminderSchedule`: `at = new Date(now.getFullYear(), 11, 20, 9, 0, 0, 0)`。`now < at` なら `{ year: now.getFullYear(), at }`、それ以外は null。
  - `scheduleAnnualReportReminder`: `scheduleAnnualReportNotification` と同じく、権限がなければ false、識別子 `annual-report-{year}` を取り消してから予約、データ `{ screen: 'annualReport', year }`、Android チャンネル同じ。共通部分は内部関数に切り出してよい。

- [ ] テスト:
  - `resolveReminderSchedule(new Date(2026, 11, 20, 8, 59))` → `{ year: 2026, at: 2026-12-20 9:00 }`。
  - `new Date(2026, 11, 20, 9, 0)` と `new Date(2026, 11, 31)` → null。
  - `new Date(2026, 0, 1)` → 2026年の 12/20 9:00。
  - `scheduleAnnualReportReminder` は権限ありで `お久しぶりです！` / `今年の移動をふりかえりませんか？`、識別子 `annual-report-2026`、DATE トリガーで予約し true。予約前に同じ識別子を取り消す。権限なしでは予約せず false。
  - 予約した通知のデータを `parseAnnualReportNotification` に渡すと `{ year: 2026 }`。
- [ ] `jest/setupAnnualReportPeriodMock.js` は全テストで `resolveAggregationWindow` を null に固定している。同じ理由(実際の日付で `renderRouter('src/app')` などが壊れないように)で `resolveReminderSchedule` も null に固定し、`.ai/context/testing.md` の該当箇所に1行追記する。`annualReportPeriod.test.ts` は既存どおり `jest.unmock` で実装を使う。
- [ ] 失敗確認 → 実装 → 通過 → コミット `feat(annual-report): お久しぶり通知の予約日時判定と予約処理を追加`

### Task 2: 起動ごとの予約と完成通知との順序

**Files:**

- Modify: `src/ui/hooks/useAnnualReportState.ts`
- Test: `src/ui/hooks/__tests__/useAnnualReportState.test.tsx`(既存に追加)
- Docs: `docs/architecture.md` の年間レポートの節(「お久しぶりです！」の予約条件と、完成通知と同じ枠で差し替わることを1〜2行)

**Interfaces:**

- Consumes: Task 1 の2関数、`getAnnualReport`、`getDailyDistanceRows`、`MIN_ACTIVE_DAYS`
- 中身:
  - `isReady` が true になったら起動ごとに1回だけ(ref で管理)、次を行う Promise を `reminderPromiseRef` に入れる: `alwaysAvailable` なら何もしない → `resolveReminderSchedule(now)` が null なら何もしない → `getAnnualReport(year)` が `completed` か `notificationScheduledAt` ありなら何もしない → `getDailyDistanceRows(\`${year}-01-01\`, 今日のローカル日付)`の件数が`MIN_ACTIVE_DAYS`未満なら何もしない →`scheduleAnnualReportReminder(year, at)`。例外は握りつぶして既存の `reportSafely` 相当で記録し、アプリを止めない。
  - 既存の `scheduleNotificationOnce` は、最初に `await reminderPromiseRef.current`(無ければ即時)してから予約する。
  - 今日のローカル日付の文字列化は既存のユーティリティ(`src/utils/` の日付関数)を使う。

- [ ] テスト(既存のモック構成に合わせ、`expo-notifications`・リポジトリ・クエリをモック。`jest.unmock('@/features/annualReport/annualReportPeriod')` が必要なら既存どおり):
  - 12/1、記録7日、未完成 → `scheduleAnnualReportReminder` が `(2026, 12/20 9:00)` で1回呼ばれる。再評価(前面復帰)しても2回目は呼ばれない。
  - 記録6日 → 呼ばれない。
  - 完成済み、または `notificationScheduledAt` あり → 呼ばれない。
  - 12/20 10:00 → 呼ばれない。
  - `alwaysAvailable: true` → 呼ばれない。
  - 12/18 に「お久しぶりです！」の予約が保留中のまま集計が完了しても、完成通知の予約(`scheduleAnnualReportNotification`)は「お久しぶりです！」の予約の解決後に呼ばれる(呼び出し順で確認)。
- [ ] 失敗確認 → 実装 → 通過 → typecheck / jest / lint → コミット `feat(annual-report): 集計が公開日に間に合わない人へお久しぶり通知を予約する`

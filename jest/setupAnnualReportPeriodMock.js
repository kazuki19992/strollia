/* global jest -- Jest の setupFilesAfterEnv で読み込まれ、jest グローバルが使える */
/**
 * 全テスト共通: 年間レポートの集計対象と、お久しぶり通知の予約日時を「なし(null)」に固定する。
 *
 * AppStateProvider は実際の日付で年間レポートの集計を起動する(12/16〜1/15)。
 * renderRouter('src/app') などで実 Provider を描画するテストが、その期間だけ
 * DB・集計処理に触れて壊れないよう、日付に依存しない状態を既定にする。
 * お久しぶり通知の予約(12/20 9:00 より前に起動ごとに1回)も同じ理由で止める。
 * 期間判定そのものや集計フックを検証するテストは、ファイル先頭で
 * `jest.unmock('@/features/annualReport/annualReportPeriod')` して実装を使う。
 */
jest.mock('@/features/annualReport/annualReportPeriod', () => ({
  ...jest.requireActual('@/features/annualReport/annualReportPeriod'),
  resolveAggregationWindow: jest.fn(() => null),
  resolveReminderSchedule: jest.fn(() => null),
}));

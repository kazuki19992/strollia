import {
  daysUntilPublishEnd,
  isPublishPeriod,
  meetsMinimumActiveDays,
  resolveAggregationWindow,
  resolveNotificationTime,
  resolveReminderSchedule,
} from '@/features/annualReport/annualReportPeriod';

// 共通セットアップ(jest/setupAnnualReportPeriodMock.js)の期間判定モックを外し、実装を使う
jest.unmock('@/features/annualReport/annualReportPeriod');

describe('年次レポートの期間判定 annualReportPeriod', () => {
  it('12月15日は集計を起動しない', () => expect(resolveAggregationWindow(new Date(2026, 11, 15, 23, 59), false)).toBeNull());
  it('12月16日は当年を集計期間1/1〜12/15で起動する', () =>
    expect(resolveAggregationWindow(new Date(2026, 11, 16), false)).toMatchObject({
      year: 2026,
      periodStart: '2026-01-01',
      periodEnd: '2026-12-15',
    }));
  it('1月15日は前年を対象にする', () => expect(resolveAggregationWindow(new Date(2027, 0, 15, 23, 0), false)?.year).toBe(2026));
  it('1月16日は起動しない', () => expect(resolveAggregationWindow(new Date(2027, 0, 16), false)).toBeNull());
  it('通常時の公開終了は翌年1月15日の23:59:59.999', () =>
    expect(resolveAggregationWindow(new Date(2026, 11, 16), false)?.publishEnd).toEqual(new Date(2027, 0, 15, 23, 59, 59, 999)));
  it('開発用フラグ時は6月でも当年を今日までで集計する', () =>
    expect(resolveAggregationWindow(new Date(2026, 5, 10), true)).toMatchObject({ year: 2026, periodEnd: '2026-06-10' }));
  it('開発用フラグ時は12月16日以降でも集計期間の終わりを12月15日にする', () =>
    expect(resolveAggregationWindow(new Date(2026, 11, 28), true)).toMatchObject({ year: 2026, periodEnd: '2026-12-15' }));
  it('開発用フラグ時の公開終了は次の1月15日', () =>
    expect(resolveAggregationWindow(new Date(2026, 5, 10), true)?.publishEnd).toEqual(new Date(2027, 0, 15, 23, 59, 59, 999)));
  it('公開期間は12/20 0:00から1/15 23:59まで', () => {
    expect(isPublishPeriod(new Date(2026, 11, 19, 23, 59), 2026, false)).toBe(false);
    expect(isPublishPeriod(new Date(2026, 11, 20, 0, 0), 2026, false)).toBe(true);
    expect(isPublishPeriod(new Date(2027, 0, 15, 23, 59), 2026, false)).toBe(true);
    expect(isPublishPeriod(new Date(2027, 0, 16, 0, 0), 2026, false)).toBe(false);
  });
  it('開発用フラグ時は常に公開期間として扱う', () => expect(isPublishPeriod(new Date(2026, 5, 1), 2026, true)).toBe(true));
  it('残り日数は終了日当日が1', () => {
    const end = new Date(2027, 0, 15, 23, 59, 59, 999);
    expect(daysUntilPublishEnd(new Date(2027, 0, 15, 8), end)).toBe(1);
    expect(daysUntilPublishEnd(new Date(2027, 0, 14, 8), end)).toBe(2);
    expect(daysUntilPublishEnd(new Date(2026, 11, 20, 8), end)).toBe(27);
  });
  it('12/19に完了したら12/20 9:00に通知する', () =>
    expect(resolveNotificationTime(new Date(2026, 11, 19, 22), 2026, false)).toEqual(new Date(2026, 11, 20, 9, 0)));
  it('12/20以降(公開期間中)に完了したら、集計中ダイアログの案内どおり完了の10秒後に通知する', () => {
    expect(resolveNotificationTime(new Date(2026, 11, 20, 0, 1), 2026, false)).toEqual(new Date(2026, 11, 20, 0, 1, 10));
    expect(resolveNotificationTime(new Date(2027, 0, 15, 23, 0), 2026, false)).toEqual(new Date(2027, 0, 15, 23, 0, 10));
  });
  it('開発用フラグ時は10秒後に通知する', () =>
    expect(resolveNotificationTime(new Date(2026, 5, 1, 12), 2026, true)).toEqual(new Date(2026, 5, 1, 12, 0, 10)));
  it('記録6日では作らず、フラグ時は作る', () => {
    expect(meetsMinimumActiveDays(6, false)).toBe(false);
    expect(meetsMinimumActiveDays(7, false)).toBe(true);
    expect(meetsMinimumActiveDays(0, true)).toBe(true);
  });

  describe('resolveReminderSchedule(お久しぶり通知の予約日時)', () => {
    it('12月20日8:59なら当年の12月20日9:00を返す', () =>
      expect(resolveReminderSchedule(new Date(2026, 11, 20, 8, 59))).toEqual({
        year: 2026,
        at: new Date(2026, 11, 20, 9, 0, 0, 0),
        activeDaysFrom: '2026-01-01',
        activeDaysTo: '2026-12-15',
      }));
    it('12月20日9:00ちょうどは予約しない(null)', () => expect(resolveReminderSchedule(new Date(2026, 11, 20, 9, 0))).toBeNull());
    it('12月31日は予約しない(null)', () => expect(resolveReminderSchedule(new Date(2026, 11, 31))).toBeNull());
    it('1月1日なら同じ年の12月20日9:00を返し、記録日数は今日まで数える', () =>
      expect(resolveReminderSchedule(new Date(2026, 0, 1))).toEqual({
        year: 2026,
        at: new Date(2026, 11, 20, 9, 0, 0, 0),
        activeDaysFrom: '2026-01-01',
        activeDaysTo: '2026-01-01',
      }));
    it('12月15日なら記録日数は12月15日まで数える', () =>
      expect(resolveReminderSchedule(new Date(2026, 11, 15, 23, 0))?.activeDaysTo).toBe('2026-12-15'));
    it('12月16日以降はレポートの集計期間と同じく記録日数を12月15日までで区切る', () =>
      expect(resolveReminderSchedule(new Date(2026, 11, 16, 10))?.activeDaysTo).toBe('2026-12-15'));
  });
});

import * as Notifications from 'expo-notifications';
// expo-notifications 58 のビルド形式では eslint-plugin-import が名前空間経由の enum を解決できず誤検知するため、名前付きで import する
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

/** Androidの通知チャンネルID。年間レポート通知はこのチャンネルを使う。 */
export const ANNUAL_REPORT_NOTIFICATION_CHANNEL_ID = 'annual-reports';

/** 通知データの `screen` に入れる値。タップ時に年間レポート通知かを判定するために使う。 */
const ANNUAL_REPORT_NOTIFICATION_SCREEN = 'annualReport';

/** 年ごとのスケジュール済み通知の識別子。同じ年の再予約で置き換えるために固定する。 */
function annualReportNotificationId(year: number): string {
  return `annual-report-${year}`;
}

/**
 * Android 向けの年間レポート通知チャンネルを作成する。
 *
 * iOS はチャンネルが不要なため Android 以外では何もしない。アプリ起動時に一度呼び出す。
 */
export async function setupAnnualReportNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(ANNUAL_REPORT_NOTIFICATION_CHANNEL_ID, {
    name: '年間レポート',
    importance: AndroidImportance.DEFAULT,
  });
}

/** 年間レポート通知の文言。完成通知とお久しぶり通知で差し替える。 */
type AnnualReportNotificationText = { title: string; body: string };

/**
 * 年間レポートの通知を、年ごとの枠(識別子 `annual-report-{year}`)へ指定日時に予約する。
 *
 * - 通知権限がなければ予約しない。この機能のために権限リクエストは行わない（既存の許可状態だけを見る）。
 * - 同じ年の予約が残っていれば取り消して置き換える（アプリ再起動などでの二重通知を避け、
 *   完成通知とお久しぶり通知が同じ枠で差し替わるようにする）。
 *
 * @returns 予約できた場合 true。権限なし・失敗時は false
 */
async function scheduleAnnualReportSlot(
  year: number,
  at: Date,
  text: AnnualReportNotificationText,
  failureLabel: string,
): Promise<boolean> {
  try {
    const permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted) {
      return false;
    }

    const identifier = annualReportNotificationId(year);
    await Notifications.cancelScheduledNotificationAsync(identifier);
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: text.title,
        body: text.body,
        data: { screen: ANNUAL_REPORT_NOTIFICATION_SCREEN, year },
        channelId: ANNUAL_REPORT_NOTIFICATION_CHANNEL_ID,
      } as Notifications.NotificationContentInput & { channelId: string },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    return true;
  } catch (error: unknown) {
    console.warn(`Failed to schedule ${failureLabel}:`, error);
    return false;
  }
}

/**
 * 年間レポートの完成通知を指定日時に予約する。
 *
 * 権限確認と同じ年の予約の置き換えは `scheduleAnnualReportSlot` と同じ。
 *
 * @param year レポート対象年
 * @param at 通知を出す日時
 * @returns 予約できた場合 true。権限なし・失敗時は false
 */
export async function scheduleAnnualReportNotification(year: number, at: Date): Promise<boolean> {
  return scheduleAnnualReportSlot(
    year,
    at,
    { title: '今年をふりかえりませんか？', body: `${year}年の年間レポートを作りました！` },
    'annual report notification',
  );
}

/**
 * 公開初日までに集計が終わらなかった人向けの「お久しぶりです！」通知を予約する。
 *
 * 完成通知と同じ枠に予約するため、集計が先に終われば完成通知の予約がこれを上書きする。
 * タップ時のデータも完成通知と同じ形にし、既存のタップ処理に乗せる。
 *
 * @param year レポート対象年
 * @param at 通知を出す日時(通常は12月20日9:00)
 * @returns 予約できた場合 true。権限なし・失敗時は false
 */
export async function scheduleAnnualReportReminder(year: number, at: Date): Promise<boolean> {
  return scheduleAnnualReportSlot(
    year,
    at,
    { title: 'お久しぶりです！', body: '今年の移動をふりかえりませんか？' },
    'annual report reminder',
  );
}

/**
 * 対象年の予約済みの年間レポート通知を取り消す。
 * 「すべてのデータを削除」で消したレポートの通知が、あとから届かないようにするために使う。
 * 失敗しても呼び出し元を止めない(通知が残るだけで、データの削除自体は済んでいるため)。
 */
export async function cancelAnnualReportNotification(year: number): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(annualReportNotificationId(year));
  } catch (error: unknown) {
    console.warn('Failed to cancel annual report notification:', error);
  }
}

/**
 * 通知データが年間レポート通知のものであれば対象年を返す。
 *
 * タップ時の遷移先判定に使う。別種の通知や year が整数でないデータは null。
 */
export function parseAnnualReportNotification(data: unknown): { year: number } | null {
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const record = data as Record<string, unknown>;
  if (record['screen'] !== ANNUAL_REPORT_NOTIFICATION_SCREEN) {
    return null;
  }
  const year = record['year'];
  return typeof year === 'number' && Number.isInteger(year) ? { year } : null;
}

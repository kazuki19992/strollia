import { db, withExclusiveTransaction, type ExclusiveTransaction } from '@/db/database';

import {
  ANNUAL_REPORT_PAYLOAD_VERSION,
  type AnnualReportPayloadV1,
  type AnnualReportProgress,
  type AnnualReportRecord,
} from './annualReportTypes';

/** `annual_reports` テーブルの生の行。 */
type AnnualReportRow = {
  year: number;
  payload_version: number;
  status: string;
  progress_json: string | null;
  payload_json: string | null;
  notification_scheduled_at: string | null;
};

/**
 * 対象年のレポートを読み込む。
 * JSONが壊れている・payload_versionが未知・statusに対して中身が欠けている場合は、表示側を壊さないようnullを返す
 * (Sentryへの記録は呼び出し側で行う)。
 */
export async function getAnnualReport(year: number): Promise<AnnualReportRecord | null> {
  const row = await db.getFirstAsync<AnnualReportRow>(
    `SELECT year, payload_version, status, progress_json, payload_json, notification_scheduled_at
     FROM annual_reports WHERE year = ?`,
    year,
  );
  if (!row || row.payload_version !== ANNUAL_REPORT_PAYLOAD_VERSION) {
    return null;
  }

  try {
    if (row.status === 'completed' && row.payload_json) {
      const payload = JSON.parse(row.payload_json) as AnnualReportPayloadV1;
      return { year: row.year, status: 'completed', payload, notificationScheduledAt: row.notification_scheduled_at };
    }
    if (row.status === 'in_progress' && row.progress_json) {
      const progress = JSON.parse(row.progress_json) as AnnualReportProgress;
      return { year: row.year, status: 'in_progress', progress, notificationScheduledAt: row.notification_scheduled_at };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * 書き込みの直前に、まだ書いてよいかを返す関数。
 * 書き込みロックを取ったトランザクションの中で呼ぶため、ここで true を返した書き込みは、
 * 別接続の「すべてのデータを削除」と順序が入れ替わらない。
 */
export type AnnualReportWriteGuard = () => boolean;

/** 確認を省略したときの既定値。常に書く。 */
const ALWAYS_WRITABLE: AnnualReportWriteGuard = () => true;

/**
 * `annual_reports` への書き込みを、排他トランザクションの中で確認してから行う。
 *
 * 「すべてのデータを削除」は別接続の排他トランザクションで動くため、メイン接続から書くと、
 * ロック待ちの文が削除の確定後に実行され、削除前のデータから行を作り直してしまう。
 * ロックを取ってから `canWrite` を確かめることで、削除より先にロックを取った書き込みは削除で消え、
 * 削除の後にロックを取った書き込みは確認で止まる。
 * @returns 書き込んだら true、確認で止めたら false。
 */
async function writeIfAllowed(canWrite: AnnualReportWriteGuard, write: (txn: ExclusiveTransaction) => Promise<unknown>): Promise<boolean> {
  let written = false;
  await withExclusiveTransaction(async (txn) => {
    if (!canWrite()) return;
    await write(txn);
    written = true;
  });
  return written;
}

/**
 * 集計途中の進捗を `in_progress` としてUPSERTする。
 * 完成済みの行は上書きしない(古い進捗を持つ処理が遅れて保存しても、完成したレポートを消さないため。spec §7.2)。
 * 開発用フラグ時の作り直しは、先に行を削除してから保存するためこの条件に掛からない。
 * @param canWrite ロック取得後に呼ぶ書き込み可否の確認。false なら何も書かない。
 * @returns 書き込んだら true。
 */
export async function saveAnnualReportProgress(
  year: number,
  progress: AnnualReportProgress,
  canWrite: AnnualReportWriteGuard = ALWAYS_WRITABLE,
): Promise<boolean> {
  const now = new Date().toISOString();
  return writeIfAllowed(canWrite, (txn) =>
    txn.runAsync(
      `INSERT INTO annual_reports (year, payload_version, status, progress_json, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?)
       ON CONFLICT(year) DO UPDATE SET
         payload_version = excluded.payload_version,
         status = excluded.status,
         progress_json = excluded.progress_json,
         payload_json = NULL,
         updated_at = excluded.updated_at
       WHERE annual_reports.status <> 'completed'`,
      year,
      ANNUAL_REPORT_PAYLOAD_VERSION,
      'in_progress',
      JSON.stringify(progress),
      now,
      now,
    ),
  );
}

/**
 * レポートを完成として保存する。途中経過は不要になるためprogress_jsonはNULLにする。
 * @param canWrite ロック取得後に呼ぶ書き込み可否の確認。false なら何も書かない。
 * @returns 書き込んだら true。
 */
export async function completeAnnualReport(
  year: number,
  payload: AnnualReportPayloadV1,
  canWrite: AnnualReportWriteGuard = ALWAYS_WRITABLE,
): Promise<boolean> {
  const now = new Date().toISOString();
  return writeIfAllowed(canWrite, (txn) =>
    txn.runAsync(
      `INSERT INTO annual_reports (year, payload_version, status, progress_json, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?)
       ON CONFLICT(year) DO UPDATE SET
         payload_version = excluded.payload_version,
         status = excluded.status,
         progress_json = NULL,
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`,
      year,
      ANNUAL_REPORT_PAYLOAD_VERSION,
      'completed',
      JSON.stringify(payload),
      now,
      now,
    ),
  );
}

/**
 * 通知を予約した日時を記録する(重複予約を防ぐ)。
 * @param canWrite ロック取得後に呼ぶ書き込み可否の確認。false なら何も書かない。
 * @returns 書き込んだら true。
 */
export async function markAnnualReportNotificationScheduled(
  year: number,
  scheduledAt: string,
  canWrite: AnnualReportWriteGuard = ALWAYS_WRITABLE,
): Promise<boolean> {
  return writeIfAllowed(canWrite, (txn) =>
    txn.runAsync(
      `UPDATE annual_reports SET notification_scheduled_at = ?, updated_at = ? WHERE year = ?`,
      scheduledAt,
      new Date().toISOString(),
      year,
    ),
  );
}

/** 対象年の行を削除する。開発用フラグ有効時の作り直し(保存データなしからの再集計)に使う。 */
export async function deleteAnnualReport(year: number): Promise<void> {
  await db.runAsync('DELETE FROM annual_reports WHERE year = ?', year);
}

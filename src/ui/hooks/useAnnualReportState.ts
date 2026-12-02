import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { reportInvestigatedError } from '@/config/sentry';
import { developmentFlags } from '@/config/developmentFlags';
import { createInitialProgress, normalizeAnnualReportProgress, runAnnualReportStep } from '@/features/annualReport/annualReportAggregator';
import {
  cancelAnnualReportNotification,
  scheduleAnnualReportNotification,
  scheduleAnnualReportReminder,
} from '@/features/annualReport/annualReportNotificationService';
import {
  daysUntilPublishEnd,
  isPublishPeriod,
  MIN_ACTIVE_DAYS,
  resolveAggregationWindow,
  resolveNotificationTime,
  resolveReminderSchedule,
  type AnnualReportWindow,
} from '@/features/annualReport/annualReportPeriod';
import { getDailyDistanceRows } from '@/features/annualReport/annualReportQueries';
import {
  completeAnnualReport,
  deleteAnnualReport,
  getAnnualReport,
  markAnnualReportNotificationScheduled,
  saveAnnualReportProgress,
} from '@/features/annualReport/annualReportRepository';
import type { AnnualReportPayloadV1, AnnualReportProgress } from '@/features/annualReport/annualReportTypes';
import { resolveAppStateStatus } from '@/ui/appStateStatus';

/** Sentry の `investigation_area` タグに入れる値。 */
const SENTRY_AREA = 'annual_report';

/** 年間レポートの表示状態と、画面の開閉を伝える操作。 */
export type AnnualReportState = {
  /** 公開期間中かつ集計完了のときだけ非null。地図のふりかえりボタンとストーリー画面が使う。 */
  availableReport: AnnualReportPayloadV1 | null;
  /** 公開終了までの残り日数(終了日当日は1)。availableReport が null で集計中でもないときは null。 */
  daysLeft: number | null;
  /**
   * 公開期間中だが、その年のレポートがまだ完成していない(集計中)か。
   * 地図のふりかえりボタンを出したまま、押したときにストーリーではなく「集計中」ダイアログを出すために使う。
   * 記録日数不足でレポートを作らない年と分かった場合・集計が失敗してそのセッションでは再試行しない場合・公開期間外・完成後は false。
   */
  isAggregating: boolean;
  /**
   * 起動後の最初の評価(保存済みレポートの読み込み)が終わったか。
   * 通知タップのコールドスタート処理を、availableReport が確定するまで待たせるために使う。
   */
  hasEvaluated: boolean;
  /** レポート画面を開いたときに呼ぶ。開発用フラグ時だけ保存データを削除する(表示中のデータは保持)。 */
  onReportOpened: () => void;
  /** レポート画面を閉じたときに呼ぶ。開発用フラグ時だけ保存データを削除し、集計を最初からやり直す。 */
  onReportClosed: () => void;
  /**
   * 通知タップで開こうとした年のレポートがまだ表示できないときに呼ぶ。年を覚えておき、表示できるようになったら `onDeferredOpen` を呼ぶ。
   * - 本番: 背面から通知タップで戻ると、前面復帰の評価(非同期)より先にタップが届き、表示状態がまだ古いことがある(spec §8)。
   *   そのため次の評価が終わるまでだけ待ち、その評価で表示できれば開く。集計中なら「集計中」ダイアログを出せるよう `onDeferredOpen` を呼ぶ。
   *   どちらの場合も年は忘れる(待ち続けない。完成しても自動では開かない)。
   *   評価が走っていなければ、その場で評価し直す。
   * - 開発用フラグ時: 起動時の削除で作り直し中でも通知タップから開く流れを確認できるよう、作り直しが終わるまで待つ(spec §10.1)。
   */
  deferNotificationOpen: (year: number) => void;
  /**
   * 「すべてのデータを削除」の削除トランザクションを始める直前に呼ぶ。実行中の集計・評価の結果を捨て、
   * 削除が終わるまで集計を始めない。
   * 削除は別接続の排他トランザクションで書き込みロックを持つため、その間も集計は削除前のスナップショットで計算を続け、
   * 保存はロック待ちのあと削除の後に実行されてしまう。削除の開始前に止めることで、削除したデータからの再保存を防ぐ。
   */
  invalidateForDataDeletion: () => void;
  /**
   * 「すべてのデータを削除」が成功したあとに呼ぶ。表示中のレポートを消し、予約済みの通知を取り消し、
   * 削除中に読まれた評価の結果も捨てる(削除したレポートを表示・共有させないため)。以後の前面復帰で集計を再開できる。
   */
  resetAfterDataDeletion: () => void;
  /** 「すべてのデータを削除」が失敗したときに呼ぶ。データは残っているため、表示はそのままにして集計を再開する。 */
  onDataDeletionFailed: () => void;
};

/** `useAnnualReportState` の引数。 */
export type UseAnnualReportStateArgs = {
  /** アプリの起動初期化が終わったか。終わるまで集計を始めない(起動直後の処理と競合させないため)。 */
  isReady: boolean;
  /** 現在時刻を返す関数。テストで日付を差し替えるために注入できる。 */
  now?: () => Date;
  /** 開発用フラグ(期間外でも動作させる)。省略時は `developmentFlags.annualReportAlwaysAvailable`。 */
  alwaysAvailable?: boolean;
  /**
   * `deferNotificationOpen` で待たせた年のレポートが表示できるようになったとき、または(本番で)まだ集計中と分かったときに呼ぶ。
   * 呼び出し側は、表示できればレポートを、集計中なら「集計中」ダイアログを出す。
   */
  onDeferredOpen?: () => void;
};

/** 0時を過ぎてから評価し直すまでの余裕(ミリ秒)。 */
const MIDNIGHT_EVALUATION_DELAY_MS = 1000;

/** 表示用の状態。レポート・残り日数・集計中かを常に組で更新するため1つにまとめる。 */
type DisplayState = { report: AnnualReportPayloadV1 | null; daysLeft: number | null; aggregating: boolean };

/** 何も表示しない状態。 */
const EMPTY_DISPLAY: DisplayState = { report: null, daysLeft: null, aggregating: false };

/** Sentry への記録自体が失敗しても呼び出し元を巻き込まない(未処理の Promise 拒否にしない)。 */
function reportSafely(error: unknown, context: Record<string, unknown>): void {
  try {
    reportInvestigatedError(error, { area: SENTRY_AREA, context });
  } catch (reportError: unknown) {
    console.warn('Failed to report annual report error:', reportError);
  }
}

/**
 * 公開初日(12/20 9:00)向けの「お久しぶりです！」通知を、条件を満たすときだけ予約する。
 *
 * 集計が公開初日に間に合わない人にも通知を届けるため、完成通知と同じ枠へ先に予約しておく。
 * 集計が先に終われば完成通知の予約が同じ枠を上書きする。
 * 次のいずれかなら予約しない: 開発用フラグ時・12/20 9:00 以降・12/15までの記録日数が `MIN_ACTIVE_DAYS` 未満(レポートが作られない)・
 * 完成済みまたは完成通知を予約済み(完成通知を上書きしないため)。
 * 記録日数の確認を先に行うのは、多くの起動で済む軽い判定から始め、レポートの行を読む回数を減らすため。
 */
async function scheduleReminderIfNeeded(now: Date, alwaysAvailable: boolean): Promise<void> {
  if (alwaysAvailable) return;
  const schedule = resolveReminderSchedule(now);
  if (!schedule) return;
  // レポートと同じく12/15までの記録で数える(12/16以降の記録だけで7日に届く人にはレポートが作られない)
  const rows = await getDailyDistanceRows(schedule.activeDaysFrom, schedule.activeDaysTo);
  if (rows.length < MIN_ACTIVE_DAYS) return;
  const record = await getAnnualReport(schedule.year);
  if (record?.status === 'completed' || record?.notificationScheduledAt) return;
  await scheduleAnnualReportReminder(schedule.year, schedule.at);
}

/** UI が空いたときに呼ぶコールバックを予約し、取り消し関数を返す。 */
function scheduleWhenIdle(callback: () => void): () => void {
  // RN 0.88 では InteractionManager が削除されたため、推奨される requestIdleCallback を使う
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback(() => callback());
    return () => cancelIdleCallback(handle);
  }
  const timer = setTimeout(callback, 0);
  return () => clearTimeout(timer);
}

/**
 * 年間レポートの集計をアプリ前面で少しずつ進め、表示できるレポートを返すフック。
 *
 * - 起動初期化の完了時・前面復帰時・前面のまま0時を過ぎたときに評価し直す。集計期間外なら何もせず、表示も消す(1/16 以降の復帰など)。
 * - 未完了なら、UI が空いたときに1ステップ(半月分)ずつ集計し、ステップごとに進捗を保存する。
 *   ステップの間で UI へ制御を返し、背面へ回ったら次を予約しない(GPS のバックグラウンド処理には関与しない)。
 * - ステップは常に1つずつしか実行しない。前面復帰が重なっても二重に走らせず、
 *   読み込み中にループが進んだ評価の古い記録で、完成済みの行を上書きしない(spec §7.2)。
 * - 例外は Sentry へ記録し、そのセッション中は再試行しない。記録日数不足の年も、そのセッション中は再集計しない。
 * - 起動初期化の完了後に1回だけ、公開初日に間に合わない人向けの「お久しぶりです！」通知を予約する(完成通知と同じ枠)。
 * - 開発用フラグ時は、起動ごとに1回と、画面の開閉時に保存データを削除して作り直す(spec §10.1)。
 *   通知の予約は起動ごとに1回だけにする(閉じるたびに通知が届くのを避けるため)。
 */
export function useAnnualReportState({
  isReady,
  now = () => new Date(),
  alwaysAvailable = developmentFlags.annualReportAlwaysAvailable,
  onDeferredOpen,
}: UseAnnualReportStateArgs): AnnualReportState {
  const [display, setDisplay] = useState<DisplayState>(EMPTY_DISPLAY);
  const [hasEvaluated, setHasEvaluated] = useState(false);

  /** 最新の引数をコールバックから参照するための ref。 */
  const nowRef = useRef(now);
  const alwaysAvailableRef = useRef(alwaysAvailable);
  const onDeferredOpenRef = useRef(onDeferredOpen);
  /** 現在の AppState。背面中は次のステップを予約しない判定に使う。 */
  const appStateRef = useRef<AppStateStatus>(resolveAppStateStatus(AppState.currentState));
  /** 集計ループ(予約〜実行〜保存)が進行中か。二重起動を防ぐ。 */
  const loopActiveRef = useRef(false);
  /**
   * ループの開始・終了ごとに増える世代番号。
   * 評価の読み込み中にループが動いていた・世代が変わった場合、その評価が読んだ記録は古い可能性があるため、
   * そこからループを始めない(古い進捗の保存で完成済みの行を消さないため)。
   */
  const loopGenerationRef = useRef(0);
  /** 予約中のステップの取り消し関数。 */
  const cancelScheduledRef = useRef<(() => void) | null>(null);
  /** ステップで例外が出たか。出たらこのセッション中は再試行しない。 */
  const failedRef = useRef(false);
  /** 記録日数不足と判定された対象年。前面復帰のたびに最終ステップを繰り返さないよう覚えておく。 */
  const insufficientYearRef = useRef<number | null>(null);
  /** 開発用フラグ時の、起動ごと1回の作り直し削除を済ませたか。 */
  const launchResetDoneRef = useRef(false);
  /** この起動中に通知の予約を試みたか(起動ごとに1回だけ予約するため)。 */
  const notificationAttemptedRef = useRef(false);
  /**
   * この起動中の「お久しぶりです！」通知の予約処理。起動ごとに1回だけ始める。
   * 完成通知の予約はこれを待ってから行い、あとから「お久しぶりです！」が完成通知を上書きしないようにする。
   */
  const reminderPromiseRef = useRef<Promise<void> | null>(null);
  /** 進行中のループに、最初からのやり直しを求めているか(開発用フラグ時の閉じる操作)。 */
  const restartRequestedRef = useRef(false);
  /**
   * 通知タップで開くのを待っている年と、待ち始めた時点で終わっていた評価の回数。
   * 本番では、この回数より後に終わった評価で判定して必ず忘れる(待ちを1回の評価に限るため)。
   */
  const pendingOpenRef = useRef<{ year: number; settledCountAtDefer: number } | null>(null);
  /** 実行中の評価の数。通知タップを待たせるとき、評価が走っていなければ評価し直すために使う。 */
  const evaluationsInFlightRef = useRef(0);
  /** 終わった評価の回数(state)。本番で待たせた通知タップを、次の評価の完了時に判定するために使う。 */
  const [settledEvaluationCount, setSettledEvaluationCount] = useState(0);
  /** `settledEvaluationCount` の最新値。待ち始めの時点の回数を、レンダーを待たずに記録するために使う。 */
  const settledEvaluationCountRef = useRef(0);
  /** 「すべてのデータを削除」の実行中か。実行中は集計ループを始めない(保存が削除の後に回り込むため)。 */
  const dataDeletionInProgressRef = useRef(false);
  /**
   * データ削除の世代番号。`invalidateForDataDeletion` と `resetAfterDataDeletion` で増える。
   * ステップ・評価は開始時の値を覚え、途中で変わっていたら結果を保存・表示せずに終わる。
   */
  const dataEpochRef = useRef(0);
  /** アンマウント後に state を更新しないためのフラグ。 */
  const mountedRef = useRef(true);
  /** 最新の runStep。予約したステップから、宣言順に依存せず呼び出すために ref で持つ。 */
  const runStepRef = useRef<(window: AnnualReportWindow, progress: AnnualReportProgress) => Promise<void>>(() => Promise.resolve());

  useEffect(() => {
    nowRef.current = now;
    alwaysAvailableRef.current = alwaysAvailable;
    onDeferredOpenRef.current = onDeferredOpen;
  });

  /** 集計ループを閉じる。世代番号を進め、読み込み中だった評価が古い進捗で再開しないようにする。 */
  const endLoop = useCallback(() => {
    loopActiveRef.current = false;
    loopGenerationRef.current += 1;
  }, []);

  /** 完成レポートを、公開期間中なら表示状態へ反映する。 */
  const applyCompletedReport = useCallback((window: AnnualReportWindow, payload: AnnualReportPayloadV1) => {
    if (!mountedRef.current) return;
    const current = nowRef.current();
    if (isPublishPeriod(current, window.year, alwaysAvailableRef.current)) {
      setDisplay({ report: payload, daysLeft: daysUntilPublishEnd(current, window.publishEnd), aggregating: false });
    } else {
      setDisplay(EMPTY_DISPLAY);
    }
  }, []);

  /**
   * 完了時の通知を、起動ごとに1回だけ予約する。
   * 本番では、行に予約日時が記録済みなら予約し直さない(同じ年の通知を二度届けないため。spec §7.2)。
   * 同じ起動中の「お久しぶりです！」の予約処理が終わってから予約する(同じ枠を完成通知で最後に上書きするため)。
   * 開発用フラグ時は起動ごとに行を削除して作り直すため、この記録は見ない。
   * `canWrite` は予約日時を記録するトランザクションの中で呼び、データ削除後の記録を止める。
   */
  const scheduleNotificationOnce = useCallback(async (window: AnnualReportWindow, canWrite: () => boolean) => {
    if (notificationAttemptedRef.current) return;
    const at = resolveNotificationTime(nowRef.current(), window.year, alwaysAvailableRef.current);
    notificationAttemptedRef.current = true;
    // 同じ枠への「お久しぶりです！」の予約が後から終わって完成通知を上書きしないよう、その完了を待つ(失敗は握りつぶし済み)
    await reminderPromiseRef.current;
    if (!alwaysAvailableRef.current) {
      const record = await getAnnualReport(window.year);
      if (record?.notificationScheduledAt) return;
    }
    const scheduled = await scheduleAnnualReportNotification(window.year, at);
    if (scheduled) {
      await markAnnualReportNotificationScheduled(window.year, at.toISOString(), canWrite);
    }
  }, []);

  /**
   * 集計ループの次のステップを予約する。背面中や失敗後は予約せずループを終える。
   * 予約したステップは、実行時点で背面に回っていれば何もせず終わる(前面復帰時の評価で再開する)。
   */
  const scheduleStep = useCallback(
    (window: AnnualReportWindow, progress: AnnualReportProgress) => {
      if (!mountedRef.current || failedRef.current || appStateRef.current !== 'active') {
        endLoop();
        return;
      }

      cancelScheduledRef.current = scheduleWhenIdle(() => {
        cancelScheduledRef.current = null;
        if (!mountedRef.current || appStateRef.current !== 'active') {
          endLoop();
          return;
        }
        runStepRef.current(window, progress).catch(() => undefined);
      });
    },
    [endLoop],
  );

  /** 1ステップを実行して結果を保存し、必要なら次を予約する。 */
  async function runStep(window: AnnualReportWindow, progress: AnnualReportProgress): Promise<void> {
    const epoch = dataEpochRef.current;
    /** 実行中にデータ削除があったか。あればループは削除時に閉じているため、状態に触れずに終わる。 */
    const isStale = () => epoch !== dataEpochRef.current;
    /**
     * 書き込みロックを取ったトランザクションの中で呼ぶ確認。削除の無効化(`invalidateForDataDeletion`)は
     * 削除トランザクションの開始前に世代を進めるため、削除の後にロックを取った書き込みはここで止まる。
     */
    const canWrite = () => !isStale();
    try {
      const result = await runAnnualReportStep(window, progress, alwaysAvailableRef.current);
      if (isStale()) return;

      if (restartRequestedRef.current) {
        // 開発用フラグ時に閉じる操作でやり直しを求められた。実行中だった結果は捨てて最初から進める
        restartRequestedRef.current = false;
        scheduleStep(window, createInitialProgress());
        return;
      }

      if (result.kind === 'progressed') {
        await saveAnnualReportProgress(window.year, result.progress, canWrite);
        if (isStale()) return;
        scheduleStep(window, result.progress);
        return;
      }

      if (result.kind === 'completed') {
        await completeAnnualReport(window.year, result.payload, canWrite);
        if (isStale()) return;
        applyCompletedReport(window, result.payload);
        await scheduleNotificationOnce(window, canWrite);
        if (isStale()) return;
      } else {
        // 記録が少ない年はレポートを作らないため何も保存しない。前面復帰のたびに判定し直さないよう覚えておく
        insufficientYearRef.current = window.year;
        // 完成しないことが確定したため、集計中の表示(ボタン・残り日数)をやめる
        if (mountedRef.current) setDisplay(EMPTY_DISPLAY);
      }

      if (restartRequestedRef.current) {
        // 完了処理の途中で閉じる操作があった場合も、取りこぼさずに最初からやり直す
        restartRequestedRef.current = false;
        scheduleStep(window, createInitialProgress());
        return;
      }
      // 保存まで終えてからループを閉じる。途中で前面復帰の評価が走っても二重に集計させないため
      endLoop();
    } catch (error: unknown) {
      if (isStale()) return;
      failedRef.current = true;
      endLoop();
      // そのセッションでは再試行しないため、待つだけの「集計中」表示をやめる(ボタンも消え、次回起動で再試行する)。
      // 開発用フラグ時の作り直し中に表示している直前のレポートはそのまま残す
      if (mountedRef.current) setDisplay((previous) => (previous.aggregating ? EMPTY_DISPLAY : previous));
      // 保存済みの進捗が壊れていた場合も、集計で実際に使った位置(最初から)を記録する
      const attempted = normalizeAnnualReportProgress(progress);
      reportSafely(error, { year: window.year, nextMonth: attempted.nextMonth, nextHalf: attempted.nextHalf ?? 1 });
    }
  }

  useEffect(() => {
    runStepRef.current = runStep;
  });

  /** 集計ループが止まっていれば、指定の進捗から開始する。 */
  const startLoop = useCallback(
    (window: AnnualReportWindow, progress: AnnualReportProgress) => {
      if (loopActiveRef.current || failedRef.current || dataDeletionInProgressRef.current || insufficientYearRef.current === window.year) {
        return;
      }
      loopActiveRef.current = true;
      loopGenerationRef.current += 1;
      scheduleStep(window, progress);
    },
    [scheduleStep],
  );

  /** 現在時刻で対象年を決め直し、保存済みレポートの表示か集計の開始を行う。 */
  const evaluate = useCallback(async () => {
    const epoch = dataEpochRef.current;
    const window = resolveAggregationWindow(nowRef.current(), alwaysAvailableRef.current);
    if (!window) {
      if (mountedRef.current) setDisplay(EMPTY_DISPLAY);
      return;
    }

    if (alwaysAvailableRef.current && !launchResetDoneRef.current) {
      // 起動ごとに保存データなしから集計し直す流れを通すため、最初の評価で1回だけ削除する
      launchResetDoneRef.current = true;
      await deleteAnnualReport(window.year);
    }

    // 読み込み開始時点のループの状態。読み込み中にループが動いていれば、読んだ記録は古い可能性がある
    const loopWasActive = loopActiveRef.current;
    const generationAtRead = loopGenerationRef.current;
    const record = await getAnnualReport(window.year);
    // 読み込み中にデータが削除された場合、読んだ記録は削除前のものなので使わない
    if (epoch !== dataEpochRef.current) return;
    if (record?.status === 'completed') {
      applyCompletedReport(window, record.payload);
      return;
    }

    // 未完了のときは、開発用フラグ時の作り直し中に限り、同じ年のメモリ上のレポートを公開期間中なら表示し続ける。
    // 本番で行が無い・未完了なら、レポートは表示せず、公開期間中なら「集計中」にする(削除済みのレポートを見せ続けないため)。
    // 記録日数不足と分かっている年は完成しないため、集計中にもしない。
    // 集計が失敗したセッションも再試行しない(完成しない)ため、集計中にしない
    if (mountedRef.current) {
      const current = nowRef.current();
      const keepPrevious = alwaysAvailableRef.current;
      const inPublishPeriod = isPublishPeriod(current, window.year, alwaysAvailableRef.current);
      const aggregating = inPublishPeriod && insufficientYearRef.current !== window.year && !failedRef.current;
      setDisplay((previous) => {
        if (keepPrevious && previous.report && previous.report.year === window.year && isPublishPeriod(current, window.year, true)) {
          return { report: previous.report, daysLeft: daysUntilPublishEnd(current, window.publishEnd), aggregating: false };
        }
        return aggregating ? { report: null, daysLeft: daysUntilPublishEnd(current, window.publishEnd), aggregating: true } : EMPTY_DISPLAY;
      });
    }

    if (loopWasActive || generationAtRead !== loopGenerationRef.current) {
      // 進行中・直前に終わったループが最新の状態を持っている。古い進捗から始めて完成済みの行を上書きしない
      return;
    }
    startLoop(window, record?.progress ?? createInitialProgress());
  }, [applyCompletedReport, startLoop]);

  /** 評価を実行し、例外は Sentry へ記録する(読み込み失敗でアプリを止めない)。 */
  const runEvaluate = useCallback(() => {
    evaluationsInFlightRef.current += 1;
    evaluate()
      .catch((error: unknown) => {
        reportSafely(error, { stage: 'evaluate' });
      })
      .finally(() => {
        evaluationsInFlightRef.current -= 1;
        settledEvaluationCountRef.current += 1;
        if (!mountedRef.current) return;
        setHasEvaluated(true);
        setSettledEvaluationCount(settledEvaluationCountRef.current);
      });
  }, [evaluate]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelScheduledRef.current?.();
      cancelScheduledRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isReady) return;
    if (reminderPromiseRef.current === null) {
      // 起動初期化の完了後に1回だけ予約する。例外は記録してアプリを止めない
      reminderPromiseRef.current = scheduleReminderIfNeeded(nowRef.current(), alwaysAvailableRef.current).catch((error: unknown) => {
        reportSafely(error, { stage: 'reminder' });
      });
    }
    runEvaluate();
  }, [isReady, runEvaluate]);

  /**
   * 前面復帰で評価し直し、前面にいる間は次の0時(端末ローカル)にも評価し直す。
   * 前面のまま日付をまたぐと、公開開始(12/20)・終了(1/16)や残り日数が変わるため(前面復帰だけでは拾えない)。
   * 背面中とアンマウント後は予約しない。
   */
  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;
    const clearMidnightTimer = () => {
      if (midnightTimer !== null) clearTimeout(midnightTimer);
      midnightTimer = null;
    };
    const scheduleMidnightEvaluation = () => {
      clearMidnightTimer();
      if (!isReady || appStateRef.current !== 'active') return;
      const current = nowRef.current();
      const nextMidnight = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
      // タイマーが少し早く発火しても前日のまま評価しないよう、0時から少し遅らせる
      const delay = Math.max(nextMidnight.getTime() - current.getTime(), 0) + MIDNIGHT_EVALUATION_DELAY_MS;
      midnightTimer = setTimeout(() => {
        midnightTimer = null;
        runEvaluate();
        scheduleMidnightEvaluation();
      }, delay);
    };

    scheduleMidnightEvaluation();
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      appStateRef.current = state;
      if (state === 'active' && isReady) {
        runEvaluate();
      }
      scheduleMidnightEvaluation();
    });
    return () => {
      clearMidnightTimer();
      subscription.remove();
    };
  }, [isReady, runEvaluate]);

  /**
   * 待たせていた通知タップの年を判定する。
   * 開発用フラグ時は表示できるようになった時点で開く。本番では待ち始めより後の評価が終わった時点でだけ判定し、
   * 表示できれば開き、集計中なら「集計中」ダイアログ用に呼び、どちらでもなければ忘れる(評価の途中の表示更新では判定しない)。
   */
  useEffect(() => {
    const pending = pendingOpenRef.current;
    if (pending === null) return;
    const isAvailable = display.report?.year === pending.year;
    if (!alwaysAvailableRef.current && settledEvaluationCount <= pending.settledCountAtDefer) return;
    if (alwaysAvailableRef.current && !isAvailable) return;
    pendingOpenRef.current = null;
    // 本番で集計中なら、レポートの代わりに「集計中」ダイアログを出せるよう呼ぶ(呼び出し側の openAnnualReport が出し分ける)。
    // お久しぶり通知は集計が終わっていない人に届くため、タップしても何も起きないと何が起きているか分からない
    if (isAvailable || (!alwaysAvailableRef.current && display.aggregating)) onDeferredOpenRef.current?.();
  }, [display.report, display.aggregating, settledEvaluationCount]);

  const onReportOpened = useCallback(() => {
    if (!alwaysAvailableRef.current) return;
    const window = resolveAggregationWindow(nowRef.current(), true);
    if (!window) return;
    // 表示中のストーリーはメモリ上のデータで再生するため、availableReport は変えない
    deleteAnnualReport(window.year).catch((error: unknown) => {
      reportSafely(error, { stage: 'debugDeleteOnOpen' });
    });
  }, []);

  const onReportClosed = useCallback(() => {
    if (!alwaysAvailableRef.current) return;
    const window = resolveAggregationWindow(nowRef.current(), true);
    if (!window) return;
    deleteAnnualReport(window.year)
      .then(() => {
        if (loopActiveRef.current) {
          // 実行中のステップを待ってから最初に戻す(ステップを同時に走らせないため)
          restartRequestedRef.current = true;
          return;
        }
        // 作り直しが終わるまでは直前の availableReport を表示し続ける
        startLoop(window, createInitialProgress());
      })
      .catch((error: unknown) => {
        reportSafely(error, { stage: 'debugDeleteOnClose' });
      });
  }, [startLoop]);

  const deferNotificationOpen = useCallback(
    (year: number) => {
      pendingOpenRef.current = { year, settledCountAtDefer: settledEvaluationCountRef.current };
      // 本番で評価が走っていなければ、待ちが次の評価で必ず終わるようにその場で評価し直す
      if (!alwaysAvailableRef.current && evaluationsInFlightRef.current === 0 && isReady) {
        runEvaluate();
      }
    },
    [isReady, runEvaluate],
  );

  /** 実行中のステップ・評価の結果を捨て、ループを閉じて予約済みのステップも取り消す。 */
  const discardInFlightWork = useCallback(() => {
    dataEpochRef.current += 1;
    cancelScheduledRef.current?.();
    cancelScheduledRef.current = null;
    endLoop();
    restartRequestedRef.current = false;
  }, [endLoop]);

  const invalidateForDataDeletion = useCallback(() => {
    dataDeletionInProgressRef.current = true;
    discardInFlightWork();
  }, [discardInFlightWork]);

  const onDataDeletionFailed = useCallback(() => {
    dataDeletionInProgressRef.current = false;
    // 無効化で止めた集計を、保存済みの進捗から再開する
    if (isReady) runEvaluate();
  }, [isReady, runEvaluate]);

  const resetAfterDataDeletion = useCallback(() => {
    dataDeletionInProgressRef.current = false;
    // 削除中に始まった評価が削除前の記録を読んでいる可能性があるため、ここでも結果を捨てる
    discardInFlightWork();
    // 記録が消えたため、記録日数不足・失敗の判定もやり直せるようにする
    insufficientYearRef.current = null;
    failedRef.current = false;
    pendingOpenRef.current = null;
    if (mountedRef.current) setDisplay(EMPTY_DISPLAY);

    // 集計中の年の通知に加え、1年中いつでも今年の12/20へ予約しうる「お久しぶりです！」も取り消す。
    // 集計期間外(例: 11月)や1月(集計中の年は前の年)の削除で、記録のない人に通知が残らないようにするため
    const now = nowRef.current();
    const window = resolveAggregationWindow(now, alwaysAvailableRef.current);
    const years = new Set([now.getFullYear(), ...(window ? [window.year] : [])]);
    // 起動時の「お久しぶりです！」の予約がまだ途中だと、先に取り消してもあとから予約が残ってしまう。
    // 予約処理は起動ごとに1回だけなので、それが終わる(失敗は握りつぶし済み)のを待ってから取り消す
    const reminderPromise = reminderPromiseRef.current ?? Promise.resolve();
    reminderPromise.then(() => {
      for (const year of years) {
        cancelAnnualReportNotification(year).catch(() => undefined);
      }
    });
  }, [discardInFlightWork]);

  return {
    availableReport: display.report,
    daysLeft: display.daysLeft,
    isAggregating: display.aggregating,
    hasEvaluated,
    onReportOpened,
    onReportClosed,
    deferNotificationOpen,
    invalidateForDataDeletion,
    resetAfterDataDeletion,
    onDataDeletionFailed,
  };
}

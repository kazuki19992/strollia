import { AutoStartStatus } from './appTypes';

/**
 * 自動記録状態を設定画面向けの説明文へ変換する。
 *
 * @param status - 自動GPS記録の現在状態。
 * @returns 設定画面に表示する日本語の補足文。
 */
export function getAutoRecordNote(status: AutoStartStatus): string {
  switch (status) {
    case 'checking':
      return '自動記録の状態を確認しています。';
    case 'recording':
      return 'GPSログをバックグラウンドで自動保存しています。';
    case 'needsPermission':
      return '位置情報権限を許可すると自動で記録を開始します。';
    case 'failed':
      return '自動記録を開始できませんでした。記録を始めるには手動で再試行してください。';
  }
}

/** 不具合レポート送信設定の永続化キー。 */
export const CRASH_REPORTING_SETTING_KEY = 'crashReportingEnabled';

/** 不具合レポートトグルのラベル(設定画面・チュートリアル共通)。 */
export const CRASH_REPORTING_TOGGLE_LABEL = '不具合レポートを送る';

/** 滞在場所の設定画面へ進む設定行の見出し。 */
export const STAY_PLACES_SETTING_LABEL = '滞在場所';

/** 滞在場所の設定行に表示する説明文。 */
export const STAY_PLACES_SETTING_DESCRIPTION =
  '登録した場所の周辺ではGPSの揺れを抑え、共有するルートから指定した範囲を隠せます。無料版では最初に登録した1か所を使えます。';

/** 滞在場所のマップ表示設定をSQLiteへ保存するキー。 */
export const SHOW_STAY_PLACES_ON_MAP_SETTING_KEY = 'showStayPlacesOnMap';

/** 設定画面とマップ表示設定で共通利用する滞在場所表示ラベル。 */
export const SHOW_STAY_PLACES_ON_MAP_LABEL = 'マップ上に滞在場所を表示';

/** 滞在場所表示設定の説明文。 */
export const SHOW_STAY_PLACES_ON_MAP_DESCRIPTION = '滞在場所のアイコンをマップ上に表示します';

/**
 * 地図の背後で写真ライブラリの差分走査が動いていることを知らせる文言。
 *
 * 保存済みの写真はすでに表示されているため、「読み込み中」ではなく「確認中」であることが
 * 伝わる言い回しにする(設計書 §4.2)。
 */
export const PHOTO_LIBRARY_SCANNING_MESSAGE = '写真ライブラリの新しい写真を確認しています...';

/** 写真ライブラリの全件再読み込み中に出すブロッキングダイアログの見出し。改行してよい位置で区切った文節の配列。 */
export const PHOTO_LIBRARY_SYNC_DIALOG_TITLE = ['写真ライブラリを', '読み込んでいます...'] as const;

/**
 * 全件再読み込みダイアログの説明文。
 *
 * 走査中に地図を操作されると競合で1.6倍遅くなる(設計書 §2.1)。操作を止めていることが
 * 不親切に見えないよう、待つ理由が伝わる文にする。
 */
export const PHOTO_LIBRARY_SYNC_DIALOG_DESCRIPTION = 'すべての写真を確認しています。読み込みが終わるまで、そのままお待ちください。';

/** 全件再読み込みに失敗したときのタイトル。 */
export const PHOTO_LIBRARY_SYNC_FAILURE_TITLE = '写真ライブラリを読み込めませんでした';

/** 全件再読み込みに失敗したときの既定メッセージ。 */
export const PHOTO_LIBRARY_SYNC_FAILURE_MESSAGE = '時間をおいて、もう一度お試しください。';

/**
 * 走査の進捗を「N件中M件」の文言にする。
 *
 * @param progress - 総数と処理済み件数。
 * @returns 進捗を表す日本語の文言。
 */
export function formatPhotoLibrarySyncProgress(progress: { totalAssetCount: number; processedAssetCount: number }): string {
  return `${progress.totalAssetCount}件中${progress.processedAssetCount}件`;
}

/** 写真ライブラリを全件読み込み直す操作のラベル。設定画面と削除済み写真の案内で共有する。 */
export const PHOTO_LIBRARY_RELOAD_LABEL = 'ライブラリを再読み込み';

/** 「地図に表示する写真」設定の見出し。 */
export const PHOTO_DISPLAY_LIMIT_SETTING_LABEL = '地図に表示する写真';

/**
 * 「地図に表示する写真」設定の説明文。
 *
 * 走査対象ではなく表示枚数の話であることが伝わるようにする。走査は常にライブラリ全体を見ており、
 * この設定は `photo_assets` から何件を地図へ出すかだけを決める(設計書 §4.1 / §4.6)。
 */
export const PHOTO_DISPLAY_LIMIT_SETTING_DESCRIPTION =
  'ジオタグ付き写真が多いと地図が重くなることがあります。地図に表示する枚数を新しい順で制限できます。';

/**
 * 設定画面の「ライブラリを再読み込み」の説明文。
 *
 * 通常の起動時は差分だけを見ているため、古い範囲の削除や後から入った古い写真は反映されない。
 * この操作が何を直すためのものかを伝える(設計書 §4.3 / §4.4)。
 */
export const PHOTO_LIBRARY_RELOAD_DESCRIPTION =
  '写真ライブラリ全体を読み込み直します。削除した写真が地図に残っているときや、あとから取り込んだ古い写真が出てこないときに使ってください。読み込みが終わるまで他の操作はできません。';

/** 削除済みと判定できた写真を開いたときのタイトル。 */
export const PHOTO_DELETED_DIALOG_TITLE = '削除済み写真';

/**
 * 削除済みと判定できた写真を開いたときのメッセージ。
 *
 * 断定的な言い方をするのは、`isPhotoAssetAvailableAsync` が false を返した
 * (=写真ライブラリに存在しないと確認できた)場合だけである(設計書 §4.5)。
 */
export const PHOTO_DELETED_DIALOG_MESSAGE =
  'この写真は削除されているようです。写真ライブラリと同期してください。同期にはインターネットに繋がった状態で行ってください。';

/**
 * 写真は存在するが高解像度を取得できないときに、拡大表示の中へ出す案内。
 *
 * モーダルにしないのは、未ダウンロードの写真を開くたびに操作を止められると邪魔になるためである。
 * サムネイルは表示できているので「表示できません」とも言わない(設計書 §4.5)。
 */
export const PHOTO_UNAVAILABLE_INLINE_MESSAGE =
  'この写真は端末にダウンロードされていません。インターネットに繋がった状態でしばらく待つと、鮮明な画像を表示できます。';

/** 設定画面の不具合レポート項目の説明文。 */
export const CRASH_REPORTING_SETTING_DESCRIPTION =
  'アプリが固まったり、落ちたりしたときなどの不具合の記録を開発者に自動で送ります。あなたの位置情報や移動記録など、あなたを特定できてしまう情報は送りません。有効にしておくと不具合改善が早くなります。';

/**
 * 実績画面のスポットセクション見出し。
 *
 * 「スタンプラリー」は機能全体のユーザー向けブランド名。無料パックと有料パックが混在するため、
 * セクション全体にPlus限定のラベルは付けない(施錠有無は行ごとの鍵アイコンで示す)。
 */
export const LANDMARK_PACK_SECTION_TITLE = 'スタンプラリー';

/**
 * Plus未加入時、施錠中のパックが1件以上あるときだけスポットセクションの下へ出す誘導文。
 *
 * 無料パックしか無い(施錠中のパックが0件の)ときはこの誘導文自体を表示しない。
 */
export const LANDMARK_PACK_PLUS_PROMOTION_NOTE = 'Strollia Plus なら、有料のスタンプラリーもすべて集められます';

/**
 * パック詳細画面で、現存しなくなったスポット(retired)の行へ併記する注記。
 *
 * 完走判定の分母から外していることをユーザーが読み取れるようにするための表示で、
 * 「行けないのに未到達扱いで残っている」という誤解を防ぐ。
 */
export const LANDMARK_SPOT_RETIRED_NOTE = '現存せず';

/** 複数地点スポットを全地点到達したときのコンプリート記念スタンプのアクセシビリティラベル。 */
export const LANDMARK_SPOT_COMPLETED_STAMP_LABEL = 'コンプリート';

/** スポット・地点の到達日の前に付ける見出し。到達日は「最初に到達した日」で、再訪しても更新されないため。 */
export const LANDMARK_FIRST_VISIT_DATE_PREFIX = '初訪問日: ';

/** 複数地点スポットで全地点がそろった日の前に付ける見出し。最初の地点に到達した日ではないことを区別する。 */
export const LANDMARK_COMPLETED_DATE_PREFIX = 'コンプリート日: ';

/**
 * パック詳細の埋め込み地図で、到達済みスポットのバッジ下へ解放条件の代わりに出す表示。
 *
 * 解放済みのスポットに滞在条件を出し続けると「まだ条件を満たしていない」と誤読されるため、状態だけを示す。
 */
export const LANDMARK_SPOT_VISITED_LABEL = '到達済み';

/** 初回チュートリアルの不具合レポート告知ステップのタイトル。 */
export const CRASH_REPORTING_TUTORIAL_TITLE = '不具合レポートについて';

/** 初回チュートリアルの不具合レポート告知ステップの本文段落。 */
export const CRASH_REPORTING_TUTORIAL_PARAGRAPHS = [
  'あなたの位置情報や移動記録は、これまで通り外部に送りません。',
  'ただし、アプリが固まったり落ちたりしたときの不具合の記録だけは、改善のために開発者へ自動で送ります(あなたを特定できる情報は含みません)。下のスイッチか設定画面で切り替えられます。',
  'アプリ改善にご協力をお願いします。',
];

/** Plus用の機能・パックであることを示す小さなラベルの文言。 */
export const PLUS_BADGE_LABEL = 'Plus';

/** 複数地点スポットの行のタイトル横に出すラベルの文言。 */
export const MULTI_AREA_SPOT_BADGE_LABEL = '複数スポット';
/** 閉じている複数地点スポット行の読み上げラベルの末尾(スポット名の後ろに付ける)。 */
export const LANDMARK_AREA_EXPAND_LABEL_SUFFIX = 'の地点を開く';
/** 開いている複数地点スポット行の読み上げラベルの末尾(スポット名の後ろに付ける)。 */
export const LANDMARK_AREA_COLLAPSE_LABEL_SUFFIX = 'の地点を閉じる';
/**
 * 複数地点スポット行の読み上げラベルの末尾に付ける到達状況。
 * 閉じた行でも何地点中何地点に到達したかを読み上げで伝えるため、開閉の文言と併せて使う。
 */
export function formatLandmarkAreaProgressLabel(reachedCount: number, totalCount: number): string {
  return `、${totalCount}地点中${reachedCount}地点に到達済み`;
}

/** 無料ユーザー向けに、背景色を重ねてうっすら隠したPlus用スタンプラリーの上へ置く購入導線の文言。 */
export const LANDMARK_PACK_PLUS_TEASER_CTA = 'Plusでもっと挑戦する';
/** 無料ユーザー向けのPlus用パックの購入導線で、ボタンの上に置く販促の見出し。 */
export const LANDMARK_PACK_PLUS_TEASER_HEADLINE = 'ほかにも色々！';
/** 販促の見出しの下に小さく置く、Plus用パックの例。全件を並べず「And more!」で締め、件数を伏せる。 */
export const LANDMARK_PACK_PLUS_TEASER_EXAMPLES = 'のぼれる灯台 日本三景 博物館 And more!';

/** ストーリー進行バーのアクセシビリティラベル（現在ページ / 総ページ数）。 */
export function getStoryProgressLabel(index: number, pageCount: number): string {
  return `${index + 1} / ${pageCount} ページ`;
}

/** 年間レポートの共有で、非表示範囲の滞在場所が写るときの確認ダイアログのタイトル。改行してよい位置で区切った文節の配列。 */
export const ANNUAL_REPORT_PRIVACY_DIALOG_TITLE = ['プライベートな', '滞在場所を', '隠しますか？'] as const;
/** 年間レポートの共有確認ダイアログの説明文。 */
export const ANNUAL_REPORT_PRIVACY_DIALOG_MESSAGE =
  'このページには「共有時に隠す」設定の滞在場所が含まれています。隠すと、その範囲内のルートは共有する画像に表示されません。';
/** 年間レポートの共有確認ダイアログで、非表示範囲を隠して共有するボタン。 */
export const ANNUAL_REPORT_SHARE_HIDDEN_LABEL = '隠して共有';
/** 年間レポートの共有確認ダイアログで、隠さずにそのまま共有するボタン。 */
export const ANNUAL_REPORT_SHARE_RAW_LABEL = '隠さずに共有';
/** 年間レポートの共有確認ダイアログで、共有をやめるボタン。 */
export const ANNUAL_REPORT_SHARE_CANCEL_LABEL = 'キャンセル';
/** 滞在場所を確認できず、地図を含む画像の共有を始められないときのアラートのタイトル。 */
export const STAY_PLACES_SHARE_UNAVAILABLE_TITLE = '共有できません';
/** 滞在場所の読み込みに失敗して共有を準備できないときの説明(月次レポートと同じ文言)。 */
export const STAY_PLACES_SHARE_ERROR_MESSAGE = '滞在場所を読み込めないため、共有を準備できません。';
/** 滞在場所の読み込み中で共有をまだ準備できないときの説明(月次レポートと同じ文言)。 */
export const STAY_PLACES_SHARE_LOADING_MESSAGE = '滞在場所を確認中です。共有は確認後に利用できます。';

/** 年間レポートの集計中に、ふりかえりボタンを押したときのダイアログのタイトル。 */
export const ANNUAL_REPORT_AGGREGATING_DIALOG_TITLE = '集計中...';
/** 年間レポートの集計中に、ふりかえりボタンを押したときのダイアログの本文(3行)。 */
export const ANNUAL_REPORT_AGGREGATING_DIALOG_MESSAGE =
  '今年のあしあとをふりかえっています！\nもう少しお待ちください！\n準備ができたら通知でお知らせします';

/** 地図画面の年間レポート(ふりかえり)ボタンのラベル。 */
export const ANNUAL_REPORT_MAP_BUTTON_LABEL = 'ふりかえり';
/** 年間レポートボタンのバッジ文言。公開終了までの残り日数を表す。 */
export function formatAnnualReportMapButtonBadge(daysLeft: number): string {
  return `あと${daysLeft}日`;
}
/** 年間レポートボタンのアクセシビリティラベル。残り日数が不明な場合は日数を含めない。 */
export function formatAnnualReportMapButtonAccessibilityLabel(daysLeft: number | null): string {
  return daysLeft === null ? '年間レポートをふりかえる' : `年間レポートをふりかえる（${formatAnnualReportMapButtonBadge(daysLeft)}）`;
}

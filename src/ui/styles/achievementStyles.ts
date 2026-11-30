import { StyleSheet } from 'react-native';

import type { AppTheme } from '@/theme/theme';

import { getSettingsDerivedColors, hexToRgba } from './styleHelpers';

/**
 * パック詳細地図のラベル(スポット名・解放条件)の最大幅。
 *
 * マーカーの外枠もこの幅に固定し、ラベルの有無でマーカーの大きさが変わらないようにする。
 */
const LANDMARK_PACK_MAP_LABEL_MAX_WIDTH = 180;

/**
 * 実績・アンロックモーダル・チュートリアルダイアログ・コンフェッティ関連のスタイルを生成する。
 *
 * @param theme - アプリテーマ。
 */
export function createAchievementStyles(theme: AppTheme) {
  const { colors } = theme;

  return {
    achievementCard: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 20,
      borderWidth: 1,
      flexBasis: '48%',
      gap: 8,
      padding: 12,
    },
    achievementCardLocked: {
      opacity: 0.62,
    },
    achievementDescription: {
      color: colors.mutedText,
      fontSize: 12,
      fontWeight: '700',
      lineHeight: 17,
    },
    achievementGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    achievementGridTile: {
      flexBasis: '30%',
      gap: 6,
    },
    achievementTileImageWrap: {
      alignItems: 'center',
      alignSelf: 'stretch',
      aspectRatio: 1,
      justifyContent: 'center',
    },
    achievementTileImage: {
      height: '86%',
      width: '86%',
    },
    achievementTileImageNext: {
      opacity: 0.45,
    },
    achievementTileTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '900',
      lineHeight: 17,
      textAlign: 'center',
    },
    achievementTileProgress: {
      color: colors.mutedText,
      fontSize: 11,
      fontWeight: '800',
      textAlign: 'center',
    },
    // Landmark spot packs (実績画面のスポットセクション)
    landmarkPackTrophy: {
      alignItems: 'center',
      justifyContent: 'center',
      // 鍵バッジを右下へ重ねるための基準。幅と高さは Grayscale の制約により呼び出し側が数値で渡す
      position: 'relative',
    },
    landmarkPackLockBadge: {
      alignItems: 'center',
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      bottom: 0,
      justifyContent: 'center',
      padding: 4,
      position: 'absolute',
      right: 0,
    },
    landmarkPackProgressRow: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: 8,
    },
    landmarkPackProgressText: {
      color: colors.mutedText,
      fontSize: 13,
      // 分数は桁数が変わってもバーの左端が揃うよう最小幅を確保する
      minWidth: 34,
    },
    landmarkPackProgressBarArea: {
      flex: 1,
    },
    // 無料ユーザー向けの背景色グラデーションの導線。購入ボタンを固定高さの領域の中央へ重ねるための基準
    landmarkPackTeaser: {
      position: 'relative',
    },
    // Plus用パックの2件目以降を置く領域。高さは呼び出し側が固定値で渡し、はみ出した行は切り取る
    landmarkPackTeaserHiddenArea: {
      overflow: 'hidden',
    },
    // グラデーションの上に重ねる購入ボタンの置き場。位置と高さは1件目の行の高さに合わせて呼び出し側が渡す
    landmarkPackTeaserCtaArea: {
      alignItems: 'center',
      justifyContent: 'center',
      left: 0,
      position: 'absolute',
      right: 0,
    },
    // 購入ボタンの上に置く販促の見出しとパックの例のまとまり
    landmarkPackTeaserPromotion: {
      alignItems: 'center',
      gap: 4,
      marginBottom: 12,
    },
    // 販促の見出し。購入導線の入口として目を引くよう、大きめの太字にする(ユーザー指定)
    landmarkPackTeaserHeadline: {
      color: colors.text,
      fontSize: 20,
      fontWeight: '700',
      lineHeight: 26,
      textAlign: 'center',
    },
    // 見出しの下に小さく置くPlus用パックの例
    landmarkPackTeaserExamples: {
      color: colors.mutedText,
      fontSize: 12,
      fontWeight: '400',
      lineHeight: 16,
      textAlign: 'center',
    },
    // 購入ボタンの下の誘導文との間隔
    landmarkPackTeaserNote: {
      marginTop: 10,
    },
    // パック詳細画面のレイアウト(上1/3が地図、下2/3がスポット一覧)
    landmarkPackScreenBody: {
      flex: 1,
    },
    landmarkPackMapSection: {
      flex: 1,
    },
    landmarkPackListSection: {
      flex: 2,
    },
    // パック詳細のスポット一覧末尾に置く特記事項。本文より一段控えめな補足説明の扱いにする
    landmarkPackNoticeText: {
      color: colors.mutedText,
      fontSize: 11,
      lineHeight: 16,
      paddingTop: 8,
    },
    // パック詳細画面の埋め込み地図。高さは固定pxではなく親セクションのflexで決める
    landmarkPackMapFrame: {
      borderRadius: 8,
      flex: 1,
      margin: 16,
      overflow: 'hidden',
    },
    landmarkPackMap: {
      height: '100%',
      width: '100%',
    },
    // 地図マーカーの外枠。ラベルの最大幅(landmarkPackMapLabelCushion.maxWidth)と同じ固定幅にする。
    // iOS(New Architecture)のマーカーは中身が大きくなると枠を広げるが、縮んでも枠を縮めない。
    // 幅を中身任せにすると、フェードアウトでラベルを外した瞬間に細くなった中身が枠の左端へ寄り、
    // バッジがスポット座標から左へずれる。固定幅ならラベルの有無で大きさが変わらない
    landmarkPackMapMarkerContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      width: LANDMARK_PACK_MAP_LABEL_MAX_WIDTH,
    },
    // 拡大時にバッジの上下へ出すスポット名・解放条件の行。上下で同じ固定高さにして、
    // ラベルの有無に関わらずバッジがマーカー中心(=スポット座標)に来るようにする
    landmarkPackMapLabelRow: {
      alignItems: 'center',
      height: 24,
      justifyContent: 'center',
    },
    // 地図タイルの上でも文字が読めるよう敷く角丸の半透明面。ライト/ダークはテーマの地図上半透明面に追従する
    landmarkPackMapLabelCushion: {
      backgroundColor: colors.surfaceOverlay,
      borderRadius: 6,
      maxWidth: LANDMARK_PACK_MAP_LABEL_MAX_WIDTH,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    // ラベル文字は太字にしない(DESIGN.md: 太字は見出し類に限定)
    landmarkPackMapLabelText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '400',
      includeFontPadding: false,
      lineHeight: 16,
    },
    // スポット行の番号バッジ(AppListItemのleadingスロットへ差す)
    landmarkSpotNumberBadge: {
      alignItems: 'center',
      borderRadius: 999,
      height: 30,
      justifyContent: 'center',
      width: 30,
    },
    landmarkSpotNumberBadgeVisited: {
      backgroundColor: colors.primary,
    },
    landmarkSpotNumberBadgeUnvisited: {
      borderColor: colors.border,
      borderWidth: 1.5,
    },
    landmarkSpotNumberBadgeTextVisited: {
      color: colors.primaryText,
      fontSize: 14,
      fontWeight: '700',
      includeFontPadding: false,
      lineHeight: 16,
      textAlign: 'center',
    },
    landmarkSpotNumberBadgeTextUnvisited: {
      color: colors.mutedText,
      fontSize: 14,
      fontWeight: '700',
      includeFontPadding: false,
      lineHeight: 16,
      textAlign: 'center',
    },
    // 埋め込み地図のマーカー用バッジ(地図タイル色に左右されないよう白リング+影+塗りつぶしを重ねる)
    landmarkSpotNumberBadgeMap: {
      borderColor: '#ffffff',
      borderWidth: 2,
      elevation: 5,
      shadowColor: '#000000',
      shadowOffset: { height: 3, width: 0 },
      shadowOpacity: 0.22,
      shadowRadius: 6,
    },
    landmarkSpotNumberBadgeMapVisited: {
      backgroundColor: colors.primary,
    },
    landmarkSpotNumberBadgeMapUnvisited: {
      backgroundColor: colors.mutedText,
    },
    landmarkSpotNumberBadgeTextMap: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: '700',
      includeFontPadding: false,
      lineHeight: 16,
      textAlign: 'center',
    },
    // 到達済み行の右端(chevron手前)に表示するスタンプ画像(AppListItemのtrailingスロットへ差す)
    // 「訪問済」の文字が読める大きさにする。行(3行分の高さ)に収まる上限付近
    landmarkSpotVisitedStamp: {
      height: 64,
      width: 64,
    },
    // 複数地点スポットの地点行。スポット行(番号バッジぶん)より一段内側に見せる字下げ
    landmarkAreaRowIndent: {
      paddingLeft: 40,
    },
    achievementDialogDate: {
      color: colors.mutedText,
      fontSize: 13,
      fontWeight: '800',
      textAlign: 'center',
    },
    achievementDialogShareButton: {
      alignItems: 'center',
      backgroundColor: colors.shareButtonBackground,
      borderRadius: 999,
      flexDirection: 'row',
      gap: 8,
      justifyContent: 'center',
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    achievementDialogShareButtonText: {
      color: colors.shareButtonText,
      fontSize: 15,
      fontWeight: '900',
    },
    achievementCloseButton: {
      alignItems: 'center',
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      height: 32,
      justifyContent: 'center',
      position: 'absolute',
      right: 12,
      top: 22,
      width: 32,
      zIndex: 3,
    },
    /** タイトル付きダイアログの上部の行（左の空き / タイトル / ×ボタン）。 */
    dialogHeader: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: 8,
      width: '100%',
    },
    /** タイトルを中央に保つため、×ボタンと同じ幅を左に空ける要素。 */
    dialogHeaderSpacer: {
      height: 32,
      width: 32,
    },
    /** タイトル行のタイトル(文節を並べる行)。長いときは×ボタンに重ならず、文節の境目で折り返す。 */
    dialogTitle: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    /** タイトルの1文節分のテキスト。 */
    dialogTitleText: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '900',
      textAlign: 'center',
    },
    /** タイトル行の中に置く×ボタン（絶対配置しない）。 */
    dialogHeaderCloseButton: {
      alignItems: 'center',
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderRadius: 999,
      borderWidth: 1,
      height: 32,
      justifyContent: 'center',
      width: 32,
    },
    achievementCloseButtonIcon: {
      color: colors.text,
    },
    achievementImage: {
      height: 78,
      width: 78,
    },
    achievementImageFrame: {
      alignItems: 'center',
      alignSelf: 'center',
      backgroundColor: colors.cardStrong,
      borderColor: colors.border,
      borderRadius: 24,
      borderWidth: 1,
      height: 96,
      justifyContent: 'center',
      width: 96,
    },
    achievementImageLocked: {
      opacity: 0.34,
    },
    achievementLockBadge: {
      alignItems: 'center',
      backgroundColor: colors.primary,
      borderColor: colors.card,
      borderRadius: 999,
      borderWidth: 2,
      bottom: 6,
      height: 28,
      justifyContent: 'center',
      position: 'absolute',
      right: 6,
      width: 28,
    },
    achievementAutoCloseProgress: {
      backgroundColor: colors.primary,
      height: '100%',
      transformOrigin: 'left',
      width: '100%',
    },
    achievementAutoCloseTrack: {
      backgroundColor: colors.border,
      borderRadius: 999,
      height: 4,
      left: 18,
      opacity: 0.75,
      overflow: 'hidden',
      position: 'absolute',
      right: 18,
      top: 12,
    },
    achievementModalActions: {
      alignSelf: 'stretch',
      gap: 10,
    },
    achievementModalBackdrop: {
      alignItems: 'center',
      backgroundColor: hexToRgba(colors.background, 0.92),
      flex: 1,
      justifyContent: 'center',
      padding: 24,
    },
    achievementModalCard: {
      alignItems: 'center',
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: 30,
      borderWidth: 1,
      gap: 12,
      maxWidth: 360,
      padding: 22,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 24 },
      shadowOpacity: 0.26,
      shadowRadius: 32,
      width: '100%',
      zIndex: 2,
    },
    achievementModalDescription: {
      color: colors.mutedText,
      fontWeight: '800',
      lineHeight: 20,
      textAlign: 'center',
    },
    achievementModalEyebrow: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '900',
      letterSpacing: 1,
    },
    achievementModalImage: {
      height: 140,
      width: 140,
    },
    achievementModalTitle: {
      color: colors.text,
      fontSize: 22,
      fontWeight: '900',
      lineHeight: 28,
      textAlign: 'center',
    },
    achievementPrimaryButton: {
      alignItems: 'center',
      backgroundColor: colors.primary,
      borderRadius: 999,
      flexDirection: 'row',
      gap: 8,
      justifyContent: 'center',
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    achievementProgress: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: '900',
    },
    achievementSecondaryButton: {
      alignItems: 'center',
      backgroundColor: colors.card,
      borderColor: colors.primary,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    achievementScroller: {
      gap: 18,
      paddingRight: 24,
    },
    achievementScrollerEmpty: {
      color: getSettingsDerivedColors(theme).settingsMuted,
      fontSize: 14,
      fontWeight: '400',
      lineHeight: 20,
    },
    achievementScrollerImage: {
      height: 78,
      width: 78,
    },
    achievementScrollerItem: {
      alignItems: 'center',
      justifyContent: 'center',
      width: 78,
    },
    achievementSection: {
      gap: 12,
    },
    achievementTitle: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '900',
      lineHeight: 19,
    },
    // App update notice dialog
    appUpdateNoticeDialogContent: {
      alignItems: 'center',
      alignSelf: 'stretch',
      gap: 12,
      paddingTop: 22,
    },
    // Dialog
    dialogSwipeHint: {
      color: colors.mutedText,
      fontSize: 12,
      fontWeight: '900',
      textAlign: 'center',
    },
    // First launch tutorial
    firstLaunchTutorialStepText: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '400',
      textAlign: 'center',
    },
    firstLaunchTutorialTitle: {
      color: colors.text,
      fontSize: 22,
      fontWeight: '400',
      lineHeight: 28,
      textAlign: 'center',
    },
    firstLaunchTutorialDescription: {
      color: colors.mutedText,
      fontSize: 15,
      fontWeight: '400',
      lineHeight: 22,
      textAlign: 'center',
    },
    firstLaunchTutorialDescriptionGroup: {
      gap: 8,
    },
    firstLaunchTutorialInstructionImageFrame: {
      alignSelf: 'stretch',
      paddingHorizontal: 16,
    },
    firstLaunchTutorialInstructionImage: {
      resizeMode: 'contain',
    },
    firstLaunchTutorialActions: {
      alignSelf: 'stretch',
      gap: 10,
      paddingTop: 4,
    },
    firstLaunchTutorialBulletList: {
      alignSelf: 'stretch',
      gap: 8,
      paddingTop: 2,
    },
    firstLaunchTutorialBulletRow: {
      alignItems: 'flex-start',
      flexDirection: 'row',
      gap: 8,
    },
    firstLaunchTutorialBulletMark: {
      color: colors.primary,
      fontSize: 15,
      fontWeight: '400',
      lineHeight: 22,
    },
    firstLaunchTutorialBulletText: {
      color: colors.mutedText,
      flex: 1,
      fontSize: 15,
      fontWeight: '400',
      lineHeight: 22,
    },
    firstLaunchTutorialButton: {
      alignItems: 'center',
      backgroundColor: colors.primary,
      borderRadius: 999,
      justifyContent: 'center',
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    firstLaunchTutorialButtonText: {
      color: colors.primaryText,
      fontSize: 15,
      fontWeight: '400',
    },
    // Confetti
    confettiLayer: {
      ...StyleSheet.absoluteFill,
      overflow: 'hidden',
      zIndex: 1,
    },
    confettiPiece: {
      borderRadius: 1,
      height: 13,
      position: 'absolute',
      width: 9,
    },
  } as const;
}

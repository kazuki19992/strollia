/**
 * appStyles 分割後のキー網羅テスト。
 *
 * appStyles.ts を責務別ファイルへ分割した後、createStyles(theme) の ReturnType が
 * 分割前と同一のキー集合を持つことを実行時に検証する。
 *
 * テスト方針:
 *   - 各サブファイルの createXxxStyles(theme) が期待するキーを持つかをスモークチェックする
 *   - createStyles(theme) の全体結果が代表キーをすべて含むことを確認する
 */
import { createStyles } from '@/ui/appStyles';
import { StyleSheet } from 'react-native';
import { createAchievementStyles } from '@/ui/styles/achievementStyles';
import { createCommonStyles } from '@/ui/styles/commonStyles';
import { createDailyLogStyles } from '@/ui/styles/dailyLogStyles';
import { createMapStyles } from '@/ui/styles/mapStyles';
import { createSettingsStyles } from '@/ui/styles/settingsStyles';
import { lightTheme } from '@/theme/theme';

describe('appStyles 分割後のキー網羅検証', () => {
  const theme = lightTheme;

  describe('createAchievementStyles — 実績・チュートリアル・コンフェッティ', () => {
    test('実績モーダル・グリッド・スクロールの代表キーを持つ', () => {
      const styles = createAchievementStyles(theme);

      expect(styles.achievementModalCard).toBeDefined();
      expect(styles.achievementGrid).toBeDefined();
      expect(styles.achievementScroller).toBeDefined();
      expect(styles.achievementAutoCloseTrack).toBeDefined();
      expect(styles.firstLaunchTutorialButton).toBeDefined();
      expect(styles.dialogSwipeHint).toBeDefined();
      expect(styles.appUpdateNoticeDialogContent).toBeDefined();
      expect(styles.confettiLayer).toBeDefined();
      expect(styles.confettiPiece).toBeDefined();
      expect(styles.landmarkSpotNumberBadgeMap).toBeDefined();
      expect(styles.landmarkPackMapLabelRow).toBeDefined();
      expect(styles.landmarkPackMapLabelCushion).toBeDefined();
      expect(styles.landmarkPackMapLabelText).toBeDefined();
    });

    test('埋め込み地図のスポットラベルは太字にせず、テーマの半透明面を座布団に敷く', () => {
      const styles = createAchievementStyles(theme);

      expect(StyleSheet.flatten(styles.landmarkPackMapLabelText)).toMatchObject({ fontWeight: '400' });
      expect(StyleSheet.flatten(styles.landmarkPackMapLabelCushion)).toMatchObject({ backgroundColor: theme.colors.surfaceOverlay });
    });
  });

  describe('createMapStyles — マップ・ダッシュボード・写真・GPS権限', () => {
    test('ダッシュボード・位置情報・写真クラスター・権限UIの代表キーを持つ', () => {
      const styles = createMapStyles(theme);

      expect(styles.container).toBeDefined();
      expect(styles.map).toBeDefined();
      expect(styles.dashboardNavPanel).toBeDefined();
      expect(styles.speedometerPanel).toBeDefined();
      expect(styles.menuCard).toBeDefined();
      expect(styles.locationPill).toBeDefined();
      expect(styles.photoClusterCallout).toBeDefined();
      expect(styles.permissionCard).toBeDefined();
      expect(styles.customUserLocationMarker).toBeDefined();
      expect(styles.recenterButton).toBeDefined();
    });
  });

  describe('createSettingsStyles — 設定・ヘッダー・フォーム・ライセンス', () => {
    test('設定画面・ヘッダー・リスト行・色プリセット・ペイウォールの代表キーを持つ', () => {
      const styles = createSettingsStyles(theme);

      expect(styles.appScreen).toBeDefined();
      expect(styles.appHeader).toBeDefined();
      expect(styles.appListItem).toBeDefined();
      expect(styles.settingsGpsPanel).toBeDefined();
      expect(styles.actionPill).toBeDefined();
      expect(styles.selectionTile).toBeDefined();
      expect(styles.colorPresetRow).toBeDefined();
      expect(styles.licenseMetaRow).toBeDefined();
      expect(styles.premiumBadge).toBeDefined();
      expect(styles.settingsPlusBadge).toBeDefined();
    });

    test('滞在場所アイコンのドロップダウンではTwemojiを文字より少し大きい28pxで表示する', () => {
      const styles = createSettingsStyles(theme);

      expect(StyleSheet.flatten(styles.stayPlaceEmojiPickerImage)).toMatchObject({ height: 28, width: 28 });
    });
  });

  describe('createDailyLogStyles — 日別ログ・スライダー・GIF', () => {
    test('日別ログ・ルートマップ・スライダー・GIF・共有の代表キーを持つ', () => {
      const styles = createDailyLogStyles(theme);

      expect(styles.dailyLogDetailCapture).toBeDefined();
      expect(styles.altitudeProfileChart).toBeDefined();
      expect(styles.altitudeProfileAxisLabel).toBeDefined();
      expect(styles.routeMapFrame).toBeDefined();
      expect(styles.altitudeProfileChart).toBeDefined();
      expect(styles.stepSliderThumb).toBeDefined();
      expect(styles.rangeSliderFill).toBeDefined();
      expect(styles.gifFrameContainer).toBeDefined();
      expect(styles.gifProgressTrack).toBeDefined();
      expect(styles.shareButtonWide).toBeDefined();
      expect(styles.lockedOverlay).toBeDefined();
      expect(styles.topToastContainer).toBeDefined();
    });
  });

  describe('createCommonStyles — 汎用ボタン・空状態・ステータス', () => {
    test('ボタン・空状態・ローディング・ステータス・レポートナビの代表キーを持つ', () => {
      const styles = createCommonStyles(theme);

      expect(styles.primaryButton).toBeDefined();
      expect(styles.secondaryButton).toBeDefined();
      expect(styles.emptyCard).toBeDefined();
      expect(styles.loadingContainer).toBeDefined();
      expect(styles.statusPill).toBeDefined();
      expect(styles.developmentFlagBannerContainer).toBeDefined();
      expect(styles.reportNavigationOverlay).toBeDefined();
      expect(styles.overlay).toBeDefined();
    });
  });

  describe('createStyles — 全体結合', () => {
    test('全サブファイルのキーが重複なく統合されている', () => {
      const styles = createStyles(theme);

      // 各サブファイルの代表キーが createStyles の結果に含まれることを確認する
      // achievementStyles
      expect(styles.achievementModalCard).toBeDefined();
      expect(styles.confettiLayer).toBeDefined();
      expect(styles.firstLaunchTutorialButton).toBeDefined();
      expect(styles.appUpdateNoticeDialogContent).toBeDefined();
      // mapStyles
      expect(styles.dashboardNavPanel).toBeDefined();
      expect(styles.mapDisplayBackgroundControlsDimmed).toBeDefined();
      expect(styles.permissionCard).toBeDefined();
      expect(styles.photoClusterCallout).toBeDefined();
      // settingsStyles
      expect(styles.appScreen).toBeDefined();
      expect(styles.actionPill).toBeDefined();
      expect(styles.settingsPlusBadge).toBeDefined();
      expect(styles.stayPlaceEditorMap).toBeDefined();
      expect(styles.colorPresetModalScroll).toBeDefined();
      expect(styles.stayPlaceMapMarkerBubble).toBeDefined();
      // dailyLogStyles
      expect(styles.routeMapFrame).toBeDefined();
      expect(styles.gifFrameContainer).toBeDefined();
      expect(styles.lockedOverlay).toBeDefined();
      // commonStyles
      expect(styles.primaryButton).toBeDefined();
      expect(styles.reportNavigationOverlay).toBeDefined();
    });

    test('全465キーが存在する（過不足なし）', () => {
      const styles = createStyles(theme);
      const keys = Object.keys(styles);

      // 分割前の総キー数と一致することを確認する（将来のキー追加で差分が出た場合に検知できる）
      // 内訳: 分割前352キー + topToast系2キー + lockedOverlay 1キー + 滞在場所設定12キー + 地図マーカー7キー
      //       + 画像を取得できない写真のプレースホルダ5キー + 拡大表示の高解像度取得中インジケータ2キー
      //       + 写真一覧の背景(photoClusterBackdrop)1キー + 写真走査の計測表示(photoScanMetricsText)1キー
      //       + 端末未ダウンロード写真のインライン案内3キー + GPXインポートODO表示5キー
      //       + 更新通知ダイアログ1キー
      //       + マップ表示設定中の背景ダッシュボード減光1キー
      //       + 高度プロファイル7キー
      //       + 汎用プログレスバー(AppProgressBar)2キー + リスト行footerスロット1キー
      //       + 実績画面のスポットセクション6キー
      //       + スポット行番号バッジ・到達スタンプ6キー
      //       + パック詳細画面のレイアウト3キー + 埋め込み地図3キー
      //       + 地図マーカーバッジ(白リング・影)4キー
      //       - パックトロフィーの減光(landmarkPackTrophyDim)1キー(シルエット表示へ置き換え)
      //       + 埋め込み地図の拡大時スポットラベル(行・座布団・文字)3キー
      //       + 横画面の2段レイアウト(twoPaneRow・twoPanePane)2キー
      //       + 移動地図の高さいっぱい表示(routeMapFrameFill)1キー
      //       + 日ごとの記録詳細の横画面右ペイン(dailyLogDetailMapPane)1キー
      //       + 設定のPlus案内の2列レイアウト(settingsSubscriptionColumns・TextColumn・ActionsBottom・ImageColumn)4キー
      //       + パック詳細の特記事項(landmarkPackNoticeText)1キー
      //       + 複数地点スポットの地点行の字下げ(landmarkAreaRowIndent)1キー
      //       + ラベル(labelBadge・labelBadgeText、旧plusBadge)2キー + リスト行titleAccessoryスロット(appListItemTitleRow・TitleInRow)2キー
      //       + Plus用パックのグラデーション導線(landmarkPackTeaser・HiddenArea・CtaArea)3キー
      //       + 購入導線の販促文(landmarkPackTeaserPromotion・Headline・Examples・Note)4キー + 説明文の中央揃え(descriptionTextCentered)1キー
      //       + ストーリー進行バー(storyProgressRow・Segment・Fill)3キー
      //       + バッジ付きフローティングボタン(badgeFloatingButton・Container・Label・Badge・BadgeText)5キー
      //       + 共通ダイアログのタイトル行(dialogHeader・HeaderSpacer・Title・TitleText・HeaderCloseButton)5キー
      //       - タイトル行へ移したダイアログの旧タイトル(gifProgressTitle・gifRangeTitle)2キー
      //       + Dynamic Islandのイースターエッグ(dynamicIslandEasterEgg・Icon・TextColumn・Name・Version)5キー
      expect(keys.length).toBe(465);
    });
  });
});

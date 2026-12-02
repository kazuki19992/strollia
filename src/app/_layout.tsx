import { Stack, usePathname, useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { wrapWithSentry } from '@/config/sentry';
import { updateSentryScreenContext } from '@/config/sentry';
import { AchievementDialog } from '@/ui/components/AchievementDialog';
import { AchievementUnlockModal } from '@/ui/components/AchievementUnlockModal';
import { AppUpdateNoticeDialog } from '@/ui/components/AppUpdateNoticeDialog';
import { DynamicIslandEasterEgg } from '@/ui/components/DynamicIslandEasterEgg';
import { FirstLaunchTutorialDialog } from '@/ui/components/FirstLaunchTutorialDialog';
import { GpxImportProgressDialog } from '@/ui/components/GpxImportProgressDialog';
import { PhotoLibrarySyncDialog } from '@/ui/components/PhotoLibrarySyncDialog';
import { PhotoPreviewModals } from '@/ui/components/PhotoPreviewModals';
import { PhotoDeletedDialog } from '@/ui/components/PhotoDeletedDialog';
import { AnnualReportAggregatingDialog } from '@/ui/components/AnnualReportAggregatingDialog';
import { PremiumPaywallModal } from '@/ui/components/PremiumPaywallModal';
import { TopToast } from '@/ui/components/TopToast';
import { AppStateProvider, useAppState } from '@/ui/state/AppStateProvider';
import {
  pathnameToAchievementsSentryScreenName,
  pathnameToScreenMode,
  pathnameToDailyLogsSentryScreenName,
  pathnameToSettingsSentryScreenName,
} from '@/ui/pathnameToScreenMode';
import { resolveSentryScreenName } from '@/ui/sentryScreen';

/**
 * グローバルモーダル群と AppStateProvider を組み合わせたルートレイアウト内部コンポーネント。
 *
 * RootLayout はこのコンポーネントを AppStateProvider で包んで export する。
 * useAppState() を呼ぶためには Provider の内側にいる必要があるため分離している。
 */
function RootLayoutContent(): React.ReactElement {
  const s = useAppState();
  const pathname = usePathname();

  /**
   * expo-router のパス名変化を監視して Sentry の画面コンテキストを更新する。
   * 旧実装の NavigationContainer#onStateChange と等価な役割を担う。
   */
  useEffect(() => {
    const screenMode = pathnameToScreenMode(pathname);
    let screenName: string;

    if (screenMode === 'dailyLogs') {
      screenName = pathnameToDailyLogsSentryScreenName(pathname);
    } else if (screenMode === 'settings') {
      screenName = pathnameToSettingsSentryScreenName(pathname);
    } else {
      screenName = resolveSentryScreenName({
        // 実績一覧からペイウォールを開く導線があるため、早期分岐させず前面表示の優先度に委ねる
        achievementsScreenName: pathnameToAchievementsSentryScreenName(pathname),
        dailyLogsScreenName: pathnameToDailyLogsSentryScreenName(pathname),
        firstLaunchTutorialMode: s.isFirstLaunchTutorialVisible
          ? s.firstLaunchTutorialMode === 'replay'
            ? 'replay'
            : 'firstLaunch'
          : 'hidden',
        isFirstLaunchTutorialVisible: s.isFirstLaunchTutorialVisible,
        isPhotoPreviewVisible: Boolean(s.selectedPhoto || s.selectedPhotoCluster),
        isPremiumPaywallVisible: s.isPremiumPaywallVisible,
        screenMode,
        settingsScreenName: pathnameToSettingsSentryScreenName(pathname),
      });
    }

    updateSentryScreenContext(screenName);
  }, [
    pathname,
    s.isFirstLaunchTutorialVisible,
    s.firstLaunchTutorialMode,
    s.selectedPhoto,
    s.selectedPhotoCluster,
    s.isPremiumPaywallVisible,
  ]);

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'none',
        }}
      />

      {/* グローバルモーダル群 — 全ルートの上に表示される */}
      <TopToast
        visible={s.isWhileInUseToastVisible}
        message="アプリが起動している場合のみ記録します！"
        styles={s.styles}
        theme={s.theme}
        onHide={() => s.setIsWhileInUseToastVisible(false)}
      />

      <AchievementUnlockModal
        achievement={s.activeAchievementNotification?.definition ?? null}
        animationKey={
          s.activeAchievementNotification
            ? `${s.activeAchievementNotification.queueId}:${s.activeAchievementNotification.definition.id}`
            : null
        }
        styles={s.styles}
        onShareToX={s.shareAchievementToX}
        onClose={s.closeAchievementUnlockModal}
      />

      <AchievementDialog item={s.selectedAchievement} styles={s.styles} theme={s.theme} onClose={() => s.setSelectedAchievement(null)} />

      <PremiumPaywallModal
        visible={s.isPremiumPaywallVisible}
        styles={s.styles}
        theme={s.theme}
        premiumOfferingSummary={s.premiumOfferingSummary}
        isLoadingPremiumOffering={s.isLoadingPremiumOffering}
        isPurchasingPremiumPackage={s.isPurchasingPremiumPackage}
        isRestoringPremiumPurchases={s.isRestoringPremiumPurchases}
        onClose={s.closePremiumPaywall}
        onPurchaseMonthlyPremiumPackage={() => {
          s.purchasePremiumPackageFromSettings('monthly').catch((error: unknown) => {
            console.warn('purchasePremiumPackageFromSettings (monthly) failed:', error);
          });
        }}
        onPurchaseYearlyPremiumPackage={() => {
          s.purchasePremiumPackageFromSettings('yearly').catch((error: unknown) => {
            console.warn('purchasePremiumPackageFromSettings (yearly) failed:', error);
          });
        }}
        onRestorePremiumPurchases={() => {
          s.restorePurchasesFromSettings().catch((error: unknown) => {
            console.warn('restorePurchasesFromSettings failed:', error);
          });
        }}
      />

      <FirstLaunchTutorialDialog
        visible={s.isFirstLaunchTutorialVisible}
        styles={s.styles}
        theme={s.theme}
        completionButtonLabel={s.firstLaunchTutorialMode === 'replay' ? '閉じる' : '地図で確認する'}
        onComplete={s.completeFirstLaunchTutorial}
        crashReportingEnabled={s.crashReportingEnabled}
        onUpdateCrashReportingEnabled={(value) => {
          s.updateCrashReportingEnabled(value).catch((error: unknown) => {
            // 設定画面と同じく、保存失敗をユーザーへ通知する(巻き戻しはProvider側で完了済み)。
            Alert.alert('設定保存失敗', error instanceof Error ? error.message : '設定を保存できませんでした。');
          });
        }}
      />

      <PhotoPreviewModals
        selectedPhotoCluster={s.selectedPhotoCluster}
        selectedPhotoClusterPages={s.selectedPhotoClusterPages}
        selectedPhoto={s.selectedPhoto}
        selectedPhotoPreviewUri={s.selectedPhotoPreviewUri}
        isSelectedPhotoPreviewLoading={s.isSelectedPhotoPreviewLoading}
        // 取得不可は拡大表示の中で案内する。開くたびにモーダルが出ると邪魔になるため(設計書 §4.5)
        isSelectedPhotoUnavailable={s.photoUnavailableReason === 'unavailable'}
        styles={s.styles}
        onSelectPhotoCluster={s.setSelectedPhotoCluster}
        onSelectPhoto={s.setSelectedPhoto}
      />

      <GpxImportProgressDialog
        visible={s.isProcessingGpxImport}
        styles={s.styles}
        theme={s.theme}
        odometerDistanceMeters={s.gpxImportOdometerDistanceMeters}
        stage={s.gpxImportProgressStage}
      />

      {/* 年間レポートの集計中にふりかえりボタンを押したときの案内 */}
      <AnnualReportAggregatingDialog
        visible={s.isAnnualReportAggregatingDialogVisible}
        styles={s.styles}
        onClose={s.closeAnnualReportAggregatingDialog}
      />

      {/* 削除済みのときだけモーダルで止め、再読み込み導線を出す(設計書 §4.5) */}
      <PhotoDeletedDialog
        visible={s.photoUnavailableReason === 'deleted'}
        styles={s.styles}
        onClose={s.dismissPhotoDeletedDialog}
        onReloadPhotoLibrary={() => {
          s.reloadPhotoLibraryFromDeletedDialog().catch((error: unknown) => {
            console.warn('Failed to reload photo library from unavailable dialog:', error);
          });
        }}
      />

      <PhotoLibrarySyncDialog visible={s.isSyncingPhotoLibrary} progress={s.photoLibrarySyncProgress} styles={s.styles} />

      <AppUpdateNoticeDialog
        visible={s.isAppUpdateNoticeDialogVisible}
        source={s.appUpdateNoticeDialogSource}
        notice={s.currentAppUpdateNotice}
        styles={s.styles}
        onClose={s.closeAppUpdateNotice}
        onOpenStorePage={s.openAppStorePage}
      />

      {/* Dynamic Island の真下に描く隠し要素。どの画面のスクリーンショットにも映るよう最前面(最後の兄弟要素)に置く */}
      <DynamicIslandEasterEgg styles={s.styles} appVersion={s.appVersion} />
    </>
  );
}

/**
 * expo-router ルートのナビゲーターを生成するフック。
 *
 * AppStateProvider の navigator prop に渡し、openMap/openDailyLogs 等の
 * ナビゲーションコールバックを expo-router の router.push 経由にする。
 */
function useRouterNavigator() {
  const router = useRouter();
  return useMemo(
    () => ({
      openMap: () => router.back(),
      openDailyLogs: () => router.push('/daily-logs'),
      openAchievements: () => router.push('/achievements'),
      openLandmarkPack: (packId: string) => router.push(`/achievements/${packId}`),
      closeLandmarkPack: () => router.back(),
      openMonthlyReport: () => router.push('/monthly-report'),
      openAnnualReport: () => router.push('/annual-report'),
      openSettings: () => router.push('/settings'),
      openStayPlaces: () => router.push('/settings/stay-places'),
    }),
    [router],
  );
}

/**
 * expo-router のルートレイアウト。
 *
 * - Sentry.wrap を適用する
 * - AppStateProvider でアプリ全体の状態を提供する
 * - Stack ナビゲーターとグローバルモーダル群を配置する
 * - 現在パスから導出した ScreenMode を Provider へ渡し、
 *   route と screenMode の単一ソースを維持する(ディープリンク直遷移でもズレない)
 */
function RootLayout(): React.ReactElement {
  const navigator = useRouterNavigator();
  const pathname = usePathname();

  return (
    <SafeAreaProvider>
      <AppStateProvider navigator={navigator} currentScreenMode={pathnameToScreenMode(pathname)}>
        <RootLayoutContent />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}

export default wrapWithSentry(RootLayout);

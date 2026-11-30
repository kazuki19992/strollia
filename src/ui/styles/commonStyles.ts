import { StyleSheet } from 'react-native';

import type { AppTheme } from '@/theme/theme';

/**
 * アプリ全体で共有する汎用スタイル（ボタン・空状態・ローディング・ステータス等）を生成する。
 *
 * @param theme - アプリテーマ。
 */
export function createCommonStyles(theme: AppTheme) {
  const { colors } = theme;

  return {
    // General layout
    actions: {
      flexDirection: 'row',
      gap: 10,
    },
    autoRecordNote: {
      color: colors.mutedText,
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 18,
    },
    buttonDisabled: {
      opacity: 0.38,
    },
    overlay: {
      ...StyleSheet.absoluteFill,
    },
    screenTransition: {
      flex: 1,
    },
    // 横画面の2段レイアウト(左右50:50)
    twoPaneRow: {
      flex: 1,
      flexDirection: 'row',
    },
    twoPanePane: {
      flex: 1,
    },

    // Empty states
    emptyCard: {
      alignSelf: 'center',
      backgroundColor: colors.surfaceOverlay,
      borderRadius: 24,
      gap: 6,
      marginHorizontal: 24,
      marginTop: 92,
      padding: 18,
    },
    emptyText: {
      color: colors.mutedText,
      lineHeight: 20,
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '800',
    },

    // Icon button
    iconButton: {
      backgroundColor: colors.surfaceOverlay,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    iconButtonText: {
      color: colors.text,
      fontWeight: '800',
    },

    // Loading
    loadingContainer: {
      alignItems: 'center',
      backgroundColor: colors.background,
      flex: 1,
      justifyContent: 'center',
    },
    loadingText: {
      color: colors.text,
      marginTop: 12,
    },

    // Message / muted text
    message: {
      color: colors.mutedText,
      lineHeight: 20,
    },

    // Primary / secondary buttons
    primaryButton: {
      alignItems: 'center',
      backgroundColor: colors.primary,
      borderRadius: 999,
      flex: 1,
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    primaryButtonText: {
      color: colors.primaryText,
      fontWeight: '900',
    },
    secondaryButton: {
      alignItems: 'center',
      backgroundColor: colors.card,
      borderColor: colors.primary,
      borderRadius: 999,
      borderWidth: 1,
      minWidth: 92,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    secondaryButtonText: {
      color: colors.primary,
      fontWeight: '900',
    },

    // Stats
    stat: {
      color: colors.text,
      fontWeight: '800',
    },
    statsRow: {
      flexDirection: 'row',
      gap: 16,
    },

    // Status indicators
    statusDot: {
      backgroundColor: colors.border,
      borderRadius: 999,
      height: 9,
      width: 9,
    },
    statusDotActive: {
      backgroundColor: colors.primary,
    },
    statusPill: {
      alignItems: 'center',
      backgroundColor: colors.surfaceOverlay,
      borderRadius: 999,
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    statusText: {
      color: colors.text,
      fontWeight: '900',
    },

    // Progress bar (AppProgressBar: 汎用プログレスバー。ratio×色を受け取るだけの表示専用)
    appProgressBarTrack: {
      backgroundColor: colors.border,
      borderRadius: 999,
      height: 8,
      overflow: 'hidden',
    },
    appProgressBarFill: {
      borderRadius: 999,
      height: '100%',
    },

    // Label badge (LabelBadge: Plus・複数スポットなどに付ける小さなラベル。太字にはしない)
    labelBadge: {
      alignSelf: 'center',
      backgroundColor: colors.plusCtaBackground,
      borderColor: colors.primary,
      borderRadius: 6,
      borderWidth: 1,
      paddingHorizontal: 6,
      paddingVertical: 1,
    },
    labelBadgeText: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: '400',
      lineHeight: 15,
    },

    // Development flag banner
    developmentFlagBannerContainer: {
      alignItems: 'center',
      left: 0,
      position: 'absolute',
      right: 0,
      top: 0,
      zIndex: 20,
    },
    developmentFlagBannerText: {
      backgroundColor: colors.danger,
      borderBottomLeftRadius: 12,
      borderBottomRightRadius: 12,
      color: colors.primaryText,
      fontSize: 12,
      fontWeight: '900',
      overflow: 'hidden',
      paddingHorizontal: 12,
      paddingVertical: 5,
    },

    // Dynamic Island のイースターエッグ(島の真下に描く小さな島)。
    // 実機の Dynamic Island を模した要素なので、ライト/ダークに関係なく黒地に白文字の固定色にする。
    dynamicIslandEasterEgg: {
      alignItems: 'center',
      backgroundColor: '#000000',
      borderRadius: 16.5,
      flexDirection: 'row',
      gap: 6,
      justifyContent: 'center',
      overflow: 'hidden',
      paddingHorizontal: 10,
      position: 'absolute',
      zIndex: 9999,
    },
    dynamicIslandEasterEggIcon: {
      borderRadius: 5,
      height: 22,
      width: 22,
    },
    dynamicIslandEasterEggTextColumn: {
      justifyContent: 'center',
    },
    dynamicIslandEasterEggName: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '900',
      lineHeight: 15,
    },
    dynamicIslandEasterEggVersion: {
      color: '#FFFFFF',
      fontSize: 7,
      lineHeight: 9,
    },

    // Monthly report navigation (used in report screens)
    reportNavigationOverlay: {
      ...StyleSheet.absoluteFill,
      flexDirection: 'row',
      zIndex: 8,
    },
    reportNextZone: {
      flex: 1,
    },
    reportPreviousZone: {
      flex: 1,
    },
  } as const;
}

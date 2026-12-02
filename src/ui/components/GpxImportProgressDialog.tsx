import { Text, View } from 'react-native';

import type { AppStyles } from '@/ui/appStyles';
import type { AppTheme } from '@/theme/theme';
import { FIXED_MAP_UI_TEXT_PROPS, formatDistanceKilometers } from './dashboardScaling';
import { Dialog, DialogTitle } from './Dialog';
import { IndeterminateProgressBar } from './IndeterminateProgressBar';

/** GPXインポートの現在段階。 */
export type GpxImportProgressStage = 'selecting' | 'parsing' | 'saving' | 'refreshing';

export type GpxImportProgressDialogProps = {
  /** 表示状態。 */
  visible: boolean;
  /** 画面共通スタイル。 */
  styles: AppStyles;
  /** 配色テーマ（将来の拡張用）。 */
  theme: AppTheme;
  /** 表示する通算距離。取り込み開始時点の値に取り込み済み距離を加算して随時更新される。単位はm。 */
  odometerDistanceMeters: number;
  /** 現在の処理段階。 */
  stage: GpxImportProgressStage;
};

/**
 * GPXインポート処理中に表示する、閉じられないブロッキングダイアログ。
 * インポートが終わるまで他の操作（削除など）を防ぐ。
 */
export function GpxImportProgressDialog({ visible, styles, odometerDistanceMeters, stage }: GpxImportProgressDialogProps) {
  const [integer, decimal] = formatDistanceKilometers(odometerDistanceMeters).split('.');

  return (
    <Dialog
      visible={visible}
      title={getProgressTitle(stage)}
      dismissible={false}
      swipeToClose={false}
      styles={styles}
      onClose={() => undefined}
    >
      <View style={styles.gifRangeContent}>
        <Text style={styles.gifProgressBody}>取り込みが終わるまで少しお待ちください。画面を閉じないでください。</Text>
        <IndeterminateProgressBar styles={styles} animating={visible} />
        <View accessible accessibilityLabel={`通算距離 ${integer}.${decimal}キロメートル`} style={styles.gpxImportOdometer}>
          <Text {...FIXED_MAP_UI_TEXT_PROPS} style={styles.gpxImportOdometerLabel}>
            ODO
          </Text>
          <Text {...FIXED_MAP_UI_TEXT_PROPS} style={styles.gpxImportOdometerInteger}>
            {integer}
          </Text>
          <Text {...FIXED_MAP_UI_TEXT_PROPS} style={styles.gpxImportOdometerInteger}>
            .
          </Text>
          <Text {...FIXED_MAP_UI_TEXT_PROPS} style={styles.gpxImportOdometerDecimal}>
            {decimal}
          </Text>
          <Text {...FIXED_MAP_UI_TEXT_PROPS} style={styles.gpxImportOdometerUnit}>
            km
          </Text>
        </View>
      </View>
    </Dialog>
  );
}

/** 処理段階を待機中のユーザーへ分かりやすく伝える見出しを、改行してよい位置で区切った文節の配列で返す。 */
function getProgressTitle(stage: GpxImportProgressStage): DialogTitle {
  switch (stage) {
    case 'selecting':
      return ['GPXファイルを', '準備しています…'];
    case 'parsing':
      return ['GPXを', '解析しています…'];
    case 'saving':
      return ['GPXを', '保存しています…'];
    case 'refreshing':
      return ['表示を', '更新しています…'];
  }
}

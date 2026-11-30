import { Image, Platform, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AppStyles } from '@/ui/appStyles';
import { resolveDynamicIslandEasterEggFrame } from '@/ui/dynamicIslandEasterEggFrame';

export type DynamicIslandEasterEggProps = {
  /** アプリ共通スタイル。島の見た目は固定色のキーを使う。 */
  styles: AppStyles;
  /** 島に表示するアプリのバージョン。取れないときは null で、バージョンの行を出さない。 */
  appVersion: string | null;
};

/**
 * Dynamic Island の真下に、アプリのマーク・名前・バージョンを並べた小さな島を描くイースターエッグ。
 *
 * 実機では本物の島に隠れて見えず、スクリーンショットと App Switcher のサムネイルでだけ見える。
 * 表示の有無と位置は `resolveDynamicIslandEasterEggFrame` が決め、対象外の端末・向きでは何も描かない。
 * タップを奪わないよう pointerEvents を none にし、VoiceOver からも隠す。
 */
export function DynamicIslandEasterEgg({ styles, appVersion }: DynamicIslandEasterEggProps) {
  const { top } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const frame = resolveDynamicIslandEasterEggFrame({
    os: Platform.OS,
    isPad: Platform.OS === 'ios' && Platform.isPad,
    topInset: top,
    windowWidth: width,
    windowHeight: height,
  });

  if (!frame) return null;

  return (
    <View
      testID="dynamic-island-easter-egg"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.dynamicIslandEasterEgg, frame]}
    >
      <Image source={require('../../../assets/app.icon/Assets/icon-Strollia.png')} style={styles.dynamicIslandEasterEggIcon} />
      <View style={styles.dynamicIslandEasterEggTextColumn}>
        <Text style={styles.dynamicIslandEasterEggName} allowFontScaling={false}>
          すとろりあ
        </Text>
        {appVersion ? <Text style={styles.dynamicIslandEasterEggVersion} allowFontScaling={false}>{`Ver ${appVersion}`}</Text> : null}
      </View>
    </View>
  );
}

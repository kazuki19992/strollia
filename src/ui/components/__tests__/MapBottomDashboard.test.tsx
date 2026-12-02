import * as ReactNative from 'react-native';
import { Animated, StyleSheet } from 'react-native';
import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { lightTheme } from '@/theme/theme';
import { createStyles } from '@/ui/appStyles';
import {
  DASHBOARD_GROUP_MAX_WIDTH,
  DASHBOARD_WIDE_SCREEN_EDGE_INSET,
  DASHBOARD_WIDE_SCREEN_ALIGNMENT,
  getDashboardGroupStyle,
  getDashboardSafeAreaFrame,
  getDashboardScale,
  getScaledSpeedDialLayout,
  getSpeedMeterAppearance,
  getSpeedMeterArcStroke,
  MapBottomDashboard,
  METER_CLUSTER_BACKGROUND_PATH,
  SMALL_DASHBOARD_MIN_SCALE,
  SPEED_METER_ARC_CIRCUMFERENCE,
  SPEED_METER_ARC_RADIUS,
  SPEED_METER_ARC_STROKE_WIDTH,
} from '@/ui/components/MapBottomDashboard';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');

  return {
    Feather: Text,
    MaterialCommunityIcons: Text,
    MaterialIcons: Text,
  };
});

jest.mock('react-native-svg', () => {
  const { View } = require('react-native');

  return {
    __esModule: true,
    default: View,
    Circle: View,
    Path: View,
  };
});

afterEach(() => {
  jest.restoreAllMocks();
});

const styles = createStyles(lightTheme);

/** 下部ダッシュボードのテスト用propsを作る。 */
function createProps() {
  return {
    styles,
    theme: lightTheme,
    mapType: 'standard' as const,
    isFollowingUserLocation: false,
    recenterButtonOpacity: new Animated.Value(1),
    distance: 9_876_543_210,
    todayDistance: 9_876_540,
    currentSpeedKmh: 7,
    currentAreaLabel: { primary: '船橋市', secondary: '行田' },
    showPhotosOnMap: false,
    isUpdatingPhotoSetting: false,
    hasStayPlaces: true,
    showStayPlacesOnMap: true,
    onRecenterOnUserLocation: jest.fn(),
    onOpenDailyLogs: jest.fn(),
    onOpenAchievements: jest.fn(),
    onOpenMonthlyReport: jest.fn(),
    onOpenSettings: jest.fn(),
    onToggleMapType: jest.fn(),
    onUpdateShowPhotosOnMap: jest.fn().mockResolvedValue(undefined),
    onUpdateShowStayPlacesOnMap: jest.fn().mockResolvedValue(undefined),
  };
}

describe('マップ下部ダッシュボード', () => {
  test('速度計と距離帯の背景を単一パスで描く', () => {
    expect(METER_CLUSTER_BACKGROUND_PATH).toContain('H104');
    expect(METER_CLUSTER_BACKGROUND_PATH.match(/rgba/)).toBeNull();
  });

  test('速度計と長い距離表示をまとめて描画する', async () => {
    await render(<MapBottomDashboard {...createProps()} />);

    expect(screen.getByText('SPEED')).toBeTruthy();
    expect(screen.getByText('ODO')).toBeTruthy();
    expect(screen.getByText('9876543')).toBeTruthy();
    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.getByText('9876')).toBeTruthy();
    expect(screen.getByText('船橋市')).toBeTruthy();
  });

  test('速度と距離の指定桁数と市名6文字プラス市を固定文字サイズで表示する', async () => {
    await render(
      <MapBottomDashboard
        {...createProps()}
        currentAreaLabel={{ primary: 'つくばみらい市', secondary: null }}
        currentSpeedKmh={999}
        distance={98_765_432_100}
        todayDistance={9_876_540}
      />,
    );

    expect(screen.getByText('999')).toBeTruthy();
    expect(screen.getByText('98765432')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getByText('9876')).toBeTruthy();
    expect(screen.getByText('54')).toBeTruthy();
    expect(screen.getByText('つくばみらい市')).toBeTruthy();

    // allowFontScaling=false を持つ文字列テキストのみを検証する
    // allowFontScaling という非セマンティックな props の検証のため、container から host Text を集める
    const textNodes = screen.container.queryAll((node) => node.type === 'Text' && typeof node.props.children === 'string');
    expect(textNodes.length).toBeGreaterThan(0);
    expect(textNodes.every((node) => node.props.allowFontScaling === false)).toBe(true);
  });

  test('距離帯は市名6文字プラス市の7文字表示用の幅を確保する', () => {
    expect(styles.dashboardPlaceMetric.minWidth).toBeGreaterThanOrEqual(76);
    expect(styles.dashboardOdometerMetric.minWidth).toBeGreaterThanOrEqual(92);
    expect(styles.dashboardTodayMetric.minWidth).toBeGreaterThanOrEqual(56);
  });

  test('マップボタンから表示設定パネルを前面に開く', async () => {
    await render(<MapBottomDashboard {...createProps()} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    expect(screen.getByText('標準マップ')).toBeTruthy();
    expect(screen.getByText('航空写真')).toBeTruthy();
    expect(screen.getByText('マップ上に写真を表示')).toBeTruthy();
    expect(screen.getByText('マップ上に滞在場所を表示')).toBeTruthy();
    expect(screen.getByText('滞在場所のアイコンをマップ上に表示します')).toBeTruthy();
  });

  test('表示設定パネルは滞在場所ラベルを1行で表示できる幅を確保する', async () => {
    await render(<MapBottomDashboard {...createProps()} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    const panel = screen.container.queryAll((node) => StyleSheet.flatten(node.props.style)?.width === 336)[0];
    const stayPlacesLabel = screen.getByText('マップ上に滞在場所を表示');

    expect(StyleSheet.flatten(panel?.props.style).width).toBeGreaterThanOrEqual(330);
    expect(stayPlacesLabel.props.numberOfLines).toBe(1);
    expect(stayPlacesLabel.props.adjustsFontSizeToFit).toBe(true);
  });

  test('狭い画面では表示設定パネルをダッシュボードの親幅に収める', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 320, height: 667, scale: 2, fontScale: 1 });
    await render(<MapBottomDashboard {...createProps()} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    const panel = screen.container.queryAll((node) => StyleSheet.flatten(node.props.style)?.width === 304)[0];

    expect(panel).toBeDefined();
  });

  test('表示設定パネルを開いている間は背景のダッシュボード操作を無効化する', async () => {
    const props = createProps();
    await render(<MapBottomDashboard {...props} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    const scrim = screen.getByLabelText('マップ表示設定を閉じる');
    expect(StyleSheet.flatten(scrim.props.style).backgroundColor).toBe('rgba(0, 0, 0, 0.56)');

    await fireEvent.press(screen.getByLabelText('実績'));
    await fireEvent.press(screen.getByLabelText('現在地へ戻る'));
    await fireEvent.press(screen.getByLabelText('日ごとの記録'));
    await fireEvent.press(screen.getByLabelText('レポートを見る'));
    await fireEvent.press(screen.getByLabelText('設定'));

    expect(props.onOpenAchievements).not.toHaveBeenCalled();
    expect(props.onRecenterOnUserLocation).not.toHaveBeenCalled();
    expect(props.onOpenDailyLogs).not.toHaveBeenCalled();
    expect(props.onOpenMonthlyReport).not.toHaveBeenCalled();
    expect(props.onOpenSettings).not.toHaveBeenCalled();
  });

  test('ボタンを無効にしている間(月次レポートを開いている途中)は、すべてのボタンを押せない', async () => {
    const props = createProps();
    await render(<MapBottomDashboard {...props} areActionsDisabled />);

    await fireEvent.press(screen.getByLabelText('実績'));
    await fireEvent.press(screen.getByLabelText('現在地へ戻る'));
    await fireEvent.press(screen.getByLabelText('日ごとの記録'));
    await fireEvent.press(screen.getByLabelText('レポートを見る'));
    await fireEvent.press(screen.getByLabelText('設定'));
    await fireEvent.press(screen.getByLabelText('マップの表示'));

    expect(props.onOpenAchievements).not.toHaveBeenCalled();
    expect(props.onRecenterOnUserLocation).not.toHaveBeenCalled();
    expect(props.onOpenDailyLogs).not.toHaveBeenCalled();
    expect(props.onOpenMonthlyReport).not.toHaveBeenCalled();
    expect(props.onOpenSettings).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('マップ表示設定を閉じる')).toBeNull();
    expect(screen.getByLabelText('レポートを見る')).toBeDisabled();
    expect(screen.getByLabelText('マップの表示')).toBeDisabled();
  });

  test('表示設定パネルを開いたままボタンを無効にすると、パネルを閉じて中の操作もできなくする', async () => {
    const props = createProps();
    const { rerender } = await render(<MapBottomDashboard {...props} />);
    await fireEvent.press(screen.getByLabelText('マップの表示'));
    expect(screen.getByLabelText('マップ表示設定を閉じる')).toBeTruthy();

    await rerender(<MapBottomDashboard {...props} areActionsDisabled />);

    expect(screen.queryByLabelText('マップ表示設定を閉じる')).toBeNull();
    expect(screen.queryByText('航空写真')).toBeNull();
  });

  test('ボタンの無効を解除すると、また押せるようになる', async () => {
    const props = createProps();
    const { rerender } = await render(<MapBottomDashboard {...props} areActionsDisabled />);

    await rerender(<MapBottomDashboard {...props} areActionsDisabled={false} />);
    await fireEvent.press(screen.getByLabelText('レポートを見る'));

    expect(props.onOpenMonthlyReport).toHaveBeenCalledTimes(1);
  });

  test('表示設定パネルは暗幕をタップして閉じられる', async () => {
    await render(<MapBottomDashboard {...createProps()} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    await fireEvent.press(screen.getByLabelText('マップ表示設定を閉じる'));

    expect(screen.queryByText('マップ上に写真を表示')).toBeNull();
  });

  test('表示設定パネルはマップの表示ボタンを再度タップして閉じられる', async () => {
    await render(<MapBottomDashboard {...createProps()} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    await fireEvent.press(screen.getByLabelText('マップの表示'));

    expect(screen.queryByText('マップ上に写真を表示')).toBeNull();
  });

  test('滞在場所がない場合は表示設定パネルに滞在場所表示設定を出さない', async () => {
    await render(<MapBottomDashboard {...createProps()} hasStayPlaces={false} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    expect(screen.queryByText('マップ上に滞在場所を表示')).toBeNull();
  });

  test('表示設定パネルから滞在場所表示設定を切り替える', async () => {
    const props = createProps();
    await render(<MapBottomDashboard {...props} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });
    await fireEvent(screen.getByLabelText('マップ上に滞在場所を表示'), 'valueChange', false);

    expect(props.onUpdateShowStayPlacesOnMap).toHaveBeenCalledWith(false);
  });

  test('地図種別の選択中バッジはViewで装飾しTextは文字だけ描画する', async () => {
    await render(<MapBottomDashboard {...createProps()} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    const selectedLabel = screen.getByText('✓ 選択中');

    expect(selectedLabel).toBeTruthy();
    expect(selectedLabel.props.style).toEqual(styles.mapDisplayTypeSelectedBadgeText);
    // バッジ装飾用の View が mapDisplayTypeSelectedBadge スタイルを持っていることを確認する
    // container の host View から mapDisplayTypeSelectedBadge スタイルを持つものを探す
    const badgeView = screen.container.queryAll(
      (node) => node.type === 'View' && node.props.style != null && node.props.style === styles.mapDisplayTypeSelectedBadge,
    )[0];
    expect(badgeView).toBeTruthy();
  });

  test('速度リングを連続円弧で描画する', async () => {
    await render(<MapBottomDashboard {...createProps()} currentSpeedKmh={15} />);

    // testID で速度リング円弧を検索する
    const arc = screen.getByTestId('speed-meter-progress-arc', { includeHiddenElements: true });
    expect(arc.props.stroke).toBe('#39d9ff');
    expect(arc.props.strokeDashoffset).toBeCloseTo(SPEED_METER_ARC_CIRCUMFERENCE / 2);
  });

  test('小さい画面では現在地名に縮小許可を付けて描画する', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1 });

    await render(<MapBottomDashboard {...createProps()} currentAreaLabel={{ primary: 'つくばみらい市', secondary: null }} />);

    const place = screen.getByText('つくばみらい市');

    expect(place.props.adjustsFontSizeToFit).toBe(true);
    expect(place.props.minimumFontScale).toBeLessThan(1);
    expect(place.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ fontSize: expect.any(Number) })]));
  });

  test('小さい画面では速度リングの背景とSVGを同じ倍率で縮小する', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1 });

    await render(<MapBottomDashboard {...createProps()} />);

    const scale = getDashboardScale(375);
    const layout = getScaledSpeedDialLayout(scale);

    // testID でリング背景とSVGを検索する
    const ringBase = screen.getByTestId('speed-meter-ring-base', { includeHiddenElements: true });
    const arcSvg = screen.getByTestId('speed-meter-arc-svg', { includeHiddenElements: true });

    expect(ringBase.props.style).toEqual(expect.arrayContaining([expect.objectContaining(layout.ringBase)]));
    expect(arcSvg.props.style).toEqual(expect.arrayContaining([expect.objectContaining(layout.arcSvg)]));
  });
});

describe('マップ下部ダッシュボードの横幅上限', () => {
  test('上限幅は縦向きiPhoneの最大幅(440pt)から左右余白を除いた424ptちょうどで、縦向きiPhoneでは従来どおり画面幅に追従する', () => {
    // bottomDashboardは左右8ptずつ内側に置かれるため、幅440ptの画面での利用幅は424pt
    expect(DASHBOARD_GROUP_MAX_WIDTH).toBe(440 - 16);
  });

  test('縦向きiPhoneの幅では右端の追加余白を付けず従来表示のままにする', () => {
    for (const width of [320, 375, 393, 430, 440]) {
      expect(getDashboardGroupStyle(width)).toEqual({
        alignSelf: DASHBOARD_WIDE_SCREEN_ALIGNMENT,
        marginRight: 0,
        maxWidth: DASHBOARD_GROUP_MAX_WIDTH,
        width: '100%',
      });
    }
  });

  test('横長画面では右端に12ptの追加余白を付ける', () => {
    expect(DASHBOARD_WIDE_SCREEN_EDGE_INSET).toBe(12);
    expect(getDashboardGroupStyle(1024).marginRight).toBe(12);
    expect(getDashboardGroupStyle(820).marginRight).toBe(12);
  });

  test('上限幅に届く境目では余白を0から徐々に増やし、グループ幅を上限より縮めない', () => {
    // 幅446ptの画面は利用幅430ptで、上限424ptを6pt上回る分だけ余白にする
    expect(getDashboardGroupStyle(446).marginRight).toBe(6);
    expect(getDashboardGroupStyle(452).marginRight).toBe(12);
  });

  test('画面幅が不正な値なら余白を付けない', () => {
    expect(getDashboardGroupStyle(Number.NaN).marginRight).toBe(0);
    expect(getDashboardGroupStyle(0).marginRight).toBe(0);
  });

  test('横長画面では速度パネルとボタン群を上限幅に収め、右端に少し余白を空けて寄せる', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });

    await render(<MapBottomDashboard {...createProps()} />);

    const group = screen.getByTestId('map-bottom-dashboard-group');

    expect(StyleSheet.flatten(group.props.style)).toEqual(
      expect.objectContaining({ alignSelf: 'flex-end', marginRight: 12, maxWidth: DASHBOARD_GROUP_MAX_WIDTH, width: '100%' }),
    );
    // 上限幅のグループ内に現在地ボタン・マップ表示ボタン・ナビゲーションが収まっていること
    expect(within(group).getByLabelText('現在地へ戻る')).toBeTruthy();
    expect(within(group).getByLabelText('マップの表示')).toBeTruthy();
    expect(within(group).getByLabelText('設定')).toBeTruthy();
  });
});

describe('マップ下部ダッシュボードの速度帯', () => {
  test('大きい画面ではダッシュボード倍率を1に保つ', () => {
    expect(getDashboardScale(430)).toBe(1);
    expect(getDashboardScale(460)).toBe(1);
  });

  test('小さい画面ではダッシュボード倍率を下限まで縮小する', () => {
    expect(getDashboardScale(393)).toBeLessThan(1);
    expect(getDashboardScale(320)).toBe(SMALL_DASHBOARD_MIN_SCALE);
  });

  test('小さい画面の速度メーターはリングとSVGを同じ寸法に縮小する', () => {
    const scale = getDashboardScale(375);
    const layout = getScaledSpeedDialLayout(scale);

    expect(layout.dial.width).toBe(layout.arcSvg.width);
    expect(layout.dial.height).toBe(layout.arcSvg.height);
    expect(layout.ringBase.width).toBeCloseTo(100 * scale);
    expect(layout.ringBase.height).toBeCloseTo(100 * scale);
  });

  test('速度帯を30km/hと150km/hで切り替える', () => {
    const lowSpeed = getSpeedMeterAppearance(29.9, '#123456');
    const vehicleSpeed = getSpeedMeterAppearance(30, '#123456');
    const fastSpeed = getSpeedMeterAppearance(150, '#123456');

    expect(lowSpeed.color).toBe('#39d9ff');
    expect(lowSpeed.progressPercent).toBeCloseTo(99.67);
    expect(vehicleSpeed.color).toBe('#ffb22e');
    expect(vehicleSpeed.progressPercent).toBe(20);
    expect(fastSpeed.color).toBe('#ff75f6');
    expect(fastSpeed.progressPercent).toBe(37.5);
  });

  test('速度ゲージ進捗を0〜100%に収める', () => {
    expect(getSpeedMeterAppearance(0, '#123456').progressPercent).toBe(0);
    expect(getSpeedMeterAppearance(999, '#123456').progressPercent).toBe(100);
  });

  test('速度帯ごとの完全円速度で進捗を計算する', () => {
    expect(getSpeedMeterAppearance(15, '#123456').progressPercent).toBe(50);
    expect(getSpeedMeterAppearance(29.9, '#123456').progressPercent).toBeCloseTo(99.67);
    expect(getSpeedMeterAppearance(30, '#123456').progressPercent).toBe(20);
    expect(getSpeedMeterAppearance(100, '#123456').progressPercent).toBeCloseTo(66.67);
    expect(getSpeedMeterAppearance(150, '#123456').progressPercent).toBe(37.5);
    expect(getSpeedMeterAppearance(400, '#123456').progressPercent).toBe(100);
    expect(getSpeedMeterAppearance(500, '#123456').progressPercent).toBe(100);
  });

  test('連続円弧のdash値を0〜100%に丸めて計算する', () => {
    expect(getSpeedMeterArcStroke(0)).toEqual({
      strokeDasharray: SPEED_METER_ARC_CIRCUMFERENCE,
      strokeDashoffset: SPEED_METER_ARC_CIRCUMFERENCE,
    });
    expect(getSpeedMeterArcStroke(50).strokeDashoffset).toBeCloseTo(SPEED_METER_ARC_CIRCUMFERENCE / 2);
    expect(getSpeedMeterArcStroke(100).strokeDashoffset).toBe(0);
    expect(getSpeedMeterArcStroke(150).strokeDashoffset).toBe(0);
    expect(getSpeedMeterArcStroke(-20).strokeDashoffset).toBe(SPEED_METER_ARC_CIRCUMFERENCE);
  });

  test('連続円弧の外径を黒い背景リングに合わせる', () => {
    expect(SPEED_METER_ARC_RADIUS + SPEED_METER_ARC_STROKE_WIDTH / 2).toBeCloseTo(49.5);
  });
});

describe('マップ下部ダッシュボードのセーフエリア', () => {
  test('左右のセーフエリアの分だけ利用幅を減らし、左右余白8ptをセーフエリアの内側に取る', () => {
    expect(getDashboardSafeAreaFrame(951, { left: 0, right: 62 })).toEqual({ contentWidth: 889, left: 8, right: 70 });
    expect(getDashboardSafeAreaFrame(852, { left: 59, right: 59 })).toEqual({ contentWidth: 734, left: 67, right: 67 });
  });

  test('セーフエリアが無い縦向きiPhoneでは従来どおり左右8ptで画面幅いっぱいを使う', () => {
    expect(getDashboardSafeAreaFrame(393, { left: 0, right: 0 })).toEqual({ contentWidth: 393, left: 8, right: 8 });
  });

  test('Duoのように右端にシステムの縦バーがある画面では、速度パネルとボタン群を縦バーの内側に置く', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 951, height: 669, scale: 3, fontScale: 1 });

    await render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 951, height: 669 }, insets: { top: 0, left: 0, right: 62, bottom: 20 } }}
      >
        <MapBottomDashboard {...createProps()} />
      </SafeAreaProvider>,
    );

    const dashboard = screen.getByTestId('map-bottom-dashboard');
    const group = screen.getByTestId('map-bottom-dashboard-group');

    expect(StyleSheet.flatten(dashboard.props.style)).toEqual(expect.objectContaining({ left: 8, right: 70 }));
    // グループの右余白もセーフエリアを除いた利用幅(889pt)で判定する
    expect(StyleSheet.flatten(group.props.style)).toEqual(expect.objectContaining(getDashboardGroupStyle(889)));
  });

  test('表示設定パネルの幅も左右のセーフエリアを除いた利用幅に収める', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 400, height: 844, scale: 3, fontScale: 1 });

    await render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 844 }, insets: { top: 0, left: 59, right: 59, bottom: 0 } }}
      >
        <MapBottomDashboard {...createProps()} />
      </SafeAreaProvider>,
    );

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    // パネル要素はaccessibilityLabelを持たないため、幅でホスト要素を検索する。
    // 利用幅282pt(400 - 59 - 59)から左右余白16ptを除いた266ptになり、画面幅基準の384ptにはならない
    const findPanelWithWidth = (width: number) =>
      screen.container.queryAll((node) => StyleSheet.flatten(node.props.style)?.width === width);

    expect(findPanelWithWidth(266)).toHaveLength(1);
    expect(findPanelWithWidth(384)).toHaveLength(0);
  });

  test('SafeAreaProviderの外で描画された場合はセーフエリア0として従来どおり描く', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 393, height: 852, scale: 3, fontScale: 1 });

    await render(<MapBottomDashboard {...createProps()} />);

    expect(StyleSheet.flatten(screen.getByTestId('map-bottom-dashboard').props.style)).toEqual(
      expect.objectContaining({ left: 8, right: 8 }),
    );
  });
});

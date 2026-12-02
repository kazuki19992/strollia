import { Platform, StyleSheet, Animated } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';

import { NUMERIC_DISPLAY_FONT } from '@/theme/fonts';
import { lightTheme } from '@/theme/theme';
import { createStyles } from '@/ui/appStyles';
import type { StayPlace } from '@/features/stayPlaces/stayPlaceTypes';
import {
  formatDistanceKilometers,
  formatSpeedKmh,
  getSpeedMeterAppearance,
  getSpeedMeterArcStroke,
  SPEED_METER_ARC_CIRCUMFERENCE,
} from '@/ui/components/MapBottomDashboard';
import { MapScreen } from '@/ui/components/MapScreen';
import { PHOTO_LIBRARY_SCANNING_MESSAGE } from '@/ui/appText';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');

  return {
    AntDesign: Text,
    Entypo: Text,
    Feather: Text,
    MaterialCommunityIcons: Text,
    MaterialIcons: Text,
  };
});

/** Polygonのレンダー回数。メモ化でPolygon要素が作り直されないことの検証に使う。 */
const mockPolygonRenderCount = { current: 0 };

jest.mock('react-native-maps', () => {
  const React = require('react');
  type MockMapComponentProps = Record<string, unknown> & { children?: unknown };
  const MapViewMock = (props: MockMapComponentProps) => React.createElement('MapView', props, props.children);
  const MarkerMock = (props: MockMapComponentProps) => React.createElement('Marker', props, props.children);
  const PolygonMock = (props: MockMapComponentProps) => {
    mockPolygonRenderCount.current += 1;
    return React.createElement('Polygon', props, props.children);
  };
  const PolylineMock = (props: MockMapComponentProps) => React.createElement('Polyline', props, props.children);

  return {
    __esModule: true,
    default: MapViewMock,
    Marker: MarkerMock,
    Polygon: PolygonMock,
    Polyline: PolylineMock,
  };
});

jest.mock('@/ui/components/PhotoClusterMarker', () => ({
  PhotoClusterMarker: () => null,
}));

jest.mock('@/ui/components/StayPlaceMapMarker', () => {
  const { Pressable, Text } = require('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  return {
    StayPlaceMapMarker: ({ place, onPress }: { place: StayPlace; onPress: (place: StayPlace) => void }) => (
      <Pressable accessibilityLabel={`${place.name}を開く`} accessibilityRole="button" onPress={() => onPress(place)}>
        <Text>{place.name}</Text>
      </Pressable>
    ),
  };
});

jest.mock('@/ui/components/Dialog', () => {
  const { View } = require('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  return {
    Dialog: ({ children, visible }: { children: React.ReactNode; visible: boolean }) => (visible ? <View>{children}</View> : null),
  };
});

const styles = createStyles(lightTheme);

/** 地図画面テスト用の既定propsを作る。 */
function createProps() {
  return {
    mapRef: { current: null },
    styles: styles as never,
    theme: lightTheme,
    initialRegion: { latitude: 35, longitude: 139, latitudeDelta: 0.01, longitudeDelta: 0.01 },
    mapType: 'standard' as const,
    userLocationIcon: { useNativeUserLocation: true, customIconId: null, customImageUri: null },
    isFollowingUserLocation: true,
    userCoordinate: null,
    visitedGridCells: [],
    gridOverlayOpacity: 0.3,
    showPhotosOnMap: false,
    isUpdatingPhotoSetting: false,
    photoClusters: [],
    activeStayPlaces: null as StayPlace[] | null,
    hasStayPlaces: true,
    showStayPlacesOnMap: true,
    hasAnyLocationPoints: false,
    hasRequiredPermission: true,
    isWhileInUseOnlyMode: false,
    shouldOpenSettingsForPermission: false,
    photoErrorMessage: null,
    isLoadingPhotos: false,
    isScanningPhotoLibrary: false,
    photoScanMetricsLines: null as string[] | null,
    distance: 1234,
    todayDistance: 456,
    currentSpeedKmh: 7,
    currentAreaLabel: { primary: '千代田区', secondary: '神田' },
    recenterButtonOpacity: new Animated.Value(0),
    onMapReady: jest.fn(),
    onUserLocationChange: jest.fn(),
    onPanDrag: jest.fn(),
    onRegionChangeComplete: jest.fn(),
    onRegionChange: jest.fn(),
    onPhotoClusterPress: jest.fn(),
    onOpenDailyLogs: jest.fn(),
    onOpenAchievements: jest.fn(),
    onOpenMonthlyReport: jest.fn(),
    onToggleMapType: jest.fn(),
    onUpdateShowPhotosOnMap: jest.fn().mockResolvedValue(undefined),
    onUpdateShowStayPlacesOnMap: jest.fn().mockResolvedValue(undefined),
    onOpenSettings: jest.fn(),
    onRequestLocationPermission: jest.fn(),
    onRecenterOnUserLocation: jest.fn(),
    onCustomIconError: jest.fn(),
  };
}

/**
 * テスト中のツリーから、ホスト要素の型名が一致する要素をすべて取得する共有ヘルパー。
 * RNTL v14 で UNSAFE_getAllByType / UNSAFE_getAllByProps が廃止されたため、container から検索する。
 * react-native-maps のモックは 'MapView' / 'Marker' などの型名でホスト要素を描画する。
 */
function getAllHostByType(type: string) {
  return screen.container.queryAll((node) => node.type === type);
}

/** ホスト要素の型名が一致する要素がちょうど1つであることを確認して返す(旧 UNSAFE_getByType 相当)。 */
function getSingleHostByType(type: string) {
  const nodes = getAllHostByType(type);
  expect(nodes).toHaveLength(1);
  return nodes[0];
}

/** テスト中のツリーから MapView 要素を取得する共有ヘルパー。 */
function getMapView() {
  return getAllHostByType('MapView')[0];
}

describe('地図画面 MapScreen', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('上部ステータスやメニューを地図上に表示しない', async () => {
    await render(<MapScreen {...createProps()} />);

    expect(screen.getByText('千代田区')).toBeTruthy();
    expect(screen.getByText('神田')).toBeTruthy();
    expect(screen.queryByText('🚶 徒歩で移動中...')).toBeNull();
    expect(screen.queryByText('メニュー')).toBeNull();
  });

  describe('年間レポートのふりかえりボタン', () => {
    test('年間レポートがないときはボタンを表示しない', async () => {
      await render(<MapScreen {...createProps()} />);

      expect(screen.queryByText('ふりかえり')).toBeNull();
    });

    test('年間レポートがあるときだけボタンを表示する', async () => {
      await render(<MapScreen {...createProps()} isAnnualReportAvailable annualReportDaysLeft={5} onOpenAnnualReport={jest.fn()} />);

      expect(screen.getByText('ふりかえり')).toBeTruthy();
    });

    test('通常フローの先頭に置かれ、後続の写真ステータス帯の上に表示される(絶対配置ではない)', async () => {
      await render(
        <MapScreen
          {...createProps()}
          showPhotosOnMap
          isLoadingPhotos
          isAnnualReportAvailable
          annualReportDaysLeft={5}
          onOpenAnnualReport={jest.fn()}
        />,
      );

      // ボタンから上のオーバーレイ(SafeAreaView)までの祖先に絶対配置がないこと。
      // 絶対配置だとSafeAreaViewのinsetが効かず、iOSでステータスバーの下に潜る
      let node = screen.getByText('ふりかえり').parent;
      let checked = 0;
      while (node && String(node.type) !== 'SafeAreaView') {
        expect(StyleSheet.flatten(node.props.style)?.position).not.toBe('absolute');
        checked += 1;
        node = node.parent;
      }
      expect(node).not.toBeNull();
      expect(checked).toBeGreaterThan(0);
    });

    test('バッジに残り日数を表示し、アクセシビリティラベルにも含める', async () => {
      await render(<MapScreen {...createProps()} isAnnualReportAvailable annualReportDaysLeft={12} onOpenAnnualReport={jest.fn()} />);

      expect(screen.getByText('あと12日')).toBeTruthy();
      expect(screen.getByLabelText('年間レポートをふりかえる（あと12日）')).toBeTruthy();
    });

    test('押すと年間レポートを開くハンドラを呼ぶ', async () => {
      const onOpenAnnualReport = jest.fn();
      await render(
        <MapScreen {...createProps()} isAnnualReportAvailable annualReportDaysLeft={3} onOpenAnnualReport={onOpenAnnualReport} />,
      );

      await fireEvent.press(screen.getByLabelText('年間レポートをふりかえる（あと3日）'));

      expect(onOpenAnnualReport).toHaveBeenCalledTimes(1);
    });

    test('地図表示設定パネルを開いている間は押せず、閉じると再び押せる', async () => {
      const onOpenAnnualReport = jest.fn();
      await render(
        <MapScreen {...createProps()} isAnnualReportAvailable annualReportDaysLeft={3} onOpenAnnualReport={onOpenAnnualReport} />,
      );

      await fireEvent.press(screen.getByLabelText('マップの表示'));
      await fireEvent.press(screen.getByLabelText('年間レポートをふりかえる（あと3日）'));
      expect(onOpenAnnualReport).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByLabelText('マップ表示設定を閉じる'));
      await fireEvent.press(screen.getByLabelText('年間レポートをふりかえる（あと3日）'));
      expect(onOpenAnnualReport).toHaveBeenCalledTimes(1);
    });
  });

  test('有効な滞在場所のマーカーをタップするとアイコン・太字の名前・非表示範囲を表示する', async () => {
    const place: StayPlace = {
      id: 1,
      name: '自宅',
      iconHexcode: '1F3E0',
      latitude: 35,
      longitude: 139,
      privacyRadiusMeters: 1000,
      createdAt: '2026-08-20T00:00:00.000Z',
      updatedAt: '2026-08-20T00:00:00.000Z',
    };
    await render(<MapScreen {...createProps()} activeStayPlaces={[place]} />);

    await fireEvent.press(screen.getByLabelText('自宅を開く'));

    const name = screen.getAllByText('自宅').at(-1);
    expect(name).toBeDefined();
    expect(StyleSheet.flatten(name!.props.style)).toMatchObject({ fontWeight: '700' });
    expect(screen.getByLabelText('家のTwemojiアイコン')).toBeTruthy();
    expect(screen.getByText('非表示範囲: 1km')).toBeTruthy();
  });

  test('滞在場所表示設定がOFFの場合は有効な滞在場所のマーカーを表示しない', async () => {
    const place: StayPlace = {
      id: 1,
      name: '自宅',
      iconHexcode: '1F3E0',
      latitude: 35,
      longitude: 139,
      privacyRadiusMeters: 1000,
      createdAt: '2026-08-20T00:00:00.000Z',
      updatedAt: '2026-08-20T00:00:00.000Z',
    };

    await render(<MapScreen {...createProps()} activeStayPlaces={[place]} showStayPlacesOnMap={false} />);

    expect(screen.queryByLabelText('自宅を開く')).toBeNull();
  });

  test('走査中は保存済み写真を表示したまま、走査中であることを控えめに知らせる', async () => {
    await render(<MapScreen {...createProps()} showPhotosOnMap isLoadingPhotos={false} isScanningPhotoLibrary />);

    expect(screen.getByText(PHOTO_LIBRARY_SCANNING_MESSAGE)).toBeTruthy();
    expect(screen.queryByText('ジオタグ付き写真を読み込んでいます...')).toBeNull();
  });

  test('キャッシュ検索中は走査中の案内を重ねて出さない', async () => {
    await render(<MapScreen {...createProps()} showPhotosOnMap isLoadingPhotos isScanningPhotoLibrary />);

    expect(screen.getByText('ジオタグ付き写真を読み込んでいます...')).toBeTruthy();
    expect(screen.queryByText(PHOTO_LIBRARY_SCANNING_MESSAGE)).toBeNull();
  });

  test('写真表示がOFFなら走査中でも案内を出さない', async () => {
    await render(<MapScreen {...createProps()} showPhotosOnMap={false} isScanningPhotoLibrary />);

    expect(screen.queryByText(PHOTO_LIBRARY_SCANNING_MESSAGE)).toBeNull();
  });

  test('計測表示行が無い場合は写真走査の計測結果を表示しない', async () => {
    // 計測フラグが無効なとき(=通常のユーザー)は行が渡されない。既存の見た目を変えないこと
    await render(<MapScreen {...createProps()} showPhotosOnMap isLoadingPhotos={false} />);

    expect(screen.queryByText(/走査 /)).toBeNull();
    expect(screen.queryByText(/メタデータ /)).toBeNull();
  });

  test('計測表示行がある場合は写真走査の計測結果を帯に表示する', async () => {
    const lines = ['走査 2000件 / ジオタグ 143件 / 失敗 2件', 'メタデータ 0.3s / 位置 11.8s / 保存 1.2s / 合計 13.3s'];
    await render(<MapScreen {...createProps()} showPhotosOnMap photoScanMetricsLines={lines} />);

    expect(screen.getByText(lines[0])).toBeTruthy();
    expect(screen.getByText(lines[1])).toBeTruthy();
  });

  test('計測結果はスクリーンショットで読める文字サイズで表示する', async () => {
    const lines = ['走査 2000件 / ジオタグ 143件 / 失敗 2件'];
    await render(<MapScreen {...createProps()} showPhotosOnMap photoScanMetricsLines={lines} />);

    const metricsText = screen.getByText(lines[0]);
    expect(StyleSheet.flatten(metricsText.props.style).fontSize).toBeGreaterThanOrEqual(14);
  });

  test('記録状態とスピードメーターを表示する', async () => {
    await render(<MapScreen {...createProps()} />);

    expect(screen.getByText('SPEED')).toBeTruthy();
    expect(screen.getByText('ODO')).toBeTruthy();
  });

  test('ODOメーターの数値に7セグフォントを使う', async () => {
    await render(<MapScreen {...createProps()} />);

    // fontFamily という非セマンティックな props を検証するため、ホスト Text 要素を型名で検索する
    const allTexts = getAllHostByType('Text');
    const distanceText = allTexts.find((node) => node.props.children === '1');
    const dotText = allTexts.find((node) => node.props.children === '.');
    const decimalText = allTexts.find((node) => node.props.children === '23');

    expect(distanceText).toBeDefined();
    expect(dotText).toBeDefined();
    expect(decimalText).toBeDefined();
    expect(StyleSheet.flatten(distanceText!.props.style)?.fontFamily).toBe(NUMERIC_DISPLAY_FONT);
    expect(StyleSheet.flatten(dotText!.props.style)?.fontSize).toBe(StyleSheet.flatten(distanceText!.props.style)?.fontSize);
    expect(StyleSheet.flatten(decimalText!.props.style)?.fontFamily).toBe(NUMERIC_DISPLAY_FONT);
    expect(StyleSheet.flatten(decimalText!.props.style)?.fontSize).toBeLessThan(
      StyleSheet.flatten(distanceText!.props.style)?.fontSize ?? 0,
    );
  });

  test('下部ダッシュボードに今日の距離と操作ボタンを表示する', async () => {
    await render(<MapScreen {...createProps()} />);

    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
    expect(screen.getAllByText('.').length).toBeGreaterThan(0);
    expect(screen.getByText('46')).toBeTruthy();
    expect(screen.getByLabelText('日ごとの記録')).toBeTruthy();
    expect(screen.getByLabelText('マップの表示')).toBeTruthy();
  });

  test('下部距離帯はODOへ広い幅を割り当てる', () => {
    expect(StyleSheet.flatten(styles.dashboardOdometerMetric)?.minWidth).toBeGreaterThan(
      StyleSheet.flatten(styles.dashboardTodayMetric)?.minWidth ?? 0,
    );
  });

  test('距離値は右端固定で指定桁数用の幅を確保する', () => {
    expect(StyleSheet.flatten(styles.speedometerDistanceValueRow)?.justifyContent).toBe('flex-end');
    expect(StyleSheet.flatten(styles.dashboardOdometerMetric)?.minWidth).toBeGreaterThanOrEqual(92);
    expect(StyleSheet.flatten(styles.dashboardTodayMetric)?.minWidth).toBeGreaterThanOrEqual(56);
    expect(StyleSheet.flatten(styles.dashboardPlaceMetric)?.minWidth).toBeGreaterThanOrEqual(76);
    expect(StyleSheet.flatten(styles.dashboardPlaceMetric)?.minWidth).toBeLessThan(96);
  });

  test('地図オーバーレイの文言はシステム文字サイズで拡大しない', async () => {
    await render(<MapScreen {...createProps()} hasRequiredPermission={false} />);

    // allowFontScaling という非セマンティックな props を検証するため、ホスト Text 要素を型名で検索する
    const overlayTexts = getAllHostByType('Text').filter((node) =>
      ['まだ足あとがありません', '位置情報の常時許可が必要です', '続ける'].includes(node.props.children as string),
    );
    expect(overlayTexts).toHaveLength(3);
    expect(overlayTexts.every((node) => node.props.allowFontScaling === false)).toBe(true);
  });

  test('ボタンを無効にしている間(月次レポートを開いている途中)は、ふりかえり・権限・ダッシュボードのボタンを押せない', async () => {
    const props = createProps();
    const onOpenAnnualReport = jest.fn();
    await render(
      <MapScreen
        {...props}
        areActionsDisabled
        hasRequiredPermission={false}
        isAnnualReportAvailable
        annualReportDaysLeft={3}
        onOpenAnnualReport={onOpenAnnualReport}
      />,
    );

    await fireEvent.press(screen.getByLabelText('年間レポートをふりかえる（あと3日）'));
    await fireEvent.press(screen.getByLabelText('続ける'));
    await fireEvent.press(screen.getByLabelText('レポートを見る'));

    expect(onOpenAnnualReport).not.toHaveBeenCalled();
    expect(props.onRequestLocationPermission).not.toHaveBeenCalled();
    expect(props.onOpenMonthlyReport).not.toHaveBeenCalled();
  });

  test('ボタンの無効を解除すると、ふりかえり・権限のボタンをまた押せる', async () => {
    const props = createProps();
    const onOpenAnnualReport = jest.fn();
    const element = (disabled: boolean) => (
      <MapScreen
        {...props}
        areActionsDisabled={disabled}
        hasRequiredPermission={false}
        isAnnualReportAvailable
        annualReportDaysLeft={3}
        onOpenAnnualReport={onOpenAnnualReport}
      />
    );
    const { rerender } = await render(element(true));

    await rerender(element(false));
    await fireEvent.press(screen.getByLabelText('年間レポートをふりかえる（あと3日）'));
    await fireEvent.press(screen.getByLabelText('続ける'));

    expect(onOpenAnnualReport).toHaveBeenCalledTimes(1);
    expect(props.onRequestLocationPermission).toHaveBeenCalledTimes(1);
  });

  test('アプリ起動中のみ記録モードでは権限エラーパネルを表示しない', async () => {
    await render(<MapScreen {...createProps()} hasRequiredPermission={false} isWhileInUseOnlyMode={true} />);

    expect(screen.queryByText('位置情報の常時許可が必要です')).toBeNull();
  });

  test('権限が無くアプリ起動中のみ記録モードでもない場合は権限エラーパネルを表示する', async () => {
    await render(<MapScreen {...createProps()} hasRequiredPermission={false} isWhileInUseOnlyMode={false} />);

    expect(screen.getByText('位置情報の常時許可が必要です')).toBeTruthy();
  });

  test('レポート操作にはHistoryアイコンを使う', async () => {
    await render(<MapScreen {...createProps()} />);

    // name という非セマンティックな props でアイコンを検索するため、container からホスト要素を検索する
    const historyIcons = screen.container.queryAll((node) => node.props.name === 'history');
    expect(historyIcons.length).toBeGreaterThan(0);
  });

  test('マップ表示ボタンから写真表示設定を開く', async () => {
    await render(<MapScreen {...createProps()} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('マップの表示'));
    });

    expect(screen.getByText('標準マップ')).toBeTruthy();
    expect(screen.getByText('航空写真')).toBeTruthy();
    expect(screen.getByText('マップ上に写真を表示')).toBeTruthy();
  });

  test('現在地アイコンは常に白で表示する', async () => {
    await render(<MapScreen {...createProps()} />);

    // color という非セマンティックな props でアイコンを検索するため、container からホスト要素を検索する
    const navigationIcons = screen.container.queryAll((node) => node.props.name === 'navigation');
    expect(navigationIcons.length).toBeGreaterThan(0);
    expect(navigationIcons[0].props.color).toBe('#ffffff');
  });

  test('下部レポートボタンを押すと月次レポートを開く', async () => {
    const props = createProps();
    await render(<MapScreen {...props} />);

    await act(async () => {
      await fireEvent.press(screen.getByLabelText('レポートを見る'));
    });

    expect(props.onOpenMonthlyReport).toHaveBeenCalledTimes(1);
  });

  test('メインマップではPolylineを描画しない', async () => {
    await render(<MapScreen {...createProps()} />);

    // coordinates という非セマンティックな props で Polyline を検索するため、container からホスト要素を検索する
    const polylines = screen.container.queryAll((node) => Array.isArray(node.props.coordinates));
    expect(polylines).toHaveLength(0);
  });

  test('visited grid overlayをPolygonで描く', async () => {
    await render(
      <MapScreen
        {...createProps()}
        visitedGridCells={[
          {
            id: '100:1:2:1x1',
            coordinates: [
              { latitude: 35, longitude: 139 },
              { latitude: 35, longitude: 139.001 },
              { latitude: 35.001, longitude: 139.001 },
              { latitude: 35.001, longitude: 139 },
            ],
            fillColor: 'rgba(0, 150, 136, 0.3)',
            strokeColor: 'rgba(0, 150, 136, 0)',
            strokeWidth: 0,
          },
        ]}
      />,
    );

    // testID でグリッドセルを検索し、fillColor を持つホスト要素に絞り込む
    const gridCells = screen.getAllByTestId('visited-grid-cell').filter((node) => node.props.fillColor);
    expect(gridCells.length).toBeGreaterThan(0);
    expect(gridCells[0].props.fillColor).toBe('rgba(0, 150, 136, 0.3)');
    expect(gridCells[0].props.strokeWidth).toBe(0);
  });

  test('Apple MapsのLegal位置指定はデフォルトに任せmapPaddingだけ再描画で同じ参照を使う', async () => {
    const props = createProps();
    const { rerender } = await render(<MapScreen {...props} />);

    // getMapView を使うのは MapView という非セマンティックな型を props で検索するため
    const mapViewBefore = getMapView();
    const firstMapPadding = mapViewBefore!.props.mapPadding;

    await act(async () => {
      await rerender(<MapScreen {...props} gridOverlayOpacity={0.4} />);
    });

    const mapViewAfter = getMapView();
    expect(mapViewBefore!.props.legalLabelInsets).toBeUndefined();
    expect(firstMapPadding).toEqual({ bottom: 128, left: 0, right: 0, top: 8 });
    expect(mapViewAfter!.props.legalLabelInsets).toBeUndefined();
    expect(mapViewAfter!.props.mapPadding).toBe(firstMapPadding);
  });

  test('カスタムアイコン時はOS標準の現在地ドットを隠す', async () => {
    await render(
      <MapScreen
        {...createProps()}
        userLocationIcon={{ useNativeUserLocation: false, customIconId: 'walker' as const, customImageUri: null }}
        userCoordinate={{ latitude: 35, longitude: 139 }}
      />,
    );

    // getMapView を使うのは MapView の showsUserLocation という非セマンティックな props を検証するため
    const mapView = getMapView();
    expect(mapView!.props.showsUserLocation).toBe(false);
  });

  test('カスタム現在地アイコンは滞在場所マーカーより前面に表示する', async () => {
    await render(
      <MapScreen
        {...createProps()}
        userLocationIcon={{ useNativeUserLocation: false, customIconId: 'walker' as const, customImageUri: null }}
        userCoordinate={{ latitude: 35, longitude: 139 }}
      />,
    );

    // 型名 'Marker' のホスト要素を使うのは Marker の zIndex という非セマンティックなpropsを検証するため
    const marker = getAllHostByType('Marker')[0];
    expect(marker!.props.zIndex).toBe(4);
  });

  test('OS標準アイコン時はOS標準の現在地ドットを表示する', async () => {
    await render(
      <MapScreen {...createProps()} userLocationIcon={{ useNativeUserLocation: true, customIconId: null, customImageUri: null }} />,
    );

    // getMapView を使うのは MapView の showsUserLocation という非セマンティックな props を検証するため
    const mapView = getMapView();
    expect(mapView!.props.showsUserLocation).toBe(true);
  });

  test('OS標準の現在地ボタン(Android)は非表示にする（アプリ独自の現在地ボタンを使うため）', async () => {
    await render(<MapScreen {...createProps()} />);

    // getMapView を使うのは MapView の showsMyLocationButton という非セマンティックな props を検証するため
    const mapView = getMapView();
    expect(mapView!.props.showsMyLocationButton).toBe(false);
  });

  test('Androidでは操作中のonRegionChangeでも表示範囲を更新する（エリア拡大の追従を速くするため）', async () => {
    const osReplaced = jest.replaceProperty(Platform, 'OS', 'android');
    const props = createProps();

    try {
      await render(<MapScreen {...props} />);
      // getMapView を使うのは MapView の onRegionChange という非セマンティックな props を検証するため
      const mapView = getMapView();
      expect(mapView!.props.onRegionChange).toBe(props.onRegionChange);
    } finally {
      osReplaced.restore();
    }
  });

  test('iOSでは操作中のonRegionChangeは渡さない（既存挙動を維持しiOSに影響を与えない）', async () => {
    const osReplaced = jest.replaceProperty(Platform, 'OS', 'ios');

    try {
      await render(<MapScreen {...createProps()} />);
      // getMapView を使うのは MapView の onRegionChange という非セマンティックな props を検証するため
      const mapView = getMapView();
      expect(mapView!.props.onRegionChange).toBeUndefined();
    } finally {
      osReplaced.restore();
    }
  });

  test('customImageUri があるとき Image コンポーネントで円表示する', async () => {
    await render(
      <MapScreen
        {...createProps()}
        userLocationIcon={{ useNativeUserLocation: false, customIconId: null, customImageUri: 'file:///tmp/icon.png' }}
        userCoordinate={{ latitude: 35, longitude: 139 }}
      />,
    );

    // Image という型で要素を検索するため、ホスト要素の型名で唯一の Image を取得する
    const image = getSingleHostByType('Image');
    expect(image.props.source).toEqual({ uri: 'file:///tmp/icon.png' });
  });

  test('カスタム画像エラー時に onCustomIconError を呼ぶ', async () => {
    const onCustomIconError = jest.fn();
    await render(
      <MapScreen
        {...createProps()}
        userLocationIcon={{ useNativeUserLocation: false, customIconId: null, customImageUri: 'file:///tmp/icon.png' }}
        userCoordinate={{ latitude: 35, longitude: 139 }}
        onCustomIconError={onCustomIconError}
      />,
    );

    // Image という型で要素を検索するため、ホスト要素の型名で唯一の Image を取得する
    const image = getSingleHostByType('Image');
    await fireEvent(image, 'error');

    expect(onCustomIconError).toHaveBeenCalledTimes(1);
  });

  test('カスタム画像マーカーは初回tracksViewChangesがtrueで画像ロード後にfalseになる', async () => {
    await render(
      <MapScreen
        {...createProps()}
        userLocationIcon={{ useNativeUserLocation: false, customIconId: null, customImageUri: 'file:///tmp/icon.png' }}
        userCoordinate={{ latitude: 35, longitude: 139 }}
      />,
    );

    // 型名 'Marker' のホスト要素を使うのは Marker の tracksViewChanges という非セマンティックな props を検証するため
    const marker = getAllHostByType('Marker')[0];
    expect(marker!.props.tracksViewChanges).toBe(true);

    // Image という型で要素を検索するため、ホスト要素の型名で唯一の Image を取得する
    const image = getSingleHostByType('Image');
    await fireEvent(image, 'load');

    const updatedMarker = getAllHostByType('Marker')[0];
    expect(updatedMarker!.props.tracksViewChanges).toBe(false);
  });

  describe('Visited Gridの再描画抑制', () => {
    /** テスト用のvisited grid描画データ。参照を固定して渡すためテスト内で一度だけ作る。 */
    function makeVisitedGridCells() {
      return [
        {
          id: '100:1:1',
          coordinates: [
            { latitude: 35, longitude: 139 },
            { latitude: 35.001, longitude: 139 },
            { latitude: 35.001, longitude: 139.001 },
            { latitude: 35, longitude: 139.001 },
          ],
          fillColor: 'rgba(31, 122, 92, 0.3)',
          strokeColor: 'rgba(31, 122, 92, 0)',
          strokeWidth: 0,
        },
      ];
    }

    beforeEach(() => {
      mockPolygonRenderCount.current = 0;
    });

    test('visitedGridCellsが同じ参照なら、他のpropsが変わってもPolygonを再レンダーしない', async () => {
      // 追従モード中は現在地更新のたびにMapScreenが再レンダーされる。そのたびに
      // Polygon要素を作り直すと表示セル数ぶんのコストがかかるため、要素配列をメモ化する。
      const props = createProps();
      const visitedGridCells = makeVisitedGridCells();

      const { rerender } = await render(<MapScreen {...props} visitedGridCells={visitedGridCells} />);

      const renderCountAfterMount = mockPolygonRenderCount.current;
      expect(renderCountAfterMount).toBeGreaterThan(0);

      // 現在地だけが変わった再レンダーを模す。
      await rerender(<MapScreen {...props} visitedGridCells={visitedGridCells} userCoordinate={{ latitude: 35.1, longitude: 139.1 }} />);

      expect(mockPolygonRenderCount.current).toBe(renderCountAfterMount);
    });

    test('visitedGridCellsが差し替わるとPolygonを再レンダーする', async () => {
      const props = createProps();

      const { rerender } = await render(<MapScreen {...props} visitedGridCells={makeVisitedGridCells()} />);

      const renderCountAfterMount = mockPolygonRenderCount.current;

      await rerender(<MapScreen {...props} visitedGridCells={makeVisitedGridCells()} />);

      expect(mockPolygonRenderCount.current).toBeGreaterThan(renderCountAfterMount);
    });
  });
});

describe('スピードメーター表示ロジック', () => {
  test('速度を整数km/hへ丸める', () => {
    expect(formatSpeedKmh(7.4)).toBe('7');
    expect(formatSpeedKmh(7.5)).toBe('8');
  });

  test('距離をkm小数2桁へ変換する', () => {
    expect(formatDistanceKilometers(1234)).toBe('1.23');
  });
  test('速度進捗に応じて連続円弧の表示長を変える', () => {
    const zeroStroke = getSpeedMeterArcStroke(0);
    const halfStroke = getSpeedMeterArcStroke(50);

    expect(zeroStroke.strokeDashoffset).toBe(SPEED_METER_ARC_CIRCUMFERENCE);
    expect(halfStroke.strokeDasharray).toBe(SPEED_METER_ARC_CIRCUMFERENCE);
    expect(halfStroke.strokeDashoffset).toBeCloseTo(SPEED_METER_ARC_CIRCUMFERENCE / 2);
  });

  test('速度帯に応じてゲージ色と進捗を変える', () => {
    expect(getSpeedMeterAppearance(0, '#00aaff')).toEqual({ color: '#2ad4ff', progressPercent: 0 });
    expect(getSpeedMeterAppearance(7, '#00aaff').color).toBe('#39d9ff');
    expect(getSpeedMeterAppearance(50, '#00aaff').color).toBe('#ffb22e');
    expect(getSpeedMeterAppearance(350, '#00aaff').color).toBe('#ff75f6');
  });
});

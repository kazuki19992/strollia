import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import type { AnnualReportCoordinate, AnnualReportPayloadV1 } from '@/features/annualReport/annualReportTypes';
import { downsampleRoute } from '@/features/annualReport/annualReportVisuals';
import type { StayPlace } from '@/features/stayPlaces/stayPlaceTypes';
import { resolveRemainingTrophyCount } from '@/ui/components/annualReport/AnnualReportAchievementsPage';
import { AnnualReportScreen } from '@/ui/components/annualReport/AnnualReportScreen';
import { distanceMeters } from '@/utils/distance';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  return { Feather: Text, MaterialCommunityIcons: Text };
});

jest.mock('expo-blur', () => {
  const { View } = require('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  return { BlurView: View };
});

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(),
}));

jest.mock('react-native-maps', () => {
  const { View } = require('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  return { __esModule: true, default: View, Marker: View, Polyline: View };
});

jest.mock('react-native-svg', () => {
  const { View } = require('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  return { __esModule: true, default: View, Defs: View, LinearGradient: View, RadialGradient: View, Rect: View, Stop: View };
});

/** 直近に Modal へ渡された props。確認ダイアログが閉じきった通知(onDismiss)を再現するために控える。 */
let mockLastModalProps: { onDismiss?: () => void } = {};
// RN 標準の jest モックは visible=false で要素ごと消え、onDismiss を呼べないため、props を控える Modal に差し替える
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { View } = require('react-native'); // eslint-disable-line @typescript-eslint/no-require-imports
  function MockModal(props: { visible?: boolean; children?: unknown; onDismiss?: () => void }) {
    mockLastModalProps = props;
    return props.visible ? <View>{props.children as never}</View> : null;
  }
  return { __esModule: true, default: MockModal };
});

/** 確認ダイアログの退場アニメーションを流し、iOS のネイティブ Modal が閉じきった通知を送る。 */
async function finishDialogExit(): Promise<void> {
  await advance(600);
  await act(async () => {
    mockLastModalProps.onDismiss?.();
  });
}

/** 非表示半径100mの自宅。 */
const home: StayPlace = {
  id: 1,
  name: '自宅',
  iconHexcode: '1F3E0',
  latitude: 35,
  longitude: 139,
  privacyRadiusMeters: 100,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

/** 自宅の近くを通る日と、遠くの日の2本のルート。 */
const yearRouteSegments: AnnualReportCoordinate[][] = [
  [
    { latitude: 35, longitude: 139 },
    { latitude: 35, longitude: 139.0005 },
    { latitude: 35, longitude: 139.01 },
    { latitude: 35, longitude: 139.02 },
    { latitude: 35, longitude: 139.03 },
  ],
  [
    { latitude: 36, longitude: 140 },
    { latitude: 36, longitude: 140.01 },
  ],
];

/** テスト用の年間レポート。すべてのページが出る内容にする。 */
function createPayload(overrides: Partial<AnnualReportPayloadV1> = {}): AnnualReportPayloadV1 {
  return {
    version: 1,
    year: 2026,
    periodStart: '2026-01-01',
    periodEnd: '2026-12-15',
    activeDays: 3,
    activeDates: ['2026-01-02', '2026-05-05', '2026-08-14'],
    totalDistanceMeters: 6_420_000,
    monthlyDistanceMeters: [92, 70, 118, 140, 131, 98, 160, 241, 150, 176, 152, 114].map((km) => km * 1000),
    yearRouteSegments,
    farthestDay: {
      localDate: '2026-08-14',
      distanceMeters: 96_400,
      route: [
        { latitude: 35, longitude: 139, recordedAt: '2026-08-14T07:30:00+09:00' },
        { latitude: 35, longitude: 139.02, recordedAt: '2026-08-14T12:00:00+09:00' },
        { latitude: 35, longitude: 139.04, recordedAt: '2026-08-14T19:40:00+09:00' },
      ],
    },
    visitedPrefectures: ['東京都', '長野県'],
    newPrefectures: ['長野県'],
    newMunicipalityCount: 23,
    newCellCount: 1208,
    previousCellCount: 800,
    achievements: { count: 12, highlights: [] },
    spots: { count: 0, highlights: [] },
    ...overrides,
  };
}

/** 偽タイマーを進める(トランジションやフレーム待ちを流す)。 */
async function advance(ms: number): Promise<void> {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

/** 「次のページ」を指定回数押し、トランジションを終わらせる。 */
async function goForward(times: number): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await fireEvent.press(screen.getByLabelText('次のページ'));
    await advance(800);
  }
}

/** モックした Polyline(ホストの View)に渡っている座標をすべて集める。 */
function collectPolylineCoordinates(): AnnualReportCoordinate[] {
  // モックした地図要素の props 検証のため、ホスト要素を直接検索する
  return screen.container
    .queryAll((node) => Array.isArray((node.props as { coordinates?: unknown }).coordinates))
    .flatMap((node) => (node.props as { coordinates: AnnualReportCoordinate[] }).coordinates);
}

/** モックした Marker(ホストの View)の数。最遠日ページの現在地点の丸。 */
function countMarkers(): number {
  // モックした地図要素の props 検証のため、ホスト要素を直接検索する
  return screen.container.queryAll((node) => (node.props as { coordinate?: unknown }).coordinate != null).length;
}

/** キャプチャした瞬間の Polyline 座標・Marker 数・見出しを記録するよう captureRef を差し替える。 */
function recordCaptures(): { coordinates: AnnualReportCoordinate[]; markers: number; texts: string[] }[] {
  const captures: { coordinates: AnnualReportCoordinate[]; markers: number; texts: string[] }[] = [];
  (captureRef as jest.Mock).mockImplementation(async () => {
    captures.push({
      coordinates: collectPolylineCoordinates(),
      markers: countMarkers(),
      texts: ['1年の移動マップ', 'いちばん遠くまで出かけた日', '月ごとの移動距離', '2026年のまとめ'].filter(
        (text) => screen.queryByText(text) != null,
      ),
    });
    return 'file:///tmp/annual-report.png';
  });
  return captures;
}

/** 非表示半径の外にある座標だけか。 */
function allOutsideHome(coordinates: AnnualReportCoordinate[]): boolean {
  return coordinates.every((coordinate) => distanceMeters(coordinate, home) > 100);
}

/** 共有を押してから、フレーム待ちと共有処理の完了まで流す。 */
async function pressAndFinish(element: Parameters<typeof fireEvent.press>[0]): Promise<void> {
  await fireEvent.press(element);
  // 確認ダイアログの選択肢を押した場合は、ダイアログが閉じきってから共有が始まる
  await finishDialogExit();
  // フレーム待ちは順に予約されるため、マイクロタスクを流しながら少しずつ進める
  for (let index = 0; index < 5; index += 1) {
    await advance(20);
  }
}

describe('年間レポートのストーリー画面 AnnualReportScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (Sharing.shareAsync as jest.Mock).mockResolvedValue(undefined);
    (captureRef as jest.Mock).mockResolvedValue('file:///tmp/annual-report.png');
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('ヘッダーにアプリ名と対象年を表示する', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={jest.fn()} />);

    expect(screen.getByText('Strollia')).toBeTruthy();
    expect(screen.getByText('Report 2026')).toBeTruthy();
    expect(screen.getByText('集計期間 2026/1/1〜12/15')).toBeTruthy();
  });

  test('右側タップで次のページ、左側タップで前のページ', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    expect(screen.getByLabelText('1 / 10 ページ')).toBeTruthy();

    await goForward(1);
    expect(screen.getByLabelText('2 / 10 ページ')).toBeTruthy();
    expect(screen.getByText('記録した日数')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('前のページ'));
    await advance(800);
    expect(screen.getByLabelText('1 / 10 ページ')).toBeTruthy();
    expect(screen.getByText('あなたの1年をふりかえろう')).toBeTruthy();
  });

  test('閉じるボタンで onClose を呼ぶ', async () => {
    const onClose = jest.fn();
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={onClose} />);

    await fireEvent.press(screen.getByLabelText('閉じる'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('0件のページは表示しない', async () => {
    const payload = createPayload({
      newPrefectures: [],
      newMunicipalityCount: 0,
      newCellCount: 0,
      achievements: { count: 0, highlights: [] },
      spots: { count: 0, highlights: [] },
    });
    await render(<AnnualReportScreen payload={payload} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={jest.fn()} />);

    expect(screen.getByLabelText('1 / 7 ページ')).toBeTruthy();
    // 最遠日(6ページ目)の次はまとめになる
    await goForward(6);
    expect(screen.getByText('2026年のまとめ')).toBeTruthy();
    expect(screen.queryByText('新しいエリア')).toBeNull();
    expect(screen.queryByText('はじめての都道府県')).toBeNull();
  });

  test('地図ページで非表示半径にかかる場合は確認ダイアログを出し、キャンセルで共有しない', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(3);
    expect(screen.getByText('1年の移動マップ')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('このページを共有'));

    expect(screen.getByRole('header', { name: 'プライベートな滞在場所を隠しますか？' })).toBeTruthy();
    expect(
      screen.getByText(
        'このページには「共有時に隠す」設定の滞在場所が含まれています。隠すと、その範囲内のルートは共有する画像に表示されません。',
      ),
    ).toBeTruthy();
    expect(screen.getByLabelText('隠さずに共有')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('キャンセル'));
    await advance(1000);

    expect(captureRef).not.toHaveBeenCalled();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  test('確認ダイアログのタイトルはタイトル行に見出しとして表示する', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(3);

    await fireEvent.press(screen.getByLabelText('このページを共有'));

    expect(screen.getByRole('header', { name: 'プライベートな滞在場所を隠しますか？' })).toBeTruthy();
  });

  test('隠して共有ではプライバシー処理済みのルートでキャプチャする', async () => {
    let capturedCoordinates: AnnualReportCoordinate[] = [];
    (captureRef as jest.Mock).mockImplementation(async () => {
      capturedCoordinates = collectPolylineCoordinates();
      return 'file:///tmp/annual-report.png';
    });
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(3);
    await fireEvent.press(screen.getByLabelText('このページを共有'));

    await pressAndFinish(screen.getByLabelText('隠して共有'));

    expect(captureRef).toHaveBeenCalledTimes(1);
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    expect(capturedCoordinates.length).toBeGreaterThan(0);
    expect(capturedCoordinates.every((coordinate) => distanceMeters(coordinate, home) > 100)).toBe(true);
    // 共有後は元のルート表示へ戻る
    expect(collectPolylineCoordinates()).toContainEqual({ latitude: 35, longitude: 139 });
  });

  test('隠して共有は、確認ダイアログが閉じきるまで撮影も共有シートも始めない', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(3);
    await fireEvent.press(screen.getByLabelText('このページを共有'));
    await fireEvent.press(screen.getByLabelText('隠して共有'));

    // iOS は閉じている途中の Modal の上に共有シートを出すと、Modal と一緒に閉じられて共有が終わらなくなる
    // 退場アニメーションが終わっても、Modal が閉じきる(または保険の500msが経つ)までは始めない
    for (let index = 0; index < 4; index += 1) {
      await advance(100);
    }
    expect(captureRef).not.toHaveBeenCalled();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();

    await act(async () => {
      mockLastModalProps.onDismiss?.();
    });
    for (let index = 0; index < 5; index += 1) {
      await advance(20);
    }
    expect(captureRef).toHaveBeenCalledTimes(1);
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
  });

  test('隠して共有を選んだあと、ダイアログが閉じる途中でキャンセルしたら共有しない', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(3);
    await fireEvent.press(screen.getByLabelText('このページを共有'));
    await fireEvent.press(screen.getByLabelText('隠して共有'));

    // 退場アニメーション中はダイアログが残っているため、キャンセルを押せる
    await fireEvent.press(screen.getByLabelText('キャンセル'));
    await finishDialogExit();
    for (let index = 0; index < 5; index += 1) {
      await advance(20);
    }

    expect(captureRef).not.toHaveBeenCalled();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  test('隠さずに共有では元のルートのままキャプチャする', async () => {
    let capturedCoordinates: AnnualReportCoordinate[] = [];
    (captureRef as jest.Mock).mockImplementation(async () => {
      capturedCoordinates = collectPolylineCoordinates();
      return 'file:///tmp/annual-report.png';
    });
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(3);
    await fireEvent.press(screen.getByLabelText('このページを共有'));

    await pressAndFinish(screen.getByLabelText('隠さずに共有'));

    expect(captureRef).toHaveBeenCalledTimes(1);
    expect(capturedCoordinates).toContainEqual({ latitude: 35, longitude: 139 });
  });

  test('地図以外のページでは確認なしで共有する', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);

    await pressAndFinish(screen.getByLabelText('このページを共有'));

    expect(screen.queryByRole('header', { name: 'プライベートな滞在場所を隠しますか？' })).toBeNull();
    expect(captureRef).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ format: 'png' }));
    expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///tmp/annual-report.png', expect.objectContaining({ mimeType: 'image/png' }));
  });

  test('地図ページでも非表示半径にかからなければ確認なしで共有する', async () => {
    const farAway: StayPlace = { ...home, latitude: 10, longitude: 10 };
    await render(
      <AnnualReportScreen payload={createPayload()} activeStayPlaces={[farAway]} stayPlacesStatus="ready" onClose={jest.fn()} />,
    );
    await goForward(3);

    await pressAndFinish(screen.getByLabelText('このページを共有'));

    expect(screen.queryByRole('header', { name: 'プライベートな滞在場所を隠しますか？' })).toBeNull();
    expect(captureRef).toHaveBeenCalledTimes(1);
  });

  test('滞在場所の読み込みに失敗していたら地図ページの共有を開始しない', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={null} stayPlacesStatus="error" onClose={jest.fn()} />);
    await goForward(3);

    await fireEvent.press(screen.getByLabelText('このページを共有'));
    await advance(100);

    expect(Alert.alert).toHaveBeenCalledWith('共有できません', '滞在場所を読み込めないため、共有を準備できません。');
    expect(screen.queryByRole('header', { name: 'プライベートな滞在場所を隠しますか？' })).toBeNull();
    expect(captureRef).not.toHaveBeenCalled();
  });

  test('比較対象が日本の周回のときは両端の地名を表示しない', async () => {
    await render(
      <AnnualReportScreen
        payload={createPayload({ totalDistanceMeters: 13_000_000 })}
        activeStayPlaces={[]}
        stayPlacesStatus="ready"
        onClose={jest.fn()}
      />,
    );
    await goForward(2);

    expect(screen.getByText('日本 1.1 周分')).toBeTruthy();
    expect(screen.queryByTestId('annual-report-distance-shuttle')).toBeNull();
  });

  test('比較対象が2地点間のときは両端の地名を表示する', async () => {
    await render(
      <AnnualReportScreen
        payload={createPayload({ totalDistanceMeters: 1_500_000 })}
        activeStayPlaces={[]}
        stayPlacesStatus="ready"
        onClose={jest.fn()}
      />,
    );
    await goForward(2);

    expect(screen.getByText('東京〜大阪 1.5 往復分')).toBeTruthy();
    expect(screen.getByText('東京')).toBeTruthy();
    expect(screen.getByText('大阪')).toBeTruthy();
  });

  test('新しく塗ったエリアのページは、タイル100枚と身近な広さの比較を出す', async () => {
    await render(
      <AnnualReportScreen
        payload={createPayload({ newCellCount: 487, newAreaSquareMeters: 3_263_000 })}
        activeStayPlaces={[]}
        stayPlacesStatus="ready"
        onClose={jest.fn()}
      />,
    );
    await goForward(7);
    await advance(5_000);

    expect(screen.getByText('新しく塗ったエリア')).toBeTruthy();
    expect(screen.getByText(/新しく 487 エリアに/)).toBeTruthy();
    expect(screen.getByText('皇居の約2.8倍')).toBeTruthy();
    expect(screen.getByText('約3.3km²')).toBeTruthy();
    // マス数(487)に比例させず、タイルは最大100枚にまとめて描く
    expect(screen.getAllByTestId('annual-report-area-tile')).toHaveLength(100);
  });

  test('実面積を持たない古い保存データでも、エリア数から概算した広さの比較を出す', async () => {
    await render(
      <AnnualReportScreen
        payload={createPayload({ newCellCount: 12 })}
        activeStayPlaces={[]}
        stayPlacesStatus="ready"
        onClose={jest.fn()}
      />,
    );
    await goForward(7);
    await advance(5_000);

    // 12エリア × 6,700m² = 80,400m² → 東京ドーム 約1.7個分
    expect(screen.getByText('東京ドーム 約1.7個分')).toBeTruthy();
    expect(screen.getAllByTestId('annual-report-area-tile')).toHaveLength(12);
  });

  test('実績とスポットが表示しきれないときは、残りの件数を「ほか N 件」で出す', async () => {
    const payload = createPayload({
      achievements: {
        count: 10,
        highlights: [
          { id: 'log-days-31', unlockedLocalDate: '2026-11-01' },
          { id: 'log-days-7', unlockedLocalDate: '2026-10-01' },
          { id: 'log-days-1', unlockedLocalDate: '2026-09-01' },
        ],
      },
      spots: { count: 3, highlights: [] },
    });
    await render(<AnnualReportScreen payload={payload} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(8);
    await advance(5_000);

    expect(screen.getByText('ほか 10 件')).toBeTruthy();
  });

  test('実績とスポットが合わせて3件以下なら「ほか N 件」を出さない', async () => {
    const payload = createPayload({
      achievements: {
        count: 3,
        highlights: [
          { id: 'log-days-31', unlockedLocalDate: '2026-11-01' },
          { id: 'log-days-7', unlockedLocalDate: '2026-10-01' },
          { id: 'log-days-1', unlockedLocalDate: '2026-09-01' },
        ],
      },
      spots: { count: 0, highlights: [] },
    });
    await render(<AnnualReportScreen payload={payload} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(8);
    await advance(5_000);

    expect(screen.getByText('解除した実績')).toBeTruthy();
    expect(screen.queryByText(/^ほか \d+ 件$/)).toBeNull();
  });

  test('残りの件数は実績とスポットの合計から表示した件数を引き、0未満にしない', () => {
    const payload = createPayload({ achievements: { count: 10, highlights: [] }, spots: { count: 3, highlights: [] } });

    expect(resolveRemainingTrophyCount(payload, 3)).toBe(10);
    expect(resolveRemainingTrophyCount(createPayload({ achievements: { count: 2, highlights: [] } }), 3)).toBe(0);
  });

  test('月ごとのページは最多と最少の月だけ棒の上に距離を出す', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(4);

    expect(screen.getByText('241km')).toBeTruthy();
    expect(screen.getByText('70km')).toBeTruthy();
    expect(screen.queryByText('92km')).toBeNull();
  });

  test('長押しで一時停止し、離すと再開する', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    const right = screen.getByLabelText('次のページ');

    await fireEvent(right, 'pressIn');
    await fireEvent(right, 'longPress');
    await advance(10_000);
    expect(screen.getByLabelText('1 / 10 ページ')).toBeTruthy();

    await fireEvent(right, 'pressOut');
    await advance(7_100);
    expect(screen.getByLabelText('2 / 10 ページ')).toBeTruthy();
  });

  test('ページ送りの直後に共有しても、退場中の前のページは写さない', async () => {
    const captures = recordCaptures();
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(3);
    // 1年の移動マップ → 月ごとの移動距離。トランジションを終わらせずにすぐ共有する
    await fireEvent.press(screen.getByLabelText('次のページ'));

    await pressAndFinish(screen.getByLabelText('このページを共有'));

    expect(captures).toHaveLength(1);
    expect(captures[0].coordinates).toEqual([]);
    expect(captures[0].texts).toEqual(['月ごとの移動距離']);
  });

  test('最遠日の直後のまとめで隠して共有しても、最遠日の生ルートと点は写さない', async () => {
    const captures = recordCaptures();
    const payload = createPayload({
      newPrefectures: [],
      newMunicipalityCount: 0,
      newCellCount: 0,
      achievements: { count: 0, highlights: [] },
      spots: { count: 0, highlights: [] },
    });
    await render(<AnnualReportScreen payload={payload} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(5);
    expect(screen.getByText('いちばん遠くまで出かけた日')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('次のページ'));
    await fireEvent.press(screen.getByLabelText('このページを共有'));

    await pressAndFinish(screen.getByLabelText('隠して共有'));

    expect(captures).toHaveLength(1);
    expect(captures[0].texts).toEqual(['2026年のまとめ']);
    expect(captures[0].markers).toBe(0);
    expect(captures[0].coordinates.length).toBeGreaterThan(0);
    expect(allOutsideHome(captures[0].coordinates)).toBe(true);
  });

  test('最遠日のページは、間引いて描くルートだけが非表示半径を横切る場合も確認ダイアログを出す', async () => {
    // 500点のルートのうち、間引き(300点)で落ちる1点だけが自宅を北へ大きく迂回する。
    // 元のルートは自宅を避けるが、間引いたルートは西端から東端へ自宅の上を直線で横切る
    const total = 500;
    const kept = new Set(
      downsampleRoute(
        Array.from({ length: total }, (_, index) => index),
        300,
      ),
    );
    const detourIndex = Array.from({ length: total }, (_, index) => index).find((index) => index > total / 2 && !kept.has(index))!;
    const route = Array.from({ length: total }, (_, index) => ({
      latitude: index === detourIndex ? 35.05 : 35,
      longitude: index === detourIndex ? 139 : index < detourIndex ? 138.99 : 139.01,
      recordedAt: '2026-08-14T12:00:00+09:00',
    }));
    const payload = createPayload({ farthestDay: { localDate: '2026-08-14', distanceMeters: 96_400, route } });
    await render(<AnnualReportScreen payload={payload} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(5);
    expect(screen.getByText('いちばん遠くまで出かけた日')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('このページを共有'));

    expect(screen.getByRole('header', { name: 'プライベートな滞在場所を隠しますか？' })).toBeTruthy();
    expect(captureRef).not.toHaveBeenCalled();
  });

  test('最遠日のページで隠して共有すると、点も範囲内の軌跡も写さない', async () => {
    const captures = recordCaptures();
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(5);
    expect(countMarkers()).toBe(1);
    await fireEvent.press(screen.getByLabelText('このページを共有'));

    await pressAndFinish(screen.getByLabelText('隠して共有'));

    expect(captures).toHaveLength(1);
    expect(captures[0].markers).toBe(0);
    expect(captures[0].coordinates.length).toBeGreaterThan(0);
    expect(allOutsideHome(captures[0].coordinates)).toBe(true);
  });

  test('隠して共有の途中で滞在場所が読み込み直しになっても、生ルートで撮らない', async () => {
    const captures = recordCaptures();
    const view = (stayPlaces: StayPlace[] | null, status: 'loading' | 'ready') => (
      <AnnualReportScreen payload={createPayload()} activeStayPlaces={stayPlaces} stayPlacesStatus={status} onClose={jest.fn()} />
    );
    const { rerender } = await render(view([home], 'ready'));
    await goForward(3);
    await fireEvent.press(screen.getByLabelText('このページを共有'));
    await fireEvent.press(screen.getByLabelText('隠して共有'));
    await finishDialogExit();

    // フレーム待ちの間に読み込み直し(activeStayPlaces が null になる)
    await rerender(view(null, 'loading'));
    for (let index = 0; index < 5; index += 1) {
      await advance(20);
    }

    expect(captures).toHaveLength(1);
    expect(captures[0].coordinates.length).toBeGreaterThan(0);
    expect(allOutsideHome(captures[0].coordinates)).toBe(true);
  });

  test('確認ダイアログ中に滞在場所が読み込み直しになったら、隠して共有は撮らずにエラーを出す', async () => {
    const captures = recordCaptures();
    const view = (stayPlaces: StayPlace[] | null, status: 'loading' | 'ready') => (
      <AnnualReportScreen payload={createPayload()} activeStayPlaces={stayPlaces} stayPlacesStatus={status} onClose={jest.fn()} />
    );
    const { rerender } = await render(view([home], 'ready'));
    await goForward(3);
    await fireEvent.press(screen.getByLabelText('このページを共有'));
    await rerender(view(null, 'loading'));

    await pressAndFinish(screen.getByLabelText('隠して共有'));

    expect(captures).toHaveLength(0);
    expect(Alert.alert).toHaveBeenCalledWith('共有できません', '滞在場所を確認中です。共有は確認後に利用できます。');
  });

  test('確認ダイアログを出している間は自動でページを送らない', async () => {
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[home]} stayPlacesStatus="ready" onClose={jest.fn()} />);
    await goForward(3);
    await fireEvent.press(screen.getByLabelText('このページを共有'));

    await advance(10_000);
    expect(screen.getByLabelText('4 / 10 ページ')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('キャンセル'));
    await advance(7_100);
    expect(screen.getByLabelText('5 / 10 ページ')).toBeTruthy();
  });

  test('共有中は自動でページを送らず、長押しを離しても再開しない', async () => {
    let finishShare: () => void = () => undefined;
    (Sharing.shareAsync as jest.Mock).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishShare = resolve;
        }),
    );
    await render(<AnnualReportScreen payload={createPayload()} activeStayPlaces={[]} stayPlacesStatus="ready" onClose={jest.fn()} />);

    await pressAndFinish(screen.getByLabelText('このページを共有'));
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    const right = screen.getByLabelText('次のページ');
    await fireEvent(right, 'pressIn');
    await fireEvent(right, 'longPress');
    await fireEvent(right, 'pressOut');
    await advance(10_000);
    expect(screen.getByLabelText('1 / 10 ページ')).toBeTruthy();

    await act(async () => {
      finishShare();
    });
    await advance(7_100);
    expect(screen.getByLabelText('2 / 10 ページ')).toBeTruthy();
  });
});

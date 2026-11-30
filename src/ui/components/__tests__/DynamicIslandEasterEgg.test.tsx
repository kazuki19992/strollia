import { Platform, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lightTheme } from '@/theme/theme';
import { createStyles } from '@/ui/appStyles';
import { DynamicIslandEasterEgg } from '@/ui/components/DynamicIslandEasterEgg';

const mockUseWindowDimensions = jest.fn();

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: mockUseWindowDimensions,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: jest.fn(),
}));

const mockUseSafeAreaInsets = useSafeAreaInsets as jest.Mock;
const styles = createStyles(lightTheme);
const originalOS = Platform.OS;
const originalIsPad = (Platform as { isPad?: boolean }).isPad;

/** 上部Safe Area・画面サイズ・OSを島のある iPhone 相当(または指定値)にそろえる。 */
function setDevice({ top = 59, width = 393, height = 852 }: { top?: number; width?: number; height?: number } = {}) {
  mockUseSafeAreaInsets.mockReturnValue({ top, bottom: 34, left: 0, right: 0 });
  mockUseWindowDimensions.mockReturnValue({ width, height, scale: 3, fontScale: 1 });
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
  Object.defineProperty(Platform, 'isPad', { configurable: true, value: false });
}

/**
 * 島はVoiceOverから隠している(accessibilityElementsHidden)ため、RTLの標準クエリでは既定で見つからない。
 * そのため includeHiddenElements: true を付けて検索する。
 */
const hidden = { includeHiddenElements: true } as const;

describe('Dynamic Islandのイースターエッグ DynamicIslandEasterEgg', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    Object.defineProperty(Platform, 'isPad', { configurable: true, value: originalIsPad });
  });

  test('島のある機種では島の位置に絵柄を描き、アプリ名とバージョンを出す', async () => {
    setDevice();
    await render(<DynamicIslandEasterEgg styles={styles} appVersion="1.3.0" />);

    const island = screen.getByTestId('dynamic-island-easter-egg', hidden);
    expect(StyleSheet.flatten(island.props.style)).toMatchObject({ position: 'absolute', top: 13, left: 137.5, width: 118, height: 33 });
    expect(screen.getByText('すとろりあ', hidden)).toBeTruthy();
    expect(screen.getByText('Ver 1.3.0', hidden)).toBeTruthy();
  });

  test('タップを奪わず、VoiceOverにも読ませない', async () => {
    setDevice();
    await render(<DynamicIslandEasterEgg styles={styles} appVersion="1.3.0" />);

    const island = screen.getByTestId('dynamic-island-easter-egg', hidden);
    expect(island.props.pointerEvents).toBe('none');
    expect(island.props.accessibilityElementsHidden).toBe(true);
    expect(island.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  test('バージョンが取れないときはバージョンの行を出さずにアプリ名だけ出す', async () => {
    setDevice();
    await render(<DynamicIslandEasterEgg styles={styles} appVersion={null} />);

    expect(screen.getByText('すとろりあ', hidden)).toBeTruthy();
    expect(screen.queryByText(/^Ver/, hidden)).toBeNull();
  });

  test('ノッチ機種(上部Safe Area 47pt)では何も描かない', async () => {
    setDevice({ top: 47 });
    await render(<DynamicIslandEasterEgg styles={styles} appVersion="1.3.0" />);

    expect(screen.queryByTestId('dynamic-island-easter-egg', hidden)).toBeNull();
  });
});

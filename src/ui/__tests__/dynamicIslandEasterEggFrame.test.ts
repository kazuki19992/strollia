import { DYNAMIC_ISLAND_EASTER_EGG_SIZE, resolveDynamicIslandEasterEggFrame } from '@/ui/dynamicIslandEasterEggFrame';
import type { DynamicIslandEasterEggInput } from '@/ui/dynamicIslandEasterEggFrame';

/** Dynamic Island のある iPhone(iPhone 15/16 相当)の縦向きを基準入力にする。 */
const baseInput: DynamicIslandEasterEggInput = { os: 'ios', isPad: false, topInset: 59, windowWidth: 393, windowHeight: 852 };

describe('Dynamic Islandのイースターエッグの位置 resolveDynamicIslandEasterEggFrame', () => {
  test('絵柄の大きさは島(約126×37pt)より小さい118×33ptに固定する', () => {
    expect(DYNAMIC_ISLAND_EASTER_EGG_SIZE).toEqual({ width: 118, height: 33 });
  });

  test('島のある機種の縦向きでは、上部Safe Areaから求めた島の位置を画面中央に返す', () => {
    expect(resolveDynamicIslandEasterEggFrame(baseInput)).toEqual({ top: 13, left: 137.5, width: 118, height: 33 });
  });

  test('上部Safe Areaや画面幅が変わると、それに合わせて位置が変わる', () => {
    expect(resolveDynamicIslandEasterEggFrame({ ...baseInput, topInset: 62, windowWidth: 440, windowHeight: 956 })).toEqual({
      top: 16,
      left: 161,
      width: 118,
      height: 33,
    });
  });

  test('上部Safe Areaが55ptちょうどなら島のある機種とみなして表示する', () => {
    expect(resolveDynamicIslandEasterEggFrame({ ...baseInput, topInset: 55 })).not.toBeNull();
  });

  test('上部Safe Areaが54pt以下なら島のない機種とみなして表示しない', () => {
    expect(resolveDynamicIslandEasterEggFrame({ ...baseInput, topInset: 54 })).toBeNull();
  });

  test.each([47, 50])('ノッチ機種(上部Safe Area %ipt)では表示しない', (topInset) => {
    expect(resolveDynamicIslandEasterEggFrame({ ...baseInput, topInset })).toBeNull();
  });

  test('iPadでは上部Safe Areaが大きくても表示しない', () => {
    expect(resolveDynamicIslandEasterEggFrame({ ...baseInput, isPad: true })).toBeNull();
  });

  test('横向き(幅が高さより大きい)では表示しない', () => {
    expect(resolveDynamicIslandEasterEggFrame({ ...baseInput, windowWidth: 852, windowHeight: 393 })).toBeNull();
  });

  test('Androidでは表示しない', () => {
    expect(resolveDynamicIslandEasterEggFrame({ ...baseInput, os: 'android' })).toBeNull();
  });
});

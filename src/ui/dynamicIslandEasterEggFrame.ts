/**
 * Dynamic Island のイースターエッグ(島の真下に描く小さな島)の表示条件と位置を決める純粋関数群。
 *
 * 機種 ID のリストは持たず、上部の Safe Area の高さから Dynamic Island の有無を推定する。
 * 新機種が出るたびにリストを更新する手間をなくし、ネイティブ依存も増やさないため。
 * 詳細は `docs/superpowers/specs/2026-11-30-dynamic-island-easter-egg-design.md` を参照。
 */

/** 表示の有無と位置を決めるための入力。端末 API から取った値をそのまま渡す。 */
export type DynamicIslandEasterEggInput = {
  /** `Platform.OS` の値。 */
  os: string;
  /** `Platform.isPad` の値。iPad と Mac 上の iPad アプリで true。 */
  isPad: boolean;
  /** 上部の Safe Area の高さ(pt)。 */
  topInset: number;
  /** 画面の幅(pt)。 */
  windowWidth: number;
  /** 画面の高さ(pt)。 */
  windowHeight: number;
};

/** 絵柄を描く絶対位置と大きさ(pt)。 */
export type DynamicIslandEasterEggFrame = {
  top: number;
  left: number;
  width: number;
  height: number;
};

/**
 * 絵柄の大きさ(pt)。
 *
 * 実機の島(約126×37pt)より少し小さくする。島より大きいと、実機で島のまわりに絵柄がはみ出して見えてしまうため。
 */
export const DYNAMIC_ISLAND_EASTER_EGG_SIZE = { width: 118, height: 33 } as const;

/**
 * Dynamic Island のある機種とみなす上部 Safe Area の下限(pt)。
 *
 * ノッチの機種は最大 50pt、島のある機種は 59pt 以上なので、その間の 55pt を境にする。
 */
const MIN_DYNAMIC_ISLAND_TOP_INSET = 55;

/**
 * 上部 Safe Area の下端から島の中心までの距離(pt)。
 *
 * 島の中心 ≒ 上部 Safe Area − 29.5pt。シミュレータでの確認により調整しうる。
 */
const ISLAND_CENTER_OFFSET_FROM_TOP_INSET = 29.5;

/**
 * Dynamic Island の真下に描く絵柄の位置を返す。表示しない端末・向きでは null を返す。
 *
 * - iOS 以外は Dynamic Island がないので出さない。
 * - iPad は上部 Safe Area が大きくても島がないので、Safe Area の高さだけで判定せず明示的に除外する。
 * - 横向きは上部 Safe Area が 0 になり島も上にないので出さない(Safe Area の条件でも外れるが明示する)。
 */
export function resolveDynamicIslandEasterEggFrame(input: DynamicIslandEasterEggInput): DynamicIslandEasterEggFrame | null {
  if (input.os !== 'ios' || input.isPad) return null;
  if (input.topInset < MIN_DYNAMIC_ISLAND_TOP_INSET) return null;
  if (input.windowHeight <= input.windowWidth) return null;

  const { width, height } = DYNAMIC_ISLAND_EASTER_EGG_SIZE;
  return {
    top: input.topInset - ISLAND_CENTER_OFFSET_FROM_TOP_INSET - height / 2,
    left: (input.windowWidth - width) / 2,
    width,
    height,
  };
}

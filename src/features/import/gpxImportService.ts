import * as DocumentPicker from 'expo-document-picker';
import { File, FileMode } from 'expo-file-system';

/** DocumentPicker に渡す MIME タイプ。GPX は標準 MIME が普及していないため任意ファイルを受け付ける値を使う。 */
const DOCUMENT_PICKER_TYPE = '*/*';

/** 1回のネイティブ読み込みで JavaScript へ返す最大バイト数。 */
const GPX_READ_CHUNK_BYTES = 256 * 1024;

/** ファイルの内容をGPXとして読み込めない場合の表示文言。 */
const GPX_READ_ERROR_MESSAGE = 'GPXファイルを読み込めませんでした。';

/** ユーザーが選択した GPX ファイルの内容。 */
export type PickedGpxFile = {
  /** 選択したファイルの名前。 */
  fileName: string;
  /** UTF-8 で読み込んだファイル内容。 */
  content: string;
};

/**
 * ユーザーにファイルピッカーを表示し、選択した GPX ファイルを UTF-8 文字列として読み込む。
 *
 * - キャンセルされた場合は null を返す。
 * - 拡張子・URIのどちらも `.gpx` でなければ Error をスローする。
 * - ファイルの内容に `<gpx` ルート要素が含まれなければ Error をスローする。
 *   （誤って非 GPX ファイルを選んだ場合のフィードバック用）
 *
 * DocumentPicker の `copyToCacheDirectory: true` を使うことで、
 * ファイル読み込み中に元ファイルが消えても安全に読み込める。
 */
export async function pickAndReadGpxFile(): Promise<PickedGpxFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: DOCUMENT_PICKER_TYPE,
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  const fileName = asset.name ?? 'import.gpx';

  if (!isGpxFileName(fileName) && !isGpxFileName(asset.uri)) {
    throw new Error('GPXファイルを選択してください。');
  }

  const content = await readGpxContent(asset.uri);

  if (!hasGpxRootElement(content)) {
    throw new Error(GPX_READ_ERROR_MESSAGE);
  }

  return {
    fileName,
    content,
  };
}

/** ネイティブで大きな文字列を生成する際のクラッシュ（STROLLIA-N）を避け、UTF-8を分割して読む。 */
async function readGpxContent(uri: string): Promise<string> {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const file = new File(uri).open(FileMode.ReadOnly);
  let content = '';

  try {
    let bytes = await file.readBytes(GPX_READ_CHUNK_BYTES);
    while (bytes.length > 0) {
      content = appendGpxBytes(content, decoder, bytes);
      bytes = await file.readBytes(GPX_READ_CHUNK_BYTES);
    }
    return appendGpxBytes(content, decoder);
  } finally {
    file.close();
  }
}

/** UTF-8の分割境界を保持して読み込み済みの文字列に追記する。バイト列を省略した場合は終端を検証する。 */
function appendGpxBytes(content: string, decoder: TextDecoder, bytes?: Uint8Array<ArrayBuffer>): string {
  let decoded: string;
  try {
    decoded = decoder.decode(bytes, { stream: bytes !== undefined });
  } catch {
    throw new Error(GPX_READ_ERROR_MESSAGE);
  }

  try {
    return content + decoded;
  } catch {
    // Hermesで1つの文字列に収まらないファイルは、分割してから再試行できるよう案内する。
    throw new Error('GPXファイルを分割して、もう一度お試しください。');
  }
}

/** ファイル名またはURIが `.gpx` 拡張子で終わるかを判定する。クエリ文字列・フラグメントも考慮する。 */
function isGpxFileName(value: string): boolean {
  return /\.gpx(?:$|[?#])/i.test(value);
}

/** XML 文字列に GPX ルート要素（名前空間プレフィックスあり/なし両対応）が含まれるかを判定する。 */
function hasGpxRootElement(content: string): boolean {
  return /<([A-Za-z_][\w.-]*:)?gpx(?:\s|>)/i.test(content);
}

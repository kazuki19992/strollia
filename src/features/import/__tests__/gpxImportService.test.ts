import * as DocumentPicker from 'expo-document-picker';

import { pickAndReadGpxFile } from '@/features/import/gpxImportService';

const mockReadBytes = jest.fn();
const mockClose = jest.fn();

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock('expo-file-system', () => ({
  File: jest.fn(() => ({ open: () => ({ readBytes: mockReadBytes, close: mockClose }) })),
  FileMode: { ReadOnly: 'r' },
}));

describe('GPXファイル選択 gpxImportService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReadBytes.mockReset().mockResolvedValue(new Uint8Array());
  });

  it('キャンセル時はnullを返す', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: true, assets: [] });

    await expect(pickAndReadGpxFile()).resolves.toBeNull();
    expect(mockReadBytes).not.toHaveBeenCalled();
  });

  it('先頭にBOMがあるGPXファイルをUTF-8文字列として読む', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://walk.gpx', name: 'walk.gpx' }],
    });
    mockReadBytes.mockResolvedValueOnce(new TextEncoder().encode('\uFEFF<gpx />'));

    await expect(pickAndReadGpxFile()).resolves.toEqual({ fileName: 'walk.gpx', content: '<gpx />' });
    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
    });
  });

  it('GPXファイルが汎用MIMEで返っても内容検証後に受け入れる', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://walk.gpx', name: 'walk.gpx', mimeType: 'application/octet-stream' }],
    });
    mockReadBytes.mockResolvedValueOnce(new TextEncoder().encode('<gpx />'));

    await expect(pickAndReadGpxFile()).resolves.toEqual({ fileName: 'walk.gpx', content: '<gpx />' });
  });

  it('ファイル名がない場合は既定のGPXファイル名を使う', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://walk.gpx' }],
    });
    mockReadBytes.mockResolvedValueOnce(new TextEncoder().encode('<gpx />'));

    await expect(pickAndReadGpxFile()).resolves.toEqual({ fileName: 'import.gpx', content: '<gpx />' });
  });

  it('GPXではないファイル名は読み込み前に拒否する', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://walk.txt', name: 'walk.txt', mimeType: 'text/plain' }],
    });

    await expect(pickAndReadGpxFile()).rejects.toThrow('GPXファイルを選択してください。');
    expect(mockReadBytes).not.toHaveBeenCalled();
  });

  it('gpxルートを含まないファイル内容は拒否する', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://walk.gpx', name: 'walk.gpx', mimeType: 'application/gpx+xml' }],
    });
    mockReadBytes.mockResolvedValueOnce(new TextEncoder().encode('<xml />'));

    await expect(pickAndReadGpxFile()).rejects.toThrow('GPXファイルを読み込めませんでした。');
  });

  it('バイト列の境界をまたいだ日本語と絵文字を元の文字列として返してファイルを閉じる', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://walk.gpx', name: 'walk.gpx' }],
    });
    const start = new TextEncoder().encode('<gpx><name>');
    mockReadBytes
      .mockResolvedValueOnce(new Uint8Array([...start, 0xe6, 0x97]))
      .mockResolvedValueOnce(new Uint8Array([0xa5, 0xf0, 0x9f]))
      .mockResolvedValueOnce(new Uint8Array([0x9a, 0xb6, ...new TextEncoder().encode('</name></gpx>')]));

    await expect(pickAndReadGpxFile()).resolves.toEqual({ fileName: 'walk.gpx', content: '<gpx><name>日🚶</name></gpx>' });
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it('終端で途切れたUTF-8を取り込み対象にせずファイルを閉じる', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://walk.gpx', name: 'walk.gpx' }],
    });
    mockReadBytes.mockResolvedValueOnce(new Uint8Array([...new TextEncoder().encode('<gpx />'), 0xf0, 0x9f]));

    await expect(pickAndReadGpxFile()).rejects.toThrow('GPXファイルを読み込めませんでした。');
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it('読み込みの途中で失敗した場合もファイルを閉じる', async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://walk.gpx', name: 'walk.gpx' }],
    });
    const readError = new Error('ファイル読み込みに失敗');
    mockReadBytes.mockResolvedValueOnce(new TextEncoder().encode('<gpx>')).mockRejectedValueOnce(readError);

    await expect(pickAndReadGpxFile()).rejects.toBe(readError);
    expect(mockClose).toHaveBeenCalledTimes(1);
  });
});

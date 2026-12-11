import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { download, pngBlob } from './export.ts';

const images: FixtureImage[] = [];
class FixtureImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  src = '';
  constructor() { images.push(this); }
}
function loadedImage(): FixtureImage {
  const image = images.at(-1);
  if (!image) throw new Error('Export has not created an image');
  return image;
}
const revokeObjectURL = vi.fn<(url: string) => void>();
const drawingContext = { drawImage: vi.fn() };
const canvas = {
  width: 0,
  height: 0,
  getContext: () => drawingContext,
  toBlob: (callback: (blob: Blob | null) => void) => callback(new Blob(['pixels'], { type: 'image/png' })),
};

beforeEach(() => {
  images.length = 0;
  vi.stubGlobal('Image', FixtureImage);
  vi.stubGlobal('document', { createElement: () => canvas });
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-print');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revokeObjectURL);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  drawingContext.drawImage.mockClear();
  revokeObjectURL.mockClear();
});

describe('local image export lifecycle', () => {
  it('rasterizes at the promised dimensions and releases its source URL', async () => {
    const result = pngBlob('<svg/>', new AbortController().signal);
    const image = loadedImage();
    expect(image.src).toBe('blob:local-print');
    image.onload?.();
    expect((await result).type).toBe('image/png');
    expect([canvas.width, canvas.height]).toEqual([2000, 2000]);
    expect(drawingContext.drawImage).toHaveBeenCalledWith(image, 0, 0, 2000, 2000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:local-print');
    expect(image.src).toBe('');
    expect(image.onload).toBeNull();
    expect(image.onerror).toBeNull();
  });

  it('cancels a pending image load on navigation and detaches handlers', async () => {
    const controller = new AbortController();
    const result = pngBlob('<svg/>', controller.signal);
    const image = loadedImage();
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await rejected;
    expect(drawingContext.drawImage).not.toHaveBeenCalled();
    expect(image.onload).toBeNull();
    expect(image.onerror).toBeNull();
    expect(image.src).toBe('');
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:local-print');
  });

  it('offers SVG after an image-load failure and still releases resources', async () => {
    const result = pngBlob('<svg/>', new AbortController().signal);
    const rejected = expect(result).rejects.toThrow('Try saving SVG instead');
    loadedImage().onerror?.();
    await rejected;
    expect(drawingContext.drawImage).not.toHaveBeenCalled();
    expect(loadedImage().onload).toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:local-print');
  });

  it('reports failed PNG encoding without retaining the image URL', async () => {
    vi.spyOn(canvas, 'toBlob').mockImplementation((callback) => callback(null));
    const result = pngBlob('<svg/>', new AbortController().signal);
    const rejected = expect(result).rejects.toThrow('PNG encoding failed');
    loadedImage().onload?.();
    await rejected;
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:local-print');
  });

  it('owns download cleanup so navigation can release URLs and timers', () => {
    const click = vi.fn();
    const link = { href: '', download: '', click };
    const schedule = vi.fn<(callback: () => void, delay: number) => number>().mockReturnValue(123);
    const cancel = vi.fn();
    vi.stubGlobal('document', { createElement: () => link });
    vi.stubGlobal('window', { setTimeout: schedule, clearTimeout: cancel });
    const cleanup = download(new Blob(['art']), 'my-print.svg');
    expect(link).toMatchObject({ href: 'blob:local-print', download: 'my-print.svg' });
    expect(click).toHaveBeenCalledOnce();
    expect(schedule).toHaveBeenCalledWith(expect.any(Function), 2000);
    cleanup();
    expect(cancel).toHaveBeenCalledExactlyOnceWith(123);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:local-print');
  });

  it('releases a partially created download if the browser refuses it', () => {
    vi.stubGlobal('document', { createElement: () => { throw new Error('Download refused'); } });
    expect(() => download(new Blob(['art']), 'my-print.svg')).toThrow('Download refused');
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:local-print');
  });
});

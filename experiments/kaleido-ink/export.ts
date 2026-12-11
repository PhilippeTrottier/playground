export async function pngBlob(svg: string, signal: AbortSignal): Promise<Blob> {
  const image = new Image();
  const source = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        image.onload = null;
        image.onerror = null;
        signal.removeEventListener('abort', abort);
      };
      const abort = () => {
        cleanup();
        image.src = '';
        reject(new DOMException('Export cancelled', 'AbortError'));
      };
      image.onload = () => { cleanup(); resolve(); };
      image.onerror = () => {
        cleanup();
        reject(new Error('The image could not be rendered. Try saving SVG instead.'));
      };
      if (signal.aborted) abort();
      else {
        signal.addEventListener('abort', abort, { once: true });
        image.src = source;
      }
    });
    signal.throwIfAborted();
    const canvas = document.createElement('canvas');
    canvas.width = 2000;
    canvas.height = 2000;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image export is unavailable here. Try saving SVG instead.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('PNG encoding failed. Try saving SVG instead.'));
      }, 'image/png');
    });
    signal.throwIfAborted();
    return blob;
  } finally {
    image.src = '';
    URL.revokeObjectURL(source);
  }
}

/** Caller owns cleanup so navigation also releases a pending download URL. */
export function download(blob: Blob, name: string): () => void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    const timer = window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    return () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

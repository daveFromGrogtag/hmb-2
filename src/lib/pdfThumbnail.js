import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url&no-inline';
import { thumbnailDimensions } from './thumbnailSize';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function drawPdfThumbnail(file, canvas) {
  const assets = new URL(`${import.meta.env.BASE_URL}pdf-assets/`, document.baseURI);
  const task = getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: new URL('cmaps/', assets).href,
    cMapPacked: true,
    iccUrl: new URL('iccs/', assets).href,
    standardFontDataUrl: new URL('standard_fonts/', assets).href,
    wasmUrl: new URL('wasm/', assets).href,
    canvasMaxAreaInBytes: 64 * 1024 * 1024,
    stopAtErrors: true,
  });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const original = page.getViewport({ scale: 1 });
    const { width, height, scale } = thumbnailDimensions(original.width, original.height);
    canvas.width = width;
    canvas.height = height;
    await page.render({ canvas, viewport: page.getViewport({ scale }) }).promise;
  } catch (error) {
    if (error.name === 'PasswordException') throw new Error('Choose a PDF without password protection.');
    throw error;
  } finally {
    await task.destroy();
  }
}

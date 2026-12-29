import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url&no-inline';

GlobalWorkerOptions.workerSrc = workerUrl;

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_FILES = 20;

export async function readPdfText(file, onPage) {
  if (file.size > MAX_PDF_BYTES) throw new Error(`${file.name} is larger than 10 MB.`);
  const assets = new URL(`${import.meta.env.BASE_URL}pdf-assets/`, document.baseURI);
  const task = getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: new URL('cmaps/', assets).href,
    cMapPacked: true,
    iccUrl: new URL('iccs/', assets).href,
    standardFontDataUrl: new URL('standard_fonts/', assets).href,
    wasmUrl: new URL('wasm/', assets).href,
    stopAtErrors: true,
  });
  try {
    const pdf = await task.promise;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      try {
        const { items } = await page.getTextContent();
        await onPage(items, pageNumber, page);
      } finally {
        page.cleanup();
      }
    }
  } catch (error) {
    if (error.name === 'PasswordException') throw new Error(`${file.name} is password protected.`);
    throw error;
  } finally {
    await task.destroy();
  }
}

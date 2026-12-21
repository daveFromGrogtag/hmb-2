import { thumbnailDimensions } from './thumbnailSize';

export const THUMBNAIL_FILE_TYPES = '.jpg,.jpeg,.tif,.tiff,.png,.pdf,image/jpeg,image/tiff,image/png,application/pdf';
const MAX_FILE_BYTES = 100 * 1024 * 1024;

async function fileKind(file) {
  const header = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const startsWith = (...bytes) => bytes.every((byte, i) => header[i] === byte);

  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) || startsWith(0xff, 0xd8, 0xff)) return 'image';
  if (startsWith(0x49, 0x49, 42, 0) || startsWith(0x4d, 0x4d, 0, 42)
    || startsWith(0x49, 0x49, 43, 0) || startsWith(0x4d, 0x4d, 0, 43)) return 'tiff';
  if (new TextDecoder().decode(header).includes('%PDF-')) return 'pdf';
  throw new Error('Choose a JPEG, TIFF, PNG, or PDF file.');
}

async function drawImageThumbnail(file, canvas) {
  const image = await createImageBitmap(file);
  try {
    const { width, height } = thumbnailDimensions(image.width, image.height);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
  } finally {
    image.close();
  }
}

async function drawTiffThumbnail(file, canvas) {
  const worker = new Worker(new URL('./tiffThumbnail.worker.js', import.meta.url), { type: 'module' });
  let timeout;
  try {
    const { width, height, rgba } = await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('The TIFF took too long to preview. Try a smaller file.')), 30_000);
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data);
      worker.onerror = () => reject(new Error('Unable to decode this TIFF.'));
      worker.postMessage(file);
    });
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
  } finally {
    clearTimeout(timeout);
    worker.terminate();
  }
}

export async function createThumbnail(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error('Choose a file up to 100 MB.');
  const kind = await fileKind(file);
  const canvas = document.createElement('canvas');
  if (kind === 'pdf') {
    const { drawPdfThumbnail } = await import('./pdfThumbnail');
    await drawPdfThumbnail(file, canvas);
  } else if (kind === 'tiff') {
    await drawTiffThumbnail(file, canvas);
  } else {
    await drawImageThumbnail(file, canvas);
  }
  const png = canvas.toDataURL('image/png');
  if (!png.startsWith('data:image/png;base64,')) throw new Error('Unable to create a PNG thumbnail.');
  return png;
}

import { fromBlob } from 'geotiff';
import { thumbnailDimensions } from './thumbnailSize';

self.onmessage = async ({ data: file }) => {
  try {
    const tiff = await fromBlob(file);
    const image = await tiff.getImage(0);
    const sourceWidth = image.getWidth();
    const sourceHeight = image.getHeight();
    const { width, height } = thumbnailDimensions(sourceWidth, sourceHeight);
    if (sourceWidth * sourceHeight > 64_000_000) {
      throw new Error('This TIFF is too large to preview. Choose a TIFF under 64 megapixels.');
    }

    const pixels = await image.readRGB({ width, height, interleave: true, enableAlpha: true, resampleMethod: 'bilinear' });
    const channels = pixels.length / (width * height);
    const scale = pixels instanceof Uint16Array ? 255 / 65535 : 1;
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let pixel = 0; pixel < width * height; pixel++) {
      const source = pixel * channels;
      const target = pixel * 4;
      rgba[target] = pixels[source] * scale;
      rgba[target + 1] = pixels[source + 1] * scale;
      rgba[target + 2] = pixels[source + 2] * scale;
      rgba[target + 3] = channels > 3 ? pixels[source + 3] * scale : 255;
    }
    self.postMessage({ width, height, rgba }, [rgba.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};

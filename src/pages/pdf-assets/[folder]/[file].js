import { readdir, readFile } from 'node:fs/promises';

const pdfPackage = new URL('.', import.meta.resolve('pdfjs-dist/package.json'));
const folders = ['cmaps', 'iccs', 'standard_fonts', 'wasm'];

export async function getStaticPaths() {
  const groups = await Promise.all(folders.map(async folder => {
    const files = await readdir(new URL(`${folder}/`, pdfPackage), { withFileTypes: true });
    return files.filter(file => file.isFile()).map(file => ({
      params: { folder, file: file.name },
      props: { source: new URL(`${folder}/${file.name}`, pdfPackage) },
    }));
  }));
  return groups.flat();
}

export async function GET({ params: { file }, props: { source } }) {
  const data = await readFile(source);
  const type = file.endsWith('.wasm') ? 'application/wasm'
    : file.endsWith('.js') ? 'text/javascript'
      : 'application/octet-stream';
  return new Response(data, { headers: { 'Content-Type': type } });
}

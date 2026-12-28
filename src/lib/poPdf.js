import { readPdfText } from './pdfText';
import { parsePurchaseOrderPages } from './poParser.js';

export { MAX_PDF_FILES as MAX_PO_PDF_FILES } from './pdfText';
export { parsePurchaseOrderPage } from './poParser.js';

export async function readPurchaseOrderPdf(file) {
  const pages = [];
  await readPdfText(file, items => pages.push(items));
  return parsePurchaseOrderPages(pages, file.name);
}

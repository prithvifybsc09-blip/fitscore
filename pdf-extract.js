// Uses pdfjs-dist (the actively maintained engine behind Firefox's PDF viewer)
// instead of the old 'pdf-parse' package, which fails on many modern PDFs
// (e.g. "bad XRef entry" errors on PDFs that use compressed cross-reference streams).
async function extractPdfText(buffer) {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  let fullText = '';
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => item.str).join(' ');
    fullText += pageText + '\n';
  }

  return fullText;
}

module.exports = extractPdfText;

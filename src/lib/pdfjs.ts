import type { PDFDocumentProxy } from 'pdfjs-dist';

// pdf.js wird erst bei Bedarf geladen (groß); gemeinsam für Anzeige und Auslesen von PDFs.
let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;
export function loadPdfjs() {
  pdfjsPromise ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return pdfjsPromise;
}

/** PDF öffnen (gleiche Einstellungen wie die Anzeige: ohne WebAssembly, ohne XFA) */
export async function openPdf(data: ArrayBuffer | Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  return pdfjs.getDocument({
    data: data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0)),
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    wasmUrl: '/pdfjs/wasm/',
    useWasm: false,
    enableXfa: false,
  }).promise;
}

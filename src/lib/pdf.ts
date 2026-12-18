import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfExtractionResult {
  text: string;
  pageCount: number;
  pageCanvases: HTMLCanvasElement[];
  thumbnailDataUrl: string;
}

/**
 * Extracts all text layers from a PDF and renders up to the first 2 pages to canvas
 * for local barcode scanning and thumbnail generation.
 */
export async function extractPdfContent(file: Blob): Promise<PdfExtractionResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(buffer)});
  const pdf = await loadingTask.promise;

  const textParts: string[] = [];
  const pageCanvases: HTMLCanvasElement[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        currentLine += (currentLine && str && !currentLine.endsWith(' ') ? ' ' : '') + str;
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    textParts.push(lines.join('\n'));

    // Render first 2 pages at high scale for reliable barcode extraction
    if (pageNum <= 2) {
      const viewport = page.getViewport({scale: 2.2});
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({canvasContext: ctx, viewport, canvas}).promise;
        pageCanvases.push(canvas);
      }
    }
  }

  let thumbnailDataUrl = '';
  if (pageCanvases[0]) {
    thumbnailDataUrl = createThumbnailFromCanvas(pageCanvases[0], 360);
  }

  return {
    text: textParts.join('\n\n'),
    pageCount: pdf.numPages,
    pageCanvases,
    thumbnailDataUrl,
  };
}

/** Renders all pages of a stored PDF blob into canvases for the in-app original viewer. */
export async function renderPdfPagesForViewer(file: Blob, maxPages = 6): Promise<string[]> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({data: new Uint8Array(buffer)}).promise;
  const dataUrls: string[] = [];
  const limit = Math.min(pdf.numPages, maxPages);

  for (let i = 1; i <= limit; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({scale: 1.75});
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({canvasContext: ctx, viewport, canvas}).promise;
      dataUrls.push(canvas.toDataURL('image/jpeg', 0.88));
    }
  }
  return dataUrls;
}

export function createThumbnailFromCanvas(source: HTMLCanvasElement, maxWidth = 360): string {
  const ratio = Math.min(1, maxWidth / source.width);
  const w = Math.max(1, Math.round(source.width * ratio));
  const h = Math.max(1, Math.round(source.height * ratio));
  const thumb = document.createElement('canvas');
  thumb.width = w;
  thumb.height = h;
  const ctx = thumb.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  return thumb.toDataURL('image/jpeg', 0.78);
}

export async function loadImageToCanvas(blob: Blob): Promise<{
  canvas: HTMLCanvasElement;
  thumbnailDataUrl: string;
}> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Afbeelding kon niet geladen worden.'));
      el.src = url;
    });

    const maxDim = 2200;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas-context niet beschikbaar.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return {
      canvas,
      thumbnailDataUrl: createThumbnailFromCanvas(canvas, 360),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

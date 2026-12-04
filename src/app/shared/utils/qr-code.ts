import { BarcodeFormat, EncodeHintType, QRCodeWriter } from '@zxing/library';

const MAX_QR_CONTENT_LENGTH = 2048;

/** Generates a local SVG QR preview without sending its payload to an external service. */
export function createQrSvgDataUrl(rawContent: string): string {
  const content = rawContent.trim();
  if (!content) return '';
  if (content.length > MAX_QR_CONTENT_LENGTH) {
    throw new Error('El contenido supera el límite de 2048 caracteres para generar el QR.');
  }

  const hints = new Map<EncodeHintType, unknown>([
    [EncodeHintType.MARGIN, 4]
  ]);
  const matrix = new QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, 0, 0, hints);
  const width = matrix.getWidth();
  const height = matrix.getHeight();
  const modules: string[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (matrix.get(x, y)) modules.push(`M${x} ${y}h1v1h-1z`);
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${modules.join('')}" fill="#111"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

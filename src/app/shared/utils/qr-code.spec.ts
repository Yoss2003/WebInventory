import { createQrSvgDataUrl } from './qr-code';

describe('createQrSvgDataUrl', () => {
  it('returns an empty value for blank content', () => {
    expect(createQrSvgDataUrl('   ')).toBe('');
  });

  it('generates an SVG QR locally for the supplied content', () => {
    const result = createQrSvgDataUrl('https://example.com/payment');

    expect(result.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(result.split(',')[1])).toContain('<svg');
    expect(decodeURIComponent(result.split(',')[1])).toContain('<path');
  });

  it('rejects content exceeding the configured QR limit', () => {
    expect(() => createQrSvgDataUrl('x'.repeat(2049)))
      .toThrow('2048 caracteres');
  });
});

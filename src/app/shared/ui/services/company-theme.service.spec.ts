import { DOCUMENT } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CompanyThemeService } from './company-theme.service';

describe('CompanyThemeService', () => {
  let service: CompanyThemeService;
  let root: { style: { setProperty: ReturnType<typeof vi.fn> }; setAttribute: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    root = {
      style: { setProperty: vi.fn() },
      setAttribute: vi.fn()
    };
    TestBed.configureTestingModule({
      providers: [
        CompanyThemeService,
        { provide: DOCUMENT, useValue: { documentElement: root } },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    });
    service = TestBed.inject(CompanyThemeService);
  });

  it('preserves the exact company color for brand surfaces and calculates readable foregrounds', () => {
    service.apply('#A2D149');

    expect(root.style.setProperty).toHaveBeenCalledWith('--inv-company-accent', '#A2D149');

    const ink = root.style.setProperty.mock.calls
      .find(([property]) => property === '--inv-company-accent-ink')?.[1] as string;
    expect(ink).toMatch(/^#[0-9A-F]{6}$/);
    expect(ink).not.toBe('#A2D149');
    expect(contrastRatio(ink, mixHex('#A2D149', '#CCCFD2', 0.26))).toBeGreaterThanOrEqual(4.5);

    const darkInk = root.style.setProperty.mock.calls
      .find(([property]) => property === '--inv-company-accent-ink-dark')?.[1] as string;
    expect(contrastRatio(darkInk, mixHex('#A2D149', '#172531', 0.20))).toBeGreaterThanOrEqual(4.5);
  });

  it('preserves a dark company accent and derives a readable foreground for its light surface', () => {
    service.apply('#234567');

    expect(root.style.setProperty).toHaveBeenCalledWith('--inv-company-accent', '#234567');

    const ink = root.style.setProperty.mock.calls
      .find(([property]) => property === '--inv-company-accent-ink')?.[1] as string;
    expect(ink).toMatch(/^#[0-9A-F]{6}$/);
    expect(contrastRatio(ink, mixHex('#234567', '#CCCFD2', 0.26))).toBeGreaterThanOrEqual(4.5);
  });

  it('chooses a contrasting foreground for the solid company accent', () => {
    service.apply('#F3E45C');

    expect(root.style.setProperty).toHaveBeenCalledWith('--inv-company-on-accent', '#12202B');
    service.apply('#174A78');
    expect(root.style.setProperty).toHaveBeenCalledWith('--inv-company-on-accent', '#FFFFFF');
  });

  it('falls back safely when the company color is invalid', () => {
    service.apply('not-a-color');

    expect(root.style.setProperty).toHaveBeenCalledWith('--inv-company-accent', '#A2D149');
    const ink = root.style.setProperty.mock.calls
      .find(([property]) => property === '--inv-company-accent-ink')?.[1] as string;
    expect(contrastRatio(ink, mixHex('#A2D149', '#CCCFD2', 0.26))).toBeGreaterThanOrEqual(4.5);
  });

  it('continues to apply appearance and display preferences through root attributes', () => {
    service.setAppearance('light');
    service.setDisplayPreferences(false, true, true);

    expect(root.setAttribute).toHaveBeenCalledWith('data-inv-theme', 'light');
    expect(root.setAttribute).toHaveBeenCalledWith('data-inv-show-thumbnails', 'false');
    expect(root.setAttribute).toHaveBeenCalledWith('data-inv-compact-view', 'true');
    expect(root.setAttribute).toHaveBeenCalledWith('data-inv-reduce-motion', 'true');
  });
});

function contrastRatio(leftHex: string, rightHex: string): number {
  const left = relativeLuminance(parseHex(leftHex));
  const right = relativeLuminance(parseHex(rightHex));
  return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05);
}

function parseHex(hex: string): number[] {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
}

function relativeLuminance(rgb: number[]): number {
  const linear = rgb.map(channel => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : Math.pow((normalized + 0.055) / 1.055, 2.4);
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}


function mixHex(foreground: string, background: string, weight: number): string {
  const foregroundRgb = parseHex(foreground);
  const backgroundRgb = parseHex(background);
  const mixed = foregroundRgb.map((channel, index) =>
    Math.round(channel * weight + backgroundRgb[index] * (1 - weight)));
  return `#${mixed.map(channel => channel.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

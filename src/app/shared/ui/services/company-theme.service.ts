import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

/** Solo gobierna colores de interfaz. No modifica sesión, permisos ni datos. */
@Injectable({ providedIn: 'root' })
export class CompanyThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly fallback = '#A2D149';
  private readonly darkText = '#12202B';
  private readonly white = '#FFFFFF';
  private readonly lightSurface = '#DDE5E9';
  private readonly darkSurface = '#172531';
  private readonly lightBrandMix = 0.26;
  private readonly darkBrandMix = 0.20;
  private readonly minimumTextContrast = 4.5;

  apply(input?: string | null): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const color = typeof input === 'string' && /^#[0-9a-f]{6}$/i.test(input.trim())
      ? input.trim().toUpperCase() : this.fallback;
    const rgb = this.parseHex(color);
    const darkTextRgb = this.parseHex(this.darkText);
    const whiteRgb = this.parseHex(this.white);
    const lightBrandSurface = this.mixColors(rgb, this.parseHex(this.lightSurface), this.lightBrandMix);
    const darkBrandSurface = this.mixColors(rgb, this.parseHex(this.darkSurface), this.darkBrandMix);
    const style = this.document.documentElement.style;

    style.setProperty('--inv-company-accent', color);
    style.setProperty('--inv-company-on-accent',
      this.contrastRatio(rgb, darkTextRgb) >= this.contrastRatio(rgb, whiteRgb)
        ? this.darkText : this.white);
    style.setProperty('--inv-company-accent-ink',
      this.getReadableInk(rgb, lightBrandSurface, darkTextRgb));
    style.setProperty('--inv-company-accent-ink-dark',
      this.getReadableInk(rgb, darkBrandSurface, whiteRgb));
  }

  setDisplayPreferences(showThumbnails: boolean, compactView: boolean, reduceMotion: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const root = this.document.documentElement;
    root.setAttribute('data-inv-show-thumbnails', String(showThumbnails));
    root.setAttribute('data-inv-compact-view', String(compactView));
    root.setAttribute('data-inv-reduce-motion', String(reduceMotion));
  }

  setAppearance(appearance: 'light' | 'dark' | null): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.document.documentElement.setAttribute('data-inv-theme', appearance ?? 'dark');
  }

  reset(): void {
    this.apply(null);
    this.setAppearance('dark');
    this.setDisplayPreferences(true, false, false);
  }

  /** Deriva una variante de marca con contraste suficiente sobre el fondo tintado del tema. */
  private getReadableInk(color: number[], surface: number[], target: number[]): string {
    if (this.contrastRatio(color, surface) >= this.minimumTextContrast) return this.toHex(color);

    for (let step = 1; step <= 100; step++) {
      const amount = step / 100;
      const candidate = color.map((channel, index) =>
        Math.round(channel + (target[index] - channel) * amount));
      if (this.contrastRatio(candidate, surface) >= this.minimumTextContrast) {
        return this.toHex(candidate);
      }
    }

    return this.toHex(target);
  }

  private mixColors(foreground: number[], background: number[], weight: number): number[] {
    return foreground.map((channel, index) =>
      Math.round(channel * weight + background[index] * (1 - weight)));
  }

  private parseHex(color: string): number[] {
    return [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
  }

  private toHex(rgb: number[]): string {
    return `#${rgb.map(channel => Math.max(0, Math.min(255, channel))
      .toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  }

  private relativeLuminance(rgb: number[]): number {
    const linear = rgb.map(channel => {
      const normalized = channel / 255;
      return normalized <= 0.04045
        ? normalized / 12.92
        : Math.pow((normalized + 0.055) / 1.055, 2.4);
    });
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  }

  private contrastRatio(left: number[], right: number[]): number {
    const first = this.relativeLuminance(left);
    const second = this.relativeLuminance(right);
    const lighter = Math.max(first, second);
    const darker = Math.min(first, second);
    return (lighter + 0.05) / (darker + 0.05);
  }
}

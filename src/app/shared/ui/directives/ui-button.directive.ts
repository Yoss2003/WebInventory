import {
  Directive,
  ElementRef,
  OnChanges,
  OnInit,
  Renderer2,
  computed,
  input
} from '@angular/core';

export type UiButtonTone = 'primary' | 'secondary' | 'danger' | 'ghost' | 'close';
export type UiButtonSize = 'default' | 'compact' | 'large';

/** Clase, tono y estado de carga consistentes sin modificar eventos ni formularios. */
@Directive({
  selector: 'button[appUiButton]',
  standalone: true,
  host: {
    'class': 'ui-v2-button',
    '[class.ui-v2-button--primary]': 'effectiveTone() === "primary"',
    '[class.ui-v2-button--secondary]': 'effectiveTone() === "secondary"',
    '[class.ui-v2-button--danger]': 'effectiveTone() === "danger"',
    '[class.ui-v2-button--ghost]': 'effectiveTone() === "ghost"',
    '[class.ui-v2-button--close]': 'effectiveTone() === "close"',
    '[class.ui-v2-button--size-compact]': 'size() === "compact"',
    '[class.ui-v2-button--size-large]': 'size() === "large"',
    '[class.ui-v2-button--block]': 'block()',
    '[class.ui-v2-button--loading]': 'loading()',
    '[attr.aria-busy]': 'loading() ? "true" : null',
    '[attr.aria-live]': 'loading() ? "polite" : null'
  }
})
export class UiButtonDirective implements OnInit, OnChanges {
  readonly tone = input<UiButtonTone | '' | undefined>('secondary', { alias: 'appUiButton' });
  readonly size = input<UiButtonSize>('default', { alias: 'uiButtonSize' });
  readonly block = input(false, { alias: 'uiButtonBlock' });
  readonly loading = input(false, { alias: 'uiButtonLoading' });
  readonly loadingText = input('Cargando', { alias: 'uiButtonLoadingText' });

  readonly effectiveTone = computed<UiButtonTone>(() => {
    const value = this.tone();
    return value && value.length > 0 ? value as UiButtonTone : 'secondary';
  });

  private loadingLabel?: HTMLSpanElement;

  constructor(
    private readonly host: ElementRef<HTMLButtonElement>,
    private readonly renderer: Renderer2
  ) {}

  ngOnInit(): void {
    const container = this.renderer.createElement('span') as HTMLSpanElement;
    const spinner = this.renderer.createElement('span') as HTMLSpanElement;
    const label = this.renderer.createElement('span') as HTMLSpanElement;

    this.renderer.addClass(container, 'ui-v2-button__loading');
    this.renderer.addClass(spinner, 'ui-v2-button__loading-spinner');
    this.renderer.addClass(label, 'ui-v2-button__loading-text');
    this.renderer.setAttribute(container, 'role', 'status');
    this.renderer.setAttribute(container, 'aria-live', 'polite');
    this.renderer.appendChild(container, spinner);
    this.renderer.appendChild(container, label);
    this.renderer.appendChild(this.host.nativeElement, container);

    this.loadingLabel = label;
    this.updateLoadingLabel();
  }

  ngOnChanges(): void {
    this.updateLoadingLabel();
  }

  private updateLoadingLabel(): void {
    if (!this.loadingLabel) return;
    const text = String(this.loadingText() ?? '').trim() || 'Cargando';
    this.renderer.setProperty(this.loadingLabel, 'textContent', text);
  }
}

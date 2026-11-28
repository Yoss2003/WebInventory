import { Directive, ElementRef, Input, OnChanges, OnDestroy, Renderer2, SimpleChanges } from '@angular/core';

@Directive({
  selector: '[appUiTablePaging]',
  standalone: true
})
export class UiTablePagingDirective implements OnChanges, OnDestroy {
  @Input('appUiTablePaging') tableId = '';
  @Input() uiTablePagingLoading = false;

  private overlay?: HTMLElement;
  private firstLoadPending = false;
  private loadingInputInitialized = false;

  constructor(
    private readonly element: ElementRef<HTMLElement>,
    private readonly renderer: Renderer2
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tableId']) {
      this.renderer.addClass(this.element.nativeElement, 'ui-table-paging-host');
    }

    const loadingChange = changes['uiTablePagingLoading'];
    if (loadingChange) {
      if (!this.loadingInputInitialized) {
        this.loadingInputInitialized = true;
        this.firstLoadPending = Boolean(loadingChange.currentValue);
      } else if (!loadingChange.currentValue) {
        // El primer ciclo termina al recibir su primer false. Las recargas posteriores no muestran skeleton.
        this.firstLoadPending = false;
      }
      this.updateOverlay();
    }
  }

  ngOnDestroy(): void {
    if (this.overlay?.parentElement) this.renderer.removeChild(this.element.nativeElement, this.overlay);
    this.renderer.removeClass(this.element.nativeElement, 'ui-table-paging-host');
    this.renderer.removeAttribute(this.element.nativeElement, 'aria-busy');
    this.renderer.removeStyle(this.element.nativeElement, '--ui-table-header-height');
  }

  private updateOverlay(): void {
    const host = this.element.nativeElement;
    const loading = Boolean(this.uiTablePagingLoading);
    const showSkeleton = loading && this.firstLoadPending;
    this.renderer.setAttribute(host, 'aria-busy', loading ? 'true' : 'false');

    if (!showSkeleton) {
      if (this.overlay?.parentElement) this.renderer.removeChild(host, this.overlay);
      this.overlay = undefined;
      return;
    }

    if (this.overlay) return;

    const overlay = this.renderer.createElement('div') as HTMLElement;
    this.renderer.addClass(overlay, 'ui-table-paging-skeleton');
    this.renderer.addClass(overlay, 'ui-table-skeleton');
    this.renderer.setAttribute(overlay, 'role', 'status');
    this.renderer.setAttribute(overlay, 'aria-label', 'Cargando registros de la tabla');
    for (let rowIndex = 0; rowIndex < 6; rowIndex++) {
      const row = this.renderer.createElement('div') as HTMLElement;
      this.renderer.addClass(row, 'ui-table-skeleton__row');
      for (let cellIndex = 0; cellIndex < 5; cellIndex++) {
        const cell = this.renderer.createElement('span') as HTMLElement;
        this.renderer.addClass(cell, 'ui-table-skeleton__cell');
        this.renderer.appendChild(row, cell);
      }
      this.renderer.appendChild(overlay, row);
    }

    const table = host.querySelector('table');
    const tableHead = table?.querySelector('thead');
    const materialHead = host.querySelector('.mat-mdc-header-row');
    const headerHeight = tableHead?.getBoundingClientRect().height ||
      materialHead?.getBoundingClientRect().height || 48;
    this.renderer.setStyle(host, '--ui-table-header-height', `${Math.ceil(headerHeight)}px`);
    if (table) this.renderer.insertBefore(host, overlay, table);
    else this.renderer.appendChild(host, overlay);
    this.overlay = overlay;
  }
}

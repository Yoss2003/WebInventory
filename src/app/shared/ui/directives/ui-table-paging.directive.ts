import { Directive, ElementRef, Input, OnChanges, OnDestroy, Renderer2, SimpleChanges } from '@angular/core';
import { Subscription } from 'rxjs';
import { UiTablePagingLoadingService } from '../services/ui-table-paging-loading.service';

@Directive({
  selector: '[appUiTablePaging]',
  standalone: true
})
export class UiTablePagingDirective implements OnChanges, OnDestroy {
  @Input('appUiTablePaging') tableId = '';
  @Input() uiTablePagingLoading = false;

  private subscription?: Subscription;
  private overlay?: HTMLElement;
  private serviceLoading = false;

  constructor(
    private readonly element: ElementRef<HTMLElement>,
    private readonly renderer: Renderer2,
    private readonly pagingLoading: UiTablePagingLoadingService
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tableId']) this.connect();
    if (changes['uiTablePagingLoading']) this.updateOverlay();
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    if (this.overlay?.parentElement) this.renderer.removeChild(this.element.nativeElement, this.overlay);
    this.renderer.removeClass(this.element.nativeElement, 'ui-table-paging-host');
    this.renderer.removeAttribute(this.element.nativeElement, 'aria-busy');
  }

  private connect(): void {
    this.subscription?.unsubscribe();
    const id = String(this.tableId ?? '').trim();
    if (!id) {
      this.serviceLoading = false;
      this.updateOverlay();
      return;
    }
    this.renderer.addClass(this.element.nativeElement, 'ui-table-paging-host');
    this.subscription = this.pagingLoading.observe(id).subscribe(active => {
      this.serviceLoading = active;
      this.updateOverlay();
    });
  }

  private updateOverlay(): void {
    const active = this.serviceLoading || this.uiTablePagingLoading;
    const host = this.element.nativeElement;
    this.renderer.setAttribute(host, 'aria-busy', active ? 'true' : 'false');

    if (!active) {
      if (this.overlay?.parentElement) this.renderer.removeChild(host, this.overlay);
      this.overlay = undefined;
      return;
    }

    if (this.overlay) return;
    const overlay = this.renderer.createElement('div') as HTMLElement;
    this.renderer.addClass(overlay, 'ui-table-paging-skeleton');
    this.renderer.setAttribute(overlay, 'role', 'status');
    this.renderer.setAttribute(overlay, 'aria-label', 'Cargando registros de la tabla');

    // Keep the table header and all existing row contents visible. The
    // indicator is inserted before the table and sticks just below its header.
    const table = host.querySelector('table');
    const tableHead = table?.querySelector('thead');
    const materialHead = host.querySelector('.mat-mdc-header-row');
    const headerHeight = tableHead?.getBoundingClientRect().height ||
      materialHead?.getBoundingClientRect().height || 0;
    this.renderer.setStyle(host, '--ui-table-header-height', `${Math.ceil(headerHeight)}px`);
    if (table) this.renderer.insertBefore(host, overlay, table);
    else this.renderer.appendChild(host, overlay);
    this.overlay = overlay;
  }
}

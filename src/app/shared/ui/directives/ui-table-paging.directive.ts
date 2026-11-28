import { Directive, ElementRef, Input, OnChanges, OnDestroy, Renderer2, SimpleChanges } from '@angular/core';

@Directive({ selector: '[appUiTablePaging]', standalone: true })
export class UiTablePagingDirective implements OnChanges, OnDestroy {
  @Input('appUiTablePaging') tableId = '';
  @Input() uiTablePagingLoading = false;

  constructor(
    private readonly element: ElementRef<HTMLElement>,
    private readonly renderer: Renderer2
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    const host = this.element.nativeElement;
    if (changes['tableId']) {
      this.renderer.addClass(host, 'ui-table-paging-host');
      this.renderer.setAttribute(host, 'data-table-id', String(this.tableId || ''));
    }
    if (changes['uiTablePagingLoading']) {
      this.renderer.setAttribute(host, 'aria-busy', this.uiTablePagingLoading ? 'true' : 'false');
    }
  }

  ngOnDestroy(): void {
    const host = this.element.nativeElement;
    this.renderer.removeClass(host, 'ui-table-paging-host');
    this.renderer.removeAttribute(host, 'aria-busy');
    this.renderer.removeAttribute(host, 'data-table-id');
  }
}

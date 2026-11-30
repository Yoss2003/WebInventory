import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { UiButtonDirective } from '../../directives/ui-button.directive';
import { MatSelectModule } from '@angular/material/select';
import { UiSelectComponent } from '../ui-select/ui-select.component';

@Component({
  selector: 'app-ui-pagination',
  standalone: true,
  host: { class: 'ui-pagination-host' },
  imports: [CommonModule, MatIconModule, UiButtonDirective, MatSelectModule, UiSelectComponent],
  templateUrl: './ui-pagination.component.html',
  styleUrl: './ui-pagination.component.scss'
})
export class UiPaginationComponent implements OnChanges {
  @Input() totalItems = 0;
  @Input() page = 1;
  @Input() pageSize = 10;
  @Input() pageSizeOptions: number[] = [10, 20, 50, 100];
  @Input() label = 'registros';
  @Input() loadingId: string | null = null;
  @Output() pageChange = new EventEmitter<number>();
  @Output() pageSizeChange = new EventEmitter<number>();

  private get normalizedTotal(): number {
    return Number.isFinite(this.totalItems) ? Math.max(0, Math.floor(this.totalItems)) : 0;
  }

  private get normalizedPageSize(): number {
    return Number.isFinite(this.pageSize) && this.pageSize > 0
      ? Math.max(1, Math.floor(this.pageSize))
      : 1;
  }

  private get normalizedPage(): number {
    return Number.isFinite(this.page) ? Math.max(1, Math.floor(this.page)) : 1;
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.normalizedTotal / this.normalizedPageSize));
  }

  get startItem(): number {
    return this.normalizedTotal === 0 ? 0 : (this.normalizedPage - 1) * this.normalizedPageSize + 1;
  }

  get endItem(): number {
    return Math.min(this.normalizedTotal, this.normalizedPage * this.normalizedPageSize);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['totalItems'] || changes['pageSize'] || changes['page']) {
      const correctedPage = Math.min(this.totalPages, this.normalizedPage);
      if (correctedPage !== this.page) this.pageChange.emit(correctedPage);
    }
  }

  goTo(page: number): void {
    const next = Math.min(this.totalPages, Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1));
    if (next !== this.page) this.pageChange.emit(next);
  }

  changePageSize(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (!this.pageSizeOptions.includes(value) || value === this.pageSize) return;

    this.pageSizeChange.emit(value);
    this.pageChange.emit(1);
  }

  changePageSizeValue(value: number | string): void {
    const nextSize = Number(value);
    if (!Number.isFinite(nextSize) || nextSize <= 0 || nextSize === this.pageSize) return;
    this.pageSizeChange.emit(nextSize);
  }
}

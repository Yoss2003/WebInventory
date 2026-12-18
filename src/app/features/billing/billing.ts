import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { ModalShellComponent } from '../../shared/ui/components/modal-shell/modal-shell.component';
import { ModalStandardService } from '../../shared/ui/services/modal-standard.service';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { UiTablePanelComponent } from '../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../shared/ui/components/ui-table-empty-row.component';
import { UiPaginationComponent } from '../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiSelectComponent, UiSelectOption } from '../../shared/ui/components/ui-select/ui-select.component';
import { SunatBillingService, SunatDocumentStatus, SunatDocumentFilters } from '../../core/services/sunat-billing';
import { ToastService } from '../../shared/toast/toast.service';
import { SunatDocumentDiagnosticDialogComponent } from '../configuration/user-preferences/user-preferences';

@Component({
  selector: 'app-billing',
  standalone: true,
  imports: [CommonModule, UiButtonDirective, UiPageHeadingComponent, UiTablePanelComponent,
    UiTableEmptyRowComponent, UiPaginationComponent, UiSelectComponent],
  templateUrl: './billing.html',
  styleUrl: './billing.scss'
})
export class BillingComponent implements OnInit, OnDestroy {
  private readonly api = inject(SunatBillingService);
  private readonly modalStandards = inject(ModalStandardService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  documents: SunatDocumentStatus[] = [];
  loading = false;
  hasLoaded = false;
  error = false;
  page = 1;
  pageSize = 10;
  documentType = '';
  status = '';
  advanced: SunatDocumentFilters = {};
  private polling: ReturnType<typeof setInterval> | null = null;

  readonly typeOptions: UiSelectOption[] = [
    { value: '', label: 'Todos los documentos' },
    { value: '01', label: 'Facturas' },
    { value: '03', label: 'Boletas' }
  ];
  readonly statusOptions: UiSelectOption[] = [
    { value: '', label: 'Todos los estados' },
    { value: 'WaitingConfiguration', label: 'Esperando configuración' },
    { value: 'Queued', label: 'En cola' },
    { value: 'Processing', label: 'Enviando a SUNAT' },
    { value: 'Retry', label: 'Reintento programado' },
    { value: 'Accepted', label: 'Aceptado por SUNAT' },
    { value: 'Rejected', label: 'Rechazado por SUNAT' },
    { value: 'ReviewRequired', label: 'Requiere revisión' }
  ];

  get visibleDocuments(): SunatDocumentStatus[] { return this.documents; }
  get paginatedDocuments(): SunatDocumentStatus[] {
    const start = (this.page - 1) * this.pageSize;
    return this.visibleDocuments.slice(start, start + this.pageSize);
  }

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { if (this.polling) clearInterval(this.polling); }

  load(): void {
    if (this.loading) return;
    this.loading = true;
    this.cdr.markForCheck();
    const filters: SunatDocumentFilters = {
      ...this.advanced,
      documentType: this.documentType || undefined,
      status: this.status || undefined
    };
    this.api.getDocuments(filters).subscribe({
      next: rows => {
        this.documents = rows || [];
        this.error = false;
        this.hasLoaded = true;
        this.loading = false;
        this.page = 1;
        this.syncPolling();
        this.cdr.markForCheck();
      },
      error: err => {
        this.error = true;
        this.hasLoaded = true;
        this.loading = false;
        this.toast.error(String(err?.error?.error || 'No se pudieron consultar los comprobantes.'), 'Facturación');
        this.cdr.markForCheck();
      },
      complete: () => { this.loading = false; this.cdr.markForCheck(); }
    });
  }

  private syncPolling(): void {
    const pending = this.documents.some(x => x.status === 'Queued' || x.status === 'Processing');
    if (!pending) { if (this.polling) clearInterval(this.polling); this.polling = null; return; }
    if (!this.polling) this.polling = setInterval(() => this.load(), 8000);
  }

  openAdvancedFilters(): void {
    const ref = this.modalStandards.open(SunatAdvancedFiltersDialogComponent, 'filters', {
      width: 'min(560px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      data: { ...this.advanced }
    });
    ref.afterClosed().subscribe((result?: SunatDocumentFilters) => {
      if (!result) return;
      this.advanced = result;
      this.load();
    });
  }

  clearAdvancedFilters(): void { this.advanced = {}; this.load(); }

  openDiagnostic(item: SunatDocumentStatus): void {
    this.modalStandards.open(SunatDocumentDiagnosticDialogComponent, 'detail', {
      width: 'min(680px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 24px)',
      height: 'auto',
      data: item
    });
  }

  downloadCdr(item: SunatDocumentStatus): void {
    this.api.downloadCdr(item.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${item.documentType}-${item.series}-${this.formatNumber(item.number)}.zip`;
        anchor.click();
        URL.revokeObjectURL(url);
      },
      error: err => this.toast.error(String(err?.error?.error || 'SUNAT todavía no ha entregado el CDR.'), 'Constancia SUNAT')
    });
  }

  formatNumber(value: number): string { return Number.isInteger(value) && value > 0 ? String(value).padStart(8, '0') : String(value); }
  typeLabel(value: string): string { return value === '01' ? 'Factura' : value === '03' ? 'Boleta' : value; }
  statusLabel(value: string): string {
    const labels: Record<string, string> = {
      WaitingConfiguration: 'Esperando configuración', Queued: 'En cola', Processing: 'Enviando a SUNAT',
      Retry: 'Reintento programado', Accepted: 'Aceptado por SUNAT', Rejected: 'Rechazado por SUNAT',
      ReviewRequired: 'Requiere revisión'
    };
    return labels[value] || value;
  }
}

@Component({
  selector: 'app-sunat-advanced-filters-dialog',
  standalone: true,
  imports: [CommonModule, UiButtonDirective, ModalShellComponent],
  template: `
    <app-modal-shell type="filters" title="Filtro avanzado" icon="filter_alt" [infoVisible]="false"
      [closeVisible]="true" [footerVisible]="false" (closeRequested)="close()">
    <div class="billing-filter-dialog">
      <div class="billing-filter-grid">
        <fieldset><legend>Fecha de creación</legend>
          <label>Desde<input type="date" [value]="createdFrom" (input)="createdFrom=$any($event.target).value"></label>
          <label>Hasta<input type="date" [value]="createdTo" (input)="createdTo=$any($event.target).value"></label>
        </fieldset>
        <fieldset><legend>Fecha de envío a SUNAT</legend>
          <label>Desde<input type="date" [value]="submittedFrom" (input)="submittedFrom=$any($event.target).value"></label>
          <label>Hasta<input type="date" [value]="submittedTo" (input)="submittedTo=$any($event.target).value"></label>
        </fieldset>
      </div>
      <div class="billing-filter-actions"><button type="button" appUiButton="secondary" (click)="clear()">Limpiar</button><button type="button" appUiButton="primary" (click)="apply()">Aplicar filtros</button></div>
    </div>
    </app-modal-shell>`,
  styles: [`
    .billing-filter-dialog{padding:20px;display:grid;gap:20px;color:var(--inv-text)}
    .billing-filter-actions{display:flex;align-items:center;justify-content:flex-end;gap:12px}
    .billing-filter-grid{display:grid;gap:16px}
    fieldset{border:1px solid var(--inv-line);border-radius:10px;padding:14px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    legend{font-size:13px;font-weight:600;padding:0 5px}
    label{display:grid;gap:6px;font-size:12px;color:var(--inv-muted)}
    input{min-width:0;width:100%;box-sizing:border-box}
    footer{justify-content:flex-end}
    @media(max-width:560px){.billing-filter-grid fieldset{grid-template-columns:1fr}}
  `]
})
export class SunatAdvancedFiltersDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<SunatAdvancedFiltersDialogComponent>);
  private readonly initial = inject(MAT_DIALOG_DATA) as SunatDocumentFilters;
  createdFrom = this.toDateInput(this.initial.createdFromUtc);
  createdTo = this.toDateInput(this.initial.createdToUtc);
  submittedFrom = this.toDateInput(this.initial.submittedFromUtc);
  submittedTo = this.toDateInput(this.initial.submittedToUtc);
  private toDateInput(value?: string): string {
    if (!value) return '';
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  close(): void { this.dialogRef.close(); }
  clear(): void { this.createdFrom=''; this.createdTo=''; this.submittedFrom=''; this.submittedTo=''; this.apply(); }
  apply(): void {
    if ((this.createdFrom && this.createdTo && this.createdFrom > this.createdTo) ||
        (this.submittedFrom && this.submittedTo && this.submittedFrom > this.submittedTo)) return;
    this.dialogRef.close({
      createdFromUtc: this.createdFrom ? new Date(this.createdFrom + 'T00:00:00').toISOString() : undefined,
      createdToUtc: this.createdTo ? new Date(new Date(this.createdTo + 'T00:00:00').getTime() + 86400000).toISOString() : undefined,
      submittedFromUtc: this.submittedFrom ? new Date(this.submittedFrom + 'T00:00:00').toISOString() : undefined,
      submittedToUtc: this.submittedTo ? new Date(new Date(this.submittedTo + 'T00:00:00').getTime() + 86400000).toISOString() : undefined
    });
  }
}
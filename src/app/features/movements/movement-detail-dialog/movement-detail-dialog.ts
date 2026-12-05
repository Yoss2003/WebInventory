import { CompanyDatePipe } from '../../../shared/company-date.pipe';
import { CleanArticleNamePipe } from '../../../shared/clean-article-name.pipe';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MoneyPipe } from '../../../shared/money.pipe';
import { EmployeeService } from '../../../core/services/employees';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Movement } from '../../../core/models/movement.model';
import { SalesService, SaleInstallmentsSummary } from '../../../core/services/sales';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiPaginationComponent } from '../../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePagingDirective } from '../../../shared/ui/directives/ui-table-paging.directive';
import { UiTablePanelComponent } from '../../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../../shared/ui/components/ui-table-empty-row.component';
import { ToastService } from '../../../shared/toast/toast.service';

@Component({
  selector: 'app-movement-detail-dialog',
  standalone: true,
  imports: [CompanyDatePipe, 
    MoneyPipe,
    CleanArticleNamePipe,
    CommonModule,
    MatDialogModule,
    MatIconModule,
    ModalShellComponent,
    UiTablePagingDirective, UiPaginationComponent, UiTablePanelComponent, UiTableEmptyRowComponent
  ],
  templateUrl: './movement-detail-dialog.html',
  styleUrl: './movement-detail-dialog.scss'
})
export class MovementDetailDialogComponent implements OnInit {
  readonly dialogRef = inject(MatDialogRef<MovementDetailDialogComponent>);
  readonly data: { movement: Movement; articleName: string; articleCode: string } = inject(MAT_DIALOG_DATA);
  private readonly employeeService = inject(EmployeeService);
  private readonly salesApi = inject(SalesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);

  responsibleName = '—';
  credit: SaleInstallmentsSummary | null = null;
  creditLoading = false;
  creditError = '';
  installmentPage = 1;
  installmentPageSize = 10;
  get paginatedInstallments() { const rows = this.credit?.installments ?? []; const start = (this.installmentPage - 1) * this.installmentPageSize; return rows.slice(start, start + this.installmentPageSize); }
  detailLoading = false;
  private detailRequestsPending = 0;
  private finishDetailRequest(): void {
    this.detailRequestsPending = Math.max(0, this.detailRequestsPending - 1);
    this.detailLoading = this.detailRequestsPending > 0;
    this.cdr.markForCheck();
  }

  get creditSaleId(): number | null {
    const found = String(this.data.movement.documentNumber ?? '').match(/^VENTA-(\d+)$/);
    return found ? Number(found[1]) : null;
  }

  get isCreditSale(): boolean {
    return this.creditSaleId !== null && String(this.data.movement.paymentMethod ?? '').trim().toLowerCase() === 'cuotas';
  }

  creditStatusLabel(status: string): string {
    return ({
      Paid: 'Pagada',
      Partial: 'Abonada parcialmente',
      Overdue: 'Vencida',
      Pending: 'Pendiente',
      Cancelled: 'Anulada'
    } as Record<string, string>)[status] ?? status;
  }

  private loadCredit(): void {
    const saleId = this.creditSaleId;
    if (!this.isCreditSale || saleId === null) return;
    this.creditLoading = true;
    this.salesApi.getInstallments(saleId).subscribe({
      next: details => {
        this.credit = details;
        this.creditLoading = false;
        this.finishDetailRequest();
      },
      error: err => {
        this.creditError = String(err?.error?.error || 'No se pudo consultar el cronograma de la venta.');
        this.toast.error(this.creditError, 'Cronograma de cuotas');
        this.creditLoading = false;
        this.finishDetailRequest();
      }
    });
  }

  ngOnInit(): void {
    const id = Number(this.data.movement.employeeId);
    this.detailRequestsPending = (this.isCreditSale ? 1 : 0) + (id > 0 ? 1 : 0);
    this.detailLoading = this.detailRequestsPending > 0;
    this.loadCredit();
    if (!id || id <= 0) {
      this.responsibleName = 'Sin responsable asociado';
      return;
    }
    this.responsibleName = 'Consultando responsable…';
    this.employeeService.getEmployee(id).subscribe({
      next: person => {
        this.responsibleName = [person.firstName, person.lastName]
          .map(p => String(p ?? '').trim())
          .filter(Boolean)
          .join(' ') || 'Nombre no registrado';
        this.finishDetailRequest();
      },
      error: () => {
        this.responsibleName = 'Responsable no disponible';
        this.finishDetailRequest();
      }
    });
  }
}
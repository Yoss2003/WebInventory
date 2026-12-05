import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { CustomerService } from '../../../core/services/customers';
import { CustomerTypeDiscount, CustomerTypeDiscountWrite } from '../../../core/models/customer-benefit.model';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import { UiStatusComponent } from '../../../shared/ui/components/ui-status.component';
import { UiTableEmptyRowComponent } from '../../../shared/ui/components/ui-table-empty-row.component';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

export interface CustomerTypeDiscountsDialogData {}

@Component({
  selector: 'app-customer-type-discounts-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalShellComponent, UiControlDirective, UiStatusComponent, UiTableEmptyRowComponent],
  templateUrl: './customer-type-discounts-dialog.html',
  styleUrl: './customer-type-discounts-dialog.scss'
})
export class CustomerTypeDiscountsDialogComponent implements OnInit {
  readonly data = inject<CustomerTypeDiscountsDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<CustomerTypeDiscountsDialogComponent, boolean>);
  private readonly api = inject(CustomerService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  rows: CustomerTypeDiscount[] = [];
  loading = false;
  saving = false;
  loaded = false;
  loadError = false;

  get valid(): boolean {
    return this.rows.length > 0 && this.rows.every(row =>
      Number.isFinite(Number(row.discountPercentage)) &&
      Number(row.discountPercentage) >= 0 && Number(row.discountPercentage) <= 100 &&
      Math.round(Number(row.discountPercentage) * 100) === Number(row.discountPercentage) * 100 &&
      (!row.validFrom || !row.validUntil || row.validUntil >= row.validFrom)
    );
  }

  get sections(): ModalSection[] {
    return [{ id: 'discounts', label: 'Descuentos por tipo', completed: this.valid, disabled: this.loading || this.saving }];
  }

  get actions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0, disabled: this.saving },
      { id: 'primary', label: 'Guardar configuración', tone: 'primary', icon: 'save', order: 1, disabled: this.saving || !this.loaded }
    ];
  }

  ngOnInit(): void { this.load(); }

  load(): void {
    if (this.loading) return;
    this.loading = true;
    this.api.getCustomerTypeDiscounts().subscribe({
      next: rows => {
        this.rows = (rows || []).map(row => ({ ...row }));
        this.loadError = false;
        this.loading = false;
        this.loaded = true;
        this.cdr.markForCheck();
      },
      error: error => {
        this.loading = false;
        this.loaded = true;
        this.loadError = true;
        this.toast.error(String(error?.error?.error || 'No se pudo cargar la configuración de descuentos.'));
        this.cdr.markForCheck();
      }
    });
  }

  trackByType(_index: number, row: CustomerTypeDiscount): string { return row.customerType; }

  onPercentageChange(row: CustomerTypeDiscount, value: string): void {
    row.discountPercentage = value === '' ? 0 : Number(value);
  }

  onActiveChange(row: CustomerTypeDiscount, value: string): void {
    row.isActive = value === 'active';
  }

  handleAction(action: ModalActionId): void {
    if (action === 'cancel' || action === 'close') this.close();
    if (action === 'primary') this.save();
  }

  close(): void { if (!this.saving) this.dialog.close(false); }

  save(): void {
    if (this.saving || !this.loaded) return;
    if (!this.valid) {
      this.toast.warning('Revisa los porcentajes (0 a 100, máximo dos decimales) y la vigencia de los descuentos.');
      return;
    }
    this.saving = true;
    const input: CustomerTypeDiscountWrite[] = this.rows.map(row => ({
      customerType: row.customerType,
      discountPercentage: Number(row.discountPercentage),
      isActive: row.isActive,
      validFrom: row.validFrom || null,
      validUntil: row.validUntil || null
    }));
    this.api.saveCustomerTypeDiscounts(input).subscribe({
      next: () => {
        this.saving = false;
        this.toast.success('Descuentos por tipo de cliente actualizados.');
        this.dialog.close(true);
      },
      error: error => {
        this.saving = false;
        this.toast.error(String(error?.error?.error || 'No se pudo guardar la configuración.'));
        this.cdr.markForCheck();
      }
    });
  }
}

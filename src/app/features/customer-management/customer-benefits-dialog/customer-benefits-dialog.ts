import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { forkJoin } from 'rxjs';
import { Customer } from '../../../core/models/customer.model';
import { CustomerBenefit, CustomerPurchaseHistory } from '../../../core/models/customer-benefit.model';
import { CustomerService } from '../../../core/services/customers';
import { ConfirmationDialogService } from '../../../shared/confirm-dialog/confirmation-dialog.service';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalStandardService } from '../../../shared/ui/services/modal-standard.service';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiStatusComponent } from '../../../shared/ui/components/ui-status.component';
import { UiTableEmptyRowComponent } from '../../../shared/ui/components/ui-table-empty-row.component';
import { CustomerBenefitEditorDialogComponent, CustomerBenefitEditorDialogData } from '../customer-benefit-editor-dialog/customer-benefit-editor-dialog';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

export interface CustomerBenefitsDialogData { customer: Customer; canManage: boolean; }

@Component({
  selector: 'app-customer-benefits-dialog',
  standalone: true,
  imports: [CommonModule, MatIconModule, ModalShellComponent, UiButtonDirective, UiStatusComponent, UiTableEmptyRowComponent],
  templateUrl: './customer-benefits-dialog.html',
  styleUrl: './customer-benefits-dialog.scss'
})
export class CustomerBenefitsDialogComponent implements OnInit {
  readonly data = inject<CustomerBenefitsDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<CustomerBenefitsDialogComponent, boolean>);
  private readonly api = inject(CustomerService);
  private readonly confirms = inject(ConfirmationDialogService);
  private readonly toast = inject(ToastService);
  private readonly modals = inject(ModalStandardService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly customer = this.data.customer;
  section = 0;
  loading = false;
  hasLoaded = false;
  benefits: CustomerBenefit[] = [];
  history: CustomerPurchaseHistory[] = [];
  private changed = false;

  get sections(): ModalSection[] {
    return [
      { id: 'benefits', label: 'Beneficios', disabled: this.loading },
      { id: 'history', label: 'Historial de compras', disabled: this.loading }
    ];
  }
  get actions(): ModalFooterAction[] {
    return [{ id: 'cancel', label: 'Cerrar', tone: 'secondary', order: 0 }];
  }

  ngOnInit(): void { this.reload(); }

  reload(): void {
    if (this.loading) return;
    this.loading = true;
    forkJoin({
      benefits: this.api.getBenefits(this.customer.id, true),
      history: this.api.purchaseHistory(this.customer.id)
    }).subscribe({
      next: result => {
        this.benefits = result.benefits || [];
        this.history = result.history || [];
        this.loading = false;
        this.hasLoaded = true;
        this.cdr.markForCheck();
      },
      error: error => {
        this.loading = false;
        this.hasLoaded = true;
        this.toast.error(String(error?.error?.error || 'No se pudieron cargar los beneficios y el historial.'));
        this.cdr.markForCheck();
      }
    });
  }

  changeSection(index: number): void {
    if (index < 0 || index > 1) return;
    this.section = index;
  }

  benefitTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      percentage_discount: 'Descuento porcentual',
      fixed_discount: 'Descuento fijo',
      preferential_price: 'Precio preferencial',
      credit_terms: 'Condiciones de crédito',
      free_item: 'Producto de cortesía',
      priority: 'Atención prioritaria',
      delivery: 'Entrega especial',
      points: 'Puntos / recompensas',
      other: 'Otro'
    };
    return labels[type] || 'Beneficio';
  }

  benefitValue(item: CustomerBenefit): string {
    if (item.value == null) return '—';
    if (item.benefitType === 'percentage_discount') return item.value + '%';
    if (item.benefitType === 'fixed_discount' || item.benefitType === 'preferential_price')
      return 'S/ ' + item.value.toFixed(2);
    return String(item.value);
  }

  openEditor(benefit?: CustomerBenefit): void {
    if (!this.data.canManage) return;
    const data: CustomerBenefitEditorDialogData = { customerId: this.customer.id, benefit };
    this.modals.open<CustomerBenefitEditorDialogComponent, CustomerBenefitEditorDialogData, boolean>(
      CustomerBenefitEditorDialogComponent, 'subTask', {
        data,
        panelClass: ['inv-seven-modal', 'inv-modal-adaptive-height'],
        width: 'min(680px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: 'first-tabbable',
        restoreFocus: true,
        disableClose: true
      }
    ).afterClosed().subscribe(saved => {
      if (saved) { this.changed = true; this.reload(); }
    });
  }

  deactivate(item: CustomerBenefit): void {
    if (!this.data.canManage || !item.isActive) return;
    this.confirms.confirm({
      title: 'Desactivar beneficio',
      message: `¿Desactivar «${item.name}»? Los usos que ya quedaron registrados en ventas no se modificarán.`,
      confirmLabel: 'Desactivar',
      tone: 'danger',
      icon: 'block'
    }).subscribe(confirmed => {
      if (!confirmed) return;
      this.api.deactivateBenefit(this.customer.id, item.id).subscribe({
        next: () => { this.changed = true; this.toast.success('Beneficio desactivado.'); this.reload(); },
        error: error => this.toast.error(String(error?.error?.error || 'No se pudo desactivar el beneficio.'))
      });
    });
  }

  handleAction(action: ModalActionId): void {
    if (action === 'cancel' || action === 'close') this.close();
  }
  close(): void { this.dialog.close(this.changed); }
}

import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { CustomerBenefit, CustomerBenefitType, CustomerBenefitWrite } from '../../../core/models/customer-benefit.model';
import { CustomerService } from '../../../core/services/customers';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

export interface CustomerBenefitEditorDialogData {
  customerId: number;
  benefit?: CustomerBenefit;
}

@Component({
  selector: 'app-customer-benefit-editor-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, ModalShellComponent, UiControlDirective],
  templateUrl: './customer-benefit-editor-dialog.html',
  styleUrl: './customer-benefit-editor-dialog.scss'
})
export class CustomerBenefitEditorDialogComponent {
  readonly data = inject<CustomerBenefitEditorDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<CustomerBenefitEditorDialogComponent, boolean>);
  private readonly api = inject(CustomerService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly benefit = this.data.benefit;
  saving = false;
  editing = {
    name: this.benefit?.name || '',
    benefitType: (this.benefit?.benefitType || 'other') as CustomerBenefitType,
    description: this.benefit?.description || '',
    value: this.benefit?.value == null ? '' : String(this.benefit.value),
    conditions: this.benefit?.conditions || '',
    validFrom: this.benefit?.validFrom || '',
    validUntil: this.benefit?.validUntil || '',
    isActive: this.benefit?.isActive ?? true
  };

  readonly types: Array<{ value: CustomerBenefitType; label: string; description: string }> = [
    { value: 'percentage_discount', label: 'Descuento porcentual', description: 'Reduce un porcentaje del subtotal.' },
    { value: 'fixed_discount', label: 'Descuento fijo', description: 'Resta un importe fijo al subtotal.' },
    { value: 'preferential_price', label: 'Precio preferencial', description: 'Establece un precio unitario especial.' },
    { value: 'credit_terms', label: 'Condiciones de crédito', description: 'Condición informativa para ventas a crédito.' },
    { value: 'free_item', label: 'Producto de cortesía', description: 'Beneficio informativo que puede entregarse al cliente.' },
    { value: 'priority', label: 'Atención prioritaria', description: 'Preferencia de atención.' },
    { value: 'delivery', label: 'Entrega especial', description: 'Condiciones de entrega.' },
    { value: 'points', label: 'Puntos / recompensas', description: 'Acuerdo de puntos o recompensas.' },
    { value: 'other', label: 'Otro beneficio', description: 'Otra consideración comercial.' }
  ];

  get isMonetary(): boolean {
    return ['percentage_discount', 'fixed_discount', 'preferential_price'].includes(this.editing.benefitType);
  }
  get isPercentage(): boolean { return this.editing.benefitType === 'percentage_discount'; }
  get selectedTypeDescription(): string {
    return this.types.find(type => type.value === this.editing.benefitType)?.description || '';
  }
  get valid(): boolean {
    const value = this.editing.value.trim() === '' ? null : Number(this.editing.value);
    if (!this.editing.name.trim() || this.editing.name.trim().length > 150) return false;
    if (this.editing.validFrom && this.editing.validUntil && this.editing.validUntil < this.editing.validFrom) return false;
    if (this.isMonetary && (value === null || !Number.isFinite(value))) return false;
    if (this.isPercentage && (value! <= 0 || value! > 100)) return false;
    if (this.editing.benefitType === 'fixed_discount' && value! <= 0) return false;
    if (this.isMonetary && value !== null && Math.round(value * 100) !== value * 100) return false;
    if (this.editing.benefitType === 'preferential_price' && value! < 0) return false;
    return true;
  }
  get sections(): ModalSection[] {
    return [{ id: 'benefit', label: 'Beneficio', completed: this.valid, disabled: this.saving }];
  }
  get actions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0, disabled: this.saving },
      { id: 'primary', label: this.benefit ? 'Guardar cambios' : 'Crear beneficio',
        tone: 'primary', icon: 'save', order: 1, disabled: !this.valid || this.saving }
    ];
  }

  handleAction(action: ModalActionId): void {
    if (action === 'cancel' || action === 'close') this.close();
    if (action === 'primary') this.save();
  }
  close(): void { if (!this.saving) this.dialog.close(false); }

  save(): void {
    if (!this.valid || this.saving) return;
    this.saving = true;
    const input: CustomerBenefitWrite = {
      name: this.editing.name.trim(),
      benefitType: this.editing.benefitType,
      description: this.editing.description.trim() || null,
      value: this.isMonetary ? Number(this.editing.value) : null,
      conditions: this.editing.conditions.trim() || null,
      validFrom: this.editing.validFrom || null,
      validUntil: this.editing.validUntil || null,
      isActive: this.editing.isActive
    };
    const onSuccess = () => {
      this.saving = false;
      this.dialog.close(true);
    };
    const onError = (error: unknown) => {
      this.saving = false;
      const response = error as { error?: { error?: string } } | null;
      this.toast.error(String(response?.error?.error || 'No se pudo guardar el beneficio.'));
      this.cdr.markForCheck();
    };

    if (this.benefit) {
      this.api.updateBenefit(this.data.customerId, this.benefit.id, input).subscribe({ next: onSuccess, error: onError });
    } else {
      this.api.createBenefit(this.data.customerId, input).subscribe({ next: onSuccess, error: onError });
    }
  }
}

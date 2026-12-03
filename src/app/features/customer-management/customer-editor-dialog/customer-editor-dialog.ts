import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Customer, CustomerWrite } from '../../../core/models/customer.model';
import { CustomerService } from '../../../core/services/customers';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

export interface CustomerEditorDialogData { customer?: Customer; }

@Component({
  selector: 'app-customer-editor-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, ModalShellComponent, UiButtonDirective, UiControlDirective],
  templateUrl: './customer-editor-dialog.html',
  styleUrl: './customer-editor-dialog.scss'
})
export class CustomerEditorDialogComponent {
  readonly data = inject<CustomerEditorDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<CustomerEditorDialogComponent, boolean>);
  private readonly api = inject(CustomerService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly customer = this.data.customer;
  saving = false;
  editing = {
    name: this.customer?.name || '',
    documentNumber: this.customer?.documentNumber || '',
    phone: this.customer?.phone || '',
    email: this.customer?.email || '',
    address: this.customer?.address || '',
    segment: this.customer?.segment || '',
    commercialNotes: this.customer?.commercialNotes || ''
  };

  get isEdit(): boolean { return !!this.customer; }
  get valid(): boolean {
    return !!this.editing.name.trim() &&
      this.editing.name.trim().length <= 255 &&
      (!this.editing.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.editing.email.trim())) &&
      (!this.editing.documentNumber.trim() || this.editing.documentNumber.trim().length <= 50);
  }
  get sections(): ModalSection[] {
    return [{ id: 'general', label: 'Datos del cliente', completed: this.valid, disabled: this.saving }];
  }
  get actions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0, disabled: this.saving },
      { id: 'primary', label: this.isEdit ? 'Guardar cambios' : 'Registrar cliente',
        tone: 'primary', icon: this.isEdit ? 'save' : 'person_add', order: 1, disabled: !this.valid || this.saving }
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
    const input: CustomerWrite = {
      documentNumber: this.editing.documentNumber.trim() || null,
      name: this.editing.name.trim(),
      phone: this.editing.phone.trim() || null,
      email: this.editing.email.trim() || null,
      address: this.editing.address.trim() || null,
      segment: this.editing.segment.trim() || null,
      commercialNotes: this.editing.commercialNotes.trim() || null,
      registrationDate: this.customer?.registrationDate || new Date().toISOString()
    };
    const onSuccess = () => {
      this.saving = false;
      this.dialog.close(true);
    };
    const onError = (error: unknown) => {
      this.saving = false;
      const response = error as { error?: { error?: string } } | null;
      this.toast.error(String(response?.error?.error || 'No se pudo guardar el cliente.'));
      this.cdr.markForCheck();
    };

    if (this.customer) {
      this.api.updateCustomer(this.customer.id, input).subscribe({ next: onSuccess, error: onError });
    } else {
      this.api.createCustomer(input).subscribe({ next: onSuccess, error: onError });
    }
  }
}

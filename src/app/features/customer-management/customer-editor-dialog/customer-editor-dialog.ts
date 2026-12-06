import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { InvInfoTooltipDirective } from '../../../shared/ui/directives/inv-info-tooltip.directive';
import { Subscription, timeout } from 'rxjs';
import { CUSTOMER_TYPE_OPTIONS, Customer, CustomerType, CustomerWrite } from '../../../core/models/customer.model';
import { CustomerService } from '../../../core/services/customers';
import { ExternalConsultasService } from '../../../core/services/external-consultas';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiSelectComponent, UiSelectOption, UiSelectValue } from '../../../shared/ui/components/ui-select/ui-select.component';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

export interface CustomerEditorDialogData { customer?: Customer; }

@Component({
  selector: 'app-customer-editor-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatTooltipModule, InvInfoTooltipDirective,
    ModalShellComponent,
    UiControlDirective,
    UiSelectComponent,
    UiButtonDirective
  ],
  templateUrl: './customer-editor-dialog.html',
  styleUrl: './customer-editor-dialog.scss'
})
export class CustomerEditorDialogComponent implements OnDestroy {
  readonly data = inject<CustomerEditorDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<CustomerEditorDialogComponent, boolean>);
  private readonly api = inject(CustomerService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly external = inject(ExternalConsultasService);
  private documentRequest?: Subscription;

  documentLoading = false;
  readonly customerTypeOptions: UiSelectOption[] = CUSTOMER_TYPE_OPTIONS.map(x => ({ value: x.value, label: x.label }));

  readonly customer = this.data.customer;
  saving = false;
  editing = {
    name: this.customer?.name || '',
    documentNumber: this.customer?.documentNumber || '',
    phone: this.customer?.phone || '',
    email: this.customer?.email || '',
    address: this.customer?.address || '',
    customerType: this.customer?.customerType || 'regular' as CustomerType,
    commercialNotes: this.customer?.commercialNotes || ''
  };

  get isEdit(): boolean { return !!this.customer; }

  onCustomerTypeChange(value: UiSelectValue): void {
    if (typeof value === 'string') this.editing.customerType = value as CustomerType;
  }

  get isDniOrRuc(): boolean {
    return /^(?:\d{8}|\d{11})$/.test(this.editing.documentNumber.trim());
  }

  get documentLookupLabel(): string {
    const documentNumber = this.editing.documentNumber.trim();
    if (/^\d{8}$/.test(documentNumber)) return 'Consultar RENIEC';
    if (/^\d{11}$/.test(documentNumber)) return 'Consultar SUNAT';
    return 'Consultar documento';
  }

  onDocumentNumberChange(value: string): void {
    const enteredValue = String(value ?? '');
    const sanitizedValue = enteredValue.replace(/\D/g, '').slice(0, 11);
    if (sanitizedValue !== enteredValue) this.editing.documentNumber = sanitizedValue;

    this.documentRequest?.unsubscribe();
    this.documentLoading = false;
    this.cdr.markForCheck();
  }

  consultDocument(): void {
    const documentNumber = this.editing.documentNumber.trim();
    if (!/^(?:\d{8}|\d{11})$/.test(documentNumber) || this.documentLoading) return;

    this.documentRequest?.unsubscribe();
    this.documentLoading = true;

    if (/^\d{8}$/.test(documentNumber)) {
      this.documentRequest = this.external.dni(documentNumber).pipe(timeout(20000)).subscribe({
        next: result => {
          if (this.editing.documentNumber.trim() !== documentNumber) return;
          this.documentLoading = false;
          const fullName = [
            result.first_name,
            result.first_last_name,
            result.second_last_name
          ].map(value => String(value || '').trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

          if (fullName) {
            this.editing.name = fullName;
          } else {
            this.toast.error('RENIEC no devolvió nombres válidos para este DNI.');
          }
          this.cdr.markForCheck();
        },
        error: error => this.handleDocumentLookupError(error, documentNumber, 'RENIEC')
      });
      return;
    }

    this.documentRequest = this.external.ruc(documentNumber).pipe(timeout(20000)).subscribe({
      next: result => {
        if (this.editing.documentNumber.trim() !== documentNumber) return;
        this.documentLoading = false;
        if (!result.businessName?.trim()) {
          this.toast.error('SUNAT no devolvió una razón social válida.');
        } else {
          this.editing.name = result.businessName.trim();
          this.editing.address = result.address?.trim() || this.editing.address;
        }
        this.cdr.markForCheck();
      },
      error: error => this.handleDocumentLookupError(error, documentNumber, 'SUNAT')
    });
  }

  private handleDocumentLookupError(error: unknown, documentNumber: string, provider: 'RENIEC' | 'SUNAT'): void {
    if (this.editing.documentNumber.trim() !== documentNumber) return;
    this.documentLoading = false;
    const response = error as { error?: { error?: string }; status?: number } | null;
    this.toast.error(String(response?.error?.error ||
      (response?.status === 0
        ? 'No se pudo conectar con la API.'
        : 'No fue posible consultar ' + provider + '.')));
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void { this.documentRequest?.unsubscribe(); }

  get valid(): boolean {
    return !!this.editing.name.trim() &&
      this.editing.name.trim().length <= 255 &&
      (!this.editing.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.editing.email.trim())) &&
      (!this.editing.documentNumber.trim() || /^(?:\d{8}|\d{11})$/.test(this.editing.documentNumber.trim()));
  }

  get sections(): ModalSection[] {
    return [{ id: 'general', label: 'Datos del cliente', completed: this.valid, disabled: this.saving }];
  }

  get actions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0, disabled: this.saving },
      {
        id: 'primary',
        label: this.isEdit ? 'Guardar cambios' : 'Registrar cliente',
        tone: 'primary',
        icon: this.isEdit ? 'save' : 'person_add',
        order: 1,
        disabled: !this.valid || this.saving
      }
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
      customerType: this.editing.customerType,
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
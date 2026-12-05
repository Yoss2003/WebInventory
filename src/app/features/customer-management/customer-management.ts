import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AccessService } from '../../core/services/access';
import { CustomerService } from '../../core/services/customers';
import { CUSTOMER_TYPE_OPTIONS, Customer, CustomerWrite } from '../../core/models/customer.model';
import { ConfirmationDialogService } from '../../shared/confirm-dialog/confirmation-dialog.service';
import { ToastService } from '../../shared/toast/toast.service';
import { ModalStandardService } from '../../shared/ui/services/modal-standard.service';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { UiSearchComponent } from '../../shared/ui/components/ui-search.component';
import { UiPaginationComponent } from '../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePanelComponent } from '../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../shared/ui/components/ui-table-empty-row.component';
import { UiTablePagingDirective } from '../../shared/ui/directives/ui-table-paging.directive';
import { UiEmptyStateComponent } from '../../shared/ui/components/ui-empty-state.component';
import { UiStatusComponent } from '../../shared/ui/components/ui-status.component';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiTableActionDirective } from '../../shared/ui/directives/ui-table-action.directive';
import { CustomerEditorDialogComponent, CustomerEditorDialogData } from './customer-editor-dialog/customer-editor-dialog';
import { CustomerBenefitsDialogComponent, CustomerBenefitsDialogData } from './customer-benefits-dialog/customer-benefits-dialog';
import { CustomerTypeDiscountsDialogComponent, CustomerTypeDiscountsDialogData } from './customer-type-discounts-dialog/customer-type-discounts-dialog';

@Component({
  selector: 'app-customer-management',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, UiPageHeadingComponent, UiSearchComponent,
    UiPaginationComponent, UiTablePanelComponent, UiTableEmptyRowComponent, UiTablePagingDirective, UiEmptyStateComponent,
    UiStatusComponent, UiButtonDirective, UiTableActionDirective],
  templateUrl: './customer-management.html',
  styleUrl: './customer-management.scss'
})
export class CustomerManagementComponent implements OnInit {
  private readonly api = inject(CustomerService);
  private readonly access = inject(AccessService);
  private readonly toast = inject(ToastService);
  private readonly confirms = inject(ConfirmationDialogService);
  private readonly modals = inject(ModalStandardService);
  private readonly cdr = inject(ChangeDetectorRef);

  customers: Customer[] = [];
  filter = '';
  loading = false;
  hasLoaded = false;
  error = '';
  canManage = false;
  page = 1;
  pageSize = 10;

  get filtered(): Customer[] {
    const q = this.filter.trim().toLocaleLowerCase('es');
    return this.customers.filter(c => !q || [
      c.name, c.documentNumber, c.phone, c.email, c.customerType, c.address
    ].some(value => String(value ?? '').toLocaleLowerCase('es').includes(q)));
  }

  get paginated(): Customer[] {
    const start = (this.page - 1) * this.pageSize;
    return this.filtered.slice(start, start + this.pageSize);
  }

  ngOnInit(): void {
    this.access.me().subscribe({
      next: info => {
        this.canManage = info.isDeveloper ||
          (info.permissions || []).includes('MANAGE_MASTER_CATALOG');
        this.reload();
        this.cdr.markForCheck();
      },
      error: () => {
        this.error = 'No se pudieron comprobar los permisos de la sesión.';
        this.toast.error(this.error);
        this.hasLoaded = true;
        this.cdr.markForCheck();
      }
    });
  }

  reload(): void {
    if (this.loading) return;
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    this.api.getCustomers().subscribe({
      next: rows => {
        this.customers = rows || [];
        this.loading = false;
        this.hasLoaded = true;
        this.cdr.markForCheck();
      },
      error: error => {
        this.loading = false;
        this.hasLoaded = true;
        this.error = String(error?.error?.error || 'No se pudo cargar el directorio de clientes.');
        this.toast.error(this.error);
        this.cdr.markForCheck();
      }
    });
  }

  trackById(_index: number, item: Customer): number { return item.id; }

  customerTypeLabel(type: string): string {
    return CUSTOMER_TYPE_OPTIONS.find(option => option.value === type)?.label || 'Otro';
  }

  create(): void {
    if (!this.canManage) return;
    this.openEditor();
  }

  edit(customer: Customer): void {
    if (!this.canManage) return;
    this.openEditor(customer);
  }

  private openEditor(customer?: Customer): void {
    const data: CustomerEditorDialogData = { customer };
    this.modals.open<CustomerEditorDialogComponent, CustomerEditorDialogData, boolean>(
      CustomerEditorDialogComponent, 'mainForm', {
        data,
        panelClass: 'inv-seven-modal',
        width: 'min(980px, calc(100vw - 24px))',
        height: 'auto',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: 'first-tabbable',
        restoreFocus: true,
        disableClose: true
      }
    ).afterClosed().subscribe(saved => {
      if (!saved) return;
      this.toast.success(customer ? 'Cliente actualizado.' : 'Cliente registrado.');
      this.reload();
    });
  }


  configureTypeDiscounts(): void {
    if (!this.canManage) return;
    const data: CustomerTypeDiscountsDialogData = {};
    this.modals.open<CustomerTypeDiscountsDialogComponent, CustomerTypeDiscountsDialogData, boolean>(
      CustomerTypeDiscountsDialogComponent, 'mainForm', {
        data,
        panelClass: 'inv-seven-modal',
        width: 'min(900px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: false,
        restoreFocus: true,
        disableClose: true
      }
    );
  }

  manageBenefits(customer: Customer): void {
    const data: CustomerBenefitsDialogData = { customer, canManage: this.canManage };
    this.modals.open<CustomerBenefitsDialogComponent, CustomerBenefitsDialogData, boolean>(
      CustomerBenefitsDialogComponent, 'mainForm', {
        data,
        panelClass: 'inv-seven-modal',
        width: 'min(920px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: false,
        restoreFocus: true,
        disableClose: true
      }
    ).afterClosed().subscribe(changed => {
      if (changed) this.reload();
    });
  }

  deactivate(customer: Customer): void {
    if (!this.canManage || !customer.isActive) return;
    this.confirms.confirm({
      title: 'Desactivar cliente',
      message: `¿Desactivar a «${customer.name}»? Se conservarán sus ventas, beneficios usados e historial.`,
      confirmLabel: 'Desactivar',
      tone: 'danger',
      icon: 'person_off'
    }).subscribe(confirmed => {
      if (!confirmed) return;
      this.api.deactivateCustomer(customer.id).subscribe({
        next: () => {
          this.toast.success('Cliente desactivado. Su historial se conserva.');
          this.reload();
        },
        error: error => this.toast.error(String(error?.error?.error || 'No se pudo desactivar el cliente.'))
      });
    });
  }
}

import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AccessService } from '../../core/services/access';
import { EmployeeService } from '../../core/services/employees';
import { Employee } from '../../core/models/employee.model';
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
import { EmployeeEditorDialogComponent, EmployeeEditorDialogData } from './employee-editor-dialog/employee-editor-dialog';

@Component({
  selector: 'app-employee-management',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule,
    UiPageHeadingComponent, UiSearchComponent, UiPaginationComponent,
    UiTablePanelComponent, UiTableEmptyRowComponent, UiTablePagingDirective, UiEmptyStateComponent,
    UiStatusComponent, UiButtonDirective, UiTableActionDirective],
  templateUrl: './employee-management.html',
  styleUrl: './employee-management.scss'
})
export class EmployeeManagementComponent implements OnInit {
  private readonly api = inject(EmployeeService);
  private readonly access = inject(AccessService);
  private readonly toast = inject(ToastService);
  private readonly confirms = inject(ConfirmationDialogService);
  private readonly modals = inject(ModalStandardService);
  private readonly cdr = inject(ChangeDetectorRef);

  employees: Employee[] = [];
  filter = '';
  loading = false;
  hasLoaded = false;
  error = '';
  canManage = false;
  page = 1;
  pageSize = 10;

  get filtered(): Employee[] {
    const q = this.filter.trim().toLocaleLowerCase('es');
    return this.employees.filter(e => !q || [
      e.firstName, e.lastName, e.dni, e.jobPositionName, e.areaName,
      e.username, e.email, e.contractTypeName
    ].some(value => String(value ?? '').toLocaleLowerCase('es').includes(q)));
  }

  get paginated(): Employee[] {
    const start = (this.page - 1) * this.pageSize;
    return this.filtered.slice(start, start + this.pageSize);
  }

  ngOnInit(): void {
    this.access.me().subscribe({
      next: info => {
        this.canManage = info.isDeveloper || (info.isAdministrator &&
          (info.permissions || []).includes('MANAGE_USERS'));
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
    this.api.getEmployees(true).subscribe({
      next: rows => {
        this.employees = rows || [];
        this.loading = false;
        this.hasLoaded = true;
        this.cdr.markForCheck();
      },
      error: error => {
        this.loading = false;
        this.hasLoaded = true;
        this.error = String(error?.error?.error || 'No se pudo cargar el personal de la empresa.');
        this.toast.error(this.error);
        this.cdr.markForCheck();
      }
    });
  }

  trackById(_index: number, item: Employee): number { return item.id; }

  employeeName(item: Employee): string {
    return [item.firstName, item.lastName].filter(Boolean).join(' ').trim() || 'Sin nombre';
  }

  edit(item: Employee): void {
    if (!this.canManage) return;
    const data: EmployeeEditorDialogData = { employee: item };
    this.modals.open<EmployeeEditorDialogComponent, EmployeeEditorDialogData, boolean>(
      EmployeeEditorDialogComponent, 'mainForm', {
        data,
        panelClass: 'inv-seven-modal',
        width: 'min(760px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: 'first-tabbable',
        restoreFocus: true,
        disableClose: true
      }
    ).afterClosed().subscribe(saved => {
      if (saved) {
        this.toast.success('Ficha del empleado actualizada.');
        this.reload();
      }
    });
  }

  deactivate(item: Employee): void {
    if (!this.canManage || !item.isActive) return;
    this.confirms.confirm({
      title: 'Dar de baja al empleado',
      message: `¿Dar de baja laboral a «${this.employeeName(item)}»? Su cuenta de acceso no se modificará y seguirá administrándose desde Gestión de usuarios.`,
      confirmLabel: 'Dar de baja',
      tone: 'danger',
      icon: 'person_off'
    }).subscribe(confirmed => {
      if (!confirmed) return;
      this.api.deactivateEmployee(item.id).subscribe({
        next: () => {
          this.toast.success('Empleado dado de baja. El acceso del usuario no fue modificado.');
          this.reload();
        },
        error: error => this.toast.error(String(error?.error?.error || 'No se pudo dar de baja al empleado.'))
      });
    });
  }
}

import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Employee, EmployeeUpdate } from '../../../core/models/employee.model';
import { EmployeeService } from '../../../core/services/employees';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiSelectComponent, UiSelectOption, UiSelectValue } from '../../../shared/ui/components/ui-select/ui-select.component';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

export interface EmployeeEditorDialogData { employee: Employee; }

@Component({
  selector: 'app-employee-editor-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    ModalShellComponent,
    UiControlDirective,
    UiSelectComponent
  ],
  providers: [
    provideNativeDateAdapter(),
    { provide: MAT_DATE_LOCALE, useValue: 'es-PE' }
  ],
  templateUrl: './employee-editor-dialog.html',
  styleUrl: './employee-editor-dialog.scss'
})
export class EmployeeEditorDialogComponent {
  readonly data = inject<EmployeeEditorDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<EmployeeEditorDialogComponent, boolean>);
  private readonly api = inject(EmployeeService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly employee = this.data.employee;
  saving = false;

  readonly statusOptions: UiSelectOption[] = [
    { value: 'active', label: 'Activo' },
    { value: 'inactive', label: 'Inactivo' }
  ];

  editing = {
    firstName: this.employee.firstName || '',
    lastName: this.employee.lastName || '',
    dni: this.employee.dni || '',
    age: this.employee.age ?? null,
    birthDate: this.parseIsoDate(this.employee.birthDate),
    jobPositionName: this.employee.jobPositionName || '',
    areaName: this.employee.areaName || '',
    hireDate: this.parseIsoDate(this.employee.hireDate),
    contractTypeName: this.employee.contractTypeName || '',
    isActive: this.employee.isActive
  };

  get statusValue(): string {
    return this.editing.isActive ? 'active' : 'inactive';
  }

  onStatusChange(value: UiSelectValue): void {
    this.editing.isActive = value === 'active';
  }

  private errorMessage(error: unknown): string {
    const root = error && typeof error === 'object' ? error as Record<string, unknown> : {};
    const payload = root['error'] && typeof root['error'] === 'object'
      ? root['error'] as Record<string, unknown>
      : null;
    const candidates = [payload?.['error'], payload?.['detail'], payload?.['message'],
      payload?.['title'], typeof root['error'] === 'string' ? root['error'] : null, root['message']];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    }
    const validationErrors = payload?.['errors'];
    if (validationErrors && typeof validationErrors === 'object') {
      const messages = Object.values(validationErrors as Record<string, unknown>)
        .flatMap(value => Array.isArray(value) ? value : [value])
        .filter((value): value is string => typeof value === 'string' && !!value.trim())
        .slice(0, 3);
      if (messages.length) return messages.join(' ');
    }
    return 'No se pudo guardar la ficha laboral. Revisa los datos e inténtalo de nuevo.';
  }

  get valid(): boolean {
    const age = this.editing.age;
    return !!this.editing.firstName.trim() && !!this.editing.lastName.trim() &&
      (!this.editing.dni.trim() || /^\d{8,20}$/.test(this.editing.dni.trim())) &&
      (age === null || (Number.isInteger(age) && age >= 0 && age <= 120));
  }

  get sections(): ModalSection[] {
    return [{ id: 'employment', label: 'Ficha laboral', completed: this.valid, disabled: this.saving }];
  }

  get footerActions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0, disabled: this.saving },
      { id: 'primary', label: 'Guardar cambios', tone: 'primary', icon: 'save', order: 1, disabled: !this.valid || this.saving }
    ];
  }

  handleAction(action: ModalActionId): void {
    if (action === 'cancel' || action === 'close') this.close();
    if (action === 'primary') this.save();
  }

  close(): void {
    if (!this.saving) this.dialog.close(false);
  }

  save(): void {
    if (!this.valid || this.saving) return;
    this.saving = true;
    const input: EmployeeUpdate = {
      userId: this.employee.userId ?? null,
      firstName: this.editing.firstName.trim(),
      lastName: this.editing.lastName.trim(),
      dni: this.editing.dni.trim() || null,
      age: this.editing.age,
      birthDate: this.formatIsoDate(this.editing.birthDate),
      jobPositionId: this.employee.jobPositionId ?? null,
      jobPositionName: this.editing.jobPositionName.trim() || null,
      areaId: this.employee.areaId ?? null,
      areaName: this.editing.areaName.trim() || null,
      hireDate: this.formatIsoDate(this.editing.hireDate),
      contractTypeId: this.employee.contractTypeId ?? null,
      contractTypeName: this.editing.contractTypeName.trim() || null,
      statusId: this.employee.statusId ?? 1,
      isActive: this.editing.isActive
    };

    this.api.updateEmployee(this.employee.id, input).subscribe({
      next: () => {
        this.saving = false;
        this.dialog.close(true);
      },
      error: error => {
        this.saving = false;
        this.toast.error(this.errorMessage(error), 'Ficha laboral');
        this.cdr.markForCheck();
      }
    });
  }

  private parseIsoDate(value?: string | null): Date | null {
    if (!value) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private formatIsoDate(value: Date | null): string | null {
    if (!value || Number.isNaN(value.getTime())) return null;
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
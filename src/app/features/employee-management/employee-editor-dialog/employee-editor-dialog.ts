import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Employee, EmployeeUpdate } from '../../../core/models/employee.model';
import { EmployeeService } from '../../../core/services/employees';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import { UiStatusComponent } from '../../../shared/ui/components/ui-status.component';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

export interface EmployeeEditorDialogData { employee: Employee; }

@Component({
  selector: 'app-employee-editor-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, ModalShellComponent, UiButtonDirective, UiControlDirective, UiStatusComponent],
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
  editing = {
    firstName: this.employee.firstName || '',
    lastName: this.employee.lastName || '',
    dni: this.employee.dni || '',
    age: this.employee.age == null ? '' : String(this.employee.age),
    birthDate: this.employee.birthDate || '',
    jobPositionName: this.employee.jobPositionName || '',
    areaName: this.employee.areaName || '',
    hireDate: this.employee.hireDate || '',
    contractTypeName: this.employee.contractTypeName || '',
    isActive: this.employee.isActive
  };

  get valid(): boolean {
    const age = this.editing.age.trim() ? Number(this.editing.age) : null;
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
    const age = this.editing.age.trim() ? Number(this.editing.age) : null;
    const input: EmployeeUpdate = {
      userId: this.employee.userId ?? null,
      firstName: this.editing.firstName.trim(),
      lastName: this.editing.lastName.trim(),
      dni: this.editing.dni.trim() || null,
      age,
      birthDate: this.editing.birthDate || null,
      jobPositionId: this.employee.jobPositionId ?? null,
      jobPositionName: this.editing.jobPositionName.trim() || null,
      areaId: this.employee.areaId ?? null,
      areaName: this.editing.areaName.trim() || null,
      hireDate: this.editing.hireDate || null,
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
        this.toast.error(String(error?.error?.error || 'No se pudo guardar la ficha laboral.'));
        this.cdr.markForCheck();
      }
    });
  }
}

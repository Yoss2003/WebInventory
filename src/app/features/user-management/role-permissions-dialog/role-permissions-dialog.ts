import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { finalize, forkJoin, timeout } from 'rxjs';
import {  ManagedRole, PermissionItem, UserManagementService } from '../../../core/services/user-management';
import { ConfirmationDialogService } from '../../../shared/confirm-dialog/confirmation-dialog.service';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { LoadingIndicatorComponent } from '../../../shared/loading/loading-indicator';
import { UiSelectComponent, UiSelectOption } from '../../../shared/ui/components/ui-select/ui-select.component';
import type { ModalActionId, ModalFooterAction } from '../../../shared/ui/models/modal-standard.model';
import { ToastService } from '../../../shared/toast/toast.service';

@Component({
  selector: 'app-role-permissions-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, UiButtonDirective,
    ModalShellComponent, LoadingIndicatorComponent, UiSelectComponent],
  templateUrl: './role-permissions-dialog.html',
  styleUrl: './role-permissions-dialog.scss'
})
export class RolePermissionsDialogComponent {
  private readonly api = inject(UserManagementService);
  private readonly ref = inject(MatDialogRef<RolePermissionsDialogComponent, boolean>);
  private readonly confirms = inject(ConfirmationDialogService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  roles: ManagedRole[] = [];
  roleSelectOptions: UiSelectOption[] = [];
  permissions: PermissionItem[] = [];
  roleId = 0;
  selectedIds = new Set<number>();
  loading = true;
  saving = false;
  error = '';

  get modalFooterActions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0, disabled: this.saving },
      { id: 'primary', label: 'Guardar permisos', tone: 'primary', order: 1, disabled: this.saving || this.loading || !this.roleId }
    ];
  }

  handleModalAction(action: ModalActionId): void {
    if (action === 'cancel') this.close();
    if (action === 'primary') this.save();
  }

  constructor() { this.load(); }

  load(): void {
    if (this.loading && this.roles.length > 0) return;
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();

    forkJoin({
      roles: this.api.globalRoles(),
      permissions: this.api.globalPermissions()
    }).pipe(
      timeout(15000),
      finalize(() => {
        this.loading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: ({ roles, permissions }) => {
        this.roles = (roles || []).filter(role => role.id >= 2);
        this.roleSelectOptions = this.roles.map(role => ({
          value: role.id,
          label: role.name
        }));
        this.permissions = permissions || [];
        if (!this.roles.some(role => role.id === this.roleId))
          this.roleId = this.roles[0]?.id ?? 0;
        this.selectRole(this.roleId);
      },
      error: error => {
        this.error = error?.name === 'TimeoutError'
          ? 'La consulta de roles o permisos tardó demasiado. Puedes volver a intentarlo.'
          : String(error?.error?.error || 'No se pudieron consultar roles o permisos.');
        this.toast.error(this.error, 'Permisos del rol');
        this.cdr.markForCheck();
      }
    });
  }

  selectRole(value: number): void {
    this.roleId = Number(value);
    const role = this.roles.find(x => x.id === this.roleId);
    this.selectedIds = new Set((role?.rolePermissions || []).map(p => p.permissionId));
    this.cdr.markForCheck();
  }

  toggle(id: number, checked: boolean): void {
    const next = new Set(this.selectedIds);
    if (checked) next.add(id);
    else next.delete(id);
    this.selectedIds = next;
  }

  save(): void {
    if (this.saving || this.roleId < 2) return;
    this.confirms.confirm({
      title: 'Actualizar permisos del rol',
      message: 'Los cambios afectarán a todos los usuarios que tengan asignado este rol. ¿Continuar?',
      confirmLabel: 'Guardar permisos',
      tone: 'primary', icon: 'shield'
    }).subscribe(ok => {
      if (!ok) return;
      this.saving = true;
      this.error = '';
      this.api.updateRolePermissions(this.roleId, [...this.selectedIds]).subscribe({
        next: () => { this.saving = false; this.ref.close(true); },
        error: e => {
          this.saving = false;
          this.error = String(e?.error?.error || e?.error?.message ||
            'No se pudieron actualizar los permisos.');
          this.toast.error(this.error, 'Permisos del rol');
          this.cdr.markForCheck();
        }
      });
    });
  }

  close(): void { if (!this.saving) this.ref.close(false); }
}

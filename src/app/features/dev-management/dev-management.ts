import { CompanyDatePipe } from '../../shared/company-date.pipe';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { UiSelectComponent, UiSelectOption, UiSelectValue } from '../../shared/ui/components/ui-select/ui-select.component';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiTableActionDirective } from '../../shared/ui/directives/ui-table-action.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { TemplateRef, ViewChild } from '@angular/core';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ModalStandardService } from '../../shared/ui/services/modal-standard.service';
import { DevConfirmDialogComponent, DevConfirmDialogData } from '../../shared/confirm-dialog/dev-confirm-dialog';
import { FirstAdminDialogComponent, FirstAdminCreated } from './first-admin-dialog/first-admin-dialog';
import { Observable } from 'rxjs';
import {
  DevManagementService, DevCompany, CompanyEdit, ResetPending, LicensePlan, RucLookupResult
} from '../../core/services/dev-management';
import { CompanyPublicService } from '../../core/services/companies';
import { ToastService } from '../../shared/toast/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { UiStatusComponent } from '../../shared/ui/components/ui-status.component';
import { UiSearchComponent } from '../../shared/ui/components/ui-search.component';
import { UiPaginationComponent } from '../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePanelComponent } from '../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../shared/ui/components/ui-table-empty-row.component';
import { UiTablePagingDirective } from '../../shared/ui/directives/ui-table-paging.directive';
import { ModalShellComponent } from '../../shared/ui/components/modal-shell/modal-shell.component';
import type { ModalActionId, ModalFooterAction } from '../../shared/ui/models/modal-standard.model';
import { MatTooltipModule } from '@angular/material/tooltip';
import { InvInfoTooltipDirective } from '../../shared/ui/directives/inv-info-tooltip.directive';

@Component({
  selector: 'app-dev-management',
  standalone: true,
  imports: [CompanyDatePipe, UiSelectComponent, UiControlDirective, UiButtonDirective, UiTableActionDirective, UiPageHeadingComponent, UiStatusComponent, CommonModule, FormsModule, MatSelectModule, MatIconModule, MatTooltipModule, InvInfoTooltipDirective,UiSearchComponent,UiTablePagingDirective, UiPaginationComponent, UiTablePanelComponent, UiTableEmptyRowComponent, ModalShellComponent],
  templateUrl: './dev-management.html',
  styleUrl: './dev-management.scss'
})
export class DevManagementComponent implements OnInit, OnDestroy {
  private readonly api = inject(DevManagementService);
  private readonly publicCompanies = inject(CompanyPublicService);
  private readonly router = inject(Router);
  private readonly platform = inject(PLATFORM_ID);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly toasts = inject(ToastService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly modalStandards = inject(ModalStandardService);
  @ViewChild('companyEditorTemplate') private companyEditorTemplate!: TemplateRef<unknown>;
  @ViewChild('recoveryRequestsTemplate') private recoveryRequestsTemplate!: TemplateRef<unknown>;
  private companyDialogRef: MatDialogRef<unknown> | null = null;
  private recoveryDialogRef: MatDialogRef<unknown> | null = null;

  readonly plans: LicensePlan[] = ['Básico', 'Pro', 'Plus', 'Max'];
  readonly developer = this.isDeveloper();
  readonly developerCompanyId = this.getDeveloperCompanyId();
  readonly trackCompany = (_index: number, row: DevCompany): number => row.id;
  readonly trackPending = (_index: number, row: ResetPending): number => row.id;

  companies: DevCompany[] = [];
  companiesPage = 1; companiesPageSize = 10;
  pendingPage = 1; pendingPageSize = 10;
  get recoveryVisibleRows(): number { return this.pending.length ? Math.min(this.pending.length, 4) : 2; }
  private readonly unavailableLogos = new Set<string>();
  pending: ResetPending[] = [];
  selectedId: number | null = null;
  loadingCompanies = false;
  loadingPending = false;
  companiesLoaded = false;
  pendingLoaded = false;
  companiesError = '';
  pendingError = '';
  saving = false;
  workingRequestId: number | null = null;
  logoFailed = false;
  lookingUpRuc = false;
  rucResult: RucLookupResult | null = null;
  rucLookupError = '';
  get rucNeedsConfiguration(): boolean { return this.rucLookupError.toLocaleLowerCase('es').includes('token decolecta'); }
  logoFile: File | null = null;
  logoInputError = '';
  logoDragging = false;
  private temporaryLogoUrl: string | null = null;
  private lookupGeneration = 0;
  companySearch = '';
  readonly presetColorOptions: UiSelectOption[] = [
    { value: '', label: 'Color personalizado' },
    { value: '#A2D149', label: 'Verde lima' },
    { value: '#FFFFFF', label: 'Blanco' },
    { value: '#1F2937', label: 'Gris oscuro' },
    { value: '#0EA5E9', label: 'Celeste' },
    { value: '#2563EB', label: 'Azul' },
    { value: '#14B8A6', label: 'Turquesa' },
    { value: '#16A34A', label: 'Verde' },
    { value: '#EAB308', label: 'Amarillo' },
    { value: '#F97316', label: 'Naranja' },
    { value: '#EF4444', label: 'Rojo' },
    { value: '#EC4899', label: 'Rosa' },
    { value: '#8B5CF6', label: 'Morado' }
  ];
  readonly presetColors = this.presetColorOptions
    .map(option => String(option.value))
    .filter(Boolean);
  selectedPresetColor = '#A2D149';
  workingRecoveryId: number | null = null;
  form: CompanyEdit = this.empty();
  // Referencia estable: el ComboBox no debe reconstruir sus mat-option en cada detección.
  licensePlanOptions: UiSelectOption[] = this.buildLicensePlanOptions();
  private remainingDaysById = new Map<number, number | null>();

  get companyFooterActions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0, disabled: this.saving },
      { id: 'primary', label: this.editing ? 'Editar Empresa' : 'Crear Empresa', tone: 'primary', order: 1, icon: 'save', disabled: this.saving }
    ];
  }

  onCompanyFooterAction(action: ModalActionId): void {
    if (action === 'cancel' || action === 'close') this.closeCompanyEditor();
    else if (action === 'primary') this.save();
  }

  openCompanyLogoPreview(dialog: HTMLDialogElement): void {
    if (!this.logoPreview || typeof dialog.showModal !== 'function') return;
    try { dialog.showModal(); } catch { /* No abrir dos veces el visor. */ }
  }

  closeCompanyLogoPreviewOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) dialog.close();
  }

  removeSelectedLogo(): void {
    if (!this.logoFile || this.saving) return;
    this.clearPendingLogo();
    this.logoFailed = false;
    this.cdr.markForCheck();
  }

  get loading(): boolean { return this.loadingCompanies || this.loadingPending; }
  get paginatedCompanies(): DevCompany[] { const start = (this.companiesPage - 1) * this.companiesPageSize; return this.filteredCompanies.slice(start, start + this.companiesPageSize); }
  get paginatedPending(): ResetPending[] { const start = (this.pendingPage - 1) * this.pendingPageSize; return this.pending.slice(start, start + this.pendingPageSize); }
  get filteredCompanies(): DevCompany[] {
    const q = this.companySearch.trim().toLocaleLowerCase('es');
    if (!q) return this.companies;
    return this.companies.filter(x => [x.businessName, x.ruc, x.contactEmail ?? '', x.license?.plan ?? '']
      .some(v => v.toLocaleLowerCase('es').includes(q)));
  }
  planLimit(plan: string | null | undefined): number {
    return plan === 'Básico' || plan === 'Basico' ? 5 : plan === 'Pro' ? 10 : plan === 'Plus' ? 15 : plan === 'Max' ? 0 : -1;
  }
  displayLimit(plan: string | null | undefined, value: number | null | undefined): string {
    if (plan === 'Max' && value === 0) return 'Ilimitados';
    return value === null || value === undefined ? '—' : String(value);
  }
  get displayedLimit(): string { return this.displayLimit(this.form.plan, this.form.maxUsers); }
  onPlanChanged(value?: UiSelectValue): void {
    const plan = String(value ?? this.form.plan ?? '').trim();
    if (!plan) return;
    this.form.plan = plan;
    const limit = this.planLimit(plan);
    if (limit >= 0) this.form.maxUsers = limit;
    this.refreshLicensePlanOptions();
    this.cdr.markForCheck();
  }
  chooseColor(value: UiSelectValue): void {
    const color = String(value ?? '').toUpperCase();
    if (this.saving) return;
    this.selectedPresetColor = color;
    if (this.presetColors.includes(color)) this.form.primaryColorHex = color;
    this.cdr.markForCheck();
  }

  syncPresetColor(value: string): void {
    const color = String(value ?? '').trim().toUpperCase();
    this.selectedPresetColor = this.presetColors.includes(color) ? color : '';
    this.cdr.markForCheck();
  }
  openColorPalette(picker: HTMLInputElement): void {
    if (this.saving) return;
    try { picker.showPicker(); } catch { picker.focus(); }
    this.cdr.markForCheck();
  }
  get editing(): boolean { return this.selectedId !== null; }
  get selectedCompany(): DevCompany | null {
    return this.companies.find(c => c.id === this.selectedId) ?? null;
  }
  get isSelectedProtected(): boolean {
    return this.selectedId !== null && this.selectedId === this.developerCompanyId;
  }
  get currentUserCount(): number { return this.selectedCompany?.userCount ?? 0; }
  get durationLabel(): string { return this.form.plan === 'Max' ? '3 meses' : '1 mes'; }
  /** La API devuelve una ruta pública del logo; si falla, solo esa fila muestra el ícono genérico. */
  getCompanyLogoUrl(row: DevCompany): string | null {
    const resolved = this.publicCompanies.publicLogoUrl(row.logoUrl);
    return resolved && !this.unavailableLogos.has(resolved) ? resolved : null;
  }

  onCompanyLogoError(row: DevCompany): void {
    const resolved = this.publicCompanies.publicLogoUrl(row.logoUrl);
    if (resolved) this.unavailableLogos.add(resolved);
    this.cdr.markForCheck();
  }

  get logoPreview(): string | null {
    return this.logoFailed ? null : (this.temporaryLogoUrl ?? this.publicCompanies.publicLogoUrl(this.form.logoUrl));
  }

  ngOnDestroy(): void { this.clearPendingLogo(); }

  private clearPendingLogo(): void {
    if (this.temporaryLogoUrl && isPlatformBrowser(this.platform)) URL.revokeObjectURL(this.temporaryLogoUrl);
    this.temporaryLogoUrl = null;
    this.logoFile = null;
    this.logoInputError = '';
  }

  onRucChanged(): void {
    this.lookupGeneration++;
    this.rucResult = null;
    this.rucLookupError = '';
    this.lookingUpRuc = false;
  }

  lookupRuc(): void {
    const ruc = this.form.ruc.trim();
    this.rucLookupError = '';
    if (!/^\d{11}$/.test(ruc)) {
      this.rucLookupError = 'Ingresa un RUC de exactamente 11 dígitos.';
      this.toasts.warning(this.rucLookupError, 'RUC inválido');
      return;
    }
    if (this.lookingUpRuc || this.saving) return;
    this.lookingUpRuc = true;
    const requestGeneration = ++this.lookupGeneration;
    this.cdr.markForCheck();
    this.api.lookupRuc(ruc).subscribe({
      next: response => {
        if (requestGeneration !== this.lookupGeneration || this.form.ruc.trim() !== ruc) return;
        this.lookingUpRuc = false;
        this.rucResult = response;
        this.form.businessName = response.businessName;
        this.toasts.success('Consulta RUC completada.', 'Datos fiscales obtenidos');
        this.cdr.markForCheck();
      },
      error: e => {
        if (requestGeneration !== this.lookupGeneration) return;
        this.lookingUpRuc = false;
        this.rucLookupError = this.errorFromApi(e, 'No se pudo consultar el RUC. Puedes completar los datos manualmente.');
        if (this.rucNeedsConfiguration) this.toasts.warning(this.rucLookupError, 'Consulta RUC no configurada');
        else this.toasts.error(this.rucLookupError, 'Error al consultar RUC');
        this.cdr.markForCheck();
      }
    });
  }

  onLogoDragOver(event: DragEvent): void {
    event.preventDefault();
    if (this.saving) return;
    this.logoDragging = true;
  }

  onLogoDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.logoDragging = false;
  }

  onLogoDrop(event: DragEvent): void {
    event.preventDefault();
    this.logoDragging = false;
    if (this.saving) return;
    const file = event.dataTransfer?.files?.[0] ?? null;
    this.applyLogoFile(file);
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    this.applyLogoFile(file);
  }

  private applyLogoFile(file: File | null): void {
    this.clearPendingLogo();
    this.logoFailed = false;
    if (!file) return;
    const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!validTypes.includes(file.type) || file.size <= 0 || file.size > 2 * 1024 * 1024) {
      this.logoInputError = 'Usa PNG, JPG o WebP de hasta 2 MB.';
      this.toasts.warning(this.logoInputError, 'Archivo no admitido');
      this.cdr.markForCheck();
      return;
    }
    this.logoFile = file;
    if (isPlatformBrowser(this.platform)) this.temporaryLogoUrl = URL.createObjectURL(file);
    this.cdr.markForCheck();
  }

  ngOnInit(): void {
    if (!this.developer) {
      this.toasts.error('Esta área requiere una sesión del desarrollador.');
      void this.router.navigate(['/dashboard/articulos']);
      return;
    }
    this.reload();
  }

  private getSession(): { roleId?: number; companyId?: number } {
    const session = this.authService.getSession();
    return session ? { roleId: session.roleId, companyId: session.companyId } : {};
  }
  private isDeveloper(): boolean { return Number(this.getSession().roleId) === 1; }
  private getDeveloperCompanyId(): number | null {
    const id = Number(this.getSession().companyId);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  private empty(): CompanyEdit {
    return {
      businessName: '', ruc: '', fiscalOwnerName: '', contactEmail: '',
      plan: 'Básico', maxUsers: 5, licenseEnabled: true,
      primaryColorHex: '#A2D149', logoUrl: null
    };
  }

  daysRemaining(item: DevCompany): number | null {
    return this.remainingDaysById.get(item.id) ?? null;
  }
  private updateDaysRemaining(rows: DevCompany[]): void {
    const now = Date.now();
    const days = new Map<number, number | null>();
    for (const item of rows) {
      const time = item.license?.expiresAt ? Date.parse(item.license.expiresAt) : NaN;
      days.set(item.id, Number.isFinite(time) ? Math.ceil((time - now) / 86400000) : null);
    }
    this.remainingDaysById = days;
  }

  isKnownPlan(value: string | null | undefined): value is LicensePlan {
    return value === 'Básico' || value === 'Pro' || value === 'Plus' || value === 'Max';
  }

  private buildLicensePlanOptions(): UiSelectOption[] {
    const currentPlan = String(this.form.plan ?? '').trim();
    const options: UiSelectOption[] = this.plans.map(plan => ({ value: plan, label: plan }));
    if (currentPlan && !this.isKnownPlan(currentPlan)) {
      options.unshift({ value: currentPlan, label: currentPlan + ' (histórico)' });
    }
    return options;
  }

  private refreshLicensePlanOptions(): void {
    this.licensePlanOptions = this.buildLicensePlanOptions();
  }
  isProtectedCompany(row: DevCompany): boolean {
    // Refuerzo visual. La API es la que realmente bloquea operaciones sobre empresas con desarrolladores.
    return row.id === this.developerCompanyId;
  }

  reload(): void { this.loadCompanies(); this.loadPending(); }
  loadCompanies(): void {
    if (this.loadingCompanies) return;
    this.loadingCompanies = true;
    this.companiesError = '';
    this.cdr.markForCheck();
    this.api.list().subscribe({
      next: rows => {
        this.companies = rows;
        this.updateDaysRemaining(rows);
        this.loadingCompanies = false;
        this.companiesLoaded = true;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingCompanies = false;
        this.companiesLoaded = true;
        this.companiesError = 'No se pudieron actualizar las empresas. Los datos visibles pueden estar desactualizados.';
        this.toasts.error(this.companiesError, 'Error al cargar empresas');
        this.cdr.markForCheck();
      }
    });
  }
  loadPending(): void {
    if (this.loadingPending) return;
    this.loadingPending = true;
    this.pendingError = '';
    this.cdr.markForCheck();
    this.api.pending().subscribe({
      next: rows => { this.pending = rows; this.loadingPending = false; this.pendingLoaded = true; this.cdr.markForCheck(); },
      error: () => {
        this.loadingPending = false;
        this.pendingLoaded = true;
        this.pendingError = 'No se pudieron actualizar las recuperaciones. Los datos visibles pueden estar desactualizados.';
        this.toasts.error(this.pendingError, 'Error al cargar recuperaciones');
        this.cdr.markForCheck();
      }
    });
  }

  select(row: DevCompany): void {
    if (this.saving) return;
    if (row.id === this.developerCompanyId) {
      this.toasts.warning('Esta empresa está vinculada a tu sesión de desarrollador. La API protege su licencia.', 'Empresa protegida');
    }
    this.clearPendingLogo();
    this.onRucChanged();
    this.selectedId = row.id;
    this.form = {
      businessName: row.businessName,
      ruc: row.ruc,
      fiscalOwnerName: row.fiscalOwnerName ?? '',
      contactEmail: row.contactEmail ?? '',
      plan: row.license?.plan ?? 'Básico',
      maxUsers: row.license?.maxUsers ?? 5,
      licenseEnabled: row.license?.isEnabled ?? true,
      primaryColorHex: row.primaryColorHex || '#A2D149',
      logoUrl: row.logoUrl
    };
    this.refreshLicensePlanOptions();
    this.syncPresetColor(this.form.primaryColorHex || '');
    const currentPlan = row.license?.plan;
    this.logoFailed = false;
    this.cdr.markForCheck();
    this.openCompanyEditor();
  }

  openNewCompany(): void {
    if (this.saving) return;
    this.newCompany();
    this.openCompanyEditor();
  }

  private openCompanyEditor(): void {
    // During isolated component tests the template is not rendered; normal routed views have it available.
    if (!this.companyEditorTemplate) return;
    this.companyDialogRef?.close();
    this.companyDialogRef = this.modalStandards.openTemplate(this.companyEditorTemplate, 'mainForm', {
      panelClass: ['inv-seven-modal', 'dev-company-editor-modal', 'inv-modal-adaptive-height'],
      width: 'min(1060px, calc(100vw - 32px))',
      maxWidth: 'calc(100vw - 32px)',
      maxHeight: 'calc(100dvh - 24px)',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      disableClose: true
    });
  }

  closeCompanyEditor(): void {
    if (this.saving) return;
    this.companyDialogRef?.close();
    this.companyDialogRef = null;
  }

  openRecoveryRequests(): void {
    if (!this.recoveryRequestsTemplate) return;
    this.recoveryDialogRef?.close();
    this.recoveryDialogRef = this.modalStandards.openTemplate(this.recoveryRequestsTemplate, 'subTask', {
      panelClass: ['inv-seven-modal', 'dev-recovery-modal'],
      width: 'min(1080px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      height: 'auto',
      maxHeight: 'min(80dvh, calc(100dvh - 24px))',
      autoFocus: false,
      restoreFocus: true
    });
    if (!this.pendingLoaded && !this.loadingPending) this.loadPending();
  }

  closeRecoveryRequests(): void {
    this.recoveryDialogRef?.close();
    this.recoveryDialogRef = null;
  }

  newCompany(): void {
    if (this.saving) return;
    this.clearPendingLogo();
    this.onRucChanged();
    this.selectedId = null;
    this.form = this.empty();
    this.refreshLicensePlanOptions();
    this.selectedPresetColor = this.form.primaryColorHex || '#A2D149';
    this.logoFailed = false;
    this.cdr.markForCheck();
  }

  private validate(): string | null {
    const name = this.form.businessName.trim();
    const owner = String(this.form.fiscalOwnerName ?? '').trim();
    const email = String(this.form.contactEmail ?? '').trim();
    const ruc = this.form.ruc.trim();
    const color = String(this.form.primaryColorHex ?? '').trim();
    const maxUsers = Number(this.form.maxUsers);
    if (!name || name.length > 255) return 'La razón social es obligatoria (máximo 255 caracteres).';
    if (!/^\d{11}$/.test(ruc)) return 'El RUC debe contener exactamente 11 dígitos.';
    if (!this.editing || owner) {
      if (!owner || owner.length > 255) return 'Ingresa el dueño fiscal (máximo 255 caracteres).';
    }
    if (!this.editing || email) {
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return 'Ingresa un correo empresarial válido.';
    }
    if (color && !/^#[0-9a-f]{6}$/i.test(color)) return 'El color debe tener el formato #RRGGBB.';
    if (!Number.isInteger(maxUsers) || maxUsers < 0) return 'El cupo de la licencia no es válido.';
    if (!this.isKnownPlan(this.form.plan) &&
        (!this.editing || this.form.plan !== this.selectedCompany?.license?.plan)) {
      return 'Selecciona una licencia Básico, Pro, Plus o Max.';
    }
    if (this.isKnownPlan(this.form.plan)) {
      const planLimit = this.planLimit(this.form.plan);
      if (maxUsers !== planLimit) return 'El cupo no corresponde al plan seleccionado.';
      if (this.editing && planLimit > 0 && planLimit < this.currentUserCount) {
        return 'El plan seleccionado admite menos usuarios que los que están activos en esta empresa.';
      }
    }
    return null;
  }

  save(): void {
    if (this.saving) return;
    const validation = this.validate();
    if (validation) { this.toasts.warning(validation, 'Revisa el formulario'); this.cdr.markForCheck(); return; }

    const body: CompanyEdit = {
      ...this.form,
      businessName: this.form.businessName.trim(),
      ruc: this.form.ruc.trim(),
      fiscalOwnerName: String(this.form.fiscalOwnerName ?? '').trim() || null,
      contactEmail: String(this.form.contactEmail ?? '').trim() || null,
      primaryColorHex: String(this.form.primaryColorHex ?? '').trim() || null,
      logoUrl: this.form.logoUrl?.trim() || null,
      maxUsers: this.isKnownPlan(this.form.plan)
        ? this.planLimit(this.form.plan)
        : Number(this.form.maxUsers)
    };
    // La API exige dueño fiscal/correo al crear; en ediciones históricas permite null.
    const wasEditing = this.editing;
    const originalId = this.selectedId;
    const call: Observable<unknown> = originalId === null
      ? this.api.create(body)
      : this.api.update(originalId, body);
    const selectedImage = this.logoFile;
    this.saving = true;
    this.cdr.markForCheck();
    call.subscribe({
      next: result => {
        const responseId = result && typeof result === 'object' && 'id' in result ? Number(result.id) : null;
        const savedId = originalId ?? responseId;
        if (!savedId) {
          this.saving = false;
          this.toasts.error('La API no devolvió el identificador de la empresa creada.', 'Error de respuesta');
          this.loadCompanies();
          this.cdr.markForCheck();
          return;
        }
        if (!selectedImage) {
          this.finishSave(wasEditing, false);
          return;
        }
        this.api.uploadLogo(savedId, selectedImage).subscribe({
          next: uploaded => {
            if (!uploaded?.logoUrl) {
              this.selectedId = savedId;
              this.saving = false;
              this.toasts.warning('La empresa se guardó, pero no se recibió la dirección del logo. Revisa el registro en CompanyLogos.', 'Verificar logo');
              this.loadCompanies();
              this.cdr.markForCheck();
              return;
            }
            this.form.logoUrl = uploaded.logoUrl;
            this.unavailableLogos.delete(this.publicCompanies.publicLogoUrl(uploaded.logoUrl) ?? '');
            this.finishSave(wasEditing, true);
          },
          error: e => {
            // La empresa ya se guardó. Conservar su ID para reintentar el logo sin crear un duplicado.
            this.selectedId = savedId;
            this.saving = false;
            this.toasts.warning('La empresa se guardó, pero el logo no pudo subirse: ' +
              this.errorFromApi(e, 'inténtalo de nuevo desde Editar.'), 'Guardado parcial');
            this.loadCompanies();
            this.cdr.markForCheck();
          }
        });
      },
      error: e => {
        this.saving = false;
        this.toasts.error(this.errorFromApi(e, 'No se pudo guardar la empresa.'), 'No se pudo guardar');
        this.cdr.markForCheck();
      }
    });
  }

  private finishSave(wasEditing: boolean, logoUploaded: boolean): void {
    this.saving = false;
    this.companyDialogRef?.close(true);
    this.companyDialogRef = null;
    this.newCompany();
    this.toasts.success(wasEditing
      ? (logoUploaded ? 'Empresa y logo actualizados sin renovar la licencia.' : 'Datos de empresa actualizados sin renovar la licencia.')
      : (logoUploaded ? 'Empresa, licencia, inventario general y logo creados correctamente.' : 'Empresa, licencia e inventario general creados correctamente.'));
    this.loadCompanies();
    this.cdr.markForCheck();
  }

  /** Sólo el desarrollador puede aprovisionar el primer administrador empresarial. */
  registerFirstAdmin(company: DevCompany): void {
    if (!this.developer || !company.isActive || (company.adminCount ?? 0) > 0) return;
    this.modalStandards.open<FirstAdminDialogComponent, { companyId: number; companyName: string }, FirstAdminCreated>(
      FirstAdminDialogComponent, 'mainForm', {
        data: { companyId: company.id, companyName: company.businessName },
        panelClass: 'inv-seven-modal',
        width: 'min(680px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: false,
        restoreFocus: true,
        disableClose: true
      }
    ).afterClosed().subscribe(result => {
      if (!result) return;
      if (result.emailSent) this.toasts.success(
        `Administrador ${result.username} creado. Inventario #${result.personalInventoryId} y credenciales enviadas.`
      );
      else this.toasts.warning(result.message ||
        'Administrador creado, pero no se confirmó el correo. Corrige la dirección desde Gestión de usuarios y reenvía las credenciales.');
      this.loadCompanies();
      this.cdr.markForCheck();
    });
  }

  /** Confirmación coherente con el tema oscuro, con soporte de Escape y foco del teclado. */
  private askConfirmation(data: DevConfirmDialogData, onConfirm: () => void): void {
    this.modalStandards.open(DevConfirmDialogComponent, 'confirmation', {
      panelClass: ['inv-seven-modal', 'inv-standard-confirm-modal'],
      width: 'min(470px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 24px)',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      data
    }).afterClosed().subscribe((confirmed: boolean | string | undefined) => {
      if (confirmed === true) onConfirm();
    });
  }

  deactivate(row: DevCompany): void {
    if (this.isProtectedCompany(row) || this.workingRequestId !== null || !row.isActive) return;
    this.askConfirmation({
      title: 'Desactivar empresa',
      message: `¿Deseas desactivar «${row.businessName}»? Esta acción solo se permite si la empresa no tiene usuarios, inventarios ni otras operaciones asociadas. No se eliminarán registros.`,
      confirmLabel: 'Sí, desactivar',
      tone: 'danger',
      icon: 'block'
    }, () => {
      if (this.isProtectedCompany(row) || this.workingRequestId !== null) return;
      this.workingRequestId = row.id;
      this.cdr.markForCheck();
      this.api.deactivate(row.id).subscribe({
        next: () => {
          this.workingRequestId = null;
          this.toasts.success(`Empresa «${row.businessName}» desactivada.`);
          this.loadCompanies();
          this.cdr.markForCheck();
        },
        error: e => {
          this.workingRequestId = null;
          this.toasts.error(this.errorFromApi(e, 'No se pudo desactivar la empresa.'), 'Error al desactivar');
          this.cdr.markForCheck();
        }
      });
    });
  }

  /** Reactiva solo el estado de la empresa; la licencia existente no se renueva. */
  reactivate(row: DevCompany): void {
    if (this.isProtectedCompany(row) || this.workingRequestId !== null || row.isActive ||
        this.saving) return;
    this.askConfirmation({
      title: 'Reactivar empresa',
      message: `¿Deseas reactivar «${row.businessName}»? Se conservarán sus datos, usuarios, inventarios y la licencia actual. Si la licencia está suspendida o vencida, el acceso seguirá bloqueado hasta regularizarla.`,
      confirmLabel: 'Sí, reactivar',
      tone: 'primary',
      icon: 'check_circle'
    }, () => {
      if (this.isProtectedCompany(row) || this.workingRequestId !== null ||
          row.isActive || this.saving) return;
      this.workingRequestId = row.id;
      this.cdr.markForCheck();
      this.api.reactivate(row.id).subscribe({
        next: () => {
          this.workingRequestId = null;
          this.companies = this.companies.map(c => c.id === row.id ? { ...c, isActive: true } : c);
          this.toasts.success(`Empresa «${row.businessName}» reactivada.`);
          const license = row.license;
          if (!license || !license.isEnabled ||
              !Number.isFinite(Date.parse(license.expiresAt)) ||
              Date.parse(license.expiresAt) <= Date.now()) {
            this.toasts.warning('La licencia sigue ausente, suspendida o vencida. Reactivar la empresa no renueva el acceso.', 'Revisar licencia');
          }
          this.loadCompanies();
          this.cdr.markForCheck();
        },
        error: e => {
          this.workingRequestId = null;
          this.toasts.error(this.errorFromApi(e, 'No se pudo reactivar la empresa.'), 'Error al reactivar');
          this.cdr.markForCheck();
        }
      });
    });
  }

  review(req: ResetPending, approve: boolean): void {
    if (this.workingRecoveryId !== null) return;
    this.askConfirmation({
      title: approve ? 'Aprobar recuperación' : 'Rechazar recuperación',
      message: `¿${approve ? 'Aprobar' : 'Rechazar'} la recuperación del usuario «${req.username}» en «${req.company}»?`,
      confirmLabel: approve ? 'Sí, aprobar' : 'Sí, rechazar',
      tone: approve ? 'primary' : 'danger',
      icon: approve ? 'verified_user' : 'person_off'
    }, () => {
      if (this.workingRecoveryId !== null) return;
      const call: Observable<unknown> = approve ? this.api.approve(req.id) : this.api.reject(req.id);
      this.workingRecoveryId = req.id;
      this.cdr.markForCheck();
      call.subscribe({
        next: () => {
          this.workingRecoveryId = null;
          this.toasts.success(approve ? 'Solicitud aprobada y correo enviado.' : 'Solicitud rechazada.');
          this.loadPending();
          this.cdr.markForCheck();
        },
        error: e => {
          this.workingRecoveryId = null;
          this.toasts.error(this.errorFromApi(e, 'No se pudo procesar la solicitud.'), 'Error de recuperación');
          this.cdr.markForCheck();
        }
      });
    });
  }

  private errorFromApi(error: unknown, fallback: string): string {
    if (!error || typeof error !== 'object') return fallback;
    const body = (error as { error?: unknown }).error;
    if (typeof body === 'string') return body;
    if (body && typeof body === 'object') {
      const obj = body as { error?: unknown; message?: unknown };
      if (typeof obj.error === 'string') return obj.error;
      if (typeof obj.message === 'string') return obj.message;
    }
    return fallback;
  }
}

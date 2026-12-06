import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { UiTableActionDirective } from '../../shared/ui/directives/ui-table-action.directive';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, NgZone, OnInit, PLATFORM_ID, TemplateRef, ViewChild, inject } from '@angular/core';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatDialogRef } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { InvInfoTooltipDirective } from '../../shared/ui/directives/inv-info-tooltip.directive';
import { ModalStandardService } from '../../shared/ui/services/modal-standard.service';
import { ModalShellComponent } from '../../shared/ui/components/modal-shell/modal-shell.component';
import type { ModalActionId, ModalFooterAction } from '../../shared/ui/models/modal-standard.model';
import { UiTablePanelComponent } from '../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../shared/ui/components/ui-table-empty-row.component';
import { UiSelectComponent, UiSelectOption, UiSelectValue } from '../../shared/ui/components/ui-select/ui-select.component';
import { SupplierDetailDialogComponent } from './supplier-detail-dialog/supplier-detail-dialog';
import { ConfirmationDialogService } from '../../shared/confirm-dialog/confirmation-dialog.service';
import { InventoryContextService } from '../../core/services/inventory-context';
import { MasterCatalogsService } from '../../core/services/master-catalogs';
import { ToastService } from '../../shared/toast/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { UiSearchComponent } from '../../shared/ui/components/ui-search.component';
import { UiPaginationComponent } from '../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePagingDirective } from '../../shared/ui/directives/ui-table-paging.directive';
import { UiEmptyStateComponent } from '../../shared/ui/components/ui-empty-state.component';
import { UiStatusComponent } from '../../shared/ui/components/ui-status.component';
import { SupplierCommunicationDialogComponent } from './supplier-communication-dialog/supplier-communication-dialog';
import type { SupplierCommunicationData } from './supplier-communication-dialog/supplier-communication-dialog';
import { SupplierFiscalInfoDialogComponent } from './supplier-fiscal-info-dialog/supplier-fiscal-info-dialog';

export interface SupplierRecord {
  id: number;
  inventoryId: number;
  companyId: number;
  ruc: string;
  businessName: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  statusId: number;
  isActive: boolean;
  reused?: boolean;
  relationshipDescription?: string | null;
  fiscalDataJson?: string | null;
  estado?: string | null;
  condicion?: string | null;
  distrito?: string | null;
  provincia?: string | null;
  departamento?: string | null;
  advancedDataAvailable?: boolean;
  lookupFromCache?: boolean;
  ubigeo?: string | null;
  tipoContribuyente?: string | null;
  actividadEconomica?: string | null;
  numeroTrabajadores?: string | null;
  tipoFacturacion?: string | null;
  tipoContabilidad?: string | null;
  comercioExterior?: string | null;
}

interface ParameterRecord {
  id: number;
  inventoryId: number;
  companyId: number;
  parameterType: string;
  name: string;
  description?: string | null;
  reused?: boolean;
}

@Component({
  selector: 'app-master-catalogs',
  standalone: true,
  imports: [
    UiControlDirective,
    UiTableActionDirective,
    UiButtonDirective,
    UiPageHeadingComponent,
    ModalShellComponent,
    UiTablePanelComponent,
    UiTableEmptyRowComponent,
    UiSelectComponent,
    UiEmptyStateComponent,
    UiStatusComponent,
    CommonModule,
    FormsModule,
    MatIconModule,
    MatTooltipModule, InvInfoTooltipDirective,
    UiSearchComponent,
    UiTablePagingDirective, UiPaginationComponent
  ],
  templateUrl: './master-catalogs.html',
  styleUrl: './master-catalogs.scss'
})
export class MasterCatalogsComponent implements OnInit {
  @ViewChild('supplierFormDialog', { static: true }) private supplierFormTemplate!: TemplateRef<unknown>;
  @ViewChild('parameterFormDialog', { static: true }) private parameterFormTemplate!: TemplateRef<unknown>;
  private supplierFormRef?: MatDialogRef<unknown, boolean>;
  private parameterFormRef?: MatDialogRef<unknown, boolean>;

  private readonly masterCatalogsApi = inject(MasterCatalogsService);
  private readonly inventories = inject(InventoryContextService);
  private readonly toast = inject(ToastService);
  private readonly modalStandards = inject(ModalStandardService);
  private readonly confirms = inject(ConfirmationDialogService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private readonly platformId = inject(PLATFORM_ID);
  private activeCatalogTransitions = 0;
  private readonly authService = inject(AuthService);

  tab: 'suppliers' | 'parameters' = 'suppliers';
  suppliers: SupplierRecord[] = [];
  parameters: ParameterRecord[] = [];
  supplierPage = 1;
  supplierPageSize = 10;
  parameterPage = 1;
  parameterPageSize = 10;
  get paginatedSuppliers(): SupplierRecord[] { const start = (this.supplierPage - 1) * this.supplierPageSize; return this.filteredSuppliers.slice(start, start + this.supplierPageSize); }
  get paginatedParameters(): ParameterRecord[] { const start = (this.parameterPage - 1) * this.parameterPageSize; return this.filteredParameters.slice(start, start + this.parameterPageSize); }
  supplierSearch = '';
  parameterSearch = '';

  get filteredSuppliers(): SupplierRecord[] {
    const q = this.supplierSearch.trim().toLocaleLowerCase('es');
    return !q
      ? this.suppliers
      : this.suppliers.filter(x =>
          [x.ruc, x.businessName, x.contactName, x.email, x.estado]
            .some(value => String(value ?? '').toLocaleLowerCase('es').includes(q))
        );
  }

  get filteredParameters(): ParameterRecord[] {
    const q = this.parameterSearch.trim().toLocaleLowerCase('es');
    return this.parameters.filter(item => {
      const matchesType = !this.parameterTypeFilter ||
        this.normalizeParameterType(item.parameterType) === this.normalizeParameterType(this.parameterTypeFilter);
      const matchesSearch = !q || [item.parameterType, item.name, item.description]
        .some(value => String(value ?? '').toLocaleLowerCase('es').includes(q));
      return matchesType && matchesSearch;
    });
  }

  private readonly standardParameterTypes = ['Estado', 'Condicion', 'Area', 'TipoContrato', 'PosicionTrabajo', 'Ubicacion'];
  parameterTypeFilter = '';

  get parameterTypeSelectOptions(): UiSelectOption[] {
    return this.parameterTypeOptions.map(value => ({ value, label: this.parameterTypeLabel(value) }));
  }

  parameterTypeFilterSelectOptions: UiSelectOption[] = [{ value: '', label: 'Todos los tipos' }];

  private rebuildParameterFilterOptions(): void {
    this.parameterTypeFilterSelectOptions = [
      { value: '', label: 'Todos los tipos' },
      ...this.parameterFilterOptions.map(value => ({ value, label: this.parameterTypeLabel(value) }))
    ];
  }

  setParameterType(value: UiSelectValue): void {
    this.parameter.parameterType = value == null ? '' : String(value);
  }

  setParameterTypeFilter(value: UiSelectValue): void {
    this.parameterTypeFilter = value == null ? '' : String(value);
    this.parameterPage = 1;
  }

  get parameterTypeOptions(): string[] {
    const values = [...this.standardParameterTypes];
    const currentType = String(this.parameter.parameterType ?? '').trim();
    const currentKey = this.normalizeParameterType(currentType);
    if (this.editingParameterId && currentType && !this.isSystemManagedType(currentType) &&
        !values.some(value => this.normalizeParameterType(value) === currentKey)) {
      values.push(currentType);
    }
    return values;
  }

  get parameterFilterOptions(): string[] {
    const values = [...this.standardParameterTypes, ...this.parameters.map(item => item.parameterType)];
    const unique = new Map<string, string>();
    for (const value of values) {
      const normalized = this.normalizeParameterType(value);
      if (normalized && !this.isSystemManagedType(value) && !unique.has(normalized)) unique.set(normalized, value.trim());
    }
    return [...unique.values()].sort((a, b) => this.parameterTypeLabel(a).localeCompare(this.parameterTypeLabel(b), 'es'));
  }

  get isSystemManagedParameter(): boolean {
    return this.editingParameterId !== null && this.isSystemManagedType(this.parameter.parameterType);
  }

  parameterTypeLabel(value: string): string {
    const normalized = this.normalizeParameterType(value);
    if (normalized === 'condicion') return 'Condición';
    if (normalized === 'area') return 'Área';
    if (normalized === 'tipocontrato') return 'Tipo de contrato';
    if (normalized === 'posiciontrabajo') return 'Posición de trabajo';
    if (normalized === 'ubicacion') return 'Ubicación';
    return value;
  }

  private normalizeParameterType(value: string): string {
    return String(value ?? '').trim().toLocaleLowerCase('es')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  private isSystemManagedType(value: string): boolean {
    return this.normalizeParameterType(value).replace(/[\s_-]+/g, '') === 'monedabase';
  }

  private consultedRuc = '';

  get hasCurrentRucConsultation(): boolean {
    const currentRuc = String(this.supplier.ruc ?? '').trim();
    return /^\d{11}$/.test(currentRuc) && this.consultedRuc === currentRuc;
  }

  get hasSupplierFormData(): boolean {
    return Boolean(this.editingSupplierId ||
      this.supplier.ruc.trim() || this.supplier.businessName.trim() ||
      this.supplier.contactName?.trim() || this.supplier.phone?.trim() ||
      this.supplier.email?.trim() || this.supplier.address?.trim() ||
      this.supplier.relationshipDescription?.trim() || this.supplier.estado?.trim() ||
      this.supplier.distrito?.trim() || this.supplier.provincia?.trim() ||
      this.supplier.departamento?.trim() || this.supplier.fiscalDataJson);
  }

  initialLoading = false;
  refreshing = false;
  private hasLoadedOnce = false;
  supplierLoadError = false;
  parameterLoadError = false;

  get hasLoaded(): boolean { return this.hasLoadedOnce; }
  saving = false;
  lookupRucLoading = false;
  advancedInfo: Partial<SupplierRecord> | null = null;
  editingSupplierId: number | null = null;
  editingParameterId: number | null = null;
  supplier: SupplierRecord = this.emptySupplier();
  parameter: ParameterRecord = this.emptyParameter();

  get canManage(): boolean {
    return [1, 2].includes(Number(this.authService.getSession()?.roleId));
  }

  ngOnInit(): void {
    this.refresh();
  }

  private emptySupplier(): SupplierRecord {
    return {
      id: 0,
      inventoryId: 0,
      companyId: 0,
      ruc: '',
      businessName: '',
      contactName: '',
      phone: '',
      email: '',
      address: '',
      relationshipDescription: '',
      fiscalDataJson: null,
      statusId: 1,
      isActive: true
    };
  }

  private emptyParameter(): ParameterRecord {
    return { id: 0, inventoryId: 0, companyId: 0, parameterType: '', name: '', description: '' };
  }

  refresh(): void {
    if (this.refreshing) return;
    this.refreshing = true;
    this.initialLoading = !this.hasLoadedOnce;
    this.supplierLoadError = false;
    this.parameterLoadError = false;

    let suppliersFailed = false;
    let parametersFailed = false;

    forkJoin({
      suppliers: this.masterCatalogsApi.getSuppliers<SupplierRecord>().pipe(
        catchError(() => {
          suppliersFailed = true;
          return of(null as SupplierRecord[] | null);
        })
      ),
      parameters: this.masterCatalogsApi.getParameters<ParameterRecord>().pipe(
        catchError(() => {
          parametersFailed = true;
          return of(null as ParameterRecord[] | null);
        })
      )
    }).pipe(finalize(() => {
      this.refreshing = false;
      this.initialLoading = false;
      this.hasLoadedOnce = true;
      this.cdr.markForCheck();
    })).subscribe(({ suppliers, parameters }) => {
      this.supplierLoadError = suppliersFailed;
      this.parameterLoadError = parametersFailed;
      if (suppliers) this.suppliers = suppliers;
      if (parameters) {
        this.parameters = parameters;
        this.rebuildParameterFilterOptions();
      }
      if (suppliersFailed) this.toast.error('No se pudieron consultar los proveedores.');
      if (parametersFailed) this.toast.error('No se pudieron consultar los parámetros generales.');
      this.cdr.markForCheck();
    });
  }

  lookupRuc(): void {
    const ruc = String(this.supplier.ruc ?? '').trim();
    if (!/^\d{11}$/.test(ruc)) {
      this.toast.warning('El RUC debe tener 11 dígitos.');
      return;
    }
    if (this.lookupRucLoading || this.saving) return;
    this.lookupRucLoading = true;
    this.consultedRuc = '';
    this.advancedInfo = null;
    this.cdr.markForCheck();
    this.masterCatalogsApi.lookupSupplierByRuc<Partial<SupplierRecord>>(ruc).subscribe({
      next: result => {
        this.lookupRucLoading = false;
        if (String(this.supplier.ruc).trim() !== ruc) {
          this.cdr.markForCheck();
          return;
        }
        this.consultedRuc = ruc;
        this.supplier = {
          ...this.supplier,
          businessName: result.businessName || this.supplier.businessName,
          address: result.address?.trim() || this.supplier.address,
          statusId: result.statusId ?? this.supplier.statusId,
          estado: result.estado ?? null,
          condicion: result.condicion ?? null,
          distrito: result.distrito ?? null,
          provincia: result.provincia ?? null,
          departamento: result.departamento ?? null,
          fiscalDataJson: result.fiscalDataJson ?? null
        };
        this.advancedInfo = result.advancedDataAvailable ? result : null;
        if (result.lookupFromCache)
          this.toast.warning('Decolecta no respondió. Se mostraron datos previamente guardados en esta empresa.', 'Datos en caché');
        else if (result.advancedDataAvailable)
          this.toast.success('Consulta avanzada realizada. Revisa la información fiscal y completa los datos de contacto.', 'Datos SUNAT');
        else
          this.toast.info('La consulta básica funcionó, pero la avanzada no está disponible con este acceso.', 'Datos SUNAT');
        this.cdr.markForCheck();
      },
      error: err => {
        this.lookupRucLoading = false;
        this.toast.error(String(err?.error?.error ?? 'No se pudo consultar el RUC en Decolecta.'));
        this.cdr.markForCheck();
      }
    });
  }

  private resetSupplierForm(): void {
    this.supplier = this.emptySupplier();
    this.editingSupplierId = null;
    this.advancedInfo = null;
    this.consultedRuc = '';
  }

  openNewSupplier(): void {
    if (!this.canManage) return;
    this.resetSupplierForm();
    this.openSupplierFormDialog();
  }

  clearSupplierFields(): void {
    if (this.saving) return;
    this.supplier = this.emptySupplier();
    this.advancedInfo = null;
    this.consultedRuc = '';
  }

  private openSupplierFormDialog(): void {
    if (this.supplierFormRef) return;
    const ref = this.modalStandards.openTemplate<unknown, unknown, boolean>(
      this.supplierFormTemplate, 'mainForm', {
        panelClass: ['inv-seven-modal', 'catalog-supplier-form-modal'],
        width: 'min(780px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: false,
        restoreFocus: true,
        disableClose: true
      }
    );
    this.supplierFormRef = ref;
    ref.afterClosed().subscribe(() => {
      if (this.supplierFormRef === ref) this.supplierFormRef = undefined;
    });
  }

  get supplierModalActions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0 },
      { id: 'primary', label: this.editingSupplierId ? 'Guardar cambios' : 'Registrar proveedor', tone: 'primary', order: 1 }
    ];
  }

  handleSupplierModalAction(action: ModalActionId): void {
    if (action === 'cancel') this.closeSupplierForm();
    else if (action === 'primary') this.saveSupplier();
  }

  closeSupplierForm(): void {
    if (this.saving) return;
    this.supplierFormRef?.close(false);
  }

  editSupplier(item: SupplierRecord): void {
    if (!this.canManage) return;
    this.advancedInfo = null;
    this.supplier = { ...item };
    // Los datos fiscales guardados pertenecen a este RUC; habilita el mismo flujo informativo que tras consultar.
    this.consultedRuc = String(item.ruc ?? '').trim();
    this.editingSupplierId = item.id;
    this.tab = 'suppliers';
    this.openSupplierFormDialog();
  }

  openSupplierCommunication(): void {
    const ref = this.modalStandards.open<SupplierCommunicationDialogComponent, SupplierCommunicationData, SupplierCommunicationData>(
      SupplierCommunicationDialogComponent, 'subTask',
      {
        data: {
          contactName: this.supplier.contactName ?? '',
          phone: this.supplier.phone ?? '',
          email: this.supplier.email ?? ''
        },
        panelClass: 'inv-seven-modal',
        ariaLabelledBy: 'supplier-communication-title',
        width: 'min(520px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: false,
        restoreFocus: true
      }
    );
    ref.afterClosed().subscribe(result => {
      if (!result) return;
      this.supplier = { ...this.supplier, ...result };
      this.cdr.markForCheck();
    });
  }

  showFiscalInfo(): void {
    if (!this.hasCurrentRucConsultation) return;
    const info: Partial<SupplierRecord> = {
      estado: this.supplier.estado,
      condicion: this.supplier.condicion,
      address: this.supplier.address,
      distrito: this.supplier.distrito,
      provincia: this.supplier.provincia,
      departamento: this.supplier.departamento,
      ...(this.readStoredFiscalInfo() ?? {}),
      ...(this.advancedInfo ?? {})
    };
    this.modalStandards.open(SupplierFiscalInfoDialogComponent, 'informative', {
      data: info,
      panelClass: ['inv-seven-modal', 'inv-modal--wide'],
      ariaLabelledBy: 'supplier-fiscal-title',
      width: 'min(1060px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 24px)',
      autoFocus: false,
      restoreFocus: true
    });
  }

  private readStoredFiscalInfo(): Partial<SupplierRecord> | null {
    try {
      const parsed: unknown = JSON.parse(this.supplier.fiscalDataJson || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      const values = parsed as Record<string, unknown>;
      const read = (key: string): string | null => {
        const value = values[key];
        return value == null || value === '' ? null : String(value);
      };
      return {
        tipoContribuyente: read('tipo'),
        actividadEconomica: read('actividad_economica'),
        ubigeo: read('ubigeo'),
        numeroTrabajadores: read('numero_trabajadores'),
        tipoFacturacion: read('tipo_facturacion'),
        tipoContabilidad: read('tipo_contabilidad'),
        comercioExterior: read('comercio_exterior')
      };
    } catch {
      return null;
    }
  }

  showSupplierDetail(item: SupplierRecord): void {
    this.modalStandards.open(SupplierDetailDialogComponent, 'detail', {
      data: { ...item },
      panelClass: ['inv-seven-modal', 'inv-modal--wide'],
      width: 'min(1080px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 24px)',
      autoFocus: false,
      restoreFocus: true
    });
  }

  saveSupplier(): void {
    const ruc = String(this.supplier.ruc).trim();
    const businessName = String(this.supplier.businessName).trim();
    if (!/^\d{11}$/.test(ruc) || !businessName) {
      this.toast.warning('Ingresa un RUC de 11 dígitos y la razón social.');
      return;
    }
    const inventoryId = this.inventories.activeInventoryId;
    if (!inventoryId) {
      this.toast.warning('Selecciona un inventario personal o compartido.');
      return;
    }
    this.saving = true;
    const payload = { ...this.supplier, ruc, businessName, inventoryId };
    this.masterCatalogsApi.saveSupplier<SupplierRecord>(payload, this.editingSupplierId).subscribe({
      next: item => {
        this.saving = false;
        if (item && typeof item === 'object' && 'reused' in item && item.reused)
          this.toast.info('El proveedor ya estaba registrado. Se reutilizó el mismo ID.', 'Proveedor existente');
        else
          this.toast.success(this.editingSupplierId ? 'Proveedor actualizado.' : 'Proveedor incorporado al catálogo maestro.');
        this.resetSupplierForm();
        this.supplierFormRef?.close(true);
        this.refresh();
      },
      error: err => {
        this.saving = false;
        this.toast.error(String(err?.error?.error || 'No fue posible guardar el proveedor.'));
      }
    });
  }

  disableSupplier(item: SupplierRecord): void {
    if (!this.canManage || !item.isActive) return;
    this.confirms.confirm({
      title: 'Desactivar proveedor',
      message: `¿Desactivar «${item.businessName}»? Sus datos e historial se conservarán.`,
      confirmLabel: 'Desactivar',
      tone: 'danger',
      icon: 'block'
    }).subscribe(confirmed => {
      if (!confirmed || !this.canManage || !item.isActive) return;
      this.masterCatalogsApi.deleteSupplier(item.id).subscribe({
        next: () => {
          this.toast.success('Proveedor desactivado.');
          this.refresh();
        },
        error: err => this.toast.error(String(err?.error?.error || 'No se pudo desactivar el proveedor.'))
      });
    });
  }

  private resetParameterForm(): void {
    this.parameter = this.emptyParameter();
    this.editingParameterId = null;
  }

  openNewParameter(): void {
    if (!this.canManage) return;
    this.resetParameterForm();
    this.openParameterFormDialog();
  }

  private openParameterFormDialog(): void {
    if (this.parameterFormRef) return;
    const ref = this.modalStandards.openTemplate<unknown, unknown, boolean>(
      this.parameterFormTemplate, 'mainForm', {
        panelClass: ['inv-seven-modal', 'catalog-parameter-form-modal'],
        width: 'min(680px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        autoFocus: false,
        restoreFocus: true,
        disableClose: true
      }
    );
    this.parameterFormRef = ref;
    ref.afterClosed().subscribe(() => {
      if (this.parameterFormRef === ref) this.parameterFormRef = undefined;
    });
  }

  get parameterModalActions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0 },
      { id: 'primary', label: this.editingParameterId ? 'Guardar cambios' : 'Registrar parámetro', tone: 'primary', order: 1 }
    ];
  }

  handleParameterModalAction(action: ModalActionId): void {
    if (action === 'cancel') this.closeParameterForm();
    else if (action === 'primary') this.saveParameter();
  }

  closeParameterForm(): void {
    if (this.saving) return;
    this.parameterFormRef?.close(false);
  }

  editParameter(item: ParameterRecord): void {
    if (!this.canManage) return;
    this.parameter = { ...item };
    this.editingParameterId = item.id;
    this.tab = 'parameters';
    this.openParameterFormDialog();
  }

  saveParameter(): void {
    if (!this.parameter.parameterType.trim() || !this.parameter.name.trim()) {
      this.toast.warning('Indica el tipo y el nombre del parámetro.');
      return;
    }
    const inventoryId = this.inventories.activeInventoryId;
    if (!inventoryId) {
      this.toast.warning('Selecciona un inventario de trabajo.');
      return;
    }
    this.saving = true;
    const payload = { ...this.parameter, inventoryId };
    this.masterCatalogsApi.saveParameter<ParameterRecord>(payload, this.editingParameterId).subscribe({
      next: item => {
        this.saving = false;
        if (item && typeof item === 'object' && 'reused' in item && item.reused)
          this.toast.info('Este parámetro ya existe. Se reutilizó su ID.', 'Parámetro existente');
        else
          this.toast.success(this.editingParameterId ? 'Parámetro actualizado.' : 'Parámetro creado en el maestro.');
        this.resetParameterForm();
        this.parameterFormRef?.close(true);
        this.refresh();
      },
      error: err => {
        this.saving = false;
        this.toast.error(String(err?.error?.error || 'No fue posible guardar el parámetro.'));
      }
    });
  }

  deleteParameter(item: ParameterRecord): void {
    if (!this.canManage) return;
    this.confirms.confirm({
      title: 'Eliminar parámetro',
      message: `¿Eliminar «${item.name}»? Comprueba que ningún proceso dependa de este parámetro.`,
      confirmLabel: 'Eliminar',
      tone: 'danger',
      icon: 'delete_outline'
    }).subscribe(confirmed => {
      if (!confirmed || !this.canManage) return;
      this.masterCatalogsApi.deleteParameter(item.id).subscribe({
        next: () => {
          this.toast.success('Parámetro eliminado.');
          this.refresh();
        },
        error: err => this.toast.error(String(err?.error?.error || 'No se pudo eliminar el parámetro.'))
      });
    });
  }

  switchCatalogTab(tab: 'suppliers' | 'parameters'): void {
    if (this.tab === tab) return;

    const applyTab = (): void => {
      this.zone.run(() => {
        this.tab = tab;
        this.cdr.detectChanges();
      });
    };

    if (!isPlatformBrowser(this.platformId)) {
      this.tab = tab;
      this.cdr.markForCheck();
      return;
    }

    type DocumentWithViewTransition = Document & {
      startViewTransition?: (update: () => void | Promise<void>) => { finished: Promise<void> };
    };
    const browserDocument = document as DocumentWithViewTransition;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || typeof browserDocument.startViewTransition !== 'function') {
      this.tab = tab;
      this.cdr.markForCheck();
      return;
    }

    const cleanup = (): void => {
      this.activeCatalogTransitions = Math.max(0, this.activeCatalogTransitions - 1);
      if (this.activeCatalogTransitions === 0) {
        document.documentElement.classList.remove('inv-catalog-tab-transition');
      }
    };

    this.activeCatalogTransitions++;
    document.documentElement.classList.add('inv-catalog-tab-transition');

    try {
      const transition = browserDocument.startViewTransition(applyTab);
      void transition.finished.then(cleanup, cleanup);
    } catch {
      applyTab();
      cleanup();
    }
  }
}
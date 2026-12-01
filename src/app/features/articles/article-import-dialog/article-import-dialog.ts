import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  ViewChild,
  inject
} from '@angular/core';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { ArticleService } from '../../../core/services/articles';
import type {
  ArticleImportPreviewPage,
  ArticleImportPreviewRow,
  ArticleImportReferencePreview,
  ArticleImportResolutionSelection
} from '../../../core/models/article-import.model';
import { ToastService } from '../../../shared/toast/toast.service';
import { LoadingIndicatorComponent } from '../../../shared/loading/loading-indicator';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiSelectComponent } from '../../../shared/ui/components/ui-select/ui-select.component';
import type { UiSelectOption, UiSelectValue } from '../../../shared/ui/components/ui-select/ui-select.component';
import { UiPaginationComponent } from '../../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiStatusComponent } from '../../../shared/ui/components/ui-status.component';
import { UiEmptyStateComponent } from '../../../shared/ui/components/ui-empty-state.component';
import type { ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';
import { ConfirmationDialogService } from '../../../shared/confirm-dialog/confirmation-dialog.service';

interface ArticleImportDialogData {
  inventoryId: number;
}

@Component({
  selector: 'app-article-import-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatIconModule,
    ModalShellComponent,
    UiButtonDirective,
    UiSelectComponent,
    UiPaginationComponent,
    UiStatusComponent,
    UiEmptyStateComponent,
    LoadingIndicatorComponent
  ],
  templateUrl: './article-import-dialog.html',
  styleUrl: './article-import-dialog.scss'
})
export class ArticleImportDialogComponent {
  readonly dialogRef = inject(MatDialogRef<ArticleImportDialogComponent>);
  readonly data = inject<ArticleImportDialogData>(MAT_DIALOG_DATA);

  private readonly api = inject(ArticleService);
  private readonly toast = inject(ToastService);
  private readonly confirmations = inject(ConfirmationDialogService);
  private readonly cdr = inject(ChangeDetectorRef);

  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;

  readonly pageSize = 50;
  activeSection = 0;
  selectedFile: File | null = null;
  preview: ArticleImportPreviewPage | null = null;
  loading = false;
  saving = false;
  cancelling = false;
  error = '';
  private readonly resolutionDrafts = new Map<string, ArticleImportResolutionSelection>();

  get modalSections(): ModalSection[] {
    return [
      { id: 'file', label: 'Archivo' },
      { id: 'review', label: 'Revisión', disabled: !this.preview }
    ];
  }

  get footerActions(): ModalFooterAction[] {
    const actions: ModalFooterAction[] = [];
    if (this.activeSection > 0) {
      actions.push({ id: 'previous', label: 'Volver', tone: 'secondary', order: 0 });
    }
    actions.push({ id: 'cancel', label: 'Cerrar', tone: 'secondary', order: 1 });
    actions.push({
      id: 'primary',
      label: this.activeSection === 0 ? 'Analizar archivo' : 'Guardar decisiones',
      tone: 'primary',
      order: 2,
      disabled: this.activeSection === 0
        ? !this.selectedFile || this.loading
        : !this.canSaveResolutions || this.saving || this.loading
    });
    return actions;
  }

  get canSaveResolutions(): boolean {
    if (this.resolutionDrafts.size === 0) return false;
    return [...this.resolutionDrafts.values()].every(selection =>
      selection.action === 'select_existing'
        ? Number.isInteger(selection.selectedId) && Number(selection.selectedId) > 0
        : selection.referenceType !== 'category' ||
          (Number.isInteger(selection.templateId) && Number(selection.templateId) > 0)
    );
  }

  get hasPendingResolutions(): boolean {
    return this.resolutionDrafts.size > 0;
  }

  get resolutionCount(): number {
    return this.preview?.articles.reduce(
      (total, row) => total + row.references.filter(reference =>
        reference.status === 'resolved_existing' || reference.status === 'approved_new'
      ).length,
      0
    ) ?? 0;
  }

  selectFile(): void {
    this.fileInput?.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';

    if (!file) return;
    if (!file.name.toLocaleLowerCase('es').endsWith('.xlsx')) {
      this.toast.warning('Selecciona un archivo .xlsx de OmniStock.');
      return;
    }
    if (file.size <= 0 || file.size > 15 * 1024 * 1024) {
      this.toast.warning('El archivo debe tener contenido y no superar los 15 MB.');
      return;
    }

    this.selectedFile = file;
    this.error = '';
  }

  removeSelectedFile(): void {
    if (this.loading) return;
    this.selectedFile = null;
    this.error = '';
  }

  handleModalAction(action: string): void {
    switch (action) {
      case 'previous':
        this.activeSection = 0;
        break;
      case 'cancel':
        this.dialogRef.close(false);
        break;
      case 'primary':
        if (this.activeSection === 0) this.uploadAndAnalyze();
        else this.saveResolutions();
        break;
    }
  }

  setActiveSection(index: number): void {
    if (index === 1 && !this.preview) return;
    this.activeSection = index;
  }

  uploadAndAnalyze(): void {
    if (!this.selectedFile || this.loading) return;
    if (!this.data.inventoryId || this.data.inventoryId <= 0) {
      this.toast.warning('Selecciona un inventario operativo antes de importar artículos.');
      return;
    }

    this.loading = true;
    this.error = '';
    this.api.uploadImportBatch(this.data.inventoryId, this.selectedFile, 1, this.pageSize)
      .subscribe({
        next: preview => {
          this.preview = preview;
          this.resolutionDrafts.clear();
          this.activeSection = 1;
          this.loading = false;
          this.cdr.markForCheck();
          if (preview.reusedExistingBatch) {
            this.toast.info('Se recuperó la vista previa guardada para este archivo.');
          } else {
            this.toast.success('El archivo se analizó y quedó guardado para revisión.');
          }
        },
        error: error => {
          this.loading = false;
          this.error = this.readError(error, 'No se pudo analizar el archivo Excel.');
          this.toast.error(this.error);
          this.cdr.markForCheck();
        }
      });
  }

  loadPage(page: number): void {
    if (!this.preview || this.loading) return;
    this.loading = true;
    this.error = '';
    this.api.getImportBatchPreview(this.preview.batchId, page, this.preview.pageSize)
      .subscribe({
        next: preview => {
          this.preview = preview;
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: error => {
          this.loading = false;
          this.error = this.readError(error, 'No se pudo recuperar la vista previa.');
          this.toast.error(this.error);
          this.cdr.markForCheck();
        }
      });
  }

  changePageSize(pageSize: number): void {
    if (!this.preview || this.loading || pageSize === this.preview.pageSize) return;
    this.loading = true;
    this.api.getImportBatchPreview(this.preview.batchId, 1, pageSize)
      .subscribe({
        next: preview => {
          this.preview = preview;
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: error => {
          this.loading = false;
          this.error = this.readError(error, 'No se pudo cambiar el tamaño de página.');
          this.toast.error(this.error);
          this.cdr.markForCheck();
        }
      });
  }

  canResolveReference(reference: ArticleImportReferencePreview): boolean {
    if (reference.status === 'existing' ||
        reference.status === 'resolved_existing' ||
        reference.status === 'approved_new' ||
        reference.status === 'inactive' ||
        reference.status === 'requires_registration' ||
        reference.status === 'not_found' ||
        reference.status === 'waiting_for_category') {
      return false;
    }

    return Boolean(reference.candidates?.length || this.canCreateNew(reference));
  }

  canCreateNew(reference: ArticleImportReferencePreview): boolean {
    return Boolean(this.preview?.canManageMasterCatalog) &&
      ['category', 'brand', 'status', 'condition', 'location', 'series.status']
        .includes(reference.referenceType);
  }

  resolutionOptions(reference: ArticleImportReferencePreview): UiSelectOption[] {
    const options: UiSelectOption[] = [
      { value: null, label: 'Selecciona cómo resolver' }
    ];

    for (const candidate of reference.candidates ?? []) {
      const context = candidate.contextValue ? ' · ' + candidate.contextValue : '';
      options.push({
        value: 'existing:' + candidate.id,
        label: candidate.displayValue + context
      });
    }

    if (this.canCreateNew(reference)) {
      options.push({
        value: 'create_new',
        label: 'Proponer creación: ' + reference.submittedValue
      });
    }
    return options;
  }

  templateOptions(reference: ArticleImportReferencePreview): UiSelectOption[] {
    return [
      { value: null, label: 'Selecciona la categoría de referencia' },
      ...(reference.candidates ?? []).map(candidate => ({
        value: candidate.id,
        label: candidate.displayValue
      }))
    ];
  }

  resolutionValue(row: ArticleImportPreviewRow, reference: ArticleImportReferencePreview): string | null {
    const draft = this.resolutionDrafts.get(this.resolutionKey(row, reference));
    if (draft) {
      return draft.action === 'create_new'
        ? 'create_new'
        : draft.selectedId ? 'existing:' + draft.selectedId : null;
    }
    if (reference.status === 'resolved_existing' && reference.resolvedId) {
      return 'existing:' + reference.resolvedId;
    }
    if (reference.status === 'approved_new') return 'create_new';
    return null;
  }

  templateValue(row: ArticleImportPreviewRow, reference: ArticleImportReferencePreview): number | null {
    const draft = this.resolutionDrafts.get(this.resolutionKey(row, reference));
    return draft?.templateId ?? reference.templateId ?? null;
  }

  onResolutionChoice(
    row: ArticleImportPreviewRow,
    reference: ArticleImportReferencePreview,
    value: UiSelectValue
  ): void {
    if (value === null || value === '') {
      this.resolutionDrafts.delete(this.resolutionKey(row, reference));
      this.cdr.markForCheck();
      return;
    }

    if (value === 'create_new') {
      this.resolutionDrafts.set(this.resolutionKey(row, reference), {
        rowNumber: row.rowNumber,
        referenceType: reference.referenceType,
        submittedValue: reference.submittedValue,
        action: 'create_new',
        ...(reference.templateId ? { templateId: reference.templateId } : {})
      });
      this.cdr.markForCheck();
      return;
    }

    if (typeof value === 'string' && value.startsWith('existing:')) {
      const selectedId = Number(value.slice('existing:'.length));
      if (!Number.isInteger(selectedId) || selectedId <= 0) return;
      this.resolutionDrafts.set(this.resolutionKey(row, reference), {
        rowNumber: row.rowNumber,
        referenceType: reference.referenceType,
        submittedValue: reference.submittedValue,
        action: 'select_existing',
        selectedId
      });
      this.cdr.markForCheck();
    }
  }

  onTemplateChoice(
    row: ArticleImportPreviewRow,
    reference: ArticleImportReferencePreview,
    value: UiSelectValue
  ): void {
    const templateId = Number(value);
    if (!Number.isInteger(templateId) || templateId <= 0) return;
    const key = this.resolutionKey(row, reference);
    const current = this.resolutionDrafts.get(key);
    if (!current || current.action !== 'create_new') return;

    this.resolutionDrafts.set(key, { ...current, templateId });
    this.cdr.markForCheck();
  }

  referenceLabel(referenceType: string): string {
    const labels: Record<string, string> = {
      category: 'Categoría',
      brand: 'Marca',
      supplier: 'Proveedor',
      status: 'Estado',
      condition: 'Condición',
      location: 'Ubicación',
      acquisitionUnit: 'Unidad de adquisición',
      saleUnit: 'Unidad de stock / venta',
      'series.status': 'Estado de serie'
    };
    return labels[referenceType] ?? referenceType;
  }

  referenceStateLabel(reference: ArticleImportReferencePreview): string {
    switch (reference.status) {
      case 'existing': return 'Coincidencia exacta';
      case 'resolved_existing': return 'Vinculado';
      case 'approved_new': return 'Creación propuesta';
      case 'similar': return 'Coincidencia similar';
      case 'ambiguous': return 'Coincidencia ambigua';
      case 'requires_configuration': return 'Requiere configuración';
      case 'permission_required': return 'Requiere permiso';
      case 'waiting_for_category': return 'Pendiente de categoría';
      case 'requires_registration': return 'Registro requerido';
      case 'inactive': return 'Registro inactivo';
      case 'not_found': return 'No encontrado';
      default: return 'Pendiente de revisión';
    }
  }

  referenceTone(reference: ArticleImportReferencePreview): 'success' | 'warning' | 'danger' | 'neutral' {
    if (reference.status === 'existing' ||
        reference.status === 'resolved_existing' ||
        reference.status === 'approved_new') return 'success';
    if (reference.status === 'requires_registration' ||
        reference.status === 'inactive' ||
        reference.status === 'not_found' ||
        reference.status === 'permission_required') return 'danger';
    if (reference.status === 'similar' ||
        reference.status === 'ambiguous' ||
        reference.status === 'requires_configuration' ||
        reference.status === 'waiting_for_category') return 'warning';
    return 'neutral';
  }

  rowStatusLabel(status: string): string {
    switch (status) {
      case 'ready': return 'Listo';
      case 'needs_review': return 'Requiere revisión';
      case 'blocked': return 'Bloqueado';
      case 'invalid': return 'Inválido';
      default: return status;
    }
  }

  rowStatusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
    if (status === 'ready') return 'success';
    if (status === 'needs_review') return 'warning';
    if (status === 'blocked' || status === 'invalid') return 'danger';
    return 'neutral';
  }

  issueTone(severity: string): 'danger' | 'warning' | 'neutral' {
    if (severity === 'error' || severity === 'blocking') return 'danger';
    if (severity === 'warning') return 'warning';
    return 'neutral';
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  cancelBatch(): void {
    if (!this.preview || this.cancelling) return;
    this.confirmations.confirm({
      title: 'Cancelar lote de importación',
      message: 'Se descartará esta vista previa temporal. No se crearán artículos ni se modificarán existencias.',
      confirmLabel: 'Cancelar lote',
      tone: 'danger',
      icon: 'delete_outline'
    }).subscribe(confirmed => {
      if (!confirmed || !this.preview || this.cancelling) return;
      this.cancelling = true;
      this.api.cancelImportBatch(this.preview.batchId).subscribe({
        next: () => {
          this.cancelling = false;
          this.toast.info('El lote temporal se canceló. No se modificó el inventario.');
          this.dialogRef.close(false);
        },
        error: error => {
          this.cancelling = false;
          this.toast.error(this.readError(error, 'No se pudo cancelar el lote.'));
          this.cdr.markForCheck();
        }
      });
    });
  }

  private saveResolutions(): void {
    if (!this.preview || !this.canSaveResolutions || this.saving) return;
    this.saving = true;
    this.error = '';
    this.api.saveImportBatchResolutions(
      this.preview.batchId,
      [...this.resolutionDrafts.values()],
      this.preview.page,
      this.preview.pageSize
    ).subscribe({
      next: preview => {
        this.preview = preview;
        this.resolutionDrafts.clear();
        this.saving = false;
        this.toast.success('Las decisiones quedaron guardadas en la vista previa.');
        this.cdr.markForCheck();
      },
      error: error => {
        this.saving = false;
        this.error = this.readError(error, 'No se pudieron guardar las decisiones.');
        this.toast.error(this.error);
        this.cdr.markForCheck();
      }
    });
  }

  private resolutionKey(row: ArticleImportPreviewRow, reference: ArticleImportReferencePreview): string {
    return row.rowNumber + '|' + reference.referenceType + '|' +
      reference.submittedValue.trim().toLocaleLowerCase('es');
  }

  private readError(error: any, fallback: string): string {
    return String(error?.error?.error ?? error?.error?.message ?? error?.message ?? fallback);
  }
}

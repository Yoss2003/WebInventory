import { CompanyDatePipe } from '../../shared/company-date.pipe';
import { CleanArticleNamePipe } from '../../shared/clean-article-name.pipe';
import { InventoryContextService } from '../../core/services/inventory-context';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { AssignmentService, AssignedArticle, AssignmentEvent } from '../../core/services/assignments';
import { SerialUnitsService, SerialUnit } from '../../core/services/serial-units';
import { AuthService } from '../../core/services/auth.service';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { ModalShellComponent } from '../../shared/ui/components/modal-shell/modal-shell.component';
import { LoadingIndicatorComponent } from '../../shared/loading/loading-indicator';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { ToastService } from '../../shared/toast/toast.service';

@Component({
  selector: 'app-assignment-history-dialog', standalone: true,
  imports: [CompanyDatePipe, CleanArticleNamePipe, CommonModule, FormsModule, MatDialogModule, MatIconModule, UiButtonDirective, ModalShellComponent, LoadingIndicatorComponent, UiControlDirective],
  templateUrl: './assignment-history-dialog.html', styleUrl: './assignment-history-dialog.scss'
})
export class AssignmentHistoryDialogComponent implements OnInit, OnDestroy {
  readonly data: AssignedArticle = inject(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<AssignmentHistoryDialogComponent>);
  private readonly api = inject(AssignmentService);
  private readonly serialsApi = inject(SerialUnitsService);
  private readonly authService = inject(AuthService);

  get inventoryLabel(): string {
    const inventory = this.inventoryContext.options.find(i => i.id === this.data.inventoryId);
    return inventory?.alias?.trim() || inventory?.inventoryName || `Inventario #${this.data.inventoryId}`;
  }
  private readonly inventoryContext = inject(InventoryContextService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  events: AssignmentEvent[] = [];
  loading = false;
  isSaving = false;
  amount = 1;
  observation = '';
  assignedSerials:SerialUnit[]=[]; selectedSerialIds:number[]=[]; serialLoading=true;
  get isSerialized():boolean{return this.assignedSerials.length>0;}
  toggleSerial(id:number,on:boolean):void {
    this.selectedSerialIds=on?[...this.selectedSerialIds,id]:this.selectedSerialIds.filter(x=>x!==id);
    this.amount=this.selectedSerialIds.length;
  }
  errorMessage = '';
  evidenceUrl: string | null = null;
  evidenceImageLoading = false;
  evidenceLoading = false;
  evidenceStatus = '';

  get canReturn(): boolean { return Number(this.amount) > 0 && Number(this.amount) <= Number(this.data.remainingQuantity) && !this.isSaving && !this.serialLoading &&
    (!this.isSerialized || this.selectedSerialIds.length === Number(this.amount)); }

  
  evidenceUploading = false;

  get canManageEvidence(): boolean {
    const session = this.authService.getSession();
    return Number(session?.id) > 0 &&
      Number(session?.id) === this.data.assignedByUserId;
  }

  onEvidenceSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (!file || this.evidenceUploading ||
        !this.canManageEvidence) return;

    const formats: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp'
    };

    const extension = file.name.split('.').pop()?.toLowerCase();

    if (!extension || formats[extension] !== file.type ||
        file.size <= 0 || file.size > 8_000_000) {
      this.evidenceStatus =
        'Selecciona una imagen JPG, PNG o WEBP de máximo 8 MB.';
      this.toast.warning(this.evidenceStatus, 'Evidencia de custodia');
      return;
    }

    this.evidenceUploading = true;
    this.evidenceStatus = '';

    this.api.uploadEvidence(this.data.id, file).subscribe({
      next: () => {
        this.data.hasEvidence = true;

        this.evidenceLoading = true;
        this.api.getEvidence(this.data.id).subscribe({
          next: blob => {
            if (this.evidenceUrl) {
              URL.revokeObjectURL(this.evidenceUrl);
            }

            this.evidenceUrl = URL.createObjectURL(blob);
            this.evidenceLoading = false;
            this.evidenceImageLoading = true;
            this.evidenceStatus = '';
            this.evidenceUploading = false;
            this.cdr.markForCheck();
          },
          error: () => {
            this.evidenceLoading = false;
            this.evidenceUploading = false;
            this.evidenceStatus =
              'La fotografía se guardó, pero no pudo recargarse. Vuelve a abrir la custodia.';
            this.toast.warning(this.evidenceStatus, 'Evidencia de custodia');
            this.cdr.markForCheck();
          }
        });
      },
      error: err => {
        this.evidenceUploading = false;
        this.evidenceStatus = err?.status === 403
          ? 'Solo quien registró la custodia puede modificar su fotografía.'
          : 'No se pudo guardar la fotografía de custodia.';
        this.toast.error(this.evidenceStatus, 'Evidencia de custodia');
        this.cdr.markForCheck();
      }
    });
  }

  ngOnInit(): void {
    this.loading = true;
    this.api.events(this.data.id).subscribe({ next: rows => { this.events = rows; this.loading = false; this.cdr.markForCheck(); }, error: () => { this.loading = false; this.errorMessage = 'No se pudo cargar el historial.'; this.toast.error(this.errorMessage, 'Historial de custodia'); this.cdr.markForCheck(); } });
    this.serialsApi.assigned(this.data.id).subscribe({next:rows=>{this.assignedSerials=rows;this.serialLoading=false; this.cdr.markForCheck();},
      error:()=>{this.serialLoading=false;this.errorMessage='No se pudieron consultar las series asignadas.'; this.toast.error(this.errorMessage, 'Series asignadas'); this.cdr.markForCheck();}});
    // UX_FINAL_EVIDENCIA_CUSTODIA: consultar incluso custodias históricas.
    this.evidenceLoading = true;
    this.api.getEvidence(this.data.id).subscribe({
        next: file => {
            this.evidenceLoading = false;
            if (this.evidenceUrl)
                URL.revokeObjectURL(this.evidenceUrl);

            this.evidenceUrl = URL.createObjectURL(file);
            this.evidenceImageLoading = true;
            this.evidenceStatus = '';
            this.cdr.markForCheck();
        },
        error: err => {
            this.evidenceLoading = false;
            this.evidenceStatus = err?.status === 404
                ? 'No se encontró la fotografía de esta custodia.'
                : 'No se pudo cargar la fotografía.';
            this.toast.error(this.evidenceStatus, 'Evidencia de custodia');

            this.cdr.markForCheck();
        }
    });
  }
  onEvidenceImageLoaded(): void { this.evidenceImageLoading = false; this.cdr.markForCheck(); }
  onEvidenceImageError(): void { this.evidenceImageLoading = false; this.evidenceStatus = 'No se pudo mostrar la fotografía de la custodia.'; this.toast.error(this.evidenceStatus, 'Evidencia de custodia'); this.cdr.markForCheck(); }
  ngOnDestroy(): void { if (this.evidenceUrl) URL.revokeObjectURL(this.evidenceUrl); }
  returnArticle(): void {
    if (!this.canReturn) return;
    this.isSaving = true;
    this.errorMessage = '';
    this.api.returnArticle(this.data.id, Number(this.amount), this.observation,crypto.randomUUID(),this.isSerialized?this.selectedSerialIds:[]).subscribe({
      next: () => this.dialogRef.close(true),
      error: err => { this.isSaving = false; this.errorMessage = String(err?.error?.error ?? 'No se pudo registrar la devolución.'); this.toast.error(this.errorMessage, 'Devolución de artículos'); }
    });
  }
}

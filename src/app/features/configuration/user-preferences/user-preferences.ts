import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { ModalStandardService } from '../../../shared/ui/services/modal-standard.service';
import type { ModalActionId, ModalFooterAction } from '../../../shared/ui/models/modal-standard.model';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { catchError, finalize, forkJoin, map, of, switchMap, timeout } from 'rxjs';
import { createQrSvgDataUrl } from '../../../shared/utils/qr-code';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import { UiPageHeadingComponent } from '../../../shared/ui/components/ui-page-heading.component';
import { UiSelectComponent, UiSelectOption, UiSelectValue } from '../../../shared/ui/components/ui-select/ui-select.component';
import { ToastService } from '../../../shared/toast/toast.service';
import { AccessService } from '../../../core/services/access';
import { CompanyRegionalSettingsService } from '../../../core/services/company-regional-settings';
import {
  CompanySettings,
  CompanySettingsCatalogs,
  CompanySettingsService,
  CompanySettingsWrite
} from '../../../core/services/company-settings';
import {
  UserPreferences,
  UserPreferencesService,
  UserPreferencesLoadResult
} from '../../../core/services/user-preferences';
import { AuthService } from '../../../core/services/auth.service';
import { UserSecurityService, TwoFactorSetup } from '../../../core/services/user-security.service';
import { SunatBillingService, SunatConfiguration, SaveSunatConfiguration, SunatDocumentStatus } from '../../../core/services/sunat-billing';
import { ExternalConsultasService } from '../../../core/services/external-consultas';
import { UiPaginationComponent } from '../../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePanelComponent } from '../../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../../shared/ui/components/ui-table-empty-row.component';
import { UiTablePagingDirective } from '../../../shared/ui/directives/ui-table-paging.directive';

interface CompanySettingsForm {
  applyLateFee: boolean;
  lateFeePercentage: number | null;
  graceDays: number | null;
  qrBilletera: string;
  dateFormatId: number | null;
  timeZoneId: number | null;
}

interface CompanyLoadOutcome {
  visible: boolean;
  settings?: CompanySettings;
  catalogs?: CompanySettingsCatalogs;
  error?: unknown;
}

@Component({
  selector: 'app-sunat-document-diagnostic-dialog',
  standalone: true,
  imports: [CommonModule, ModalShellComponent, UiButtonDirective],
  template: `
    <app-modal-shell
      type="detail"
      [title]="'Diagnóstico SUNAT · ' + data.series + '-' + formatNumber(data.number)"
      icon="receipt_long"
      [infoVisible]="false"
      [closeVisible]="true"
      [footerVisible]="true"
      [footerActions]="footerActions"
      (actionClicked)="handleAction($event)"
      (closeRequested)="close()">
      <section class="sunat-diagnostic">
        <dl>
          <div><dt>Comprobante</dt><dd>{{ data.documentType === '01' ? 'Factura' : 'Boleta' }} {{ data.series }}-{{ formatNumber(data.number) }}</dd></div>
          <div><dt>Venta asociada</dt><dd>#{{ data.saleId }}</dd></div>
          <div><dt>Estado interno</dt><dd>{{ statusLabel(data.status) }}</dd></div>
          <div><dt>Código SUNAT</dt><dd>{{ data.responseCode || 'Sin código de respuesta' }}</dd></div>
          <div><dt>Intentos</dt><dd>{{ data.attemptCount }}</dd></div>
          <div><dt>Creado</dt><dd>{{ data.createdAtUtc | date:'dd/MM/yyyy HH:mm:ss' }}</dd></div>
          <div><dt>Enviado</dt><dd>{{ data.submittedAtUtc ? (data.submittedAtUtc | date:'dd/MM/yyyy HH:mm:ss') : 'Aún no registrado' }}</dd></div>
          <div><dt>Aceptado</dt><dd>{{ data.acceptedAtUtc ? (data.acceptedAtUtc | date:'dd/MM/yyyy HH:mm:ss') : 'Sin aceptación confirmada' }}</dd></div>
        </dl>
        <div class="sunat-diagnostic__sections">
          <section class="sunat-diagnostic__message">
            <h3>Respuesta de SUNAT</h3>
            <p>{{ data.responseMessage || 'SUNAT todavía no ha devuelto una respuesta.' }}</p>
          </section>
          <section class="sunat-diagnostic__message" *ngIf="data.lastError">
            <h3>Diagnóstico del envío</h3>
            <p>{{ data.lastError }}</p>
          </section>
        </div>
        <div class="sunat-diagnostic__notices" *ngIf="data.status === 'ReviewRequired' || !data.hasCdr">
          <p class="sunat-diagnostic__warning" *ngIf="data.status === 'ReviewRequired'">
            No reenvíes este comprobante hasta confirmar su estado en SUNAT. El resultado del envío no está confirmado.
          </p>
          <p class="sunat-diagnostic__warning" *ngIf="!data.hasCdr">
            SUNAT no ha entregado una CDR para este comprobante.
          </p>
        </div>
      </section>
    </app-modal-shell>
  `,
  styles: [`
    .sunat-diagnostic {
      display: grid;
      gap: 18px;
      min-width: min(420px, 82vw);
      color: var(--inv-text-primary);
      box-sizing: border-box;
    }
    .sunat-diagnostic dl {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin: 0;
    }
    .sunat-diagnostic dl > div {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-width: 0;
      min-height: 66px;
      box-sizing: border-box;
      padding: 11px 13px;
      border: 1px solid var(--inv-border);
      border-radius: 10px;
    }
    .sunat-diagnostic dt {
      margin: 0 0 6px;
      color: var(--inv-text-secondary);
      font-size: 11px;
      line-height: 1.35;
    }
    .sunat-diagnostic dd {
      margin: 0;
      color: var(--inv-text-primary);
      font-size: 13px;
      line-height: 1.45;
      overflow-wrap: anywhere;
    }
    .sunat-diagnostic__sections,
    .sunat-diagnostic__notices {
      display: grid;
      gap: 12px;
      min-width: 0;
    }
    .sunat-diagnostic__message {
      min-width: 0;
      box-sizing: border-box;
      padding: 13px 14px;
      border: 1px solid var(--inv-border);
      border-radius: 10px;
      background: var(--inv-surface-subtle);
    }
    .sunat-diagnostic__message h3 {
      margin: 0 0 7px;
      color: var(--inv-text-primary);
      font-size: 13px;
      line-height: 1.35;
    }
    .sunat-diagnostic__message p {
      margin: 0;
      color: var(--inv-text-primary);
      font-size: 13px;
      line-height: 1.5;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
    .sunat-diagnostic__warning {
      margin: 0;
      box-sizing: border-box;
      padding: 12px 14px;
      border: 1px solid color-mix(in srgb, var(--inv-warning) 35%, var(--inv-border));
      border-left: 3px solid var(--inv-warning);
      border-radius: 9px;
      background: var(--inv-surface-subtle);
      color: var(--inv-text-primary);
      font-size: 12px;
      line-height: 1.5;
    }
    @media (max-width: 560px) {
      .sunat-diagnostic { min-width: 0; gap: 14px; }
      .sunat-diagnostic dl { grid-template-columns: minmax(0, 1fr); gap: 9px; }
      .sunat-diagnostic dl > div { min-height: 58px; }
      .sunat-diagnostic__sections,
      .sunat-diagnostic__notices { gap: 9px; }
    }
  `]
})
export class SunatDocumentDiagnosticDialogComponent {
  readonly data: SunatDocumentStatus = inject(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<SunatDocumentDiagnosticDialogComponent>);
  readonly footerActions: ModalFooterAction[] = [
    { id: 'close', label: 'Cerrar', tone: 'secondary', order: 0 }
  ];

  formatNumber(number: number): string {
    return Number.isInteger(number) && number > 0 ? number.toString().padStart(8, '0') : String(number);
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = {
      Pending: 'Pendiente de configuración',
      WaitingConfiguration: 'Esperando configuración',
      Queued: 'En cola',
      Processing: 'Enviando a SUNAT',
      Retry: 'Reintento programado',
      Accepted: 'Aceptado por SUNAT',
      Rejected: 'Rechazado por SUNAT',
      ReviewRequired: 'Requiere revisión'
    };
    return labels[status] || status;
  }

  handleAction(action: ModalActionId): void {
    if (action === 'close') this.close();
  }

  close(): void { this.dialogRef.close(); }
}

@Component({
  selector: 'app-user-preferences',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    UiButtonDirective,
    UiControlDirective,
    UiPageHeadingComponent,
    UiSelectComponent,
    UiPaginationComponent,
    UiTablePanelComponent,
    UiTableEmptyRowComponent,
    UiTablePagingDirective
  ],
  templateUrl: './user-preferences.html',
  styleUrl: './user-preferences.scss'
})
export class UserPreferencesComponent implements OnInit, OnDestroy {
  private readonly api = inject(UserPreferencesService);
  private readonly modalStandards = inject(ModalStandardService);
  private readonly auth = inject(AuthService);
  private readonly securityApi = inject(UserSecurityService);
  private readonly sunatApi = inject(SunatBillingService);
  private readonly externalConsultasApi = inject(ExternalConsultasService);
  private readonly companyApi = inject(CompanySettingsService);
  private readonly regionalSettings = inject(CompanyRegionalSettingsService);
  private readonly accessApi = inject(AccessService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly pageLoading = signal(true);
  saving = false;
  error = '';
  preferences: UserPreferences = this.defaultPreferences();
  private originalSnapshot = '';
  private originalThemeId: number | null = null;

  languageOptions: UiSelectOption[] = [];
  themeOptions: UiSelectOption[] = [];
  readonly sunatEnvironmentOptions: UiSelectOption[] = [
    { value: 'Beta', label: 'Pruebas (Beta)' },
    { value: 'Production', label: 'Producción' }
  ];
  notificationOptions: UiSelectOption[] = [];
  dateFormatOptions: UiSelectOption[] = [];
  timeZoneOptions: UiSelectOption[] = [];

  companyVisible = false;
  readonly companySaving = signal(false);
  companyError = '';
  private legacyWarningShown = false;
  companySettings: CompanySettings | null = null;
  companyForm: CompanySettingsForm = this.defaultCompanyForm();
  private companyOriginalSnapshot = '';
  qrPreviewDataUrl = '';
  qrPreviewError = '';

  sunatLoading = false;
  sunatSaving = false;
  sunatError = '';
  sunatConfiguration: SunatConfiguration | null = null;
  sunatDocuments: SunatDocumentStatus[] = [];
  sunatDocumentsLoading = false;
  sunatDocumentsHasLoaded = false;
  sunatDocumentsError = false;
  sunatDocumentsPage = 1;
  sunatDocumentsPageSize = 10;
  private sunatDocumentsPollingTimer: ReturnType<typeof setInterval> | null = null;
  sunatIssuerLookupRuc = '';
  sunatIssuerLookupLoading = false;
  certificateFileName = '';

  get paginatedSunatDocuments(): SunatDocumentStatus[] {
    const start = (this.sunatDocumentsPage - 1) * this.sunatDocumentsPageSize;
    return this.sunatDocuments.slice(start, start + this.sunatDocumentsPageSize);
  }
  sunatForm: SaveSunatConfiguration = {
    environment: 'Beta',
    invoiceSeries: 'F001',
    receiptSeries: 'B001',
    nextInvoiceNumber: 1,
    nextReceiptNumber: 1,
    fiscalAddress: '',
    ubigeo: '',
    department: '',
    province: '',
    district: '',
    isEnabled: false,
    solUser: '',
    solPassword: '',
    certificatePfxBase64: '',
    certificatePassword: ''
  };

  securityLoading = false;
  securityBusy = false;
  securityError = '';
  twoFactorEnabled = false;
  twoFactorSetup: (TwoFactorSetup & { qrDataUrl: string }) | null = null;
  securityPassword = '';
  activationCode = '';
  disablePassword = '';
  disableCode = '';

  get hasChanges(): boolean {
    return JSON.stringify(this.preferences) !== this.originalSnapshot;
  }

  get canSave(): boolean {
    return !this.pageLoading() && !this.saving && !this.error && this.hasChanges;
  }

  get companyHasChanges(): boolean {
    return JSON.stringify(this.companySnapshot()) !== this.companyOriginalSnapshot;
  }

  get companyFormValid(): boolean {
    const percentage = this.companyForm.lateFeePercentage;
    const graceDays = this.companyForm.graceDays;
    return (percentage === null || (Number.isFinite(percentage) && percentage >= 0)) &&
      graceDays !== null && Number.isInteger(graceDays) && graceDays >= 0;
  }

  get canSaveCompany(): boolean {
    return this.companyVisible && !this.pageLoading() && !this.companySaving &&
      !this.companyError && this.companyHasChanges && this.companyFormValid;
  }

  ngOnInit(): void {
    this.loadAll();
  }

  ngOnDestroy(): void {
    if (this.sunatDocumentsPollingTimer) clearInterval(this.sunatDocumentsPollingTimer);
    this.sunatDocumentsPollingTimer = null;
    if (this.hasChanges) this.api.applyTheme(this.originalThemeId);
  }

  loadAll(): void {
    this.pageLoading.set(true);
    this.error = '';
    this.companyError = '';
    this.loadTwoFactorStatus();
    this.cdr.markForCheck();

    const personal$ = this.api.load().pipe(
      timeout(15000),
      map(data => ({ data, error: null as unknown })),
      catchError(error => of({ data: null as UserPreferencesLoadResult | null, error }))
    );

    const company$ = this.accessApi.me().pipe(
      timeout(15000),
      switchMap(access => {
        const visible = access.isAdministrator ||
          (access.permissions || []).includes('MANAGE_MASTER_CATALOG');
        if (!visible) {
          return of<CompanyLoadOutcome>({ visible: false });
        }
        return forkJoin({
          settings: this.companyApi.get(),
          catalogs: this.companyApi.loadCatalogs()
        }).pipe(
          timeout(15000),
          map((result): CompanyLoadOutcome => ({
            visible: true,
            settings: result.settings,
            catalogs: result.catalogs
          })),
          catchError(error => {
            if (error?.status === 403) {
              return of<CompanyLoadOutcome>({ visible: false });
            }
            return of<CompanyLoadOutcome>({ visible: true, error });
          })
        );
      }),
      catchError(() => of<CompanyLoadOutcome>({ visible: false }))
    );

    forkJoin({ personal: personal$, company: company$ }).pipe(
      finalize(() => {
        this.pageLoading.set(false);
        this.cdr.markForCheck();
      })
    ).subscribe(({ personal, company }) => {
      if (personal.data) {
        this.applyLoadedData(personal.data);
      } else {
        const err = personal.error as { name?: string; error?: { error?: string; message?: string } };
        this.error = err?.name === 'TimeoutError'
          ? 'La consulta de preferencias tardó demasiado. Intenta nuevamente.'
          : String(err?.error?.error || err?.error?.message ||
            'No se pudieron cargar las preferencias de tu cuenta.');
        this.toast.error(this.error, 'Preferencias');
      }

      this.companyVisible = company.visible;
      if (company.visible) this.loadSunatConfiguration();
      if (company.visible && company.settings && company.catalogs) {
        this.dateFormatOptions = company.catalogs.dateFormats.map(item => ({
          value: item.id,
          label: item.formatName?.trim() || `Formato ${item.id}`
        }));
        this.timeZoneOptions = company.catalogs.timeZones.map(item => ({
          value: item.id,
          label: item.timeZoneName?.trim() || `Zona horaria ${item.id}`
        }));
        this.applyCompanySettings(company.settings);
      } else if (company.visible && company.error) {
        const err = company.error as { name?: string };
        this.companyError = err?.name === 'TimeoutError'
          ? 'La consulta de configuración empresarial tardó demasiado.'
          : 'No se pudo cargar la configuración de la empresa. Intenta nuevamente.';
        this.toast.error(this.companyError, 'Configuración empresarial');
      }

      this.cdr.markForCheck();
    });
  }

  private applyCompanySettings(settings: CompanySettings): void {
    this.companySettings = settings;
    if (settings.requiresLegacyReview && !this.legacyWarningShown) {
      this.legacyWarningShown = true;
      this.toast.warning(
        `Se encontraron ${settings.legacyProfileCount ?? 0} perfiles antiguos. Revisa y guarda aquí los valores empresariales correctos.`,
        'Revisión de configuración heredada'
      );
    }
    this.companyForm = {
      applyLateFee: settings.applyLateFee,
      lateFeePercentage: settings.lateFeePercentage,
      graceDays: settings.graceDays ?? 0,
      dateFormatId: settings.dateFormatId,
      timeZoneId: settings.timeZoneId,
      qrBilletera: settings.qrBilletera ?? '',
    };
    this.refreshQrPreview();
    this.companyOriginalSnapshot = JSON.stringify(this.companySnapshot());
  }

  private companySnapshot(): CompanySettingsForm {
    return {
      applyLateFee: this.companyForm.applyLateFee,
      lateFeePercentage: this.companyForm.lateFeePercentage,
      graceDays: this.companyForm.graceDays,
      dateFormatId: this.companyForm.dateFormatId,
      timeZoneId: this.companyForm.timeZoneId,
      qrBilletera: this.companyForm.qrBilletera
    };
  }

  onQrBilleteraChange(value: string): void {
    this.companyForm.qrBilletera = value;
    this.refreshQrPreview();
  }

  private refreshQrPreview(): void {
    this.qrPreviewDataUrl = '';
    this.qrPreviewError = '';

    const content = this.companyForm.qrBilletera.trim();
    if (!content) return;

    try {
      this.qrPreviewDataUrl = createQrSvgDataUrl(content);
    } catch (error) {
      this.qrPreviewError = error instanceof Error
        ? error.message
        : 'No se pudo generar el QR. Verifica que el contenido sea válido y vuelve a intentarlo.';
      this.toast.warning(this.qrPreviewError, 'Código QR');
    }
  }

  onSunatUbigeoInput(value: string): void {
    this.sunatForm.ubigeo = value.replace(/\D/g, '').slice(0, 6);
  }

  onSunatIssuerRucInput(value: string): void {
    this.sunatIssuerLookupRuc = value.replace(/\D/g, '').slice(0, 11);
  }

  onSunatNextNumberChange(kind: 'invoice' | 'receipt', value: string): void {
    const number = Number(value);
    const normalized = Number.isInteger(number) && number > 0 ? number : 1;
    if (kind === 'invoice') this.sunatForm.nextInvoiceNumber = normalized;
    else this.sunatForm.nextReceiptNumber = normalized;
  }

  onSunatEnvironmentChange(value: UiSelectValue): void {
    this.sunatForm.environment = value === 'Production' ? 'Production' : 'Beta';
  }

  loadSunatConfiguration(): void {
    this.sunatLoading = true;
    this.sunatError = '';
    this.sunatApi.getConfiguration().pipe(
      timeout(15000),
      finalize(() => {
        this.sunatLoading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: config => {
        this.sunatConfiguration = config;
        this.sunatIssuerLookupRuc = config.issuerRuc || '';
        this.loadSunatDocuments();
        this.sunatForm = {
          environment: config.environment,
          invoiceSeries: config.invoiceSeries,
          receiptSeries: config.receiptSeries,
          nextInvoiceNumber: config.nextInvoiceNumber,
          nextReceiptNumber: config.nextReceiptNumber,
          fiscalAddress: config.fiscalAddress,
          ubigeo: config.ubigeo,
          department: config.department,
          province: config.province,
          district: config.district,
          isEnabled: config.isEnabled,
          solUser: '',
          solPassword: '',
          certificatePfxBase64: '',
          certificatePassword: ''
        };
      },
      error: error => {
        this.sunatError = String(error?.error?.error || error?.error?.message ||
          'No se pudo cargar la configuración de SUNAT.');
        this.toast.error(this.sunatError, 'Facturación electrónica');
      }
    });
  }

  loadSunatDocuments(): void {
    this.sunatDocumentsLoading = true;
    this.sunatApi.getDocuments().pipe(
      timeout(15000),
      finalize(() => {
        this.sunatDocumentsLoading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: documents => {
        this.sunatDocuments = documents || [];
        this.sunatDocumentsPage = 1;
        this.sunatDocumentsError = false;
        this.sunatDocumentsHasLoaded = true;
        this.syncSunatDocumentsPolling();
      },
      error: () => {
        this.sunatDocumentsError = true;
        this.sunatDocumentsHasLoaded = true;
        this.toast.error('No se pudo consultar el estado de los comprobantes SUNAT.', 'Facturación electrónica');
      }
    });
  }

  private syncSunatDocumentsPolling(): void {
    const hasPendingDocuments = this.sunatDocuments.some(document =>
      document.status === 'Queued' || document.status === 'Processing'
    );

    if (!hasPendingDocuments) {
      if (this.sunatDocumentsPollingTimer) clearInterval(this.sunatDocumentsPollingTimer);
      this.sunatDocumentsPollingTimer = null;
      return;
    }

    if (!this.sunatDocumentsPollingTimer) {
      this.sunatDocumentsPollingTimer = setInterval(() => {
        if (!this.sunatDocumentsLoading) this.loadSunatDocuments();
      }, 8000);
    }
  }

  lookupSunatIssuer(): void {
    const ruc = this.sunatIssuerLookupRuc.replace(/\D/g, '').slice(0, 11);
    this.sunatIssuerLookupRuc = ruc;
    if (!/^[0-9]{11}$/.test(ruc)) {
      this.toast.warning('Ingresa un RUC de 11 dígitos para consultar los datos fiscales.');
      return;
    }
    const registeredRuc = this.sunatConfiguration?.issuerRuc || '';
    if (registeredRuc && ruc !== registeredRuc) {
      this.toast.warning(`El RUC debe coincidir con el registrado para esta empresa (${registeredRuc}).`);
      return;
    }
    if (this.sunatIssuerLookupLoading) return;
    this.sunatIssuerLookupLoading = true;
    this.externalConsultasApi.ruc(ruc).pipe(
      timeout(20000),
      finalize(() => {
        this.sunatIssuerLookupLoading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: data => {
        if (data.address?.trim()) this.sunatForm.fiscalAddress = data.address.trim();
        if (data.ubigeo && /^[0-9]{6}$/.test(data.ubigeo)) this.sunatForm.ubigeo = data.ubigeo;
        if (data.departamento?.trim()) this.sunatForm.department = data.departamento.trim();
        if (data.provincia?.trim()) this.sunatForm.province = data.provincia.trim();
        if (data.distrito?.trim()) this.sunatForm.district = data.distrito.trim();
        this.toast.success('Se completaron los datos fiscales disponibles. Revisa la dirección antes de guardar.', 'Consulta de RUC');
      },
      error: error => this.toast.error(String(error?.error?.error ||
        'No se pudieron consultar los datos fiscales de ese RUC.'), 'Consulta de RUC')
    });
  }

  formatSunatDocumentNumber(number: number): string {
    return Number.isInteger(number) && number > 0
      ? number.toString().padStart(8, '0')
      : String(number);
  }

  openSunatDiagnostic(document: SunatDocumentStatus): void {
    this.modalStandards.open(SunatDocumentDiagnosticDialogComponent, 'detail', {
      data: document,
      width: 'min(680px, calc(100vw - 24px))'
    });
  }

  sunatStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      Pending: 'Pendiente de configuración',
      WaitingConfiguration: 'Esperando configuración',
      Queued: 'En cola',
      Processing: 'Enviando a SUNAT',
      Retry: 'Reintento programado',
      Accepted: 'Aceptado por SUNAT',
      Rejected: 'Rechazado por SUNAT',
      ReviewRequired: 'Requiere revisión'
    };
    return labels[status] || status;
  }

  downloadSunatCdr(docRecord: SunatDocumentStatus): void {
    this.sunatApi.downloadCdr(docRecord.id).pipe(timeout(20000)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${docRecord.documentType}-${docRecord.series}-${this.formatSunatDocumentNumber(docRecord.number)}.zip`;
        anchor.click();
        URL.revokeObjectURL(url);
      },
      error: error => this.toast.error(String(error?.error?.error ||
        'SUNAT todavía no ha entregado el CDR para este comprobante.'), 'Constancia SUNAT')
    });
  }

  async onSunatCertificateSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.sunatForm.certificatePfxBase64 = '';
    this.certificateFileName = '';
    if (!file) return;
    const extension = file.name.toLowerCase().match(/\.(pfx|p12)$/)?.[1] ?? '';
    if (!extension) {
      input.value = '';
      this.sunatError = 'Selecciona un certificado digital con extensión .p12 o .pfx.';
      this.toast.warning(this.sunatError, 'Certificado digital');
      return;
    }
    if (file.size > 1_000_000) {
      input.value = '';
      this.sunatError = 'El certificado digital no debe superar 1 MB.';
      this.toast.warning(this.sunatError, 'Certificado digital');
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      this.sunatForm.certificatePfxBase64 = btoa(binary);
      this.certificateFileName = file.name;
      this.sunatError = '';
    } catch {
      this.sunatError = 'No se pudo leer el certificado digital.';
      this.toast.error(this.sunatError, 'Certificado digital');
    }
    this.cdr.markForCheck();
  }

  saveSunatConfiguration(): void {
    if (this.sunatSaving || this.sunatLoading) return;
    const form = this.sunatForm;
    const hasNewCredentials = !!(form.solUser?.trim() || form.solPassword ||
      form.certificatePfxBase64 || form.certificatePassword);
    const hasCompleteNewCredentials = !!(form.solUser?.trim() && form.solPassword &&
      form.certificatePfxBase64 && form.certificatePassword);
    if (!form.fiscalAddress.trim() || !/^[0-9]{6}$/.test(form.ubigeo.trim()) ||
        !form.department.trim() || !form.province.trim() || !form.district.trim()) {
      this.toast.warning('Completa la dirección fiscal y el ubigeo de seis dígitos.');
      return;
    }
    if (!this.sunatConfiguration?.hasCredentials && !hasCompleteNewCredentials) {
      this.toast.warning('Carga las credenciales SOL y el certificado .pfx para la primera configuración.');
      return;
    }
    if (hasNewCredentials && !hasCompleteNewCredentials) {
      this.toast.warning('Para reemplazar las credenciales completa todos sus campos.');
      return;
    }

    this.sunatSaving = true;
    this.sunatError = '';
    const payload: SaveSunatConfiguration = {
      ...form,
      fiscalAddress: form.fiscalAddress.trim(),
      ubigeo: form.ubigeo.trim(),
      department: form.department.trim(),
      province: form.province.trim(),
      district: form.district.trim(),
      invoiceSeries: form.invoiceSeries.trim().toUpperCase(),
      receiptSeries: form.receiptSeries.trim().toUpperCase(),
      nextInvoiceNumber: form.nextInvoiceNumber,
      nextReceiptNumber: form.nextReceiptNumber,
      solUser: hasNewCredentials ? form.solUser?.trim() : undefined,
      solPassword: hasNewCredentials ? form.solPassword : undefined,
      certificatePfxBase64: hasNewCredentials ? form.certificatePfxBase64 : undefined,
      certificatePassword: hasNewCredentials ? form.certificatePassword : undefined
    };
    this.sunatApi.saveConfiguration(payload).pipe(
      timeout(20000),
      finalize(() => {
        this.sunatSaving = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: config => {
        this.sunatConfiguration = config;
        this.sunatIssuerLookupRuc = config.issuerRuc || '';
        this.sunatForm = {
          environment: config.environment,
          invoiceSeries: config.invoiceSeries,
          receiptSeries: config.receiptSeries,
          nextInvoiceNumber: config.nextInvoiceNumber,
          nextReceiptNumber: config.nextReceiptNumber,
          fiscalAddress: config.fiscalAddress,
          ubigeo: config.ubigeo,
          department: config.department,
          province: config.province,
          district: config.district,
          isEnabled: config.isEnabled,
          solUser: '',
          solPassword: '',
          certificatePfxBase64: '',
          certificatePassword: ''
        };
        this.certificateFileName = '';
        this.toast.success('La configuración de SUNAT se guardó. Las claves no se muestran nuevamente.');
        this.loadSunatDocuments();
      },
      error: error => {
        this.sunatError = String(error?.error?.error || error?.error?.message ||
          'No se pudo guardar la configuración de SUNAT.');
        this.toast.error(this.sunatError, 'Facturación electrónica');
      }
    });
  }

  saveCompanySettings(): void {
    if (!this.canSaveCompany) return;

    const payload: CompanySettingsWrite = {
      applyLateFee: this.companyForm.applyLateFee,
      lateFeePercentage: this.companyForm.lateFeePercentage,
      graceDays: this.companyForm.graceDays,
      dateFormatId: this.companyForm.dateFormatId,
      timeZoneId: this.companyForm.timeZoneId,
      qrBilletera: this.companyForm.qrBilletera.trim() || null,
    };

    this.companySaving.set(true);
    this.companyApi.save(payload).pipe(
      timeout(20000),
      finalize(() => {
        this.companySaving.set(false);
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.companyOriginalSnapshot = JSON.stringify(this.companySnapshot());
        this.toast.success('La configuración empresarial se guardó correctamente.');
        this.regionalSettings.load().subscribe();
        this.loadAll();
      },
      error: error => this.toast.error(String(error?.error?.error ||
        error?.error?.message || 'No se pudo guardar la configuración empresarial.'))
    });
  }

  onLateFeePercentageChange(value: string): void {
    this.companyForm.lateFeePercentage = value.trim() === '' ? null : Number(value);
  }

  onGraceDaysChange(value: string): void {
    this.companyForm.graceDays = value.trim() === '' ? null : Number(value);
  }

  onCompanyDateFormatChange(value: UiSelectValue): void {
    this.companyForm.dateFormatId = this.toNullableId(value);
  }

  onCompanyTimeZoneChange(value: UiSelectValue): void {
    this.companyForm.timeZoneId = this.toNullableId(value);
  }

  private applyLoadedData(data: UserPreferencesLoadResult): void {
    this.preferences = { ...data.preferences };
    this.originalThemeId = data.preferences.themeId;
    this.originalSnapshot = JSON.stringify(this.preferences);
    this.languageOptions = data.languages.map(item => ({
      value: item.id,
      label: item.languageName?.trim() || `Idioma ${item.id}`
    }));
    this.themeOptions = data.themes.map(item => ({
      value: item.id,
      label: item.themeName?.trim() || `Tema ${item.id}`
    }));
    this.notificationOptions = data.notifications.map(item => ({
      value: item.id,
      label: item.notificationName?.trim() || `Canal ${item.id}`
    }));
  }

  onLanguageChange(value: UiSelectValue): void {
    this.preferences.languageId = this.toNullableId(value);
  }

  onThemeChange(value: UiSelectValue): void {
    this.preferences.themeId = this.toNullableId(value);
    this.api.applyTheme(this.preferences.themeId);
  }

  onNotificationChange(value: UiSelectValue): void {
    this.preferences.notificationId = this.toNullableId(value);
  }

  onShowThumbnailsChange(checked: boolean): void {
    this.preferences.showThumbnails = checked;
  }

  onCompactViewChange(checked: boolean): void {
    this.preferences.compactView = checked;
  }

  onReduceMotionChange(checked: boolean): void {
    this.preferences.reduceMotion = checked;
  }

  save(): void {
    if (!this.canSave) return;

    const payload: UserPreferences = { ...this.preferences };
    this.saving = true;
    this.api.save(payload).pipe(
      timeout(20000),
      finalize(() => {
        this.saving = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.preferences = payload;
        this.originalThemeId = payload.themeId;
        this.originalSnapshot = JSON.stringify(payload);
        this.toast.success('Tus preferencias se guardaron correctamente.');
      },
      error: error => {
        this.api.applyTheme(this.preferences.themeId);
        this.toast.error(String(error?.error?.error || error?.error?.message ||
          'No se pudieron guardar tus preferencias. Vuelve a intentarlo.'));
      }
    });
  }

  private get currentUserId(): number | null {
    const id = Number(this.auth.getSession()?.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  private loadTwoFactorStatus(): void {
    const userId = this.currentUserId;
    if (!userId) {
      this.securityError = 'No se pudo identificar la sesión actual.';
      this.toast.error(this.securityError, 'Verificación en dos pasos');
      return;
    }

    this.securityLoading = true;
    this.securityError = '';
    this.securityApi.getTwoFactorStatus(userId).pipe(
      timeout(15000),
      finalize(() => {
        this.securityLoading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: status => {
        this.twoFactorEnabled = status.isTwoFactorEnabled === true;
        if (this.twoFactorEnabled) this.twoFactorSetup = null;
      },
      error: () => {
        this.securityError = 'No se pudo consultar el estado de la verificación en dos pasos.';
        this.toast.error(this.securityError, 'Verificación en dos pasos');
      }
    });
  }

  get canEnableTwoFactor(): boolean {
    return !this.securityBusy && /^\d{6}$/.test(this.activationCode);
  }

  get canDisableTwoFactor(): boolean {
    return !this.securityBusy && !!this.disablePassword.trim() &&
      /^\d{6}$/.test(this.disableCode);
  }

  onActivationCodeChange(value: string): void {
    this.activationCode = value.replace(/\D/g, '').slice(0, 6);
  }

  onDisableCodeChange(value: string): void {
    this.disableCode = value.replace(/\D/g, '').slice(0, 6);
  }

  generateTwoFactor(): void {
    const userId = this.currentUserId;
    const password = this.securityPassword;
    if (!userId || !password.trim() || this.securityBusy) return;

    this.securityBusy = true;
    this.securityError = '';
    this.securityApi.generateTwoFactor(userId, password).pipe(
      timeout(20000),
      finalize(() => {
        this.securityBusy = false;
        this.securityPassword = '';
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: setup => {
        try {
          this.twoFactorSetup = {
            ...setup,
            qrDataUrl: createQrSvgDataUrl(setup.qrUri)
          };
          this.activationCode = '';
        } catch {
          this.securityError = 'La API generó la configuración, pero no se pudo representar el código QR. Usa la clave manual si está disponible.';
          this.toast.warning(this.securityError, 'Código QR');
          this.twoFactorSetup = { ...setup, qrDataUrl: '' };
        }
      },
      error: error => {
        this.securityError = String(error?.error?.mensaje ||
          'No se pudo generar el código QR. Verifica tu contraseña e inténtalo nuevamente.');
        this.toast.error(this.securityError, 'Verificación en dos pasos');
      }
    });
  }

  enableTwoFactor(): void {
    const userId = this.currentUserId;
    const code = this.activationCode.trim();
    if (!userId || !/^\d{6}$/.test(code) || this.securityBusy) return;

    this.securityBusy = true;
    this.securityError = '';
    this.securityApi.enableTwoFactor(userId, code).pipe(
      timeout(20000),
      finalize(() => {
        this.securityBusy = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.twoFactorEnabled = true;
        this.twoFactorSetup = null;
        this.activationCode = '';
        this.toast.success('La verificación en dos pasos quedó activada.');
      },
      error: error => {
        this.securityError = String(error?.error?.mensaje ||
          'El código no es válido o ha expirado. Comprueba tu autenticador e inténtalo nuevamente.');
        this.toast.error(this.securityError, 'Verificación en dos pasos');
      }
    });
  }

  disableTwoFactor(): void {
    const userId = this.currentUserId;
    const password = this.disablePassword;
    const code = this.disableCode.trim();
    if (!userId || !password.trim() || !/^\d{6}$/.test(code) || this.securityBusy) return;

    this.securityBusy = true;
    this.securityError = '';
    this.securityApi.disableTwoFactor(userId, password, code).pipe(
      timeout(20000),
      finalize(() => {
        this.securityBusy = false;
        this.disablePassword = '';
        this.disableCode = '';
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.twoFactorEnabled = false;
        this.twoFactorSetup = null;
        this.toast.success('La verificación en dos pasos fue desactivada.');
      },
      error: error => {
        this.securityError = String(error?.error?.mensaje ||
          'No se pudo desactivar el 2FA. Verifica tu contraseña y el código vigente.');
        this.toast.error(this.securityError, 'Verificación en dos pasos');
      }
    });
  }

  private toNullableId(value: UiSelectValue): number | null {
    if (Array.isArray(value) || value === null || value === '') return null;
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  private defaultCompanyForm(): CompanySettingsForm {
    return {
      applyLateFee: false,
      lateFeePercentage: null,
      graceDays: 0,
      qrBilletera: '',
      dateFormatId: null,
      timeZoneId: null,
    };
  }

  private defaultPreferences(): UserPreferences {
    return {
      languageId: null,
      themeId: null,
      notificationId: null,
      showThumbnails: true,
      compactView: false,
      reduceMotion: false
    };
  }
}

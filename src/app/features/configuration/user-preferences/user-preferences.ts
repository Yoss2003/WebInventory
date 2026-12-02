import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { catchError, finalize, forkJoin, map, of, switchMap, timeout } from 'rxjs';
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

interface CompanySettingsForm {
  applyLateFee: boolean;
  lateFeePercentage: number | null;
  graceDays: number | null;
  smtpEmail: string;
  smtpPassword: string;
  smtpApproverEmail: string;
  qrBilletera: string;
  dateFormatId: number | null;
  timeZoneId: number | null;
  clearSmtpPassword: boolean;
}

interface CompanyLoadOutcome {
  visible: boolean;
  settings?: CompanySettings;
  catalogs?: CompanySettingsCatalogs;
  error?: unknown;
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
    UiSelectComponent
  ],
  templateUrl: './user-preferences.html',
  styleUrl: './user-preferences.scss'
})
export class UserPreferencesComponent implements OnInit, OnDestroy {
  private readonly api = inject(UserPreferencesService);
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
  notificationOptions: UiSelectOption[] = [];
  dateFormatOptions: UiSelectOption[] = [];
  timeZoneOptions: UiSelectOption[] = [];

  companyVisible = false;
  companySaving = false;
  companyTestingSmtp = false;
  companyError = '';
  companySettings: CompanySettings | null = null;
  companyForm: CompanySettingsForm = this.defaultCompanyForm();
  companyHasSmtpPassword = false;
  private companyOriginalSnapshot = '';

  get hasChanges(): boolean {
    return JSON.stringify(this.preferences) !== this.originalSnapshot;
  }

  get canSave(): boolean {
    return !this.pageLoading() && !this.saving && !this.error && this.hasChanges;
  }

  get companyHasChanges(): boolean {
    return JSON.stringify(this.companySnapshot()) !== this.companyOriginalSnapshot ||
      !!this.companyForm.smtpPassword || this.companyForm.clearSmtpPassword;
  }

  get companyFormValid(): boolean {
    const percentage = this.companyForm.lateFeePercentage;
    const graceDays = this.companyForm.graceDays;
    return (percentage === null || (Number.isFinite(percentage) && percentage >= 0)) &&
      graceDays !== null && Number.isInteger(graceDays) && graceDays >= 0 &&
      this.companyForm.smtpPassword.length <= 1024;
  }

  get canSaveCompany(): boolean {
    return this.companyVisible && !this.pageLoading() && !this.companySaving &&
      !this.companyError && this.companyHasChanges && this.companyFormValid;
  }

  get canTestSmtp(): boolean {
    return this.companyVisible && !this.pageLoading() && !this.companyTestingSmtp &&
      !!this.companyForm.smtpEmail.trim() && !!this.companyForm.smtpPassword;
  }

  ngOnInit(): void {
    this.loadAll();
  }

  ngOnDestroy(): void {
    if (this.hasChanges) this.api.applyTheme(this.originalThemeId);
  }

  loadAll(): void {
    this.pageLoading.set(true);
    this.error = '';
    this.companyError = '';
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
      }

      this.companyVisible = company.visible;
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
      }

      this.cdr.markForCheck();
    });
  }

  private applyCompanySettings(settings: CompanySettings): void {
    this.companySettings = settings;
    this.companyHasSmtpPassword = settings.hasSmtpPassword;
    this.companyForm = {
      applyLateFee: settings.applyLateFee,
      lateFeePercentage: settings.lateFeePercentage,
      graceDays: settings.graceDays ?? 0,
      dateFormatId: settings.dateFormatId,
      timeZoneId: settings.timeZoneId,
      smtpEmail: settings.smtpEmail ?? '',
      smtpPassword: '',
      smtpApproverEmail: settings.smtpApproverEmail ?? '',
      qrBilletera: settings.qrBilletera ?? '',
      clearSmtpPassword: false
    };
    this.companyOriginalSnapshot = JSON.stringify(this.companySnapshot());
  }

  private companySnapshot(): Omit<CompanySettingsForm, 'smtpPassword' | 'clearSmtpPassword'> {
    return {
      applyLateFee: this.companyForm.applyLateFee,
      lateFeePercentage: this.companyForm.lateFeePercentage,
      graceDays: this.companyForm.graceDays,
      dateFormatId: this.companyForm.dateFormatId,
      timeZoneId: this.companyForm.timeZoneId,
      smtpEmail: this.companyForm.smtpEmail,
      smtpApproverEmail: this.companyForm.smtpApproverEmail,
      qrBilletera: this.companyForm.qrBilletera
    };
  }

  saveCompanySettings(): void {
    if (!this.canSaveCompany) return;

    const payload: CompanySettingsWrite = {
      applyLateFee: this.companyForm.applyLateFee,
      lateFeePercentage: this.companyForm.lateFeePercentage,
      graceDays: this.companyForm.graceDays,
      dateFormatId: this.companyForm.dateFormatId,
      timeZoneId: this.companyForm.timeZoneId,
      smtpEmail: this.companyForm.smtpEmail.trim() || null,
      smtpPassword: this.companyForm.clearSmtpPassword ? '' : this.companyForm.smtpPassword,
      smtpApproverEmail: this.companyForm.smtpApproverEmail.trim() || null,
      qrBilletera: this.companyForm.qrBilletera.trim() || null,
      clearSmtpPassword: this.companyForm.clearSmtpPassword
    };

    this.companySaving = true;
    this.companyApi.save(payload).pipe(
      timeout(20000),
      finalize(() => {
        this.companySaving = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.companyHasSmtpPassword = this.companyForm.clearSmtpPassword
          ? false
          : this.companyHasSmtpPassword || !!this.companyForm.smtpPassword;
        this.companyForm.smtpPassword = '';
        this.companyForm.clearSmtpPassword = false;
        this.companyOriginalSnapshot = JSON.stringify(this.companySnapshot());
        this.toast.success('La configuración empresarial se guardó correctamente.');
        this.regionalSettings.load().subscribe();
        this.loadAll();
      },
      error: error => this.toast.error(String(error?.error?.error ||
        error?.error?.message || 'No se pudo guardar la configuración empresarial.'))
    });
  }

  testSmtpConnection(): void {
    if (!this.canTestSmtp) {
      this.toast.error('Ingresa el correo SMTP y la contraseña de aplicación para probar la conexión.');
      return;
    }

    this.companyTestingSmtp = true;
    this.companyApi.testSmtp({
      email: this.companyForm.smtpEmail.trim(),
      password: this.companyForm.smtpPassword
    }).pipe(
      timeout(30000),
      finalize(() => {
        this.companyTestingSmtp = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: response => this.toast.success(response?.message || 'La conexión SMTP fue verificada.'),
      error: error => this.toast.error(String(error?.error?.error ||
        error?.error?.message || 'No se pudo verificar la conexión SMTP.'))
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

  onClearSmtpPasswordChange(checked: boolean): void {
    this.companyForm.clearSmtpPassword = checked;
    if (checked) this.companyForm.smtpPassword = '';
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
      smtpEmail: '',
      smtpPassword: '',
      smtpApproverEmail: '',
      qrBilletera: '',
      dateFormatId: null,
      timeZoneId: null,
      clearSmtpPassword: false
    };
  }

  private defaultPreferences(): UserPreferences {
    return {
      languageId: null,
      themeId: null,
      notificationId: null,
      showThumbnails: true,
      compactView: false
    };
  }
}
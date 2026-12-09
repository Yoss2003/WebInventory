import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService, PasswordRecoveryBranding } from '../../core/services/auth.service';
import { CompanyPublicService } from '../../core/services/companies';
import { CompanyThemeService } from '../../shared/ui/services/company-theme.service';
import { MatIconModule } from '@angular/material/icon';
import { ToastService } from '../../shared/toast/toast.service';
import { CompanySelectorComponent } from '../../shared/company-selector/company-selector';
import { CompanyPublic } from '../../core/models/company-public.model';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';

@Component({
  selector: 'app-password-recovery',
  standalone: true,
  imports: [
    UiButtonDirective,
    UiControlDirective,
    CommonModule,
    FormsModule,
    RouterModule,
    MatIconModule,
    CompanySelectorComponent
  ],
  templateUrl: './password-recovery.html',
  styleUrl: './password-recovery.scss',
})
export class PasswordRecoveryComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly companiesApi = inject(CompanyPublicService);
  private readonly companyTheme = inject(CompanyThemeService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  loadingCompanies = false;
  brandingLoading = false;
  companies: CompanyPublic[] = [];
  recoveryBranding: PasswordRecoveryBranding | null = null;
  companyId: number | null = null;
  username = '';
  token = '';
  password = '';
  confirmPassword = '';
  sending = false;
  recoveryLogoFailed = false;
  selectedCompanyLogoFailed = false;

  get selectedCompany(): CompanyPublic | null {
    return this.companies.find(company => Number(company.id) === Number(this.companyId)) ?? null;
  }

  get selectedCompanyAccent(): string {
    const value = this.token
      ? this.recoveryBranding?.primaryColorHex?.trim() ?? ''
      : this.selectedCompany?.primaryColorHex?.trim() ?? '';
    if (/^#[0-9a-f]{6}$/i.test(value)) return value;
    return this.token ? '#64748b' : '#a2d149';
  }

  get selectedCompanyContrast(): string {
    const hex = this.selectedCompanyAccent.slice(1);
    const channels = [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
    const linear = channels.map(c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2] > 0.38 ? '#101a23' : '#ffffff';
  }

  get selectedCompanyLogo(): string | null {
    return this.selectedCompanyLogoFailed
      ? null
      : this.companiesApi.publicLogoUrl(this.selectedCompany?.logoUrl);
  }

  get recoveryCompanyLogo(): string | null {
    return this.companiesApi.publicLogoUrl(this.recoveryBranding?.logoUrl);
  }

  get selectedCompanyInitials(): string {
    const words = (this.selectedCompany?.businessName || 'Empresa').trim().split(/\s+/);
    return words.slice(0, 2).map(word => word[0]?.toUpperCase() || '').join('');
  }
  get recoveryCompanyInitials(): string {
    const words = (this.recoveryBranding?.businessName || 'Empresa').trim().split(/\s+/);
    return words.slice(0, 2).map(word => word[0]?.toUpperCase() || '').join('');
  }

  onRecoveryLogoError(): void {
    this.recoveryLogoFailed = true;
    this.cdr.markForCheck();
  }

  onSelectedCompanyLogoError(): void {
    this.selectedCompanyLogoFailed = true;
    this.cdr.markForCheck();
  }

  private normalizeBrandingBusinessName(value: unknown): string {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const record = value as Record<string, unknown>;
      for (const key of ['businessName', 'companyName', 'name', 'label', 'value']) {
        const candidate = record[key];
        if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
      }
    }
    return 'OmniStock';
  }

  private getApiErrorMessage(error: unknown, fallback: string): string {
    const root = this.asRecord(error);
    const apiError = this.asRecord(root?.['error']);
    const candidates: unknown[] = [
      apiError?.['error'],
      apiError?.['detail'],
      apiError?.['message'],
      root?.['detail'],
      root?.['message']
    ];

    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
      const nested = this.asRecord(candidate);
      if (!nested) continue;
      for (const key of ['message', 'detail', 'title', 'error']) {
        const value = nested[key];
        if (typeof value === 'string' && value.trim()) return value.trim();
      }
    }

    return fallback;
  }

  private asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  }


  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    if (this.token) this.loadRecoveryBranding(this.token);
    else this.loadCompanies();
  }

  private loadRecoveryBranding(token: string): void {
    this.brandingLoading = true;
    this.cdr.markForCheck();

    this.authService.getPasswordRecoveryBranding(token).subscribe({
      next: branding => {
        this.recoveryLogoFailed = false;
        this.recoveryBranding = {
          ...branding,
          businessName: this.normalizeBrandingBusinessName(branding?.businessName)
        };
        this.companyTheme.apply(branding.primaryColorHex);
        this.brandingLoading = false;
        this.cdr.markForCheck();
      },
      error: error => {
        this.brandingLoading = false;
        this.toast.error(
          this.getApiErrorMessage(error, 'El enlace de recuperación no es válido o ya expiró.'),
          'Enlace inválido'
        );
        this.cdr.markForCheck();
      }
    });
  }

  loadCompanies(forceRefresh = false): void {
    if (this.loadingCompanies || this.sending) return;
    this.loadingCompanies = true;
    this.cdr.markForCheck();

    this.companiesApi.getActiveCompanies(forceRefresh).subscribe({
      next: data => {
        this.companies = data;
        const preferredCompanyId = this.companyId ?? this.authService.getLastSelectedCompanyId();
        this.companyId = data.some(c => c.id === preferredCompanyId)
          ? preferredCompanyId
          : (data.length === 1 ? data[0].id : null);
        this.loadingCompanies = false;
        this.onCompanyChange(this.companyId);
        if (!data.length) {
          this.toast.warning('No hay empresas activas disponibles.', 'Empresas no disponibles');
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingCompanies = false;
        this.toast.error('No fue posible consultar empresas. Vuelve a intentar.', 'Error al consultar empresas');
        this.onCompanyChange(this.companyId);
        this.cdr.markForCheck();
      }
    });
  }

  onCompanyChange(companyId: number | null): void {
    this.companyId = companyId;
    this.selectedCompanyLogoFailed = false;
    this.companyTheme.apply(this.selectedCompany?.primaryColorHex);
    this.cdr.markForCheck();
  }

  submit(): void {
    if (this.sending || this.loadingCompanies) return;

    if (this.token && (this.password.length < 12 || this.password !== this.confirmPassword)) {
      this.toast.warning('Utiliza al menos 12 caracteres y confirma la contraseña.');
      return;
    }

    const selectedCompanyId = this.companyId;
    if (!this.token && (selectedCompanyId === null || !this.companies.some(c => c.id === selectedCompanyId) || !this.username.trim())) {
      this.toast.warning('Selecciona tu empresa e indica tu usuario o correo.');
      return;
    }

    const isReset = !!this.token;
    this.sending = true;
    this.cdr.markForCheck();

    const request$ = isReset
      ? this.authService.completeInitialPassword(this.token, this.password)
      : this.authService.requestPasswordRecovery(selectedCompanyId!, this.username.trim());

    request$.subscribe({
      next: r => {
        this.sending = false;
        this.password = '';
        this.confirmPassword = '';
        this.token = '';
        this.toast.success(
          r.message,
          isReset ? 'Contraseña actualizada' : 'Solicitud enviada'
        );
        this.cdr.markForCheck();
        if (isReset) {
          void this.router.navigate(['/login']);
        }
      },
      error: e => {
        this.sending = false;
        this.toast.error(
          this.getApiErrorMessage(e, 'No fue posible procesar la solicitud.'),
          'Error en la solicitud'
        );
        this.cdr.markForCheck();
      }
    });
  }
}
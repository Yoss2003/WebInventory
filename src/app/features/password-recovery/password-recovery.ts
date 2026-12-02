import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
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
  styleUrl: './password-recovery.scss'
})
export class PasswordRecoveryComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly companiesApi = inject(CompanyPublicService);
  private readonly companyTheme = inject(CompanyThemeService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  loadingCompanies = false;
  brandingLoading = false;
  companiesError = '';
  companies: CompanyPublic[] = [];
  recoveryBranding: PasswordRecoveryBranding | null = null;
  companyId: number | null = null;
  username = '';
  token = '';
  password = '';
  confirmPassword = '';
  sending = false;
  message = '';
  error = '';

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
    return this.companiesApi.publicLogoUrl(this.selectedCompany?.logoUrl);
  }

  get recoveryCompanyLogo(): string | null {
    return this.companiesApi.publicLogoUrl(this.recoveryBranding?.logoUrl);
  }

  get selectedCompanyInitials(): string {
    const words = (this.selectedCompany?.businessName || 'Empresa').trim().split(/\s+/);
    return words.slice(0, 2).map(word => word[0]?.toUpperCase() || '').join('');
  }

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    if (this.token) {
      this.loadRecoveryBranding(this.token);
    } else {
      this.loadCompanies();
    }
  }

  private loadRecoveryBranding(token: string): void {
    this.brandingLoading = true;
    this.error = '';
    this.cdr.markForCheck();

    this.authService.getPasswordRecoveryBranding(token).subscribe({
      next: branding => {
        this.recoveryBranding = branding;
        this.companyTheme.apply(branding.primaryColorHex);
        this.brandingLoading = false;
        this.cdr.markForCheck();
      },
      error: error => {
        this.brandingLoading = false;
        this.error = String(error?.error?.error ||
          'El enlace de recuperación no es válido o ya expiró.');
        this.cdr.markForCheck();
      }
    });
  }

  loadCompanies(forceRefresh = false): void {
    if (this.loadingCompanies || this.sending) return;
    this.loadingCompanies = true;
    this.companiesError = '';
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
          this.companiesError = 'No hay empresas activas disponibles.';
          this.toast.warning(this.companiesError, 'Empresas no disponibles');
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingCompanies = false;
        this.companiesError = 'No fue posible consultar empresas. Vuelve a intentar.';
        this.toast.error(this.companiesError, 'Error al consultar empresas');
        this.onCompanyChange(this.companyId);
        this.cdr.markForCheck();
      }
    });
  }

  onCompanyChange(companyId: number | null): void {
    this.companyId = companyId;
    this.companyTheme.apply(this.selectedCompany?.primaryColorHex);
    this.cdr.markForCheck();
  }

  submit(): void {
    if (this.sending || this.loadingCompanies || this.brandingLoading) return;
    this.error = '';
    this.message = '';

    if (this.token && !this.recoveryBranding) {
      this.error = 'No se pudo validar el enlace de recuperación. Solicita uno nuevo.';
      return;
    }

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
      },
      error: e => {
        this.sending = false;
        this.toast.error(
          String(e?.error?.error || 'No fue posible procesar la solicitud.'),
          'Error en la solicitud'
        );
        this.cdr.markForCheck();
      }
    });
  }
}
